// The game's dice: every rule file asks here for a random number instead of
// calling Math.random itself. Right now it simply forwards to Math.random, so
// the luck is exactly the same as before (same calls, same order).
// Math.random is looked up on every roll (not saved once), so anything that
// swaps Math.random later still works the same way.

let source: (() => number) | null = null;

/** A random number from 0 up to (not including) 1, just like Math.random(). */
export function roll(): number {
  return source ? source() : Math.random();
}

/** Tests only: use a different dice source. Pass null to go back to Math.random. */
export function setDiceSource(fn: (() => number) | null): void {
  source = fn;
}

export const dice = { roll, setDiceSource };
