// Reads the command line and the optional gauntlet.local.json. No shell, no OS-specific syntax.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AREA_IDS } from "../map/areas.mjs";
import { ALL_PERSONAS, SKILLS } from "../field/jobs.mjs";

export const TESTS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const REPO_ROOT = path.resolve(TESTS_DIR, "..", "..");
export const GAME_REL = path.join("project-bolt-stackblitz-starters-kppnjtxg", "project");
export const COMMANDS = ["all", "test", "feel", "reach", "open", "compare", "selftest", "laws", "golden", "balance", "help", "field"];

export const HELP = `The Gauntlet: checks for the game rules.
  node gauntlet.mjs test                 rules checks (all 6 areas)
  node gauntlet.mjs test --area gear     just one area (world, controls, combat, rewards, gear, profile)
  node gauntlet.mjs test --ref 6c0cc18   on a saved version (any git commit, tag or branch)
  node gauntlet.mjs test --src <folder>  on any copy of the game's src folder (what-if lab)
  node gauntlet.mjs open | reach | feel  known problems | does everything show up | game feel
  node gauntlet.mjs compare A B          A and B are a git ref, a folder, or "here" (default: HEAD here)
  node gauntlet.mjs laws                 the five engine laws: which areas keep them (grid)
  node gauntlet.mjs all                  test + reach + feel (+ the laws grid)
  node gauntlet.mjs golden record --ref main   save frame-by-frame fingerprints of scripted runs + a balance table
  node gauntlet.mjs golden check [--src DIR]   play them again and say where the first difference is
  node gauntlet.mjs golden fuzz --seeds 500 [--ref main] [--src DIR]   random replays: main vs this code (or DIR), every frame compared
  node gauntlet.mjs balance              print the balance table in plain words (also saved to out/balance.txt)
  node gauntlet.mjs help [area|laws|feel|field|reach|open|add]   what everything does, in plain words
  node gauntlet.mjs selftest             the Gauntlet checks itself with 5 fake checks
  node gauntlet.mjs field [--quick]      bots play whole campaigns: how the game plays (hints, not proof)
Flags: --no-color  --area ID  --ref X  --src DIR  --runs N  --floors N  --seed N  --contained  --quiet
Field flags: --quick  --seeds N  --persona ${ALL_PERSONAS.join("|")}  --skill ${SKILLS.join("|")}
Playtest (the son's folder playtest/): --trip AREA (a field trip from playtest/areas)  --list (what is in the folder)`;

/** player names in playtest/players (file names only; the host never loads them) */
export function playtestNames(kind) {
  try { return fs.readdirSync(path.join(REPO_ROOT, "playtest", kind)).filter((f) => /^[a-z][a-z0-9-]{0,23}\.(ts|mjs)$/.test(f)).map((f) => f.replace(/\.(ts|mjs)$/, "")); } catch { return []; }
}

const personaNames = () => { const n = playtestNames("players"); return n.length ? n : ALL_PERSONAS; };

function readLocal() {
  try { return JSON.parse(fs.readFileSync(path.join(TESTS_DIR, "gauntlet.local.json"), "utf8")); } catch { return {}; }
}

export function parseOptions(argv) {
  const o = { cmd: null, positional: [], area: null, ref: null, src: null, runs: null, floors: null, seed: null, contained: false, quiet: false, help: false, error: null, quick: false, seeds: null, persona: null, skill: null, trip: null, list: false };
  const local = readLocal();
  const num = (flag, v) => { const n = Number(v); if (!Number.isInteger(n) || n < 0) { o.error = `${flag} needs a whole number (got "${v}")`; return null; } return n; };
  const val = (i, flag) => { if (i + 1 >= argv.length) { o.error = `${flag} needs a value`; return ""; } return argv[i + 1]; };
  for (let i = 0; i < argv.length && !o.error; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") o.help = true;
    else if (a === "--contained") o.contained = true;
    else if (a === "--quiet") o.quiet = true;
    else if (a === "--no-color") o.noColor = true;
    else if (a === "--area") o.area = val(i++, a);
    else if (a === "--runs") o.runs = num(a, val(i++, a));
    else if (a === "--floors") o.floors = num(a, val(i++, a));
    else if (a === "--seed") o.seed = num(a, val(i++, a));
    else if (a === "--seeds") o.seeds = num(a, val(i++, a));
    else if (a === "--ref") o.ref = val(i++, a);
    else if (a === "--src") o.src = val(i++, a);
    else if (a === "--quick") o.quick = true;
    else if (a === "--persona") o.persona = val(i++, a);
    else if (a === "--skill") o.skill = val(i++, a);
    else if (a === "--trip") o.trip = val(i++, a);
    else if (a === "--list") o.list = true;
    else if (a.startsWith("--")) o.error = `I don't know the flag ${a}`;
    else if (!o.cmd) o.cmd = a;
    else o.positional.push(a);
  }
  if (!o.error && !o.help) {
    if (!o.cmd) o.cmd = "test";
    if (!COMMANDS.includes(o.cmd)) o.error = `I don't know the command "${o.cmd}"`;
    else if (o.area !== null && !AREA_IDS.includes(o.area)) o.error = `--area must be one of: ${AREA_IDS.join(", ")} (got "${o.area}")`;
    else if (o.ref && o.src && !(o.cmd === "golden" && o.positional[0] === "fuzz")) o.error = "use --ref or --src, not both";
    else if (o.cmd !== "field" && (o.quick || (o.seeds !== null && !(o.cmd === "golden" && o.positional[0] === "fuzz")) || o.persona !== null || o.skill !== null)) o.error = "--quick, --seeds, --persona and --skill only work with: field (--seeds also with: golden fuzz)";
    else if (o.cmd !== "field" && (o.trip !== null || o.list)) o.error = "--trip and --list only work with: field";
    else if (o.trip !== null && o.skill !== null) o.error = "--trip picks its skills in its area file; leave out --skill (--persona X is fine: only X plays the trip)";
    else if (o.trip !== null && !playtestNames("areas").includes(o.trip)) o.error = `there is no playtest/areas/${o.trip}.ts (see: node playtest/playtest.mjs list)`;
    else if (o.persona !== null && !personaNames().includes(o.persona)) o.error = `--persona must be one of: ${personaNames().join(", ")} (got "${o.persona}")`;
    else if (o.skill !== null && !SKILLS.includes(o.skill)) o.error = `--skill must be one of: ${SKILLS.join(", ")} (got "${o.skill}")`;
    else if (o.seeds === 0) o.error = "--seeds needs at least 1";
    else if (o.positional.length && o.cmd !== "compare" && o.cmd !== "help" && o.cmd !== "laws" && o.cmd !== "golden") o.error = `extra words: ${o.positional.join(" ")}`;
    else if (o.positional.length > 2) o.error = "compare takes at most two things";
    else if (o.cmd === "golden" && (o.positional.length !== 1 || !["record", "check", "fuzz"].includes(o.positional[0]))) o.error = 'golden needs one word: "record", "check" or "fuzz"';
  }
  o.alwaysContained = local.alwaysContained === true;
  if (o.alwaysContained) o.contained = true;
  o.toolsDir = typeof local.toolsDir === "string" ? local.toolsDir : null;
  return o;
}
