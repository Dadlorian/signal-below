// The enemies' start of a step: their timers count down, and hidden burrowers pop up
// once nothing is left above ground.
import type { DeepSignalRun, PlayerInput } from "../../deep-signal-engine";
import type { Frame } from "./frame";
import { msg } from "../../../config";

/** Enemy timers: attack, ability, stun, flash, grounded, steal and fuse timers count down. */
export function tickEnemyTimers(_state: DeepSignalRun, _input: PlayerInput, deltaMs: number, f: Frame) {
  f.enemies = f.enemies.map((e) => ({
    ...e,
    attackCooldownMs: Math.max(0, e.attackCooldownMs - deltaMs),
    abilityCooldownMs: Math.max(0, e.abilityCooldownMs - deltaMs),
    stunMs: Math.max(0, e.stunMs - deltaMs),
    hitFlashMs: Math.max(0, e.hitFlashMs - deltaMs),
    groundedVulnerableMs: Math.max(0, e.groundedVulnerableMs - deltaMs),
    stealEscapeTimerMs: e.stealEscapeTimerMs > 0 ? Math.max(0, e.stealEscapeTimerMs - deltaMs) : 0,
    fuseMs: e.kind === "demodrone" ? Math.max(0, e.fuseMs - deltaMs) : e.fuseMs,
  }));
}

/** Burrower ambush: when no enemy is left above ground, the burrowed ones come up. */
export function burrowerAmbush(_state: DeepSignalRun, _input: PlayerInput, _deltaMs: number, f: Frame) {
  const { particles, combatPopups } = f;
  const { spawnHitSparks, nextId } = f.tools;
  const surfaceAlive = f.enemies.some((e) => !e.burrowed);
  if (!surfaceAlive && f.enemies.some((e) => e.burrowed)) {
    f.enemies = f.enemies.map((e) => {
      if (!e.burrowed) return e;
      spawnHitSparks(particles, e.x, e.y, "#90a4ae", 12, 130);
      combatPopups.push({ id: nextId(), x: e.x, y: e.y - 22, text: msg("popup.burrower_ambush", "BURROWER AMBUSH!"), color: "#cfd8dc", lifeMs: 750 });
      return { ...e, burrowed: false };
    });
  }
}
