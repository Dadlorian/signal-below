// The shared notes for one game step (one drawn frame).
// stepDeepSignalRun in deep-signal-engine.ts makes one Frame, then hands it to each system
// in today's order. A system reads the frame, changes what it is in charge of, and the
// next system sees those changes, exactly like the local variables of the old long step.
//
// Lists like popups, particles and pickups are the same arrays the whole step long
// (systems push into them). Enemies and shots get a new list when a system filters them.
import type { CombatPopup, DeepSignalRun, Enemy, EngineTools, EnemyProjectile, LootPickup, PlayerInput, VisualParticle } from "../../deep-signal-engine";
import type { GearItem } from "../../deep-signal-store";
import { BALANCE } from "../../../config"; // balance numbers from src/config/balance.yaml

/** What the clock works out first; if hitstop is still running, the step stops here. */
export type FrameClock = {
  deltaMs: number;
  hitstopMs: number;
  shakeMs: number;
  lastHitSound: DeepSignalRun["lastHitSound"];
  lastKillSound: DeepSignalRun["lastKillSound"];
  lastPickupSound: DeepSignalRun["lastPickupSound"];
  doorSlamFlashMs: number;
  combatPopups: CombatPopup[];
  particles: VisualParticle[];
};

/** Everything the systems share during one step. */
export type Frame = FrameClock & {
  tools: EngineTools;
  seconds: number;
  floor: number;
  isTraining: boolean;
  tutorialStep: DeepSignalRun["tutorialStep"];
  tutorialReps: number;
  dummySpeech: string;
  dummySpeechFadeMs: number;
  dummyGone: boolean;
  doorOpenProgress: number;
  profile: DeepSignalRun["profile"];
  computed: ReturnType<EngineTools["computePlayerMaxStats"]>;
  player: DeepSignalRun["player"];
  hasLook: boolean;
  hasMove: boolean;
  triggerSwing: boolean;
  isChargedSwing: boolean;
  enemies: Enemy[];
  props: DeepSignalRun["currentRoom"]["props"];
  rareChest: DeepSignalRun["currentRoom"]["rareChest"];
  kills: number;
  score: number;
  damageBlocked: number;
  pickups: LootPickup[];
  carriedGold: number;
  carriedDiamonds: number;
  message: string;
  dyingBoss: DeepSignalRun["dyingBoss"];
  newlySpawnedEnemies: Enemy[];
  equippedWeaponKey: string | undefined;
  projectiles: EnemyProjectile[];
  enemyPowerScale: number;
  carriedGear: GearItem[];
  carriedTapes: string[];
  remainingPickups: LootPickup[];
};

/** Clock: ages the frame timers, popups and particles (runs even during hitstop). */
export function tickClock(state: DeepSignalRun, dtMs: number): FrameClock {
  const deltaMs = Math.min(50, Math.max(0, dtMs));
  const hitstopMs = Math.max(0, state.hitstopMs - deltaMs);
  const shakeMs = Math.max(0, state.shakeMs - deltaMs);
  const lastHitSound = state.lastHitSound;
  const lastKillSound = state.lastKillSound;
  const lastPickupSound = state.lastPickupSound;
  const doorSlamFlashMs = Math.max(0, state.doorSlamFlashMs - deltaMs);
  const combatPopups = state.combatPopups.map((p) => ({ ...p, y: p.y - 0.025 * deltaMs, lifeMs: p.lifeMs - deltaMs })).filter((p) => p.lifeMs > 0);
  const particles = state.particles
    .map((pt) => {
      const s = deltaMs / 1000;
      const nz = Math.max(0, pt.z + pt.vz * s);
      return { ...pt, x: pt.x + pt.vx * s, y: pt.y + pt.vy * s, z: nz, vz: nz > 0 ? pt.vz - 460 * s : 0, lifeMs: pt.lifeMs - deltaMs };
    })
    .filter((pt) => pt.lifeMs > 0);
  return { deltaMs, hitstopMs, shakeMs, lastHitSound, lastKillSound, lastPickupSound, doorSlamFlashMs, combatPopups, particles };
}

/** Opens the frame: tutorial and door timers, time played, hero stats, and copies of the lists the step changes. */
export function openFrame(state: DeepSignalRun, input: PlayerInput, clock: FrameClock, tools: EngineTools): Frame {
  const { deltaMs } = clock;
  const seconds = deltaMs / 1000;
  const floor = state.roomIndex + 1;
  const dummySpeechFadeMs = state.dummySpeechFadeMs > 0 ? Math.max(0, state.dummySpeechFadeMs - deltaMs) : 0;
  const dummyGone = state.dummyGone;
  const doorOpenProgress = dummyGone ? Math.min(1, state.doorOpenProgress + seconds * 1.4) : state.doorOpenProgress;

  const profile = { ...state.profile, totalTimePlayedMs: state.profile.totalTimePlayedMs + deltaMs };
  const computed = tools.computePlayerMaxStats(state.player.level, state.player.stats, state.equippedGear, profile.slotUpgradeLevels, profile.activeSkin);
  const player = { ...state.player, maxHealth: computed.maxHealth, maxStamina: computed.maxStamina, health: Math.min(computed.maxHealth, state.player.health) };

  return {
    ...clock,
    tools,
    seconds,
    floor,
    isTraining: state.status === "training",
    tutorialStep: state.tutorialStep,
    tutorialReps: state.tutorialReps,
    dummySpeech: state.dummySpeech,
    dummySpeechFadeMs,
    dummyGone,
    doorOpenProgress,
    profile,
    computed,
    player,
    hasLook: Math.hypot(input.lookX, input.lookY) > 0.1,
    hasMove: Math.hypot(input.moveX, input.moveY) > 0.1,
    triggerSwing: false,
    isChargedSwing: false,
    enemies: state.enemies,
    props: state.currentRoom.props.map((p) => ({ ...p })),
    rareChest: state.currentRoom.rareChest ? { ...state.currentRoom.rareChest } : null,
    kills: state.kills,
    score: state.score,
    damageBlocked: state.damageBlocked,
    pickups: [...state.pickups],
    carriedGold: state.carriedGold,
    carriedDiamonds: state.carriedDiamonds,
    message: state.message,
    dyingBoss: state.dyingBoss,
    newlySpawnedEnemies: [],
    equippedWeaponKey: state.equippedGear.weapon?.baseKey,
    projectiles: state.projectiles,
    enemyPowerScale: 1 + Math.max(0, (computed.totalAttack - BALANCE.enemyPowerScale.heroAttackStart) / BALANCE.enemyPowerScale.heroAttackPerStep),
    carriedGear: [...state.carriedGear],
    carriedTapes: [...state.carriedTapes],
    remainingPickups: [],
  };
}
