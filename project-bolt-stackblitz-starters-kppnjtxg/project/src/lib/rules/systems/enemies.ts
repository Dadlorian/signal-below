// The enemies' turn, one enemy after another in list order: the training dummy shoots,
// drones blow up, stunned enemies wait, bosses use their specials (inside this same loop,
// as today), flyers swoop, then the mob abilities and the normal walk-up-and-swipe.
// Enemies spawned during the turn join the list at the end.
import type { DeepSignalRun, Enemy, PlayerInput } from "../../deep-signal-engine";
import type { Frame } from "./frame";
import { runMobAbility } from "../../mob-abilities";
import { runEarlyBossAbility } from "../../boss-abilities-early";
import { afterBossSwipe, canSpawnBurrower, noLootEnemy, thermalCoreShot } from "../../boss-abilities-late";
import { swarmBossTurn } from "../../boss-abilities-swarm";
import { makeIcicleStrikes } from "../../icicle-strike";
import { enemyHitDamage } from "../damage";
import { clamp } from "../numbers";
import { msg } from "../../../config";

/** Enemy turns: every enemy acts once, then new spawns are added. */
export function enemyTurns(state: DeepSignalRun, _input: PlayerInput, deltaMs: number, f: Frame) {
  const { newlySpawnedEnemies } = f;
  f.enemies = f.enemies
    .map((enemy) => enemyTurn(state, enemy, deltaMs, f))
    .filter((e): e is Enemy => e !== null);

  if (newlySpawnedEnemies.length > 0) f.enemies = [...f.enemies, ...newlySpawnedEnemies];
}

/** One enemy's turn (null when it is gone, like a drone that blew up). */
function enemyTurn(state: DeepSignalRun, enemy: Enemy, deltaMs: number, f: Frame): Enemy | null {
  const { player, seconds, floor, isTraining, particles, combatPopups, enemyPowerScale, newlySpawnedEnemies } = f;
  const { normalized, spawnHitSparks, nextId, recordEnemyDeathTelemetry, collidesWithBlocker, makeEnemyEntity, moveCharacter, moveEnemyToPoint } = f.tools;
  const { PLAYER_RADIUS, WORLD_WIDTH, WORLD_HEIGHT, JUST_GUARD_WINDOW_MS, BOSS_MELEE_REACH } = f.tools;
  if (enemy.burrowed) return enemy;
  if (enemy.kind === "dummy") {
    if (isTraining && f.tutorialStep === 4 && !f.dummyGone && enemy.abilityCooldownMs <= 0) {
      const aim = normalized(player.x - enemy.x, player.y - enemy.y, -1, 0);
      f.projectiles.push({ id: nextId(), x: enemy.x + aim.x * 16, y: enemy.y + aim.y * 16, vx: aim.x * 175, vy: aim.y * 175, damage: 5, lifeMs: 2800, color: "#63d2ff", isArrow: true });
      return { ...enemy, abilityCooldownMs: 1650, facingX: aim.x, facingY: aim.y };
    }
    return enemy;
  }

  if (enemy.kind === "demodrone") {
    if (enemy.fuseMs <= 0 || Math.hypot(player.x - enemy.x, player.y - enemy.y) <= PLAYER_RADIUS + 16) {
      spawnHitSparks(particles, enemy.x, enemy.y, "#ff6d00", 20, 175);
      combatPopups.push({ id: nextId(), x: enemy.x, y: enemy.y - 24, text: msg("popup.detonated", "DETONATED!"), color: "#ff6d00", lifeMs: 700 });
      if (Math.hypot(player.x - enemy.x, player.y - enemy.y) <= 56 && player.invulnerableMs <= 0) {
        const dmg = enemyHitDamage(enemy.damage, enemyPowerScale, player.guarding ? 0.3 : 1, 8);
        player.health = Math.max(0, player.health - dmg);
        if (player.health <= 0) f.profile = recordEnemyDeathTelemetry(f.profile, "demodrone");
        combatPopups.push({ id: nextId(), x: player.x, y: player.y - 20, text: `-${dmg}`, color: "#ff5f6d", lifeMs: 650 });
      }
      return null;
    }
  }

  if (enemy.stunMs > 0) return enemy;
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy);
  const toward = normalized(dx, dy, enemy.facingX, enemy.facingY);

  if (enemy.kind === "boss" && enemy.bossSpec) {
    const arch = enemy.bossSpec.archetype;
    const earlyBoss = runEarlyBossAbility(enemy, { player, dist, toward, deltaMs, enemyPowerScale, projectiles: f.projectiles, combatPopups, nextId: () => nextId(), collidesWithBlocker: (x, y, r) => collidesWithBlocker(x, y, state.currentRoom, r), room: state.currentRoom, onPlayerKilled: () => { f.profile = recordEnemyDeathTelemetry(f.profile, `boss-${floor}`); } });
    if (earlyBoss) return earlyBoss;
    if (arch === "vanguard-70") {
      const nextSpawn = enemy.spawnTimerMs - deltaMs;
      if (nextSpawn <= 0) {
        for (let d = 0; d < 3; d++) {
          newlySpawnedEnemies.push(makeEnemyEntity(floor, nextId(), "demodrone", clamp(enemy.x - 24, 60, WORLD_WIDTH - 60), clamp(enemy.y + (d - 1) * 42, 50, WORLD_HEIGHT - 50), d));
        }
        combatPopups.push({ id: nextId(), x: enemy.x, y: enemy.y - 34, text: msg("boss.riot.spawn_drones", "SPAWNED 3 DEMO-DRONES!"), color: "#ff6d00", lifeMs: 800 });
        return { ...enemy, spawnTimerMs: 2000, facingX: toward.x, facingY: toward.y };
      }
      return { ...enemy, spawnTimerMs: nextSpawn, facingX: toward.x, facingY: toward.y };
    }
    if (arch === "smelter-80") {
      const nextSpawn = enemy.spawnTimerMs - deltaMs;
      if (nextSpawn <= 0 && !canSpawnBurrower(f.enemies, newlySpawnedEnemies, 2)) return { ...enemy, spawnTimerMs: 3000, facingX: toward.x, facingY: toward.y };
      if (nextSpawn <= 0) {
        for (let b = 0; b < 2; b++) {
          newlySpawnedEnemies.push(noLootEnemy(makeEnemyEntity(floor, nextId(), "burrower", clamp(enemy.x - 28, 60, WORLD_WIDTH - 60), clamp(enemy.y + (b === 0 ? -40 : 40), 50, WORLD_HEIGHT - 50), b, false)));
        }
        combatPopups.push({ id: nextId(), x: enemy.x, y: enemy.y - 34, text: msg("boss.minotaur.spawn_burrowers", "SPAWNED 2 BURROWERS!"), color: "#cfd8dc", lifeMs: 800 });
        return { ...enemy, spawnTimerMs: 3000, facingX: toward.x, facingY: toward.y };
      }
      enemy = { ...enemy, spawnTimerMs: nextSpawn };
    }
    if (arch === "armory-90") {
      if (enemy.specialType === "aegis-charge") {
        const nextX = enemy.x + enemy.chargeDirX * 420 * seconds;
        const nextY = enemy.y + enemy.chargeDirY * 420 * seconds;
        if (Math.hypot(player.x - nextX, player.y - nextY) <= PLAYER_RADIUS + 20 && player.invulnerableMs <= 0) {
          const dmg = enemyHitDamage(enemy.damage, enemyPowerScale, player.guarding ? 0.3 : 1, 12);
          player.health = Math.max(0, player.health - dmg);
          player.invulnerableMs = 350;
          if (player.health <= 0) f.profile = recordEnemyDeathTelemetry(f.profile, `boss-${floor}`);
          combatPopups.push({ id: nextId(), x: player.x, y: player.y - 22, text: msg("boss.minotaur.hit", `M1-N0-74UR -${dmg}!`, { dmg }), color: "#ff26d4", lifeMs: 700 });
        }
        if (nextX <= 36 || nextX >= WORLD_WIDTH - 36 || nextY <= 46 || nextY >= WORLD_HEIGHT - 36) {
          spawnHitSparks(particles, nextX, nextY, "#ff26d4", 18, 160);
          combatPopups.push({ id: nextId(), x: nextX, y: nextY - 28, text: msg("boss.minotaur.wall_impact", "WALL IMPACT! STUNNED 2.0s!"), color: "#80d8ff", lifeMs: 950 });
          return { ...enemy, x: clamp(nextX, 38, WORLD_WIDTH - 38), y: clamp(nextY, 48, WORLD_HEIGHT - 48), specialType: "none", stunMs: 2000, abilityCooldownMs: 2600 };
        }
        return { ...enemy, x: nextX, y: nextY };
      }
      if (enemy.abilityCooldownMs <= 0) {
        combatPopups.push({ id: nextId(), x: enemy.x, y: enemy.y - 32, text: msg("boss.minotaur.protocol", "PROTOCOL M1-N0-74UR!"), color: "#ff26d4", lifeMs: 700 });
        return { ...enemy, specialType: "aegis-charge", chargeDirX: toward.x, chargeDirY: toward.y, facingX: toward.x, facingY: toward.y };
      }
    }
    const coreShot = thermalCoreShot(enemy, toward, enemyHitDamage(enemy.damage, enemyPowerScale, 0.9, 8), { projectiles: f.projectiles, popups: combatPopups, nextId: () => nextId() });
    if (coreShot) return coreShot;
    if (arch === "cryo-50" && enemy.abilityCooldownMs <= 0 && enemy.specialWindupMs <= 0) {
      // Icicles show a shadow first and only hurt when they land (see icicle-strike.ts).
      f.projectiles.push(...makeIcicleStrikes(player, enemyHitDamage(enemy.damage, enemyPowerScale, 0.85, 8), () => nextId()));
      combatPopups.push({ id: nextId(), x: enemy.x, y: enemy.y - 32, text: msg("boss.cryo.icicle_collapse", "ICICLE COLLAPSE!"), color: "#80deea", lifeMs: 750 });
      return { ...enemy, abilityCooldownMs: 3000, facingX: toward.x, facingY: toward.y };
    }
    const swarmTurn = swarmBossTurn(enemy, { player, projectiles: f.projectiles, combatPopups, newlySpawnedEnemies, enemies: f.enemies, floor, deltaMs, enemyPowerScale, nextId: () => nextId(), makeEnemyEntity, move: (e, tx, ty, sec) => moveEnemyToPoint(e, tx, ty, sec, state.currentRoom) });
    if (swarmTurn) return swarmTurn;
  }

  if (enemy.kind === "flyer") {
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

  const mobResult = runMobAbility(enemy, { player, deltaMs, room: state.currentRoom, projectiles: f.projectiles, popups: combatPopups, damageScale: enemyPowerScale, nextId: () => nextId(), move: (e, tx, ty, sec) => moveEnemyToPoint(e, tx, ty, sec, state.currentRoom), isClear: (x, y, r) => !collidesWithBlocker(x, y, state.currentRoom, r), takeGold: (share) => { const n = Math.floor(f.carriedGold * share); f.carriedGold -= n; return n; }, takeGems: (share) => { const n = Math.floor(f.carriedDiamonds * share); f.carriedDiamonds -= n; return n; } });
  if (mobResult !== undefined) return mobResult;
  const meleeReach = enemy.kind === "boss" ? BOSS_MELEE_REACH : enemy.kind === "brute" ? 42 : 36;
  if (enemy.windupMs > 0) {
    const nextWindup = enemy.windupMs - deltaMs;
    if (nextWindup <= 0) {
      if (dist <= meleeReach + 8 && player.invulnerableMs <= 0 && enemy.damage > 0) {
        const justGuarded = player.guarding && player.guardHeldMs <= JUST_GUARD_WINDOW_MS;
        const blocked = player.guarding && player.stamina > 2;
        const dmg = justGuarded ? 0 : enemyHitDamage(enemy.damage, enemyPowerScale, blocked ? 0.25 : 1, 3);
        if (dmg > 0) {
          player.health = Math.max(0, player.health - dmg);
          if (player.health <= 0) f.profile = recordEnemyDeathTelemetry(f.profile, enemy.kind === "boss" ? `boss-${floor}` : enemy.kind);
        } else {
          f.damageBlocked += Math.round(enemy.damage * enemyPowerScale);
        }
        player.invulnerableMs = 240;
        f.lastHitSound = { kind: blocked ? "parry" : "hurt", seq: (f.lastHitSound?.seq ?? 0) + 1 };
        combatPopups.push({ id: nextId(), x: player.x, y: player.y - 20, text: justGuarded ? msg("popup.just_guard", "JUST GUARD!") : blocked ? msg("popup.guard_hit", `GUARD -${dmg}`, { dmg }) : `-${dmg}`, color: blocked ? "#63d2ff" : "#ff5f6d", lifeMs: 650 });
      }
      return afterBossSwipe(enemy, { ...enemy, windupMs: 0, attackCooldownMs: enemy.kind === "boss" ? 780 : 900 });
    }
    return { ...enemy, windupMs: nextWindup, facingX: toward.x, facingY: toward.y };
  }

  if (dist <= meleeReach && enemy.attackCooldownMs <= 0 && enemy.damage > 0) {
    return { ...enemy, windupMs: enemy.maxWindupMs, facingX: toward.x, facingY: toward.y };
  }
  const moved = moveEnemyToPoint(enemy, player.x, player.y, seconds, state.currentRoom);
  return { ...enemy, x: moved.x, y: moved.y, facingX: toward.x, facingY: toward.y, strafeSign: moved.flipStrafe ? -enemy.strafeSign : enemy.strafeSign };
}
