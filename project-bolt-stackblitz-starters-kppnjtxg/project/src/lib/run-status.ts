// The run's status (which screen the run is on) and which status may come next.
// Written from what the game does today: every move listed here really happens
// somewhere in deep-signal-engine.ts or BuriedComplexGame.tsx.
// This file only WATCHES. It never blocks a move and never changes the run:
// an unexpected move just prints one note in the browser console (once per pair).

import type { RunStatus } from "./deep-signal-engine";

// From each status, the statuses that may follow it. Staying on the same status is always fine.
export const STATUS_MOVES: Record<RunStatus, readonly RunStatus[]> = {
  // PLAY / DEPLOY: startDeepSignalRun (first floor 1 with the intro not watched -> the cave cutscene)
  title: ["entering-cave", "boss-intro", "playing"],
  // cave cutscene ends, or SKIP is pressed
  "entering-cave": ["training"],
  // walk through the lab door, or SKIP TUTORIAL (skipTrainingTutorial)
  training: ["playing"],
  // boss cutscene ends, or SKIP is pressed
  "boss-intro": ["playing"],
  // stepDeepSignalRun: suit lost, boss beaten (with or without the fall animation), the lift, the floor 100 win
  playing: ["defeated", "boss-dying", "boss-lore", "floor-clear", "victory-ending"],
  // the boss fall animation ends (advanceCutscene)
  "boss-dying": ["boss-lore"],
  // the lore box is closed (acknowledgeBossLore)
  "boss-lore": ["playing"],
  // EXTRACT, DESCEND, the diamond shop, or DEPLOY from the Armory (no haul carried)
  "floor-clear": ["escaped", "boss-intro", "playing", "shop", "entering-cave"],
  // leaving the diamond shop (closeDiamondMerchant)
  shop: ["floor-clear"],
  // bankVictory, ENTER OVERDRIVE (next floor), DEPLOY AGAIN (startDeepSignalRun)
  "victory-ending": ["escaped", "boss-intro", "playing", "entering-cave"],
  // DEPLOY AGAIN or DEPLOY from the Armory
  escaped: ["entering-cave", "boss-intro", "playing"],
  defeated: ["entering-cave", "boss-intro", "playing"],
};

/** All 12 statuses, in the order of the table above. */
export const RUN_STATUSES = Object.keys(STATUS_MOVES) as RunStatus[];

/** True when the game is known to go from `from` to `to` (or it stays the same). */
export function isKnownStatusMove(from: RunStatus, to: RunStatus): boolean {
  if (from === to) return true;
  const next = STATUS_MOVES[from];
  return next !== undefined && next.includes(to);
}

const warned = new Set<string>();

/** Console only: warns once per unexpected pair. Never blocks, never changes anything. Returns true when the move is known. */
export function checkStatusMove(from: RunStatus, to: RunStatus): boolean {
  if (isKnownStatusMove(from, to)) return true;
  const key = from + " -> " + to;
  if (!warned.has(key)) {
    warned.add(key);
    console.warn("[run-status] status move not in the table: " + key);
  }
  return false;
}
