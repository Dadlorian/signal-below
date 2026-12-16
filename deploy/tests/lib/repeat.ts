// Law 3 helpers: play the same little scenario twice from the same seed and compare.
// Why a FRESH copy of the game each time (vi.resetModules): the game numbers its enemies/pickups with a counter that lives in the
// module and only ever goes up, so a second run in the same copy would get different ids even if the game is perfectly repeatable.
// A fresh copy starts that counter at the same place, so we can compare EVERYTHING (ids included), and a rule that secretly keeps
// state between runs (a module-level variable) is caught too.
import { vi, expect } from "vitest";
import { useSeed, storage, FIXED_NOW } from "./setup";

export interface Fresh { E: any; S: any; drive: any; problems: any }

/** A brand-new copy of the game, with the random numbers set up from `seed` and the clock set to FIXED_NOW + `clockShift` ms. */
export async function fresh(seed: number, clockShift = 0): Promise<Fresh> {
  vi.resetModules();
  storage.clear();
  useSeed(seed);
  Date.now = () => FIXED_NOW + clockShift;
  const E = await import("@game/lib/deep-signal-engine");
  const S = await import("@game/lib/deep-signal-store");
  const drive = await import("./drive");
  const { problems } = await import("./invariants");
  return { E, S, drive, problems };
}

// The only clock readings we expect and accept: the game stamps gear ids ("gear-<time>-<n>", engine makeGear) and boss events ("timestamp").
// They are labels, not game results, so they are blanked before comparing. Anything else that depends on the clock is a real difference.
const CLOCK_LABEL = /\bgear-[0-9a-z]+-(\d+)/g;

/** One outcome as stable text. NaN and Infinity show up as text (JSON would hide them as null); accepted clock labels are blanked. */
export const stable = (x: any): string =>
  JSON.stringify(x, (k, v) => (k === "timestamp" ? "#clock" : typeof v === "number" && !Number.isFinite(v) ? `#${v}` : v === undefined ? "#undefined" : typeof v === "string" ? v.replace(CLOCK_LABEL, "gear-#-$1") : v));

/** First place two outcomes differ, as a short path (for a clear failure message). */
export function firstDifference(a: any, b: any, path = "result", depth = 0): string | null {
  if (Object.is(a, b)) return null;
  if (typeof a !== typeof b || !a || !b || typeof a !== "object" || depth > 12) return `${path}: ${stable(a)?.slice(0, 40)} vs ${stable(b)?.slice(0, 40)}`;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) { const d = firstDifference(a[k], b[k], `${path}.${k}`, depth + 1); if (d) return d; }
  return null;
}

/**
 * Law 3: run `scenario` twice with `seed` (must give the same outcome, down to the last number), and once with `otherSeed`
 * (must give a different one, otherwise the check proves nothing).
 */
export async function repeatable(scenario: (g: Fresh) => any | Promise<any>, seed = 777, otherSeed = 4242, what = "the same seed"): Promise<void> {
  // the clock is moved 3 days between the two runs ON PURPOSE: a rule that quietly reads the time would then play differently
  const a = await scenario(await fresh(seed));
  const b = await scenario(await fresh(seed, 3 * 86_400_000 + 777));
  const c = await scenario(await fresh(otherSeed));
  const diff = firstDifference(JSON.parse(stable(a)), JSON.parse(stable(b)));
  expect(diff, `${what} twice gave different games; first difference at ${diff}`).toBeNull();
  expect(stable(a), "a different seed should give a different game (if not, this check proves nothing)").not.toBe(stable(c));
  expect(stable(a).length, "the scenario produced an empty outcome").toBeGreaterThan(200);
}
