// OPEN: known problems. Each check says what SHOULD be true. While the game is wrong it fails its own expect() and the report
// shows OPEN. When the game is fixed it passes and the report says NOW-PASSES (take the 'open' mark off). Setup mistakes throw a
// plain Error on purpose, so they show as BROKEN and can never pass for a known problem.
// (The Bug Lab keeps its own list of screen-only problems.)
import { expect } from "vitest";
import { check } from "../../lib/check";

const IDLE = { moveX: 0, moveY: 0, lookX: 1, lookY: 0, attack: false, guard: false, dodge: false, interact: false };
const must = (cond: unknown, why: string) => { if (!cond) throw new Error(`setup problem (not the known bug): ${why}`); };

check({
  name: "A quick second swing during the cooldown still counts",
  area: "controls",
  group: "open",
  ifBroken: "Fast clicking feels broken: the second click is thrown away.",
  open: "You click, then click again very fast while the first swing is still cooling down: the second swing never happens (E:1717 only swings on the release frame).",
  run: ({ E, drive }) => {
    let run: any = { ...E.createDeepSignalRun(drive.profileWithFloors(1), 1, "playing"), enemies: [] };
    let swings = 0;
    let lastCooldown = run.player.attackCooldownMs;
    const step = (input: any) => {
      run = drive.frame(run, input);
      if (run.player.attackCooldownMs > lastCooldown) swings++; // a swing sets the cooldown back up
      lastCooldown = run.player.attackCooldownMs;
    };
    const click = () => { for (let i = 0; i < 3; i++) step({ attack: true }); step({ attack: false }); };
    click();
    must(swings === 1 && run.player.attackCooldownMs > 150, "the first swing did not start a cooldown");
    for (let i = 0; i < 6; i++) step({}); // about 100 ms later
    must(run.player.attackCooldownMs > 0, "cooldown already over, so this is not a click during the cooldown");
    for (let i = 0; i < 3; i++) step({ attack: true });
    step({ attack: false }); // released while cooling down
    for (let i = 0; i < 60; i++) step({}); // wait well past the cooldown
    expect(swings, "swings after two clicks").toBe(2);
  },
});

check({
  name: "After a dash ends and the hero stands still, the feet stop moving",
  area: "controls",
  group: "open",
  ifBroken: "The walking animation keeps playing while the hero stands still after a dash.",
  open: "After a dash the hero's stored speed stays at 435, so the walk animation (it reads speed above 10) keeps stepping in place (E:1672-1676, BuriedComplexGame.tsx:778).",
  run: ({ E, drive }) => {
    let run: any = { ...E.createDeepSignalRun(drive.profileWithFloors(1), 1, "playing"), enemies: [] };
    run = drive.frame(run, { dodge: true });
    must(run.player.dodgeMs > 0 && Math.hypot(run.player.vx, run.player.vy) > 400, "the dash did not start");
    for (let i = 0; i < 60; i++) run = drive.frame(run, IDLE); // about one second, dash lasts 210 ms
    must(run.player.dodgeMs === 0, "the dash never ended");
    expect(Math.hypot(run.player.vx, run.player.vy)).toBeLessThanOrEqual(10);
  },
});

check({
  name: "Gear left in the pack because the vault was full is still there after DEPLOY",
  area: "rewards",
  group: "open",
  ifBroken: "Loot that did not fit in a full vault is silently lost when you start the next run.",
  open: "Extracting with a full vault leaves items in the pack (the game says so), but starting the next run begins with an empty pack, so they are gone (E:1438 builds a fresh run, carriedGear is []).",
  run: ({ E, S, drive }) => {
    const gear = (id: string): any => ({ ...E.makeGear(1, "weapon", "Common"), id, baseKey: `test:${id}`, count: 1, ascensionRank: 0 });
    const full = Array.from({ length: 256 }, (_, i) => gear(`fill-${i}`));
    const profile = { ...drive.profileWithFloors(1), bankedGear: full };
    const run: any = { ...E.createDeepSignalRun(profile, 1, "playing"), carriedGear: [gear("pack-a"), gear("pack-b")] };
    const out = E.extractFromCave(run);
    must(out.status === "escaped" && out.carriedGear.length === 2, "the items should have stayed in the pack after extract");
    const next = E.startDeepSignalRun(out, 1);
    const items = (r: any) => r.profile.bankedGear.reduce((s: number, g: any) => s + g.count, 0) + r.carriedGear.reduce((s: number, g: any) => s + g.count, 0);
    expect(items(next), "vault plus pack after DEPLOY").toBe(items(out));
  },
});

check({
  name: "A normal enemy on a deep floor takes a level-1 hero no more than 25 hits",
  area: "combat",
  group: "open",
  ifBroken: "Deep floors would be unbeatable without a lot of grinding: enemies have far more health than the hero can scratch.",
  open: "Enemy health grows 16% of the floor-1 value per floor (about 10x by floor 59, 17x by floor 100) while a level-1 hero hits for about 26 all game, so a brute needs 30+ hits (E:1145).",
  run: ({ E, drive }) => {
    const profile: any = drive.profileWithFloors(100);
    const attack = E.computePlayerMaxStats(1, profile.stats, profile.equippedGear, profile.slotUpgradeLevels).totalAttack;
    must(attack >= 10 && attack <= 100, `unexpected hero attack ${attack}`);
    let worst = { hits: 0, kind: "", floor: 0 };
    for (const floor of [51, 53, 55, 57, 59]) { // floor 60 itself is a boss floor; 59 is the last normal floor before it
      const run: any = E.createDeepSignalRun(profile, floor, "playing");
      for (const e of run.enemies) {
        if (e.kind === "boss" || e.kind === "bandit" || e.kind === "dummy") continue;
        const hits = Math.ceil(e.maxHealth / attack);
        if (hits > worst.hits) worst = { hits, kind: e.kind, floor };
      }
    }
    must(worst.hits > 0, "no normal enemy found on the deep floors");
    expect(worst.hits, `most hits needed: ${worst.kind} on floor ${worst.floor}`).toBeLessThanOrEqual(25);
  },
});

check({
  name: "A floor-100 boss hit can be survived at least 3 times at 250 health",
  area: "combat",
  group: "open",
  ifBroken: "The last boss could kill the hero in one or two hits, whatever the player does.",
  open: "The final boss hits for about 550 on floor 100 (E:1243), so 250 health lasts half a hit.",
  run: ({ E, drive }) => {
    const run: any = E.createDeepSignalRun(drive.profileWithFloors(100), 100, "playing");
    const boss = run.enemies.find((e: any) => e.kind === "boss");
    must(boss && boss.damage > 0, "no damaging boss on floor 100");
    // a real hit: the boss swing lands this frame, hero at 10000 health so we can read how much it takes
    const hero = { ...run.player, x: 200, y: 200, health: 10000, maxHealth: 10000, invulnerableMs: 0 };
    const hit = { ...run, player: hero, enemies: [{ ...boss, x: 230, y: 200, windupMs: 5, attackCooldownMs: 0, stunMs: 0 }] };
    const after = drive.frame(hit, IDLE);
    const lost = 10000 - after.player.health;
    must(lost > 0, "the boss swing did not land in the test");
    expect(Math.floor(250 / lost), `hits survived with 250 health (one hit takes ${lost})`).toBeGreaterThanOrEqual(3);
  },
});

check({
  name: "A broken frame time (not a number) does not wreck the hero",
  area: "controls",
  group: "open",
  ifBroken: "One bad clock reading could turn your hero's numbers into NaN and freeze the game.",
  open: "stepDeepSignalRun clamps dt with Math.min(50, Math.max(0, dt)); NaN passes straight through (E:1622). The screen only sends real numbers, so low risk.",
  run: ({ E, drive, problems }) => {
    let run = E.createDeepSignalRun(drive.profileWithFloors(1), 1, "playing");
    run = E.stepDeepSignalRun(run, IDLE, NaN);
    run = E.stepDeepSignalRun(run, IDLE, 16);
    expect(problems(run)).toEqual([]);
  },
});

check({
  name: "The floor-70 boss never has more than 6 Demo-Drone bombs alive at once",
  area: "combat",
  group: "open",
  ifBroken: "The swarm keeps growing, so the fight turns into dodging bombs instead of fighting the boss.",
  open: "Dummy's Revenge (vanguard-70) sends 3 Demo-Drones every 2 s with no limit: up to 9 alive at once. The floor-30 boss caps its flyers at 4 and the floor-80 boss caps burrowers at 6, but this one has no cap (E:1962-1969). Each blast is about 207 (62 guarding).",
  run: ({ E, drive, useSeed }) => {
    // Some floor layouts shield the hero (bombs go off on the way), so look at several layouts and take the worst one.
    let most = 0;
    for (const seed of [2, 3, 4, 5, 6]) {
      useSeed(seed);
      let run: any = E.createDeepSignalRun({ ...drive.profileWithFloors(100), level: 70, stats: { healthPoints: 999, damagePoints: 0, agilityPoints: 0 } }, 70, "playing");
      for (let i = 0; i < 400 && run.status !== "playing"; i++) run = drive.frame(run, {}, 16);
      must(run.status === "playing", "the floor-70 fight did not start");
      for (let i = 0; i < 60 * 30; i++) {
        run = drive.frame(run, {}, 16);
        most = Math.max(most, run.enemies.filter((e: any) => e.kind === "demodrone").length);
      }
    }
    must(most > 0, "no Demo-Drones appeared (the boss may not have started)");
    expect(most).toBeLessThanOrEqual(6);
  },
});
