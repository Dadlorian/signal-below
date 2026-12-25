// The end of a step: did the hero die (settle.ts works out what a death keeps), is the
// floor cleared (lab doors, boss lore, lift), and the new run state for the next frame.
import type { BossEvent, DeepSignalRun, PlayerInput, RunStatus } from "../../deep-signal-engine";
import type { Frame } from "./frame";
import { settleRun } from "../../settle";
import { msg } from "../../../config";

/** Death check: if the hero's health hit 0 (not in training), the run ends here. */
export function deathCheck(state: DeepSignalRun, input: PlayerInput, _deltaMs: number, f: Frame): DeepSignalRun | null {
  const { player, isTraining, combatPopups, particles, remainingPickups, carriedGear } = f;
  const { recordDiscoveredItem } = f.tools;
  if (player.health <= 0 && !isTraining) {
    // The frame just played goes to settleRun, which works out what a death keeps (src/lib/settle.ts).
    const deathFrame: DeepSignalRun = {
      ...state,
      profile: f.profile,
      player,
      enemies: f.enemies,
      projectiles: f.projectiles,
      combatPopups,
      particles,
      pickups: remainingPickups,
      carriedGear,
      carriedGold: f.carriedGold,
      kills: f.kills,
      score: f.score,
      damageBlocked: f.damageBlocked,
      attackWasDown: input.attack,
      dodgeWasDown: input.dodge,
      interactWasDown: input.interact,
    };
    return settleRun(deathFrame, "death", recordDiscoveredItem);
  }
  return null;
}

/** Finish: work out the floor status (cleared, boss lore, lift) and build the run for the next frame. */
export function finishStep(state: DeepSignalRun, input: PlayerInput, _deltaMs: number, f: Frame): DeepSignalRun {
  const { player, isTraining, floor, props, combatPopups, particles, remainingPickups, carriedGear, carriedTapes, doorSlamFlashMs, shakeMs } = f;
  const { skipTrainingTutorial, SIGNAL_TAPES_DB, WORLD_WIDTH } = f.tools;
  const roomCleared = f.enemies.length === 0;
  let lastBossEvent = state.lastBossEvent;
  let pendingBossLore = state.pendingBossLore;
  let nextStatus: RunStatus = isTraining ? "training" : "playing";

  if (isTraining) {
    if (roomCleared) {
      f.message = msg("training.lab_doors_open", "LAB DOORS OPEN! Walk through the doorway to enter Floor 01!");
      if (player.x >= WORLD_WIDTH - 92) return skipTrainingTutorial({ ...state, profile: f.profile });
    }
  } else if (roomCleared && !state.roomCleared && state.currentRoom.isBossFloor && state.currentRoom.bossSpec && state.lastBossEvent?.bossFloor !== floor) {
    const spec = state.currentRoom.bossSpec;
    const nextLink = floor + 1;
    const unlockedLinks = f.profile.unlockedSignalLinks.includes(nextLink) ? f.profile.unlockedSignalLinks : [...f.profile.unlockedSignalLinks, nextLink].sort((a, b) => a - b);
    const loreTape = SIGNAL_TAPES_DB.find((t) => t.floorFound === floor) ?? null;
    const updatedTapes = loreTape && !f.profile.decodedTapes.includes(loreTape.id) ? [...f.profile.decodedTapes, loreTape.id] : f.profile.decodedTapes;
    f.profile = { ...f.profile, unlockedSignalLinks: unlockedLinks, decodedTapes: updatedTapes, deepestFloor: Math.max(f.profile.deepestFloor, floor), lastBattledFloor: nextLink };
    const event: BossEvent = { bossFloor: floor, bossName: spec.name, bossTitle: spec.title, abilityLabel: spec.abilityLabel, subtitle: `SIGNAL LINK F${String(nextLink).padStart(2, "0")} SYNCHRONIZED`, unlockedLink: nextLink, bossSpec: spec, loreTape, timestamp: Date.now() };
    lastBossEvent = event;
    pendingBossLore = event;
    nextStatus = f.dyingBoss ? "boss-dying" : "boss-lore";
  } else if (roomCleared && player.x >= WORLD_WIDTH - 92) {
    nextStatus = state.currentRoom.isFinalBoss && !state.overdriveMode ? "victory-ending" : "floor-clear";
  }

  return {
    ...state,
    status: nextStatus,
    tutorialStep: f.tutorialStep,
    tutorialReps: f.tutorialReps,
    dummySpeech: f.dummySpeech,
    dummySpeechFadeMs: f.dummySpeechFadeMs,
    dummyGone: f.dummyGone,
    doorOpenProgress: f.doorOpenProgress,
    doorSlamFlashMs,
    dyingBoss: f.dyingBoss,
    currentRoom: { ...state.currentRoom, props, rareChest: f.rareChest },
    profile: { ...f.profile, deepestFloor: Math.max(f.profile.deepestFloor, floor), lastBattledFloor: floor },
    player,
    enemies: f.enemies,
    projectiles: f.projectiles,
    combatPopups,
    particles,
    hitstopMs: f.hitstopMs,
    shakeMs,
    lastHitSound: f.lastHitSound,
    lastKillSound: f.lastKillSound,
    lastPickupSound: f.lastPickupSound,
    pickups: remainingPickups,
    carriedGear,
    carriedTapes,
    carriedGold: f.carriedGold,
    carriedDiamonds: f.carriedDiamonds,
    kills: f.kills,
    score: f.score,
    damageBlocked: f.damageBlocked,
    roomCleared,
    lastBossEvent,
    pendingBossLore,
    message: isTraining ? f.message : roomCleared ? msg("sector.clear", "SECTOR CLEAR — Move right into the Extraction Lift!") : f.message,
    attackWasDown: input.attack,
    dodgeWasDown: input.dodge,
    interactWasDown: input.interact,
  };
}
