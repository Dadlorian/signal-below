// IDEA LAB (pure functions, no fs, no game code). An idea file (playtest/ideas/<name>.yaml) names a few balance
// numbers to change, with the same section and key names as the game's src/config/balance.yaml, plus "about:" and
// optional "expect:" lines (the son's guess, in his words). The front door (playtest/playtest.mjs idea) uses these to:
//   parseIdea(text)                  -> { about, changes: [{section, key, value, line}], expect: [text], errors: [] }
//   balanceRules(balanceTsText)      -> { section: { key: {value, min, max, whole} } }   read as TEXT from balance.ts
//   balanceKeys(balanceYamlText)     -> { section: { key: value } }                       read as TEXT from balance.yaml
//   checkIdea(idea, rules, keys)     -> [plain error lines naming the idea's line]        (empty = fine)
//   mergeBalance(yamlText, changes, name) -> the new balance.yaml text (comments kept, only the changed values differ)
//   checkExpect(line, before, after) -> { verdict, said, measure, before, after, few }   ("Did your guess come true?")
//   twoAtOnce(changes)               -> a plain warning when an idea changes more than one setting, else null
// Nothing here runs the game's code: balance.ts is read as plain text, never imported.

const NUM = /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;
const KEY = /^[A-Za-z0-9_]+$/;
const stripComment = (s) => { const i = s.search(/(^|\s)#/); return (i < 0 ? s : s.slice(0, i)).replace(/\s+$/, ""); };
const unquote = (s) => { const t = s.trim(); return (t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")) ? t.slice(1, -1) : t; };

/** the idea file: top level "about: text", "expect:" with "- text" lines under it, and balance sections with "  key: number" lines */
export function parseIdea(text) {
  const out = { about: "", changes: [], expect: [], errors: [] };
  if (typeof text !== "string") { out.errors.push("the idea file could not be read"); return out; }
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  let block = null; // "expect" | a section name
  lines.forEach((raw, i) => {
    const no = i + 1;
    if (/^\s*\t/.test(raw)) { out.errors.push(`line ${no}: a tab is used for indenting; use 2 spaces`); return; }
    if (/^\s*#/.test(raw) || !raw.trim()) return;
    const indent = /^ */.exec(raw)[0].length;
    if (indent === 0) {
      const m = /^([A-Za-z0-9_]+):(.*)$/.exec(raw);
      if (!m) { out.errors.push(`line ${no}: I can't read "${raw.trim().slice(0, 40)}". A line here looks like "about: ..." or "bossHealth:"`); block = null; return; }
      const [, k, restRaw] = m, rest = restRaw.trim();
      if (k === "about") { out.about = unquote(stripComment(rest) || ""); block = null; return; }
      if (k === "expect") { block = "expect"; if (stripComment(rest)) out.errors.push(`line ${no}: put each guess on its own line under "expect:", starting with "- "`); return; }
      if (stripComment(rest)) { out.errors.push(`line ${no}: "${k}:" is a section; put its settings on the lines under it, like "  ${k === "bossHealth" ? "50" : "someName"}: 123"`); block = null; return; }
      block = k; return;
    }
    if (!block) { out.errors.push(`line ${no}: this line is indented but there is no section line above it (like "bossHealth:")`); return; }
    if (block === "expect") {
      const m = /^\s*-\s+(.*)$/.exec(raw);
      if (!m) { out.errors.push(`line ${no}: a guess under "expect:" starts with "- " (like "  - floor 50 boss: fewer deaths")`); return; }
      const t = unquote(m[1].trim());
      if (t) out.expect.push(t);
      return;
    }
    const m = /^\s+"?([A-Za-z0-9_]+)"?\s*:(.*)$/.exec(raw);
    if (!m) { out.errors.push(`line ${no}: a setting looks like "  name: number" (got "${raw.trim().slice(0, 40)}")`); return; }
    const key = m[1], v = stripComment(m[2]).trim();
    if (!NUM.test(v)) { out.errors.push(`line ${no}: ${block}.${key} needs a number (got "${v.slice(0, 30)}")`); return; }
    if (out.changes.some((c) => c.section === block && c.key === key)) { out.errors.push(`line ${no}: ${block}.${key} is set twice; keep one`); return; }
    out.changes.push({ section: block, key, value: Number(v), line: no });
  });
  if (/CHANGE ME/.test(out.about)) out.errors.push(`the about: line still says CHANGE ME; write one short line about your idea`);
  if (!out.errors.length && !out.changes.length) out.errors.push("the idea changes nothing: add a section and a setting, like \"bossHealth:\" then \"  50: 5440\"");
  return out;
}

/** the allowed ranges, read as plain text from balance.ts (the BUILT_IN table: `key: n(value, min, max[, true])`) */
export function balanceRules(tsText) {
  const start = tsText.indexOf("const BUILT_IN = {");
  if (start < 0) throw new Error("could not find the BUILT_IN table in src/config/balance.ts");
  const body = tsText.slice(start, tsText.indexOf("\n};", start));
  const rules = {};
  let section = null;
  for (const line of body.split(/\r?\n/).slice(1)) {
    const s = /^ {2}([A-Za-z0-9_]+): \{/.exec(line);
    if (s) { section = s[1]; rules[section] = {}; }
    if (!section) continue;
    for (const m of line.matchAll(/"?([A-Za-z0-9_]+)"?:\s*n\(([^)]*)\)/g)) {
      const p = m[2].split(",").map((x) => x.trim());
      rules[section][m[1]] = { value: Number(p[0]), min: Number(p[1]), max: Number(p[2]), whole: p[3] === "true" };
    }
  }
  if (!Object.keys(rules).length) throw new Error("could not read any ranges from src/config/balance.ts");
  return rules;
}

/** the sections and keys balance.yaml has right now, with their values */
export function balanceKeys(yamlText) {
  const keys = {}; let section = null;
  for (const raw of yamlText.split(/\r?\n/)) {
    if (/^\s*#/.test(raw) || !raw.trim()) continue;
    const top = /^([A-Za-z0-9_]+):\s*(#.*)?$/.exec(raw);
    if (top) { section = top[1]; keys[section] = {}; continue; }
    const kv = /^\s+"?([A-Za-z0-9_]+)"?\s*:\s*([^#]*)/.exec(raw);
    if (kv && section) keys[section][kv[1]] = Number(kv[2].trim());
  }
  return keys;
}

// the closest real name to a typo (fewest letters to add, remove or swap), if it is close enough to be a typo
const editDistance = (s, u) => { const d = Array.from({ length: s.length + 1 }, (_, i) => [i, ...Array(u.length).fill(0)]); for (let j = 1; j <= u.length; j++) d[0][j] = j; for (let i = 1; i <= s.length; i++) for (let j = 1; j <= u.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (s[i - 1] === u[j - 1] ? 0 : 1)); return d[s.length][u.length]; };
const close = (a, b) => { const n = a.toLowerCase(); let best = null, bd = Infinity; for (const x of b) { const dd = editDistance(n, x.toLowerCase()); if (dd < bd) { bd = dd; best = x; } } return best != null && bd <= Math.max(2, Math.floor(n.length / 3)) ? best : null; };
/** every change must name a real section and key of balance.yaml, and its value must be inside balance.ts's range */
export function checkIdea(idea, rules, keys) {
  const errs = [...idea.errors];
  for (const c of idea.changes) {
    const where = `line ${c.line}: ${c.section}.${c.key}`;
    if (!keys[c.section] || !rules[c.section]) {
      const near = close(c.section, Object.keys(keys));
      errs.push(`line ${c.line}: "${c.section}" is not a section of balance.yaml.${near ? ` Did you mean "${near}"?` : ""} The sections are: ${Object.keys(keys).join(", ")}`);
      continue;
    }
    if (!(c.key in keys[c.section]) || !rules[c.section][c.key]) {
      const near = close(c.key, Object.keys(keys[c.section]));
      errs.push(`${where} is not a setting in balance.yaml.${near ? ` Did you mean "${near}"?` : ""} ${c.section} has: ${Object.keys(keys[c.section]).join(", ")}`.slice(0, 400));
      continue;
    }
    const r = rules[c.section][c.key];
    if (!Number.isFinite(c.value) || c.value < r.min || c.value > r.max) errs.push(`${where} = ${c.value} is outside its allowed range ${r.min} to ${r.max} (today it is ${keys[c.section][c.key]}). The game would ignore it, so the test would be unfair.`);
    else if (r.whole && !Number.isInteger(c.value)) errs.push(`${where} = ${c.value} must be a whole number (no dot), from ${r.min} to ${r.max}`);
  }
  return errs;
}

/** balance.yaml with the idea's values put in: every comment and every other line kept as it is */
export function mergeBalance(yamlText, changes, name) {
  const want = new Map(changes.map((c) => [`${c.section}.${c.key}`, c.value]));
  const done = new Set();
  const eol = yamlText.includes("\r\n") ? "\r\n" : "\n";
  let section = null;
  const lines = yamlText.split(/\r?\n/).map((raw) => {
    if (/^\s*#/.test(raw) || !raw.trim()) return raw;
    const top = /^([A-Za-z0-9_]+):\s*(#.*)?$/.exec(raw);
    if (top) { section = top[1]; return raw; }
    const kv = /^(\s+"?([A-Za-z0-9_]+)"?\s*:\s*)([^#\s]+)(.*)$/.exec(raw);
    if (!kv || !section) return raw;
    const id = `${section}.${kv[2]}`;
    if (!want.has(id)) return raw;
    done.add(id);
    return `${kv[1]}${want.get(id)}${kv[4]}  # IDEA ${name}: was ${kv[3]}`;
  });
  const missing = [...want.keys()].filter((k) => !done.has(k));
  if (missing.length) throw new Error(`could not find ${missing.join(", ")} in balance.yaml`);
  return [`# SCRATCH COPY for the idea "${name}" (made by playtest.mjs idea). Not the real game file.`, ...lines].join(eol);
}

// ---------- "Did your guess come true?" ----------
const median = (a) => { const s = a.filter((x) => Number.isFinite(x)).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const realGroups = (d) => { const all = Object.entries(d?.groups ?? {}); const r = all.filter(([k]) => !k.startsWith("masher/")); return (r.length ? r : all).map(([, g]) => g); };
const gm = (d, fn) => median(realGroups(d).map(fn));
function poolFloors(d, lo, hi) {
  let a = 0, dd = 0, n = 0, flo = 0, anx = 0, bor = 0;
  for (const g of realGroups(d)) for (let f = lo; f <= hi; f++) {
    const r = g.M1?.hazard?.[f]; if (r) { a += r.attempts; dd += r.deaths; }
    const e = g.M2?.feel?.[f]; if (e) { n += e.n; flo += e.flow * e.n; anx += e.anxiety * e.n; bor += e.boredom * e.n; }
  }
  return { a, d: dd, n, death: a ? dd / a : null, flow: n ? flo / n : null, hard: n ? anx / n : null, easy: n ? bor / n : null };
}
const P = (x) => (x == null ? "-" : `${Math.round(x * 1000) / 10}%`);
const F = (x) => (x == null ? "-" : String(Math.round(x * 10) / 10));

const DOWN = /\b(fewer|less|lower|down|shorter|smaller|drops?|weaker|quicker|faster|sooner|easier)\b/;
const UP = /\b(more|higher|up|longer|bigger|deeper|further|farther|harder|slower|stronger|rises?)\b/;
const SAME = /\b(same|no change|unchanged|not change|stays?)\b/;

/** which measure a guess talks about: [name, get(d) -> {v, n}, unit ("share"|"min"|"floor"|"count"), "time" when faster = lower] */
function subjectOf(t) {
  const fr = /\bfloors?\s+(\d+)\s*(?:-|to|through)\s*(\d+)/.exec(t), f1 = /\bfloor\s+(\d+)/.exec(t);
  const lo = fr ? +fr[1] : f1 ? +f1[1] : null, hi = fr ? +fr[2] : lo;
  const where = lo == null ? "" : lo === hi ? ` on floor ${lo}` : ` on floors ${lo}-${hi}`;
  const pf = (k) => (d) => { const p = poolFloors(d, lo, hi); return { v: p[k], n: k === "death" ? p.a : p.n }; };
  if (/too hard/.test(t) && lo != null) return [`tries that looked "too hard"${where}`, pf("hard"), "share"];
  if (/too easy|bor/.test(t) && lo != null) return [`tries that looked "too easy"${where}`, pf("easy"), "share"];
  if (/\bflow/.test(t) && lo != null) return [`tries in the "flow zone"${where}`, pf("flow"), "share"];
  if (/\bruns?\b.*\bbeat|\btries\b.*\bbeat/.test(t) && lo != null) return [`runs needed to beat the floor ${lo} boss`, (d) => ({ v: gm(d, (g) => g.M11?.runsToBeatBoss?.[lo]), n: realGroups(d).filter((g) => g.M11?.runsToBeatBoss?.[lo] != null).length * 10 }), "count"];
  if (/close call|clutch|tension/.test(t)) return ["close calls per game-hour", (d) => ({ v: gm(d, (g) => g.M9?.clutchPerHour), n: 99 }), "count"];
  if (/nothing gained|empty death|gave nothing|nothing back/.test(t)) return ["deaths with nothing gained", (d) => ({ v: gm(d, (g) => g.M6?.share), n: 99 }), "share"];
  if (/(death|die|dying|killed|easier|harder|deadly|danger)/.test(t) && lo != null) return [`deaths per try${where}`, pf("death"), "share"];
  if (/level/.test(t) && /wait|drought|gap/.test(t)) return ["longest wait for a level-up", (d) => ({ v: gm(d, (g) => g.M4?.longestDroughtMin), n: 99 }), "min", "time"];
  if (/level/.test(t)) return ["game-minutes per late level-up", (d) => ({ v: gm(d, (g) => g.M4?.lateMinutes), n: 99 }), "min", "time"];
  if (/nothing new|stretch/.test(t)) return ["longest stretch with nothing new", (d) => ({ v: gm(d, (g) => g.M5?.longestGapMin), n: 99 }), "min", "time"];
  if (/no new floor|stall|stuck|plateau/.test(t)) return ["runs in a row with no new floor", (d) => ({ v: gm(d, (g) => g.M7?.plateauRuns), n: 99 }), "count"];
  if (/reward/.test(t)) return ["rewards per game-minute", (d) => ({ v: gm(d, (g) => g.M5?.perMinute), n: 99 }), "count"];
  if (/gear.*(worn|equip)|(worn|equip).*gear/.test(t)) return ["gear that ever got worn", (d) => ({ v: gm(d, (g) => g.M5?.equippedShare), n: 99 }), "share"];
  if (/\bwins?\b|beat floor 100|beat the game/.test(t)) return ["campaigns that beat floor 100", (d) => ({ v: d?.overview?.wins, n: 99 }), "count"];
  if (/new player|newbie|beginner/.test(t) && /deep|far|floor/.test(t)) return ["how deep a new player gets", (d) => ({ v: d?.overview?.newFurthest, n: 99 }), "floor"];
  if (/deep|far|further|floor reached|how deep/.test(t)) return ["how deep a good player gets", (d) => ({ v: d?.overview?.goodFurthest, n: 99 }), "floor"];
  if (/warning/.test(t)) return ["warnings", (d) => ({ v: (d?.warnings ?? []).length, n: 99 }), "count"];
  return null;
}

// guesses about these are counted per floor: without a floor number the checker can't pick the floors
const NEEDS_FLOOR = /(death|die|dying|killed|deadly|danger|\bflow|too hard|too easy|bor)/;

/** one "expect:" line against the before and after field.json. verdict: "yes" | "no" | "same" | "cant" */
export function checkExpect(line, before, after) {
  const t = String(line).toLowerCase();
  const s = subjectOf(t);
  const tail = t.includes(":") ? t.slice(t.lastIndexOf(":") + 1) : t;
  if (!s && NEEDS_FLOOR.test(t)) return { verdict: "cant", said: line, why: `can't check this one automatically: deaths, flow, too hard and too easy are counted per floor, so say which floors. Like "floors 31-40: fewer deaths" or "floor 50 boss: fewer deaths".` };
  let dir = SAME.test(tail) ? 0 : DOWN.test(tail) ? -1 : UP.test(tail) ? +1 : SAME.test(t) ? 0 : DOWN.test(t) ? -1 : UP.test(t) ? +1 : null;
  if (!s) return { verdict: "cant", said: line, why: "can't check this one automatically (I don't know which measure it is about). Use the words listed in the idea template, or look at the charts yourself." };
  const [name, get, unit] = s;
  // "easier/harder" on a deaths measure means fewer/more deaths; "more flow" etc. read as written
  if (/\beasier\b/.test(tail) && name.startsWith("deaths")) dir = -1;
  if (/\bharder\b/.test(tail) && name.startsWith("deaths")) dir = +1;
  // a time measure: "more level-ups" / "more often" means fewer minutes each
  if (s[3] === "time" && /\bmore (level|often)|\bmore frequent/.test(t)) dir = -1;
  if (dir == null) return { verdict: "cant", said: line, measure: name, why: `can't check this one automatically (say which way: "more", "fewer", "shorter", "same"). Measure: ${name}.` };
  const a = get(before), b = get(after);
  const fmt = unit === "share" ? P : unit === "floor" ? (x) => (x == null ? "-" : `floor ${F(x)}`) : unit === "min" ? (x) => (x == null ? "-" : `${F(x)} min`) : F;
  if (a.v == null || b.v == null || !Number.isFinite(+a.v) || !Number.isFinite(+b.v)) return { verdict: "cant", said: line, measure: name, why: `can't check this one automatically: no numbers for "${name}" in ${a.v == null ? "the before" : "the after"} run (did the bots get there?).` };
  const few = Math.min(a.n ?? 0, b.n ?? 0) < 10;
  // two numbers that differ but look the same after rounding: show them with more digits
  const r2 = (z) => Math.round(z * 1000) / 1000;
  const show = (x, y) => (fmt(x) === fmt(y) && +x !== +y ? [`${fmt(x)} (${r2(x)})`, `${fmt(y)} (${r2(y)})`] : [fmt(x), fmt(y)]);
  const moved = +b.v === +a.v ? 0 : +b.v > +a.v ? +1 : -1;
  // a tiny wobble (2 points for a share, 5% for other numbers) is too small to count either way:
  // a "same" guess is right, and a "more"/"fewer" guess only "barely moved", whichever way it went
  const tiny = unit === "share" ? Math.abs(b.v - a.v) <= 0.02 : Math.abs(b.v - a.v) <= 0.05 * Math.max(Math.abs(a.v), 1);
  const verdict = dir === 0 ? (tiny ? "yes" : "no") : moved === 0 ? "same" : tiny ? "barely" : moved === dir ? "yes" : "no";
  const [sa, sb] = show(a.v, b.v);
  return { verdict, said: line, measure: name, before: sa, after: sb, few };
}

/** more than one setting changed: not a one-change fair test. Returns the warning line, or null */
export function twoAtOnce(changes) {
  const n = (changes ?? []).length;
  if (n < 2) return null;
  const names = changes.map((c) => `${c.section}.${c.key}`);
  return `This idea changes ${n} settings at once (${names.join(", ")}). If the numbers move, you can't tell which change did it. For a fair test, make one idea file per change and run each one.`;
}
