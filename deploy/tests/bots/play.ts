// play(bot, seed, opts) -> RunLog, plus the maths that turns many RunLogs into the GAME FEEL tables.
import * as E from "@game/lib/deep-signal-engine";
import { frame, atFloorClear, profileWithFloors } from "../lib/drive";
import { useSeed } from "../lib/setup";
import { feel } from "../lib/check";
import { BOTS, newMem, type Bot } from "./bots";

export const DT = 16;
export const STALL_MS = 30_000;

export interface FloorLog { floor: number; seconds: number; frames: number; ended: "clear" | "died" | "capped" | "extracted"; stalled: boolean; hpPctAtEnd: number; }
export interface KillLog { kind: string; seconds: number; }
export interface RunLog {
  bot: string; seed: number; furthest: number; outcome: "died" | "extracted" | "reached-goal" | "stuck";
  stuckAt?: string; floors: FloorLog[]; kills: KillLog[]; gold: number; xp: number; seconds: number; frames: number;
}
export interface PlayOptions { floors: number; maxFramesPerFloor: number; }

const hpSum = (run: any) => run.enemies.reduce((s: number, e: any) => s + e.health, 0);

export function play(bot: Bot, seed: number, opts: PlayOptions): RunLog {
  useSeed(seed);
  Date.now = () => 1_700_000_000_000;
  const mem = newMem(seed);
  let run: any = E.createDeepSignalRun(profileWithFloors(100), 1, "playing");
  const log: RunLog = { bot: bot.name, seed, furthest: 1, outcome: "stuck", floors: [], kills: [], gold: 0, xp: 0, seconds: 0, frames: 0 };
  let floorFrames = 0, sinceDamageMs = 0, stalled = false;
  let seenEnemies = new Map<number, { kind: string; start: number; hp: number }>();
  let prevGold = 0, prevLevel = run.player.level, prevXp = run.player.xp, prevXpToNext = run.player.xpToNext;
  let prevHp = hpSum(run);
  const endFloor = (ended: FloorLog["ended"]) => {
    log.floors.push({ floor: run.roomIndex + 1, seconds: floorFrames * DT / 1000, frames: floorFrames, ended, stalled, hpPctAtEnd: Math.round(100 * run.player.health / run.player.maxHealth) });
  };
  const newFloor = () => { floorFrames = 0; sinceDamageMs = 0; stalled = false; seenEnemies = new Map(); prevHp = hpSum(run); prevGold = run.carriedGold; };

  for (;;) {
    run = frame(run, run.status === "playing" ? bot.input(run, mem) : {}, DT);
    floorFrames++; log.frames++;
    log.furthest = Math.max(log.furthest, run.roomIndex + 1);

    if (run.status === "playing") {
      // time to kill: from the first moment an enemy is within 150 px of the hero until it is gone
      const px = run.player.x, py = run.player.y;
      const alive = new Set<number>();
      let dealt = false;
      for (const e of run.enemies) {
        alive.add(e.id);
        const s = seenEnemies.get(e.id);
        if (!s && Math.hypot(e.x - px, e.y - py) < 150) seenEnemies.set(e.id, { kind: e.kind, start: floorFrames, hp: e.health });
        else if (s && e.health < s.hp) { dealt = true; s.hp = e.health; }
      }
      for (const [id, s] of seenEnemies) if (!alive.has(id)) { log.kills.push({ kind: s.kind, seconds: (floorFrames - s.start) * DT / 1000 }); seenEnemies.delete(id); dealt = true; }
      if (!dealt && hpSum(run) < prevHp) dealt = true;
      prevHp = hpSum(run);
      if (run.enemies.length === 0 || dealt) sinceDamageMs = 0; else sinceDamageMs += DT;
      if (sinceDamageMs >= STALL_MS) stalled = true;
      // gold and xp gained (only counted going up)
      if (run.carriedGold > prevGold) log.gold += run.carriedGold - prevGold;
      prevGold = run.carriedGold;
      const pl = run.player;
      if (pl.level > prevLevel) log.xp += prevXpToNext - prevXp + pl.xp; else if (pl.xp > prevXp) log.xp += pl.xp - prevXp;
      prevLevel = pl.level; prevXp = pl.xp; prevXpToNext = pl.xpToNext;
    }

    if (run.status === "defeated") { endFloor("died"); log.outcome = "died"; break; }
    if (run.status === "floor-clear") {
      const choice = run.roomIndex + 1 >= opts.floors ? "reach" : bot.onFloorClear(run, mem);
      if (choice === "descend") { endFloor("clear"); run = atFloorClear(run, "descend"); newFloor(); continue; }
      if (choice === "extract") { endFloor("extracted"); run = atFloorClear(run, "extract"); log.outcome = "extracted"; break; }
      endFloor("clear"); log.outcome = "reached-goal"; break;
    }
    if (run.status === "victory-ending" || run.status === "escaped") { endFloor("clear"); log.outcome = "reached-goal"; break; }
    if (floorFrames >= opts.maxFramesPerFloor) { stalled = true; endFloor("capped"); log.outcome = "stuck";
      log.stuckAt = `floor ${run.roomIndex + 1} hero ${Math.round(run.player.x)},${Math.round(run.player.y)} hp ${Math.round(run.player.health)}/${run.player.maxHealth} guard ${run.player.guarding} vs ` + run.enemies.map((e: any) => `${e.kind}@${Math.round(e.x)},${Math.round(e.y)} hp${e.health}${e.burrowed ? " burrowed" : ""}`).join("; "); break; }
  }
  log.seconds = log.frames * DT / 1000;
  return log;
}

// ---------- numbers ----------
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
export function pct(a: number[], q: number): number { if (!a.length) return 0; const s = sorted(a); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1) + 0.5))]!; }
const r1 = (n: number) => (Math.round(n * 10) / 10).toString();
const pc = (n: number, d: number) => (d ? Math.round((100 * n) / d) : 0) + "%";

export function summarize(botName: string, logs: RunLog[], counts: { runs: number; floors: number; seed: number; frameCap: number }): { title: string; rows: string[][]; notes?: string[] }[] {
  const n = logs.length;
  const B = botName;
  const furthest = logs.map((l) => l.furthest);
  const outcomes = (o: string) => logs.filter((l) => l.outcome === o).length;
  const floorsSeen = new Map<number, FloorLog[]>();
  for (const l of logs) for (const f of l.floors) { if (!floorsSeen.has(f.floor)) floorsSeen.set(f.floor, []); floorsSeen.get(f.floor)!.push(f); }
  const stalledRuns = logs.filter((l) => l.floors.some((f) => f.stalled)).length;
  const totalMin = logs.reduce((s, l) => s + l.seconds, 0) / 60;
  const out: { title: string; rows: string[][]; notes?: string[] }[] = [];

  out.push({
    title: `${B}: how far it gets`,
    rows: [
      ["furthest floor (median)", String(pct(furthest, 0.5))],
      ["furthest floor (best 10%)", String(pct(furthest, 0.9))],
      ["died", pc(outcomes("died"), n)],
      ["extracted", pc(outcomes("extracted"), n)],
      ["stood still too long (stuck)", pc(outcomes("stuck"), n)],
      ["reached the floor goal", pc(outcomes("reached-goal"), n)],
      ["runs with a 30 s stall", pc(stalledRuns, n)],
      ["game minutes per run (median)", r1(pct(logs.map((l) => l.seconds / 60), 0.5))],
    ],
    notes: [`${n} runs, up to ${counts.floors} floors, seed ${counts.seed}+run number, floor cap ${counts.frameCap} frames (${r1((counts.frameCap * DT) / 1000)} s), 16 ms per frame.`, "These bots cannot tell if the game is fun. A bot that gets stuck looks like a hard floor."],
  });

  const deaths = new Map<number, number>();
  for (const l of logs) if (l.outcome === "died") { const f = l.floors[l.floors.length - 1]!.floor; deaths.set(f, (deaths.get(f) ?? 0) + 1); }
  const dRows = [...deaths.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 6).map(([f, c]) => [`died on floor ${f}`, `${c} runs (${pc(c, n)})`]);
  out.push({ title: `${B}: where it dies`, rows: dRows.length ? dRows : [["deaths", "none"]] });

  // game seconds per floor, grouped in threes to keep the table small; dead spots separately
  const med = new Map<number, number>();
  for (const [f, a] of floorsSeen) med.set(f, pct(a.map((x) => x.seconds), 0.5));
  const maxF = Math.max(0, ...floorsSeen.keys());
  const groups: string[][] = [];
  for (let s = 1; s <= maxF; s += 3) {
    const secs = []; for (let f = s; f < s + 3 && f <= maxF; f++) if (med.has(f)) secs.push(r1(med.get(f)!));
    if (secs.length) groups.push([`seconds per floor ${s}-${Math.min(s + 2, maxF)}`, secs.join(" / ")]);
  }
  const goldMin = totalMin ? logs.reduce((s, l) => s + l.gold, 0) / totalMin : 0;
  const xpMin = totalMin ? logs.reduce((s, l) => s + l.xp, 0) / totalMin : 0;
  out.push({ title: `${B}: pace and rewards`, rows: [...groups.slice(0, 6), ["gold per game minute", String(Math.round(goldMin))], ["xp per game minute", String(Math.round(xpMin))]] });

  const byKind = new Map<string, number[]>();
  for (const l of logs) for (const k of l.kills) { if (!byKind.has(k.kind)) byKind.set(k.kind, []); byKind.get(k.kind)!.push(k.seconds); }
  const kRows = [...byKind.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 8).map(([k, a]) => [`kill time: ${k}`, `${r1(pct(a, 0.5))} s (${a.length} seen)`]);
  out.push({ title: `${B}: seconds to kill`, rows: kRows.length ? kRows : [["kills", "none"]] });

  const bossRows: string[][] = [];
  for (const [f, a] of [...floorsSeen.entries()].sort((x, y) => x[0] - y[0])) if (f % 10 === 0) {
    const won = a.filter((x) => x.ended !== "died" && x.ended !== "capped").length;
    bossRows.push([`boss floor ${f} win rate`, `${pc(won, a.length)} of ${a.length} that got there`]);
  }
  if (bossRows.length) out.push({ title: `${B}: bosses`, rows: bossRows.slice(0, 8) });

  const dead: string[][] = [];
  for (const [f, a] of floorsSeen) {
    const stallRate = a.filter((x) => x.stalled).length / a.length;
    const nb = [med.get(f - 1), med.get(f + 1)].filter((v): v is number => v !== undefined);
    const slow = nb.length && med.get(f)! >= 2 * (nb.reduce((s, v) => s + v, 0) / nb.length);
    if (stallRate > 0.1 || slow) dead.push([`floor ${f}${f % 10 === 0 ? " (boss)" : ""}`, `${r1(med.get(f)!)} s, stalled in ${pc(a.filter((x) => x.stalled).length, a.length)}`]);
  }
  dead.sort((a, b) => Number(a[0].match(/\d+/)![0]) - Number(b[0].match(/\d+/)![0]));
  out.push({ title: `${B}: dead spots`, rows: dead.length ? dead.slice(0, 8) : [["dead spots", "none found"]], notes: ["Dead spot = floor at least 2x slower than its neighbours, or stalled in over 10% of runs."] });
  return out;
}

const envInt = (k: string, d: number) => { const v = Number(process.env[k]); return Number.isInteger(v) && v > 0 ? v : d; };
export const DEFAULTS = { runs: 40, floors: 40, seed: 1000, maxFramesPerFloor: 3750 };

/** Used by the four feel-<bot>.test.ts files: plays at collection time (no test time limit), then registers the tables. */
export function feelForBot(botName: string): void {
  const runs = envInt("GAUNTLET_RUNS", DEFAULTS.runs), floors = envInt("GAUNTLET_FLOORS", DEFAULTS.floors), seed = envInt("GAUNTLET_SEED", DEFAULTS.seed);
  const logs: RunLog[] = [];
  for (let i = 0; i < runs; i++) logs.push(play(BOTS[botName]!(), seed + i, { floors, maxFramesPerFloor: DEFAULTS.maxFramesPerFloor }));
  for (const t of summarize(botName, logs, { runs, floors, seed, frameCap: DEFAULTS.maxFramesPerFloor })) feel(t.title, t.rows, t.notes);
}
