// `npm run help` - explains the Gauntlet in plain words. Reads our own check files as text (it runs nothing of the game),
// so the lists below can never be out of date.
import fs from "node:fs";
import path from "node:path";
import { PARTS, partByN } from "../map/parts.mjs";
import { TESTS_DIR } from "./options.mjs";
import { colorize } from "./color.mjs";

const JOB = {
  1: "Sets up a new run: your hero, the first room and its enemies.",
  2: "The game's heartbeat. Every tiny moment it moves things, runs fights and picks up loot.",
  3: "How hard hits land, who loses health, and what happens when the hero dies.",
  4: "Counting gold and XP, level-ups, and paying for upgrades.",
  5: "Getting out alive: moving what you carried into the safe bank, and what DESCEND keeps.",
  6: "Keeping your progress between visits, and coping with a broken save.",
  7: "Making gear, the vault, equipping, fusing and selling.",
  8: "Floors, bosses, chests and the diamond shop.",
};

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else if (e.name.endsWith(".test.ts")) out.push(p);
  }
  return out;
}
const str = (block, key) => {
  const m = block.match(new RegExp(`\\b${key}:\\s*("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|\`[^\`$]*\`)`));
  if (!m) return null;
  try { return m[1][0] === '"' ? JSON.parse(m[1]) : m[1].slice(1, -1); } catch { return m[1].slice(1, -1); }
};
/** Every check({...}) in our files: { name, part, ifBroken, group, open }. */
export function readChecks() {
  const found = [];
  for (const file of [...walk(path.join(TESTS_DIR, "checks")), ...walk(path.join(TESTS_DIR, "reach"))]) {
    const parts = fs.readFileSync(file, "utf8").split(/\bcheck\(\{/).slice(1);
    for (const block of parts) {
      const name = str(block, "name"); if (!name) continue;
      const partM = block.match(/\bpart:\s*(\d)/);
      found.push({ name, part: partM ? Number(partM[1]) : 0, ifBroken: str(block, "ifBroken") ?? "", group: str(block, "group") ?? "rules", open: str(block, "open") });
    }
  }
  return found;
}

const OVERVIEW = (checks) => {
  const rules = checks.filter((c) => c.group === "rules" || c.group === "shelf");
  const lines = [
    "THE GAUNTLET  - a robot that checks your game's rules, so you can change things without fear.",
    "",
    "RUN IT (from the game folder)",
    "  npm run gauntlet:setup   once, to install the test tools",
    "  npm run gauntlet         everything (about 25 seconds)",
    "  npm test                 just the rules (about 7 seconds)",
    "  npm run test:<part>      one part only: make-run, frame-step, fight, gold-xp,",
    "                           extract-bank, save-load, gear-vault, floors",
    "  npm run feel             bots play your game and report how it feels",
    "  npm run reach            can a player ever meet every item, enemy and boss?",
    "  npm run open             problems we already know about",
    "  npm run compare          the old version next to your changes",
    "",
    `THE 8 PARTS OF YOUR GAME ENGINE  (${rules.length} rule checks in all)`,
    ...PARTS.map((p) => `  ${p.n}. ${p.name} (${rules.filter((c) => c.part === p.n).length} checks): ${JOB[p.n]}`),
    "",
    "HOW TO READ THE REPORT",
    "  ok        the rule holds                    FAIL   a rule is broken - fix it, run again",
    "  OPEN      a known problem, not your fault   BROKEN the check itself crashed - tell Dad",
    "  n/a       this old version doesn't have it  NOW-PASSES a known problem got fixed!",
    "",
    "MORE HELP",
    "  npm run help -- 5        every check in part 5, and what happens if it breaks",
    "  npm run help -- feel     what the bots do        npm run help -- reach   what reach looks for",
    "  npm run help -- open     the known problems      npm run help -- add     how to write your own check",
    "Bots and checks can't tell if the game is FUN. They catch broken rules; you and your friends judge fun.",
  ];
  return lines.join("\n");
};

const PART_PAGE = (n, checks) => {
  const p = partByN(n);
  const mine = checks.filter((c) => c.part === n && c.group !== "open" && c.group !== "reach");
  const fns = [...p.fns, ...(p.extra ?? []).flatMap((x) => x.fns)];
  return [
    `PART ${n}: ${p.name}`, `  ${JOB[n]}`, `  Game code it covers: ${fns.join(", ")}`, "",
    ...mine.flatMap((c) => [`  - ${c.name}`, c.ifBroken ? `      If this breaks: ${c.ifBroken}` : ""].filter(Boolean)),
    "", `Run just this part:  npm run test:${p.dir.replace(/^\d+-/, "")}`,
  ].join("\n");
};

const TOPICS = {
  feel: [
    "BOTS  (npm run feel)",
    "  Four computer players play your game hundreds of times, fast, with no screen:",
    "    masher        presses attack all the time        careful       fights smart, backs off when hurt",
    "    extract-early leaves at the first floor clear    deep-diver    always goes deeper",
    "  They report numbers, not pass/fail: how far they get, where they die or get stuck, time per floor,",
    "  time to kill each enemy, gold and XP per minute, boss win rates, and a power curve (hits to kill vs hits to die).",
    "  Same seed = same numbers, so you can change something and compare: npm run compare",
    "  Careful: a bot that gets stuck looks like a hard floor, and bots can't tell if it's fun.",
  ],
  reach: [
    "REACHABILITY  (npm run reach)",
    "  Plays thousands of seeded drops and runs and asks: can a player EVER meet each item, enemy kind, boss,",
    "  sector and tape? Something nobody can meet is wasted work. It also lists the rare ones.",
    "  Details are written to out/reach-*.txt.",
  ],
  add: [
    "WRITE YOUR OWN CHECK  (a check is a tiny story about one rule)",
    "  1. Copy a file from deploy/tests/checks/<part>/ and change the name.",
    "  2. Write: check({ name: \"Selling pays you gold\", part: 7, ifBroken: \"You would sell things for nothing.\",",
    "       run: ({ E, S }) => { ...set up a little game, do the thing, then expect(...) the result } })",
    "  3. Run it: npm run test:gear-vault   - it should pass.",
    "  4. Break the rule on purpose in a COPY of the game and run again - it must FAIL. A check that never fails proves nothing.",
    "  Rule of thumb: test what the player would notice (gold goes up), not how the code does it.",
  ],
};

export function printHelp(topic, extra = []) {
  const checks = readChecks();
  const t = (topic ?? extra[0] ?? "").toString();
  if (!t) return console.log(colorize(OVERVIEW(checks)));
  if (/^[1-8]$/.test(t)) return console.log(PART_PAGE(Number(t), checks));
  const named = PARTS.find((p) => p.dir.replace(/^\d+-/, "") === t);
  if (named) return console.log(PART_PAGE(named.n, checks));
  if (t === "open") {
    const o = checks.filter((c) => c.group === "open");
    return console.log(["KNOWN PROBLEMS  (npm run open) - not failures; each is OPEN until the game is fixed, then says NOW-PASSES", "",
      ...o.flatMap((c) => [`  - ${c.name}`, `      ${c.open ?? ""}`.trimEnd()]), "", "These are for you and Dad to decide on, one at a time."].join("\n"));
  }
  if (TOPICS[t]) return console.log(TOPICS[t].join("\n"));
  console.log(`I don't know the help topic "${t}". Try: npm run help   or   npm run help -- 5   (1 to 8, feel, reach, open, add)`);
}
