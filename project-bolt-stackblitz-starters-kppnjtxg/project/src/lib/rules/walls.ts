// Is a wall in the way? One test, used by the engine (players and enemies walking)
// and by projectile-rules.ts (shots and slashes). It is the exact test both files
// had typed out before: walls are boxes, props are circles, broken props don't count.
//
// These look alike but behave differently; merging would change the game; for later:
//   - deep-signal-engine.ts rectOverlaps (used when the floor is built): it adds a
//     padding on every side, so it is a different test, not this one.
//   - projectile-rules.ts swingBlockedByWall: it uses this test, but checks five points
//     on three lines between the player and the enemy. It is the only line-of-sight
//     check, so there is nothing to merge it with.
import type { RoomDefinition } from "../deep-signal-engine";

/** True when a circle at (x, y) with this radius touches a wall or a prop that is not broken. */
export function touchesWall(x: number, y: number, room: RoomDefinition, radius: number) {
  const hitsWall = room.blockers.some(
    (blocker) =>
      x + radius > blocker.x &&
      x - radius < blocker.x + blocker.width &&
      y + radius > blocker.y &&
      y - radius < blocker.y + blocker.height,
  );
  if (hitsWall) return true;
  return room.props.some((prop) => !prop.broken && Math.hypot(x - prop.x, y - prop.y) < radius + prop.radius);
}
