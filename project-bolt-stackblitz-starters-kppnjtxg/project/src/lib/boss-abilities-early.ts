// Early boss specials (floors 10, 20, 40). The engine calls runEarlyBossAbility() for each boss;
// returning undefined means "no special right now", so the boss uses its normal chase and melee.
import type { CombatPopup, Enemy, EnemyProjectile, RoomDefinition } from "./deep-signal-engine";
import { swingBlockedByWall } from "./projectile-rules";
import { dice } from "./dice";
import { enemyHitDamage } from "./rules/damage";
import { msg } from "../config";

// Floor 10, VANCE-01: ground slam (the sword swing stays the normal melee)
const SLAM_COOLDOWN_MS = 4600;
const SLAM_WINDUP_MS = 760;
const SLAM_TRIGGER_DIST = 125;
export const SLAM_RADIUS = 115; // also used by the game screen to draw the warning ring
const SLAM_DAMAGE_MULT = 1.4;
const SLAM_PLAYER_RADIUS = 12; // body size used when checking walls between the boss and the player

// Floor 20, E1-IJ-4H: TOXIC TRI-BOLT
const BOLT_COOLDOWN_MS = 1900;
const BOLT_MIN_DIST = 90;
const BOLT_SPEED = 210;
const BOLT_SPREAD_RAD = 0.24;
const BOLT_LIFE_MS = 2800;
const BOLT_DAMAGE_MULT = 0.6;
const EXPLOSIVE_EVERY_NTH = 3;
const EXPLOSIVE_DAMAGE_MULT = 1.2;

// Floor 40, ARCHIVIST NULL: PHASE NOVA
const NOVA_COOLDOWN_MS = 4300;
const NOVA_WINDUP_MS = 480;
const MIN_TP_DIST = 140;
const TP_BOSS_RADIUS = 24;
const TP_TRIES = 30;
const NOVA_BOLTS = 12;
const NOVA_SPEED = 150;
const NOVA_LIFE_MS = 1700;
const NOVA_DAMAGE_MULT = 0.5;

const WORLD_W = 720;
const WORLD_H = 400;
const GUARD_DAMAGE_MULT = 0.3;

export type EarlyBossContext = {
  player: { x: number; y: number; health: number; invulnerableMs: number; guarding: boolean };
  dist: number;
  toward: { x: number; y: number };
  deltaMs: number;
  enemyPowerScale: number;
  projectiles: EnemyProjectile[];
  combatPopups: CombatPopup[];
  nextId: () => number;
  collidesWithBlocker: (x: number, y: number, radius: number) => boolean;
  room?: RoomDefinition; // when given, the slam shockwave stops at walls and props
  onPlayerKilled: () => void;
};

function popup(ctx: EarlyBossContext, x: number, y: number, text: string, color: string, lifeMs: number) {
  ctx.combatPopups.push({ id: ctx.nextId(), x, y, text, color, lifeMs });
}

export function runEarlyBossAbility(enemy: Enemy, ctx: EarlyBossContext): Enemy | undefined {
  const arch = enemy.bossSpec?.archetype;
  const face = { facingX: ctx.toward.x, facingY: ctx.toward.y };

  if (arch === "warden-10") {
    if (enemy.specialType === "slam" && enemy.specialWindupMs > 0) {
      const left = enemy.specialWindupMs - ctx.deltaMs;
      if (left > 0) return { ...enemy, specialWindupMs: left, ...face };
      const { player } = ctx;
      if (Math.hypot(player.x - enemy.x, player.y - enemy.y) <= SLAM_RADIUS && player.invulnerableMs <= 0
        && !(ctx.room && swingBlockedByWall(enemy.x, enemy.y, player.x, player.y, SLAM_PLAYER_RADIUS, ctx.room))) {
        const dmg = Math.max(6, Math.round(enemy.damage * ctx.enemyPowerScale * SLAM_DAMAGE_MULT * (player.guarding ? GUARD_DAMAGE_MULT : 1)));
        player.health = Math.max(0, player.health - dmg);
        player.invulnerableMs = 300;
        if (player.health <= 0) ctx.onPlayerKilled();
        popup(ctx, player.x, player.y - 20, msg("boss.warden.shockwave_hit", `SHOCKWAVE -${dmg}`, { dmg }), "#ff5f6d", 700);
      }
      popup(ctx, enemy.x, enemy.y - 30, msg("boss.warden.ground_slam", "GROUND SLAM!"), "#ffcf56", 700);
      return { ...enemy, specialWindupMs: 0, specialType: "none", abilityCooldownMs: SLAM_COOLDOWN_MS };
    }
    if (enemy.abilityCooldownMs <= 0 && enemy.windupMs <= 0 && ctx.dist <= SLAM_TRIGGER_DIST) {
      return { ...enemy, specialType: "slam", specialWindupMs: SLAM_WINDUP_MS, maxSpecialWindupMs: SLAM_WINDUP_MS, ...face };
    }
    return undefined;
  }

  if (arch === "riot-20") {
    if (enemy.abilityCooldownMs > 0 || enemy.windupMs > 0 || ctx.dist < BOLT_MIN_DIST) return undefined;
    // barrageShotTimerMs is unused by this boss, so it counts the volleys
    const shotNo = enemy.barrageShotTimerMs + 1;
    const explosive = shotNo % EXPLOSIVE_EVERY_NTH === 0;
    const baseAngle = Math.atan2(ctx.player.y - enemy.y, ctx.player.x - enemy.x);
    for (let i = -1; i <= 1; i++) {
      const a = baseAngle + i * BOLT_SPREAD_RAD;
      const isExplosive = explosive && i === 0;
      const mult = isExplosive ? EXPLOSIVE_DAMAGE_MULT : BOLT_DAMAGE_MULT;
      ctx.projectiles.push({
        id: ctx.nextId(), x: enemy.x, y: enemy.y, vx: Math.cos(a) * BOLT_SPEED, vy: Math.sin(a) * BOLT_SPEED,
        damage: enemyHitDamage(enemy.damage, ctx.enemyPowerScale, mult, 5), lifeMs: BOLT_LIFE_MS,
        color: isExplosive ? "#ff6d00" : "#9be564", ...(isExplosive ? { explosive: true } : {}),
      });
    }
    popup(ctx, enemy.x, enemy.y - 32, explosive ? msg("boss.riot.tribolt_blast", "TOXIC TRI-BOLT + BLAST!") : msg("boss.riot.tribolt", "TOXIC TRI-BOLT!"), explosive ? "#ff6d00" : "#9be564", 650);
    return { ...enemy, abilityCooldownMs: BOLT_COOLDOWN_MS, barrageShotTimerMs: shotNo, ...face };
  }

  if (arch === "archivist-40") {
    if (enemy.specialType === "phase-blink" && enemy.specialWindupMs > 0) {
      const left = enemy.specialWindupMs - ctx.deltaMs;
      if (left > 0) return { ...enemy, specialWindupMs: left, ...face };
      let spot: { x: number; y: number } | null = null;
      for (let i = 0; i < TP_TRIES && !spot; i++) {
        const x = 48 + dice.roll() * (WORLD_W - 96);
        const y = 48 + dice.roll() * (WORLD_H - 96);
        if (Math.hypot(x - ctx.player.x, y - ctx.player.y) < MIN_TP_DIST) continue;
        if (ctx.collidesWithBlocker(x, y, TP_BOSS_RADIUS)) continue;
        spot = { x, y };
      }
      if (!spot) return { ...enemy, specialWindupMs: 0, specialType: "none", abilityCooldownMs: 600 };
      for (let i = 0; i < NOVA_BOLTS; i++) {
        const a = (i / NOVA_BOLTS) * Math.PI * 2;
        ctx.projectiles.push({
          id: ctx.nextId(), x: spot.x, y: spot.y, vx: Math.cos(a) * NOVA_SPEED, vy: Math.sin(a) * NOVA_SPEED,
          damage: enemyHitDamage(enemy.damage, ctx.enemyPowerScale, NOVA_DAMAGE_MULT, 5), lifeMs: NOVA_LIFE_MS, color: "#b388ff",
        });
      }
      popup(ctx, spot.x, spot.y - 34, msg("boss.archivist.phase_nova", "PHASE NOVA!"), "#b388ff", 750);
      return { ...enemy, x: spot.x, y: spot.y, specialWindupMs: 0, specialType: "none", abilityCooldownMs: NOVA_COOLDOWN_MS, ...face };
    }
    if (enemy.abilityCooldownMs <= 0 && enemy.windupMs <= 0) {
      return { ...enemy, specialType: "phase-blink", specialWindupMs: NOVA_WINDUP_MS, maxSpecialWindupMs: NOVA_WINDUP_MS, ...face };
    }
    return undefined;
  }

  return undefined;
}
