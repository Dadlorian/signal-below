// PLAYTEST front door. Plain Node, no packages, works on Windows and Linux. It starts the Gauntlet's Field Test
// (deploy/tests/gauntlet.mjs field ...) and never loads your players, measures or areas itself: those run inside
// the Field Test (on the server: inside the locked-down container).
//   node playtest/playtest.mjs help
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
  node playtest/playtest.mjs new player <name>     copy a template to players/<name>.ts
  node playtest/playtest.mjs new measure <name>    copy a template to measures/<name>.mjs
  node playtest/playtest.mjs new area <name>       copy a template to areas/<name>.ts
  node playtest/playtest.mjs compare [ref]    main (or any saved version) vs your files now (quick; --full)
  node playtest/playtest.mjs help             this list
Extra flags go to the Field Test: --seeds N  --seed N  --persona NAME  --skill new|good  --no-color
Names: a-z, 0-9 and -, start with a letter, at most 24 letters. Reports: playtest/reports/.
From the game folder:  npm run playtest   npm run playtest:quick   npm run playtest:list`;

/** run the Gauntlet's Field Test with these words; returns its exit code */
function field(args) {
  const r = spawnSync(process.execPath, [GAUNTLET, "field", ...args], { stdio: "inherit", cwd: TESTS });
  if (r.error) { console.error(`Playtest: could not start the Field Test: ${r.error.message}`); return 2; }
  return r.status ?? 1;
}

function newFile(kind, name) {
  const k = KINDS[kind];
  if (!k) { console.error(`Playtest: new what? Use: new player <name>, new measure <name> or new area <name>`); return 2; }
  if (!name || !NAME_RE.test(name)) { console.error(`Playtest: "${name ?? ""}" is not a good name. Use a-z, 0-9 and -, start with a letter, at most 24 letters (like: speed-runner).`); return 2; }
  const [dir, ext, tpl] = k;
  const dest = path.join(HERE, dir, name + ext);
  const rel = path.join("playtest", dir, name + ext);
  if (fs.existsSync(dest)) { console.error(`Playtest: ${rel} is already there. Pick another name, or open that file.`); return 2; }
  const text = fs.readFileSync(path.join(HERE, "_templates", tpl), "utf8").replaceAll("NAME_HERE", name);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, text);
  console.log(`Made ${rel}. Open it and change the lines marked CHANGE ME.`);
  const next = kind === "area" ? `node playtest/playtest.mjs run ${name} --quick` : kind === "player" ? `node playtest/playtest.mjs quick --persona ${name}` : "node playtest/playtest.mjs quick";
  console.log(`Check it loads:  node playtest/playtest.mjs list\nThen try it:     ${next}`);
  return 0;
}

const section = (lines, title) => { const i = lines.findIndex((l) => l.startsWith(title)); if (i < 0) return []; const out = [lines[i]]; for (let j = i + 1; j < lines.length && lines[j].trim(); j++) out.push(lines[j]); return out; };
function compare(rest) {
  const full = rest.includes("--full");
  const words = rest.filter((a) => a !== "--full");
  const ref = words[0] && !words[0].startsWith("--") ? words.shift() : "main";
  const extra = [...(full ? [] : ["--quick"]), ...words];
  const txt = path.join(TESTS, "out", "field.txt");
  const read = () => { try { return fs.readFileSync(txt, "utf8").split("\n"); } catch { return []; } };
  console.log(`Playtest compare: first ${ref}, then your files now (${full ? "full" : "quick"}).`);
  const a = field(["--ref", ref, ...extra]); if (a >= 2) return a;
  const before = read();
  const b = field(extra); if (b >= 2) return b;
  const after = read();
  const out = ["", `PLAYTEST COMPARE: ${ref} (before) vs your files now (after)`];
  for (const t of ["BIG PICTURE", "PLAYERS"]) {
    const x = section(before, t), y = section(after, t);
    out.push("", `${t}  -- before (${ref})`, ...x.slice(1), `${t}  -- after (your files)`, ...y.slice(1));
  }
  out.push("", "Same lines = the change did not move that number. Hints only: bots cannot feel fun.");
  console.log(out.join("\n"));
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
else if (cmd === "new") code = newFile(rest[0], rest[1]);
else if (cmd === "compare") code = compare(rest);
else { console.error(`Playtest: I don't know "${cmd}".\n\n${HELP}`); code = 2; }
process.exit(code);
