// One place that works out what you keep when a run (or a floor) ends.
// Every ending keeps its own rule on purpose, these are game design, not bugs:
//   extract: bank everything (gold, gems, gear that fits in the vault, tapes, level and XP)
//   victory: bank exactly like extract (only when the final boss is beaten)
//   death:   keep 40% of the carried gold, lose the carried gear, tapes and gems
//   descend: keep 25% of the loot still on the floor (at least 1), the run goes on
// The engine passes in recordDiscoveredItem (it lives in the engine), like chest-loot.ts does.
import type { DeepSignalRun } from "./deep-signal-engine";
import type { GearItem, SurveyorProfile } from "./deep-signal-store";
import { stackGearList, vaultHasRoomFor } from "./deep-signal-store";
import { keepSomeLoot } from "./chest-loot";
import { BALANCE, msg } from "../config";

export type RunEnding = "extract" | "victory" | "death" | "descend";
type RecordFound = (p: SurveyorProfile, baseKey: string, count?: number) => SurveyorProfile;

export function settleRun(state: DeepSignalRun, ending: RunEnding, recordDiscoveredItem: RecordFound): DeepSignalRun {
  if (ending === "victory") return state.status === "victory-ending" ? settleExtract(state) : state;
  if (ending === "extract") return settleExtract(state);
  if (ending === "death") return settleDeath(state);
  return settleDescend(state, recordDiscoveredItem);
}

// EXTRACT (and a won final boss): everything carried goes into the profile.
function settleExtract(state: DeepSignalRun): DeepSignalRun {
  const floor = state.roomIndex + 1;
  let mergedBank = state.profile.bankedGear;
  const leftBehind: GearItem[] = [];
  for (const carried of state.carriedGear) {
    if (vaultHasRoomFor(mergedBank, [carried])) mergedBank = stackGearList([...mergedBank, carried]);
    else leftBehind.push(carried);
  }
  let discovered = [...state.profile.discoveredItems];
  for (const item of state.carriedGear) {
    if (!discovered.includes(item.baseKey)) discovered.push(item.baseKey);
  }
  const decodedTapes = Array.from(new Set([...state.profile.decodedTapes, ...state.carriedTapes]));
  const updatedProfile: SurveyorProfile = {
    ...state.profile,
    gold: state.profile.gold + state.carriedGold,
    diamonds: state.profile.diamonds + state.carriedDiamonds,
    bankedGear: mergedBank,
    equippedGear: { ...state.equippedGear },
    discoveredItems: discovered,
    decodedTapes,
    deepestFloor: Math.max(state.profile.deepestFloor, floor),
    totalExtractions: state.profile.totalExtractions + 1,
    // XP from kills used to reach the saved profile only on a level-up, so extracting lost it.
    level: state.player.level,
    xp: state.player.xp,
    xpToNext: state.player.xpToNext,
  };
  return {
    ...state,
    status: "escaped",
    profile: updatedProfile,
    carriedGear: leftBehind,
    carriedTapes: [],
    carriedGold: 0,
    carriedDiamonds: 0,
    message: leftBehind.length > 0
      ? msg("descend.left_behind", "Extraction complete, but the vault is full: " + leftBehind.length + " item stack(s) stayed in your pack. Sell or fuse something first.", { n: leftBehind.length })
      : msg("extract.complete", "Extraction complete! All loot & currencies banked."),
  };
}

// DEATH: the step hands in the frame it just played (player, enemies, pack...).
// Only part of the gold is kept; the pack is emptied and counted for the death screen.
function settleDeath(state: DeepSignalRun): DeepSignalRun {
  const floor = state.roomIndex + 1;
  const profile = state.profile;
  return {
    ...state,
    status: "defeated",
    profile: { ...profile, gold: profile.gold + Math.floor(state.carriedGold * BALANCE.banking.deathKeepShare), deepestFloor: Math.max(profile.deepestFloor, floor), lastBattledFloor: floor },
    carriedGear: [],
    carriedTapes: [],
    carriedGold: 0,
    carriedDiamonds: 0,
    lostGearCount: state.carriedGear.length,
    message: msg("run.suit_lost", "Suit integrity lost! Unbanked gear dropped in the shaft."),
  };
}

// DESCEND: picks up a share of what is still lying on the floor. The run keeps going,
// so nothing is banked. The "drops left behind" note is put in `message`
// ("" if nothing was left); descendToNextFloor puts the floor name after it.
function settleDescend(state: DeepSignalRun, recordDiscoveredItem: RecordFound): DeepSignalRun {
  const kept = keepSomeLoot(state.pickups, state.profile, state.carriedGold, state.carriedDiamonds, state.carriedGear, recordDiscoveredItem);
  return {
    ...state,
    carriedGold: kept.carriedGold,
    carriedDiamonds: kept.carriedDiamonds,
    carriedGear: kept.carriedGear,
    profile: kept.profile,
    message: kept.note,
  };
}
