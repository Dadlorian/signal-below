// The four bots. A bot only decides; play.ts runs it. Bots read a run and return one frame of buttons.
// A bot's number is never pass/fail, and a bot cannot tell you whether the game is fun.
import { IDLE, type Input } from "../lib/drive";
import { makeRandom } from "../lib/setup";

/** Memory a bot keeps during one run (play.ts makes a fresh one per run). */
export interface Mem {
  frame: number;
  rnd: () => number;      // the bot's own random numbers, so the engine's random stream is the same for every bot
  lastX: number; lastY: number; stillMs: number; sideStepMs: number; sideSign: number;
  dodgeUntil: number; stuckCount: number; freeMs: number;
}
export interface Bot {
  name: string;
  input(run: any, mem: Mem): Input;
  onFloorClear(run: any, mem: Mem): "descend" | "extract";
}
export const newMem = (seed: number): Mem => ({ frame: 0, rnd: makeRandom(seed * 7919 + 13), lastX: -1, lastY: -1, stillMs: 0, sideStepMs: 0, sideSign: 1, dodgeUntil: 0, stuckCount: 0, freeMs: 0 });

export const EXIT_X = 628;               // the floor-clear lift: clear the room, then stand at x >= 628
export const norm = (x: number, y: number) => { const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; };

export function nearest(run: any): { e: any; d: number } | null {
  let best: any = null, bd = Infinity;
  for (const e of run.enemies) { if (e.kind === "dummy") continue; const d = Math.hypot(e.x - run.player.x, e.y - run.player.y); if (d < bd) { bd = d; best = e; } }
  return best ? { e: best, d: bd } : null;
}
export function nearestPickup(run: any): { x: number; y: number } | null {
  let best: any = null, bd = Infinity;
  for (const p of run.pickups) { const d = Math.hypot(p.x - run.player.x, p.y - run.player.y); if (d < bd) { bd = d; best = p; } }
  return best;
}
export function nearestShot(run: any): number {
  let bd = Infinity;
  for (const s of run.projectiles) bd = Math.min(bd, Math.hypot(s.x - run.player.x, s.y - run.player.y));
  return bd;
}

/** Shared walking: enemy first, then pickups, then the exit. Side-steps when stuck for 1 s. Returns the move and where it is looking.
 *  `target` (used only by the Field Test collector) replaces "pickups, then the exit" when there is no enemy to walk at. */
export function walk(run: any, mem: Mem, near: { e: any; d: number } | null, stopAt: number, target?: { x: number; y: number }) {
  const p = run.player;
  let tx: number, ty: number;
  if (near) { tx = near.e.x; ty = near.e.y; }
  else if (target) { tx = target.x; ty = target.y; }
  else { const pk = nearestPickup(run); if (pk) { tx = pk.x; ty = pk.y; } else { tx = 690; ty = 200; } }
  const toward = norm(tx - p.x, ty - p.y);
  let mx = toward.x, my = toward.y;
  if (near && near.d <= stopAt) { mx = 0; my = 0; }
  // stuck check: wanted to move but barely moved for 1 s -> go sideways for 0.5 s
  const moved = Math.hypot(p.x - mem.lastX, p.y - mem.lastY);
  if ((mx !== 0 || my !== 0) && moved < 0.5) mem.stillMs += 16; else mem.stillMs = 0;
  mem.lastX = p.x; mem.lastY = p.y;
  if (mx !== 0 || my !== 0) mem.freeMs = moved >= 0.5 ? mem.freeMs + 16 : 0;
  if (mem.freeMs > 2000) mem.stuckCount = 0;
  if (mem.stillMs >= 1000) { mem.stuckCount++; mem.sideStepMs = 500 * Math.min(6, mem.stuckCount); mem.sideSign = mem.rnd() < 0.5 ? -1 : 1; mem.stillMs = 0; }
  if (mem.sideStepMs > 0) { mem.sideStepMs -= 16; mx = -toward.y * mem.sideSign; my = toward.x * mem.sideSign; }
  return { mx, my, look: toward };
}

/** One tap = press this frame, release the next (the engine swings on release). */
export const tap = (mem: Mem) => mem.frame % 2 === 0;

export function masher(): Bot {
  return {
    name: "masher",
    input(run, mem) {
      mem.frame++;
      const near = nearest(run);
      const w = walk(run, mem, near, 30);
      const dodge = mem.rnd() < 0.01;
      return { ...IDLE, moveX: w.mx, moveY: w.my, lookX: w.look.x, lookY: w.look.y, attack: tap(mem), dodge };
    },
    onFloorClear: () => "descend",
  };
}

export function careful(name: string, onClear: Bot["onFloorClear"]): Bot {
  return {
    name,
    input(run, mem) {
      mem.frame++;
      const p = run.player;
      const near = nearest(run);
      const low = p.health < p.maxHealth * 0.35;
      const w = walk(run, mem, near, 38);
      let mx = w.mx, my = w.my;
      const d = near ? near.d : Infinity;
      const shot = nearestShot(run);
      // below 35% HP: back away from an enemy that is close (only while it is close, so the bot cannot circle forever)
      if (low && near && d < 55 && near.e.kind !== "archer") { const away = norm(p.x - near.e.x, p.y - near.e.y); mx = away.x; my = away.y; }
      const inRange = d <= 60;
      const chasing = near && near.e.kind === "archer" && d >= 45;
      const guard = (d < 60 || shot < 70) && !chasing && p.stamina > 10 && !(inRange && p.attackCooldownMs <= 0);
      const dodge = low && d < 45 && p.stamina >= 20 && mem.frame >= mem.dodgeUntil;
      if (dodge) mem.dodgeUntil = mem.frame + 45;
      return { ...IDLE, moveX: mx, moveY: my, lookX: w.look.x, lookY: w.look.y, attack: (inRange || mem.stuckCount > 0) && tap(mem), guard: guard && mem.stuckCount === 0, dodge };
    },
    onFloorClear: onClear,
  };
}

export const BOTS: Record<string, () => Bot> = {
  masher,
  careful: () => careful("careful", (run) => (run.player.health < run.player.maxHealth * 0.35 ? "extract" : "descend")),
  "extract-early": () => careful("extract-early", () => "extract"),
  "deep-diver": () => careful("deep-diver", () => "descend"),
};
export const BOT_NAMES = Object.keys(BOTS);
