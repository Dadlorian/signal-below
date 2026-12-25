// `node gauntlet.mjs field`: bots play whole campaigns (inside the container with --contained), then THIS file, on the
// host, reads the traces and runs our own metrics + report (field/metrics.mjs, field/report.mjs: plain code, no game code).
// Prints the report, writes out/field.txt and out/field.json. Exit 0 = traces came back (warnings are not failures), 2 = none.
import fs from "node:fs";
import path from "node:path";
import { runVitest } from "./launch.mjs";
import { readResults } from "./print.mjs";
import { fieldJobs, jobName, traceFile, brokenFile } from "../field/jobs.mjs";
import { computeMetrics } from "../field/metrics.mjs";
import { renderReport, colorizeField, writeFieldFiles } from "../field/report.mjs";

export const FIELD_INCLUDE = ["field/lanes/*.test.ts", "field/metrics.test.ts"];

export function runField(o, source, outDir) {
  const mode = o.quick ? "quick" : "full";
  const want = { mode, seeds: o.seeds ?? undefined, seed: o.seed ?? undefined, persona: o.persona ?? undefined, skill: o.skill ?? undefined };
  const jobs = fieldJobs(want);
  const fieldDir = path.join(outDir, "field");
  fs.rmSync(fieldDir, { recursive: true, force: true });
  fs.mkdirSync(fieldDir, { recursive: true });
  const label = `field-${source.label}`;
  fs.rmSync(path.join(outDir, `results-${label}.json`), { force: true });
  const env = { FIELD_MODE: mode, ...(o.seeds != null ? { FIELD_SEEDS: String(o.seeds) } : {}), ...(o.persona ? { FIELD_PERSONA: o.persona } : {}), ...(o.skill ? { FIELD_SKILL: o.skill } : {}) };
  console.log(`The Gauntlet - FIELD TEST: ${jobs.length} campaign${jobs.length === 1 ? "" : "s"} (${mode}) on ${source.pretty}. Bots are playing...`);
  const t0 = Date.now();
  // memory: up to 12 workers each hold a copy of the game; 2g (the other commands) is too small for that
  const r = runVitest({ src: source.src, only: FIELD_INCLUDE, outDir, label, seed: o.seed, contained: o.contained, toolsDir: o.toolsDir, env, memory: "6g" });
  if (r.error) { console.error(`Gauntlet: ${r.error}`); return 2; }
  const secs = Math.round((Date.now() - t0) / 1000);
  fs.rmSync(path.join(fieldDir, "claims"), { recursive: true, force: true });

  const traces = [], broken = [];
  for (const j of jobs) {
    const tf = path.join(fieldDir, traceFile(j)), bf = path.join(fieldDir, brokenFile(j));
    if (fs.existsSync(tf)) { try { traces.push(JSON.parse(fs.readFileSync(tf, "utf8"))); continue; } catch (e) { broken.push({ name: jobName(j), error: `trace file unreadable: ${e.message}` }); continue; } }
    if (fs.existsSync(bf)) { try { broken.push(JSON.parse(fs.readFileSync(bf, "utf8"))); } catch { broken.push({ name: jobName(j), error: "crashed (no details)" }); } continue; }
    broken.push({ name: jobName(j), error: "no trace came back (the lane may have run out of time or memory)" });
  }
  // the Field Test's own unit checks (field/metrics.test.ts) and any lane that crashed
  const rows = readResults(outDir, label)?.rows ?? [];
  const unit = rows.filter((x) => x.file.endsWith("metrics.test.ts"));
  const laneBroken = rows.filter((x) => !x.file.endsWith("metrics.test.ts") && x.result !== "ok");
  for (const x of laneBroken) broken.push({ name: x.name, error: x.error || "crashed" });

  const order = (t) => `${t.meta.persona}/${t.meta.skill}/${String(t.meta.seed).padStart(9, "0")}`;
  traces.sort((a, b) => order(a).localeCompare(order(b)));
  const notRun = [];
  if (mode === "quick" && !o.persona && !o.skill) notRun.push("skill 'new' and the masher baseline (full mode only)");
  if (o.persona) notRun.push(`every persona except ${o.persona}`);
  const meta = { mode, expected: jobs.length, broken, notRun };
  const metrics = computeMetrics(traces);
  const lines = renderReport(metrics, meta);
  if (source.label !== "here") lines[0] = lines[0].replace("your files right now", source.pretty);
  const unitBad = unit.filter((x) => x.result !== "ok");
  lines.push(unit.length ? `Field Test's own checks: ${unit.length - unitBad.length} of ${unit.length} ok.` : "Field Test's own checks: did not run.");
  for (const x of unitBad) lines.push(`  NOT ok: ${x.name}`.slice(0, 80));
  writeFieldFiles(lines, metrics, meta, outDir);
  console.log(lines.map(colorizeField).join("\n"));
  console.log(`(${secs} s. Written: out/field.txt, out/field.json; the raw traces are in out/field/.)`);
  return traces.length ? 0 : 2;
}
