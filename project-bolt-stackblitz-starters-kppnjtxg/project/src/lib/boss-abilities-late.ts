// Late-floor boss abilities (floors 50, 60, 80, 70 blink). Logic lives here; the engine only calls these hooks.
import type { CombatPopup, Enemy, EnemyProjectile } from "./deep-signal-engine";
import { msg } from "../config";

const DOUBLE_SWIPE_WINDUP_MS = 260; // floor 50: second quick swing after the first
const CORE_SHOT_COOLDOWN_MS = 2600; // floor 60: time between exploding core shots
const CORE_SHOT_SPEED = 120; // slow on purpose so it can be dodged
const CORE_SHOT_LIFE_MS = 3600;
export const LEVIATHAN_MAX_BURROWERS = 6; // floor 80: live surfaced burrowers allowed at once
export const MIN_TP_DIST = 160; // floor 70: a hit-teleport must land at least this far from the player
export const TP_RETRIES = 6;

type Ctx = { projectiles: EnemyProjectile[]; popups: CombatPopup[]; nextId: () => number };

const pendingSecondSwipe = new Set<number>();

// Boss ids repeat between runs, so forget any half-done double swipe when a run starts or a floor is entered.
export function resetBossSwipes() {
  pendingSecondSwipe.clear();
}

// Called when a boss melee swing finishes. `done` is the normal result; floor 50 gets one more short swing first.
export function afterBossSwipe(enemy: Enemy, done: Enemy): Enemy {
  if (enemy.bossSpec?.archetype !== "cryo-50") return done;
  if (pendingSecondSwipe.delete(enemy.id)) return done;
  pendingSecondSwipe.add(enemy.id);
  return { ...done, windupMs: DOUBLE_SWIPE_WINDUP_MS };
}

// Floor 60: slow exploding core shot on a cooldown. Returns the updated boss, or null if nothing fired.
export function thermalCoreShot(enemy: Enemy, aim: { x: number; y: number }, damage: number, ctx: Ctx): Enemy | null {
  if (enemy.bossSpec?.archetype !== "thermal-60" || enemy.abilityCooldownMs > 0) return null;
  ctx.projectiles.push({
    id: ctx.nextId(), x: enemy.x + aim.x * 20, y: enemy.y + aim.y * 20,
    vx: aim.x * CORE_SHOT_SPEED, vy: aim.y * CORE_SHOT_SPEED,
    damage, lifeMs: CORE_SHOT_LIFE_MS, color: "#ff6d00", explosive: true,
  });
  ctx.popups.push({ id: ctx.nextId(), x: enemy.x, y: enemy.y - 32, text: msg("boss.thermal.magma_shell", "MAGMA SHELL!"), color: "#ff6d00", lifeMs: 700 });
  return { ...enemy, abilityCooldownMs: CORE_SHOT_COOLDOWN_MS, facingX: aim.x, facingY: aim.y };
}

// Floor 80: true when another burrower may be spawned.
export function canSpawnBurrower(all: Enemy[], justSpawned: Enemy[], count: number): boolean {
  const live = [...all, ...justSpawned].filter((e) => e.kind === "burrower" && !e.burrowed).length;
  return live + count <= LEVIATHAN_MAX_BURROWERS;
}

export function noLootEnemy(e: Enemy): Enemy {
  return { ...e, noLoot: true };
}

// Floor 70: pick a blink spot not on top of the player.
export function farBlinkSpot(pick: () => { x: number; y: number }, playerX: number, playerY: number) {
  // Try a few times; stop at the first spot far enough away. If none is, use the FARTHEST one found (not just the last).
  let best = pick();
  let bestDist = Math.hypot(best.x - playerX, best.y - playerY);
  for (let i = 0; i < TP_RETRIES && bestDist < MIN_TP_DIST; i++) {
    const spot = pick();
    const dist = Math.hypot(spot.x - playerX, spot.y - playerY);
    if (dist > bestDist) { best = spot; bestDist = dist; }
  }
  return best;
}
