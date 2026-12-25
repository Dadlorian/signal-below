// Field Test report (builder B). renderReport(metrics, meta) -> string[] (max 80 columns, plain words, no color).
// colorizeField(line) adds color the same way the rest of the Gauntlet does (honours --no-color / NO_COLOR via runner/color.mjs).
// writeFieldFiles(lines, metrics, meta, outDir) writes out/field.txt and out/field.json.
// Honesty: every header says hints; the words "fun" and "boring" are never used as findings. Bots cannot feel anything.
import fs from "node:fs";
import path from "node:path";
import { styleText } from "node:util";
import { colorOn } from "../runner/color.mjs";

const W = 80;
const SHORT = [
  [/^Isaksen/, "Isaksen 2018"], [/^Politowski/, "Politowski 2023"], [/^de Mesentier/, "de Mesentier Silva, AAAI"], [/^Holmgard/, "Holmgard 2018"],
  [/^Politecnico/, "Torino thesis"], [/^Csikszentmihalyi/, "Flow (Chen)"], [/^Game Developer/, "Game Developer"], [/^Chris Crawford/, "Crawford"],
  [/^Game Balance/, "Game Balance Concepts"], [/^GameDesignerX/, "GameDesignerX (rule of thumb)"], [/^a327ex/, "a327ex"],
];
export const shortSource = (s) => String(s || "").split("; ").map((p) => (SHORT.find(([re]) => re.test(p)) || [0, p])[1]).filter((x, i, a) => a.indexOf(x) === i).join("; ");

function wrap(text, indent = 2, hang = 4) {
  const out = []; let line = " ".repeat(indent);
  for (const w of String(text).split(/\s+/)) {
    if (line.trim() && line.length + 1 + w.length > W) { out.push(line); line = " ".repeat(indent + hang) + w; } else line += (line.trim() ? " " : "") + w;
  }
  if (line.trim()) out.push(line);
  return out;
}
const dots = (label, value, w = 34) => `  ${label} ${".".repeat(Math.max(2, w - label.length - 2))} ${value}`;
const fl = (x) => (x == null ? "?" : `floor ${Math.round(x)}`);
const num = (n) => Number(n).toLocaleString("en-US");
const ordered = (m) => Object.entries(m.groups).sort(([a], [b]) => a.localeCompare(b));

function strip(m) {
  const real = ordered(m).filter(([k]) => !k.startsWith("masher/")).map(([, g]) => g);
  if (!real.length) return [];
  const maxFloor = Math.max(...real.map((g) => g.maxFloor));
  const bucket = Math.ceil(maxFloor / 56), cols = Math.ceil(maxFloor / bucket);
  const rows = { danger: [], feel: [], stuck: [], fresh: [], boss: [] };
  const bars = "▁▂▃▄▅▆▇";
  for (let c = 0; c < cols; c++) {
    const fs_ = []; for (let f = c * bucket + 1; f <= Math.min(maxFloor, (c + 1) * bucket); f++) fs_.push(f);
    let hMax = null, seen = false, anx = 0, bor = 0, n = 0, stuck = false, fresh = false, boss = false;
    for (const f of fs_) {
      if (f % 10 === 0) boss = true;
      for (const g of real) {
        const h = g.M1.hazard[f]; if (h) seen = true;
        if (h?.h != null) hMax = Math.max(hMax ?? 0, h.h);
        const fe = g.M2.feel[f]; if (fe) { anx += fe.anxiety * fe.n; bor += fe.boredom * fe.n; n += fe.n; }
        if (g.stuckFloors[f]) stuck = true;
        if (h && !g.M5.deadZones.includes(f)) fresh = true;
      }
    }
    rows.danger.push(!seen ? " " : hMax == null ? "?" : bars[Math.min(6, Math.floor((hMax / 0.5) * 6.99))]);
    rows.feel.push(n === 0 ? (seen ? "?" : " ") : anx / n >= 0.5 ? "!" : bor / n >= 0.6 ? "." : "~");
    rows.stuck.push(stuck ? "x" : " ");
    rows.fresh.push(!seen ? " " : fresh ? "*" : " ");
    rows.boss.push(boss ? "B" : " ");
  }
  const ruler = Array(cols).fill(" ");
  for (let f = 10; f <= maxFloor; f += 10) { const p = Math.floor((f - 1) / bucket), s = String(f); for (let i = 0; i < s.length && p + i < cols; i++) ruler[p + i] = s[i]; }
  const out = [`  ${"floor".padEnd(11)}${ruler.join("")}`];
  const lab = (s) => `  ${s.padEnd(11)}`;
  out.push(lab("danger") + rows.danger.join(""));
  out.push(lab("feel") + rows.feel.join(""));
  out.push(lab("new stuff") + rows.fresh.join(""));
  out.push(lab("boss") + rows.boss.join(""));
  if (rows.stuck.includes("x")) out.push(lab("bot stuck") + rows.stuck.join(""));
  out.push(`  1 mark = ${bucket} floor${bucket > 1 ? "s" : ""}. danger: taller = more deaths, ? = too few tries.`);
  out.push("  feel: ~ flow, . might be too easy, ! might be too hard, * something new.");
  if (rows.stuck.includes("x")) out.push("  x = the bots got stuck there (a bot problem, not a player problem).");
  return out;
}

function topMoments(m, n = 5) {
  const real = m.warnings.filter((w) => !w.info && w.id !== "M8" && w.id !== "M10" && w.id !== "M9");
  const g = new Map();
  // same warning on the same floor = one moment, even when the numbers differ per player (the first one's text is shown)
  for (const w of real) { const k = `${w.id}|${w.floor ?? ""}|${String(w.text).replace(/\d+(\.\d+)?/g, "#")}`; const e = g.get(k) || { ...w, who: new Set() }; e.who.add(`${w.persona}/${w.skill}`); g.set(k, e); }
  const total = Object.keys(m.groups).length;
  return [...g.values()].sort((a, b) => b.who.size - a.who.size || (b.often ?? 0) - (a.often ?? 0) || (a.floor ?? 999) - (b.floor ?? 999)).slice(0, n).map((e) => ({ ...e, whoN: e.who.size, total }));
}

export function renderReport(m, meta = {}) {
  const o = m.overview, L = [];
  const full = meta.mode !== "quick";
  L.push(`The Gauntlet - FIELD TEST on your files right now (${full ? "full" : "quick"}, ${o.seeds} seed${o.seeds === 1 ? "" : "s"})`);
  L.push(`Bots played ${o.campaigns} campaigns: ${o.gameHours} game-hours, ${num(o.runs)} runs. ${o.wins} beat floor 100.`);
  const exp = meta.expected ?? o.campaigns, broken = meta.broken || [];
  L.push(`RAN ${o.campaigns} of ${exp} campaigns, ${broken.length} BROKEN. Floors where the bots got stuck: ${Math.round((o.stuckShare || 0) * 100)}%.`);
  for (const b of broken) L.push(...wrap(`BROKEN ${b.name}: ${b.error}`, 2, 2));
  for (const n of meta.notRun || []) L.push(`NOT RUN: ${n}`);
  if (!o.campaigns) { L.push("No campaign came back, so there is nothing to measure."); return L; }

  const real = ordered(m).filter(([k]) => !k.startsWith("masher/")).map(([, g]) => g);
  const pool = (f) => real.map(f).filter((x) => x != null);
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
  const early = med(pool((g) => g.M4.earlyMinutes)), late = med(pool((g) => g.M4.lateMinutes)), lateLv = Math.max(0, ...real.map((g) => g.M4.lateLevel || 0));
  const smooth = real.every((g) => g.M4.healthy !== false) ? "smooth" : "bumpy";
  let hardest = null; for (const g of real) for (const [f, h] of Object.entries(g.M1.hazard)) if (h?.h != null && +f % 10 !== 0 && (!hardest || h.h > hardest.h)) hardest = { f: +f, h: h.h };
  const dead = real.map((g) => g.M5.longestDeadRun).filter(Boolean).sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
  const gap = med(pool((g) => g.M5.longestGapMin));
  L.push("", "BIG PICTURE (hints from simulated play)");
  L.push(dots("How far a new player gets", o.newFurthest == null && !full ? "not in --quick" : fl(o.newFurthest)) + (o.goodFurthest != null ? `   good player: ${fl(o.goodFurthest)}` : ""));
  if (early != null) L.push(dots("Level-ups", `${early} min early${late != null ? `, ${late} min by lv ${lateLv}` : ""} (${smooth})`.replace(" near level", ", level")));
  if (hardest) L.push(dots("Hardest floor (not a boss)", `${hardest.f} (${Math.round(hardest.h * 100)} in 100 tries end in death)`));
  L.push(dots("Longest stretch with nothing new", dead ? `floors ${dead[0]}-${dead[1]}` : gap != null ? `about ${gap} game-min` : "none found"));
  const first = med(pool((g) => g.M11.minutesToFloor["10"]?.minutes));
  if (first != null) L.push(dots("Reaching floor 10 (first boss)", `about ${first} game-min`));
  if (o.M10) L.push(dots("Button-mashing vs careful play", o.M10.masherBeatsCareful ? `mashing wins (${fl(o.M10.masher)} vs ${fl(o.M10.careful)})` : `careful wins (${fl(o.M10.careful)} vs ${fl(o.M10.masher)})`));

  const st = strip(m);
  if (st.length) L.push("", "FLOOR STRIP (hints)", ...st);

  const tops = topMoments(m);
  L.push("", "MOMENTS A PLAYER MIGHT QUIT (hints, top 5)");
  if (!tops.length) L.push("  No warnings fired. That does not prove players will stay.");
  for (const t of tops) { L.push(...wrap(`${t.text}`, 2, 4)); L.push(...wrap(`seen by ${t.whoN} of ${t.total} players. Why: ${shortSource(t.source)}`, 6, 0)); }

  const hl = real.flatMap((g) => g.highlights).filter((h) => h.kind !== "boss-win");
  const clutch = hl.filter((h) => h.kind === "clutch").reduce((s, h) => s + h.n, 0), close = hl.filter((h) => h.kind === "close-boss").reduce((s, h) => s + h.n, 0);
  const bosses = {}; for (const g of real) for (const h of g.highlights) if (h.kind === "boss-win") bosses[h.floor] = (bosses[h.floor] || 0) + h.n;
  L.push("", "WHERE IT MIGHT FEEL GREAT (hints, top 5)");
  const great = [];
  if (clutch) great.push(`${clutch} clutch clears: the hero nearly died, then won the floor. (Isaksen 2018)`);
  if (close) great.push(`${close} boss wins with under a quarter of health left. (Flow, Chen)`);
  for (const [f, n] of Object.entries(bosses).sort((a, b) => b[1] - a[1]).slice(0, 2)) great.push(`The floor ${f} boss was beaten ${n} times.`);
  const rate = med(pool((g) => g.M5.perMinute)); if (rate != null) great.push(`About ${rate} rewards per game-minute (gear, chests, firsts, level-ups). (a327ex)`);
  if (!great.length) L.push("  Nothing stood out."); for (const g of great.slice(0, 5)) L.push(...wrap(g, 2, 4));

  L.push("", "PLAYERS (persona/skill: furthest floor, runs, game-min, how campaigns ended)");
  for (const [k, g] of ordered(m)) L.push(`  ${k.padEnd(15)} ${("floor " + g.furthest.median).padEnd(10)} ${String(g.runs).padStart(5)} runs ${String(g.gameMinutes).padStart(7)} min  ${Object.entries(g.M11.endReasons).map(([r, n]) => `${r} x${n}`).join(", ")}`);

  L.push("", `WARNINGS (${m.warnings.length}, hints only)`);
  for (const w of m.warnings.slice(0, 12)) L.push(...wrap(`[${w.id}] ${w.persona}/${w.skill}: ${w.text} (${shortSource(w.source)})`, 2, 4));
  if (m.warnings.length > 12) L.push(`  ... and ${m.warnings.length - 12} more, all in out/field.json`);

  L.push("", ...wrap("Bots cannot feel fun. These are hints measured from simulated play (skill numbers are our own assumptions); ask real players too.", 0, 0));
  return L;
}

export function colorizeField(line) {
  if (!colorOn()) return line;
  const p = (f, s) => styleText(f, s, { validateStream: false });
  if (/^[A-Z][A-Z ]+(\(|$)/.test(line) || line.startsWith("The Gauntlet")) return p("bold", line);
  if (/BROKEN/.test(line)) return p(["bold", "magenta"], line);
  if (/^NOT RUN/.test(line)) return p("yellow", line);
  if (/^  (danger|feel|new stuff|boss|bot stuck|floor) /.test(line)) return line.replace(/([!x])/g, (c) => p("red", c)).replace(/([*~])/g, (c) => p("green", c)).replace(/\./g, (c) => p("yellow", c));
  if (/^\s+seen by /.test(line)) return p("dim", line);
  return line;
}

export function writeFieldFiles(lines, metrics, meta, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "field.txt"), lines.join("\n") + "\n");
  // deterministic: no times, no paths. Same traces in, same bytes out.
  fs.writeFileSync(path.join(outDir, "field.json"), JSON.stringify({ meta: { mode: meta.mode ?? "full", expected: meta.expected ?? null, broken: meta.broken || [], notRun: meta.notRun || [] }, ...metrics }, null, 1) + "\n");
}
