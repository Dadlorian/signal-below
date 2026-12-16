// THE GAUNTLET - code shape scan. Reads the game's source as TEXT only (never imports or runs it).
// Usage: node shape/scan.mjs [srcDir] [--json outFile]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as R from "./rules.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AREA_IDS = ["world", "controls", "combat", "rewards", "gear", "profile", "other"];
const SKIP_DIRS = new Set(["node_modules", ".git", "assets"]);

function walk(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), base, out); }
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.d\.ts$|\.test\./.test(e.name)) out.push(path.relative(base, path.join(dir, e.name)).split(path.sep).join("/"));
  }
  return out.sort();
}
// Blank out comments, keep line numbers. Strings are left alone except that "//" inside a URL is not a comment.
function stripComments(src) {
  let t = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  return t.split("\n").map((l) => l.replace(/(^|[^:"'`\w\\])\/\/.*$/, "$1")).join("\n");
}
// Top-level functions: starts at column 0, ends at the next column-0 closing brace.
function topFunctions(lines) {
  const fns = [];
  const start = /^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+(\w+)|^(?:export\s+)?const\s+(\w+)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*(?::\s*[\w<>\[\]| ]+)?\s*=>/;
  for (let i = 0; i < lines.length; i++) {
    const m = start.exec(lines[i]);
    if (!m) continue;
    let end = i;
    if (/\{\s*$/.test(lines[i]) || !/[;)]\s*$/.test(lines[i])) {
      for (let j = i + 1; j < lines.length; j++) { if (/^[}\)]/.test(lines[j]) || /^(export |function |const )/.test(lines[j]) && j > i + 0 && /^(export |function )/.test(lines[j])) { end = /^[}\)]/.test(lines[j]) ? j : j - 1; break; } end = j; }
    }
    fns.push({ name: m[1] || m[2], start: i + 1, end: end + 1 });
  }
  return fns;
}
function fnAt(fns, line) { for (const f of fns) if (line >= f.start && line <= f.end) return f; return null; }

function areaFor(file, fnName, text) {
  if (R.SCREEN_FILE.test(file)) { for (const w of R.SCREEN_AREA_WORDS) if (w.re.test(text)) return w.area; return "other"; }
  for (const r of R.AREA_TABLE) {
    if (!r.file.test(file)) continue;
    if (r.fn && !(fnName && r.fn.test(fnName))) continue;
    return r.area;
  }
  return "other";
}

export function scanShape(srcDir) {
  const files = walk(srcDir);
  const areas = {}; for (const id of AREA_IDS) if (id !== "other") areas[id] = { law4: { signals: 0, notes: [] }, law5: { signals: 0, notes: [] } };
  const other = [];
  const all = { law4: [], law5: [] };
  const global = { mathRandomCalls: 0, mathRandomByFile: {}, topLevelLet: 0, topLevelLetList: [], dateNowCalls: 0, performanceNowCalls: 0, evalCalls: 0, bigFunctions: [] };
  const generic = new Map();
  const add = (law, file, line, area, label, fn) => {
    all[law].push({ file, line, area, label, fn: fn || null });
  };

  for (const file of files) {
    const raw = fs.readFileSync(path.join(srcDir, file), "utf8");
    const lines = stripComments(raw).split("\n");
    const fns = topFunctions(lines);
    const isLib = file.startsWith("lib/"), isScreen = R.SCREEN_FILE.test(file), rulesOn = !R.RULE_FILE_SKIP.test(file);

    // global counts (every file)
    let rnd = 0;
    lines.forEach((l, i) => {
      const n = (l.match(/\bMath\.random\s*\(/g) || []).length; rnd += n;
      global.dateNowCalls += (l.match(/\bDate\.now\s*\(/g) || []).length;
      global.performanceNowCalls += (l.match(/\bperformance\.now\s*\(/g) || []).length;
      global.evalCalls += (l.match(/\beval\s*\(|\bnew\s+Function\s*\(/g) || []).length;
      if (isLib && /^(?:export\s+)?let\s+(\w+)/.test(l)) { global.topLevelLet++; global.topLevelLetList.push(`${file}:${i + 1} ${/let\s+(\w+)/.exec(l)[1]}`); }
    });
    if (rnd) { global.mathRandomByFile[file] = rnd; global.mathRandomCalls += rnd; }
    for (const f of fns) { const n = f.end - f.start + 1; if (n > R.BIG_FUNCTION_LINES) global.bigFunctions.push({ file, name: f.name, lines: n }); }

    // law 5: localStorage outside store files (lib and screen)
    if (!R.LOCALSTORAGE.okFile.test(file)) lines.forEach((l, i) => {
      if (R.LOCALSTORAGE.re.test(l)) { const f = fnAt(fns, i + 1); add("law5", file, i + 1, areaFor(file, f?.name, isScreen ? l : l), R.LOCALSTORAGE.label, f?.name); }
    });

    if (!rulesOn) continue;
    const named = new Set();
    lines.forEach((l, i) => {
      const ln = i + 1, f = fnAt(fns, ln);
      for (const r of R.LAW4_RULES) {
        if (r.defLine && r.defLine.test(l)) continue;
        if (/^\s*(?:export\s+)?const\s+[A-Z][A-Z0-9_]*\s*=\s*[\d.]+\s*;/.test(l)) continue; // the one named home of a number
        if (r.re.test(l)) { add("law4", file, ln, r.area || areaFor(file, f?.name, l), r.label, f?.name); named.add(ln); }
      }
      if (isScreen) for (const r of R.LAW5_LINE_RULES) if (r.re.test(l)) {
        add("law5", file, ln, r.area || areaFor(file, f?.name, l), r.label, f?.name);
      }
      // generic repeats (library + engine, not the screen's JSX)
      if (isLib) {
        const t = l.trim();
        if (t.length >= R.GENERIC.minLen && !/^(import|export \{|\/\/|\*|\{|\}|\[)/.test(t) && !/^\s*\{?\s*(id|name|key|label):/.test(t) && /[()*+<>=]/.test(t) && !/^["'`]/.test(t) && !/^(?:export\s+)?const\s+[A-Z][A-Z0-9_]*\s*=/.test(t)) {
          const norm = t.replace(/\d+(\.\d+)?/g, "#").replace(/\s+/g, "");
          if (!generic.has(norm)) generic.set(norm, []);
          generic.get(norm).push({ file, ln, f: f?.name, named: named.has(ln) });
        }
      }
    });

    // law 5: onClick/onKeyDown handlers that build run state by hand
    if (isScreen) {
      const text = lines.join("\n");
      const re = /\bon(?:Click|KeyDown|Change|Pointer\w*)=\{/g; let m;
      while ((m = re.exec(text))) {
        let depth = 1, p = m.index + m[0].length;
        while (p < text.length && depth > 0) { const c = text[p++]; if (c === "{") depth++; else if (c === "}") depth--; }
        const body = text.slice(m.index, p);
        if (R.LAW5_HANDLER.re.test(body)) {
          const ln = text.slice(0, m.index).split("\n").length;
          add("law5", file, ln, areaFor(file, null, body), R.LAW5_HANDLER.label);
        }
      }
    }
  }
  // generic repeated lines, not already named
  for (const [, occ] of generic) {
    const free = occ.filter((o) => !o.named);
    if (occ.length >= R.GENERIC.minCopies && free.length === occ.length)
      for (const o of occ) add("law4", o.file, o.ln, areaFor(o.file, o.f, ""), `same line copied ${occ.length} times in lib/`, o.f);
  }
  // global law-5 helper: line-level duplicates in the same (file,line,label) are collapsed
  for (const law of ["law4", "law5"]) {
    const seen = new Set();
    for (const s of all[law]) {
      const key = `${s.file}:${s.line}:${s.label}`; if (seen.has(key)) continue; seen.add(key);
      const id = s.area;
      const note = `${s.file}:${s.line} ${s.label}`;
      if (id === "other") { other.push({ law, note }); continue; }
      const a = areas[id][law]; a.signals++; a.notes.push(note);
    }
  }
  for (const id of Object.keys(areas)) for (const law of ["law4", "law5"]) areas[id][law].notes = areas[id][law].notes.slice(0, Number(process.env.SHAPE_NOTES || 6));
  global.bigFunctions.sort((a, b) => b.lines - a.lines);
  return { areas, global, other, filesScanned: files.length };
}

// ---- command line ----
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2); let src = null, out = null;
  for (let i = 0; i < args.length; i++) { if (args[i] === "--json") out = args[++i]; else src = args[i]; }
  src = src || path.join(HERE, "..", "..", "..", "project-bolt-stackblitz-starters-kppnjtxg", "project", "src");
  const t0 = Date.now(); const r = scanShape(src);
  console.log(`CODE SHAPE (hints, not pass/fail) - ${r.filesScanned} files, ${Date.now() - t0} ms`);
  for (const [id, a] of Object.entries(r.areas)) {
    console.log(`\n${id.toUpperCase()}  law4 (one place) ${a.law4.signals} | law5 (screen shows) ${a.law5.signals}`);
    for (const n of a.law4.notes.slice(0, 3)) console.log(`   4> ${n}`);
    for (const n of a.law5.notes.slice(0, 3)) console.log(`   5> ${n}`);
  }
  const g = r.global;
  console.log(`\nOTHER (unmapped): ${r.other.length}`); for (const o of r.other.slice(0, 6)) console.log(`   ${o.law}> ${o.note}`);
  console.log(`\nGLOBAL: Math.random ${g.mathRandomCalls} (engine ${g.mathRandomByFile["lib/deep-signal-engine.ts"] || 0}) | top-level let in lib ${g.topLevelLet} [${g.topLevelLetList.join(", ")}] | Date.now ${g.dateNowCalls} | performance.now ${g.performanceNowCalls} | eval/new Function ${g.evalCalls}`);
  console.log(`BIG FUNCTIONS (> ${R.BIG_FUNCTION_LINES} lines): ` + (g.bigFunctions.map((b) => `${b.name} ${b.lines} (${b.file})`).join("; ") || "none"));
  if (out) { fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(out, JSON.stringify(r, null, 2)); console.log(`\nJSON written: ${out}`); }
}
