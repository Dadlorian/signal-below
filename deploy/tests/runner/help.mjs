// `npm run help` - explains the Gauntlet in plain words. Reads our own check files as text (it runs nothing of the game),
// so the lists below can never be out of date.
import fs from "node:fs";
import path from "node:path";
import { AREAS, areaById } from "../map/areas.mjs";
import { LAWS } from "../map/laws.mjs";
import { TESTS_DIR } from "./options.mjs";
import { colorize } from "./color.mjs";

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
/** Every check({...}) in our files: { name, area, ifBroken, group, open }. */
export function readChecks() {
  const found = [];
  for (const file of [...walk(path.join(TESTS_DIR, "checks")), ...walk(path.join(TESTS_DIR, "reach"))]) {
    const blocks = fs.readFileSync(file, "utf8").split(/\bcheck\(\{/).slice(1);
    for (const block of blocks) {
      const name = str(block, "name"); if (!name) continue;
      const areaM = block.match(/\barea:\s*"(\w+)"/);
      const lawM = block.match(/\blaw:\s*([1-5])\b/);
      found.push({ name, area: areaM ? areaM[1] : null, law: lawM ? Number(lawM[1]) : null, ifBroken: str(block, "ifBroken") ?? "", group: str(block, "group") ?? "rules", open: str(block, "open") });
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
    "  npm run test:<area>      one area only: world, controls, combat, rewards, gear, profile",
    "  npm run feel             bots play your game and report how it feels",
    "  npm run reach            can a player ever meet every item, enemy and boss?",
    "  npm run laws             the five engine laws, area by area (also shown by npm run gauntlet)",
    "  npm run open             problems we already know about",
    "  npm run compare          the old version next to your changes",
    "",
    `THE 6 AREAS OF YOUR GAME  (${rules.length} rule checks in all)`,
    ...AREAS.flatMap((p) => [`  ${p.id.padEnd(9)} ${p.name} - ${p.tagline}  (${rules.filter((c) => c.area === p.id).length} checks)`, `            ${p.job}`]),
    "",
    "HOW TO READ THE REPORT",
    "  ok        the rule holds                    FAIL   a rule is broken - fix it, run again",
    "  OPEN      a known problem, not your fault   BROKEN the check itself crashed - tell Dad",
    "  n/a       this old version doesn't have it  NOW-PASSES a known problem got fixed!",
    "",
    "MORE HELP",
    "  npm run help -- gear     every check in one area (world, controls, combat, rewards, gear, profile)\n                           and what happens if it breaks",
    "  npm run help -- laws     the five engine laws in plain words",
    "  npm run help -- feel     what the bots do        npm run help -- reach   what reach looks for",
    "  npm run help -- open     the known problems      npm run help -- add     how to write your own check",
    "Bots and checks can't tell if the game is FUN. They catch broken rules; you and your friends judge fun.",
  ];
  return lines.join("\n");
};

const AREA_PAGE = (p, checks) => {
  const mine = checks.filter((c) => c.area === p.id && c.group !== "open" && c.group !== "reach");
  const fns = [...p.fns, ...(p.extra ?? []).flatMap((x) => x.fns)];
  return [
    `AREA ${p.id}: ${p.name} - ${p.tagline}`, `  ${p.job}`, `  Game code it covers: ${fns.join(", ")}`, "",
    ...mine.flatMap((c) => [`  - ${c.name}${c.law ? `  (law ${c.law})` : ""}`, c.ifBroken ? `      If this breaks: ${c.ifBroken}` : ""].filter(Boolean)),
    "", `Run just this area:  npm run test:${p.id}`,
  ].join("\n");
};

const wrap = (text, width = 92, indent = "      ") => {
  const lines = []; let cur = "";
  for (const w of text.split(" ")) { if ((cur + " " + w).length > width && cur) { lines.push(indent + cur); cur = w; } else cur = cur ? cur + " " + w : w; }
  return [...lines, indent + cur];
};
const LAWS_PAGE = (checks) => [
  "THE FIVE ENGINE LAWS  (npm run laws shows which area keeps which law)",
  "  The engine is the part of the game that decides everything. These are five promises it should always keep.",
  "",
  ...LAWS.flatMap((l) => {
    const n = checks.filter((c) => c.law === l.id).length;
    return [`  ${l.id}. ${l.name}`, ...wrap(l.plain), `      ${l.kind === "run" ? `Measured by ${n} checks that really run the game.` : "Measured by a scan that reads the code (hints, not proof): look at the \"N hints\" numbers (npm run laws -- <area> lists them)."}`, ""];
  }),
  "  Grid symbols: ok = every check passes, FAIL = broken promise, open = a known problem, ? = nothing measures it yet,",
  "  N hints = the scan saw N things worth a look (they might be fine; they are NOT failures).",
].join("\n");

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
  field: [
    "FIELD TEST  (node gauntlet.mjs field, run inside deploy/tests; npm run field there too)",
    "  Bot players play WHOLE campaigns, from a fresh save, run after run, carrying gold, levels and gear",
    "  like a real player. Four styles: rusher (always deeper), careful (backs off when hurt), collector",
    "  (grabs loot, opens chests), grinder (banks often). Each plays as a 'new' or a 'good' player",
    "  (slower reactions and worse aim for 'new'). A button-masher is the baseline.",
    "  The report shows hints, not proof: how hard each floor is, how often levels come, how often",
    "  something new turns up, and moments a player might quit. Each hint names the study it comes from.",
    "    --quick         4 players, 1 seed (under a minute). Default: full, 9 players x 3 seeds",
    "    --seeds N       how many seeds          --seed N   the first seed (default 2000)",
    "    --persona NAME  only one style (rusher, careful, collector, grinder, masher)",
    "    --skill new|good  only one skill level",
    "    --trip AREA     a field trip from playtest/areas (start floor, players, goal)   --list  what is in playtest/",
    "  Written to out/field.txt and out/field.json (same seed = same field.json). Not part of 'all'.",
    "  The players, measures and field trips live in playtest/ (yours to extend): node playtest/playtest.mjs help",
    "  Bots can't feel fun: ask real players too.",
  ],
  reach: [
    "REACHABILITY  (npm run reach)",
    "  Plays thousands of seeded drops and runs and asks: can a player EVER meet each item, enemy kind, boss,",
    "  sector and tape? Something nobody can meet is wasted work. It also lists the rare ones.",
    "  Details are written to out/reach-*.txt.",
  ],
  add: [
    "WRITE YOUR OWN CHECK  (a check is a tiny story about one rule)",
    "  1. Copy a file from deploy/tests/checks/<area>/ and change the name.",
    "  2. Write: check({ name: \"Selling pays you gold\", area: \"gear\", ifBroken: \"You would sell things for nothing.\",",
    "       run: ({ E, S }) => { ...set up a little game, do the thing, then expect(...) the result } })",
    "  3. Run it: npm run test:gear   - it should pass.",
    "  4. Break the rule on purpose in a COPY of the game and run again - it must FAIL. A check that never fails proves nothing.",
    "  Rule of thumb: test what the player would notice (gold goes up), not how the code does it.",
  ],
};

export function printHelp(topic, extra = []) {
  const checks = readChecks();
  const t = (topic ?? extra[0] ?? "").toString();
  if (!t) return console.log(colorize(OVERVIEW(checks)));
  const named = areaById(t);
  if (named) return console.log(AREA_PAGE(named, checks));
  if (t === "open") {
    const o = checks.filter((c) => c.group === "open");
    return console.log(["KNOWN PROBLEMS  (npm run open) - not failures; each is OPEN until the game is fixed, then says NOW-PASSES", "",
      ...o.flatMap((c) => [`  - ${c.name}`, `      ${c.open ?? ""}`.trimEnd()]), "", "These are for you and Dad to decide on, one at a time."].join("\n"));
  }
  if (t === "laws") return console.log(LAWS_PAGE(checks));
  if (TOPICS[t]) return console.log(TOPICS[t].join("\n"));
  console.log(`I don't know the help topic "${t}". Try: npm run help   or   npm run help -- gear   (world, controls, combat, rewards, gear, profile, laws, feel, field, reach, open, add)`);
}
