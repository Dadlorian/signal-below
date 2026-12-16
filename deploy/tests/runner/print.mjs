// Turns results-<label>.json into the short report (screen), out/report.txt and out/ENGINE-MAP.txt.
import fs from "node:fs";
import path from "node:path";
import { AREAS, areaName } from "../map/areas.mjs";
import { LAWS } from "../map/laws.mjs";
import { colorize, colorCell } from "./color.mjs";

const NOT_COVERED = "NOT covered: screen wiring (buttons, menus, saving from the screen) - the Bug Lab checks that; sound, art, real-computer speed.";
const WORD = { ok: "ok", fail: "FAIL", open: "OPEN", "now-passes": "NOW-PASSES", broken: "BROKEN", "not-in-version": "n/a", skipped: "skipped" };

export function readResults(outDir, label) {
  try { return JSON.parse(fs.readFileSync(path.join(outDir, `results-${label}.json`), "utf8")); } catch { return null; }
}

const isRules = (r) => r.group === "rules" || r.group === "shelf";
const lines2 = (r) => [`${r.result === "fail" || r.result === "broken" ? ">> " : "  "}${WORD[r.result]} [${r.area}] ${r.name}`, ...(r.ifBroken ? [`       If this breaks: ${r.ifBroken}`] : []), ...(r.error && r.result !== "ok" ? [`       (${r.error})`] : [])];

export function summarize(rows) {
  const rules = rows.filter((r) => isRules(r) && r.group !== "feel");
  const c = (xs, res) => xs.filter((r) => r.result === res).length;
  return {
    rulesOk: c(rules, "ok"), rulesFail: rules.filter((r) => r.result === "fail"), rulesNA: c(rules, "not-in-version"),
    broken: rows.filter((r) => r.result === "broken"),
    open: rows.filter((r) => r.result === "open"), nowPasses: rows.filter((r) => r.result === "now-passes"),
    reach: rows.filter((r) => r.group === "reach"), feel: rows.filter((r) => r.feel),
    rules,
  };
}

export function exitCodeFor(rows) {
  const s = summarize(rows);
  return s.rulesFail.length || s.broken.length ? 1 : 0;
}

function findLine(srcFile, name) {
  let text; try { text = fs.readFileSync(srcFile, "utf8"); } catch { return null; }
  const re = new RegExp(`^\\s*(export\\s+)?(async\\s+)?(function\\*?|const|let)\\s+${name}\\b`);
  const ls = text.split(/\r?\n/);
  for (let i = 0; i < ls.length; i++) if (re.test(ls[i])) return i + 1;
  return null;
}

export function writeEngineMap(outDir, srcDir, rows) {
  const out = ["ENGINE MAP: where each area of the rules lives in the game code (line numbers are looked up fresh every run)", `Game code: ${srcDir}`, ""];
  for (const p of AREAS) {
    const mine = rows.filter((r) => r.area === p.id && isRules(r));
    out.push(`[${p.id}] ${p.name}: ${p.tagline}   (${mine.filter((r) => r.result === "ok").length} ok, ${mine.filter((r) => r.result === "fail").length} FAIL, ${mine.length} checks)`);
    for (const g of [{ file: p.file, fns: p.fns }, ...(p.extra ?? [])]) {
      for (const fn of g.fns) {
        const ln = findLine(path.join(srcDir, g.file), fn);
        out.push(ln ? `  src/${g.file}:${ln}  ${fn}` : `  src/${g.file}  ${fn}   <- map out of date: I cannot find this name any more`);
      }
    }
    out.push("");
  }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "ENGINE-MAP.txt"), out.join("\n"));
}

export function writeReportFile(outDir, data, headline) {
  const rows = [...data.rows].sort((a, b) => String(a.area).localeCompare(String(b.area)) || a.name.localeCompare(b.name));
  const out = [headline, ""];
  for (const r of rows) {
    if (r.feel) continue;
    out.push(`${WORD[r.result]} [${r.area}] ${r.name}`);
    if (r.ifBroken) out.push(`   If this breaks: ${r.ifBroken}`);
    if (r.result === "open" && r.openNote) out.push(`   Known problem: ${r.openNote}`);
    if (r.result === "now-passes") out.push("   This known problem now passes its own check: it may be fixed. Take the 'open' mark off.");
    if (r.result === "not-in-version") out.push(`   This game version does not have: ${(r.missing ?? []).join(", ")}`);
    if (r.error && (r.result === "fail" || r.result === "broken")) out.push(`   What happened: ${r.error}`);
  }
  for (const r of rows.filter((x) => x.feel)) out.push("", ...feelLines(r.feel));
  fs.writeFileSync(path.join(outDir, "report.txt"), out.join("\n") + "\n");
}

function feelLines(f) {
  return [f.title, ...f.rows.map((row) => "  " + row.join("   ")), ...(f.notes ?? []).map((n) => "  " + n)];
}


// ---- ENGINE LAWS grid: rows = areas, columns = laws 1..5. Laws 1-3 come from checks (law: N); laws 4-5 from out/shape.json (the static scan; hints, not proof).
function readShape(outDir) {
  try { return JSON.parse(fs.readFileSync(path.join(outDir, "shape.json"), "utf8")); } catch { return null; }
}
function lawCell(rows, shape, areaId, law) {
  if (law.kind === "scan") {
    const sig = shape?.areas?.[areaId]?.[`law${law.id}`]?.signals;
    if (typeof sig !== "number" || !Number.isFinite(sig)) return "?";
    return sig > 0 ? `~${sig}` : "ok";
  }
  const mine = rows.filter((r) => r.area === areaId && Number(r.law) === law.id && r.group !== "feel");
  if (!mine.length) return "?";
  if (mine.some((r) => r.result === "broken")) return "BROKEN";
  if (mine.some((r) => r.result === "fail")) return "FAIL";
  if (mine.some((r) => r.result === "open")) return "open";
  if (mine.every((r) => r.result === "not-in-version")) return "n/a";
  return "ok";
}
export function lawsGrid(rows, outDir, withNotes) {
  const shape = readShape(outDir);
  const W = 12;
  const out = ["ENGINE LAWS  (five promises the engine keeps; npm run help -- laws explains them)"];
  out.push("  " + "".padEnd(10) + LAWS.map((l) => `${l.id}:${l.short}`.padEnd(W)).join(""));
  for (const p of AREAS) {
    out.push("  " + p.name.padEnd(10) + LAWS.map((l) => { const c = lawCell(rows, shape, p.id, l); return colorCell(c, c.padEnd(W)); }).join("").trimEnd());
  }
  out.push(`  ok = every check passes   FAIL = a check fails   open = known problem   ? = no check or no data   ~n = n hints from the scan, not proof${shape ? "" : "   (laws 4-5: no out/shape.json yet)"}`);
  if (withNotes && shape) {
    for (const p of AREAS) for (const l of LAWS.filter((x) => x.kind === "scan")) {
      const d = shape?.areas?.[p.id]?.[`law${l.id}`];
      if (d?.signals > 0) out.push(`  ~ ${p.name} law ${l.id}: ${(d.notes ?? []).slice(0, 3).join("; ")}`);
    }
    const g = shape.global;
    if (g && typeof g === "object") out.push(`  whole game: Math.random calls ${g.mathRandomCalls ?? "?"}, Date.now calls ${g.dateNowCalls ?? "?"}, top-level let ${g.topLevelLet ?? "?"}`);
  }
  return out;
}

/** Print the four-group report. Returns the exit code. */
export function printReport({ data, outDir, srcDir, quiet, title, cmd }) {
  const s = summarize(data.rows);
  const out = [];
  const headline = `The Gauntlet - ${title}`;
  const rulesWord = `RULES ${s.rulesOk} ok, ${s.rulesFail.length} FAIL${s.rulesNA ? `, ${s.rulesNA} not in this version` : ""}`;
  const firstBad = cmd === "selftest" ? 0 : s.rulesFail[0]?.area;
  out.push(headline);
  out.push(`${rulesWord}${firstBad ? `   (see out/ENGINE-MAP.txt area ${firstBad})` : ""}`);
  if (!quiet) {
    for (const p of AREAS) {
      const mine = s.rules.filter((r) => r.area === p.id);
      if (mine.length) out.push(`  [${p.id}] ${p.name}: ${mine.filter((r) => r.result === "ok").length} ok${mine.some((r) => r.result === "fail") ? `, ${mine.filter((r) => r.result === "fail").length} FAIL` : ""}${mine.some((r) => r.result === "not-in-version") ? `, ${mine.filter((r) => r.result === "not-in-version").length} n/a` : ""}`);
    }
  }
  for (const r of s.rulesFail) out.push(...lines2(r));
  if (cmd === "all" || cmd === "laws") out.push(...lawsGrid(data.rows, outDir, cmd === "laws"));
  if (s.reach.length) {
    const bad = s.reach.filter((r) => r.result !== "ok");
    out.push(`REACHABILITY ${s.reach.length - bad.length}/${s.reach.length} ok`);
    for (const r of bad) out.push(...lines2(r));
  }
  if (s.feel.length && !quiet) {
    if (cmd === "feel") for (const r of s.feel) out.push("GAME FEEL  (numbers, not pass/fail)", ...feelLines(r.feel).map((l) => "  " + l));
    else {
      out.push("GAME FEEL  (numbers, not pass/fail; full tables: npm run feel, or out/report.txt)");
      for (const r of s.feel.filter((x) => /how far it gets$/.test(x.feel.title))) {
        const get = (k) => (r.feel.rows.find((row) => row[0].startsWith(k)) ?? [])[1] ?? "?";
        out.push(`  ${r.feel.title.replace(": how far it gets", "")}: median floor ${get("furthest floor (median)")}, died ${get("died")}, extracted ${get("extracted")}, stuck ${get("stood still")}`);
      }
    }
  }
  out.push(`STILL OPEN ${s.open.length} (known problems, not failures)${s.nowPasses.length ? `   NOW PASSING ${s.nowPasses.length}` : ""}`);
  if (!quiet) for (const r of s.open) out.push(`  OPEN [${r.area}] ${r.name}`);
  for (const r of s.nowPasses) out.push(`  NOW-PASSES [${r.area}] ${r.name}  (looks fixed - take its 'open' mark off)`);
  out.push(`BROKEN CHECKS ${s.broken.length}`);
  for (const r of s.broken) out.push(...lines2(r));
  const bad = s.rulesFail.length, br = s.broken.length;
  out.push(br ? `Verdict: ${br} check(s) are BROKEN (the check itself crashed, so those rules were not looked at).${bad ? ` Also ${bad} rule check(s) FAIL.` : ""} Send Dad out/report.txt.`
    : bad ? `Verdict: rules checks pass except ${bad}.` : "Verdict: rules checks pass.");
  out.push(NOT_COVERED);
  console.log(colorize(out.join("\n")));
  fs.mkdirSync(outDir, { recursive: true });
  writeReportFile(outDir, data, headline);
  if (srcDir && cmd !== "selftest") writeEngineMap(outDir, srcDir, data.rows);
  return bad || br ? 1 : 0;
}

/** Compare two result sets; prints changed checks and feel numbers. Exit 1 only if side B has a Rules FAIL or BROKEN. */
export function printCompare(a, b, nameA, nameB) {
  const key = (r) => `${r.area}|${r.name}`;
  const mapA = new Map(a.rows.filter((r) => !r.feel).map((r) => [key(r), r]));
  const mapB = new Map(b.rows.filter((r) => !r.feel).map((r) => [key(r), r]));
  const out = [`The Gauntlet - compare   ${nameA}  ->  ${nameB}`];
  let same = 0;
  const changes = [];
  for (const k of new Set([...mapA.keys(), ...mapB.keys()])) {
    const x = mapA.get(k), y = mapB.get(k);
    if (x && y && x.result === y.result) { same++; continue; }
    const r = y ?? x;
    changes.push(`  [${r.area}] ${r.name}: ${x ? WORD[x.result] : "(missing)"} -> ${y ? WORD[y.result] : "(missing)"}`);
  }
  out.push(changes.length ? `CHANGED ${changes.length}` : "CHANGED 0", ...changes, `same ${same} checks`);
  const feelA = new Map(), feelB = new Map();
  for (const r of a.rows) if (r.feel) for (const row of r.feel.rows) feelA.set(`${r.feel.title}|${row[0]}`, row);
  for (const r of b.rows) if (r.feel) for (const row of r.feel.rows) feelB.set(`${r.feel.title}|${row[0]}`, row);
  if (feelA.size || feelB.size) {
    out.push("", `GAME FEEL            ${nameA}      ${nameB}     change`);
    for (const [k, rowB] of feelB) {
      const rowA = feelA.get(k); const va = rowA?.[1] ?? "-", vb = rowB[1];
      const na = parseFloat(va), nb = parseFloat(vb);
      out.push(`${rowB[0].padEnd(24)} ${String(va).padEnd(9)} ${String(vb).padEnd(9)} ${Number.isFinite(na) && Number.isFinite(nb) ? (nb === na ? "same" : (nb > na ? "+" : "") + +(nb - na).toFixed(2)) : ""}`);
    }
  }
  out.push(NOT_COVERED);
  console.log(out.join("\n"));
  return exitCodeFor(b.rows);
}
