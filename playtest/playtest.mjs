// PLAYTEST front door. Plain Node, no packages, works on Windows and Linux. It starts the Gauntlet's Field Test
// (deploy/tests/gauntlet.mjs field ...) and never loads your players, measures or areas itself: those run inside
// the Field Test (on the server: inside the locked-down container).
//   node playtest/playtest.mjs help
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderCompareHtml } from "../deploy/tests/field/report-html.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TESTS = path.join(HERE, "..", "deploy", "tests");
const GAUNTLET = path.join(TESTS, "gauntlet.mjs");
const NAME_RE = /^[a-z][a-z0-9-]{0,23}$/;
const KINDS = { player: ["players", ".ts", "new-player.ts"], measure: ["measures", ".mjs", "new-measure.mjs"], area: ["areas", ".ts", "new-area.ts"] };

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
  node playtest/playtest.mjs help             this list
Extra flags go to the Field Test: --seeds N  --seed N  --persona NAME  --skill new|good  --no-color
Names: a-z, 0-9 and -, start with a letter, at most 24 letters.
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
  if (!k) { console.error(`Playtest: new what? Use: new player <name>, new measure <name> or new area <name>`); return 2; }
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
    text = `// ${name.toUpperCase()}: copied from ${dir}/${from}${ext}. Change what you want; the name line already says "${name}".\n` + text;
  } else text = fs.readFileSync(path.join(HERE, "_templates", tpl), "utf8").replaceAll("NAME_HERE", name);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, text);
  console.log(fi >= 0 ? `Made ${rel} (a copy of ${from}). Open it and change what you want.` : `Made ${rel}. Open it and change the lines marked CHANGE ME.`);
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
    console.log(`Picture report: ${file}  (open it in your browser)`);
  } catch (e) { console.log(`Picture report: could not be made (${e.message})`); }
  return Math.max(a, b);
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
else { console.error(`Playtest: I don't know "${cmd}".\n\n${HELP}`); code = 2; }
process.exit(code);
