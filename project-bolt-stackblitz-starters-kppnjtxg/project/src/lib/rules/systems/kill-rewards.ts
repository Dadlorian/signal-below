// What a kill by the hero's swing gives: stamina, kill sound, score, XP (and level ups),
// then the loot: boss piles, a bandit's stolen gold back, a mimic's chest, or a normal drop.
import type { Enemy } from "../../deep-signal-engine";
import type { GearRarity } from "../../deep-signal-store";
import type { Frame } from "./frame";
import { MIMIC_LOOT_RARITY, dropMimicLoot } from "../../mimic";
import { dice } from "../../dice";
import { BALANCE } from "../../../config";

/** Kill: count it, reward the hero, and drop this enemy's loot. */
export function rewardKill(enemy: Enemy, f: Frame, enemyRecordKey: string) {
  const { player, particles, pickups, computed, floor, equippedWeaponKey } = f;
  const { addXP, recordEnemyKillTelemetry, recordEnemyLootTelemetry, spawnHitSparks, spawnLootBounce, makeGear, FINAL_BOSS_FLOOR } = f.tools;
  f.kills += 1;
  f.profile = recordEnemyKillTelemetry(f.profile, enemyRecordKey, equippedWeaponKey);
  const isBoss = enemy.kind === "boss";
  player.stamina = Math.min(player.maxStamina, player.stamina + (isBoss ? 50 : 22));
  f.lastKillSound = { isBoss, seq: (f.lastKillSound?.seq ?? 0) + 1 };
  f.score += isBoss ? 1200 * floor : 95 + floor * 12;
  const leveled = addXP(player, isBoss ? BALANCE.rewards.bossXp + floor * BALANCE.rewards.bossXpPerFloor : BALANCE.rewards.killXp + floor * BALANCE.rewards.killXpPerFloor);
  player.xp = leveled.xp;
  player.level = leveled.level;
  player.xpToNext = leveled.xpToNext;
  if (leveled.unspentStatPoints > 0) {
    f.profile = { ...f.profile, level: leveled.level, xp: leveled.xp, xpToNext: leveled.xpToNext, stats: { ...f.profile.stats, damagePoints: f.profile.stats.damagePoints + leveled.unspentStatPoints } };
  }
  spawnHitSparks(particles, enemy.x, enemy.y, isBoss ? "#ffcf56" : "#79f2cc", isBoss ? 26 : 12, 175);

  if (isBoss && enemy.bossSpec) {
    f.dyingBoss = { spec: enemy.bossSpec, x: enemy.x, y: enemy.y, facing: enemy.facingX >= 0 ? 1 : -1, progress: 0 };
    let droppedGoldTotal = 0;
    for (let c = 0; c < BALANCE.rewards.bossGoldPiles; c++) {
      const gAmt = Math.round((BALANCE.rewards.bossGold + floor * BALANCE.rewards.bossGoldPerFloor) * computed.goldMultiplier);
      droppedGoldTotal += gAmt;
      spawnLootBounce(pickups, enemy.x, enemy.y, { goldAmount: gAmt });
    }
    const gemCount = BALANCE.rewards.bossGems + Math.floor(floor / BALANCE.rewards.bossFloorsPerExtraGem);
    for (let g = 0; g < gemCount; g++) spawnLootBounce(pickups, enemy.x, enemy.y, { diamondAmount: 1 });
    const primaryRarity: GearRarity = floor >= 60 ? "Legendary" : floor >= 30 ? "Epic" : "Rare";
    spawnLootBounce(pickups, enemy.x, enemy.y, { item: makeGear(floor + 3, undefined, primaryRarity) });
    spawnLootBounce(pickups, enemy.x, enemy.y, { item: makeGear(floor + 2, undefined, floor >= FINAL_BOSS_FLOOR ? "Legendary" : floor >= 40 ? "Epic" : "Rare") });
    f.profile = recordEnemyLootTelemetry(f.profile, enemyRecordKey, droppedGoldTotal, gemCount, primaryRarity);
  } else if (enemy.kind === "bandit") {
    const returnGold = enemy.stolenGold + Math.round((BALANCE.rewards.banditGold + floor * BALANCE.rewards.banditGoldPerFloor) * computed.goldMultiplier);
    const returnDiamonds = enemy.stolenDiamonds + (dice.roll() < BALANCE.rewards.banditGemChance ? 1 : 0);
    f.profile = recordEnemyLootTelemetry(f.profile, enemyRecordKey, returnGold, returnDiamonds);
    spawnLootBounce(pickups, enemy.x, enemy.y, { goldAmount: returnGold });
    if (returnDiamonds > 0) spawnLootBounce(pickups, enemy.x, enemy.y, { diamondAmount: returnDiamonds });
  } else if (enemy.kind === "mimic") {
    const mimicLoot = dropMimicLoot(enemy, floor, pickups, makeGear, spawnLootBounce, enemy.lootRarity ?? MIMIC_LOOT_RARITY);
    f.profile = recordEnemyLootTelemetry(f.profile, enemyRecordKey, mimicLoot.gold, mimicLoot.gems, mimicLoot.rarity);
  } else if (!enemy.noLoot) {
    const gAmt = Math.round((BALANCE.rewards.killGold + Math.floor(floor * BALANCE.rewards.killGoldPerFloor)) * computed.goldMultiplier);
    spawnLootBounce(pickups, enemy.x, enemy.y, { goldAmount: gAmt });
    let droppedRarity: GearRarity | undefined;
    if (dice.roll() < BALANCE.rewards.gearDropChance) {
      const gearDrop = makeGear(floor);
      droppedRarity = gearDrop.rarity;
      spawnLootBounce(pickups, enemy.x, enemy.y, { item: gearDrop });
    }
    f.profile = recordEnemyLootTelemetry(f.profile, enemyRecordKey, gAmt, 0, droppedRarity);
  }
}
