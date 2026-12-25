// Small number helpers shared by the rule files.
//
// These look alike but behave differently; merging would change the game; for later:
//   - mob-abilities.ts clampTo does Math.min(max, Math.max(min, v)): the same for normal
//     numbers, but if min is ever bigger than max it gives max where this one gives min.
//   - deep-signal-engine.ts normalized() falls back to (1, 0) for very short arrows, while
//     boss-abilities-swarm.ts and projectile-rules.ts divide by (length || 1). Different
//     answers for tiny lengths, so they stay apart.

/** Keep value between min and max: Math.max(min, Math.min(max, value)). */
export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
