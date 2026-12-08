// Mutant Mimic: a chest that looks real until you get close, then sprouts legs and chases you.
// Pure helpers: the engine passes in makeEnemyEntity / makeGear / spawnLootBounce (they live in the engine).
import type { GearItem, GearRarity } from "./deep-signal-store";
import type { Enemy, EnemyClassId, LootPickup, RareChest } from "./deep-signal-engine";
import { tryOpenChest } from "./chest-loot";

export const MIMIC_CHANCE = 0.3;
export const MIMIC_WAKE_RADIUS = 70;
export const MIMIC_LOOT_RARITY: GearRarity = "Rare"; // fallback when the chest rarity is unknown
export const MIMIC_WAKE_GRACE_MS = 900; // it cannot bite for this long after waking

type MakeEnemy = (floor: number, id: number, kind: EnemyClassId, x: number, y: number) => Enemy;
type MakeGear = (floor: number, forcedSlot?: undefined, forcedRarity?: GearRarity) => GearItem;
type SpawnLoot = (pickups: LootPickup[], x: number, y: number, payload: { item?: GearItem; goldAmount?: number; diamondAmount?: number }) => void;

// If an unopened mimic chest has the player close, the chest goes away and a mimic stands there.
export function wakeMimic(chest: RareChest | null, player: { x: number; y: number }, floor: number, enemies: Enemy[], makeEnemy: MakeEnemy, nextId: () => number): { chest: RareChest | null; enemies: Enemy[]; woke: boolean } {
  if (!chest || chest.opened || !chest.isMimic) return { chest, enemies, woke: false };
  const near = Math.hypot(player.x - chest.x, player.y - chest.y) <= MIMIC_WAKE_RADIUS;
  if (!near) return { chest, enemies, woke: false };
  const mimic: Enemy = { ...makeEnemy(floor, nextId(), "mimic", chest.x, chest.y), lootRarity: chest.rarity, attackCooldownMs: MIMIC_WAKE_GRACE_MS };
  return { chest: null, enemies: [...enemies, mimic], woke: true };
}

// A dead mimic drops what a real chest drops (reuses tryOpenChest).
// Returns what it dropped so the engine can record it like other kills.
export function dropMimicLoot(enemy: { x: number; y: number }, floor: number, pickups: LootPickup[], makeGear: MakeGear, spawnLootBounce: SpawnLoot, rarity: GearRarity = MIMIC_LOOT_RARITY): { gold: number; gems: number; rarity?: GearRarity } {
  const before = pickups.length;
  tryOpenChest({ x: enemy.x, y: enemy.y, opened: false, rarity }, enemy, true, floor, pickups, makeGear, spawnLootBounce);
  const dropped = pickups.slice(before);
  let gold = 0;
  let gems = 0;
  for (const pk of dropped) {
    gold += pk.goldAmount ?? 0;
    gems += pk.diamondAmount ?? 0;
  }
  return { gold, gems, rarity: dropped.find((pk) => pk.item)?.item?.rarity };
}
