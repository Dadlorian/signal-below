import type { CombatPopup, DeepSignalRun, EnemyProjectile, RoomDefinition } from "./deep-signal-engine";

// Tunable numbers for enemy shots meeting walls and props.
const SHOT_WALL_RADIUS = 3; // how fat a shot is when testing against walls and props
const EXPLOSION_RADIUS = 46; // area hit on the player when an explosive shot bursts
const EXPLOSION_GUARD_SCALE = 0.3; // damage multiplier while the player is guarding
const EXPLOSION_MIN_DAMAGE = 3;
const EXPLOSION_INVULNERABLE_MS = 220;
const WORLD_W = 720; // same as WORLD_WIDTH in the engine
const WORLD_H = 400; // same as WORLD_HEIGHT in the engine
const SHOT_EDGE = 22; // the engine removes shots closer than this to the arena edge
const SWING_SIGHT_STEPS = [0.2, 0.35, 0.5, 0.65, 0.8]; // points checked between the player and the enemy (walls are at least 26 thick)
const SWING_SIDE_OFFSET = 0.6; // also check lines to the enemy's sides (times its radius); all must be blocked

// Same test as the engine's collidesWithBlocker: walls, plus props that are not broken yet.
function shotTouchesWall(x: number, y: number, room: RoomDefinition, r = SHOT_WALL_RADIUS) {
  const hitsWall = room.blockers.some((b) => x + r > b.x && x - r < b.x + b.width && y + r > b.y && y - r < b.y + b.height);
  if (hitsWall) return true;
  return room.props.some((prop) => !prop.broken && Math.hypot(x - prop.x, y - prop.y) < r + prop.radius);
}

// Small area hit on the player when an explosive shot hits a wall or runs out of time.
function explode(
  proj: EnemyProjectile,
  player: DeepSignalRun["player"],
  isTraining: boolean,
  combatPopups: CombatPopup[],
  nextId: () => number,
) {
  if (isTraining || player.invulnerableMs > 0) return;
  if (Math.hypot(player.x - proj.x, player.y - proj.y) > EXPLOSION_RADIUS) return;
  const dmg = Math.max(EXPLOSION_MIN_DAMAGE, Math.round(proj.damage * (player.guarding ? EXPLOSION_GUARD_SCALE : 1)));
  player.health = Math.max(0, player.health - dmg);
  player.invulnerableMs = EXPLOSION_INVULNERABLE_MS;
  combatPopups.push({ id: nextId(), x: player.x, y: player.y - 20, text: `-${dmg}`, color: "#ff9f43", lifeMs: 650 });
}

// Filter test for enemy shots: false means the shot dies at a wall or unbroken prop.
// Shots that expire, hit a wall or reach the arena edge while explosive burst first. Shots with ignoresWalls skip the wall test.
export function shotSurvivesWalls(
  proj: EnemyProjectile,
  room: RoomDefinition,
  player: DeepSignalRun["player"],
  isTraining: boolean,
  combatPopups: CombatPopup[],
  nextId: () => number,
) {
  if (proj.lifeMs <= 0) {
    if (proj.explosive) explode(proj, player, isTraining, combatPopups, nextId);
    return true; // the engine's own expiry filter removes it
  }
  const outside = proj.x < SHOT_EDGE || proj.x > WORLD_W - SHOT_EDGE || proj.y < SHOT_EDGE || proj.y > WORLD_H - SHOT_EDGE;
  if (outside) {
    // Reached the arena edge: an explosive shot bursts at the edge, then it is removed here (not by the engine).
    if (proj.explosive) {
      const atEdge = { ...proj, x: Math.max(SHOT_EDGE, Math.min(WORLD_W - SHOT_EDGE, proj.x)), y: Math.max(SHOT_EDGE, Math.min(WORLD_H - SHOT_EDGE, proj.y)) };
      explode(atEdge, player, isTraining, combatPopups, nextId);
    }
    return false;
  }
  if (proj.ignoresWalls || !shotTouchesWall(proj.x, proj.y, room)) return true;
  if (proj.explosive) explode(proj, player, isTraining, combatPopups, nextId);
  return false;
}

// Player's slash: true when a wall or unbroken prop is between the player and the enemy.
// Kind on purpose: an enemy overlapping a wall is never blocked, and the swing only misses
// if the centre line and both side lines are all blocked.
export function swingBlockedByWall(px: number, py: number, ex: number, ey: number, enemyRadius: number, room: RoomDefinition) {
  if (shotTouchesWall(ex, ey, room, enemyRadius)) return false;
  const dx = ex - px;
  const dy = ey - py;
  const len = Math.hypot(dx, dy) || 1;
  const side = enemyRadius * SWING_SIDE_OFFSET;
  const sideX = (-dy / len) * side;
  const sideY = (dx / len) * side;
  const lineBlocked = (tx: number, ty: number) => SWING_SIGHT_STEPS.some((t) => shotTouchesWall(px + (tx - px) * t, py + (ty - py) * t, room, 0));
  return lineBlocked(ex, ey) && lineBlocked(ex + sideX, ey + sideY) && lineBlocked(ex - sideX, ey - sideY);
}
