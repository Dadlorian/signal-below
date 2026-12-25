// How much does an enemy hit hurt? One formula for the hits that were typed out
// the same way in several files:
//   at least minDamage, otherwise round(enemy damage x floor power x one factor)
// The multiplying order is kept exactly (damage, then power, then the factor),
// so every hit is the same number as before, down to the last digit.
//
// These look alike but behave differently; merging would change the game; for later:
//   - boss-abilities-early.ts Warden ground slam: multiplies by TWO factors (slam x guard).
//     Folding them into one factor changes the rounding of a few hits.
//   - mob-abilities.ts archer arrow: damage x power with no factor at all.
//   - projectile-rules.ts explosion: shot damage x guard factor, no floor power.
//   - deep-signal-engine.ts enemy shot hitting the player: blocked shots that chip use
//     BLOCKED_BULLET_DAMAGE_FACTOR with a floor of 1, others a floor of 3, no power.
//   - deep-signal-engine.ts player hits (swing, props, mimic): built from the player's
//     attack, with crits, charge and brute armor; a different formula.
//   - The guard factor is 0.3 for some hits and 0.25 (blocked) for others. That is his
//     design today; each place still passes its own factor.

/** Enemy hit damage: Math.max(minDamage, Math.round(enemyDamage * powerScale * factor)). */
export function enemyHitDamage(enemyDamage: number, powerScale: number, factor: number, minDamage: number) {
  return Math.max(minDamage, Math.round(enemyDamage * powerScale * factor));
}
