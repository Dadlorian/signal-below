// Enemy shots. They fly before the enemies take their turn (so a shot fired this step
// does not move yet), and they hit the hero after the enemies' turn.
import type { DeepSignalRun, PlayerInput } from "../../deep-signal-engine";
import type { Frame } from "./frame";
import { shotSurvivesWalls } from "../../projectile-rules";

/** Shots fly: move every shot, drop the ones stopped by walls, too old, or off the floor. */
export function moveShots(state: DeepSignalRun, _input: PlayerInput, deltaMs: number, f: Frame) {
  const { player, seconds, isTraining, combatPopups } = f;
  const { nextId, WORLD_WIDTH, WORLD_HEIGHT } = f.tools;
  f.projectiles = f.projectiles
    .map((proj) => ({ ...proj, x: proj.x + proj.vx * seconds, y: proj.y + proj.vy * seconds, lifeMs: proj.lifeMs - deltaMs }))
    .filter((proj) => shotSurvivesWalls(proj, state.currentRoom, player, isTraining, combatPopups, () => nextId()))
    .filter((proj) => proj.lifeMs > 0 && proj.x >= 22 && proj.x <= WORLD_WIDTH - 22 && proj.y >= 22 && proj.y <= WORLD_HEIGHT - 22);
}
