// POWER CURVE: no bot. Real numbers read from the engine: enemy health and damage per floor against the hero's attack and health.
import * as E from "@game/lib/deep-signal-engine";
import * as S from "@game/lib/deep-signal-store";
import { profileWithFloors } from "../lib/drive";
import { useSeed } from "../lib/setup";
import { feel } from "../lib/check";

const FLOORS = [1, 10, 25, 50, 75, 100];
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)]! : 0; };
const r1 = (n: number) => String(Math.round(n * 10) / 10);

// The hero is the fresh default one (level 1, no gear, no stat points), so the tables show how the floors scale against a new player.
const profile = profileWithFloors(100);
const hero = E.computePlayerMaxStats(profile.level, profile.stats, profile.equippedGear, profile.slotUpgradeLevels, profile.activeSkin);

const killRows: string[][] = [], dieRows: string[][] = [], bossRows: string[][] = [], upRows: string[][] = [];
for (const f of FLOORS) {
  useSeed(500 + f);
  const run = E.createDeepSignalRun(profile, f, "playing");
  const crowd = run.enemies.filter((e: any) => e.kind !== "boss");
  const boss = run.enemies.find((e: any) => e.kind === "boss");
  const hp = med(crowd.map((e: any) => e.maxHealth)), dmg = med(crowd.filter((e: any) => e.damage > 0).map((e: any) => e.damage));
  killRows.push([`floor ${f}`, crowd.length ? `${r1(hp / hero.totalAttack)} hits (enemy ${hp} HP, hero hits ${hero.totalAttack})` : "no normal enemies"]);
  dieRows.push([`floor ${f}`, dmg ? `${r1(hero.maxHealth / dmg)} hits (enemy hit ${dmg}, hero HP ${hero.maxHealth})` : "no damaging enemies"]);
  if (boss) bossRows.push([`floor ${f} boss`, `${r1(boss.maxHealth / hero.totalAttack)} hits to kill (${boss.maxHealth} HP), ${r1(hero.maxHealth / Math.max(1, boss.damage))} hits to die (hit ${boss.damage})`]);
  // +10 levels on the weapon slot: gold cost against the attack it adds, for a gear piece that drops on this floor
  const gear = E.makeGear(f, "weapon");
  const a1 = E.getEffectiveGearStats(gear, 1).attack, a11 = E.getEffectiveGearStats(gear, 11).attack;
  const plan = E.getMultiSlotUpgradePlan(1, 1e12, 10);
  upRows.push([`floor ${f} ${gear.rarity} weapon`, `+10 levels costs ${plan.totalCost} gold, adds ${a11 - a1} attack (${a1} to ${a11})`]);
}
const note = ["Hero here = level 1, no gear. Hits-to-kill = enemy health / hero attack (median normal enemy). Hits-to-die = hero health / enemy hit, ignoring guard and dodge."];
feel("power: hits to kill a normal enemy", killRows, note, "combat");
feel("power: hits to die", dieRows, note, "combat");
if (bossRows.length) feel("power: boss floors", bossRows, note, "combat");
feel("power: what +10 weapon levels buys", upRows, ["Slot upgrade gold cost is the same on every floor; the attack gained depends on the gear piece (its power rises with the floor)."], "gear");
