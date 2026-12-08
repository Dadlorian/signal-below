import type { CombatPopup, DeepSignalRun, Enemy, EnemyClassId, EnemyProjectile } from "./deep-signal-engine";
import { msg } from "../config";

// Tunable numbers for the floor 30 and floor 100 bosses.
export const MATRIARCH_SPAWN_EVERY_MS = 3000;
export const MATRIARCH_SPAWN_COUNT = 2;
export const MATRIARCH_MAX_FLYERS = 4;
export const MATRIARCH_KEEP_DISTANCE = 220;
export const SOVEREIGN_BARRAGE_ON_MS = 3000;
export const SOVEREIGN_BARRAGE_REST_MS = 2000;
export const SOVEREIGN_SHOT_EVERY_MS = 260;
export const SOVEREIGN_SHOT_SPEED = 200;
export const SOVEREIGN_SHOT_LIFE_MS = 2600;
export const SOVEREIGN_SHOT_DAMAGE_FACTOR = 0.2; // was 0.5 (too deadly); son: tune this to taste
export const SOVEREIGN_KEEP_DISTANCE = 170;
export const BLOCKED_BULLET_DAMAGE_FACTOR = 0.25;
export const BLOCKED_BULLET_STAMINA_COST = 8;
const WORLD_W = 720; // same as WORLD_WIDTH in the engine
const WORLD_H = 400; // same as WORLD_HEIGHT in the engine

export type SwarmBossContext = {
  player: DeepSignalRun["player"];
  projectiles: EnemyProjectile[];
  combatPopups: CombatPopup[];
  newlySpawnedEnemies: Enemy[];
  enemies: Enemy[];
  floor: number;
  deltaMs: number;
  enemyPowerScale: number;
  nextId: () => number;
  makeEnemyEntity: (floor: number, id: number, kind: EnemyClassId, x: number, y: number, index?: number, burrowed?: boolean) => Enemy;
  move: (enemy: Enemy, tx: number, ty: number, seconds: number) => { x: number; y: number; flipStrafe: boolean }; // the engine's moveEnemyToPoint (walls and props block)
};

function clampTo(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

// Walk toward the player until keepDistance, otherwise stand still. Uses the engine's movement so pillars and props block her.
function walkToward(enemy: Enemy, ctx: SwarmBossContext, keepDistance: number): Enemy {
  const dx = ctx.player.x - enemy.x;
  const dy = ctx.player.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  const fx = dx / dist;
  const fy = dy / dist;
  if (dist <= keepDistance) return { ...enemy, facingX: fx, facingY: fy };
  const m = ctx.move(enemy, ctx.player.x, ctx.player.y, ctx.deltaMs / 1000);
  return { ...enemy, x: m.x, y: m.y, facingX: fx, facingY: fy, strafeSign: m.flipStrafe ? -enemy.strafeSign : enemy.strafeSign };
}

// Floor 30: she never attacks; she walks and calls flyers.
function matriarchTurn(enemy: Enemy, ctx: SwarmBossContext): Enemy {
  const moved = walkToward(enemy, ctx, MATRIARCH_KEEP_DISTANCE);
  const nextSpawn = enemy.spawnTimerMs - ctx.deltaMs;
  if (nextSpawn > 0) return { ...moved, spawnTimerMs: nextSpawn };
  const living = ctx.enemies.filter((e) => e.kind === "flyer").length + ctx.newlySpawnedEnemies.filter((e) => e.kind === "flyer").length;
  if (living >= MATRIARCH_MAX_FLYERS) return { ...moved, spawnTimerMs: 500 };
  const count = Math.min(MATRIARCH_SPAWN_COUNT, MATRIARCH_MAX_FLYERS - living);
  for (let f = 0; f < count; f++) {
    const fly = ctx.makeEnemyEntity(ctx.floor, ctx.nextId(), "flyer", clampTo(enemy.x - 24, 60, WORLD_W - 60), clampTo(enemy.y + (f === 0 ? -40 : 40), 50, WORLD_H - 50), f);
    ctx.newlySpawnedEnemies.push({ ...fly, noLoot: true });
  }
  ctx.combatPopups.push({ id: ctx.nextId(), x: enemy.x, y: enemy.y - 34, text: msg("boss.matriarch.spawn", `SPAWNED ${count} FLYERS!`, { n: count }), color: "#ffcf56", lifeMs: 800 });
  return { ...moved, spawnTimerMs: MATRIARCH_SPAWN_EVERY_MS };
}

// Floor 100: shoots for 3s, rests for 2s (abilityCooldownMs is the rest timer).
function sovereignTurn(enemy: Enemy, ctx: SwarmBossContext): Enemy {
  const moved = walkToward(enemy, ctx, SOVEREIGN_KEEP_DISTANCE);
  if (enemy.barrageRemainingMs <= 0) {
    if (enemy.abilityCooldownMs > 0) return { ...moved, specialType: "none" };
    ctx.combatPopups.push({ id: ctx.nextId(), x: enemy.x, y: enemy.y - 34, text: msg("boss.sovereign.barrage", "CARRIER BARRAGE!"), color: "#ff26d4", lifeMs: 800 });
    return { ...moved, specialType: "sovereign-barrage", windupMs: 0, barrageRemainingMs: SOVEREIGN_BARRAGE_ON_MS, barrageShotTimerMs: 0 };
  }
  const remaining = enemy.barrageRemainingMs - ctx.deltaMs;
  if (remaining <= 0) return { ...moved, specialType: "none", barrageRemainingMs: 0, barrageShotTimerMs: 0, abilityCooldownMs: SOVEREIGN_BARRAGE_REST_MS };
  let shotTimer = enemy.barrageShotTimerMs - ctx.deltaMs;
  if (shotTimer <= 0) {
    const dx = ctx.player.x - enemy.x;
    const dy = ctx.player.y - enemy.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ax = dx / dist;
    const ay = dy / dist;
    ctx.projectiles.push({
      id: ctx.nextId(),
      x: enemy.x + ax * 18,
      y: enemy.y + ay * 18,
      vx: ax * SOVEREIGN_SHOT_SPEED,
      vy: ay * SOVEREIGN_SHOT_SPEED,
      damage: Math.max(6, Math.round(enemy.damage * ctx.enemyPowerScale * SOVEREIGN_SHOT_DAMAGE_FACTOR)),
      lifeMs: SOVEREIGN_SHOT_LIFE_MS,
      color: "#ff26d4",
      isArrow: true,
      guardChips: true,
    });
    shotTimer = SOVEREIGN_SHOT_EVERY_MS;
  }
  return { ...moved, specialType: "sovereign-barrage", barrageRemainingMs: remaining, barrageShotTimerMs: shotTimer };
}

// Returns the boss's next state, or undefined to fall through to the generic melee.
export function swarmBossTurn(enemy: Enemy, ctx: SwarmBossContext): Enemy | undefined {
  const arch = enemy.bossSpec?.archetype;
  if (arch === "matriarch-30") return matriarchTurn(enemy, ctx);
  if (arch === "sovereign-100") {
    // Resting between barrages: use the normal melee so the final boss still attacks up close.
    if (enemy.barrageRemainingMs <= 0 && enemy.abilityCooldownMs > 0) return undefined;
    return sovereignTurn(enemy, ctx);
  }
  return undefined;
}
