// Enemy shots. They fly before the enemies take their turn (so a shot fired this step
// does not move yet), and they hit the hero after the enemies' turn.
import type { DeepSignalRun, PlayerInput } from "../../deep-signal-engine";
import type { Frame } from "./frame";
import { shotSurvivesWalls } from "../../projectile-rules";
import { BLOCKED_BULLET_DAMAGE_FACTOR, BLOCKED_BULLET_STAMINA_COST } from "../../boss-abilities-swarm";
import { isIcicleStrike, tickIcicleStrike } from "../../icicle-strike";
import { msg } from "../../../config";

/** Shots fly: move every shot, drop the ones stopped by walls, too old, or off the floor. */
export function moveShots(state: DeepSignalRun, _input: PlayerInput, deltaMs: number, f: Frame) {
  const { player, seconds, isTraining, combatPopups } = f;
  const { nextId, WORLD_WIDTH, WORLD_HEIGHT } = f.tools;
  f.projectiles = f.projectiles
    .map((proj) => ({ ...proj, x: proj.x + proj.vx * seconds, y: proj.y + proj.vy * seconds, lifeMs: proj.lifeMs - deltaMs }))
    .filter((proj) => shotSurvivesWalls(proj, state.currentRoom, player, isTraining, combatPopups, () => nextId()))
    .filter((proj) => proj.lifeMs > 0 && proj.x >= 22 && proj.x <= WORLD_WIDTH - 22 && proj.y >= 22 && proj.y <= WORLD_HEIGHT - 22);
}

/** Shots hit: a shot touching the hero hurts him (or is blocked); blocks count for tutorial step 4. */
export function shotsHitPlayer(_state: DeepSignalRun, _input: PlayerInput, deltaMs: number, f: Frame) {
  const { player, isTraining, particles, combatPopups } = f;
  const { spawnHitSparks, nextId, PLAYER_RADIUS, WORLD_HEIGHT } = f.tools;
  f.projectiles = f.projectiles.filter((proj) => {
    if (isIcicleStrike(proj)) {
      // Falling icicle: harmless while its shadow warns; when it lands, sparks, then a normal hit only if he is in the shadow.
      const strike = tickIcicleStrike(proj, deltaMs, player);
      if (strike === "warning") return true;
      spawnHitSparks(particles, proj.x, proj.y, proj.color, 8, 120);
      if (strike === "miss") return false;
    } else if (Math.hypot(proj.x - player.x, proj.y - player.y) > PLAYER_RADIUS + 5) return true;
    if (player.invulnerableMs <= 0) {
      const blocked = player.guarding && player.stamina > 2;
      if (blocked && isTraining && f.tutorialStep === 4 && !f.dummyGone) {
        f.tutorialReps += 1;
        if (f.tutorialReps >= 3) {
          f.dummyGone = true;
          f.dummySpeech = msg("tutorial.dummy.farewell", "UNBELIEVABLE! FINE, GO IN—BUT MARK MY WORDS... I'LL HAVE MY REVENGE!");
          f.dummySpeechFadeMs = 2600;
          f.enemies = [];
          spawnHitSparks(particles, 465, WORLD_HEIGHT / 2, "#ffd54f", 24, 150);
        } else {
          f.dummySpeech = msg("tutorial.dummy.step4_progress", `WHAT?! HOW DID YOU BLOCK THAT?! STOP MAKING ME LOOK BAD (${f.tutorialReps}/3)!`, { reps: f.tutorialReps });
        }
      }
      const dmg = isTraining ? 0 : blocked ? (proj.guardChips ? Math.max(1, Math.round(proj.damage * BLOCKED_BULLET_DAMAGE_FACTOR)) : 0) : Math.max(3, Math.round(proj.damage));
      if (blocked && proj.guardChips && !isTraining) player.stamina = Math.max(0, player.stamina - BLOCKED_BULLET_STAMINA_COST);
      if (dmg > 0) player.health = Math.max(0, player.health - dmg);
      player.invulnerableMs = 220;
      combatPopups.push({ id: nextId(), x: player.x, y: player.y - 20, text: isTraining ? msg("popup.blocked", "BLOCKED!") : blocked ? (proj.guardChips ? msg("popup.guard_hit", `GUARD -${dmg}`, { dmg }) : msg("popup.blocked", "BLOCKED!")) : `-${dmg}`, color: "#63d2ff", lifeMs: 650 });
    }
    return false;
  });
}
