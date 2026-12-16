// REACHABILITY: enemies, bosses, floors (biomes) and signal tapes.
import { check } from "../lib/check";
import { writeNote } from "./note";

const fail = (msg: string) => { throw Object.assign(new Error(msg), { name: "AssertionError" }); };
const SEEDS = 12;

check({
  name: "Every enemy kind in the codex shows up in real floors",
  area: "world",
  group: "reach",
  ifBroken: "Some enemies are in the game's book but players never meet them.",
  needs: ["ENEMY_LORE_CODEX", "createDeepSignalRun", "startDeepSignalRun"],
  run: ({ E, S, drive, useSeed }) => {
    const kinds = Object.keys(E.ENEMY_LORE_CODEX);
    if (kinds.length === 0) fail("the enemy codex is empty or missing");
    const first = new Map<string, string>(); // kind -> where first seen
    const mark = (k: string, where: string) => { if (!first.has(k)) first.set(k, where); };
    const prof = drive.profileWithFloors(100);
    for (let s = 1; s <= SEEDS; s++) {
      for (let f = 1; f <= 100; f++) {
        useSeed(s * 31337 + f);
        const run = E.createDeepSignalRun(prof, f, "playing");
        for (const e of run.enemies) mark(e.kind, `floor ${f}`);
        if (run.currentRoom.rareChest?.isMimic) mark("mimic", `chest on floor ${f}`);
      }
    }
    // the tutorial (new player, intro not watched) holds the training dummy
    useSeed(1);
    const tut = E.startDeepSignalRun(E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "title"));
    for (const e of tut.enemies) mark(e.kind, "tutorial");
    const never = kinds.filter((k) => !first.has(k));
    writeNote("enemies", [
      `ENEMIES: ${kinds.length - never.length}/${kinds.length} kinds seen`,
      ...kinds.map((k) => `  ${k}: ${first.get(k) ?? "NEVER SEEN"}`),
      "  (demodrone and burrower also appear as summons inside boss fights; those fights are not sampled here)",
    ]);
    if (never.length) fail(`never seen: ${never.join(", ")}`);
  },
});

check({
  name: "Every guardian in the roster appears on a boss floor",
  area: "world",
  group: "reach",
  ifBroken: "A guardian written for the game is never fought.",
  needs: ["BOSS_ROSTER", "getBossSpecForFloor"],
  run: ({ E }) => {
    const seenArch = new Set<string>();
    for (let f = 10; f <= 100; f += 10) seenArch.add(E.getBossSpecForFloor(f).archetype);
    const roster = E.BOSS_ROSTER;
    if (!roster?.length) fail("the boss roster is empty or missing");
    const never = roster.filter((b: any) => !seenArch.has(b.archetype)).map((b: any) => `${b.archetype} (${b.name})`);
    writeNote("bosses", [`BOSSES: ${roster.length - never.length}/${roster.length} roster entries come from floors 10..100`, ...roster.map((b: any) => `  ${b.archetype} (${b.name}) floor ${b.floor}`)]);
    // each boss floor must give the roster entry made for that floor
    const wrong: string[] = [];
    for (const b of roster) if (b.floor <= 100 && E.getBossSpecForFloor(b.floor).archetype !== b.archetype) wrong.push(`floor ${b.floor}`);
    if (never.length) fail(`never seen: ${never.join(", ")}`);
    if (wrong.length) fail(`boss floor gives a different boss than the roster entry: ${wrong.join(", ")}`);
  },
});

check({
  name: "Going down from floor 1 to 100 passes through every sector",
  area: "world",
  group: "reach",
  ifBroken: "A sector (and its look and text) exists but players never get there.",
  needs: ["BIOMES", "descendToNextFloor", "startDeepSignalRun"],
  run: ({ E, S, drive, useSeed }) => {
    if (!E.BIOMES?.length) fail("the sector list is empty or missing");
    const seen = new Map<string, number>();
    useSeed(77);
    // the tutorial courtyard is sector 0
    const tut = E.startDeepSignalRun(E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "title"));
    seen.set(tut.currentRoom.biome.id, 0);
    let run = E.createDeepSignalRun(drive.profileWithFloors(100), 1, "playing");
    for (let f = 1; f <= 100; f++) {
      if (!seen.has(run.currentRoom.biome.id)) seen.set(run.currentRoom.biome.id, f);
      if (f < 100) run = drive.atFloorClear(run, "descend");
    }
    if (run.roomIndex !== 99) fail(`chain ended on floor ${run.roomIndex + 1}, not 100`);
    if (!run.currentRoom.isFinalBoss) fail("floor 100 is not the final boss floor");
    const never = E.BIOMES.filter((b: any) => !seen.has(b.id)).map((b: any) => b.id);
    writeNote("sectors", [`SECTORS: ${E.BIOMES.length - never.length}/${E.BIOMES.length} reached by going down 1..100`, ...E.BIOMES.map((b: any) => `  ${b.id}: ${seen.has(b.id) ? "first at floor " + seen.get(b.id) : "NEVER SEEN"}`)]);
    if (never.length) fail(`never seen: ${never.join(", ")}`);
  },
});

check({
  name: "Every signal tape is found on a boss floor",
  area: "world",
  group: "reach",
  ifBroken: "A story tape is placed on a floor where no guardian drops it.",
  needs: ["SIGNAL_TAPES_DB", "createDeepSignalRun"],
  run: ({ E, drive }) => {
    const prof = drive.profileWithFloors(100);
    const bad: string[] = [];
    if (!E.SIGNAL_TAPES_DB?.length) fail("the tape list is empty or missing");
    for (const t of E.SIGNAL_TAPES_DB) {
      const room = E.createDeepSignalRun(prof, t.floorFound, "playing").currentRoom;
      if (!(t.floorFound >= 1 && t.floorFound <= 100 && room.isBossFloor)) bad.push(`${t.id} (floor ${t.floorFound})`);
    }
    const ids = E.SIGNAL_TAPES_DB.map((t: any) => t.id);
    if (new Set(ids).size !== ids.length) bad.push("duplicate tape ids");
    writeNote("tapes", [`TAPES: ${E.SIGNAL_TAPES_DB.length - bad.length}/${E.SIGNAL_TAPES_DB.length} on boss floors`, ...E.SIGNAL_TAPES_DB.map((t: any) => `  ${t.id}: floor ${t.floorFound}`)]);
    if (bad.length) fail(`never seen: ${bad.join(", ")}`);
  },
});
