// GOLDEN RECORDING: plays fixed, scripted runs and writes a fingerprint of the whole game every few frames.
// Started only by `node gauntlet.mjs golden record|check`. It never judges anything: it writes out/golden/*.json,
// and runner/golden.mjs compares that with the saved recording in golden/data/ (plain Node, no game code).
//
// What is fixed from the outside (his code is not touched):
//   - Math.random: a seeded sequence (lib/setup makeRandom), new seed per scenario.
//   - Date.now and performance.now: a fixed clock (vi.spyOn). The engine reads Date.now only for gear id labels and boss event stamps.
//   - the engine's id counter (nextEntityId, a module variable that only goes up): it cannot be reset from outside, so every
//     scenario loads a FRESH copy of the game (vi.resetModules, the same trick as lib/repeat.ts). The counter then starts at 1
//     every time and ids are compared as they are (no normalising needed). Same for the boss swipe memory and other module state.
//   - the save box: the pretend localStorage from lib/setup, emptied per scenario.
import { test, vi, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { useSeed, storage, FIXED_NOW } from "../lib/setup";

const OUT = path.join(process.env.GAUNTLET_OUT || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "out"), "golden");
const EVERY = 20;          // a fingerprint every 20 frames (each one also carries a running hash of EVERY frame before it)
const DT = 16;

// ---------- fingerprints ----------
/** JSON with sorted keys; NaN / Infinity / undefined written as text so they cannot hide as null. */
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

/** The few numbers a person can read, so a difference can be told in plain words. */
function readable(run: any) {
  const p = run.player ?? {};
  return {
    status: run.status, floor: (run.roomIndex ?? 0) + 1, hp: p.health, maxHp: p.maxHealth, stamina: Math.round((p.stamina ?? 0) * 100) / 100,
    level: p.level, xp: p.xp, gold: run.carriedGold, bankGold: run.profile?.gold, gems: run.carriedDiamonds,
    enemies: run.enemies?.length ?? 0, kills: run.kills, score: run.score, x: Math.round((p.x ?? 0) * 10) / 10, y: Math.round((p.y ?? 0) * 10) / 10,
  };
}

// ---------- a fresh, repeatable game ----------
async function freshGame(seed: number) {
  vi.resetModules();
  storage.clear();
  useSeed(seed);
  vi.spyOn(Date, "now").mockImplementation(() => FIXED_NOW);
  vi.spyOn(performance, "now").mockImplementation(() => 0);
  const E: any = await import("@game/lib/deep-signal-engine");
  const S: any = await import("@game/lib/deep-signal-store");
  const drive: any = await import("../lib/drive");
  return { E, S, drive };
}

/** A profile with floors 1..100 unlocked and the intro watched, at a chosen level and stat points. */
function hero(drive: any, level: number, dmg = 0, hp = 0, agi = 0) {
  const base = drive.profileWithFloors(100);
  return { ...base, level, stats: { damagePoints: dmg, healthPoints: hp, agilityPoints: agi } };
}

// ---------- the fixed input script ----------
// A pure function of the frame number and what is on screen: no random numbers of its own, so the same game gives the same buttons.
function script(run: any, f: number) {
  const p = run.player;
  let near: any = null, bd = Infinity;
  for (const e of run.enemies) { if (e.kind === "dummy") continue; const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; near = e; } }
  let tx = 690, ty = 200;
  if (near) { tx = near.x; ty = near.y; }
  else if (run.pickups.length) { tx = run.pickups[0].x; ty = run.pickups[0].y; }
  const dx = tx - p.x, dy = ty - p.y, l = Math.hypot(dx, dy) || 1;
  let mx = near && bd < 34 ? 0 : dx / l, my = near && bd < 34 ? 0 : dy / l;
  if (f % 240 >= 200) { const s = f % 480 >= 240 ? 1 : -1; mx = -dy / l * s; my = dx / l * s; } // side-step now and then (gets round pillars)
  return {
    moveX: mx, moveY: my, lookX: dx / l, lookY: dy / l,
    attack: near ? bd < 70 && f % 2 === 0 : false,
    guard: f % 120 >= 100 && f % 120 < 112,
    dodge: f % 150 === 75,
    interact: f % 50 === 0,
  };
}

interface Rec { name: string; about: string; seed: number; samples: any[]; end: any; }

/** Play `frames` frames (or until `stop` says so), with an optional test-side `before` hook (setup moves, same every time). */
function play(g: any, rec: Rec, run: any, frames: number, opts: { stop?: (r: any) => boolean; before?: (r: any, f: number) => any } = {}) {
  let chain = "", each = "";
  const total = rec.samples.length ? rec.samples[rec.samples.length - 1].f : 0;
  let f = 0;
  for (; f < frames; f++) {
    if (opts.before) run = opts.before(run, f);
    run = g.drive.frame(run, run.status === "playing" ? script(run, total + f) : {}, DT);
    const h = hash(canon(run));
    chain = hash(chain + h);
    each += h.slice(0, 6);                    // a short hash of every single frame, so the first differing frame can be named exactly
    if ((f + 1) % EVERY === 0) { rec.samples.push(sample(total + f + 1, run, chain, each)); each = ""; }
    if (opts.stop && opts.stop(run)) { f++; break; }
  }
  if (each) rec.samples.push(sample(total + f, run, chain, each));
  return run;
}
const PARTS = (run: any) => Object.keys(run).sort();
function sample(f: number, run: any, chain: string, each: string) {
  const parts: Record<string, string> = {};
  for (const k of PARTS(run)) parts[k] = hash(canon(run[k]), 8);
  return { f, hash: hash(canon(run)), chain, each, ...readable(run), parts };
}
function finish(g: any, rec: Rec, run: any, extra: Record<string, any> = {}) {
  const saved = g.S.saveSurveyorProfile(run.profile);
  const box = canon([...storage.data.entries()].sort());
  const loaded = g.S.loadSurveyorProfile();
  rec.end = { ...readable(run), hash: hash(canon(run)), saved, saveBox: hash(box), loadedProfile: hash(canon(loaded)), ...extra };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${rec.name}.json`), JSON.stringify(rec, null, 0).replace(/\},\{"f"/g, '},\n{"f"'));
  return rec;
}
const newRec = (name: string, about: string, seed: number): Rec => ({ name, about, seed, samples: [], end: null });
const killAll = (r: any) => ({ ...r, enemies: r.enemies.map((e: any) => ({ ...e, health: 1, x: Math.min(e.x, r.player.x + 40), y: r.player.y })) });

// ---------- the scenarios ----------
test("golden: floor 1 (no boss), 600 frames", async () => {
  const g = await freshGame(101);
  const rec = newRec("floor-01", "Floor 1 from PLAY, a level-1 hero, 600 frames of the input script.", 101);
  let run = g.E.startDeepSignalRun(g.E.createDeepSignalRun(hero(g.drive, 1), 1, "title"), 1);
  run = play(g, rec, run, 600);
  finish(g, rec, run);
});

test("golden: floor 10 boss fight, 900 frames", async () => {
  const g = await freshGame(202);
  const rec = newRec("floor-10-boss", "Floor 10 from PLAY (boss intro cutscene, then the fight), a level-12 hero, 900 frames.", 202);
  let run = g.E.startDeepSignalRun(g.E.createDeepSignalRun(hero(g.drive, 12, 6, 4, 2), 10, "title"), 10);
  expect(run.status).toBe("boss-intro");
  run = play(g, rec, run, 900);
  finish(g, rec, run);
});

test("golden: floor 70 boss (Demo-Drone swarm), 900 frames", async () => {
  const g = await freshGame(303);
  const rec = newRec("floor-70", "Floor 70 from PLAY, a level-50 hero, 900 frames (the drone swarm boss).", 303);
  let run = g.E.startDeepSignalRun(g.E.createDeepSignalRun(hero(g.drive, 50, 30, 20, 8), 70, "title"), 70);
  run = play(g, rec, run, 900, { stop: (r) => r.status === "defeated" });
  finish(g, rec, run);
});

test("golden: extract ending (clear floor 2, ride the lift, EXTRACT)", async () => {
  const g = await freshGame(404);
  const rec = newRec("extract", "Floor 2, a level-8 hero; after 300 frames every enemy is set to 1 HP in front of the hero; walk to the lift, press EXTRACT.", 404);
  let run = g.E.startDeepSignalRun(g.E.createDeepSignalRun(hero(g.drive, 8, 4, 2, 0), 2, "title"), 2);
  run = play(g, rec, run, 300);
  run = killAll(run);
  run = play(g, rec, run, 900, { stop: (r) => r.status === "floor-clear" || r.status === "defeated" });
  expect(run.status, "the extract scenario must reach the lift").toBe("floor-clear");
  run = g.drive.atFloorClear(run, "extract");
  expect(run.status).toBe("escaped");
  finish(g, rec, run);
});

test("golden: death ending (a level-1 hero on floor 50)", async () => {
  const g = await freshGame(505);
  const rec = newRec("death", "Floor 50, a level-1 hero with 40 gold carried, played until the suit is lost (max 3000 frames).", 505);
  let run = g.E.startDeepSignalRun(g.E.createDeepSignalRun(hero(g.drive, 1), 50, "title"), 50);
  run = { ...run, carriedGold: 40 };
  run = play(g, rec, run, 3000, { stop: (r) => r.status === "defeated" });
  expect(run.status, "the death scenario must end in defeat").toBe("defeated");
  finish(g, rec, run);
});

test("golden: victory ending (floor 100 boss beaten, banked)", async () => {
  const g = await freshGame(606);
  const rec = newRec("victory", "Floor 100, a level-60 hero; after 200 frames the boss is set to 1 HP in front of the hero; lore, lift, victory, bank.", 606);
  let run = g.E.startDeepSignalRun(g.E.createDeepSignalRun(hero(g.drive, 60, 40, 30, 10), 100, "title"), 100);
  run = play(g, rec, run, 200, { stop: (r) => r.status === "defeated" });
  run = killAll(run);
  run = play(g, rec, run, 1500, { stop: (r) => r.status === "victory-ending" || r.status === "defeated" });
  expect(run.status, "the victory scenario must reach the ending").toBe("victory-ending");
  run = g.E.bankVictory(run);
  finish(g, rec, run);
});

test("golden: descend (floor 9 cleared, DESCEND to the floor 10 boss), 400 frames", async () => {
  const g = await freshGame(707);
  const rec = newRec("descend", "Floor 9, a level-10 hero; enemies set to 1 HP at frame 100; lift, DESCEND (keeps 25%), 400 frames on floor 10.", 707);
  let run = g.E.startDeepSignalRun(g.E.createDeepSignalRun(hero(g.drive, 10, 5, 3, 1), 9, "title"), 9);
  run = play(g, rec, run, 100);
  run = killAll(run);
  run = play(g, rec, run, 900, { stop: (r) => r.status === "floor-clear" || r.status === "defeated" });
  expect(run.status, "the descend scenario must reach the lift").toBe("floor-clear");
  run = g.drive.atFloorClear(run, "descend");
  run = play(g, rec, run, 400);
  finish(g, rec, run);
});

// ---------- the balance table ----------
// Computed numbers, one row each: "what | value". Read straight from the game's own functions (nothing copied from his formulas).
test("golden: balance table", async () => {
  const g = await freshGame(808);
  const { E, drive } = g;
  const rows: [string, any][] = [];
  const FLOORS = [1, 10, 30, 50, 70, 100];
  for (const lvl of [1, 2, 5, 10, 20, 30, 50, 75, 100]) {
    const s = E.computePlayerMaxStats(lvl, { damagePoints: 0, healthPoints: 0, agilityPoints: 0 }, {}, undefined, "standard-issue");
    rows.push([`hero level ${lvl}, no gear, no points`, s]);
  }
  for (const [d, h, a] of [[5, 0, 0], [0, 5, 0], [0, 0, 5], [20, 20, 20]]) {
    rows.push([`hero level 10, points dmg ${d} hp ${h} agi ${a}, starter gear`, E.computePlayerMaxStats(10, { damagePoints: d, healthPoints: h, agilityPoints: a }, drive.profileWithFloors(1).equippedGear, undefined, "standard-issue")]);
  }
  for (const f of FLOORS) rows.push([`boss max HP floor ${f}`, E.getBossMaxHpForFloor(f)]);
  for (const f of [110, 150]) rows.push([`boss max HP floor ${f} (overdrive)`, E.getBossMaxHpForFloor(f)]);
  for (const lvl of [1, 5, 10, 50]) rows.push([`slot upgrade cost level ${lvl}`, E.getSlotUpgradeCost(lvl)]);
  for (const f of FLOORS) {
    const fresh = await freshGame(900 + f);
    const run = fresh.E.createDeepSignalRun(hero(fresh.drive, 1), f, "playing");
    rows.push([`floor ${f} enemies (kind hp damage speed)`, run.enemies.map((e: any) => `${e.kind} ${e.maxHealth} ${e.damage} ${Math.round(e.speed * 100) / 100}`).sort()]);
    // enemy damage after enemyPowerScale: the first hit a weak and a strong hero take, standing still, guard down
    for (const [label, prof] of [["level 1", hero(fresh.drive, 1)], ["level 60 dmg 40", hero(fresh.drive, 60, 40, 30, 0)]] as const) {
      const h = await freshGame(1000 + f);
      let r = h.E.startDeepSignalRun(h.E.createDeepSignalRun(prof, f, "title"), f);
      const atk = h.E.computePlayerMaxStats(prof.level, prof.stats, r.equippedGear, prof.slotUpgradeLevels, prof.activeSkin).totalAttack;
      let first: any = null;
      for (let i = 0; i < 1500 && !first && r.status !== "defeated"; i++) {
        const before = r.player.health;
        r = h.drive.frame(r, { moveX: 1, moveY: 0, lookX: 1, lookY: 0 }, DT);
        if (r.player && r.player.health < before) first = { frame: i, damage: Math.round((before - r.player.health) * 100) / 100 };
      }
      rows.push([`floor ${f} first hit on a ${label} hero (attack ${atk})`, first ?? "no hit in 1500 frames"]);
    }
    // gold and XP for a kill: one ordinary enemy at 1 HP in front of the hero
    const k = await freshGame(1100 + f);
    let r = k.E.startDeepSignalRun(k.E.createDeepSignalRun(hero(k.drive, 1), f, "title"), f);
    while (r.status !== "playing") r = k.drive.frame(r, {}, DT);
    const victim = r.enemies.find((e: any) => e.kind !== "boss" && e.kind !== "bandit" && e.kind !== "mimic") ?? r.enemies[0];
    r = { ...r, enemies: [{ ...victim, health: 1, x: r.player.x + 30, y: r.player.y, burrowed: false, z: 0 }], projectiles: [] };
    const xp0 = r.player.xp, lvl0 = r.player.level, score0 = r.score, gold0 = r.carriedGold;
    for (let i = 0; i < 6 && r.enemies.length; i++) r = k.drive.frame(r, { attack: i % 2 === 0, lookX: 1, lookY: 0 }, DT);
    const gold = r.carriedGold - gold0 + r.pickups.reduce((s: number, p: any) => s + (p.goldAmount ?? 0), 0); // dropped + already picked up
    rows.push([`floor ${f} reward for killing a ${victim.kind} (gold, xp, level, score)`, { killed: r.enemies.length === 0, gold, xp: r.player.xp - xp0, level: r.player.level - lvl0, score: r.score - score0 }]);
  }
  // heal amounts
  const hh = await freshGame(1200);
  let r = hh.E.startDeepSignalRun(hh.E.createDeepSignalRun(hero(hh.drive, 5), 3, "title"), 3);
  r = { ...r, player: { ...r.player, health: 50 } };
  rows.push(["heal from spending a stat point (health points)", hh.E.allocateSurveyorStat(r, "healthPoints").player.health - 50]);
  rows.push(["heal from spending a stat point (damage points)", hh.E.allocateSurveyorStat(r, "damagePoints").player.health - 50]);
  let shop = hh.E.openDiamondMerchant({ ...r, status: "floor-clear", carriedDiamonds: 5 });
  shop = hh.E.buyDiamondShopOffer(shop, "shop-stim");
  rows.push(["heal from the Nanite Repair Stim (to max)", { health: shop.player.health, max: shop.player.maxHealth, gemsLeft: shop.carriedDiamonds }]);
  rows.push(["diamond shop offers on floor 3 (label cost)", shop.shopOffers.map((o: any) => `${o.label} ${o.diamondCost}`)]);
  // banking: what EXTRACT and death keep
  const ex = hh.E.extractFromCave({ ...r, carriedGold: 100, carriedDiamonds: 3 });
  rows.push(["EXTRACT with 100 gold and 3 gems carried (bank gold and gems after)", { gold: ex.profile.gold - r.profile.gold, gems: ex.profile.diamonds - r.profile.diamonds }]);
  const desc = hh.E.descendToNextFloor({ ...r, status: "floor-clear", carriedGold: 100, carriedDiamonds: 4 });
  rows.push(["DESCEND with 100 gold and 4 gems carried (carried after)", { gold: desc.carriedGold, gems: desc.carriedDiamonds, bankGold: desc.profile.gold - r.profile.gold }]);

  fs.mkdirSync(OUT, { recursive: true });
  const table = rows.map(([what, value]) => ({ what, value: JSON.parse(canon(value)) }));
  fs.writeFileSync(path.join(OUT, "balance.json"), JSON.stringify({ name: "balance", about: "Computed numbers for floors 1/10/30/50/70/100: hero stats, enemy and boss HP/damage, first hit taken (enemyPowerScale), kill rewards, heals, banking.", rows: table }, null, 1));
});
