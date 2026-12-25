// FIELD TEST plug-in loader (our file). Finds the son's files in playtest/players, playtest/measures and playtest/areas,
// loads each one on its own (one broken file never stops the others) and checks it against the contract in
// playtest/DESIGN-NOTES.md section 3. Runs only inside Vitest (on the server: inside the container), never on the host.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { E, newMem, type Player, type Measure, type Area } from "./kit";
import * as S from "@game/lib/deep-signal-store";

export const NAME_RE = /^[a-z][a-z0-9-]{0,23}\.(ts|mjs)$/;
export const KINDS = { players: ".ts", measures: ".mjs", areas: ".ts" } as const;
export type Kind = keyof typeof KINDS;
export const LINK_FLOORS = [1, 11, 21, 31, 41, 51, 61, 71, 81, 91];
export const CORE_MEASURES = ["m1-danger", "m2-feel", "m3-floor-time", "m4-level-ups", "m5-rewards", "m6-empty-deaths", "m7-progress", "m8-power"];
export const UPGRADE_KEYS = ["all", "weapon", "helmet", "chestplate", "pants", "shoes", "necklace", "ring"];
export const CAPS = { campaigns: 60, maxRuns: 300, maxGameMinutes: 300, seeds: 5 };
export const TRIP_DEFAULTS = { budget: { maxRuns: 60, maxGameMinutes: 90 }, quick: { seeds: 1, maxRuns: 20, maxGameMinutes: 30 } };

export interface Broken { file: string; reason: string }
export interface Loaded { players: Record<string, Player>; measures: Record<string, Measure>; areas: Record<string, Area>; broken: Broken[]; checks: Broken[] }

export const playtestDir = () => process.env.PLAYTEST_DIR || path.resolve(process.cwd(), "..", "..", "playtest");

/** file names to load in one folder, in plain name order; skipped: _x, .x, *.test.*, sub-folders */
export function pluginFiles(dir: string, kind: Kind): { ok: string[]; bad: Broken[] } {
  let ents: fs.Dirent[] = [];
  try { ents = fs.readdirSync(path.join(dir, kind), { withFileTypes: true }); } catch { return { ok: [], bad: [] }; }
  const ok: string[] = [], bad: Broken[] = [];
  for (const e of ents) {
    if (!e.isFile() || e.name.startsWith("_") || e.name.startsWith(".") || /\.test\./.test(e.name)) continue;
    if (!NAME_RE.test(e.name)) { bad.push({ file: `${kind}/${e.name}`, reason: "file names use only a-z, 0-9 and - (start with a letter, at most 24 letters)" }); continue; }
    if (!e.name.endsWith(KINDS[kind])) { bad.push({ file: `${kind}/${e.name}`, reason: `files in ${kind}/ end in ${KINDS[kind]}` }); continue; }
    ok.push(e.name);
  }
  ok.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  bad.sort((a, b) => (a.file < b.file ? -1 : 1));
  return { ok, bad };
}

const firstLine = (e: any) => String(e?.message ?? e).split("\n")[0]!.replace(/\s+/g, " ").slice(0, 160);
/** why a file did not load, in one line: a typo shows "players/foo.ts:5:2: Expected "}" but found "makeBot"" */
function loadReason(e: any): string {
  const lines = String(e?.message ?? e).split("\n").map((l) => l.trim()).filter(Boolean);
  const pick = (/Transform failed/.test(lines[0] ?? "") || /:$/.test(lines[0] ?? "")) && lines[1] ? lines[1] : lines[0] ?? "unknown error";
  return pick.replace(/^.*?((players|measures|areas)\/)/, "$1").replace(/\s+/g, " ").replace(/ERROR: /, "").slice(0, 160);
}
const isFn = (f: any) => typeof f === "function";
const isStr = (s: any, max: number) => typeof s === "string" && s.trim().length > 0 && s.length <= max;

function checkPlayer(p: any, name: string): string | null {
  if (p.name !== name) return `name must be "${name}" (the file name), it says "${p.name}"`;
  if (!isStr(p.about, 80)) return "about is missing (one plain line, at most 80 letters)";
  for (const f of ["makeBot", "onFloorClear", "town"]) if (!isFn(p[f])) return `${f} is missing or is not a function`;
  if (p.baseline != null && typeof p.baseline !== "boolean") return "baseline must be true or false";
  let bot: any;
  try { bot = p.makeBot(); } catch (e) { return `makeBot stopped: ${firstLine(e)}`; }
  if (!bot || typeof bot.input !== "function") return "makeBot must give back a bot, like: makeBot: () => BOTS.careful!()";
  return null;
}

// ---------- a dry run: does a player read fields a run does not have? (a typo there gives NaN, never an error) ----------
const HINTS: Record<string, string> = {
  hp: "health is run.player.health and run.player.maxHealth, or use healthPercent(run)",
  health: "health is run.player.health and run.player.maxHealth, or use healthPercent(run)",
  maxHp: "health is run.player.health and run.player.maxHealth, or use healthPercent(run)",
  maxHealth: "health is run.player.health and run.player.maxHealth, or use healthPercent(run)",
  floor: "the floor is run.roomIndex + 1", gold: "gold in the bag is run.carriedGold", gear: "gear in the bag is run.carriedGear",
  level: "the hero level is run.player.level",
};
const SKIP_KEYS = new Set(["then", "toJSON", "constructor", "valueOf", "toString", "length", "$$typeof", "asymmetricMatch", "nodeType"]);
/** a run that notes every field read that is not there (only on objects, not lists) */
function watched(obj: any, at: string, missing: string[]): any {
  return new Proxy(obj, {
    get(t, k) {
      const v = (t as any)[k];
      if (typeof k !== "string") return v;
      if (!Array.isArray(t) && !(k in t) && !SKIP_KEYS.has(k) && !missing.includes(`${at}.${k}`)) missing.push(`${at}.${k}`);
      return v && typeof v === "object" ? watched(v, Array.isArray(t) ? `${at}[]` : `${at}.${k}`, missing) : v;
    },
  });
}
/** CHECK lines for one player: fields it reads that a run does not have, and onFloorClear answers that are not allowed */
function dryRunPlayer(p: Player, name: string): string[] {
  const file = `players/${name}.ts`, out: string[] = [];
  let run: any;
  try { run = E.createDeepSignalRun({ ...S.createDefaultSurveyorProfile(), introWatched: true } as any, 1, "playing"); } catch { return out; }
  const missing: string[] = [];
  try {
    const choice = p.onFloorClear(watched(run, "run", missing), 1, 0);
    if (choice !== "descend" && choice !== "extract") out.push(`onFloorClear gave back ${JSON.stringify(choice)}: it must be "descend" or "extract"`);
  } catch (e) { out.push(`onFloorClear stopped on a test floor: ${firstLine(e)}`); }
  try { p.makeBot().input(watched(run, "run", missing), newMem(1)); } catch (e) { out.push(`the bot stopped on a test floor: ${firstLine(e)}`); }
  for (const m of missing) { const k = m.split(".").pop()!; out.push(`reads ${m}, but a run has no "${k}" (it is always undefined, so sums give NaN)${HINTS[k] ? `: ${HINTS[k]}` : ""}`); }
  return out.map((reason) => `${file} - ${reason}`);
}
function checkMeasure(m: any, name: string): string | null {
  if (m.name !== name) return `name must be "${name}" (the file name), it says "${m.name}"`;
  if (!isStr(m.title, 40)) return "title is missing (a short label, at most 40 letters)";
  if (!isStr(m.why, 300)) return 'why is missing: write where the idea comes from, or "my own idea"';
  if (m.core != null && !CORE_MEASURES.includes(name)) return "core is only for the 8 shipped measures: delete the core line";
  if (!isFn(m.compute)) return "compute is missing or is not a function";
  if (!isFn(m.warn)) return "warn is missing or is not a function (return null when all is fine)";
  if (m.show != null && !isFn(m.show)) return "show must be a function";
  return null;
}
const inRange = (v: any, lo: number, hi: number) => v == null || (Number.isInteger(v) && v >= lo && v <= hi);
function checkArea(a: any, name: string): string | null {
  if (a.name !== name) return `name must be "${name}" (the file name), it says "${a.name}"`;
  if (!isStr(a.about, 80)) return "about is missing (one plain line, at most 80 letters)";
  if (a.core != null && name !== "whole-game") return "core is only for whole-game.ts: delete the core line";
  if (a.core) return null;
  if (a.players != null && a.players !== "all" && !(Array.isArray(a.players) && a.players.length && a.players.every((x: any) => typeof x === "string"))) return 'players must be "all" or a list of player names';
  if (a.skills != null && !(Array.isArray(a.skills) && a.skills.length && a.skills.every((s: any) => s === "new" || s === "good"))) return 'skills must be a list of "new" and/or "good"';
  if (!inRange(a.seeds, 1, CAPS.seeds)) return `seeds must be a whole number from 1 to ${CAPS.seeds}`;
  if (!inRange(a.seed, 0, 1_000_000_000)) return "seed must be a whole number";
  const s = a.start;
  if (s != null) {
    if (typeof s !== "object") return "start must be { floor, level, gold, upgrades, gear }";
    if (s.floor != null && !LINK_FLOORS.includes(s.floor)) { const f = Math.max(1, Math.floor((s.floor - 1) / 10) * 10 + 1); return `start.floor must be a signal-link floor: ${LINK_FLOORS.join(", ")}. For floor ${s.floor} use start: { floor: ${f} } (to test a boss, say floor 30: start 21, stopAt 30)`; }
    if (!inRange(s.level, 1, 100)) return "start.level must be from 1 to 100";
    if (!inRange(s.gold, 0, 10_000_000)) return "start.gold must be from 0 to 10,000,000";
    if (s.upgrades != null && (typeof s.upgrades !== "object" || !Object.values(s.upgrades).every((v) => inRange(v, 1, 100)))) return "start.upgrades levels must be from 1 to 100";
    const badSlot = s.upgrades && Object.keys(s.upgrades).find((k) => !UPGRADE_KEYS.includes(k));
    if (badSlot) return `start.upgrades: "${badSlot}" is not a slot (use all, ${UPGRADE_KEYS.slice(1).join(", ")})`;
    if (s.gear != null && s.gear !== "none" && s.gear !== "found-on-start-floor") return 'start.gear must be "none" (the plain starter gear) or "found-on-start-floor"';
  }
  if (a.stopAt != null && !inRange(a.stopAt.floor, 1, 100)) return "stopAt.floor must be from 1 to 100";
  if (a.stopAt?.floor != null && s?.floor != null && a.stopAt.floor < s.floor) return "stopAt.floor must not be below start.floor";
  for (const k of ["budget", "quick"]) {
    const b = a[k]; if (b == null) continue;
    if (!inRange(b.maxRuns, 1, CAPS.maxRuns)) return `${k}.maxRuns must be from 1 to ${CAPS.maxRuns}`;
    if (!inRange(b.maxGameMinutes, 1, CAPS.maxGameMinutes)) return `${k}.maxGameMinutes must be from 1 to ${CAPS.maxGameMinutes}`;
    if (k === "quick" && !inRange(b.seeds, 1, CAPS.seeds)) return `quick.seeds must be from 1 to ${CAPS.seeds}`;
  }
  if (a.measures != null && a.measures !== "all" && !(Array.isArray(a.measures) && a.measures.every((x: any) => typeof x === "string"))) return 'measures must be "all" or a list of measure names';
  return null;
}
const CHECK = { players: checkPlayer, measures: checkMeasure, areas: checkArea };

/** load every plug-in; never throws */
export async function loadAll(dir = playtestDir()): Promise<Loaded> {
  const out: Loaded = { players: {}, measures: {}, areas: {}, broken: [], checks: [] };
  for (const kind of Object.keys(KINDS) as Kind[]) {
    const { ok, bad } = pluginFiles(dir, kind);
    out.broken.push(...bad);
    for (const file of ok) {
      const name = file.replace(/\.(ts|mjs)$/, "");
      let mod: any;
      try { mod = await import(/* @vite-ignore */ pathToFileURL(path.join(dir, kind, file)).href); }
      catch (e) { out.broken.push({ file: `${kind}/${file}`, reason: `the file does not load (a typo?): ${loadReason(e)}` }); continue; }
      const def = mod?.default;
      if (!def || typeof def !== "object") { out.broken.push({ file: `${kind}/${file}`, reason: "no `export default { ... }` in the file" }); continue; }
      const why = CHECK[kind](def, name);
      if (why) { out.broken.push({ file: `${kind}/${file}`, reason: why }); continue; }
      (out[kind] as any)[name] = def;
      if (kind === "players") for (const line of dryRunPlayer(def, name)) { const i = line.indexOf(" - "); out.checks.push({ file: line.slice(0, i), reason: line.slice(i + 3) }); }
    }
  }
  // an area that names a player or measure that is not there cannot run
  for (const [name, a] of Object.entries(out.areas)) {
    const miss = Array.isArray(a.players) ? a.players.find((p) => !out.players[p]) : typeof a.baseline === "string" && !out.players[a.baseline] ? a.baseline : null;
    const missM = Array.isArray(a.measures) ? a.measures.find((m) => !out.measures[m]) : null;
    const why = miss ? `uses player "${miss}", but players/${miss}.ts is missing or BROKEN` : missM ? `uses measure "${missM}", but measures/${missM}.mjs is missing or BROKEN` : null;
    if (why) { out.broken.push({ file: `areas/${name}.ts`, reason: why }); delete out.areas[name]; }
  }
  return out;
}

/** a short list for `playtest list` (JSON, no functions) */
export function summary(L: Loaded) {
  return {
    players: Object.entries(L.players).map(([n, p]) => ({ name: n, about: p.about, builtOn: p.builtOn ?? "", baseline: !!p.baseline })),
    measures: Object.entries(L.measures).map(([n, m]) => ({ name: n, title: m.title, why: m.why, core: m.core ?? null })),
    areas: Object.entries(L.areas).map(([n, a]) => ({ name: n, about: a.about, core: !!a.core })),
    broken: L.broken,
    checks: L.checks,
  };
}

export interface TripPlan { area: string; jobs: { persona: string; skill: string; seed: number }[]; budget: { maxRuns: number; maxGameMinutes: number }; start: any; stopAt: any; broken: string | null }

/** the campaigns of one field trip. Same files + same options = same list, in the same order (like fieldJobs). */
export function tripPlan(L: Loaded, name: string, mode: "quick" | "full", over: { seeds?: number; seed?: number; persona?: string } = {}): TripPlan {
  const empty = (broken: string): TripPlan => ({ area: name, jobs: [], budget: TRIP_DEFAULTS.budget, start: null, stopAt: null, broken });
  const a = L.areas[name];
  if (!a) { const b = L.broken.find((x) => x.file === `areas/${name}.ts`); return empty(b ? `areas/${name}.ts is BROKEN: ${b.reason}` : `there is no areas/${name}.ts`); }
  if (a.core) return empty("whole-game is today's Field Test: run it without --trip");
  const real = Object.keys(L.players).filter((p) => !L.players[p]!.baseline);
  // --persona X: only X plays this trip (instead of the area's own players list)
  if (over.persona && !L.players[over.persona]) return empty(`there is no player "${over.persona}" (players/${over.persona}.ts is missing or BROKEN)`);
  const players = over.persona ? [over.persona] : a.players == null || a.players === "all" ? real : a.players;
  const quick = mode === "quick";
  const skills: string[] = quick ? ["good"] : a.skills ?? ["good"];
  const seeds = over.seeds ?? (quick ? a.quick?.seeds ?? TRIP_DEFAULTS.quick.seeds : a.seeds ?? 2);
  const first = over.seed ?? a.seed ?? 2000;
  const budget = quick
    ? { maxRuns: a.quick?.maxRuns ?? Math.min(a.budget?.maxRuns ?? TRIP_DEFAULTS.quick.maxRuns, TRIP_DEFAULTS.quick.maxRuns), maxGameMinutes: a.quick?.maxGameMinutes ?? Math.min(a.budget?.maxGameMinutes ?? TRIP_DEFAULTS.quick.maxGameMinutes, TRIP_DEFAULTS.quick.maxGameMinutes) }
    : { maxRuns: a.budget?.maxRuns ?? TRIP_DEFAULTS.budget.maxRuns, maxGameMinutes: a.budget?.maxGameMinutes ?? TRIP_DEFAULTS.budget.maxGameMinutes };
  // good skill first (those campaigns go deepest and take longest, so they start early), then players in name order
  const pairs: [string, string][] = [];
  for (const s of [...skills].sort((x, y) => (x === "good" ? 0 : 1) - (y === "good" ? 0 : 1))) for (const p of players) pairs.push([p, s]);
  if (!quick && typeof a.baseline === "string") pairs.push([a.baseline, "good"]);
  const jobs = [];
  for (let i = 0; i < seeds; i++) for (const [persona, skill] of pairs) jobs.push({ persona, skill, seed: first + i });
  if (jobs.length > CAPS.campaigns) return empty(`${jobs.length} campaigns is too many (at most ${CAPS.campaigns}): use fewer seeds, players or skills`);
  if (!jobs.length) return empty("no players to run");
  return { area: name, jobs, budget, start: a.start ?? null, stopAt: a.stopAt ?? null, broken: null };
}
