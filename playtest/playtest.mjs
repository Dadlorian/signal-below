// PLAYTEST front door. Plain Node, no packages, works on Windows and Linux. It starts the Gauntlet's Field Test
// (deploy/tests/gauntlet.mjs field ...) and never loads your players, measures or areas itself: those run inside
// the Field Test (on the server: inside the locked-down container).
//   node playtest/playtest.mjs help
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderCompareHtml, renderIdeaHtml, traceDigest, verdictCounts } from "../deploy/tests/field/report-html.mjs";
import { parseIdea, balanceRules, balanceKeys, checkIdea, mergeBalance, checkExpect, twoAtOnce } from "../deploy/tests/field/idea.mjs";
import { writeViewer } from "../deploy/tests/field/viewer.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TESTS = path.join(HERE, "..", "deploy", "tests");
const GAUNTLET = path.join(TESTS, "gauntlet.mjs");
const NAME_RE = /^[a-z][a-z0-9-]{0,23}$/;
const KINDS = { player: ["players", ".ts", "new-player.ts"], measure: ["measures", ".mjs", "new-measure.mjs"], area: ["areas", ".ts", "new-area.ts"], idea: ["ideas", ".yaml", "new-idea.yaml"] };
const GAME_SRC = path.join(HERE, "..", "project-bolt-stackblitz-starters-kppnjtxg", "project", "src");
const REPORTS = path.join(HERE, "reports");

const HELP = `PLAYTEST: bots play the game, you read how it feels (hints, not proof).
  node playtest/playtest.mjs                  the whole Field Test (same report as: gauntlet field)
  node playtest/playtest.mjs quick            a short one (about a minute)
  node playtest/playtest.mjs list             what is in the folder: players, measures, areas, BROKEN files
  node playtest/playtest.mjs run <area>       one field trip from areas/ (add --quick for a short one)
  node playtest/playtest.mjs try <player>     a short game with only that player, then its diary: every
                                              floor cleared, its health, and what it chose (descend/extract)
  node playtest/playtest.mjs new player <name>     copy a template to players/<name>.ts
  node playtest/playtest.mjs new player <name> --from collector   start from a player you have instead
  node playtest/playtest.mjs new measure <name>    copy a template to measures/<name>.mjs
  node playtest/playtest.mjs new area <name>       copy a template to areas/<name>.ts (--from boss-50 works too)
  node playtest/playtest.mjs compare [ref]    main (or any saved version) vs your files now (quick; --full)
  node playtest/playtest.mjs new idea <name>       copy a template to ideas/<name>.yaml (a design change to pre-test)
  node playtest/playtest.mjs idea <name> [--quick] [--area <area>] [--persona X]
                                              pre-test an idea: today's game (before) vs a scratch copy with your
                                              idea's numbers (after), same seeds; a before/after picture page
  node playtest/playtest.mjs viewer           remake playtest/reports/index.html: every report on one page
  node playtest/playtest.mjs help             this list
Extra flags go to the Field Test: --seeds N  --seed N  --persona NAME  --skill new|good  --no-color
Names: a-z, 0-9 and -, start with a letter, at most 24 letters.
Viewer: playtest/reports/index.html lists every report (remade after every run).
Your reports: playtest/reports/ (the report plus YOUR MEASURES, and a .html picture report to open in your browser). out/field.txt is the Gauntlet's copy of the plain report.
From the game folder:  npm run playtest   npm run playtest:quick   npm run playtest:list`;

/** run the Gauntlet's Field Test with these words; returns its exit code */
function field(args) {
  const r = spawnSync(process.execPath, [GAUNTLET, "field", ...args], { stdio: "inherit", cwd: TESTS });
  if (r.error) { console.error(`Playtest: could not start the Field Test: ${r.error.message}`); return 2; }
  return r.status ?? 1;
}

function newFile(kind, name, more = []) {
  const k = KINDS[kind];
  const fi = more.indexOf("--from"), from = fi >= 0 ? more[fi + 1] : null;
  if (!k) { console.error(`Playtest: new what? Use: new player <name>, new measure <name>, new area <name> or new idea <name>`); return 2; }
  if (!name || !NAME_RE.test(name)) { console.error(`Playtest: "${name ?? ""}" is not a good name. Use a-z, 0-9 and -, start with a letter, at most 24 letters (like: speed-runner).`); return 2; }
  const [dir, ext, tpl] = k;
  const dest = path.join(HERE, dir, name + ext);
  const rel = path.join("playtest", dir, name + ext);
  if (fs.existsSync(dest)) { console.error(`Playtest: ${rel} is already there. Pick another name, or open that file.`); return 2; }
  let text;
  if (fi >= 0) {
    const src = path.join(HERE, dir, (from ?? "") + ext);
    if (!from || !NAME_RE.test(from) || !fs.existsSync(src)) { console.error(`Playtest: --from what? There is no playtest/${dir}/${from ?? ""}${ext}. See: node playtest/playtest.mjs list`); return 2; }
    text = fs.readFileSync(src, "utf8").replace(new RegExp(`name: "${from}"`, "g"), `name: "${name}"`).replace(/\bcore: [^,}\n]+,?\s*/, "");
    text = `${kind === "idea" ? "#" : "//"} ${name.toUpperCase()}: copied from ${dir}/${from}${ext}. Change what you want${kind === "idea" ? "" : `; the name line already says "${name}"`}.\n` + text;
  } else text = fs.readFileSync(path.join(HERE, "_templates", tpl), "utf8").replaceAll("NAME_HERE", name);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, text);
  console.log(fi >= 0 ? `Made ${rel} (a copy of ${from}). Open it and change what you want.` : `Made ${rel}. Open it and change the lines marked CHANGE ME.`);
  if (kind === "idea") { console.log(`Then pre-test it:  node playtest/playtest.mjs idea ${name} --quick      (a plain error, and nothing runs, if a line is wrong)`); return 0; }
  const next = kind === "area" ? `node playtest/playtest.mjs run ${name} --quick` : kind === "player" ? `node playtest/playtest.mjs try ${name}      (shows what it chose on every floor)` : "node playtest/playtest.mjs quick";
  console.log(`Check it loads:  node playtest/playtest.mjs list      (BROKEN and CHECK lines say what is wrong)\nThen try it:     ${next}`);
  return 0;
}

/** `try <player>`: a quick game with only that player, then a diary read from its trace (plain JSON, no game code) */
function tryPlayer(rest) {
  const [name, ...more] = rest;
  if (!name || !NAME_RE.test(name)) { console.error("Playtest: try which player? Like: node playtest/playtest.mjs try careful"); return 2; }
  if (!fs.existsSync(path.join(HERE, "players", name + ".ts"))) { console.error(`Playtest: there is no playtest/players/${name}.ts. Make one: node playtest/playtest.mjs new player ${name}`); return 2; }
  const code = field(["--quick", "--persona", name, ...more]);
  if (code >= 2) return code;
  const dir = path.join(TESTS, "out", "field");
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.startsWith(`trace-${name}-`) && f.endsWith(".json")).sort(); } catch { /* none */ }
  if (!files.length) { console.log(`\nTRY ${name}: no game came back, so no diary (see BROKEN above).`); return code; }
  const t = JSON.parse(fs.readFileSync(path.join(dir, files[0]), "utf8"));
  const out = ["", `TRY ${name}: its diary (${t.meta.skill} skill, seed ${t.meta.seed}). Every floor it cleared: health, then its choice.`];
  let shown = 0, ext = [], des = [];
  const ev = t.events;
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    if (e.type === "run-start" && shown < 40) out.push(`  run ${e.run} starts on floor ${e.floor}`);
    if (e.type === "death" && shown < 40) out.push(`    floor ${String(e.floor).padStart(3)}  DIED (lowest health ${e.minHpPct}%)`);
    if (e.type !== "floor-clear") continue;
    const next = ev.slice(i + 1).find((x) => x.run === e.run && (x.type === "descend" || x.type === "extract"));
    const choice = next?.type ?? "(game over)";
    (choice === "extract" ? ext : des).push(e.hpPct);
    if (shown++ < 40) out.push(`    floor ${String(e.floor).padStart(3)}  health ${String(e.hpPct).padStart(3)}%  -> ${choice === "extract" ? "EXTRACT" : choice}`);
  }
  if (shown > 40) out.push(`  ... and ${shown - 40} more floors`);
  const range = (a) => (a.length ? `health ${Math.min(...a)}% to ${Math.max(...a)}%` : "never");
  out.push("", `  It chose EXTRACT ${ext.length} times (${range(ext)}) and descend ${des.length} times (${range(des)}).`);
  if (!ext.length) out.push("  It never pressed EXTRACT. If it should have, check what onFloorClear reads (run list: CHECK lines).");
  out.push("  Is that what you wanted? If not, change onFloorClear and try again (same seed = same game).");
  console.log(out.join("\n"));
  return code;
}

const section = (lines, title) => { const i = lines.findIndex((l) => l.startsWith(title)); if (i < 0) return []; const out = [lines[i]]; for (let j = i + 1; j < lines.length && lines[j].trim(); j++) out.push(lines[j]); return out; };
function compare(rest) {
  const full = rest.includes("--full");
  const words = rest.filter((a) => a !== "--full");
  const ref = words[0] && !words[0].startsWith("--") ? words.shift() : "main";
  const extra = [...(full ? [] : ["--quick"]), ...words];
  const txt = path.join(TESTS, "out", "field.txt");
  const read = () => { try { return fs.readFileSync(txt, "utf8").split("\n"); } catch { return []; } };
  const readJson = () => { try { return JSON.parse(fs.readFileSync(path.join(TESTS, "out", "field.json"), "utf8")); } catch { return null; } };
  console.log(`Playtest compare: first ${ref}, then your files now (${full ? "full" : "quick"}).`);
  const a = field(["--ref", ref, ...extra]); if (a >= 2) return a;
  const before = read(), beforeJson = readJson();
  const b = field(extra); if (b >= 2) return b;
  const after = read(), afterJson = readJson();
  const out = ["", `PLAYTEST COMPARE: ${ref} (before) vs your files now (after)`];
  for (const t of ["BIG PICTURE", "PLAYERS"]) {
    const x = section(before, t), y = section(after, t);
    out.push("", `${t}  -- before (${ref})`, ...x.slice(1), `${t}  -- after (your files)`, ...y.slice(1));
  }
  out.push("", "Same lines = the change did not move that number. Hints only: bots cannot feel fun.");
  console.log(out.join("\n"));
  // the side-by-side picture (before vs after, better/worse arrows); made from the two field.json files, plain JSON only
  try {
    const file = path.join(HERE, "reports", `compare-${ref.replace(/[^A-Za-z0-9._-]/g, "-")}-${full ? "full" : "quick"}.html`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, renderCompareHtml(beforeJson, afterJson, { before: ref, after: "your files now", mode: full ? "full" : "quick" }));
    // the numbers behind the page, for the viewer (index.html)
    if (beforeJson && afterJson) fs.writeFileSync(file.replace(/\.html$/, ".json"), JSON.stringify({ kind: "compare", ref, mode: full ? "full" : "quick", before: beforeJson, after: afterJson }, null, 1) + "\n");
    console.log(`Picture report: ${file}  (open it in your browser)`);
  } catch (e) { console.log(`Picture report: could not be made (${e.message})`); }
  return Math.max(a, b);
}

// ---------- IDEA LAB: pre-test a design change (playtest/ideas/<name>.yaml) ----------
/** read and check an idea; never runs anything. Returns { idea, keys, rules, yaml, errors } */
function loadIdea(name) {
  const rel = path.join("playtest", "ideas", `${name}.yaml`), file = path.join(HERE, "ideas", `${name}.yaml`);
  if (!fs.existsSync(file)) return { errors: [`there is no ${rel}. Make one: node playtest/playtest.mjs new idea ${name}`] };
  let yaml, ts;
  try { yaml = fs.readFileSync(path.join(GAME_SRC, "config", "balance.yaml"), "utf8"); ts = fs.readFileSync(path.join(GAME_SRC, "config", "balance.ts"), "utf8"); }
  catch (e) { return { errors: [`could not read the game's src/config/balance.yaml or balance.ts (${e.message})`] }; }
  const idea = parseIdea(fs.readFileSync(file, "utf8"));
  let rules, keys;
  try { rules = balanceRules(ts); keys = balanceKeys(yaml); } catch (e) { return { errors: [e.message] }; }
  return { idea, keys, rules, yaml, rel, errors: checkIdea(idea, rules, keys) };
}

const traceDigestNow = () => {
  const dir = path.join(TESTS, "out", "field");
  try {
    const ts = fs.readdirSync(dir).filter((f) => f.startsWith("trace-") && f.endsWith(".json")).sort().map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
    return traceDigest(ts);
  } catch { return null; }
};
const fieldJsonNow = () => { try { return JSON.parse(fs.readFileSync(path.join(TESTS, "out", "field.json"), "utf8")); } catch { return null; } };

/** `idea <name> [--quick] [--area A] [--persona X]`: before (today's game) vs after (scratch copy with the idea), same seeds */
function ideaRun(rest) {
  const [name, ...more] = rest;
  if (!name || !NAME_RE.test(name)) { console.error("Playtest: idea which one? Like: node playtest/playtest.mjs idea easier-floor-50 --quick   (your ideas are in playtest/ideas/)"); return 2; }
  const quick = more.includes("--quick"), mode = quick ? "quick" : "full";
  const words = more.filter((a) => a !== "--quick" && a !== "--full");
  const ai = words.indexOf("--area"), area = ai >= 0 ? words[ai + 1] : "whole-game";
  if (ai >= 0) words.splice(ai, 2);
  const pi = words.indexOf("--persona"), persona = pi >= 0 ? words[pi + 1] : null;
  if (!area || !NAME_RE.test(area) || !fs.existsSync(path.join(HERE, "areas", `${area}.ts`))) { console.error(`Playtest: --area needs one of your areas (there is no playtest/areas/${area ?? ""}.ts). See: node playtest/playtest.mjs list`); return 2; }
  if (words.includes("--src") || words.includes("--ref") || words.includes("--trip")) { console.error("Playtest: idea picks the game copies itself; leave out --src, --ref and --trip (use --area for a field trip)."); return 2; }
  const L = loadIdea(name);
  if (L.errors.length) {
    const ln = (e) => +(/^line (\d+)/.exec(e)?.[1] ?? 0);
    const errs = [...L.errors].sort((x, y) => ln(x) - ln(y));
    console.error([`Playtest: the idea ${L.rel ?? name} has a problem, so nothing was run:`, ...errs.map((e) => `  ${e}`), ...(L.rel ? ["Fix those lines and run it again. The allowed ranges come from src/config/balance.ts."] : [])].join("\n"));
    return 2;
  }
  const { idea, keys } = L;
  // the scratch copy: the game's src folder, with only balance.yaml changed. His real files are never written.
  const scratch = path.join(TESTS, "out", `idea-${name}`), src = path.join(scratch, "src");
  try {
    fs.rmSync(scratch, { recursive: true, force: true });
    fs.mkdirSync(scratch, { recursive: true });
    fs.cpSync(GAME_SRC, src, { recursive: true });
    fs.writeFileSync(path.join(src, "config", "balance.yaml"), mergeBalance(L.yaml, idea.changes, name));
  } catch (e) { console.error(`Playtest: could not make the scratch copy in ${scratch}: ${e.message}`); return 2; }
  const changes = idea.changes.map((c) => ({ section: c.section, key: c.key, from: keys[c.section][c.key], to: c.value }));
  console.log(`Playtest idea "${name}": ${idea.about || "(no about line)"}`);
  for (const c of changes) console.log(`  ${c.section}.${c.key}: ${c.from} -> ${c.to}`);
  const two = twoAtOnce(changes);
  if (two) console.log(`\n  WAIT: ${two}\n  (It still runs, so you can look. Just don't trust which change did what.)`);
  if (quick) console.log(`\n  QUICK MODE: each bot player plays once (1 seed). Fast, but a number can move by luck. Run it without --quick before you decide.`);
  console.log(`BEFORE = today's game, AFTER = the scratch copy (${path.relative(path.join(HERE, ".."), src)}). Same seeds, same players, ${mode} mode.\n`);
  const base = [...(quick ? ["--quick"] : []), ...(area !== "whole-game" ? ["--trip", area] : []), ...words];
  const t0 = Date.now();
  console.log("---------- BEFORE (today's game) ----------");
  const a = field(base); if (a >= 2) return a;
  const before = fieldJsonNow(), digB = traceDigestNow();
  console.log("\n---------- AFTER (your idea, in the scratch copy) ----------");
  const b = field([...base, "--src", src]); if (b >= 2) return b;
  const after = fieldJsonNow(), digA = traceDigestNow();
  if (!before || !after) { console.error("Playtest: a run wrote no out/field.json, so there is nothing to compare."); return 2; }
  // the AFTER run saved its report as <area>-<mode>-src.*: keep it under the idea's name
  const stem = `idea-${name}${area !== "whole-game" ? `-${area}` : ""}${persona ? `-only-${persona}` : ""}-${mode}`;
  for (const ext of [".txt", ".json", ".html"]) {
    const from = path.join(REPORTS, `${area}-${mode}-src${ext}`);
    try { if (fs.existsSync(from)) fs.renameSync(from, path.join(REPORTS, `${stem}-after${ext}`)); } catch { /* the page still works without it */ }
  }
  console.log(`(The AFTER report above is kept as playtest/reports/${stem}-after.html, next to the idea's page.)`);
  const expect = idea.expect.map((e) => checkExpect(e, before, after));
  const links = [[`${area}-${mode}-here.html`, "BEFORE: the full report of today's game"], [`${stem}-after.html`, "AFTER: the normal Field Test report of the game with your idea in it (every chart, not side by side)"], ["index.html", "the viewer (every report)"]];
  const o = { name, about: idea.about, mode, area, persona, changes, expect, twoAtOnce: two, digestBefore: digB, digestAfter: digA, links };
  const file = path.join(REPORTS, `${stem}.html`);
  try {
    fs.mkdirSync(REPORTS, { recursive: true });
    fs.writeFileSync(file, renderIdeaHtml(before, after, o));
    fs.writeFileSync(path.join(REPORTS, `${stem}.json`), JSON.stringify({ kind: "idea", name, about: idea.about, mode, area, persona, changes, expect, before, after }, null, 1) + "\n");
  } catch (e) { console.log(`Picture report: could not be made (${e.message})`); }
  const v = verdictCounts(before, after);
  const out = ["", `IDEA ${name}: today's game (before) vs your idea (after), ${mode}, same seeds`, `  Measures: ${v.line}`];
  if (expect.length) {
    out.push("  Did your guess come true?");
    const W = { yes: "YES", no: "NO (went the other way)", same: "did not move", barely: "barely moved (too small to count)", cant: "can't check this one automatically" };
    for (const e of expect) {
      out.push(`    ${e.said}  ->  ${W[e.verdict]}${e.before != null ? `  (${e.measure}: ${e.before} -> ${e.after})` : ""}${e.few ? " [few tries]" : ""}`);
      if (e.verdict === "cant" && e.why) out.push(`      ${e.why.replace(/^can't check this one automatically[:,]?\s*/, "").replace(/^\((.*)\)\.?\s*/, "$1. ").replace(/^./, (c) => c.toUpperCase())}`);
    }
    out.push("  (Each guess is checked against the one measure named after it, not against the counts above.)");
  } else out.push("  No expect: lines. Write your guess first next time (see the README).");
  if (two) out.push(`  WAIT: ${changes.length} settings changed at once, so you can't tell which one did this. One idea file per change is a fair test.`);
  if (quick) out.push("  QUICK MODE (1 seed per bot): a first look only, it can be luck. Before you decide, run:", `    node playtest/playtest.mjs idea ${name}${area !== "whole-game" ? ` --area ${area}` : ""}${persona ? ` --persona ${persona}` : ""}`);
  out.push("  Hints from bots, not proof: bots can't feel fun, so play it yourself too.", `  (${Math.round((Date.now() - t0) / 1000)} s for both runs)`, `Idea picture report: ${file}  (before vs after; open it in your browser)`);
  console.log(out.join("\n"));
  return Math.max(a, b);
}

/** the ideas in playtest/ideas: name, about, and OK or the first problem (host only: plain text, nothing runs) */
function listIdeas() {
  let files = [];
  try { files = fs.readdirSync(path.join(HERE, "ideas")).filter((f) => /^[a-z][a-z0-9-]{0,23}\.yaml$/.test(f)).sort(); } catch { /* none */ }
  const L = ["", `IDEAS (${files.length})   ideas/<name>.yaml   pre-test one: node playtest/playtest.mjs idea <name> --quick`];
  for (const f of files) {
    const name = f.replace(/\.yaml$/, ""), r = loadIdea(name);
    const many = !r.errors.length && r.idea.changes.length > 1 ? `  [${r.idea.changes.length} changes at once: not a one-change test]` : "";
    L.push(`  ${name.padEnd(18)}${r.errors.length ? `BROKEN: ${r.errors[0]}` : r.idea.about || "(no about line)"}`.slice(0, 160 - many.length) + many);
  }
  if (!files.length) L.push("  none yet. Make one: node playtest/playtest.mjs new idea my-idea");
  console.log(L.join("\n"));
}

function viewer(alone) {
  const r = writeViewer(REPORTS);
  if (r.ok) console.log(`Viewer: ${r.file}  (${r.count} report${r.count === 1 ? "" : "s"}; open it in your browser)`);
  else console.log(`Viewer: could not be made (${r.error})`);
  return r.ok || !alone ? 0 : 1;
}

const [cmd, ...rest] = process.argv.slice(2);
let code = 0;
if (!cmd || cmd.startsWith("--")) code = field(cmd ? [cmd, ...rest] : []);
else if (cmd === "help" || cmd === "-h") console.log(HELP);
else if (cmd === "quick") code = field(["--quick", ...rest]);
else if (cmd === "list") code = field(["--list", ...rest]);
else if (cmd === "run") {
  const [area, ...more] = rest;
  if (!area || !NAME_RE.test(area)) { console.error("Playtest: run which area? See: node playtest/playtest.mjs list"); code = 2; }
  else if (!fs.existsSync(path.join(HERE, "areas", area + ".ts"))) { console.error(`Playtest: there is no playtest/areas/${area}.ts. Make one: node playtest/playtest.mjs new area ${area}`); code = 2; }
  else code = field(area === "whole-game" ? more : ["--trip", area, ...more]);
}
else if (cmd === "new") code = newFile(rest[0], rest[1], rest.slice(2));
else if (cmd === "try") code = tryPlayer(rest);
else if (cmd === "compare") code = compare(rest);
else if (cmd === "idea") code = ideaRun(rest);
else if (cmd === "viewer") code = viewer(true);
else { console.error(`Playtest: I don't know "${cmd}".\n\n${HELP}`); code = 2; }
if (cmd === "list" && code === 0) listIdeas();
// every run that played (and saved a report) remakes the viewer
if ((!cmd || cmd.startsWith("--") || ["quick", "run", "try", "compare", "idea"].includes(cmd)) && code < 2) viewer(false);
process.exit(code);
