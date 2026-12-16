// AREA rewards: gold and XP. Hand-worked numbers from the game's rules, no copies of its formulas.
// Hand-worked: upgrading a slot from level 1 costs 79 gold, from level 2 costs 117 gold.
// Hand-worked: a normal enemy on floor 1 gives 28 XP; a new hero needs 180 XP for level 2, then 245 for level 3.
import { expect } from "vitest";
import { check } from "../../lib/check";

const newRun = (E: any, S: any, over: any = {}, profileOver: any = {}): any => {
  const run = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing");
  return { ...run, ...over, profile: { ...run.profile, ...profileOver } };
};

/** Put one weak enemy next to the hero and swing once (press, then let go), like the screen does. */
function killOne(E: any, drive: any, run: any): any {
  const e0 = run.enemies[0];
  let r = { ...run, enemies: [{ ...e0, x: run.player.x + 22, y: run.player.y, health: 1, maxHealth: 1 }] };
  r = drive.frame(r, { attack: true, lookX: 1 });
  r = drive.frame(r, { attack: false, lookX: 1 });
  return r;
}

check({
  name: "Upgrade prices go up, level 1 costs 79 and level 2 costs 117",
  area: "rewards",
  ifBroken: "Upgrades cost the wrong amount of gold, or get cheaper the higher you go.",
  needs: ["getSlotUpgradeCost"],
  run: ({ E }) => {
    expect(E.getSlotUpgradeCost(1)).toBe(79);
    expect(E.getSlotUpgradeCost(2)).toBe(117);
    for (let lv = 1; lv < 249; lv++) expect(E.getSlotUpgradeCost(lv + 1)).toBeGreaterThan(E.getSlotUpgradeCost(lv));
  },
});

check({
  name: "The upgrade plan never costs more gold than you have",
  area: "rewards",
  ifBroken: "The game would let you buy upgrades you cannot afford.",
  needs: ["getMultiSlotUpgradePlan"],
  run: ({ E }) => {
    // 195 gold buys level 1 -> 2 (79) but not the next one (117 more = 196).
    expect(E.getMultiSlotUpgradePlan(1, 195, 5)).toEqual({ levelsGained: 1, totalCost: 79, nextLevel: 2 });
    expect(E.getMultiSlotUpgradePlan(1, 196, 5)).toEqual({ levelsGained: 2, totalCost: 196, nextLevel: 3 });
    expect(E.getMultiSlotUpgradePlan(1, 78, 5).levelsGained).toBe(0);
    for (const gold of [0, 1, 79, 500, 12345, 999999]) {
      for (const mode of [1, 3, 10, "max"] as const) {
        const p = E.getMultiSlotUpgradePlan(7, gold, mode);
        expect(p.totalCost).toBeLessThanOrEqual(gold);
        expect(p.nextLevel).toBe(7 + p.levelsGained);
      }
    }
  },
});

check({
  name: "An upgrade takes exactly what the plan said: bank gold first, then carried gold",
  area: "rewards",
  ifBroken: "Upgrades would charge too much, too little, or take from the wrong pile of gold.",
  needs: ["upgradeEquippedSlotBulkWithGold"],
  run: ({ E, S, problems }) => {
    // 100 in the bank + 50 carried, one level costs 79 -> bank pays all of it.
    let a = E.upgradeEquippedSlotBulkWithGold(newRun(E, S, { carriedGold: 50 }, { gold: 100 }), "weapon", 1);
    expect(a.profile.gold).toBe(21);
    expect(a.carriedGold).toBe(50);
    expect(a.profile.slotUpgradeLevels.weapon).toBe(2);
    // 50 in the bank + 100 carried -> bank pays 50, carried pays the other 29.
    let b = E.upgradeEquippedSlotBulkWithGold(newRun(E, S, { carriedGold: 100 }, { gold: 50 }), "weapon", 1);
    expect(b.profile.gold).toBe(0);
    expect(b.carriedGold).toBe(71);
    // two levels for exactly 196
    let c = E.upgradeEquippedSlotBulkWithGold(newRun(E, S, { carriedGold: 96 }, { gold: 100 }), "helmet", 2);
    expect(c.profile.slotUpgradeLevels.helmet).toBe(3);
    expect(c.profile.gold + c.carriedGold).toBe(0);
    for (const r of [a, b, c]) expect(problems(r)).toEqual([]);
  },
});

check({
  name: "With too little gold an upgrade changes nothing",
  area: "rewards",
  ifBroken: "A broke player could still get free upgrades, or lose gold for nothing.",
  needs: ["upgradeEquippedSlotBulkWithGold"],
  run: ({ E, S }) => {
    const run = newRun(E, S, { carriedGold: 30 }, { gold: 48 }); // 78 in total, one short
    const out = E.upgradeEquippedSlotBulkWithGold(run, "weapon", "max");
    expect(out.profile.gold).toBe(48);
    expect(out.carriedGold).toBe(30);
    expect(out.profile.slotUpgradeLevels).toEqual(run.profile.slotUpgradeLevels);
  },
});

check({
  name: "Gold never goes below zero, whatever you spend",
  area: "rewards",
  law: 1,
  ifBroken: "Your gold could turn negative after buying upgrades.",
  needs: ["upgradeEquippedSlotBulkWithGold"],
  run: ({ E, S, problems }) => {
    for (const bank of [0, 10, 79, 300, 5000]) {
      for (const carried of [0, 1, 79, 250, 4000]) {
        for (const mode of [1, 5, "max"] as const) {
          const out = E.upgradeEquippedSlotBulkWithGold(newRun(E, S, { carriedGold: carried }, { gold: bank }), "ring", mode);
          expect(problems(out)).toEqual([]);
          const plan = E.getMultiSlotUpgradePlan(1, bank + carried, mode);
          // what left the wallets is exactly the plan
          expect(bank + carried - (out.profile.gold + out.carriedGold)).toBe(plan.totalCost);
        }
      }
    }
  },
});

check({
  name: "A slot can never be upgraded past level 250",
  area: "rewards",
  ifBroken: "Gear levels could climb past the limit, or you would pay gold for levels you do not get.",
  needs: ["upgradeEquippedSlotBulkWithGold"],
  run: ({ E, S }) => {
    const run = newRun(E, S, {}, { gold: 100_000_000, slotUpgradeLevels: { ...S.createDefaultSurveyorProfile().slotUpgradeLevels, weapon: 248 } });
    const out = E.upgradeEquippedSlotBulkWithGold(run, "weapon", "max");
    expect(out.profile.slotUpgradeLevels.weapon).toBe(250);
    const paid = 100_000_000 - out.profile.gold;
    expect(paid).toBe(E.getSlotUpgradeCost(248) + E.getSlotUpgradeCost(249)); // only 2 levels were paid for
    const again = E.upgradeEquippedSlotBulkWithGold(out, "weapon", "max");
    expect(again.profile.gold).toBe(out.profile.gold);
    expect(again.profile.slotUpgradeLevels.weapon).toBe(250);
  },
});

check({
  name: "Killing an enemy on floor 1 gives 28 XP and counts one kill",
  area: "rewards",
  ifBroken: "Kills would give no XP (or the wrong amount), so the hero never levels up.",
  run: ({ E, S, drive }) => {
    const out = killOne(E, drive, newRun(E, S));
    expect(out.kills).toBe(1);
    expect(out.player.xp).toBe(28);
    expect(out.player.level).toBe(1);
  },
});

check({
  name: "A level-up keeps the leftover XP and gives a stat point",
  area: "rewards",
  ifBroken: "Levelling up would throw away the extra XP, or give no stat point, or the next level would not get harder.",
  run: ({ E, S, drive, problems }) => {
    const run = newRun(E, S);
    const near = { ...run, player: { ...run.player, xp: 170 } }; // 170 + 28 = 198; level 2 needs 180 -> 18 left over
    const out = killOne(E, drive, near);
    expect(out.player.level).toBe(2);
    expect(out.player.xp).toBe(18);
    expect(out.player.xpToNext).toBe(245);
    expect(out.profile.level).toBe(2);
    expect(out.profile.stats.damagePoints).toBe(run.profile.stats.damagePoints + 1);
    expect(problems(out)).toEqual([]);
  },
});

check({
  name: "Spending a stat point adds exactly 1 to that stat and nothing else",
  area: "rewards",
  ifBroken: "Stat points would go to the wrong stat, or give more than one point.",
  needs: ["allocateSurveyorStat"],
  run: ({ E, S, problems }) => {
    const run = newRun(E, S);
    for (const stat of ["healthPoints", "damagePoints", "agilityPoints"] as const) {
      const out = E.allocateSurveyorStat(run, stat);
      for (const other of ["healthPoints", "damagePoints", "agilityPoints"] as const) {
        expect(out.profile.stats[other]).toBe(run.profile.stats[other] + (other === stat ? 1 : 0));
      }
      expect(out.player.maxHealth).toBeGreaterThanOrEqual(run.player.maxHealth);
      expect(problems(out)).toEqual([]);
    }
  },
});
