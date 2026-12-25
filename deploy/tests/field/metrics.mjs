// Field Test metrics (builder B). Pure functions: traces in (signal-field-trace/1), numbers out. No engine import, no fs.
// Every number is a PROXY measured from simulated play. Bots cannot feel fun. Thresholds are OUR choices unless a source gives one.
// Per-trace metrics (M4, M6, M7, M9) warn when the MEDIAN campaign of a group breaches the threshold (one odd seed alone does not warn).

export const SRC = {
  isaksen: "Isaksen, Nealen et al., IEEE Trans. on Games 2018 (automatic playtesting, hazard rates)",
  politowski: "Politowski et al. 2023, Assessing Video Game Balance using Autonomous Agents",
  mesentier: "de Mesentier Silva et al., Exploring Gameplay with AI Agents (AAAI)",
  holmgard: "Holmgard, Green, Liapis, Togelius 2018 (procedural personas)",
  polito: "Politecnico di Torino thesis on game-testing coverage metrics",
  flow: "Csikszentmihalyi via Jenova Chen, Flow in Games; Game Developer, The flow applied to game design",
  crawford: "Chris Crawford, quoted in Wikipedia: Dynamic game difficulty balancing",
  gbc: "Game Balance Concepts, Level 7: Advancement, Progression and Pacing",
  gdx: "GameDesignerX blog, Runs Not Levels (rule of thumb, not research)",
  a327: "a327ex, Roguelite Design Analysis (pacing types)",
};

export const T = {
  minAttempts: 5, // fewer attempts on a floor: shown as "?" (null), never as 0
  hazardFloor: 0.15, hazardMult: 2, hazardWindow: 3,
  boredomHp: 90, anxietyHp: 15, boredomRun: 5, boredomShare: 0.6, anxietyShare: 0.5, bossAnxietyShare: 0.8,
  slowMult: 2, attemptsToClear: 5, slowWindow: 2,
  wallRatio: 3, wallMinSeconds: 10, droughtMin: 10, healthyLow: 1.0, healthyHigh: 1.5,
  deadRun: 5, gapMin: 5, equippedShare: 0.05,
  zeroRewardShare: 0.25, zeroRewardRow: 2,
  plateauShare: 0.25, plateauRuns: 8,
  inRunShare: 0.10, flatMin: 30, deadFloorShare: 0.5, boredomQuantile: 0.25, flatShare: 0.5,
};

const MIN = 60000; // trace time is game-ms
const isBoss = (f) => f > 0 && f % 10 === 0;
const median = (a) => { const s = a.filter((x) => Number.isFinite(x)).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const round = (x, d = 2) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
const rarePlus = (r) => !["common", "uncommon"].includes(String(r || "").toLowerCase());
const key = (t) => `${t.meta.persona}/${t.meta.skill}`;

/** Floor attempts of one trace: each floor-start up to its floor-clear / death / stuck. Stuck attempts are flagged, not hidden. */
export function attemptsOf(trace) {
  const out = [];
  let cur = null;
  const close = (o) => { if (cur) { Object.assign(cur, o); out.push(cur); cur = null; } };
  for (const e of trace.events) {
    if (e.type === "floor-start") { close({ outcome: "open" }); cur = { run: e.run, floor: e.floor, boss: !!e.boss, t: e.t, challenge: e.challenge || null, minHp: 100, seconds: null, newThing: false }; }
    else if (!cur || cur.run !== e.run || cur.floor !== e.floor) continue;
    else if (e.type === "floor-clear") close({ outcome: "clear", seconds: e.seconds, minHp: e.minHpPct });
    else if (e.type === "death") close({ outcome: "died", seconds: e.seconds, minHp: e.minHpPct });
    else if (e.type === "stuck") close({ outcome: "stuck", seconds: e.seconds });
    else if (e.type === "near-death") cur.minHp = Math.min(cur.minHp, e.hpPct);
    else if (e.type === "first-seen" || e.type === "level-up" || (e.type === "loot" && e.kind === "gear" && rarePlus(e.rarity))) cur.newThing = true;
  }
  return out.filter((a) => a.outcome !== "open");
}

const hazardRows = (atts) => {
  const by = new Map();
  for (const a of atts) { if (a.outcome === "stuck") continue; const r = by.get(a.floor) || { attempts: 0, deaths: 0 }; r.attempts++; if (a.outcome === "died") r.deaths++; by.set(a.floor, r); }
  return by;
};

function groupMetrics(traces) {
  const atts = traces.flatMap((t) => attemptsOf(t).map((a) => ({ ...a, seed: t.meta.seed })));
  const maxFloor = Math.max(1, ...atts.map((a) => a.floor));
  const warnings = [];
  const W = (id, text, source, floor, extra = {}) => warnings.push({ id, text, source, ...(floor != null ? { floor } : {}), ...extra });

  // M1 survival and hazard
  const hz = hazardRows(atts);
  const hazard = {};
  let S = 1;
  const survival = {};
  for (let f = 1; f <= maxFloor; f++) {
    const r = hz.get(f);
    if (!r) { hazard[f] = null; continue; }
    hazard[f] = r.attempts >= T.minAttempts ? { attempts: r.attempts, deaths: r.deaths, h: round(r.deaths / r.attempts, 3) } : { attempts: r.attempts, deaths: r.deaths, h: null };
    if (hazard[f].h != null) { S *= 1 - hazard[f].h; survival[f] = round(S, 3); }
  }
  const hOf = (f) => hazard[f]?.h ?? null;
  const spikes = [];
  for (let f = 1; f <= maxFloor; f++) {
    const h = hOf(f); if (h == null || isBoss(f)) continue;
    const nb = []; for (let g = f - T.hazardWindow; g <= f + T.hazardWindow; g++) if (g !== f && g >= 1 && hOf(g) != null && !isBoss(g)) nb.push(hOf(g));
    const med = median(nb);
    if (med != null && h > Math.max(T.hazardFloor, T.hazardMult * med)) { spikes.push(f); W("M1", `Floor ${f} is a danger spike: ${Math.round(h * 100)} of every 100 tries end in death, but the floors around it are calmer.`, SRC.isaksen + "; " + SRC.politowski, f, { often: h }); }
  }
  const bossHazard = Object.fromEntries(Object.keys(hazard).filter((f) => isBoss(+f) && hazard[f]).map((f) => [f, hazard[f]]));

  // M2 flow channel
  const clearSecs = atts.filter((a) => a.outcome === "clear" && a.seconds != null).map((a) => a.seconds);
  const p25 = pct(clearSecs, T.boredomQuantile);
  const feelOf = (a) => (a.outcome === "died" || a.minHp < T.anxietyHp ? "anxiety" : a.minHp >= T.boredomHp && a.seconds != null && p25 != null && a.seconds < p25 ? "boredom" : "flow");
  const feel = {}, hard = [];
  for (let f = 1; f <= maxFloor; f++) {
    const fa = atts.filter((a) => a.floor === f && a.outcome !== "stuck");
    if (fa.length < T.minAttempts) { feel[f] = null; continue; }
    const c = { anxiety: 0, boredom: 0, flow: 0 }; for (const a of fa) c[feelOf(a)]++;
    const R = median(fa.map((a) => (a.challenge?.hitsToKill > 0 ? a.challenge.hitsToDie / a.challenge.hitsToKill : NaN)));
    feel[f] = { n: fa.length, anxiety: round(c.anxiety / fa.length), boredom: round(c.boredom / fa.length), flow: round(c.flow / fa.length), ratio: round(R) };
    if (isBoss(f) ? feel[f].anxiety >= T.bossAnxietyShare : feel[f].anxiety >= T.anxietyShare) hard.push(f);
  }
  // neighbouring hard floors become one warning (a wall of 8 floors is one finding, not eight)
  for (let i = 0; i < hard.length;) { let j = i; while (j + 1 < hard.length && hard[j + 1] === hard[j] + 1) j++; const a = hard[i], b = hard[j], top = Math.max(...hard.slice(i, j + 1).map((f) => feel[f].anxiety)); const bosses = hard.slice(i, j + 1).filter(isBoss);
    W("M2", `${a === b ? `Floor ${a}${isBoss(a) ? " (boss)" : ""}` : `Floors ${a}-${b}${bosses.length ? ` (incl. boss ${bosses.join(", ")})` : ""}`} might feel too hard: up to ${Math.round(top * 100)}% of tries ended in death or a near-death.`, SRC.flow, a, { often: top, last: b }); i = j + 1; }
  let run = [];
  const flushBored = () => { if (run.length >= T.boredomRun) W("M2", `Floors ${run[0]}-${run[run.length - 1]} might feel too easy: most tries were quick and nearly untouched.`, SRC.flow, run[0], { often: 1, last: run[run.length - 1] }); run = []; };
  for (let f = 1; f <= maxFloor + 1; f++) { if (feel[f] && feel[f].boredom >= T.boredomShare) run.push(f); else flushBored(); }

  // M3 time and attempts per floor
  const timing = {};
  for (let f = 1; f <= maxFloor; f++) {
    const cs = atts.filter((a) => a.floor === f && a.outcome === "clear").map((a) => a.seconds).filter((x) => x != null);
    const firsts = traces.map((t) => { let tries = 0; for (const a of attemptsOf(t)) if (a.floor === f && a.outcome !== "stuck") { tries++; if (a.outcome === "clear") return tries; } return null; }).filter((x) => x != null);
    timing[f] = cs.length >= T.minAttempts || firsts.length ? { clears: cs.length, median: round(median(cs), 1), min: cs.length ? Math.min(...cs) : null, max: cs.length ? Math.max(...cs) : null, avg: round(mean(cs), 1), triesToFirstClear: round(mean(firsts), 1) } : null;
  }
  for (let f = 1; f <= maxFloor; f++) {
    const m = timing[f]; if (!m || m.clears < T.minAttempts) continue;
    if (!isBoss(f)) {
      const nb = []; for (let g = f - T.slowWindow; g <= f + T.slowWindow; g++) if (g !== f && g >= 1 && !isBoss(g) && timing[g]?.clears >= T.minAttempts) nb.push(timing[g].avg);
      const a = mean(nb); if (a != null && m.avg > T.slowMult * a) W("M3", `Floor ${f} takes about ${m.avg} s to clear, over twice as long as the floors next to it.`, SRC.polito, f);
    }
    if (m.triesToFirstClear != null && m.triesToFirstClear >= T.attemptsToClear) W("M3", `Floor ${f}: a player needs about ${m.triesToFirstClear} tries before the first clear.`, SRC.polito, f, { often: 1 });
  }

  // M4 level-up rhythm (per trace, then pooled)
  const perTrace = traces.map((t) => {
    const lv = t.events.filter((e) => e.type === "level-up");
    const D = []; let prev = 0; for (const e of lv) { D.push({ level: e.from, ms: e.t - prev }); prev = e.t; }
    const ratios = []; for (let i = 1; i < D.length; i++) if (D[i - 1].ms > 0) ratios.push({ level: D[i].level, r: D[i].ms / D[i - 1].ms, base: D[i - 1].ms });
    const endT = t.end?.t ?? prev;
    return { D, ratios, drought: Math.max(0, ...D.map((d) => d.ms), endT - prev) / MIN, endT };
  });
  const allD = perTrace.flatMap((p) => p.D);
  const ratios = perTrace.flatMap((p) => p.ratios);
  const walls = ratios.filter((x) => x.r > T.wallRatio && x.base >= T.wallMinSeconds * 1000);
  const medianRatio = median(ratios.map((x) => x.r));
  const lvMax = Math.max(0, ...allD.map((d) => d.level));
  const levelUps = {
    count: allD.length, medianRatio: round(medianRatio), healthy: medianRatio == null ? null : medianRatio >= T.healthyLow && medianRatio <= T.healthyHigh,
    earlyMinutes: round(median(allD.filter((d) => d.level <= 5).map((d) => d.ms / MIN)), 1),
    lateMinutes: lvMax >= 10 ? round(median(allD.filter((d) => d.level >= Math.max(6, lvMax - 4)).map((d) => d.ms / MIN)), 1) : null,
    lateLevel: lvMax >= 10 ? lvMax : null, walls: walls.length, longestDroughtMin: round(median(perTrace.map((p) => p.drought)), 1),
  };
  if (walls.length && walls.length >= Math.max(1, traces.length / 2)) W("M4", `Leveling hits a wall: ${walls.length} level-ups took over ${T.wallRatio}x longer than the one before.`, SRC.gbc, null, { often: walls.length / traces.length });
  if (levelUps.longestDroughtMin != null && levelUps.longestDroughtMin >= T.droughtMin) W("M4", `A player may go ${levelUps.longestDroughtMin} game-minutes with no level-up.`, SRC.gbc);
  if (levelUps.healthy === false) W("M4", `Each level-up takes ${levelUps.medianRatio}x as long as the one before (a smooth climb is about ${T.healthyLow}-${T.healthyHigh}x). Info only.`, SRC.gbc, null, { info: true });

  // M5 reward rhythm and dead zones
  const rewardTypes = (e) => e.type === "chest" || e.type === "first-seen" || e.type === "level-up" || e.type === "boss-win" || (e.type === "town" && e.action === "upgrade") || (e.type === "loot" && e.kind === "gear");
  const newTypes = (e) => e.type === "first-seen" || e.type === "level-up" || (e.type === "loot" && e.kind === "gear" && rarePlus(e.rarity));
  const rewardRates = []; const gaps = []; const deadFloorsPerTrace = [];
  let found = 0, equipped = 0;
  for (const t of traces) {
    const mins = Math.max((t.end?.t ?? 0) / MIN, 0.001);
    rewardRates.push(t.events.filter(rewardTypes).length / mins);
    let last = 0, gap = 0; for (const e of t.events) if (newTypes(e)) { gap = Math.max(gap, e.t - last); last = e.t; }
    gaps.push(Math.max(gap, (t.end?.t ?? last) - last) / MIN);
    const seen = new Set(), got = new Set();
    for (const a of attemptsOf(t)) { if (a.outcome === "stuck") continue; seen.add(a.floor); if (a.newThing) got.add(a.floor); }
    deadFloorsPerTrace.push({ seen, dead: new Set([...seen].filter((f) => !got.has(f))) });
    found += t.events.filter((e) => e.type === "loot" && e.kind === "gear").length;
    equipped += t.events.filter((e) => e.type === "town" && e.action === "equip").reduce((s, e) => s + (e.changed || 0), 0);
  }
  const deadZones = [];
  for (let f = 1; f <= maxFloor; f++) { const v = deadFloorsPerTrace.filter((d) => d.seen.has(f)); if (v.length && v.filter((d) => d.dead.has(f)).length / v.length >= T.deadFloorShare) deadZones.push(f); }
  const longestDeadRun = (() => { let best = [], cur = []; for (let f = 1; f <= maxFloor + 1; f++) { if (deadZones.includes(f)) cur.push(f); else { if (cur.length > best.length) best = cur; cur = []; } } return best; })();
  const equippedShare = found ? Math.min(1, equipped / found) : null;
  const rewards = { perMinute: round(median(rewardRates)), longestGapMin: round(median(gaps), 1), deadZones, longestDeadRun: longestDeadRun.length >= 2 ? [longestDeadRun[0], longestDeadRun[longestDeadRun.length - 1]] : null, gearFound: found, equippedShare: round(equippedShare) };
  if (longestDeadRun.length >= T.deadRun) W("M5", `Floors ${longestDeadRun[0]}-${longestDeadRun[longestDeadRun.length - 1]} give nothing new: no new enemies, no level-ups, no Rare gear.`, SRC.mesentier + "; " + SRC.gbc + "; " + SRC.a327, longestDeadRun[0], { last: longestDeadRun[longestDeadRun.length - 1], often: 1 });
  if (rewards.longestGapMin > T.gapMin) W("M5", `The longest stretch with nothing new is about ${rewards.longestGapMin} game-minutes.`, SRC.mesentier + "; " + SRC.a327);
  if (found >= 10 && equippedShare != null && equippedShare < T.equippedShare) W("M5", `Only ${Math.round(equippedShare * 100)}% of the gear found ever got worn, so most finds change nothing.`, SRC.mesentier, null, { info: true });

  // M6 zero-reward deaths. Cheapest-upgrade cost is not in the trace, so "banked gold" is read as "no gold gained at all". Stuck runs are bot artefacts and left out.
  const zr = traces.map((t) => {
    const deaths = t.runs.filter((r) => r.outcome === "died");
    const bad = (r) => r.end.level === r.start.level && r.end.deepest <= r.start.deepest && r.end.itemsFound <= r.start.itemsFound && r.end.gold <= r.start.gold;
    let row = 0, maxRow = 0, n = 0; for (const r of t.runs) { if (r.outcome === "stuck") continue; if (r.outcome === "died" && bad(r)) { n++; row++; maxRow = Math.max(maxRow, row); } else row = 0; }
    return { deaths: deaths.length, bad: n, maxRow };
  });
  const totDeaths = zr.reduce((s, x) => s + x.deaths, 0);
  const zeroReward = { share: totDeaths ? round(zr.reduce((s, x) => s + x.bad, 0) / totDeaths) : null, longestRow: Math.max(0, ...zr.map((x) => x.maxRow)), deaths: totDeaths };
  if (totDeaths >= T.minAttempts && (zeroReward.share > T.zeroRewardShare || zeroReward.longestRow >= T.zeroRewardRow)) W("M6", `${Math.round(zeroReward.share * 100)}% of deaths gave nothing back (no level, no new floor, no new gear, no gold)${zeroReward.longestRow >= 2 ? `, up to ${zeroReward.longestRow} in a row` : ""}. A player might quit there.`, SRC.gdx, null, { often: zeroReward.share });

  // M7 progress curve and plateaus
  const plats = traces.map((t) => {
    let best = 0, since = 0, maxRuns = 0, sinceT = 0, maxMs = 0, t0 = 0; const curve = [];
    for (const r of t.runs) { if (r.end.deepest > best) { best = r.end.deepest; since = 0; t0 = r.t1; curve.push([r.t1, best]); } else { since++; maxRuns = Math.max(maxRuns, since); maxMs = Math.max(maxMs, r.t1 - t0); } }
    return { maxRuns, maxMs, total: t.end?.t || 1, curve };
  });
  const progress = { plateauRuns: median(plats.map((p) => p.maxRuns)), plateauShare: round(median(plats.map((p) => p.maxMs / p.total))), curve: plats[0]?.curve ?? [] };
  if (progress.plateauShare > T.plateauShare || progress.plateauRuns >= T.plateauRuns) W("M7", `Progress stalls: about ${Math.round(progress.plateauRuns)} runs in a row without reaching a new floor (${Math.round(progress.plateauShare * 100)}% of the playtime).`, SRC.crawford, null, { often: progress.plateauShare });

  // M8 in-run vs carried power (info only)
  const inRun = [], carried = [];
  for (const t of traces) { const fresh = t.runs[0]?.start.power.index; let best = 0;
    for (const r of t.runs) { if (r.end.deepest > best && r.outcome !== "stuck") { const e = r.end.power.index; if (e > 0) { inRun.push((e - r.start.power.index) / e); carried.push((r.start.power.index - fresh) / e); } } best = Math.max(best, r.end.deepest); } }
  const power = { inRun: round(median(inRun)), carried: round(median(carried)), samples: inRun.length };
  if (power.inRun != null && power.inRun < T.inRunShare) W("M8", `Most of a hero's power (${Math.round(100 - power.inRun * 100)}%) is already there when a run starts. Info only.`, SRC.gdx, null, { info: true });

  // M9 tension and near-miss moments
  const tension = traces.map((t) => {
    let clutch = 0, close = 0, first = null; const nd = new Set();
    for (const e of t.events) {
      if (e.type === "near-death") nd.add(`${e.run}:${e.floor}`);
      else if (e.type === "floor-clear" && nd.has(`${e.run}:${e.floor}`)) { clutch++; first ??= e.t; }
      else if (e.type === "boss-win" && e.hpPct < 25) { close++; first ??= e.t; }
    }
    return { clutch, close, first, hours: Math.max((t.end?.t ?? 0) / 3600000, 0.001), long: (t.end?.t ?? 0) >= T.flatMin * MIN };
  });
  const flat = tension.filter((x) => x.long && (x.first == null || x.first > T.flatMin * MIN));
  const tens = { clutchPerHour: round(median(tension.map((x) => x.clutch / x.hours)), 1), closeBossWinsPerHour: round(median(tension.map((x) => x.close / x.hours)), 1), flatStartShare: tension.some((x) => x.long) ? round(flat.length / tension.filter((x) => x.long).length) : null };
  if (tens.flatStartShare != null && tens.flatStartShare > T.flatShare) W("M9", `No close calls in the first ${T.flatMin} game-minutes, so the start may feel flat.`, SRC.flow + "; " + SRC.isaksen);

  // M11 momentum
  const bossTries = {}, reach = {};
  for (const t of traces) {
    for (const e of t.events) { if (e.type === "boss-win") (bossTries[e.floor] ||= []).push(e.tryNo); if (e.type === "floor-start" && e.floor % 10 === 0 && !(e.floor in (reach[t.meta.seed] ||= {}))) reach[t.meta.seed][e.floor] = e.t; }
  }
  const minutesTo = {}; for (let f = 10; f <= 100; f += 10) { const v = traces.map((t) => reach[t.meta.seed]?.[f]).filter((x) => x != null); if (v.length) minutesTo[f] = { minutes: round(median(v) / MIN, 1), reached: `${v.length}/${traces.length}` }; }
  const ends = {}; for (const t of traces) ends[t.end?.reason || "?"] = (ends[t.end?.reason || "?"] || 0) + 1;
  const furthest = traces.map((t) => t.end?.final?.deepest ?? Math.max(0, ...t.runs.map((r) => r.end.deepest)));
  const momentum = { runsToBeatBoss: Object.fromEntries(Object.entries(bossTries).map(([f, v]) => [f, round(median(v), 1)])), minutesToFloor: minutesTo, endReasons: ends };

  // stuck floors (bots, not the game)
  const stuckFloors = {}; for (const a of atts) if (a.outcome === "stuck") stuckFloors[a.floor] = (stuckFloors[a.floor] || 0) + 1;

  // highlights (where it might feel great)
  const hl = [];
  const clutchTotal = tension.reduce((s, x) => s + x.clutch, 0), closeTotal = tension.reduce((s, x) => s + x.close, 0);
  if (clutchTotal) hl.push({ kind: "clutch", text: `${clutchTotal} clutch clears (nearly died, then won the floor)`, n: clutchTotal });
  if (closeTotal) hl.push({ kind: "close-boss", text: `${closeTotal} boss wins with under a quarter health left`, n: closeTotal });
  for (const f of Object.keys(bossTries)) hl.push({ kind: "boss-win", text: `boss on floor ${f} beaten ${bossTries[f].length} times (about ${round(median(bossTries[f]), 1)} tries)`, n: bossTries[f].length, floor: +f });

  return {
    campaigns: traces.length, furthest: { median: median(furthest), min: Math.min(...furthest), max: Math.max(...furthest) }, maxFloor,
    runs: traces.reduce((s, t) => s + t.runs.length, 0), gameMinutes: round(traces.reduce((s, t) => s + (t.end?.t ?? 0), 0) / MIN, 1),
    wins: traces.filter((t) => t.end?.reason === "victory").length,
    M1: { hazard, survival, spikes, bossHazard }, M2: { feel, p25ClearSeconds: p25 }, M3: timing, M4: levelUps, M5: rewards, M6: zeroReward, M7: progress, M8: power, M9: tens, M11: momentum,
    stuckFloors, attempts: atts.length, stuckAttempts: atts.filter((a) => a.outcome === "stuck").length, highlights: hl, warnings,
  };
}

/** traces: array of signal-field-trace/1 objects. Returns { groups, warnings, overview }. */
export function computeMetrics(traces) {
  const by = new Map(); for (const t of traces) { const k = key(t); (by.get(k) || by.set(k, []).get(k)).push(t); }
  const groups = {}, warnings = [];
  for (const [k, ts] of [...by.entries()].sort()) {
    const [persona, skill] = k.split("/");
    groups[k] = groupMetrics(ts);
    for (const w of groups[k].warnings) warnings.push({ persona, skill, ...w });
  }
  // M10 mashing beats skill
  const mash = groups["masher/good"], care = groups["careful/good"];
  const M10 = mash && care ? { masher: mash.furthest.median, careful: care.furthest.median, masherBeatsCareful: mash.furthest.median > care.furthest.median } : null;
  if (M10?.masherBeatsCareful) warnings.push({ id: "M10", persona: "masher", skill: "good", text: `Button-mashing gets further (floor ${M10.masher}) than careful play (floor ${M10.careful}). Skill may not be paying off.`, source: SRC.politowski });
  const real = Object.entries(groups).filter(([k]) => !k.startsWith("masher/"));
  const bySkill = (s) => median(real.filter(([k]) => k.endsWith("/" + s)).map(([, g]) => g.furthest.median));
  const traceCount = traces.length;
  const overview = {
    campaigns: traceCount, runs: Object.values(groups).reduce((s, g) => s + g.runs, 0), gameHours: round(Object.values(groups).reduce((s, g) => s + g.gameMinutes, 0) / 60, 1),
    wins: Object.values(groups).reduce((s, g) => s + g.wins, 0), seeds: [...new Set(traces.map((t) => t.meta.seed))].length, personas: [...new Set(traces.map((t) => t.meta.persona))],
    newFurthest: bySkill("new"), goodFurthest: bySkill("good"), M10,
    stuckShare: (() => { const a = Object.values(groups).reduce((s, g) => s + g.attempts, 0); return a ? round(Object.values(groups).reduce((s, g) => s + g.stuckAttempts, 0) / a, 3) : 0; })(),
    notes: ["The training room is skipped and not measured (intro marked watched).", "Bots do not feel fun. Every number is a proxy from simulated play; ask real players too.", "Skill numbers (reaction, aim, actions per second) are our own assumptions."],
  };
  return { format: "signal-field-metrics/1", groups, warnings, overview, thresholds: T, sources: SRC };
}
