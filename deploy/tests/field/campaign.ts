// FIELD TEST campaign simulator (our tool, not his game). See field/DESIGN.md section 3 and field/trace-format.md.
// runCampaign(persona, skill, seed, budget) plays one player from a fresh save to the end of the budget, carrying the
// profile between runs the way the screen does (DEPLOY AGAIN = startDeepSignalRun at the highest unlocked link),
// and returns a `signal-field-trace/1` trace. It only reads the run state; it never changes how the engine works.
// The player (opts.player) comes from playtest/players/<name>.ts (loaded by field/plugins.ts). A field trip
// (opts.area, from playtest/areas/<name>.ts) may set a starting save and a goal floor; its traces are `/1.1`.
import * as E from "@game/lib/deep-signal-engine";
import * as S from "@game/lib/deep-signal-store";
import { frame, atFloorClear } from "../lib/drive";
import { useSeed, FIXED_NOW } from "../lib/setup";
import { newMem } from "../bots/bots";
import { SKILL_MODEL, SkillHands, skillNoise, type PersonaName, type SkillName } from "./personas";
import { powerOf, type Player } from "./kit";

export const FORMAT = "signal-field-trace/1";
export const TRIP_FORMAT = "signal-field-trace/1.1";
const FRAME_MS = 16;

/** THE budget numbers (one place). The integrator measures and tunes them for the wall-time targets. */
export const BUDGETS = {
  quick: { maxRuns: 30, maxGameMinutes: 90 },
  full: { maxRuns: 150, maxGameMinutes: 300 },
  floorFrameCap: 3750,  // as bots/play.ts (60 s of game time on one floor = "stuck")
  plateauRuns: 12,      // runs in a row with no new deepest floor, no level-up and no new item
  sampleEvery: 60,      // frames between samples (~0.96 s)
};
export type Mode = "quick" | "full";
export interface Budget { maxRuns: number; maxGameMinutes: number; floorFrameCap: number; plateauRuns: number; }
export const budgetFor = (mode: Mode): Budget => ({ ...BUDGETS[mode], floorFrameCap: BUDGETS.floorFrameCap, plateauRuns: BUDGETS.plateauRuns });

export interface TripSetup { name: string; start?: { floor?: number; level?: number; gold?: number; upgrades?: Record<string, number>; gear?: string } | null; stopAt?: { floor: number } | null; }
export interface CampaignOptions { mode?: Mode; budget?: Partial<Budget>; game?: string; player?: Player; area?: TripSetup; }

const pct = (a: number, b: number) => (b > 0 ? Math.round((100 * a) / b) : 0);
const r1 = (n: number) => Math.round(n * 10) / 10;
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)]! : 0; };
const highestLink = (profile: any) => Math.max(1, ...profile.unlockedSignalLinks);

export function runCampaign(persona: PersonaName, skill: SkillName, seed: number, opts: CampaignOptions = {}): any {
  const mode: Mode = opts.mode ?? "quick";
  const budget: Budget = { ...budgetFor(mode), ...(opts.budget ?? {}) };
  const P = opts.player;
  if (!P) throw new Error(`unknown persona ${persona} (no players/${persona}.ts loaded)`);
  const trip = opts.area ?? null;
  if (!SKILL_MODEL[skill]) throw new Error(`unknown skill ${skill}`);

  // 1. one seed, one fixed clock, for the whole campaign
  useSeed(seed);
  Date.now = () => FIXED_NOW;
  const hands = new SkillHands(skill, skillNoise(seed, skill), FRAME_MS);

  const events: any[] = [];
  const runs: any[] = [];
  const seenEnemies = new Set<string>(), seenItems = new Set<string>(), seenBosses = new Set<string>(), seenSectors = new Set<string>();
  const bossTries = new Map<number, number>();
  let frames = 0;
  const t = () => frames * FRAME_MS;

  const snap = (profile: any) => ({
    level: profile.level, xp: profile.xp, gold: profile.gold, diamonds: profile.diamonds, deepest: profile.deepestFloor, highestLink: highestLink(profile),
    vaultStacks: profile.bankedGear.length, itemsFound: profile.discoveredItems.length, enemiesSeen: seenEnemies.size,
    slots: { ...profile.slotUpgradeLevels }, power: powerOf(profile),
  });

  // 2. fresh profile, intro watched (the training room is skipped and not measured)
  //    (a field trip with `start` begins from a made-up save instead, see tripProfile)
  const fresh = trip?.start ? tripProfile(trip.start) : { ...S.createDefaultSurveyorProfile(), introWatched: true };
  for (const k of fresh.discoveredItems) seenItems.add(k);
  let pre: any = E.createDeepSignalRun(fresh, 1, "title"); // the state DEPLOY is pressed on
  if (trip?.start?.gear === "found-on-start-floor") pre = E.equipBestGearFromBank(pre);
  let quiet = 0; // runs in a row with nothing new
  let endReason: "victory" | "max-runs" | "max-time" | "plateau" | "goal" = "max-runs";
  let goal = false; // a field trip's stopAt floor was cleared

  for (let runNo = 1; ; runNo++) {
    if (runNo > budget.maxRuns) { endReason = "max-runs"; break; }
    if (t() >= budget.maxGameMinutes * 60_000) { endReason = "max-time"; break; }

    // 3. one run
    const startProfile = pre.profile;
    const startSnap = snap(startProfile);
    let state: any = E.startDeepSignalRun(pre, highestLink(startProfile));
    const startFloor = state.roomIndex + 1;
    const bot = P.makeBot();
    const mem = newMem(seed * 1000 + runNo);
    hands.reset();
    const t0 = t();
    const samples: number[][] = [];
    let runFrames = 0, floorFrames = 0, floorKills0 = 0, minHpPct = 100, nearArmed = true, newItems = 0;
    let outcome: "died" | "extracted" | "victory" | "stuck" = "stuck";
    const ev = (type: string, extra: object, floor = state.roomIndex + 1) => events.push({ t: t(), run: runNo, floor, type, ...extra });
    const hpPct = (s: any) => pct(s.player.health, s.player.maxHealth);

    const floorStart = () => {
      floorFrames = 0; floorKills0 = state.kills; minHpPct = hpPct(state);
      const floor = state.roomIndex + 1;
      const crowd = state.enemies.filter((e: any) => e.kind !== "boss");
      const boss = state.enemies.find((e: any) => e.kind === "boss");
      const hero = E.computePlayerMaxStats(state.player.level, state.player.stats, state.equippedGear, state.profile.slotUpgradeLevels, state.profile.activeSkin);
      const hpMed = med(crowd.map((e: any) => e.maxHealth));
      const dmgMed = med(crowd.filter((e: any) => e.damage > 0).map((e: any) => e.damage));
      const bossHp = boss ? boss.maxHealth : 0;
      const killHp = hpMed || bossHp, dieDmg = dmgMed || (boss ? boss.damage : 0);
      const isBoss = !!state.currentRoom.isBossFloor;
      if (isBoss) bossTries.set(floor, (bossTries.get(floor) ?? 0) + 1);
      ev("floor-start", { boss: isBoss, sector: state.currentRoom.biome.id, enemies: state.enemies.length,
        challenge: { hpMed, dmgMed, bossHp, hitsToKill: hero.totalAttack ? r1(killHp / hero.totalAttack) : 0, hitsToDie: dieDmg ? r1(hero.maxHealth / dieDmg) : 0 } });
      const sid = state.currentRoom.biome.id;
      if (!seenSectors.has(sid)) { seenSectors.add(sid); ev("first-seen", { what: "sector", id: sid }); }
    };

    ev("run-start", { snap: startSnap });
    floorStart();

    for (;;) {
      const before = state;
      const input = before.status === "playing" ? hands.apply(before, bot.input(before, mem), FRAME_MS) : {};
      state = frame(before, input, FRAME_MS);
      frames++; runFrames++; floorFrames++;
      const floor = state.roomIndex + 1;
      const hp = hpPct(state);
      if (state.status === "playing" || state.status === "boss-intro") minHpPct = Math.min(minHpPct, hp);

      // boss intro over
      if (before.status === "boss-intro" && state.status === "playing") {
        const spec = state.currentRoom.bossSpec;
        const boss = state.enemies.find((e: any) => e.kind === "boss");
        if (spec) {
          ev("boss-start", { name: spec.name, bossHp: boss ? boss.maxHealth : 0, heroHpPct: hp });
          if (!seenBosses.has(spec.name)) { seenBosses.add(spec.name); ev("first-seen", { what: "boss", id: spec.name }); }
        }
      }
      // in-frame events, in the agreed order: level-up, loot, chest, prop-break, first-seen, near-death
      for (let lv = before.player.level; lv < state.player.level; lv++) { ev("level-up", { from: lv, to: lv + 1 }); }
      if (state.status !== "defeated") {
        if (state.carriedGold > before.carriedGold) ev("loot", { kind: "gold", amount: state.carriedGold - before.carriedGold });
        if (state.carriedDiamonds > before.carriedDiamonds) ev("loot", { kind: "gem", amount: state.carriedDiamonds - before.carriedDiamonds });
      }
      const newGear = state.carriedGear.length > before.carriedGear.length ? state.carriedGear.slice(before.carriedGear.length) : [];
      const firstItems: string[] = [];
      for (const g of newGear) {
        const isNew = !seenItems.has(g.baseKey);
        if (isNew) { seenItems.add(g.baseKey); firstItems.push(g.baseKey); newItems++; }
        ev("loot", { kind: "gear", rarity: g.rarity, slot: g.slot, baseKey: g.baseKey, isNew });
      }
      const c0 = before.currentRoom.rareChest, c1 = state.currentRoom.rareChest;
      if (c0 && !c0.opened && c1 && c1.opened) ev("chest", { rarity: c0.rarity, mimic: false });
      else if (c0 && !c0.opened && !c1 && state.enemies.some((e: any) => e.kind === "mimic") && !before.enemies.some((e: any) => e.kind === "mimic")) ev("chest", { rarity: c0.rarity, mimic: true });
      const p0 = before.currentRoom.props, p1 = state.currentRoom.props;
      if (p0 !== p1) for (let i = 0; i < p1.length; i++) if (p1[i].broken && p0[i] && !p0[i].broken) ev("prop-break", { kind: p1[i].kind });
      if (state.status === "playing") {
        const px = state.player.x, py = state.player.y;
        for (const e of state.enemies) if (!seenEnemies.has(e.kind) && Math.hypot(e.x - px, e.y - py) < 150) { seenEnemies.add(e.kind); ev("first-seen", { what: "enemy", id: e.kind }); }
      }
      for (const k of firstItems) ev("first-seen", { what: "item", id: k });
      if (state.status === "playing" || state.status === "defeated") {
        if (nearArmed && state.player.health < state.player.maxHealth * 0.15) { nearArmed = false; ev("near-death", { hpPct: Math.max(0, hp) }); }
        else if (!nearArmed && state.player.health > state.player.maxHealth * 0.3) nearArmed = true;
      }
      if (state.lastBossEvent && state.lastBossEvent.bossFloor === floor && before.lastBossEvent?.bossFloor !== floor) {
        ev("boss-win", { name: state.lastBossEvent.bossName, seconds: r1((floorFrames * FRAME_MS) / 1000), hpPct: hp, tryNo: bossTries.get(floor) ?? 1 });
      }
      if (state.status === "playing" && runFrames % BUDGETS.sampleEvery === 0) samples.push([t() - t0, floor, hp, state.enemies.length, state.carriedGold, state.player.level]);

      // status events
      const secs = r1((floorFrames * FRAME_MS) / 1000);
      if (state.status === "defeated") {
        const near = nearestThreat(before);
        ev("death", { seconds: secs, minHpPct: 0, keptGold: state.profile.gold - before.profile.gold, killer: near, boss: !!state.currentRoom.isBossFloor });
        outcome = "died"; break;
      }
      if (state.status === "floor-clear" || state.status === "victory-ending") {
        ev("floor-clear", { seconds: secs, hpPct: hp, minHpPct, kills: state.kills - floorKills0 });
        if (state.status === "victory-ending") {
          state = E.bankVictory(state);
          ev("victory", { snap: snap(state.profile) });
          outcome = "victory"; break;
        }
        const choice = trip?.stopAt && floor >= trip.stopAt.floor ? (goal = true, "extract") : P.onFloorClear(state, startFloor, startSnap.deepest);
        if (choice === "descend") {
          const b = state;
          state = atFloorClear(state, "descend");
          ev("descend", { keptGold: state.carriedGold - b.carriedGold, keptGear: state.carriedGear.length - b.carriedGear.length }, b.roomIndex + 1);
          for (const g of state.carriedGear.slice(b.carriedGear.length)) if (!seenItems.has(g.baseKey)) { seenItems.add(g.baseKey); newItems++; ev("first-seen", { what: "item", id: g.baseKey }, b.roomIndex + 1); }
          floorStart();
          continue;
        }
        const b = state;
        state = atFloorClear(state, "extract");
        ev("extract", { bankedGold: b.carriedGold, bankedGems: b.carriedDiamonds, bankedGear: b.carriedGear.length - state.carriedGear.length, leftBehind: state.carriedGear.length });
        outcome = "extracted"; break;
      }
      if (floorFrames >= budget.floorFrameCap) {
        const p = state.player;
        const where = `floor ${floor} hero ${Math.round(p.x)},${Math.round(p.y)} hp ${Math.round(p.health)}/${p.maxHealth} guard ${p.guarding} vs ` +
          state.enemies.map((e: any) => `${e.kind}@${Math.round(e.x)},${Math.round(e.y)} hp${e.health}${e.burrowed ? " burrowed" : ""}`).join("; ");
        ev("stuck", { seconds: secs, enemiesLeft: state.enemies.length, where });
        outcome = "stuck"; break;
      }
    }

    // the profile carried to the next run (stuck: back to the run-start profile, as if the tab was closed)
    const endState = outcome === "stuck" ? pre : state;
    const run = { run: runNo, startFloor, t0, t1: t(), frames: runFrames, outcome, lastFloor: state.roomIndex + 1, start: startSnap, end: snap(endState.profile), samples };
    runs.push(run);
    const somethingNew = outcome !== "stuck" && (run.end.deepest > startSnap.deepest || run.end.level > startSnap.level || newItems > 0);
    quiet = somethingNew ? 0 : quiet + 1;

    if (outcome === "victory") { endReason = "victory"; pre = state; break; }
    if (goal) { endReason = "goal"; pre = state; break; }

    // 5. town phase (0 game time)
    const town = P.town(endState);
    for (const a of town.actions) events.push({ t: t(), run: runNo, floor: run.lastFloor, type: "town", ...a });
    pre = town.state;
    if (town.actions.length) run.end = snap(pre.profile);

    if (quiet >= budget.plateauRuns) { endReason = "plateau"; events.push({ t: t(), run: runNo, floor: pre.profile.deepestFloor, type: "plateau", runs: quiet }); break; }
  }

  const m = SKILL_MODEL[skill];
  return {
    format: trip ? TRIP_FORMAT : FORMAT,
    meta: {
      persona, skill, seed, mode, game: opts.game ?? process.env.GAUNTLET_LABEL ?? "here", frameMs: FRAME_MS, sampleEvery: BUDGETS.sampleEvery,
      budget: { maxRuns: budget.maxRuns, maxGameMinutes: budget.maxGameMinutes, floorFrameCap: budget.floorFrameCap, plateauRuns: budget.plateauRuns },
      skillModel: { reactionMs: m.reactionMs, aimSdDeg: m.aimSdDeg, aps: m.aps }, introSkipped: true,
      ...(trip ? { area: trip.name, start: trip.start ?? null, stopAt: trip.stopAt ?? null } : {}),
    },
    runs,
    events: events.map((e, i) => [e, i] as const).sort((a, b) => a[0].t - b[0].t || a[1] - b[1]).map(([e]) => e),
    end: { reason: endReason, runs: runs.length, frames, t: t(), final: snap(pre.profile) },
  };
}

/** A field trip's starting save, made with the game's own functions: all signal links up to `floor` unlocked, the
 *  floor before it counted as reached, `level` with the xp the game asks for that level (and one stat point per
 *  level, put into damage as the game does), slot upgrades, gold, and (gear: "found-on-start-floor") one piece of
 *  gear per slot made for that floor, put in the vault (EQUIP BEST is pressed right after). */
function tripProfile(start: NonNullable<TripSetup["start"]>): any {
  const floor = start.floor ?? 1;
  const gear = start.gear === "found-on-start-floor" ? ((E as any).ALL_GEAR_SLOTS as string[]).map((slot) => E.makeGear(floor, slot as any)) : [];
  const base: any = S.createDefaultSurveyorProfile(gear as any);
  const level = start.level ?? 1;
  let xpToNext = base.xpToNext;
  for (let l = 1; l < level; l++) xpToNext = Math.round(xpToNext * 1.22 + 25); // the same rule as the engine's addXP
  const links: number[] = []; for (let f = 1; f <= floor; f += 10) links.push(f);
  return {
    ...base, introWatched: true, level, xp: 0, xpToNext,
    stats: { ...base.stats, damagePoints: base.stats.damagePoints + (level - 1) },
    gold: start.gold ?? base.gold,
    slotUpgradeLevels: upgradesFor(base.slotUpgradeLevels, start.upgrades ?? {}),
    unlockedSignalLinks: links, deepestFloor: Math.max(1, floor - 1), lastBattledFloor: floor,
  };
}

/** upgrades: { all: 13 } sets every slot; a slot name ({ weapon: 20 }) sets one slot and wins over all */
function upgradesFor(base: Record<string, number>, ups: Record<string, number>): Record<string, number> {
  const out = { ...base };
  if (ups.all != null) for (const k of Object.keys(out)) out[k] = ups.all;
  for (const [k, v] of Object.entries(ups)) if (k !== "all" && k in out) out[k] = v;
  return out;
}

/** what most likely landed the last hit: the nearest enemy kind, or "shot" when a projectile is closer */
function nearestThreat(run: any): string {
  const p = run.player;
  let kind = "unknown", d = Infinity;
  for (const e of run.enemies) { if (e.kind === "dummy") continue; const x = Math.hypot(e.x - p.x, e.y - p.y); if (x < d) { d = x; kind = e.kind; } }
  for (const s of run.projectiles) if (Math.hypot(s.x - p.x, s.y - p.y) < d) return "shot";
  return kind;
}
