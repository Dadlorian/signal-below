// `node gauntlet.mjs field`: bots play whole campaigns (inside the container with --contained), then THIS file, on the
// host, reads the traces and runs our own metrics + report (field/metrics.mjs, field/report.mjs: plain code, no game code).
// Prints the report, writes out/field.txt and out/field.json, and a picture report out/field.html (made from field.json). Exit 0 = traces came back (warnings are not failures), 2 = none.
// The son's playtest/ folder (players, measures, areas) is never imported here: the host only reads file names and the
// JSON the container wrote (out/field/plugins.json, plan.json, playtest.json). Extra output goes in a PLAYTEST block
// after the report and in playtest/reports/, never into out/field.txt or out/field.json.
import fs from "node:fs";
import path from "node:path";
import { runVitest } from "./launch.mjs";
import { readResults } from "./print.mjs";
import { REPO_ROOT } from "./options.mjs";
import { fieldJobs, jobName, traceFile, brokenFile } from "../field/jobs.mjs";
import { computeMetrics } from "../field/metrics.mjs";
import { renderReport, colorizeField, writeFieldFiles } from "../field/report.mjs";
import { renderFieldHtml, traceDigest } from "../field/report-html.mjs";

export const FIELD_INCLUDE = ["field/lanes/*.test.ts", "field/metrics.test.ts", "field/playtest-contract.test.ts"];
const PLAYTEST = path.join(REPO_ROOT, "playtest");
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };

export function runField(o, source, outDir) {
  const fieldDir = path.join(outDir, "field");
  if (o.list) return listPlaytest(o, source, outDir, fieldDir);
  const trip = o.trip && o.trip !== "whole-game" ? o.trip : null;
  const mode = o.quick ? "quick" : "full";
  const want = { mode, seeds: o.seeds ?? undefined, seed: o.seed ?? undefined, persona: o.persona ?? undefined, skill: o.skill ?? undefined };
  let jobs = trip ? [] : fieldJobs(want);
  fs.rmSync(fieldDir, { recursive: true, force: true });
  fs.mkdirSync(fieldDir, { recursive: true });
  const label = `field-${source.label}`;
  fs.rmSync(path.join(outDir, `results-${label}.json`), { force: true });
  const env = { FIELD_MODE: mode, ...(o.seeds != null ? { FIELD_SEEDS: String(o.seeds) } : {}), ...(o.persona ? { FIELD_PERSONA: o.persona } : {}), ...(o.skill ? { FIELD_SKILL: o.skill } : {}), ...(trip ? { FIELD_TRIP: trip } : {}) };
  if (trip) console.log(`The Gauntlet - FIELD TRIP ${trip} (${mode})${o.persona ? ` with only ${o.persona}` : ""} on ${source.pretty}. Bots are playing...`);
  else console.log(`The Gauntlet - FIELD TEST: ${jobs.length} campaign${jobs.length === 1 ? "" : "s"} (${mode}) on ${source.pretty}. Bots are playing...`);
  const t0 = Date.now();
  // memory: up to 12 workers each hold a copy of the game; 2g (the other commands) is too small for that
  const r = runVitest({ src: source.src, only: FIELD_INCLUDE, outDir, label, seed: o.seed, contained: o.contained, toolsDir: o.toolsDir, env, memory: "6g" });
  if (r.error) { console.error(`Gauntlet: ${r.error}`); return 2; }
  const secs = Math.round((Date.now() - t0) / 1000);
  fs.rmSync(path.join(fieldDir, "claims"), { recursive: true, force: true });
  if (trip) {
    const plan = readJson(path.join(fieldDir, "plan.json"));
    if (!plan) { console.error("Gauntlet: the field trip did not start (no out/field/plan.json). Run with the details above."); return 2; }
    if (plan.broken) { console.error(`Gauntlet: field trip ${trip} cannot run: ${plan.broken}`); printBlock(brokenLines(fieldDir)); return 2; }
    jobs = plan.jobs;
  }

  const traces = [], broken = [];
  for (const j of jobs) {
    const tf = path.join(fieldDir, traceFile(j)), bf = path.join(fieldDir, brokenFile(j));
    if (fs.existsSync(tf)) { try { traces.push(JSON.parse(fs.readFileSync(tf, "utf8"))); continue; } catch (e) { broken.push({ name: jobName(j), error: `trace file unreadable: ${e.message}` }); continue; } }
    if (fs.existsSync(bf)) { try { broken.push(JSON.parse(fs.readFileSync(bf, "utf8"))); } catch { broken.push({ name: jobName(j), error: "crashed (no details)" }); } continue; }
    broken.push({ name: jobName(j), error: "no trace came back (the lane may have run out of time or memory)" });
  }
  // the Field Test's own unit checks (field/metrics.test.ts) and any lane that crashed; the playtest contract checks
  // are counted apart (PLAYTEST block), so they never change the report
  const rows = readResults(outDir, label)?.rows ?? [];
  const unit = rows.filter((x) => x.file.endsWith("metrics.test.ts"));
  const contract = rows.filter((x) => x.file.endsWith("playtest-contract.test.ts"));
  const laneBroken = rows.filter((x) => !x.file.endsWith("metrics.test.ts") && !x.file.endsWith("playtest-contract.test.ts") && x.result !== "ok");
  for (const x of laneBroken) broken.push({ name: x.name, error: x.error || "crashed" });

  const order = (t) => `${t.meta.persona}/${t.meta.skill}/${String(t.meta.seed).padStart(9, "0")}`;
  traces.sort((a, b) => order(a).localeCompare(order(b)));
  const notRun = [];
  if (!trip && mode === "quick" && !o.persona && !o.skill) notRun.push("skill 'new' and the masher baseline (full mode only)");
  if (o.persona) notRun.push(`every persona except ${o.persona}`);
  const meta = { mode, expected: jobs.length, broken, notRun };
  const metrics = computeMetrics(traces);
  const lines = renderReport(metrics, meta);
  if (source.label !== "here") lines[0] = lines[0].replace("your files right now", source.pretty);
  if (trip) lines[0] = lines[0].replace("The Gauntlet - FIELD TEST", `The Gauntlet - FIELD TRIP ${trip}`);
  const unitBad = unit.filter((x) => x.result !== "ok");
  lines.push(unit.length ? `Field Test's own checks: ${unit.length - unitBad.length} of ${unit.length} ok.` : "Field Test's own checks: did not run.");
  for (const x of unitBad) lines.push(`  NOT ok: ${x.name}`.slice(0, 80));
  writeFieldFiles(lines, metrics, meta, outDir);
  // the picture report is made from the field.json just written (never changes field.txt or field.json)
  const area = trip || "whole-game";
  let digest = null; try { digest = traceDigest(traces); } catch { /* the page is made without the timeline */ }
  const html = writeHtml(path.join(outDir, "field.html"), path.join(outDir, "field.json"), { area, source: source.pretty, digest });
  console.log(lines.map(colorizeField).join("\n"));
  console.log(`(${secs} s. Written: out/field.txt, out/field.json${html.ok ? ", out/field.html" : ""}; the raw traces are in out/field/.)`);

  // ---------- PLAYTEST: his folder ----------
  const plugins = readJson(path.join(fieldDir, "plugins.json"));
  let mine = null;
  if (plugins && traces.length && plugins.measures.some((m) => !m.core)) {
    const ml = `field-measures-${source.label}`;
    fs.rmSync(path.join(outDir, `results-${ml}.json`), { force: true });
    const r2 = runVitest({ src: source.src, only: ["field/measure-pass.test.ts"], outDir, label: ml, contained: o.contained, toolsDir: o.toolsDir, env: { FIELD_MODE: mode, FIELD_TRIP: area }, memory: "2g" });
    mine = r2.error ? { error: r2.error } : readJson(path.join(fieldDir, "playtest.json")) ?? { error: "the measure pass wrote no out/field/playtest.json" };
  }
  const block = [];
  block.push(...brokenLines(fieldDir, mine?.broken));
  if (mine?.error) block.push(`  YOUR MEASURES did not run: ${mine.error}`.slice(0, 80));
  for (const m of mine?.measures ?? []) {
    if (!block.some((l) => l.startsWith("YOUR MEASURES"))) block.push("YOUR MEASURES (hints)");
    block.push(`  ${m.title} [${m.name}]`);
    for (const g of m.groups) { block.push(`    ${g.group.padEnd(15)} ${g.show}`); for (const w of g.warnings) block.push(...wrapTo(`! ${w}`, 6)); }
    block.push(...wrapTo(`why: ${m.why}`, 4));
  }
  const cBad = contract.filter((x) => x.result !== "ok");
  const cLine = contract.length ? `Playtest checks: ${contract.length - cBad.length} of ${contract.length} ok.` : "Playtest checks: did not run.";
  const say = block.length > 0 || cBad.length > 0 || !!trip;
  const saved = saveReport(area, mode, source.label, lines, [...block, cLine, ...cBad.map((x) => `  NOT ok: ${x.name}`.slice(0, 80))], outDir, mine);
  if (say) printBlock([...block, cLine, ...cBad.map((x) => `  NOT ok: ${x.name}`.slice(0, 80)), ...(saved ? [`Saved: ${saved} (your copy: the report above plus this PLAYTEST part)`] : [])]);
  const pic = saved ? writeHtml(path.join(REPO_ROOT, saved.replace(/\.txt$/, ".html")), path.join(outDir, "field.json"), { area, source: source.pretty, playtest: mine, digest }) : html;
  console.log(pic.ok ? `Picture report: ${pic.file}  (open it in your browser)` : `Picture report: could not be made (${pic.error})`);
  return traces.length ? 0 : 2;
}

/** field.json -> one self-contained HTML page (field/report-html.mjs). Never throws: the text report matters more. */
function writeHtml(file, jsonFile, opts) {
  try {
    fs.writeFileSync(file, renderFieldHtml(JSON.parse(fs.readFileSync(jsonFile, "utf8")), opts));
    return { ok: true, file };
  } catch (e) { return { ok: false, error: e.message }; }
}

function brokenLines(fieldDir, extra = []) {
  const p = readJson(path.join(fieldDir, "plugins.json"));
  return [...(p?.broken ?? []), ...(extra ?? [])].map((b) => `  BROKEN: ${b.file} - ${b.reason}`).concat((p?.checks ?? []).map((b) => `  CHECK: ${b.file} - ${b.reason}`));
}
function wrapTo(text, indent) {
  const out = []; let line = " ".repeat(indent);
  for (const w of String(text).split(/\s+/)) { if (line.trim() && line.length + 1 + w.length > 80) { out.push(line); line = " ".repeat(indent + 2) + w; } else line += (line.trim() ? " " : "") + w; }
  if (line.trim()) out.push(line);
  return out;
}
function printBlock(lines) {
  if (!lines.length) return;
  console.log(["", "PLAYTEST (your folder: playtest/)", ...lines].map(colorizeField).join("\n"));
}
/** playtest/reports/<area>-<mode>-<label>.txt (+ .json; the caller adds .html); overwrites the last one with the same name */
function saveReport(area, mode, label, lines, block, outDir, mine) {
  if (!fs.existsSync(PLAYTEST)) return null;
  try {
    const dir = path.join(PLAYTEST, "reports");
    fs.mkdirSync(dir, { recursive: true });
    const base = `${area}-${mode}-${label}`;
    fs.writeFileSync(path.join(dir, `${base}.txt`), [...lines, "", "PLAYTEST (your folder: playtest/)", ...block].join("\n") + "\n");
    const field = readJson(path.join(outDir, "field.json"));
    fs.writeFileSync(path.join(dir, `${base}.json`), JSON.stringify({ area, mode, game: label, field, playtest: mine ?? null }, null, 1) + "\n");
    return path.join("playtest", "reports", `${base}.txt`);
  } catch { return null; }
}

/** `field --list`: the container loads every plug-in and writes plugins.json; this prints it */
function listPlaytest(o, source, outDir, fieldDir) {
  fs.mkdirSync(fieldDir, { recursive: true });
  const pj = path.join(fieldDir, "plugins.json");
  fs.rmSync(pj, { force: true });
  const label = `field-list-${source.label}`;
  const r = runVitest({ src: source.src, only: ["field/plugins.test.ts"], outDir, label, contained: o.contained, toolsDir: o.toolsDir, env: {}, memory: "2g" });
  if (r.error) { console.error(`Gauntlet: ${r.error}`); return 2; }
  const p = readJson(pj);
  if (!p) { console.error("Gauntlet: could not read the playtest folder (no out/field/plugins.json). Run with the details above."); return 2; }
  const col = (n, w = 18) => n.padEnd(w);
  const L = ["The Gauntlet - PLAYTEST FOLDER (playtest/)", ""];
  L.push(`PLAYERS (${p.players.length})   players/<name>.ts`);
  for (const x of p.players) L.push(`  ${col(x.name)}${x.about}${x.baseline ? " (baseline)" : ""}`.slice(0, 100));
  L.push("", `MEASURES (${p.measures.length})   measures/<name>.mjs`);
  for (const x of p.measures) L.push(`  ${col(x.name)}${x.title}${x.core ? ` (copy of ${x.core})` : " (yours)"}`);
  L.push("", `AREAS (${p.areas.length})   areas/<name>.ts   run one: node playtest/playtest.mjs run <name>`);
  for (const x of p.areas) L.push(`  ${col(x.name)}${x.about}`.slice(0, 100));
  L.push("", `BROKEN (${p.broken.length})`);
  if (!p.broken.length) L.push("  none");
  for (const b of p.broken) L.push(...wrapTo(`${b.file} - ${b.reason}`, 2));
  const checks = p.checks ?? [];
  L.push("", `CHECK (${checks.length})   these load and run, but look wrong`);
  if (!checks.length) L.push("  none");
  for (const b of checks) L.push(...wrapTo(`${b.file} - ${b.reason}`, 2));
  console.log(L.map(colorizeField).join("\n"));
  return 0;
}
