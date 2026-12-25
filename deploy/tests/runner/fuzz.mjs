// Replay fuzz: random but repeatable runs played on two versions of the game (main and the code under test); every frame compared.
// Plain Node, runs no game code itself (the plays happen in fuzz/replay.test.ts, inside the container with --contained).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TESTS_DIR } from "./options.mjs";

const SHARD_JS = path.join(path.dirname(fileURLToPath(import.meta.url)), "fuzz-shard.mjs");
const HEX = 10; // characters per frame in the saved fingerprint string (see fuzz/replay.test.ts)

function runShard(job) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [SHARD_JS, JSON.stringify(job)], { stdio: ["ignore", "ignore", "inherit"] });
    p.on("exit", (code) => resolve(code));
  });
}

/** Play `seeds` (a list) on one side, in parallel slices. Returns a Map seed -> record (missing = that seed crashed). */
async function playSide(side, seeds, base, shards, detail) {
  const root = path.join(base.outDir, `fuzz-${side.tag}${detail ? "-detail" : ""}`);
  fs.rmSync(root, { recursive: true, force: true });
  const slices = Array.from({ length: Math.min(shards, seeds.length) }, () => []);
  seeds.forEach((s, i) => slices[i % slices.length].push(s));
  await Promise.all(slices.map((list, k) => {
    const outDir = path.join(root, `shard-${k}`);
    fs.mkdirSync(outDir, { recursive: true });
    return runShard({
      ...base, src: side.src, only: ["fuzz/**/*.test.ts"], outDir, label: `fuzz-${side.tag}-${k}`,
      env: { GAUNTLET_SEED_LIST: list.join(","), ...(detail ? { GAUNTLET_FUZZ_DETAIL: "1" } : {}) },
    });
  }));
  const got = new Map();
  for (const d of fs.existsSync(root) ? fs.readdirSync(root) : []) {
    const fz = path.join(root, d, "fuzz");
    if (!fs.existsSync(fz)) continue;
    for (const f of fs.readdirSync(fz)) { const r = JSON.parse(fs.readFileSync(path.join(fz, f), "utf8")); got.set(r.seed, r); }
  }
  return got;
}

const show = (v) => (typeof v === "string" ? v : JSON.stringify(v));
const READ = ["status", "floor", "hp", "stamina", "level", "xp", "gold", "gems", "enemies", "kills", "score", "x", "y"];

/** First differing frame (1-based) of two records, or null; "length" if one is a prefix of the other. */
function firstDiff(a, b) {
  const n = Math.min(a.hashes.length, b.hashes.length) / HEX;
  for (let i = 0; i < n; i++) if (a.hashes.substr(i * HEX, HEX) !== b.hashes.substr(i * HEX, HEX)) return i + 1;
  return a.hashes.length !== b.hashes.length ? Math.floor(n) + 1 : null;
}
function endDiff(a, b) {
  const out = READ.filter((k) => JSON.stringify(a.end[k]) !== JSON.stringify(b.end[k]));
  for (const k of ["hash", "saved", "saveBox", "loadedProfile"]) if (a.end[k] !== b.end[k]) out.push(k);
  return out;
}

/** Plain-word lines naming what differs at a frame, from the detail pass. */
function whatDiffers(da, db, frame) {
  const x = da?.[frame - 1], y = db?.[frame - 1];
  if (!x || !y) return "(one side had no frame there: the run ended at a different time)";
  const nums = READ.filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])).map((k) => `${k} ${show(x[k])} -> ${show(y[k])}`);
  const keys = [...new Set([...Object.keys(x.parts), ...Object.keys(y.parts)])].sort().filter((k) => x.parts[k] !== y.parts[k]);
  return `fields that differ: ${keys.join(", ") || "none (only the whole-state hash)"}${nums.length ? `; readable: ${nums.join(", ")}` : "; the readable numbers (hp, gold, xp, floor, enemies) still match"}`;
}

export async function runFuzz({ seeds, A, B, base, shards = 6, maxDetail = 12 }) {
  const t0 = Date.now();
  const list = Array.from({ length: seeds }, (_, i) => i + 1);
  console.log(`\nREPLAY FUZZ: ${seeds} random runs, ${A.pretty} (A) against ${B.pretty} (B), every frame compared (${shards} slices at a time)\n`);
  const a = await playSide({ ...A, tag: "A" }, list, base, shards, false);
  console.log(`  A played ${a.size} of ${seeds} seeds (${Math.round((Date.now() - t0) / 1000)} s)`);
  const b = await playSide({ ...B, tag: "B" }, list, base, shards, false);
  console.log(`  B played ${b.size} of ${seeds} seeds (${Math.round((Date.now() - t0) / 1000)} s)`);
  const broken = [], diffs = [];
  let frames = 0;
  const bossSeen = new Set(), endings = {};
  for (const s of list) {
    const x = a.get(s), y = b.get(s);
    if (!x || !y) { broken.push(`seed ${s}: ${!x && !y ? "both sides" : !x ? "A" : "B"} did not finish`); continue; }
    frames += x.frames;
    if (x.floor % 10 === 0) bossSeen.add(x.floor);
    endings[x.ending] = (endings[x.ending] ?? 0) + 1;
    const f = firstDiff(x, y), e = endDiff(x, y);
    if (f || e.length) diffs.push({ seed: s, floor: x.floor, level: x.level, ending: x.ending, frame: f, end: e });
  }
  // second pass for the first few differing seeds: play them again keeping per-field fingerprints, to name the field
  const dseeds = diffs.slice(0, maxDetail).map((d) => d.seed);
  let da = new Map(), db = new Map();
  if (dseeds.length) {
    da = await playSide({ ...A, tag: "A" }, dseeds, base, shards, true);
    db = await playSide({ ...B, tag: "B" }, dseeds, base, shards, true);
  }
  for (const d of diffs.slice(0, 40)) {
    const where = d.frame ? `first differing frame ${d.frame}` : "every frame matches but the end differs";
    console.log(`  DIFFERENT  seed ${d.seed} (floor ${d.floor}, hero level ${d.level}, ending ${d.ending}): ${where}`);
    if (d.frame && da.get(d.seed) && db.get(d.seed)) console.log(`             ${whatDiffers(da.get(d.seed).detail, db.get(d.seed).detail, d.frame)}`);
    if (d.end.length) console.log(`             at the end: ${d.end.join(", ")}`);
  }
  if (diffs.length > 40) console.log(`  (+${diffs.length - 40} more differing seeds)`);
  for (const l of broken.slice(0, 20)) console.log(`  BROKEN     ${l}`);
  const secs = Math.round((Date.now() - t0) / 1000);
  console.log(`\nSeeds run: ${seeds - broken.length} of ${seeds} (${frames} frames per side). Boss floors started on: ${[...bossSeen].sort((p, q) => p - q).join(", ") || "none"}. Endings: ${Object.entries(endings).map(([k, v]) => `${k} ${v}`).join(", ")}.`);
  console.log(diffs.length || broken.length
    ? `${diffs.length} seeds differ, ${broken.length} broken: A and B do not play the same. Runtime ${secs} s.`
    : `All ${seeds} seeds match on every frame and at the end (save box and reloaded profile too). Runtime ${secs} s.`);
  fs.writeFileSync(path.join(base.outDir, "fuzz-result.json"), JSON.stringify({ seeds, diffs, broken, secs }, null, 1));
  return diffs.length || broken.length ? 1 : 0;
}
