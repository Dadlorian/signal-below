import { dice } from "./dice";
import type { EnemyProjectile } from "./deep-signal-engine";

// Floor-50 CRYO SENTINEL: the stomp makes icicles fall from the ceiling.
// Each icicle first shows a shadow on the ground (the warning), then lands.
// It only hurts the player if he is still standing in the shadow when it lands.

// Tunable numbers for the icicles.
export const ICICLE_COUNT = 6; // icicles per stomp
const ICICLE_AIMED_COUNT = 2; // how many of them land near the player, so he has to move
const ICICLE_WARN_MS = 800; // shortest warning (shadow on the ground) before an icicle lands
const ICICLE_WARN_STAGGER_MS = 300; // extra random warning, so they land one after another (800-1100 ms)
const ICICLE_LIFE_MARGIN_MS = 600; // the shot lives this much longer than its warning, so it never expires before landing
export const ICICLE_STRIKE_RADIUS = 30; // player within this distance of the landing point gets hit
const ICICLE_EDGE_X = 90; // random icicles land at least this far from the side walls (same as before)
const ICICLE_MIN_Y = 70; // landing area: top of the floor
const ICICLE_BOTTOM_GAP = 40; // landing area: stays this far above the bottom of the room
const ICICLE_AIM_JITTER = 24; // aimed icicles land up to this far from the player
const ICICLE_AIM_EDGE = 40; // aimed icicles stay this far inside the room (the engine drops shots within 22 of the edge)
const ICICLE_DROP_TOP_Y = 24; // where the falling icicle picture starts (top of the room)
const ICICLE_COLOR = "#80deea";
const ICICLE_RING_COLOR = "#ff7043";
const WORLD_W = 720; // same as WORLD_WIDTH in the engine
const WORLD_H = 400; // same as WORLD_HEIGHT in the engine

const clampNum = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// True for an icicle that has not landed yet (all icicles are removed when they land).
export function isIcicleStrike(proj: EnemyProjectile) {
  return proj.strikeMs !== undefined;
}

// Makes the icicles for one stomp. They do not move (vx/vy 0) and ignore walls.
export function makeIcicleStrikes(target: { x: number; y: number }, damage: number, nextId: () => number): EnemyProjectile[] {
  const strikes: EnemyProjectile[] = [];
  for (let ic = 0; ic < ICICLE_COUNT; ic++) {
    let x: number;
    let y: number;
    if (ic < ICICLE_AIMED_COUNT) {
      x = clampNum(target.x + (dice.roll() * 2 - 1) * ICICLE_AIM_JITTER, ICICLE_AIM_EDGE, WORLD_W - ICICLE_AIM_EDGE);
      y = clampNum(target.y + (dice.roll() * 2 - 1) * ICICLE_AIM_JITTER, ICICLE_AIM_EDGE, WORLD_H - ICICLE_AIM_EDGE);
    } else {
      x = ICICLE_EDGE_X + dice.roll() * (WORLD_W - ICICLE_EDGE_X * 2);
      y = ICICLE_MIN_Y + dice.roll() * (WORLD_H - ICICLE_BOTTOM_GAP - ICICLE_MIN_Y);
    }
    const warnMs = ICICLE_WARN_MS + dice.roll() * ICICLE_WARN_STAGGER_MS;
    strikes.push({
      id: nextId(),
      x,
      y,
      vx: 0,
      vy: 0,
      damage,
      lifeMs: warnMs + ICICLE_LIFE_MARGIN_MS,
      color: ICICLE_COLOR,
      ignoresWalls: true,
      strikeMs: warnMs,
      strikeMaxMs: warnMs,
      strikeRadius: ICICLE_STRIKE_RADIUS,
    });
  }
  return strikes;
}

// Counts down one icicle (changes proj.strikeMs; the engine works on a fresh copy each frame).
// "warning": still falling, leave the player alone. "hit": it landed on the player
// (the engine then uses its normal shot-hit rules). "miss": it landed somewhere else.
export function tickIcicleStrike(proj: EnemyProjectile, deltaMs: number, player: { x: number; y: number }): "warning" | "hit" | "miss" {
  proj.strikeMs = (proj.strikeMs ?? 0) - deltaMs;
  if (proj.strikeMs > 0) return "warning";
  return Math.hypot(player.x - proj.x, player.y - proj.y) <= (proj.strikeRadius ?? ICICLE_STRIKE_RADIUS) ? "hit" : "miss";
}

// 0 when the icicle starts falling, 1 when it lands.
function fallProgress(proj: EnemyProjectile) {
  return 1 - clampNum((proj.strikeMs ?? 0) / Math.max(1, proj.strikeMaxMs ?? 1), 0, 1);
}

// Ground warning: a shadow that grows and gets darker, plus a thin ring showing the hit area.
// Drawn before enemies and the player so it sits on the floor.
export function drawIcicleShadows(ctx: CanvasRenderingContext2D, projectiles: EnemyProjectile[]) {
  for (const proj of projectiles) {
    if (!isIcicleStrike(proj)) continue;
    const fall = fallProgress(proj);
    const radius = proj.strikeRadius ?? ICICLE_STRIKE_RADIUS;
    const shadow = radius * (0.3 + 0.7 * fall);
    ctx.save();
    ctx.fillStyle = "#000000";
    ctx.globalAlpha = 0.15 + 0.45 * fall;
    ctx.beginPath();
    ctx.ellipse(proj.x, proj.y, shadow, shadow * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ICICLE_RING_COLOR;
    ctx.globalAlpha = 0.4 + 0.5 * fall;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// The icicle itself: drops from the top of the room and its tip reaches the shadow
// exactly when it lands (speeds up as it falls).
export function drawFallingIcicle(ctx: CanvasRenderingContext2D, proj: EnemyProjectile) {
  const fall = fallProgress(proj);
  const x = Math.round(proj.x);
  const y = Math.round(ICICLE_DROP_TOP_Y + (proj.y - ICICLE_DROP_TOP_Y) * fall * fall); // tip of the icicle
  ctx.fillStyle = "#1b4f57";
  ctx.fillRect(x - 5, y - 20, 10, 8);
  ctx.fillRect(x - 4, y - 12, 8, 5);
  ctx.fillRect(x - 3, y - 7, 6, 4);
  ctx.fillRect(x - 2, y - 3, 4, 3);
  ctx.fillStyle = proj.color;
  ctx.fillRect(x - 4, y - 19, 8, 7);
  ctx.fillRect(x - 3, y - 12, 6, 5);
  ctx.fillRect(x - 2, y - 7, 4, 4);
  ctx.fillRect(x - 1, y - 3, 2, 2);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x - 2, y - 18, 1, 8);
}
