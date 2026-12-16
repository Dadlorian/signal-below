// AREA combat: fighting and damage. Rules with hand-worked numbers, not snapshots.
// The swing fires on the button RELEASE (attack true for a few frames, then false) and only when the cooldown is 0.
import { expect } from "vitest";
import { check } from "../../lib/check";

const IDLE = { moveX: 0, moveY: 0, lookX: 1, lookY: 0, attack: false, guard: false, dodge: false, interact: false };

/** A floor-1 run in "playing" with the enemy list replaced by `n` stalkers standing right next to the hero (facing right). */
function fightRun(E: any, drive: any, n: number, floor = 1): any {
  const run: any = E.createDeepSignalRun(drive.profileWithFloors(100), floor, "playing");
  const stalker = run.enemies.find((e: any) => e.kind === "stalker");
  expect(stalker, "a stalker to copy").toBeTruthy();
  const enemies = Array.from({ length: n }, (_, i) => ({ ...stalker, id: 9000 + i, x: run.player.x + 30, y: run.player.y + (i - (n - 1) / 2) * 12 }));
  return { ...run, enemies };
}

/** One swing the way a player does it: hold attack 3 frames, release, then wait out the cooldown. */
function swingOnce(drive: any, run: any, onFrame?: (r: any) => void): any {
  const step = (r: any, input: any) => { const out = drive.frame(r, input); onFrame?.(out); return out; };
  for (let i = 0; i < 3; i++) run = step(run, { attack: true });
  run = step(run, { attack: false });
  for (let i = 0; i < 40 && run.status === "playing" && run.player.attackCooldownMs > 0; i++) run = step(run, {});
  return run;
}

/** Put the stalkers back next to the hero (knock-back pushes them away between swings). */
const reseat = (run: any): any => ({ ...run, enemies: run.enemies.map((e: any, i: number) => ({ ...e, x: run.player.x + 30, y: run.player.y + (i - (run.enemies.length - 1) / 2) * 12 })) });

check({
  name: "A swing at a stalker next to you hurts it, and it dies within a few swings",
  area: "combat",
  ifBroken: "Your sword would pass through enemies, or a normal enemy could never be killed.",
  run: ({ E, drive, problems }) => {
    let run = fightRun(E, drive, 1);
    const hp = run.enemies[0].health; // a floor-1 stalker: 44
    const attack = E.computePlayerMaxStats(run.player.level, run.player.stats, run.equippedGear, run.profile.slotUpgradeLevels).totalAttack;
    // hand-worked bound: one hit does at least 0.9 x attack (weapon multipliers are 0.98 to 1.38; a crit or charge only adds), so
    // ceil(hp / (0.9 x attack)) swings kill it; allow 1 more for rounding.
    const bound = Math.ceil(hp / (0.9 * attack)) + 1;
    run = swingOnce(drive, run);
    expect(run.enemies.length === 0 || run.enemies[0].health < hp, "first swing hurt it").toBe(true);
    let swings = 1;
    while (run.enemies.length > 0 && swings < bound + 5) { run = swingOnce(drive, reseat(run)); swings++; }
    expect(run.enemies.length, "the stalker is dead").toBe(0);
    expect(swings).toBeLessThanOrEqual(bound);
    expect(problems(run)).toEqual([]);
  },
});

check({
  name: "Kills go up by exactly one for each enemy that dies",
  area: "combat",
  ifBroken: "Your kill count, score and XP would be wrong (a kill counted twice, or not at all).",
  run: ({ E, drive }) => {
    let run = fightRun(E, drive, 2);
    const k0 = run.kills;
    let swings = 0;
    const seen: string[] = [];
    const watch = (r: any) => { if (r.kills + r.enemies.length !== k0 + 2) seen.push(`kills ${r.kills}, enemies ${r.enemies.length}`); };
    while (run.enemies.length > 0 && run.status === "playing" && swings < 12) { run = swingOnce(drive, reseat(run), watch); swings++; }
    expect(run.enemies.length).toBe(0);
    expect(run.kills - k0).toBe(2);
    expect(seen, "kills plus enemies left must always add up to 2").toEqual([]);
    // standing around afterwards must not add more kills
    for (let i = 0; i < 30; i++) run = drive.frame(run, IDLE);
    expect(run.kills - k0).toBe(2);
  },
});

check({
  name: "A hero at 0 health is defeated: pack emptied, 40 percent of carried gold goes to the account",
  area: "combat",
  ifBroken: "Dying could keep your loot, lose all your gold, or pay out the wrong share.",
  run: ({ E, drive }) => {
    let run = fightRun(E, drive, 1);
    const pack = [E.makeGear(1)];
    // 1 health, the stalker's swing lands this frame (windup about to finish), 257 carried gold: 257 x 0.4 = 102.8 -> 102
    run = { ...run, player: { ...run.player, health: 1, invulnerableMs: 0 }, enemies: [{ ...run.enemies[0], windupMs: 5, attackCooldownMs: 0 }], carriedGold: 257, carriedGear: pack, carriedDiamonds: 4 };
    const bank0 = run.profile.gold;
    run = drive.frame(run, IDLE);
    expect(run.status).toBe("defeated");
    expect(run.player.health).toBe(0);
    expect(run.carriedGold).toBe(0);
    expect(run.carriedGear).toEqual([]);
    expect(run.carriedDiamonds).toBe(0);
    expect(run.profile.gold - bank0).toBe(102);
    expect(run.lostGearCount).toBe(1);
  },
});

check({
  name: "Guarding never costs more health than the same fight without guarding",
  area: "combat",
  ifBroken: "The guard button would not protect you, or would make hits hurt more.",
  run: ({ E, drive, useSeed }) => {
    const lost = (seed: number, guard: boolean): number => {
      useSeed(seed);
      let run = fightRun(E, drive, 1, 3);
      run = { ...run, enemies: [{ ...run.enemies[0], attackCooldownMs: 0 }] };
      const hp0 = run.player.health;
      for (let i = 0; i < 150; i++) run = drive.frame(run, { guard });
      return hp0 - run.player.health;
    };
    let sawDamage = false;
    for (const seed of [1, 2, 3, 4, 5]) {
      const open = lost(seed, false), guarded = lost(seed, true);
      expect(guarded, `seed ${seed}`).toBeLessThanOrEqual(open);
      if (open > 0) sawDamage = true;
    }
    expect(sawDamage, "the unguarded hero must actually get hurt, or this proves nothing").toBe(true);
  },
});

check({
  name: "A boss spawns with the boss health for its floor",
  area: "combat",
  ifBroken: "Bosses would be too weak or too strong for their floor.",
  needs: ["getBossMaxHpForFloor"],
  run: ({ E, drive }) => {
    for (let floor = 10; floor <= 100; floor += 10) {
      const run: any = E.createDeepSignalRun(drive.profileWithFloors(100), floor, "playing");
      const bosses = run.enemies.filter((e: any) => e.kind === "boss");
      expect(bosses.length, `floor ${floor}: one boss`).toBe(1);
      expect(bosses[0].maxHealth, `floor ${floor}`).toBe(E.getBossMaxHpForFloor(floor));
      expect(bosses[0].health, `floor ${floor}`).toBe(bosses[0].maxHealth);
    }
  },
});

check({
  name: "Better gear never lowers your health, stamina, attack or speed",
  area: "combat",
  ifBroken: "Equipping or upgrading gear could make the hero weaker.",
  run: ({ E, drive }) => {
    const base: any = drive.profileWithFloors(1);
    const stats = base.stats;
    const slots = ["weapon", "helmet", "ring", "necklace", "shoes"].filter((s) => (E.ALL_GEAR_SLOTS as string[]).includes(s));
    expect(slots.length).toBeGreaterThan(0);
    const geq = (a: any, b: any) => { for (const k of ["maxHealth", "maxStamina", "totalAttack", "moveSpeedBonus"]) expect(a[k], k).toBeGreaterThanOrEqual(b[k]); };
    let tested = 0;
    for (const slot of slots) for (const rarity of ["Common", "Rare", "Epic"] as const) for (const floor of [1, 20, 60]) {
      const item: any = E.makeGear(floor, slot, rarity);
      const stronger = [
        { ...item, attackBonus: item.attackBonus + 5, healthBonus: item.healthBonus + 5, guardBonus: item.guardBonus + 5, agilityBonus: item.agilityBonus + 5 },
        { ...item, ascensionRank: item.ascensionRank + 1 },
      ];
      const lvl = (n: number) => ({ ...base.slotUpgradeLevels, [slot]: n });
      const none = E.computePlayerMaxStats(1, stats, {}, lvl(1));
      const cur = E.computePlayerMaxStats(1, stats, { [slot]: item }, lvl(1));
      geq(cur, none); // wearing it is never worse than wearing nothing
      for (const s of stronger) { geq(E.computePlayerMaxStats(1, stats, { [slot]: s }, lvl(1)), cur); tested++; }
      for (const n of [2, 5, 40, 250]) { geq(E.computePlayerMaxStats(1, stats, { [slot]: item }, lvl(n)), E.computePlayerMaxStats(1, stats, { [slot]: item }, lvl(n - 1 || 1))); tested++; }
    }
    expect(tested).toBeGreaterThan(50);
    // higher level and more stat points also never lower anything
    for (let level = 1; level < 250; level += 7) geq(E.computePlayerMaxStats(level + 1, stats, {}, undefined), E.computePlayerMaxStats(level, stats, {}, undefined));
  },
});

check({
  name: "Enemy hits are never negative or not-a-number, on any floor from 1 to 100",
  area: "combat",
  ifBroken: "A hit could heal the hero or turn their health into NaN, which freezes the game.",
  run: ({ E, drive, useSeed }) => {
    let landed = 0;
    for (let floor = 1; floor <= 100; floor++) {
      useSeed(floor * 13);
      const run: any = E.createDeepSignalRun(drive.profileWithFloors(100), floor, "playing");
      for (const e of run.enemies) {
        expect(Number.isFinite(e.damage) && e.damage >= 0, `floor ${floor} ${e.kind} damage ${e.damage}`).toBe(true);
        expect(Number.isFinite(e.maxHealth) && e.maxHealth > 0, `floor ${floor} ${e.kind} health ${e.maxHealth}`).toBe(true);
      }
      // a real hit: a melee enemy next to the hero whose swing lands this frame
      const melee = run.enemies.find((e: any) => (e.kind === "stalker" || e.kind === "brute") && e.damage > 0);
      if (!melee) continue;
      const hit = { ...run, enemies: [{ ...melee, x: run.player.x + 30, y: run.player.y, windupMs: 5, attackCooldownMs: 0 }], player: { ...run.player, invulnerableMs: 0 } };
      const after = drive.frame(hit, IDLE);
      const lost = hit.player.health - after.player.health;
      expect(Number.isFinite(after.player.health), `floor ${floor} health after hit`).toBe(true);
      expect(lost, `floor ${floor} health lost`).toBeGreaterThanOrEqual(0);
      if (lost > 0) landed++;
    }
    expect(landed, "hits must really land in this test").toBeGreaterThan(50);
  },
});
