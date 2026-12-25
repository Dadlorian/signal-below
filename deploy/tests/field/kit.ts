// FIELD TEST kit: the ONE module a playtest/ file may import (as "@field/kit"). Our file, not his game.
// It hands out what a player, a measure or an area needs, so his files never reach into the Gauntlet's insides.
// The town helpers below were moved here unchanged from field/personas.ts (same code, same order of calls).
import * as E from "@game/lib/deep-signal-engine";
import * as chest from "@game/lib/chest-loot";
import { IDLE, type Input } from "../lib/drive";
import { BOTS as RAW_BOTS, careful, masher, nearest, walk, tap, norm, newMem, type Bot, type Mem } from "../bots/bots";
// @ts-ignore plain .mjs
import { attemptsOf, computeMetrics, SRC, T } from "./metrics.mjs";

/** The ready-made bots, with one line each (shown by the README and by the error below). */
export const BOT_ABOUT: Record<string, string> = {
  careful: "fights carefully: guards, dodges when hurt, backs off when health is low",
  "deep-diver": "fights exactly like careful (your player's onFloorClear decides when to extract, not the bot)",
  "extract-early": "fights exactly like careful (same reason)",
  masher: "walks at the nearest enemy and presses attack, no guard, no dodge",
};
/** BOTS.careful!() etc. A name that is not there says which names are (instead of "is not a function"). */
export const BOTS: Record<string, () => Bot> = new Proxy(RAW_BOTS, {
  get(target, key) {
    if (typeof key !== "string" || key in target) return (target as any)[key];
    return () => { throw new Error(`there is no BOTS.${key}. Use BOTS.careful!() or BOTS.masher!(). To grab loot and chests: new player NAME --from collector`); };
  },
});

export { E, chest, IDLE, careful, masher, nearest, walk, tap, norm, newMem, attemptsOf, SRC, T };
export type { Input, Bot, Mem };

/** What happened in the town phase (one entry per action that changed the profile). */
export interface TownAction { action: "equip" | "upgrade" | "sell"; changed?: number; slot?: string; levels?: number; gold?: number; stacks?: number; powerBefore: number; powerAfter: number; }

/** A player type (playtest/players/<name>.ts). See playtest/README.md. */
export interface Player {
  name: string;
  about: string;
  builtOn: string;
  baseline?: boolean;
  makeBot(): Bot;
  onFloorClear(run: any, startFloor: number, startDeepest: number): "descend" | "extract";
  town(state: any): { state: any; actions: TownAction[] };
}

/** A field trip (playtest/areas/<name>.ts). See playtest/README.md. */
export interface Area {
  name: string; about: string; core?: true;
  players?: string[] | "all"; baseline?: string | null; skills?: ("new" | "good")[];
  seeds?: number; seed?: number;
  start?: { floor?: number; level?: number; gold?: number; upgrades?: Record<string, number>; gear?: "none" | "found-on-start-floor" }; // "none" = the plain Common starter gear a new save wears
  stopAt?: { floor: number };
  budget?: { maxRuns?: number; maxGameMinutes?: number };
  quick?: { seeds?: number; maxRuns?: number; maxGameMinutes?: number };
  measures?: string[] | "all";
}

/** A measure (playtest/measures/<name>.mjs). See playtest/README.md. */
export interface Measure {
  name: string; title: string; why: string; core?: string;
  compute(traces: any[], ctx: { group: string; area: string; T: any; traces: any[] }): any;
  warn(value: any, ctx: any): null | string | string[];
  show?(value: any, ctx: any): string;
}

// ---------- power and town helpers (engine functions only) ----------
export function powerOf(profile: any): { attack: number; maxHealth: number; index: number } {
  const s = E.computePlayerMaxStats(profile.level, profile.stats, profile.equippedGear, profile.slotUpgradeLevels, profile.activeSkin);
  return { attack: s.totalAttack, maxHealth: s.maxHealth, index: s.totalAttack * s.maxHealth };
}
export const SLOTS: string[] = (E as any).ALL_GEAR_SLOTS;

/** EQUIP BEST from the vault */
export function equipBest(state: any, actions: TownAction[]): any {
  const before = powerOf(state.profile).index;
  const next = E.equipBestGearFromBank(state);
  const changed = SLOTS.filter((s) => (next.equippedGear[s]?.id ?? null) !== (state.equippedGear[s]?.id ?? null)).length;
  if (changed > 0) actions.push({ action: "equip", changed, powerBefore: before, powerAfter: powerOf(next.profile).index });
  return next;
}
/** every gold piece into one slot ("max") */
export function upgradeAllInto(state: any, slot: string, actions: TownAction[]): any {
  const before = powerOf(state.profile).index, lv0 = state.profile.slotUpgradeLevels[slot] ?? 1, g0 = state.profile.gold + state.carriedGold;
  const next = E.upgradeEquippedSlotBulkWithGold(state, slot as any, "max");
  const lv1 = next.profile.slotUpgradeLevels[slot] ?? 1;
  if (lv1 > lv0) actions.push({ action: "upgrade", slot, levels: lv1 - lv0, gold: g0 - (next.profile.gold + next.carriedGold), powerBefore: before, powerAfter: powerOf(next.profile).index });
  return next;
}
/** one level at a time into the lowest slot, until the next one is too dear. Planned first, then applied one slot at a
 *  time (a slot's cost depends only on its own level, so the end state is the same) so each action's power numbers chain. */
export function spreadGold(state: any, actions: TownAction[]): any {
  const lv0: Record<string, number> = {}, lv: Record<string, number> = {};
  for (const s of SLOTS) lv0[s] = lv[s] = state.profile.slotUpgradeLevels[s] ?? 1;
  let gold = state.profile.gold + state.carriedGold;
  for (let guard = 0; guard < 5000; guard++) {
    const slot = [...SLOTS].sort((a, b) => lv[a]! - lv[b]! || SLOTS.indexOf(a) - SLOTS.indexOf(b))[0]!;
    const plan = E.getMultiSlotUpgradePlan(lv[slot]!, gold, 1);
    if (plan.levelsGained <= 0) break;
    gold -= plan.totalCost; lv[slot] = plan.nextLevel;
  }
  for (const slot of SLOTS) {
    const n = lv[slot]! - lv0[slot]!;
    if (n <= 0) continue;
    const before = powerOf(state.profile).index, g0 = state.profile.gold + state.carriedGold;
    const next = E.upgradeEquippedSlotBulkWithGold(state, slot as any, n);
    const got = (next.profile.slotUpgradeLevels[slot] ?? 1) - lv0[slot]!;
    if (got > 0) actions.push({ action: "upgrade", slot, levels: got, gold: g0 - (next.profile.gold + next.carriedGold), powerBefore: before, powerAfter: powerOf(next.profile).index });
    state = next;
  }
  return state;
}
/** sell every Common stack once the vault holds more than 200 stacks */
export function sellCommons(state: any, actions: TownAction[]): any {
  if (state.profile.bankedGear.length <= 200) return state;
  const before = powerOf(state.profile).index, g0 = state.profile.gold;
  let stacks = 0;
  for (const item of state.profile.bankedGear.filter((i: any) => i.rarity === "Common")) {
    const next = E.sellBankItemStack(state, item.id, item.count);
    if (next !== state) { stacks++; state = next; }
  }
  if (stacks) actions.push({ action: "sell", stacks, gold: state.profile.gold - g0, powerBefore: before, powerAfter: powerOf(state.profile).index });
  return state;
}
/** health as a whole number 0-100 (run.player.health out of run.player.maxHealth). Half health: healthPercent(run) < 50 */
export const healthPercent = (run: any) => Math.round((100 * run.player.health) / Math.max(1, run.player.maxHealth));
/** health under 35% */
export const lowHp = (run: any) => run.player.health < run.player.maxHealth * 0.35;
/** the cheapest next slot upgrade right now */
export const lowestUpgradeCost = (run: any) => Math.min(...SLOTS.map((s) => E.getSlotUpgradeCost(run.profile.slotUpgradeLevels[s] ?? 1)));

// ---------- for measures ----------
/** the middle number of a list (null for an empty list) */
export const median = (a: number[]) => { const s = a.filter((x) => Number.isFinite(x)).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1]! + s[m]!) / 2; };
const cache = new WeakMap<any[], any>();
/** the Field Test's own numbers (M1..M11) for these traces, worked out once per list */
export function coreFor(traces: any[]): any {
  let m = cache.get(traces);
  if (!m) { m = computeMetrics(traces); cache.set(traces, m); }
  return m;
}
