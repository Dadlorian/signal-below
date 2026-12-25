// A boss's own turn, inside the enemies' loop (enemies.ts), in today's order: the early
// bosses (boss-abilities-early.ts), floor 70 drones, floor 80 burrowers, the floor 90
// charge, the thermal core shot, floor 50 icicles, then the swarm bosses.
// done = the boss has finished its turn; otherwise it goes on to the normal enemy moves.
import type { BossSpec, DeepSignalRun, Enemy } from "../../deep-signal-engine";
import type { Frame } from "./frame";
import { runEarlyBossAbility } from "../../boss-abilities-early";
import { canSpawnBurrower, noLootEnemy, thermalCoreShot } from "../../boss-abilities-late";
import { swarmBossTurn } from "../../boss-abilities-swarm";
import { makeIcicleStrikes } from "../../icicle-strike";
import { enemyHitDamage } from "../damage";
import { clamp } from "../numbers";
import { msg } from "../../../config";

/** Boss turn: the boss uses its special if it has one ready this step. */
export function bossTurn(state: DeepSignalRun, enemy: Enemy, arch: BossSpec["archetype"], dist: number, toward: { x: number; y: number }, deltaMs: number, f: Frame): { done: boolean; enemy: Enemy } {
  const { player, seconds, floor, particles, combatPopups, enemyPowerScale, newlySpawnedEnemies } = f;
  const { spawnHitSparks, nextId, recordEnemyDeathTelemetry, collidesWithBlocker, makeEnemyEntity, moveEnemyToPoint } = f.tools;
  const { PLAYER_RADIUS, WORLD_WIDTH, WORLD_HEIGHT } = f.tools;
  const earlyBoss = runEarlyBossAbility(enemy, { player, dist, toward, deltaMs, enemyPowerScale, projectiles: f.projectiles, combatPopups, nextId: () => nextId(), collidesWithBlocker: (x, y, r) => collidesWithBlocker(x, y, state.currentRoom, r), room: state.currentRoom, onPlayerKilled: () => { f.profile = recordEnemyDeathTelemetry(f.profile, `boss-${floor}`); } });
  if (earlyBoss) return { done: true, enemy: earlyBoss };
  if (arch === "vanguard-70") {
    const nextSpawn = enemy.spawnTimerMs - deltaMs;
    if (nextSpawn <= 0) {
      for (let d = 0; d < 3; d++) {
        newlySpawnedEnemies.push(makeEnemyEntity(floor, nextId(), "demodrone", clamp(enemy.x - 24, 60, WORLD_WIDTH - 60), clamp(enemy.y + (d - 1) * 42, 50, WORLD_HEIGHT - 50), d));
      }
      combatPopups.push({ id: nextId(), x: enemy.x, y: enemy.y - 34, text: msg("boss.riot.spawn_drones", "SPAWNED 3 DEMO-DRONES!"), color: "#ff6d00", lifeMs: 800 });
      return { done: true, enemy: { ...enemy, spawnTimerMs: 2000, facingX: toward.x, facingY: toward.y } };
    }
    return { done: true, enemy: { ...enemy, spawnTimerMs: nextSpawn, facingX: toward.x, facingY: toward.y } };
  }
  if (arch === "smelter-80") {
    const nextSpawn = enemy.spawnTimerMs - deltaMs;
    if (nextSpawn <= 0 && !canSpawnBurrower(f.enemies, newlySpawnedEnemies, 2)) return { done: true, enemy: { ...enemy, spawnTimerMs: 3000, facingX: toward.x, facingY: toward.y } };
    if (nextSpawn <= 0) {
      for (let b = 0; b < 2; b++) {
        newlySpawnedEnemies.push(noLootEnemy(makeEnemyEntity(floor, nextId(), "burrower", clamp(enemy.x - 28, 60, WORLD_WIDTH - 60), clamp(enemy.y + (b === 0 ? -40 : 40), 50, WORLD_HEIGHT - 50), b, false)));
      }
      combatPopups.push({ id: nextId(), x: enemy.x, y: enemy.y - 34, text: msg("boss.minotaur.spawn_burrowers", "SPAWNED 2 BURROWERS!"), color: "#cfd8dc", lifeMs: 800 });
      return { done: true, enemy: { ...enemy, spawnTimerMs: 3000, facingX: toward.x, facingY: toward.y } };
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
        return { done: true, enemy: { ...enemy, x: clamp(nextX, 38, WORLD_WIDTH - 38), y: clamp(nextY, 48, WORLD_HEIGHT - 48), specialType: "none", stunMs: 2000, abilityCooldownMs: 2600 } };
      }
      return { done: true, enemy: { ...enemy, x: nextX, y: nextY } };
    }
    if (enemy.abilityCooldownMs <= 0) {
      combatPopups.push({ id: nextId(), x: enemy.x, y: enemy.y - 32, text: msg("boss.minotaur.protocol", "PROTOCOL M1-N0-74UR!"), color: "#ff26d4", lifeMs: 700 });
      return { done: true, enemy: { ...enemy, specialType: "aegis-charge", chargeDirX: toward.x, chargeDirY: toward.y, facingX: toward.x, facingY: toward.y } };
    }
  }
  const coreShot = thermalCoreShot(enemy, toward, enemyHitDamage(enemy.damage, enemyPowerScale, 0.9, 8), { projectiles: f.projectiles, popups: combatPopups, nextId: () => nextId() });
  if (coreShot) return { done: true, enemy: coreShot };
  if (arch === "cryo-50" && enemy.abilityCooldownMs <= 0 && enemy.specialWindupMs <= 0) {
    // Icicles show a shadow first and only hurt when they land (see icicle-strike.ts).
    f.projectiles.push(...makeIcicleStrikes(player, enemyHitDamage(enemy.damage, enemyPowerScale, 0.85, 8), () => nextId()));
    combatPopups.push({ id: nextId(), x: enemy.x, y: enemy.y - 32, text: msg("boss.cryo.icicle_collapse", "ICICLE COLLAPSE!"), color: "#80deea", lifeMs: 750 });
    return { done: true, enemy: { ...enemy, abilityCooldownMs: 3000, facingX: toward.x, facingY: toward.y } };
  }
  const swarmTurn = swarmBossTurn(enemy, { player, projectiles: f.projectiles, combatPopups, newlySpawnedEnemies, enemies: f.enemies, floor, deltaMs, enemyPowerScale, nextId: () => nextId(), makeEnemyEntity, move: (e, tx, ty, sec) => moveEnemyToPoint(e, tx, ty, sec, state.currentRoom) });
  if (swarmTurn) return { done: true, enemy: swarmTurn };
  return { done: false, enemy };
}
