// REPLAY FUZZ: plays many random-but-repeatable runs and writes a fingerprint of EVERY frame of each one.
// Started only by `node gauntlet.mjs golden fuzz --seeds N`, once for each side (main and the version under test).
// It never judges: runner/fuzz.mjs compares the two sets of files. Nothing here changes the game.
// Per seed, two separate seeded generators: the game's Math.random (seed S, as in the golden recording) and the
// button presses (own generator), so the same seed gives the same game luck and the same buttons on both sides.
import { test } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { storage, makeRandom } from "../lib/setup";
import { freshGame, hero, killAll, script, DT } from "../golden/scenarios";

const OUT = path.join(process.env.GAUNTLET_OUT || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "out"), "fuzz");
const COUNT = Number(process.env.GAUNTLET_SEEDS || 0);
const FIRST = Number(process.env.GAUNTLET_SEED_FIRST || 1);
const ONLY = (process.env.GAUNTLET_SEED_LIST || "").split(",").filter(Boolean).map(Number);   // detail pass: just these seeds
const DETAIL = process.env.GAUNTLET_FUZZ_DETAIL === "1";                                      // keep per-part hashes for every frame
const BOSS_FLOORS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

function canon(x: any): string {
  if (x === undefined) return '"#undefined"';
  if (x === null || typeof x === "boolean" || typeof x === "string") return JSON.stringify(x);
  if (typeof x === "number") return Number.isFinite(x) ? JSON.stringify(x) : `"#${x}"`;
  if (typeof x === "function") return '"#fn"';
  if (Array.isArray(x)) return "[" + x.map(canon).join(",") + "]";
  if (x instanceof Map) return canon(Object.fromEntries([...x.entries()].map(([k, v]) => [String(k), v])));
  if (x instanceof Set) return canon([...x]);
  return "{" + Object.keys(x).sort().map((k) => JSON.stringify(k) + ":" + canon(x[k])).join(",") + "}";
}
const hash = (s: string, n = 16) => createHash("sha256").update(s).digest("hex").slice(0, n);
function readable(run: any) {
  const p = run.player ?? {};
  return { status: run.status, floor: (run.roomIndex ?? 0) + 1, hp: p.health, stamina: Math.round((p.stamina ?? 0) * 100) / 100, level: p.level, xp: p.xp,
    gold: run.carriedGold, gems: run.carriedDiamonds, enemies: run.enemies?.length ?? 0, kills: run.kills, score: run.score, x: Math.round((p.x ?? 0) * 10) / 10, y: Math.round((p.y ?? 0) * 10) / 10 };
}

// ---------- the random button presses (their own generator; never touches Math.random) ----------
type Inp = { moveX: number; moveY: number; lookX: number; lookY: number; attack: boolean; guard: boolean; dodge: boolean; interact: boolean };
function makeInputs(rnd: () => number, n: number): Inp[] {
  const out: Inp[] = [];
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const ang = (a: number) => [Math.cos(a), Math.sin(a)];
  while (out.length < n) {
    const len = 4 + Math.floor(rnd() * 70);
    const moveKind = pick(["still", "eight", "free", "slow", "eight", "free"]);
    const lookKind = pick(["move", "free", "fixed", "spin"]);
    const atkKind = pick(["none", "tap", "tap", "hold", "tap-fast", "hold"]);
    const guardKind = pick(["none", "none", "hold", "pulse"]);
    const dodgeKind = pick(["none", "none", "pulse", "spam"]);
    const useKind = pick(["none", "pulse", "hold"]);
    const [fx, fy] = ang(rnd() * Math.PI * 2);
    const [mx0, my0] = moveKind === "eight" ? ang(Math.floor(rnd() * 8) * Math.PI / 4) : ang(rnd() * Math.PI * 2);
    const mag = moveKind === "slow" ? 0.3 + rnd() * 0.5 : 1;
    const [lx0, ly0] = ang(rnd() * Math.PI * 2);
    const tap = 2 + Math.floor(rnd() * 14), gp = 6 + Math.floor(rnd() * 20), dp = 20 + Math.floor(rnd() * 60), up = 10 + Math.floor(rnd() * 40);
    const spin = (rnd() - 0.5) * 0.3;
    for (let i = 0; i < len && out.length < n; i++) {
      const moving = moveKind !== "still";
      const mx = moving ? mx0 * mag : 0, my = moving ? my0 * mag : 0;
      let lx = lx0, ly = ly0;
      if (lookKind === "move" && moving) { lx = mx0; ly = my0; }
      else if (lookKind === "free") { [lx, ly] = ang(rnd() * Math.PI * 2); }
      else if (lookKind === "fixed") { lx = fx; ly = fy; }
      else { [lx, ly] = ang(Math.atan2(ly0, lx0) + spin * i); }
      out.push({
        moveX: mx, moveY: my, lookX: lx, lookY: ly,
        attack: atkKind === "hold" ? true : atkKind === "tap" ? i % tap === 0 : atkKind === "tap-fast" ? i % 2 === 0 : false,
        guard: guardKind === "hold" ? true : guardKind === "pulse" ? i % (gp * 2) < gp : false,
        dodge: dodgeKind === "pulse" ? i % dp === 0 : dodgeKind === "spam" ? rnd() < 0.2 : false,
        interact: useKind === "hold" ? true : useKind === "pulse" ? i % up === 0 : false,
      });
    }
  }
  return out;
}

// ---------- one seed ----------
async function playSeed(seed: number) {
  const gen = makeRandom((seed * 2654435761 + 97) >>> 0);       // the plan: floor, hero, ending, buttons
  for (let i = 0; i < 4; i++) gen();
  const r = (a: number, b: number) => a + Math.floor(gen() * (b - a + 1));
  const floor = gen() < 0.4 ? BOSS_FLOORS[r(0, BOSS_FLOORS.length - 1)] : r(1, 100);
  const roll = gen();
  const ending = roll < 0.35 ? "plain" : roll < 0.55 ? "extract" : roll < 0.75 ? "descend" : "death";
  const weak = ending === "death";
  const level = weak ? r(1, 3) : gen() < 0.3 ? r(1, 10) : r(10, 100);
  const dmg = weak ? 0 : r(0, Math.floor(level / 2)), hp = weak ? 0 : r(0, Math.floor(level / 2)), agi = weak ? 0 : r(0, Math.floor(level / 3));
  const total = r(600, 1500);
  const inputs = makeInputs(makeRandom((seed * 40503 + 12345) >>> 0), total + 400);
  const killAt = r(100, 500), tail = r(100, 400);

  const g = await freshGame(seed);                                 // seeded Math.random, fixed clock, fresh engine, empty save box
  const hashes: string[] = [], detail: any[] = [];
  let run: any = g.E.createDeepSignalRun(hero(g.drive, level, dmg, hp, agi), floor, "title");
  run = g.E.startDeepSignalRun(run, floor);
  if (gen() < 0.3) run = { ...run, carriedGold: r(0, 5000) };
  let f = 0;
  const see = (x: any) => { snap(x); return x; };
  const snap = (x: any) => {
    if (DETAIL) {
      const parts: Record<string, string> = {};
      for (const k of Object.keys(x).sort()) parts[k] = hash(canon(x[k]), 8);
      detail.push({ ...readable(x), parts });
    }
    hashes.push(hash(canon(x), 10));
  };
  // `walk`: after the first 60 frames of random buttons, the golden script (state-aware, no random numbers) walks to the lift
  const step = (n: number, stop?: (x: any) => boolean, walk = false) => {
    for (let i = 0; i < n; i++, f++) {
      const inp = run.status !== "playing" ? {} : walk && i >= 60 ? script(run, f) : inputs[f % inputs.length];
      run = g.drive.frame(run, inp, DT);
      snap(run);
      if (stop && stop(run)) { f++; break; }
    }
  };
  const done = (x: any) => x.status === "defeated";
  const lift = (x: any) => x.status === "floor-clear" || x.status === "defeated";
  let note = "";
  if (ending === "plain") step(total, done);
  else if (ending === "death") step(Math.min(total, 1500), done);
  else {
    step(killAt, done);
    if (run.status !== "defeated") {
      run = see(killAll(run));
      step(1000, lift, true);
      if (run.status === "floor-clear") {
        if (ending === "extract") run = see(g.drive.atFloorClear(run, "extract"));
        else { run = see(g.drive.atFloorClear(run, "descend")); step(tail, done); }
      } else if (run.status === "victory-ending") run = see(g.E.bankVictory(run));
      else step(300, (x: any) => x.status === "victory-ending" || done(x), true);
      if (run.status === "victory-ending") { run = see(g.E.bankVictory(run)); note = "banked victory"; }
    }
  }
  // save and load the profile as the game does; the save box and the profile read back are part of what must match
  const saved = g.S.saveSurveyorProfile(run.profile);
  const loaded = g.S.loadSurveyorProfile();
  const end = { ...readable(run), hash: hash(canon(run)), saved, saveBox: hash(canon([...storage.data.entries()].sort())), loadedProfile: hash(canon(loaded)) };
  return { seed, floor, level, ending, note, frames: hashes.length, hashes: hashes.join(""), end, detail: DETAIL ? detail : undefined };
}

const seeds = ONLY.length ? ONLY : Array.from({ length: COUNT }, (_, i) => FIRST + i);
if (!seeds.length) test.skip("fuzz: no seeds asked for (use golden fuzz --seeds N)", () => {});
fs.mkdirSync(OUT, { recursive: true });
for (const s of seeds) {
  test(`fuzz seed ${s}`, async () => {
    const rec = await playSeed(s);
    fs.writeFileSync(path.join(OUT, `seed-${s}.json`), JSON.stringify(rec));
  });
}
