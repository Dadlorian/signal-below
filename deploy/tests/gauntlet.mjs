// THE GAUNTLET: the only entry point. Plain Node (works on Windows 11 and Linux). No shell scripts.
//   node gauntlet.mjs test [--area ID] [--ref X | --src DIR] [--contained] [--quiet]
//   node gauntlet.mjs golden record|check [--ref X | --src DIR] [--contained]
//   node gauntlet.mjs golden fuzz --seeds N [--ref main] [--src DIR] --contained   (random replays, main against this code)
//   node gauntlet.mjs balance [--ref X | --src DIR] [--contained]
//   node gauntlet.mjs help
// Under npm, put the options after `--`:  npm run test -- --ref 6c0cc18
import path from "node:path";
import { TESTS_DIR, HELP, parseOptions } from "./runner/options.mjs";
import { resolveSource, specFromWord } from "./runner/game-src.mjs";
import { runVitest, hasTests } from "./runner/launch.mjs";
import { printReport, printCompare, readResults, exitCodeFor } from "./runner/print.mjs";
import fs from "node:fs";
import os from "node:os";
import { printHelp } from "./runner/help.mjs";
import { AREA_IDS } from "./map/areas.mjs";
import { setNoColor } from "./runner/color.mjs";
import { scanShape } from "./shape/scan.mjs";
import { runField } from "./runner/field.mjs";
import { writeBalance } from "./runner/balance.mjs";
import { saveGolden, checkGolden } from "./runner/golden.mjs";
import { runFuzz } from "./runner/fuzz.mjs";

const o = parseOptions(process.argv.slice(2));
setNoColor(o.noColor);
if (o.help) { console.log(HELP); process.exit(0); }
if (o.cmd === "help") { printHelp(null, o.positional); process.exit(0); }
if (o.error) { console.error(`Gauntlet: ${o.error}\n\n${HELP}`); process.exit(2); }

const outDir = path.join(TESTS_DIR, "out");
const INCLUDE = {
  test: o.area ? [`checks/${o.area}/**/*.test.ts`] : ["checks/**/*.test.ts"],
  open: ["checks/open/**/*.test.ts"],
  reach: ["reach/**/*.test.ts"],
  feel: ["bots/**/*.test.ts"],
  selftest: ["selftest/**/*.test.ts"],
  golden: ["golden/**/*.test.ts"],
};
INCLUDE.laws = INCLUDE.test; // the laws are checks inside every area (law: N), so all rules run and the report shows the laws grid
INCLUDE.all = [...INCLUDE.test, ...INCLUDE.reach, ...INCLUDE.feel];
// Does this include glob match at least one test file? (looks only at the folder part before "/**")
function globHasTests(g) {
  const parts = g.split("/**")[0].split("/");
  const last = parts.pop();
  if (!last.includes("*")) return hasTests([...parts, last].join("/"));
  const prefix = last.replace("*", "");
  let ents = [];
  try { ents = fs.readdirSync(path.join(TESTS_DIR, ...parts), { withFileTypes: true }); } catch { /* none */ }
  return ents.some((d) => d.isDirectory() && d.name.startsWith(prefix) && hasTests([...parts, d.name].join("/")));
}
const existing = (globs) => globs.filter(globHasTests);

function job(source, only, label) {
  return { src: source.src, only, outDir, label, runs: o.runs, floors: o.floors, seed: o.seed, contained: o.contained, toolsDir: o.toolsDir };
}
function execute(source, only, label) {
  const stale = path.join(outDir, `results-${label}.json`);
  fs.rmSync(stale, { force: true });
  const r = runVitest(job(source, only, label));
  if (r.error) { console.error(`Gauntlet: ${r.error}`); return { fatal: 2 }; }
  const data = readResults(outDir, label);
  if (!data) { console.error("Gauntlet: the test run produced no results (Vitest could not start). Run with the details above."); return { fatal: 2 }; }
  return { data };
}
function notBuilt(what) { console.log(`The Gauntlet: ${what} is not built yet.`); process.exit(0); }

// compare
if (o.cmd === "compare") {
  const [wa = "HEAD", wb = "here"] = o.positional;
  const A = resolveSource(specFromWord(wa)); if (A.error) { console.error(`Gauntlet: ${A.error}`); process.exit(2); }
  const B = resolveSource(specFromWord(wb)); if (B.error) { console.error(`Gauntlet: ${B.error}`); process.exit(2); }
  const only = existing([...INCLUDE.test, ...INCLUDE.feel]);
  if (!only.length) notBuilt("compare (no checks yet)");
  const ra = execute(A, only, `A-${A.label}`); if (ra.fatal) process.exit(ra.fatal);
  const rb = execute(B, only, `B-${B.label}`); if (rb.fatal) process.exit(rb.fatal);
  process.exit(printCompare(ra.data, rb.data, wa, wb));
}

// field: whole campaigns, our own metrics and report (not part of "all")
if (o.cmd === "field") {
  const src = resolveSource(o.ref ? { kind: "ref", value: o.ref } : o.src ? { kind: "dir", value: o.src } : { kind: "here" });
  if (src.error) { console.error(`Gauntlet: ${src.error}`); process.exit(2); }
  process.exit(runField(o, src, outDir));
}

// golden: record (save fingerprints from this code) or check (compare this code with the saved ones). Not part of "all".
if (o.cmd === "golden") {
  const mode = o.positional[0];
  if (mode === "fuzz") {
    // random replays: A = --ref (default main, a read-only copy), B = --src folder or this code
    const A = resolveSource({ kind: "ref", value: o.ref ?? "main" }); if (A.error) { console.error(`Gauntlet: ${A.error}`); process.exit(2); }
    const B = resolveSource(o.src ? { kind: "dir", value: o.src } : { kind: "here" }); if (B.error) { console.error(`Gauntlet: ${B.error}`); process.exit(2); }
    const n = o.seeds ?? 100;
    const shards = Math.max(1, Math.min(8, Math.floor(os.cpus().length / 2)));
    const { runs, floors, seed, contained, toolsDir } = job(A, [], "fuzz");
    process.exit(await runFuzz({ seeds: n, A, B, base: { outDir, runs, floors, seed, contained, toolsDir }, shards }));
  }
  const src = resolveSource(o.ref ? { kind: "ref", value: o.ref } : o.src ? { kind: "dir", value: o.src } : { kind: "here" });
  if (src.error) { console.error(`Gauntlet: ${src.error}`); process.exit(2); }
  const newDir = path.join(outDir, "golden");
  fs.rmSync(newDir, { recursive: true, force: true });
  const r = execute(src, INCLUDE.golden, `golden-${src.label}`);
  if (r.fatal) process.exit(r.fatal);
  const broken = r.data.rows.filter((x) => x.result !== "ok");
  for (const b of broken) console.log(`Golden: the scenario "${b.name}" did not finish: ${b.error ?? b.result}`);
  if (mode === "record") {
    if (broken.length) { console.log("Golden: nothing saved (every scenario must finish before a recording is kept)."); process.exit(1); }
    const s = saveGolden(newDir, src.pretty);
    if (s.error) { console.error(`Gauntlet: ${s.error}`); process.exit(2); }
    console.log(`Golden: recorded ${s.files.length} files from ${src.pretty} into deploy/tests/golden/data/ (${s.files.join(", ")}).`);
    process.exit(0);
  }
  process.exit(Math.max(checkGolden(newDir, src.pretty), broken.length ? 1 : 0));
}

// balance: plays the golden balance scenario and prints its numbers as a plain-word table (out/balance.txt). Changes nothing.
if (o.cmd === "balance") {
  const src = resolveSource(o.ref ? { kind: "ref", value: o.ref } : o.src ? { kind: "dir", value: o.src } : { kind: "here" });
  if (src.error) { console.error(`Gauntlet: ${src.error}`); process.exit(2); }
  const runDir = path.join(outDir, "balance-run"); // its own folder, so the golden check's files are left alone
  fs.rmSync(runDir, { recursive: true, force: true });
  const label = `balance-${src.label}`;
  fs.rmSync(path.join(runDir, `results-${label}.json`), { force: true });
  const rv = runVitest({ ...job(src, INCLUDE.golden, label), outDir: runDir });
  if (rv.error) { console.error(`Gauntlet: ${rv.error}`); process.exit(2); }
  const w = writeBalance(runDir, outDir, src.pretty);
  if (w.error) { console.error(`Gauntlet: ${w.error}`); process.exit(2); }
  console.log(w.text + `Saved to deploy/tests/out/balance.txt`);
  process.exit(0);
}

const only = existing(INCLUDE[o.cmd]);
if (!only.length) {
  if (o.cmd === "test" || o.cmd === "all") notBuilt(o.area ? `area ${o.area}` : "the rules checks");
  notBuilt(o.cmd);
}
const source = resolveSource(o.ref ? { kind: "ref", value: o.ref } : o.src ? { kind: "dir", value: o.src } : { kind: "here" });
if (source.error) { console.error(`Gauntlet: ${source.error}`); process.exit(2); }
const label = source.label;
const r = execute(source, o.cmd === "all" ? only : only, label);
if (r.fatal) process.exit(r.fatal);
// Laws 4 and 5 come from a plain-text scan of the game source (it reads the files, it never runs them).
try { process.env.SHAPE_NOTES = process.env.SHAPE_NOTES || "40"; fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, "shape.json"), JSON.stringify(scanShape(source.src))); } catch { /* no scan: the grid shows ? */ }
const lawsArea = o.cmd === "laws" ? o.positional[0] : null;
if (lawsArea && !AREA_IDS.includes(lawsArea)) { console.error(`Gauntlet: "${lawsArea}" is not an area. Use one of: ${AREA_IDS.join(", ")}`); process.exit(2); }
const code = printReport({ data: r.data, outDir, srcDir: source.src, quiet: o.quiet, title: `${o.cmd} on ${source.pretty}`, cmd: o.cmd, lawsArea });
if (o.area && (o.cmd === "test")) {
  const others = AREA_IDS.filter((a) => a !== o.area).join(", ");
  console.log(`Only the checks/${o.area}/ folder ran. NOT run: the other areas (${others}), the shelf (old bug fixes, checks/shelf) and the open list (known problems, checks/open), even if some of those belong to ${o.area}.`);
}
if (o.cmd === "selftest") process.exit(selfCheck(r.data) ? code : 3);
process.exit(code);

// selftest: each fake check carries its expected label in its name ("... => OPEN"); make sure the report agrees.
function selfCheck(data) {
  const want = { ok: "ok", fail: "fail", open: "open", broken: "broken", "now-passes": "now-passes", "not-in-version": "not-in-version" };
  const bad = data.rows.filter((x) => { const m = /=> (\S+)$/.exec(x.name); return !m || want[m[1].toLowerCase()] !== x.result; });
  console.log(bad.length ? `Selftest: ${bad.length} fake check(s) showed the WRONG label: ${bad.map((b) => b.name).join("; ")}` : `Selftest: all ${data.rows.length} fake checks showed the label they should. (Exit 1 is expected: the fakes include a FAIL and a BROKEN.)`);
  return bad.length === 0;
}
