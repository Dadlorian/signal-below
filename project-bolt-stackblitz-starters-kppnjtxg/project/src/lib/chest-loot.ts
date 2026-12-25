// Chest opening and "keep 25% on DESCEND". Pure helpers: the engine passes in
// makeGear / spawnLootBounce / recordDiscoveredItem (they live in the engine).
import type { GearItem, GearRarity, SurveyorProfile } from "./deep-signal-store";
import type { LootPickup, RareChest } from "./deep-signal-engine";
import { msg } from "../config";
import { dice } from "./dice";

export const CHEST_OPEN_RADIUS = 38;
export const CHEST_GEMS_MIN = 2;
export const CHEST_GEMS_MAX = 4;
export const CHEST_GOLD_BASE = 10;
export const CHEST_GOLD_PER_FLOOR = 2;
export const DESCEND_KEEP = 0.25;
export const DESCEND_GEAR_KEEP_CHANCE = 0.25;

type MakeGear = (floor: number, forcedSlot?: undefined, forcedRarity?: GearRarity) => GearItem;
type SpawnLoot = (pickups: LootPickup[], x: number, y: number, payload: { item?: GearItem; goldAmount?: number; diamondAmount?: number }) => void;

// Returns the chest (opened if E was just pressed close enough). Drops land in `pickups`.
export function tryOpenChest(chest: RareChest | null, player: { x: number; y: number }, pressedE: boolean, floor: number, pickups: LootPickup[], makeGear: MakeGear, spawnLootBounce: SpawnLoot): RareChest | null {
  if (!chest || chest.opened || !pressedE) return chest;
  if (Math.hypot(player.x - chest.x, player.y - chest.y) > CHEST_OPEN_RADIUS) return chest;
  const gems = CHEST_GEMS_MIN + Math.floor(dice.roll() * (CHEST_GEMS_MAX - CHEST_GEMS_MIN + 1));
  for (let g = 0; g < gems; g++) spawnLootBounce(pickups, chest.x, chest.y, { diamondAmount: 1 });
  spawnLootBounce(pickups, chest.x, chest.y, { goldAmount: CHEST_GOLD_BASE + CHEST_GOLD_PER_FLOOR * floor });
  spawnLootBounce(pickups, chest.x, chest.y, { item: makeGear(floor, undefined, chest.rarity) });
  return { ...chest, opened: true };
}

// Keeps DESCEND_KEEP of the loot still on the floor. Returns the new totals and a note ("" if nothing was left).
export function keepSomeLoot(pickups: LootPickup[], profile: SurveyorProfile, carriedGold: number, carriedDiamonds: number, carriedGear: GearItem[], recordDiscoveredItem: (p: SurveyorProfile, baseKey: string, count?: number) => SurveyorProfile) {
  let gold = 0;
  let gems = 0;
  const gear = [...carriedGear];
  let left = 0;
  for (const pk of pickups) {
    if (pk.goldAmount) { gold += pk.goldAmount; left++; }
    else if (pk.diamondAmount) { gems += pk.diamondAmount; left++; }
    else if (pk.item) {
      left++;
      if (dice.roll() < DESCEND_GEAR_KEEP_CHANCE) { gear.push(pk.item); profile = recordDiscoveredItem(profile, pk.item.baseKey, pk.item.count); }
    }
  }
  const keptGold = gold > 0 ? Math.max(1, Math.round(gold * DESCEND_KEEP)) : 0;
  const keptGems = gems > 0 ? Math.max(1, Math.round(gems * DESCEND_KEEP)) : 0;
  profile = { ...profile, totalGoldEarned: profile.totalGoldEarned + keptGold, totalDiamondsEarned: profile.totalDiamondsEarned + keptGems };
  const note = left > 0 ? msg("descend.drops_left_behind", `${left} DROPS LEFT BEHIND (kept ${Math.round(DESCEND_KEEP * 100)}%) · `, { n: left, pct: Math.round(DESCEND_KEEP * 100) }) : "";
  return { profile, carriedGold: carriedGold + keptGold, carriedDiamonds: carriedDiamonds + keptGems, carriedGear: gear, note };
}
