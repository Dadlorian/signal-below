// The floor's chest, before the hero swings: a mimic chest wakes up when he comes close,
// and a real chest opens with E (chest-loot.ts and mimic.ts do the work).
import type { DeepSignalRun, PlayerInput } from "../../deep-signal-engine";
import type { Frame } from "./frame";
import { tryOpenChest } from "../../chest-loot";
import { wakeMimic } from "../../mimic";
import { msg } from "../../../config";

/** Chest: wake a mimic if the hero is near, then open the chest if he pressed E next to it. */
export function openChest(state: DeepSignalRun, input: PlayerInput, _deltaMs: number, f: Frame) {
  const { player, floor, combatPopups, pickups } = f;
  const { makeEnemyEntity, makeGear, spawnLootBounce, nextId } = f.tools;
  const mimicWake = wakeMimic(f.rareChest, player, floor, f.enemies, makeEnemyEntity, () => nextId());
  f.rareChest = mimicWake.chest;
  f.enemies = mimicWake.enemies;
  if (mimicWake.woke) combatPopups.push({ id: nextId(), x: player.x, y: player.y - 30, text: msg("popup.mimic_wakes", "IT'S A MIMIC!"), color: "#ff5f6d", lifeMs: 900 });
  f.rareChest = tryOpenChest(f.rareChest, player, input.interact && !state.interactWasDown, floor, pickups, makeGear, spawnLootBounce);
}
