// GOLDEN RECORDING: plays fixed, scripted runs and writes a fingerprint of the whole game every few frames.
// Started only by `node gauntlet.mjs golden record|check`. It never judges anything: it writes out/golden/*.json,
// and runner/golden.mjs compares that with the saved recording in golden/data/ (plain Node, no game code).
// The scripted runs themselves (and what is fixed from the outside) live in golden/scenarios.ts.
import { test } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { storage } from "../lib/setup";
import { SCENARIOS, freshGame, hero, playLoop, DT, type PlayOpts } from "./scenarios";

const OUT = path.join(process.env.GAUNTLET_OUT || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "out"), "golden");
const EVERY = 20;          // a fingerprint every 20 frames (each one also carries a running hash of EVERY frame before it)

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
interface Rec { name: string; about: string; seed: number; samples: any[]; end: any; }

/** Play `frames` frames (or until `stop` says so) and write a fingerprint every EVERY frames. */
function play(g: any, rec: Rec, run: any, frames: number, opts: PlayOpts = {}) {
  let chain = "", each = "";
  const total = rec.samples.length ? rec.samples[rec.samples.length - 1].f : 0;
  const r = playLoop(g, run, frames, total, opts, (now, f) => {
    const h = hash(canon(now));
    chain = hash(chain + h);
    each += h.slice(0, 6);                    // a short hash of every single frame, so the first differing frame can be named exactly
    if ((f + 1) % EVERY === 0) { rec.samples.push(sample(total + f + 1, now, chain, each)); each = ""; }
  });
  if (each) rec.samples.push(sample(total + r.f, r.run, chain, each));
  return r.run;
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

// ---------- the scenarios (golden/scenarios.ts) ----------
for (const sc of SCENARIOS) {
  test(sc.title, async () => {
    const g = await freshGame(sc.seed);
    const rec = newRec(sc.name, sc.about, sc.seed);
    const run = await sc.go(g, { play: (r, frames, opts) => play(g, rec, r, frames, opts), see: (r) => r });
    finish(g, rec, run);
  });
}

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
