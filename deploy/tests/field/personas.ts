// FIELD TEST personas (our tool, not his game). See field/DESIGN.md section 2.
// After Holmgård, Green, Liapis, Togelius 2018 ("Automated Playtesting with Procedural Personas"): a few archetypal
// players chosen by designer intuition. Each one is built on a bot from bots/bots.ts (imported, not copied).
// The skill model's SHAPE (reaction delay, aim precision, actions per second) is after Isaksen, Nealen et al. 2018;
// the NUMBERS are our own assumptions.
import * as E from "@game/lib/deep-signal-engine";
import * as chest from "@game/lib/chest-loot";
import { IDLE, type Input } from "../lib/drive";
import { makeRandom } from "../lib/setup";
import { BOTS, careful, nearest, walk, tap, norm, type Bot, type Mem } from "../bots/bots";

export type PersonaName = "rusher" | "careful" | "collector" | "grinder" | "masher";
export type SkillName = "new" | "good";
export const PERSONAS: PersonaName[] = ["rusher", "careful", "collector", "grinder"];
export const BASELINE: PersonaName = "masher";
export const SKILLS: SkillName[] = ["new", "good"];

/** Isaksen-style motor skill. Our assumptions (DESIGN.md "Skill model"). */
export const SKILL_MODEL: Record<SkillName, { reactionMs: number; aimSdDeg: number; aps: number }> = {
  new: { reactionMs: 300, aimSdDeg: 20, aps: 4 },
  good: { reactionMs: 150, aimSdDeg: 6, aps: 8 },
};
export const skillIndex = (s: SkillName) => SKILLS.indexOf(s);

/** What happened in the town phase (one entry per action that changed the profile). */
export interface TownAction { action: "equip" | "upgrade" | "sell"; changed?: number; slot?: string; levels?: number; gold?: number; stacks?: number; powerBefore: number; powerAfter: number; }

export interface Persona {
  name: PersonaName;
  builtOn: string;
  /** a fresh bot for one run (bots keep closure memory) */
  makeBot(): Bot;
  /** DESCEND or EXTRACT at a floor-clear. `startFloor` = the floor this run started on, `startDeepest` = the deepest
   *  floor the profile had reached when this run started. */
  onFloorClear(run: any, startFloor: number, startDeepest: number): "descend" | "extract";
  /** between runs: returns the new run state and the actions that changed something */
  town(state: any): { state: any; actions: TownAction[] };
}

// ---------- power and town helpers (engine functions only) ----------
export function powerOf(profile: any): { attack: number; maxHealth: number; index: number } {
  const s = E.computePlayerMaxStats(profile.level, profile.stats, profile.equippedGear, profile.slotUpgradeLevels, profile.activeSkin);
  return { attack: s.totalAttack, maxHealth: s.maxHealth, index: s.totalAttack * s.maxHealth };
}
const SLOTS: string[] = (E as any).ALL_GEAR_SLOTS;

function equipBest(state: any, actions: TownAction[]): any {
  const before = powerOf(state.profile).index;
  const next = E.equipBestGearFromBank(state);
  const changed = SLOTS.filter((s) => (next.equippedGear[s]?.id ?? null) !== (state.equippedGear[s]?.id ?? null)).length;
  if (changed > 0) actions.push({ action: "equip", changed, powerBefore: before, powerAfter: powerOf(next.profile).index });
  return next;
}
/** every gold piece into one slot ("max") */
function upgradeAllInto(state: any, slot: string, actions: TownAction[]): any {
  const before = powerOf(state.profile).index, lv0 = state.profile.slotUpgradeLevels[slot] ?? 1, g0 = state.profile.gold + state.carriedGold;
  const next = E.upgradeEquippedSlotBulkWithGold(state, slot as any, "max");
  const lv1 = next.profile.slotUpgradeLevels[slot] ?? 1;
  if (lv1 > lv0) actions.push({ action: "upgrade", slot, levels: lv1 - lv0, gold: g0 - (next.profile.gold + next.carriedGold), powerBefore: before, powerAfter: powerOf(next.profile).index });
  return next;
}
/** one level at a time into the lowest slot, until the next one is too dear. Planned first, then applied one slot at a
 *  time (a slot's cost depends only on its own level, so the end state is the same) so each action's power numbers chain. */
function spreadGold(state: any, actions: TownAction[]): any {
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
/** grinder: sell every Common stack once the vault holds more than 200 stacks */
function sellCommons(state: any, actions: TownAction[]): any {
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

// ---------- collector: careful fighting, plus a loot goal when no enemy is within 120 px ----------
const LOOT_CALM_PX = 120;
const LOOT_GIVE_UP_MS = 20_000; // our choice: stop chasing loot on a floor after 20 s of trying (an unreachable prop would get it stuck)

function collectorBot(): Bot {
  const base = careful("collector", () => "descend");
  let floor = -1, lootMs = 0;
  return {
    name: "collector",
    input(run: any, mem: Mem): Input {
      if (run.roomIndex !== floor) { floor = run.roomIndex; lootMs = 0; }
      const near = nearest(run);
      if ((near && near.d < LOOT_CALM_PX) || lootMs >= LOOT_GIVE_UP_MS) return base.input(run, mem);
      const p = run.player;
      let goal: { x: number; y: number; kind: "pickup" | "prop" | "chest"; r: number } | null = null, gd = Infinity;
      for (const pk of run.pickups) { const d = Math.hypot(pk.x - p.x, pk.y - p.y); if (d < gd) { gd = d; goal = { x: pk.x, y: pk.y, kind: "pickup", r: 0 }; } }
      if (!goal) for (const pr of run.currentRoom.props) { if (pr.broken) continue; const d = Math.hypot(pr.x - p.x, pr.y - p.y); if (d < gd) { gd = d; goal = { x: pr.x, y: pr.y, kind: "prop", r: pr.radius }; } }
      const c = run.currentRoom.rareChest;
      if (!goal && c && !c.opened) { gd = Math.hypot(c.x - p.x, c.y - p.y); goal = { x: c.x, y: c.y, kind: "chest", r: 0 }; }
      if (!goal) return base.input(run, mem);
      lootMs += 16;
      mem.frame++;
      const w = walk(run, mem, null, 0, goal);
      const look = norm(goal.x - p.x, goal.y - p.y);
      if (goal.kind === "prop" && gd <= 40 + goal.r) return { ...IDLE, lookX: look.x, lookY: look.y, attack: tap(mem) };
      if (goal.kind === "chest" && gd <= (chest.CHEST_OPEN_RADIUS ?? 38) - 6) return { ...IDLE, lookX: look.x, lookY: look.y, interact: tap(mem) };
      return { ...IDLE, moveX: w.mx, moveY: w.my, lookX: w.look.x, lookY: w.look.y };
    },
    onFloorClear: () => "descend",
  };
}

const lowHp = (run: any) => run.player.health < run.player.maxHealth * 0.35;
const lowestUpgradeCost = (run: any) => Math.min(...SLOTS.map((s) => E.getSlotUpgradeCost(run.profile.slotUpgradeLevels[s] ?? 1)));

export const PERSONA_DEFS: Record<PersonaName, Persona> = {
  rusher: {
    name: "rusher", builtOn: "deep-diver",
    makeBot: () => BOTS["deep-diver"]!(),
    onFloorClear: () => "descend",
    town(state) { const actions: TownAction[] = []; state = equipBest(state, actions); state = upgradeAllInto(state, "weapon", actions); return { state, actions }; },
  },
  careful: {
    name: "careful", builtOn: "careful",
    makeBot: () => BOTS.careful!(),
    onFloorClear: (run) => (lowHp(run) ? "extract" : "descend"),
    town(state) { const actions: TownAction[] = []; state = equipBest(state, actions); state = spreadGold(state, actions); return { state, actions }; },
  },
  collector: {
    name: "collector", builtOn: "careful",
    makeBot: collectorBot,
    // banks the haul once it has beaten its own best floor (integrator change: banking at the first full bag, as first
    // written, extracted on floor 1-3 every run, because links only unlock after bosses, so it never got past floor 4)
    onFloorClear: (run, _start, startDeepest) => (lowHp(run) || (run.roomIndex + 1 > startDeepest && (run.carriedGear.length >= 3 || run.carriedGold >= lowestUpgradeCost(run))) ? "extract" : "descend"),
    town(state) { const actions: TownAction[] = []; state = equipBest(state, actions); state = spreadGold(state, actions); return { state, actions }; },
  },
  grinder: {
    name: "grinder", builtOn: "careful",
    makeBot: () => careful("grinder", () => "descend"),
    // pushes ONE floor past its own best (and at least 2 past the start), then banks. Integrator change: "2 floors past
    // the start" alone kept it on floors 1-3 for ever (links only unlock after bosses), so it never got past floor 4.
    onFloorClear: (run, startFloor, startDeepest) => (run.roomIndex + 1 >= Math.max(startFloor + 2, startDeepest + 1) ? "extract" : "descend"),
    town(state) { const actions: TownAction[] = []; state = equipBest(state, actions); state = spreadGold(state, actions); state = sellCommons(state, actions); return { state, actions }; },
  },
  masher: {
    name: "masher", builtOn: "masher",
    makeBot: () => BOTS.masher!(),
    onFloorClear: () => "descend",
    town(state) { const actions: TownAction[] = []; state = equipBest(state, actions); return { state, actions }; },
  },
};

// ---------- skill wrapper ----------
/** Gaussian noise from our own random stream (Box-Muller). */
function gauss(rnd: () => number): number { const u = Math.max(1e-12, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

/**
 * Wraps a bot's input with the skill model:
 * - reaction delay: the input applied now is the one decided `delay` frames ago (ring buffer). Flushed on a new floor.
 * - aim error: the look angle is turned by a Gaussian angle, drawn again on each new attack press.
 * - actions per second: attack/guard/dodge may change state only when 1000/aps ms passed since the last change
 *   (changes in the same frame count as one action); otherwise the last state is held. Movement is never limited.
 * `rnd` is the campaign's skill-noise stream (makeRandom(seed * 31 + skillIndex)), never Math.random.
 */
export class SkillHands {
  readonly delayFrames: number; readonly aimSdRad: number; readonly minGapMs: number;
  private buf: Input[] = []; private head = 0; private floor = -1;
  private held = { attack: false, guard: false, dodge: false }; private lastChangeMs = -Infinity; private nowMs = 0; private aimRad = 0;
  constructor(skill: SkillName, private rnd: () => number, frameMs = 16) {
    const m = SKILL_MODEL[skill];
    this.delayFrames = Math.round(m.reactionMs / frameMs);
    this.aimSdRad = (m.aimSdDeg * Math.PI) / 180;
    this.minGapMs = 1000 / m.aps;
  }
  /** call at every run start */
  reset() { this.floor = -1; this.held = { attack: false, guard: false, dodge: false }; this.lastChangeMs = -Infinity; this.aimRad = 0; }
  apply(run: any, decided: Input, frameMs = 16): Input {
    this.nowMs += frameMs;
    if (run.roomIndex !== this.floor) { this.floor = run.roomIndex; this.buf = Array.from({ length: this.delayFrames + 1 }, () => ({ ...IDLE })); this.head = 0; }
    this.buf[this.head] = decided;
    this.head = (this.head + 1) % this.buf.length;
    const seen = this.buf[this.head]!; // the oldest entry = decided delayFrames ago
    const want = { attack: !!seen.attack, guard: !!seen.guard, dodge: !!seen.dodge };
    const changes = want.attack !== this.held.attack || want.guard !== this.held.guard || want.dodge !== this.held.dodge;
    if (changes && this.nowMs - this.lastChangeMs >= this.minGapMs) {
      if (want.attack && !this.held.attack) this.aimRad = gauss(this.rnd) * this.aimSdRad;
      this.held = want; this.lastChangeMs = this.nowMs;
    }
    const c = Math.cos(this.aimRad), s = Math.sin(this.aimRad);
    return { ...seen, lookX: seen.lookX * c - seen.lookY * s, lookY: seen.lookX * s + seen.lookY * c, attack: this.held.attack, guard: this.held.guard, dodge: this.held.dodge };
  }
}
export const skillNoise = (seed: number, skill: SkillName) => makeRandom(seed * 31 + skillIndex(skill));
