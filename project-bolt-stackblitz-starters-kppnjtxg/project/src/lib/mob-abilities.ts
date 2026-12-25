// Behaviours for Husk Archer, Husk Phaser and Husk Bandit.
// Only types are imported from the engine, so there is no circular import at runtime.
import type { CombatPopup, Enemy, EnemyProjectile, RoomDefinition } from "./deep-signal-engine";
import { swingBlockedByWall } from "./projectile-rules";
import { dice } from "./dice";
import { msg } from "../config";

// ---- Tunable numbers ----
const WORLD_W = 720; // same as WORLD_WIDTH in the engine
const WORLD_H = 400; // same as WORLD_HEIGHT in the engine
const EDGE_MARGIN = 28; // mobs stay this far inside the arena walls

const ARCHER_FLEE_DIST = 150; // runs away when the player is closer than this
const ARCHER_COMFORT_DIST = 230; // walks closer when the player is farther than this
const ARCHER_SHOOT_RANGE = 360; // only shoots when the player is inside this
const ARCHER_WINDUP_MS = 450; // aiming time before the arrow leaves
const ARCHER_COOLDOWN_MS = 1900;
const ARCHER_ARROW_SPEED = 230;
const ARCHER_ARROW_LIFE_MS = 2400;
const ARCHER_ARROW_MIN_DAMAGE = 4;
const ARCHER_ARROW_COLOR = "#a5d6a7";
const ARCHER_SIGHT_RADIUS = 12; // player body size used for the wall line-of-sight check

const PHASER_MIN_BLINK_DIST = 110; // only blinks when the player is at least this far
const PHASER_LAND_MIN = 52; // lands this far from the player (min)
const PHASER_LAND_MAX = 78; // ... and this far (max)
const PHASER_BLINK_TRIES = 16;
const PHASER_COOLDOWN_MS = 3200;
const PHASER_BODY_RADIUS = 14;

const BANDIT_TOUCH_DIST = 26; // how close counts as a touch
const BANDIT_GOLD_FRACTION = 0.35;
const BANDIT_GEM_FRACTION = 0.35;
const BANDIT_ESCAPE_MS = 6500; // time before a thief with loot vanishes
const BANDIT_FLED_FLAG = 1; // stored in aimTargetX: marks "has touched the player"

export type MobContext = {
  player: { x: number; y: number };
  deltaMs: number;
  room: RoomDefinition;
  projectiles: EnemyProjectile[];
  popups: CombatPopup[];
  damageScale: number; // the engine's enemyPowerScale
  nextId: () => number;
  move: (enemy: Enemy, tx: number, ty: number, seconds: number) => { x: number; y: number };
  isClear: (x: number, y: number, radius: number) => boolean;
  takeGold: (fraction: number) => number; // lowers carried gold, returns amount taken
  takeGems: (fraction: number) => number; // lowers carried gems, returns amount taken
};

function clampTo(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function retreat(enemy: Enemy, ctx: MobContext, awayX: number, awayY: number, seconds: number) {
  let tx = clampTo(enemy.x + awayX * 120, EDGE_MARGIN, WORLD_W - EDGE_MARGIN);
  let ty = clampTo(enemy.y + awayY * 120, EDGE_MARGIN, WORLD_H - EDGE_MARGIN);
  if (Math.hypot(tx - enemy.x, ty - enemy.y) < 24) {
    // cornered against a wall: slide along it instead
    tx = clampTo(enemy.x - awayY * 120 * enemy.strafeSign, EDGE_MARGIN, WORLD_W - EDGE_MARGIN);
    ty = clampTo(enemy.y + awayX * 120 * enemy.strafeSign, EDGE_MARGIN, WORLD_H - EDGE_MARGIN);
  }
  const moved = ctx.move(enemy, tx, ty, seconds);
  return { x: clampTo(moved.x, EDGE_MARGIN, WORLD_W - EDGE_MARGIN), y: clampTo(moved.y, EDGE_MARGIN, WORLD_H - EDGE_MARGIN) };
}

// Returns undefined to let the engine's normal behaviour run, null to remove the enemy,
// or the updated enemy.
export function runMobAbility(enemy: Enemy, ctx: MobContext): Enemy | null | undefined {
  const seconds = ctx.deltaMs / 1000;
  const dx = ctx.player.x - enemy.x;
  const dy = ctx.player.y - enemy.y;
  const dist = Math.hypot(dx, dy);
  const len = dist > 0.001 ? dist : 1;
  const toward = { x: dx / len, y: dy / len };

  if (enemy.kind === "archer") {
    const hasSight = !swingBlockedByWall(enemy.x, enemy.y, ctx.player.x, ctx.player.y, ARCHER_SIGHT_RADIUS, ctx.room);
    // Arrow windup, then fire an aimed arrow
    if (enemy.specialWindupMs > 0) {
      const left = enemy.specialWindupMs - ctx.deltaMs;
      if (left > 0) return { ...enemy, specialWindupMs: left, facingX: toward.x, facingY: toward.y };
      if (!hasSight) return { ...enemy, specialWindupMs: 0, specialType: "none", facingX: toward.x, facingY: toward.y }; // lost sight: no arrow, try again next frame
      ctx.projectiles.push({
        id: ctx.nextId(),
        x: enemy.x + toward.x * 16,
        y: enemy.y + toward.y * 16,
        vx: toward.x * ARCHER_ARROW_SPEED,
        vy: toward.y * ARCHER_ARROW_SPEED,
        damage: Math.max(ARCHER_ARROW_MIN_DAMAGE, Math.round(enemy.damage * ctx.damageScale)),
        lifeMs: ARCHER_ARROW_LIFE_MS,
        color: ARCHER_ARROW_COLOR,
        isArrow: true,
      });
      return { ...enemy, specialWindupMs: 0, specialType: "none", abilityCooldownMs: ARCHER_COOLDOWN_MS, facingX: toward.x, facingY: toward.y };
    }
    if (dist < ARCHER_FLEE_DIST) {
      const m = retreat(enemy, ctx, -toward.x, -toward.y, seconds);
      return { ...enemy, x: m.x, y: m.y, facingX: toward.x, facingY: toward.y };
    }
    if (enemy.abilityCooldownMs <= 0 && dist <= ARCHER_SHOOT_RANGE && hasSight) {
      return { ...enemy, specialWindupMs: ARCHER_WINDUP_MS, maxSpecialWindupMs: ARCHER_WINDUP_MS, specialType: "arrow", facingX: toward.x, facingY: toward.y };
    }
    if (dist > ARCHER_COMFORT_DIST) {
      const moved = ctx.move(enemy, ctx.player.x, ctx.player.y, seconds * 0.6);
      return { ...enemy, x: moved.x, y: moved.y, facingX: toward.x, facingY: toward.y };
    }
    return { ...enemy, facingX: toward.x, facingY: toward.y };
  }

  if (enemy.kind === "phaser") {
    if (enemy.windupMs > 0) return undefined; // mid melee swing: engine handles it
    if (enemy.specialWindupMs > 0) {
      const left = enemy.specialWindupMs - ctx.deltaMs;
      if (left > 0) return { ...enemy, specialWindupMs: left, facingX: toward.x, facingY: toward.y };
      for (let i = 0; i < PHASER_BLINK_TRIES; i++) {
        const angle = dice.roll() * Math.PI * 2;
        const r = PHASER_LAND_MIN + dice.roll() * (PHASER_LAND_MAX - PHASER_LAND_MIN);
        const x = ctx.player.x + Math.cos(angle) * r;
        const y = ctx.player.y + Math.sin(angle) * r;
        if (x < EDGE_MARGIN || x > WORLD_W - EDGE_MARGIN || y < EDGE_MARGIN || y > WORLD_H - EDGE_MARGIN) continue;
        if (!ctx.isClear(x, y, PHASER_BODY_RADIUS + 4)) continue;
        return { ...enemy, x, y, specialWindupMs: 0, specialType: "none", abilityCooldownMs: PHASER_COOLDOWN_MS };
      }
      // no clear spot found: stay put and try again later
      return { ...enemy, specialWindupMs: 0, specialType: "none", abilityCooldownMs: 800 };
    }
    if (enemy.abilityCooldownMs <= 0 && dist >= PHASER_MIN_BLINK_DIST) {
      return { ...enemy, specialWindupMs: enemy.maxSpecialWindupMs, specialType: "phase-blink", facingX: toward.x, facingY: toward.y };
    }
    return undefined; // otherwise walk and melee as before
  }

  if (enemy.kind === "bandit") {
    const fled = enemy.aimTargetX === BANDIT_FLED_FLAG;
    if (!fled) {
      if (dist > BANDIT_TOUCH_DIST) return undefined; // chase as before
      const gold = ctx.takeGold(BANDIT_GOLD_FRACTION);
      const gems = ctx.takeGems(BANDIT_GEM_FRACTION);
      const parts = [gold > 0 ? `${gold} GOLD` : "", gems > 0 ? `${gems} GEM${gems > 1 ? "S" : ""}` : ""].filter(Boolean);
      ctx.popups.push({ id: ctx.nextId(), x: ctx.player.x, y: ctx.player.y - 24, text: parts.length ? msg("popup.bandit_stolen", `STOLEN: ${parts.join(" + ")}`, { items: parts.join(" + ") }) : msg("popup.bandit_nothing", "NOTHING TO STEAL!"), color: "#ffd54f", lifeMs: 900 });
      return { ...enemy, aimTargetX: BANDIT_FLED_FLAG, stolenGold: enemy.stolenGold + gold, stolenDiamonds: enemy.stolenDiamonds + gems, stealEscapeTimerMs: BANDIT_ESCAPE_MS };
    }
    if (enemy.stealEscapeTimerMs <= 0) return null; // got away
    const m = retreat(enemy, ctx, -toward.x, -toward.y, seconds);
    return { ...enemy, x: m.x, y: m.y, facingX: -toward.x, facingY: -toward.y };
  }

  return undefined;
}
