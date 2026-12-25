// Golden recording: save (record) or compare (check) the fingerprints written by golden/record.test.ts. Plain Node, runs no game code.
import fs from "node:fs";
import path from "node:path";
import { TESTS_DIR } from "./options.mjs";

export const GOLDEN_DIR = path.join(TESTS_DIR, "golden", "data");
const list = (dir) => { try { return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort(); } catch { return []; } };
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const show = (v) => (typeof v === "string" ? v : JSON.stringify(v));
const READABLE = ["status", "floor", "hp", "maxHp", "stamina", "level", "xp", "gold", "bankGold", "gems", "enemies", "kills", "score", "x", "y"];

/** Copy the new recordings into golden/data (old ones removed first, so a dropped scenario does not linger). */
export function saveGolden(newDir, sourcePretty) {
  const files = list(newDir);
  if (!files.length) return { error: "the recording run wrote no golden files" };
  fs.mkdirSync(GOLDEN_DIR, { recursive: true });
  for (const f of list(GOLDEN_DIR)) fs.rmSync(path.join(GOLDEN_DIR, f));
  for (const f of files) {
    const rec = read(path.join(newDir, f));
    rec.recordedFrom = sourcePretty;
    const text = JSON.stringify(rec).replace(/\},\{"f"/g, '},\n{"f"').replace(/\},\{"what"/g, '},\n{"what"');
    fs.writeFileSync(path.join(GOLDEN_DIR, f), text + "\n");
  }
  return { files };
}

function diffReadable(a, b) {
  return READABLE.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => `${k} ${show(a[k])} -> ${show(b[k])}`);
}
function diffParts(a, b) {
  const keys = [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].sort();
  return keys.filter((k) => (a ?? {})[k] !== (b ?? {})[k]);
}

/** Compare one scenario. Returns null (same) or plain-word lines saying where it first differs. */
function compareRun(want, got) {
  const n = Math.min(want.samples.length, got.samples.length);
  for (let i = 0; i < n; i++) {
    const a = want.samples[i], b = got.samples[i];
    if (a.f !== b.f) return [`the run stopped at a different time: the recording has a check at frame ${a.f}, this code at frame ${b.f}.`];
    if (a.chain === b.chain && a.hash === b.hash) continue;
    const prev = i ? want.samples[i - 1].f : 0;
    let first = null;
    const ea = a.each ?? "", eb = b.each ?? "";
    for (let j = 0; j * 6 < Math.max(ea.length, eb.length); j++) if (ea.slice(j * 6, j * 6 + 6) !== eb.slice(j * 6, j * 6 + 6)) { first = prev + j + 1; break; }
    const where = first ? `at frame ${first}` : `between frame ${prev} and frame ${a.f}`;
    const lines = [`first difference ${where} (${(first ?? a.f) * 16} ms of game time into the run, status "${a.status}" on floor ${a.floor}).`];
    if (a.hash === b.hash) lines.push(`(by frame ${a.f} the whole state matches again, so it was a short-lived difference)`);
    const r = diffReadable(a, b);
    lines.push(r.length ? `at frame ${a.f}: ${r.join(", ")} (recording -> this code)` : `at frame ${a.f} the readable numbers (hp, gold, xp, floor, status, enemies) still match; the difference is in the details.`);
    const parts = diffParts(a.parts, b.parts);
    if (parts.length) lines.push(`parts of the game state that differ at frame ${a.f}: ${parts.slice(0, 12).join(", ")}${parts.length > 12 ? ` (+${parts.length - 12} more)` : ""}`);
    return lines;
  }
  if (want.samples.length !== got.samples.length) return [`the run lasted a different number of frames: recording ${want.samples.at(-1)?.f}, this code ${got.samples.at(-1)?.f}.`];
  const e = diffReadable(want.end ?? {}, got.end ?? {});
  for (const k of ["hash", "saved", "saveBox", "loadedProfile"]) if ((want.end ?? {})[k] !== (got.end ?? {})[k]) e.push(k === "hash" ? "the final game state" : k === "saveBox" ? "the saved file in the browser save box" : k === "loadedProfile" ? "the profile loaded back from the save" : "whether the save worked");
  return e.length ? [`every frame matches, but the end differs: ${e.join(", ")}.`] : null;
}
function compareBalance(want, got) {
  const out = [];
  const g = new Map(got.rows.map((r) => [r.what, r.value]));
  for (const r of want.rows) {
    if (!g.has(r.what)) { out.push(`missing row: ${r.what}`); continue; }
    const v = g.get(r.what);
    if (JSON.stringify(v) !== JSON.stringify(r.value)) out.push(`${r.what}: was ${show(r.value)}, now ${show(v)}`);
    g.delete(r.what);
  }
  for (const k of g.keys()) out.push(`new row not in the recording: ${k}`);
  return out.length ? out : null;
}

/** Compare every saved recording with the new run. Prints plain words; returns the exit code (0 same, 1 different, 2 cannot compare). */
export function checkGolden(newDir, sourcePretty) {
  const saved = list(GOLDEN_DIR);
  if (!saved.length) { console.log("Golden: nothing recorded yet. Run:  node gauntlet.mjs golden record --ref main --contained"); return 2; }
  const got = new Set(list(newDir));
  let bad = 0;
  const from = read(path.join(GOLDEN_DIR, saved[0])).recordedFrom ?? "an earlier version";
  console.log(`\nGOLDEN CHECK: ${sourcePretty} compared with the recording made from ${from}\n`);
  for (const f of saved) {
    const want = read(path.join(GOLDEN_DIR, f));
    if (!got.has(f)) { bad++; console.log(`  DIFFERENT  ${want.name}: this code did not produce this recording (the scenario crashed or was removed).`); continue; }
    const now = read(path.join(newDir, f));
    const diff = want.rows ? compareBalance(want, now) : compareRun(want, now);
    const size = want.rows ? `${want.rows.length} numbers` : `${want.samples.length} checks, ${want.samples.at(-1)?.f ?? 0} frames, ends ${want.end?.status}`;
    if (!diff) { console.log(`  SAME       ${want.name} (${size})`); continue; }
    bad++;
    console.log(`  DIFFERENT  ${want.name}: ${want.about}`);
    for (const l of diff.slice(0, 8)) console.log(`             ${l}`);
    if (diff.length > 8) console.log(`             (+${diff.length - 8} more differences)`);
  }
  for (const f of got) if (!saved.includes(f)) console.log(`  NEW        ${f.replace(/\.json$/, "")}: not in the recording (record again to add it).`);
  console.log(bad ? `\n${bad} of ${saved.length} recordings differ: something a player could see or feel has changed (numbers, luck, timing, words or saves).` : `\nAll ${saved.length} recordings match, frame for frame: same numbers, same luck, same timing, same saves.`);
  return bad ? 1 : 0;
}
