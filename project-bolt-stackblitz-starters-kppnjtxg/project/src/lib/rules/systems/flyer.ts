// A flyer's turn: it hovers up, dives at the hero (a shadow first), and lands
// open to hits for a second. Called from the enemies' loop (enemies.ts).
import type { DeepSignalRun, Enemy } from "../../deep-signal-engine";
import type { Frame } from "./frame";
import { enemyHitDamage } from "../damage";
import { clamp } from "../numbers";
import { msg } from "../../../config";

/** Flyer turn: grounded, mid-dive, starting a dive, or flying toward the hero. */
export function flyerTurn(state: DeepSignalRun, enemy: Enemy, dist: number, toward: { x: number; y: number }, deltaMs: number, f: Frame): Enemy {
  const { player, seconds, particles, combatPopups, enemyPowerScale } = f;
  const { spawnHitSparks, nextId, recordEnemyDeathTelemetry, moveCharacter, moveEnemyToPoint, JUST_GUARD_WINDOW_MS } = f.tools;
  if (enemy.groundedVulnerableMs > 0) {
    return { ...enemy, z: 0 };
  }
  if (enemy.specialWindupMs > 0) {
    const nextSpecial = enemy.specialWindupMs - deltaMs;
    const progress = clamp(1 - nextSpecial / Math.max(1, enemy.maxSpecialWindupMs), 0, 1);
    const swoopX = enemy.diveStartX + (enemy.aimTargetX - enemy.diveStartX) * progress;
    const swoopY = enemy.diveStartY + (enemy.aimTargetY - enemy.diveStartY) * progress;
    const swoopZ = Math.max(0, Math.round((1 - progress) * 36));
    if (nextSpecial <= 0) {
      const land = moveCharacter(enemy.aimTargetX, enemy.aimTargetY, 0, 0, state.currentRoom, 11, true);
      if (Math.hypot(player.x - land.x, player.y - land.y) <= 34 && player.invulnerableMs <= 0) {
        const justGuarded = player.guarding && player.guardHeldMs <= JUST_GUARD_WINDOW_MS;
        const blocked = player.guarding && player.stamina > 2;
        const dmg = justGuarded ? 0 : enemyHitDamage(enemy.damage, enemyPowerScale, blocked ? 0.25 : 1, 4);
        if (dmg > 0) {
          player.health = Math.max(0, player.health - dmg);
          if (player.health <= 0) f.profile = recordEnemyDeathTelemetry(f.profile, "flyer");
        } else {
          f.damageBlocked += Math.round(enemy.damage * enemyPowerScale);
        }
        player.invulnerableMs = 260;
        f.lastHitSound = { kind: blocked ? "parry" : "hurt", seq: (f.lastHitSound?.seq ?? 0) + 1 };
        combatPopups.push({ id: nextId(), x: player.x, y: player.y - 20, text: justGuarded ? msg("popup.just_guard", "JUST GUARD!") : blocked ? msg("popup.guard_hit", `GUARD -${dmg}`, { dmg }) : `-${dmg}`, color: blocked ? "#63d2ff" : "#ff5f6d", lifeMs: 650 });
      }
      spawnHitSparks(particles, land.x, land.y, "#63d2ff", 10, 125);
      return { ...enemy, x: land.x, y: land.y, z: 0, specialWindupMs: 0, specialType: "none", groundedVulnerableMs: 1000, abilityCooldownMs: 2400 };
    }
    return { ...enemy, x: swoopX, y: swoopY, z: swoopZ, specialWindupMs: nextSpecial };
  }
  const targetZ = 36;
  const nextZ = enemy.z < targetZ ? Math.min(targetZ, enemy.z + 90 * seconds) : targetZ;
  if (dist <= 155 && enemy.abilityCooldownMs <= 0 && nextZ >= 28) {
    return {
      ...enemy,
      z: nextZ,
      specialType: "slam",
      specialWindupMs: 440,
      maxSpecialWindupMs: 440,
      diveStartX: enemy.x,
      diveStartY: enemy.y,
      aimTargetX: player.x,
      aimTargetY: player.y,
      facingX: toward.x,
      facingY: toward.y,
    };
  }
  const moved = moveEnemyToPoint(enemy, player.x, player.y, seconds * 0.72, state.currentRoom, true);
  return { ...enemy, x: moved.x, y: moved.y, z: nextZ, facingX: toward.x, facingY: toward.y };
}
