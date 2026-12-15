// Runs before every check. Makes the game repeatable: same random numbers, same clock, and a pretend browser save box.
import { beforeEach } from "vitest";

/** A small, fixed random-number maker. Same seed, same numbers, every time. */
export function makeRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A pretend save box that works like the browser's localStorage. */
export class FakeStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.has(k) ? (this.data.get(k) as string) : null; }
  setItem(k: string, v: string) { this.data.set(k, String(v)); }
  removeItem(k: string) { this.data.delete(k); }
  clear() { this.data.clear(); }
  get length() { return this.data.size; }
  key(i: number) { return Array.from(this.data.keys())[i] ?? null; }
}

export const storage = new FakeStorage();
(globalThis as any).window = { localStorage: storage };

export const FIXED_NOW = 1_700_000_000_000;
export let SEED = 12345;
export function useSeed(seed: number) { SEED = seed; Math.random = makeRandom(seed); }

beforeEach(() => {
  storage.clear();
  useSeed(12345);
  Date.now = () => FIXED_NOW;
});
