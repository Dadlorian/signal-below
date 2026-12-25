// Field Test PICTURE report. Pure functions, no fs, no game code:
//   renderFieldHtml(fieldJson, opts)            -> one self-contained HTML page (inline CSS + inline SVG charts)
//   renderCompareHtml(beforeJson, afterJson, o) -> one page: before vs after, with better/worse arrows per measure
//   traceDigest(traces)                         -> small timeline/tension numbers from the raw traces (plain JSON), for opts.digest
// fieldJson is exactly what out/field.json holds. The page loads nothing from the internet: no scripts, no fonts,
// no images; the only URLs are plain links in the sources list. Same input = same bytes (no dates, no times).
// Honesty rules, same as report.mjs: hints only, every number says how many tries it rests on, and bots cannot feel fun.

const BG = "#060b09", MINT = "#74e2be", GOLD = "#ffd169", RED = "#ff7d6e", DIM = "#8fa89f", INK = "#d9e8e2", GRID = "#1b2a25", BLUE = "#7fb4ff";
const MORE = ["#c99bff", "#ff9fd2", "#9be3ff", "#e6e07a", "#ffb37a"];
const FEW = 10; // fewer tries than this: the number is shown but marked "few tries"
// From field/campaign.ts (BUDGETS): a campaign stops after this many runs in a row with nothing new, or at the run budget.
const PLATEAU_RUNS = 12;
const BUDGET = { quick: 30, full: 150 };

const SOURCES = {
  isaksen: [["http://www.nealen.net/papers/08030128.pdf", "danger per floor, close calls"]],
  politowski: [["https://arxiv.org/pdf/2304.08699", "danger spikes, masher vs careful"]],
  mesentier: [["https://cdn.aaai.org/ojs/13034/13034-52-16551-1-2-20201228.pdf", "rewards that change nothing, gear worn"]],
  holmgard: [["https://arxiv.org/pdf/1802.06881", "why a few bot player types"]],
  polito: [["https://webthesis.biblio.polito.it/31758/1/tesi.pdf", "time and tries per floor"]],
  flow: [["https://www.jenovachen.com/flowingames/Flow_in_games_final.pdf", "too hard / flow / too easy"], ["https://www.gamedeveloper.com/design/the-flow-applied-to-game-design", "too hard / flow / too easy"]],
  crawford: [["https://en.wikipedia.org/wiki/Dynamic_game_difficulty_balancing", "progress over time, stalls"]],
  gbc: [["https://gamebalanceconcepts.wordpress.com/2010/08/18/level-7-advancement-progression-and-pacing/", "level-up rhythm"]],
  gdx: [["https://gamedesignerx.com/blog/runs-not-levels-designing-the-25-minute-roguelike-loop", "deaths with nothing gained, power inside a run"]],
  a327: [["https://a327ex.com/posts/roguelite-design-analysis", "kinds of reward pacing"]],
};
const SHORT = [
  [/^Isaksen/, "Isaksen 2018"], [/^Politowski/, "Politowski 2023"], [/^de Mesentier/, "de Mesentier Silva"], [/^Holmgard/, "Holmgard 2018"],
  [/^Politecnico/, "Torino thesis"], [/^Csikszentmihalyi/, "Flow (Chen)"], [/^Game Developer/, "Game Developer"], [/^Chris Crawford/, "Crawford"],
  [/^Game Balance/, "Game Balance Concepts"], [/^GameDesignerX/, "GameDesignerX (rule of thumb)"], [/^a327ex/, "a327ex"],
];
const cite = (s) => String(s || "").split("; ").map((p) => (SHORT.find(([re]) => re.test(p)) || [0, p])[1]).filter((x, i, a) => a.indexOf(x) === i).join("; ");

// ---------- small helpers ----------
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (n) => (n == null || !Number.isFinite(+n) ? "-" : Number(n).toLocaleString("en-US"));
const fl = (x) => (x == null || !Number.isFinite(+x) ? "-" : String(+x));
const f1 = (x) => (x == null || !Number.isFinite(+x) ? "-" : String(Math.round(+x * 10) / 10));
/** exact share as a percentage: 0.005 -> "0.5%", 0.0004 -> "0.04%", 0.25 -> "25%", 1/3 -> "33.3%" (never 1% for 0.5%) */
export function pct(x) {
  if (x == null || !Number.isFinite(+x)) return "-";
  const v = +x * 100;
  if (v === 0) return "0%";
  const d = Math.abs(v) < 0.1 ? 2 : Math.abs(v) < 100 ? 1 : 0;
  return `${String(Math.round(v * 10 ** d) / 10 ** d)}%`;
}
/** a share that metrics.mjs already rounded to 2 decimals: 0 there means "under 0.5%", not nothing */
const pctR = (x) => (x === 0 ? "under 0.5%" : pct(x));
/** "12 deaths in 40 tries" plus a "few tries" tag when the count is thin */
const fewTag = (n) => (n < FEW ? ` <span class="few">few tries</span>` : "");
const fewWord = (n) => (n < FEW ? " (few tries)" : "");
const median = (a) => { const s = a.filter((x) => Number.isFinite(x)).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const isBoss = (f) => f > 0 && f % 10 === 0;
const ordered = (d) => Object.entries(d?.groups ?? {}).sort(([a], [b]) => a.localeCompare(b));
const personaOf = (k) => k.split("/")[0];

function colorFor(keys) {
  const fixed = { careful: MINT, collector: GOLD, grinder: BLUE, rusher: RED, masher: DIM };
  const map = {}; let i = 0;
  for (const p of [...new Set(keys.map(personaOf))].sort()) map[p] = fixed[p] ?? MORE[i++ % MORE.length];
  return map;
}

/** Everything the charts and the summary need, pooled over the real players (the masher is the baseline and left out). */
function digest(d) {
  const all = ordered(d);
  const realE = all.filter(([k]) => !k.startsWith("masher/"));
  const real = (realE.length ? realE : all).map(([, g]) => g);
  const maxF = Math.max(1, ...all.map(([, g]) => g.maxFloor ?? 1));
  const minA = d?.thresholds?.minAttempts ?? 5;
  const pool = {}, feel = {}, ratio = {}, stuck = {};
  for (let f = 1; f <= maxF; f++) {
    let a = 0, dt = 0, n = 0, anx = 0, bor = 0, flo = 0; const rs = [];
    for (const g of real) {
      const r = g.M1?.hazard?.[f]; if (r) { a += r.attempts; dt += r.deaths; }
      const e = g.M2?.feel?.[f]; if (e) { n += e.n; anx += e.anxiety * e.n; bor += e.boredom * e.n; flo += e.flow * e.n; if (Number.isFinite(e.ratio)) rs.push(e.ratio); }
    }
    pool[f] = { a, d: dt };
    feel[f] = n ? { n, anx: anx / n, flo: flo / n, bor: bor / n } : null;
    ratio[f] = median(rs);
  }
  for (const [, g] of all) for (const [f, n] of Object.entries(g.stuckFloors ?? {})) stuck[+f] = (stuck[+f] || 0) + n;
  // first floor with any tries (a field trip may start at floor 41): the floor charts start there
  let f0 = 1; while (f0 < maxF && !pool[f0].a && !feel[f0]) f0++;
  return { all, real, realE, maxF, f0, span: maxF - f0 + 1, minA, pool, feel, ratio, stuck };
}

// ---------- charts (inline SVG) ----------
const W = 980;
function axisFloors(s, x0, bw, y, D, showBoss) {
  const step = D.span > 60 ? 10 : D.span > 20 ? 5 : 1;
  for (let f = D.f0; f <= D.maxF; f++) {
    if (f === D.f0 || f % step === 0) s.push(`<text x="${(x0 + (f - D.f0 + 0.5) * bw).toFixed(1)}" y="${y}" text-anchor="middle" class="ax"${showBoss && isBoss(f) ? ` fill="${GOLD}"` : ""}>${f}</text>`);
  }
}

function dangerSvg(D) {
  const H = 250, L = 46, B = 44, TP = 14, ph = H - B - TP, bw = (W - L - 8) / D.span;
  const s = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Deaths per 100 tries on each floor">`];
  for (const p of [0, 25, 50, 75, 100]) { const y = TP + ph * (1 - p / 100); s.push(`<line x1="${L}" x2="${W - 8}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${GRID}"/><text x="${L - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="ax">${p}</text>`); }
  for (let f = D.f0; f <= D.maxF; f++) {
    const { a, d } = D.pool[f], x = L + (f - D.f0) * bw, col = isBoss(f) ? GOLD : MINT;
    if (a >= D.minA) {
      const h = d / a, bh = Math.max(1.5, ph * h);
      s.push(`<rect x="${(x + 1).toFixed(1)}" y="${(TP + ph - bh).toFixed(1)}" width="${Math.max(0.5, bw - 2).toFixed(1)}" height="${bh.toFixed(1)}" fill="${col}"${a < FEW ? ` fill-opacity="0.4" stroke="${col}" stroke-dasharray="2 2"` : ""}><title>Floor ${f}${isBoss(f) ? " (boss)" : ""}: ${d} deaths in ${a} tries (${pct(h)})${fewWord(a)}</title></rect>`);
    } else if (a) s.push(`<text x="${(x + bw / 2).toFixed(1)}" y="${(TP + ph - 4).toFixed(1)}" text-anchor="middle" class="ax">?<title>Floor ${f}: only ${a} tries, too few to say</title></text>`);
    if (D.stuck[f]) s.push(`<text x="${(x + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="ax" fill="${BLUE}">x<title>Floor ${f}: bots got stuck ${D.stuck[f]} times (a bot problem)</title></text>`);
  }
  axisFloors(s, L, bw, TP + ph + 15, D, true);
  s.push(`<text x="${L}" y="${H - 6}" class="ax">bot stuck:</text></svg>`);
  return s.join("");
}

/** two panels on one floor axis: top = hero power vs challenge (log scale), bottom = too hard / flow / too easy bands */
function flowSvg(D, yr = null) {
  const H = 330, L = 46, TP = 12, P1 = 110, GAP = 26, P2 = 150, bw = (W - L - 8) / D.span;
  const s = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Hero power against the challenge, and the share of tries that looked too hard, in the flow zone or too easy, per floor">`];
  const rs = Object.values(D.ratio).filter((x) => Number.isFinite(x) && x > 0);
  const lo = yr ? yr.lo : Math.min(1, ...rs), hi = yr ? yr.hi : Math.max(4, ...rs);
  const l0 = Math.floor(Math.log2(lo)), l1 = Math.ceil(Math.log2(hi));
  const Y1 = (r) => TP + P1 * (1 - (Math.log2(r) - l0) / (l1 - l0));
  for (let e = l0; e <= l1; e++) { const v = 2 ** e, y = Y1(v); s.push(`<line x1="${L}" x2="${W - 8}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${v === 1 ? DIM : GRID}"${v === 1 ? ' stroke-dasharray="4 3"' : ""}/><text x="${L - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="ax">${v >= 1 ? v : `1/${1 / v}`}</text>`); }
  s.push(`<text x="${W - 10}" y="${(Y1(1) - 4).toFixed(1)}" text-anchor="end" class="ax">1 = even fight</text>`);
  let path = [];
  const flush = () => { if (path.length > 1) s.push(`<polyline points="${path.join(" ")}" fill="none" stroke="${INK}" stroke-width="2"/>`); path = []; };
  for (let f = D.f0; f <= D.maxF; f++) {
    const r = D.ratio[f], x = L + (f - D.f0 + 0.5) * bw;
    if (!Number.isFinite(r) || r <= 0) { flush(); continue; }
    path.push(`${x.toFixed(1)},${Y1(r).toFixed(1)}`);
    const v = D.feel[f], zone = !v ? null : v.anx >= v.flo && v.anx >= v.bor ? [RED, "mostly too hard"] : v.bor > v.flo ? [DIM, "mostly too easy"] : [MINT, "mostly flow"];
    s.push(`<circle cx="${x.toFixed(1)}" cy="${Y1(r).toFixed(1)}" r="${isBoss(f) ? 4 : 3}" fill="${zone ? zone[0] : INK}"${isBoss(f) ? ` stroke="${GOLD}" stroke-width="1.5"` : ""}><title>Floor ${f}${isBoss(f) ? " (boss)" : ""}: the hero could take about ${f1(r)} hits for every hit needed to kill an enemy${v ? `; ${zone[1]} (${v.n} tries${fewWord(v.n)})` : ""}</title></circle>`);
  }
  flush();
  const T2 = TP + P1 + GAP;
  for (const p of [0, 50, 100]) { const y = T2 + P2 * (1 - p / 100); s.push(`<text x="${L - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="ax">${p}%</text>`); }
  for (let f = D.f0; f <= D.maxF; f++) {
    const x = L + (f - D.f0) * bw, v = D.feel[f];
    if (!v) { if (D.pool[f].a) s.push(`<text x="${(x + bw / 2).toFixed(1)}" y="${(T2 + P2 / 2).toFixed(1)}" text-anchor="middle" class="ax">?<title>Floor ${f}: too few tries to say</title></text>`); continue; }
    let y = T2;
    for (const [share, col, name] of [[v.anx, RED, "too hard"], [v.flo, MINT, "flow zone"], [v.bor, DIM, "too easy"]]) {
      const hh = P2 * share;
      if (hh > 0.2) s.push(`<rect x="${(x + 1).toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0.5, bw - 2).toFixed(1)}" height="${hh.toFixed(1)}" fill="${col}"${v.n < FEW ? ' fill-opacity="0.4"' : ""}><title>Floor ${f}: ${pct(share)} of ${v.n} tries looked "${name}"${fewWord(v.n)}</title></rect>`);
      y += hh;
    }
  }
  axisFloors(s, L, bw, T2 + P2 + 15, D, true);
  s.push("</svg>");
  return s.join("");
}

function levelSvg(d, topOver = null) {
  const rows = ordered(d).filter(([, g]) => g.M4);
  if (!rows.length) return "";
  const RH = 26, L = 130, TP = 8, H = TP + rows.length * RH + 30;
  const vals = rows.flatMap(([, g]) => [g.M4.earlyMinutes, g.M4.lateMinutes, g.M4.longestDroughtMin]).filter(Number.isFinite);
  const mx = topOver ?? Math.max(1, ...vals), step = mx > 40 ? 10 : mx > 10 ? 5 : 1, top = Math.ceil(mx / step) * step;
  const X = (m) => L + (W - L - 20) * m / top;
  const s = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Game-minutes per level-up, early and late, and the longest wait, per player">`];
  for (let m = 0; m <= top; m += step) s.push(`<line x1="${X(m).toFixed(1)}" x2="${X(m).toFixed(1)}" y1="${TP}" y2="${TP + rows.length * RH}" stroke="${GRID}"/><text x="${X(m).toFixed(1)}" y="${TP + rows.length * RH + 14}" text-anchor="middle" class="ax">${m}</text>`);
  s.push(`<text x="${(L + (W - L) / 2).toFixed(1)}" y="${H - 2}" text-anchor="middle" class="ax">game-minutes</text>`);
  rows.forEach(([k, g], i) => {
    const y = TP + i * RH;
    s.push(`<text x="${L - 8}" y="${y + 17}" text-anchor="end" class="ax" fill="${INK}">${esc(k)}</text>`);
    [[g.M4.earlyMinutes, MINT, "early levels (1-5), each"], [g.M4.lateMinutes, GOLD, `late levels${g.M4.lateLevel ? ` (near lv ${g.M4.lateLevel})` : ""}, each`], [g.M4.longestDroughtMin, RED, "longest wait with no level-up"]].forEach(([v, col, name], j) => {
      if (!Number.isFinite(v)) return;
      s.push(`<rect x="${L}" y="${y + 3 + j * 7}" width="${Math.max(1, X(v) - L).toFixed(1)}" height="6" fill="${col}"><title>${esc(k)}: ${name}: ${fl(v)} game-min (${g.M4.count} level-ups seen)</title></rect>`);
    });
  });
  s.push("</svg>");
  return s.join("");
}

function curveSvg(d, D, sc = null) {
  const keys = D.all.filter(([, g]) => g.M7?.curve?.length);
  if (!keys.length) return "";
  const H = 280, L = 46, B = 34, TP = 12, pw = W - L - 130, ph = H - B - TP;
  const tm = sc?.tm ?? Math.max(1, ...keys.map(([, g]) => Math.max(...g.M7.curve.map((p) => p[0])))) / 60000;
  const ts = tm > 60 ? 20 : tm > 20 ? 10 : 5, tmax = Math.ceil(tm / ts) * ts;
  const fmax = sc?.fmax ?? Math.max(10, Math.ceil(D.maxF / 10) * 10);
  const X = (m) => L + pw * m / tmax, Y = (f) => TP + ph * (1 - f / fmax);
  const cols = colorFor(D.all.map(([k]) => k));
  const s = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Deepest floor reached over game time">`];
  for (let f = 0; f <= fmax; f += 10) s.push(`<line x1="${L}" x2="${L + pw}" y1="${Y(f).toFixed(1)}" y2="${Y(f).toFixed(1)}" stroke="${GRID}"/><text x="${L - 8}" y="${(Y(f) + 4).toFixed(1)}" text-anchor="end" class="ax">${f}</text>`);
  for (let m = 0; m <= tmax; m += ts) s.push(`<text x="${X(m).toFixed(1)}" y="${TP + ph + 16}" text-anchor="middle" class="ax">${m}</text>`);
  s.push(`<text x="${(L + pw / 2).toFixed(1)}" y="${H - 2}" text-anchor="middle" class="ax">game-minutes played</text>`);
  const ends = [];
  for (const [k, g] of keys) {
    const p = personaOf(k), pts = [[0, 0]]; let prev = 0;
    for (const [t, f] of g.M7.curve) { pts.push([t / 60000, prev], [t / 60000, f]); prev = f; }
    s.push(`<polyline points="${pts.map(([m, f]) => `${X(m).toFixed(1)},${Y(f).toFixed(1)}`).join(" ")}" fill="none" stroke="${cols[p]}" stroke-width="2"${p === "masher" ? ' stroke-dasharray="5 4"' : k.endsWith("/new") ? ' stroke-dasharray="2 3" stroke-opacity="0.8"' : ""}><title>${esc(k)}: deepest floor ${prev}</title></polyline>`);
    ends.push([Y(prev), X(g.M7.curve[g.M7.curve.length - 1][0] / 60000), k, prev, cols[p]]);
  }
  ends.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < ends.length; i++) if (ends[i][0] - ends[i - 1][0] < 13) ends[i][0] = ends[i - 1][0] + 13;
  for (const [y, x, k, f, c] of ends) s.push(`<text x="${(x + 6).toFixed(1)}" y="${(y + 4).toFixed(1)}" class="ax" fill="${c}">${esc(k)} (${f})</text>`);
  s.push("</svg>");
  return s.join("");
}

/** danger heat strip: one row per bot player, one cell per floor; brighter red = more of its tries ended in death */
function heatSvg(d, D) {
  const rows = D.all;
  if (!rows.length) return "";
  const L = 130, RH = 16, TP = 6, bw = (W - L - 8) / D.span, H = TP + rows.length * RH + 22;
  const s = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Deaths per try on each floor, one row per bot player">`];
  rows.forEach(([k, g], i) => {
    const y = TP + i * RH;
    s.push(`<text x="${L - 8}" y="${y + 12}" text-anchor="end" class="ax" fill="${INK}">${esc(k)}</text>`);
    for (let f = D.f0; f <= D.maxF; f++) {
      const r = g.M1?.hazard?.[f], x = L + (f - D.f0) * bw;
      if (!r || !r.attempts) continue;
      const h = r.deaths / r.attempts, thin = r.attempts < D.minA;
      const fill = thin ? GRID : h === 0 ? "#123b2f" : RED;
      s.push(`<rect x="${(x + 0.5).toFixed(1)}" y="${y + 1}" width="${Math.max(0.5, bw - 1).toFixed(1)}" height="${RH - 3}" fill="${fill}"${!thin && h > 0 ? ` fill-opacity="${(0.25 + 0.75 * h).toFixed(2)}"` : ""}${isBoss(f) ? ` stroke="${GOLD}" stroke-width="1"` : ""}><title>${esc(k)}, floor ${f}${isBoss(f) ? " (boss)" : ""}: ${r.deaths} deaths in ${r.attempts} tries${thin ? " (too few to say)" : ` (${pct(h)})${fewWord(r.attempts)}`}</title></rect>`);
    }
  });
  axisFloors(s, L, bw, TP + rows.length * RH + 14, D, true);
  s.push("</svg>");
  return s.join("");
}

const rarePlus = (r) => !["common", "uncommon"].includes(String(r || "").toLowerCase());
/** traces (signal-field-trace/1, plain JSON) -> { tension: {floor: {tries, clutch, died}}, timeline: {name, minutes, lanes} }. Pure, deterministic. */
export function traceDigest(traces) {
  const ts = (traces ?? []).filter((t) => t?.meta && Array.isArray(t.events));
  if (!ts.length) return null;
  const realT = ts.filter((t) => t.meta.persona !== "masher"), use = realT.length ? realT : ts;
  const tension = {};
  for (const t of use) {
    const nd = new Set();
    for (const e of t.events) {
      const k = `${e.run}:${e.floor}`;
      if (e.type === "floor-start") (tension[e.floor] ||= { tries: 0, clutch: 0, died: 0 }).tries++;
      else if (e.type === "near-death") nd.add(k);
      else if (e.type === "floor-clear" && nd.has(k) && tension[e.floor]) tension[e.floor].clutch++;
      else if (e.type === "death" && tension[e.floor]) tension[e.floor].died++;
    }
  }
  // one campaign as a timeline: careful/good if there is one, else the first good player, else the first
  const by = (p, sk) => ts.filter((t) => (!p || t.meta.persona === p) && (!sk || t.meta.skill === sk)).sort((a, b) => a.meta.seed - b.meta.seed)[0];
  const t = by("careful", "good") ?? by(null, "good") ?? by(null, null);
  const lanes = { floor: [], level: [], boss: [], clutch: [], first: [], gear: [], death: [] };
  let best = 0; const nd = new Set(); const m = (e) => Math.round(e.t / 600) / 100;
  for (const e of t.events) {
    const k = `${e.run}:${e.floor}`;
    if (e.type === "floor-start" && e.floor > best) { best = e.floor; if (best > 1) lanes.floor.push(m(e)); }
    else if (e.type === "level-up") lanes.level.push(m(e));
    else if (e.type === "boss-win") lanes.boss.push(m(e));
    else if (e.type === "near-death") nd.add(k);
    else if (e.type === "floor-clear" && nd.has(k)) lanes.clutch.push(m(e));
    else if (e.type === "first-seen") lanes.first.push(m(e));
    else if (e.type === "loot" && e.kind === "gear" && (e.isNew || rarePlus(e.rarity))) lanes.gear.push(m(e));
    else if (e.type === "death") lanes.death.push(m(e));
  }
  return { tension, timeline: { name: `${t.meta.persona}/${t.meta.skill}, seed ${t.meta.seed}`, minutes: Math.round((t.end?.t ?? 0) / 600) / 100, lanes } };
}

const LANES = [["floor", "new floor", MINT], ["level", "level-up", GOLD], ["boss", "boss beaten", "#ffffff"], ["clutch", "close call won", BLUE], ["first", "first sighting (enemy, item, boss, sector)", "#c99bff"], ["gear", "new or Rare+ gear", "#ffb37a"], ["death", "death", RED]];
function rhythmSvg(tl, minutesOver = null) {
  if (!tl || !tl.minutes) return "";
  const L = 190, RH = 24, TP = 6, H = TP + LANES.length * RH + 32, pw = W - L - 12;
  const mins = minutesOver ?? tl.minutes, step = mins > 120 ? 20 : mins > 40 ? 10 : 5, tmax = Math.max(step, Math.ceil(mins / step) * step);
  const X = (mm) => L + pw * mm / tmax;
  const s = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="One campaign as a timeline: level-ups, boss wins, close calls, new things and deaths over game-minutes">`];
  for (let mm = 0; mm <= tmax; mm += step) s.push(`<line x1="${X(mm).toFixed(1)}" x2="${X(mm).toFixed(1)}" y1="${TP}" y2="${TP + LANES.length * RH}" stroke="${GRID}"/><text x="${X(mm).toFixed(1)}" y="${TP + LANES.length * RH + 14}" text-anchor="middle" class="ax">${mm}</text>`);
  s.push(`<text x="${(L + pw / 2).toFixed(1)}" y="${H - 2}" text-anchor="middle" class="ax">game-minutes played</text>`);
  LANES.forEach(([k, name, col], i) => {
    const y = TP + i * RH, v = tl.lanes[k] ?? [];
    s.push(`<text x="${L - 8}" y="${y + 15}" text-anchor="end" class="ax" fill="${col}">${esc(name.split(" (")[0])} (${v.length})</text>`);
    s.push(`<path d="${v.map((mm) => `M${X(mm).toFixed(1)} ${y + 4}v${RH - 8}`).join("")}" stroke="${col}" stroke-width="1.4" stroke-opacity="${v.length > 300 ? 0.45 : 0.9}"><title>${esc(name)}: ${v.length} times</title></path>`);
  });
  s.push("</svg>");
  return s.join("");
}

function tensionSvg(dg, D) {
  if (!dg?.tension) return "";
  const H = 220, L = 46, B = 30, TP = 12, ph = H - B - TP, bw = (W - L - 8) / D.span;
  const s = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Close calls per 100 tries on each floor">`];
  for (const p of [0, 25, 50, 75, 100]) { const y = TP + ph * (1 - p / 100); s.push(`<line x1="${L}" x2="${W - 8}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${GRID}"/><text x="${L - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="ax">${p}</text>`); }
  for (let f = D.f0; f <= D.maxF; f++) {
    const r = dg.tension[f], x = L + (f - D.f0) * bw;
    if (!r || !r.tries) continue;
    if (r.tries < D.minA) { s.push(`<text x="${(x + bw / 2).toFixed(1)}" y="${(TP + ph - 4).toFixed(1)}" text-anchor="middle" class="ax">?<title>Floor ${f}: only ${r.tries} tries</title></text>`); continue; }
    const c = r.clutch / r.tries, dd = r.died / r.tries, op = r.tries < FEW ? ' fill-opacity="0.4"' : "";
    const hc = ph * c, hd = ph * dd;
    s.push(`<rect x="${(x + 1).toFixed(1)}" y="${(TP + ph - hc).toFixed(1)}" width="${Math.max(0.5, bw - 2).toFixed(1)}" height="${hc.toFixed(1)}" fill="${BLUE}"${op}><title>Floor ${f}: ${r.clutch} close calls won in ${r.tries} tries (${pct(c)})${fewWord(r.tries)}</title></rect>`);
    s.push(`<rect x="${(x + 1).toFixed(1)}" y="${(TP + ph - hc - hd).toFixed(1)}" width="${Math.max(0.5, bw - 2).toFixed(1)}" height="${hd.toFixed(1)}" fill="${RED}" fill-opacity="${r.tries < FEW ? 0.2 : 0.45}"><title>Floor ${f}: ${r.died} deaths in ${r.tries} tries (${pct(dd)})${fewWord(r.tries)}</title></rect>`);
  }
  axisFloors(s, L, bw, TP + ph + 15, D, true);
  s.push("</svg>");
  return s.join("");
}

/** one plain line: the game-design idea behind a chart, from the Field Test's own sources only */
const idea = (name, text) => `<p class="idea"><b>Idea behind it: ${esc(name)}.</b> ${text}</p>`;

/** 3-5 experiments to try, made from the findings. Ideas, not answers. */
function experiments(d, D) {
  const out = [], T = d.thresholds ?? {};
  const bosses = []; for (let f = 10; f <= D.maxF; f += 10) if (D.pool[f]?.a) bosses.push([f, D.pool[f].a, D.pool[f].d]);
  const wall = bosses.find(([, a, dd]) => a >= FEW && dd / a >= 0.5);
  if (wall) {
    const [f, a, dd] = wall, lo = f - 9, flows = []; for (let g = lo; g <= f; g++) if (D.feel[g]) flows.push(D.feel[g].anx);
    out.push([`The floor ${f} boss is a wall`, `It won ${dd} of ${a} fights (${pct(dd / a)})${fewTag(a)}.${flows.length ? ` On floors ${lo}-${f} up to ${pct(Math.max(...flows))} of tries looked "too hard".` : ""}`,
      `Make the floor ${f} boss a little weaker (for example 15% less health) and run compare.`, `deaths on floor ${f}; more "flow zone" on floors ${lo}-${f}; runs needed to beat it`, `fewer close boss wins; the floors after it may feel too easy`]);
  }
  const real = D.realE.length ? D.realE : D.all;
  const dr = real.map(([k, g]) => [k, g.M4?.longestDroughtMin, g.M4?.lateLevel]).filter(([, v]) => Number.isFinite(v)).sort((a, b) => b[1] - a[1])[0];
  if (dr && dr[1] >= (T.droughtMin ?? 10)) out.push([`Long waits for a level-up`, `${esc(dr[0])} went about ${fl(dr[1])} game-minutes with no level-up${dr[2] ? ` (levels reach about ${dr[2]})` : ""}. Part of that can be the built-in stall at the end of a campaign.`,
    `Make late levels need a bit less XP (a faster XP curve${dr[2] ? ` for levels near ${dr[2]}` : ""}) and run compare.`, `longest wait for a level-up; each level-up vs the one before stays near ${T.healthyLow ?? 1}x-${T.healthyHigh ?? 1.5}x`, `the hero may out-grow the floors (more "too easy"); a level-up may feel less special`]);
  const zr = real.map(([k, g]) => [k, g.M6?.share, g.M6?.deaths]).filter(([, v]) => Number.isFinite(v)).sort((a, b) => b[1] - a[1])[0];
  if (zr && zr[1] > (T.zeroRewardShare ?? 0.25)) out.push([`Deaths that give nothing back`, `For ${esc(zr[0])}, ${pct(zr[1])} of ${zr[2]} deaths gained nothing (no level, floor, gear or gold).`,
    `Let a death keep a little more (some XP, or more of the gold) and run compare.`, `deaths with nothing gained; runs in a row with no new floor`, `less tension: dying costs less, so close calls may matter less`]);
  const eq = real.map(([, g]) => g.M5?.equippedShare).filter(Number.isFinite);
  if (eq.length && Math.max(...eq) < 0.1) out.push([`Most gear is never worn`, `Only ${pctR(Math.min(...eq))} to ${pctR(Math.max(...eq))} of the gear found ever got equipped.`,
    `Give fewer drops that are more often an upgrade (or a clear "better than yours" mark) and run compare.`, `gear that ever got worn`, `rewards per game-minute go down; long stretches with nothing new may grow`]);
  const easy = (d.warnings ?? []).filter((w) => w.id === "M2" && /too easy/.test(w.text) && w.persona !== "masher").sort((a, b) => (b.last - b.floor) - (a.last - a.floor))[0];
  if (easy) out.push([`Floors ${easy.floor}-${easy.last} may feel too easy`, `${esc(easy.persona)}/${esc(easy.skill)}: most tries there were quick and nearly untouched.`,
    `Add a few more or tougher enemies on floors ${easy.floor}-${easy.last} and run compare.`, `more "flow zone" on floors ${easy.floor}-${easy.last}`, `more deaths there; slower start for new players`]);
  if (d.overview?.M10?.masherBeatsCareful) out.push([`Mashing beats careful play`, `The masher reached floor ${fl(d.overview.M10.masher)}, careful play floor ${fl(d.overview.M10.careful)}.`,
    `Make guarding or dodging pay off more (or mashing cost more) and run compare.`, `careful player goes deeper than the masher`, `the game may get harder for new players`]);
  return out.slice(0, 5);
}
function nextSection(d, D, A) {
  const ex = experiments(d, D);
  A(`<h2>What to test next</h2><p>Ideas to try, <b>not answers</b>. Each one comes from a finding above. Change one thing, then run <span class="mono">node playtest/playtest.mjs compare</span> and look at the measure that should get better, and the one that could get worse.</p>`);
  if (!ex.length) { A(`<p class="dim">Nothing in this run points at an obvious experiment. Try your own idea and compare.</p>`); return; }
  ex.forEach(([h, why, tryIt, better, worse], i) => A(`<div class="card g"><h3>${i + 1}. ${h}</h3>${why}<br><b>Try:</b> ${esc(tryIt)}<br><span class="up">Should get better:</span> ${esc(better)}<br><span class="down">Could get worse:</span> ${esc(worse)}</div>`));
}

// ---------- page pieces ----------
const CSS = `*{box-sizing:border-box}
body{margin:0;background:${BG};color:${INK};font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1040px;margin:0 auto;padding:28px 20px 60px}
h1,h2,h3,.mono,th,summary{font-family:ui-monospace,"Cascadia Mono",Consolas,Menlo,monospace}
h1{color:${MINT};font-size:30px;margin:0 0 4px;letter-spacing:1px}
h2{color:${GOLD};font-size:19px;margin:44px 0 6px;letter-spacing:1px;text-transform:uppercase;border-bottom:1px solid ${GRID};padding-bottom:6px}
h3{color:${MINT};font-size:15px;margin:0 0 4px}
p{margin:8px 0} .dim{color:${DIM}} .small{font-size:13.5px} b{color:#fff}
a{color:${MINT};word-break:break-all}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:18px 0}
.tile{border:1px solid ${GRID};border-radius:8px;padding:12px 14px;background:#0a1210}
.tile .n{font:700 26px ui-monospace,Consolas,monospace;color:${MINT}} .tile .n.g{color:${GOLD}} .tile .n.r{color:${RED}}
.tile .l{font-size:13.5px;color:${DIM}}
.card{border:1px solid ${GRID};border-left:3px solid ${MINT};border-radius:6px;padding:12px 16px;margin:10px 0;background:#0a1210}
.card.q{border-left-color:${RED}} .card.g{border-left-color:${GOLD}} .card.b{border-left-color:${BLUE}}
.fig{border:1px solid ${GRID};border-radius:8px;padding:12px;background:#08100e;margin:12px 0;overflow-x:auto}
svg{display:block;width:100%;min-width:640px;height:auto}
.ax{font:11px ui-monospace,Consolas,monospace;fill:${DIM}}
.key{font-size:13.5px;color:${DIM};margin:6px 2px 0} .sw{display:inline-block;width:11px;height:11px;border-radius:2px;margin:0 5px 0 12px;vertical-align:-1px}
table{border-collapse:collapse;width:100%;font-size:14.5px} .tw{overflow-x:auto}
th{text-align:left;color:${DIM};font-size:12.5px;font-weight:600;padding:7px 10px;border-bottom:1px solid ${GRID};white-space:nowrap}
td{padding:7px 10px;border-bottom:1px solid ${GRID};white-space:nowrap} td.r,th.r{text-align:right;font-variant-numeric:tabular-nums}
.few{font:600 11px ui-monospace,Consolas,monospace;color:${BG};background:${DIM};border-radius:3px;padding:0 4px;white-space:nowrap}
.up{color:${MINT};font-weight:700} .down{color:${RED};font-weight:700} .same{color:${DIM}} .moved{color:${BLUE}}
details{border:1px solid ${GRID};border-radius:6px;padding:8px 14px;background:#0a1210;margin:10px 0}
summary{cursor:pointer;color:${GOLD}} details li{margin:6px 0;font-size:14.5px}
.big{font:700 20px ui-monospace,Consolas,monospace;color:${GOLD};border:1px solid ${GOLD};border-radius:8px;padding:16px;margin:40px 0 0;text-align:center}
ol li{margin:9px 0}
h3.sub{color:${MINT};font-size:16px;margin:26px 0 4px}
.idea{font-size:13.5px;color:${DIM};border-left:2px solid ${GOLD};padding:2px 0 2px 10px;margin:10px 0} .idea b{color:${GOLD}}`;
const page = (title, body) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
${CSS}
</style></head><body><main>
${body}
<div class="big">Bots can't feel fun; you and your friends judge that.</div>
</main></body></html>
`;

function titleOf(d, o) {
  const area = o.area && o.area !== "whole-game" ? o.area : null;
  return area ? `THE SIGNAL BELOW - FIELD TRIP ${area.toUpperCase()}` : "THE SIGNAL BELOW - FIELD TEST";
}

function summary(d, D, A) {
  const O = d.overview ?? {}, meta = d.meta ?? {};
  const pool = D.pool, real = D.realE;
  const cg = d.groups?.["careful/good"] ?? real.find(([k]) => k.endsWith("/good"))?.[1] ?? D.all[0]?.[1];
  const cgName = d.groups?.["careful/good"] ? "careful/good" : (real.find(([k]) => k.endsWith("/good"))?.[0] ?? D.all[0]?.[0]);
  const deepest = Math.max(0, ...D.all.map(([, g]) => g.furthest?.max ?? 0));
  const broken = (meta.broken || []).length;
  A(`<div class="tiles">
<div class="tile"><div class="n">${num(O.campaigns)}</div><div class="l">campaigns played${broken ? "" : ", 0 crashed"}</div></div>
${broken ? `<div class="tile"><div class="n r">${broken}</div><div class="l">campaigns BROKEN (crashed or no diary came back)</div></div>` : ""}
<div class="tile"><div class="n">${num(O.runs)}</div><div class="l">runs (DEPLOY to death or extract)</div></div>
<div class="tile"><div class="n">${fl(O.gameHours)} h</div><div class="l">of game time</div></div>
<div class="tile"><div class="n g">${O.newFurthest == null ? "-" : `floor ${Math.round(O.newFurthest)}`} / ${O.goodFurthest == null ? "-" : `floor ${Math.round(O.goodFurthest)}`}</div><div class="l">how deep a new / a good bot player got (middle value)</div></div>
<div class="tile"><div class="n g">${num(O.wins)}</div><div class="l">campaigns that beat floor 100</div></div>
</div>`);
  if ((meta.notRun || []).length) A(`<p class="small dim">Not run this time: ${esc(meta.notRun.join("; "))}.</p>`);
  if (broken) A(`<div class="card q"><b>BROKEN:</b> ${(meta.broken || []).map((b) => esc(`${b.name}: ${b.error}`)).join("<br>")}</div>`);

  A("<h2>In plain words</h2>");
  let n = 0;
  const card = (h, body) => A(`<div class="card"><h3>${++n}. ${h}</h3>${body}</div>`);
  // bosses: the first boss that stopped the bots most of the time (with enough tries to say)
  const bosses = []; for (let f = 10; f <= D.maxF; f += 10) if (pool[f]?.a) bosses.push([f, pool[f].a, pool[f].d]);
  if (bosses.length) {
    const wall = bosses.find(([, a, dd]) => a >= FEW && dd / a >= 0.5);
    const before = bosses.filter(([f]) => !wall || f < wall[0]);
    const ba = before.reduce((s, x) => s + x[1], 0), bd = before.reduce((s, x) => s + x[2], 0);
    card(wall ? `The floor ${wall[0]} boss is the first real wall` : "No boss stopped the bots most of the time",
      `${before.length ? `The bosses ${wall ? "before it" : `on floors ${before[0][0]} to ${before[before.length - 1][0]}`} killed the bots ${bd} times in ${ba} tries (${pct(ba ? bd / ba : null)}).${fewTag(ba)} ` : ""}${wall ? `The floor ${wall[0]} boss killed them ${wall[2]} times in ${wall[1]} tries (${pct(wall[2] / wall[1])}). ` : ""}The deepest any bot got was floor ${deepest}.`);
  }
  const M10 = O.M10;
  if (M10) card(M10.masherBeatsCareful ? "Button-mashing went deeper than careful play" : "Playing carefully pays off",
    `The careful good bot reached floor ${fl(M10.careful)}. The button-masher (same skill numbers, just swings non-stop) reached floor ${fl(M10.masher)}. ${M10.masherBeatsCareful ? "That is a warning sign: skill may not be paying off." : "If mashing had gone deeper, that would be a warning sign; it did not."}`);
  if (cg?.M4) card("Level-up rhythm", `${cg.M4.earlyMinutes != null ? `Early levels take about ${fl(cg.M4.earlyMinutes)} game-minutes each for ${esc(cgName)}.` : `For ${esc(cgName)}:`}${cg.M4.lateMinutes != null ? ` Around level ${cg.M4.lateLevel} it is about ${fl(cg.M4.lateMinutes)} minutes each.` : ""} The longest wait with no level-up was about ${fl(cg.M4.longestDroughtMin)} minutes (${cg.M4.count} level-ups seen).`);
  const eq = real.map(([, g]) => g.M5?.equippedShare).filter(Number.isFinite), gear = real.reduce((s, [, g]) => s + (g.M5?.gearFound ?? 0), 0);
  const inrun = real.map(([, g]) => g.M8?.inRun).filter(Number.isFinite);
  if (eq.length) card("Gear found vs gear worn", `The bots picked up ${num(gear)} pieces of gear. Of that, ${pctR(Math.min(...eq))} to ${pctR(Math.max(...eq))} was ever equipped (the bots press EQUIP BEST in town).${inrun.length ? ` About ${pctR(Math.min(...inrun))} to ${pctR(Math.max(...inrun))} of the hero's power was gained inside a run; the rest was already there at DEPLOY.` : ""} A measurement, not a problem by itself.`);
  const clutch = D.all.reduce((s, [, g]) => s + (g.highlights ?? []).filter((h) => h.kind === "clutch").reduce((a, h) => a + h.n, 0), 0);
  const closeb = D.all.reduce((s, [, g]) => s + (g.highlights ?? []).filter((h) => h.kind === "close-boss").reduce((a, h) => a + h.n, 0), 0);
  if (clutch || closeb) card("Close calls", `${num(clutch)} times a hero dropped under ${d.thresholds?.anxietyHp ?? 15}% health and still cleared the floor, and ${num(closeb)} boss${closeb === 1 ? " was" : "es were"} beaten with under a quarter of health left.${cg?.M9 ? ` ${esc(cgName)} had about ${fl(cg.M9.clutchPerHour)} of these per game-hour.` : ""}`);
  return { clutch, closeb };
}

function dangerSection(d, D, A) {
  A(`<h2>How dangerous is it?</h2>
<p>Each bar is one floor: how many tries out of 100 ended in death (the real bot players added together${D.realE.length < D.all.length ? "; the masher is left out" : ""}). Gold bars are bosses. Pale dashed bars rest on fewer than ${FEW} tries. Hover a bar for the exact count.</p>
<div class="fig">${dangerSvg(D)}<div class="key"><span class="sw" style="background:${MINT}"></span>normal floor<span class="sw" style="background:${GOLD}"></span>boss floor<span class="sw" style="background:${MINT};opacity:.4"></span>few tries (under ${FEW}) &nbsp; ? = fewer than ${D.minA} tries, too few to say &nbsp; <span style="color:${BLUE}">x</span> = bots got stuck there (a bot problem)</div></div>
${idea("challenge curve and danger spikes", "Death chance per floor, measured from simulated play, shows where the game gets harder and where it jumps suddenly (Isaksen 2018; Politowski 2023).")}
<h3 class="sub">Each bot player, floor by floor</h3><p>One row per bot player. Brighter red = more of its tries on that floor ended in death; dark green = tried and never died; gold outline = boss floor. Empty = never got there.</p>
<div class="fig">${heatSvg(d, D)}</div>`);
  const hard = Object.entries(D.pool).filter(([f, r]) => !isBoss(+f) && r.a >= 20).map(([f, r]) => [r.d / r.a, +f, r.a, r.d]).sort((a, b) => b[0] - a[0] || a[1] - b[1])[0];
  A(`<p class="small dim">${hard ? `The deadliest normal floor with at least 20 tries was floor ${hard[1]}: ${hard[3]} deaths in ${hard[2]} tries (${pct(hard[0])}).` : ""} Deep floors have few tries, so read the right-hand end with care.</p>`);
  const rows = [];
  for (let f = 10; f <= D.maxF; f += 10) {
    const { a, d: dd } = D.pool[f]; if (!a) continue;
    const tries = D.realE.map(([, g]) => g.M11?.runsToBeatBoss?.[f]).filter((x) => x != null);
    rows.push(`<tr><td>floor ${f}</td><td class="r">${a}${fewTag(a)}</td><td class="r">${dd}</td><td class="r">${pct(dd / a)}</td><td>${tries.length} of ${D.realE.length || D.all.length} player types</td><td>${!tries.length ? "-" : Math.min(...tries) === Math.max(...tries) ? fl(tries[0]) : `${fl(Math.min(...tries))} to ${fl(Math.max(...tries))}`}</td></tr>`);
  }
  if (rows.length) A(`${idea("clear goals", "A boss every 10 floors gives the next thing to aim for; clear goals are one of the conditions for flow (Csikszentmihalyi, via Chen).")}<div class="tw"><table><tr><th>Boss floor</th><th class="r">tries</th><th class="r">deaths</th><th class="r">deaths (share)</th><th>beaten by</th><th>runs needed to beat it</th></tr>${rows.join("")}</table></div>`);
}

function flowSection(d, D, A) {
  const T = d.thresholds ?? {};
  A(`<h2>Is the flow too hard or too easy?</h2>
<p><b>Top:</b> how strong the hero is against that floor: how many hits the hero can take for every hit needed to kill an enemy (middle value across players). Above the dashed line the hero out-lasts the enemies; below it, the enemies win the trade. Each dot is coloured by what most tries on that floor looked like (red too hard, green flow, grey too easy); gold ring = boss.</p>
<p><b>Bottom:</b> every try sorted into one of three boxes. <b style="color:${RED}">Too hard</b>: the hero died or dropped under ${T.anxietyHp ?? 15}% health. <b style="color:${DIM}">Too easy</b>: never under ${T.boredomHp ?? 90}% health and cleared faster than most floors. <b style="color:${MINT}">Flow zone</b>: everything in between. These cut-offs are our own choices.</p>
<div class="fig">${flowSvg(D)}<div class="key"><span class="sw" style="background:${INK}"></span>hero power vs challenge (dots)<span class="sw" style="background:${RED}"></span>might feel too hard<span class="sw" style="background:${MINT}"></span>flow zone<span class="sw" style="background:${DIM}"></span>might feel too easy &nbsp; pale = few tries &nbsp; gold numbers = boss floors</div></div>
${idea("challenge-skill balance (the flow channel)", "A challenge matched to the player's skill keeps them in; too hard feels stressful (anxiety), too easy feels flat (boredom). Flow (Csikszentmihalyi, via Jenova Chen's Flow in Games); Game Developer, \"The flow applied to game design\".")}`);
}

function levelSection(d, A) {
  const rows = ordered(d).filter(([, g]) => g.M4);
  if (!rows.length) return;
  A(`<h2>What's the rhythm?</h2><p>Level-ups, rewards, new things and close calls: how often something good (or scary) happens.</p>
<h3 class="sub">Level-ups</h3><p>How long one level-up takes, in game-minutes: early levels, late levels and the longest wait with none. Hover a bar for the numbers.</p>
<div class="fig">${levelSvg(d)}<div class="key"><span class="sw" style="background:${MINT}"></span>early levels (1-5), each<span class="sw" style="background:${GOLD}"></span>late levels, each<span class="sw" style="background:${RED}"></span>longest wait</div></div>
<div class="tw"><table><tr><th>Player</th><th class="r">level-ups seen</th><th class="r">early levels</th><th class="r">late levels</th><th class="r">each one vs the one before</th><th class="r">longest wait</th></tr>`);
  for (const [k, g] of rows) {
    const m = g.M4;
    A(`<tr><td>${esc(k)}</td><td class="r">${m.count}${m.count < FEW ? ` <span class="few">few</span>` : ""}</td><td class="r">${fl(m.earlyMinutes)} min</td><td class="r">${m.lateMinutes != null ? `${fl(m.lateMinutes)} min (near lv ${m.lateLevel})` : "-"}</td><td class="r">${m.medianRatio == null ? "-" : `${fl(m.medianRatio)}x`}</td><td class="r">${fl(m.longestDroughtMin)} min</td></tr>`);
  }
  const rs = rows.map(([, g]) => g.M4.medianRatio).filter(Number.isFinite), T = d.thresholds ?? {};
  A(`</table></div>${idea("advancement pacing", `Each new level should take a little longer than the last (here a smooth climb is ${T.healthyLow ?? 1}x to ${T.healthyHigh ?? 1.5}x per level; Game Balance Concepts, Level 7).${rs.length ? ` The middle step here is ${fl(Math.min(...rs))}x to ${fl(Math.max(...rs))}x.` : ""} a327ex calls XP a "fixed interval" reward, the steady drumbeat under everything else.`)}`);
}

function momentumSection(d, D, A) {
  const svg = curveSvg(d, D);
  const mode = d.meta?.mode ?? "full";
  A(`<h2>Progress over time?</h2><p>Deepest floor reached as game time goes by, one line per bot player (its first campaign; dotted = new player, dashed = masher). Steep = fast progress. Long flat parts are where a player keeps playing without getting anywhere new.</p>
${svg ? `<div class="fig">${svg}</div>` : `<p class="dim">No progress curve in this run.</p>`}
<div class="card b"><b>Built-in stalls:</b> a campaign stops by itself after ${PLATEAU_RUNS} runs in a row with nothing new (no new floor, no level-up, no new item), or after ${BUDGET[mode] ?? BUDGET.full} runs. So every campaign that does not win ends in a flat part on purpose. The flat end of each line shows <i>where</i> the bots hit their limit, more than <i>whether</i> a player would.</div>
${idea("momentum", "Progress over time should curve smoothly and steadily upward (Chris Crawford, quoted in Wikipedia: Dynamic game difficulty balancing). Long flat parts are where momentum is lost.")}`);
}

function rhythmExtra(d, D, o, A) {
  const dg = o.digest;
  if (!dg) return;
  const tl = dg.timeline, rpm = median(D.all.map(([, g]) => g.M5?.perMinute).filter(Number.isFinite));
  if (tl?.minutes) A(`<h3 class="sub">One campaign as a timeline</h3><p>Every tick is one moment in one campaign (${esc(tl.name)}, ${f1(tl.minutes)} game-minutes). Gaps in a row = a long stretch without that kind of moment.${rpm != null ? ` Across all players: about ${f1(rpm)} rewards per game-minute (middle value).` : ""}</p>
<div class="fig">${rhythmSvg(tl)}</div>
${idea("reward pacing", "Mix steady rewards (XP, level-ups) with event rewards (bosses, new things, good drops) so something keeps happening (a327ex, Roguelite Design Analysis), and check that the rewards actually matter (de Mesentier Silva, AAAI).")}`);
  const t = tensionSvg(dg, D);
  if (t) A(`<h3 class="sub">Close calls per floor (tension)</h3><p>Out of 100 tries on each floor: <b style="color:${BLUE}">blue</b> = the hero dropped under ${d.thresholds?.anxietyHp ?? 15}% health and still cleared the floor; <b style="color:${RED}">red</b> = died. Real bot players added together${D.realE.length < D.all.length ? " (masher left out)" : ""}; pale = few tries.</p>
<div class="fig">${t}</div>
${idea("near-miss tension", "Close calls counted from simulated play (Isaksen 2018); a hard fight you only just win sits at the top of the flow zone (Flow, via Chen). Some is exciting; red without blue may just feel unfair.")}`);
}

/** how many tries (or campaigns, deaths, level-ups) a warning rests on, from the group that shows the numbers */
function restsOn(w, g) {
  if (!g) return "";
  if (w.floor != null) {
    const last = w.last ?? w.floor; let a = 0;
    for (let f = w.floor; f <= last; f++) a += g.M1?.hazard?.[f]?.attempts ?? 0;
    return `rests on ${a} tries on ${last > w.floor ? `floors ${w.floor}-${last}` : `floor ${w.floor}`}${fewTag(a)}`;
  }
  if (w.id === "M6") return `rests on ${g.M6?.deaths ?? 0} deaths in ${g.campaigns} campaign${g.campaigns === 1 ? "" : "s"}${fewTag(g.M6?.deaths ?? 0)}`;
  if (w.id === "M4") return `rests on ${g.M4?.count ?? 0} level-ups in ${g.campaigns} campaign${g.campaigns === 1 ? "" : "s"}`;
  return `rests on ${g.campaigns} campaign${g.campaigns === 1 ? "" : "s"} (${num(g.runs)} runs)`;
}

function quitSection(d, D, A) {
  const buckets = new Map();
  for (const w of d.warnings ?? []) {
    if (w.info || w.id === "M1" || w.id === "M8") continue;
    const k = `${w.id}|${w.floor ?? ""}|${w.floor == null ? String(w.text).replace(/[\d.]+/g, "#") : ""}`;
    const b = buckets.get(k) ?? { who: new Set(), w, often: -1 };
    b.who.add(`${w.persona}/${w.skill}`);
    let sc = w.often != null ? w.often : parseFloat((String(w.text).match(/[\d.]+/) || ["0"])[0]) || 0;
    if (w.persona === "masher") sc = -0.5;
    if (sc > b.often) { b.often = sc; b.w = w; }
    buckets.set(k, b);
  }
  const rows = [...buckets.values()].sort((a, b) => b.who.size - a.who.size || String(a.w.id).localeCompare(String(b.w.id))).slice(0, 6);
  A(`<h2>Moments a player might quit</h2><p>Sorted by how many of the ${D.all.length} bot players ran into it.</p>${idea("lost momentum and empty losses", "Stalls break the steady climb (Crawford). A death that gives nothing back can feel like a pure loss, so players are more likely to quit there (GameDesignerX, a rule of thumb, not research).")}`);
  if (!rows.length) A(`<p class="dim">Nothing stood out.</p>`);
  for (const { w, who } of rows) {
    const g = d.groups?.[`${w.persona}/${w.skill}`];
    A(`<div class="card q">${esc(w.text)}<div class="small dim">Seen by ${who.size} of ${D.all.length} bot players (numbers shown: ${esc(w.persona)}/${esc(w.skill)}, the highest; ${restsOn(w, g)}). Why it matters: ${esc(cite(w.source))}.${w.id === "M7" ? ` Partly built in: campaigns stop after ${PLATEAU_RUNS} runs with nothing new.` : ""}</div></div>`);
  }
}

function greatSection(d, D, A, t) {
  const bosswins = {};
  for (const [, g] of D.all) for (const h of g.highlights ?? []) if (h.kind === "boss-win") bosswins[h.floor] = (bosswins[h.floor] || 0) + h.n;
  const rpm = median(D.all.map(([, g]) => g.M5?.perMinute).filter(Number.isFinite));
  const gaps = D.real.map((g) => g.M5?.longestGapMin).filter(Number.isFinite);
  A("<h2>Where it might feel great</h2>");
  if (t.clutch) A(`<div class="card g"><b>${num(t.clutch)} clutch clears.</b> The hero nearly died, then won the floor. <span class="small dim">(Isaksen 2018: counted from simulated play, like the death chances.)</span></div>`);
  if (t.closeb) A(`<div class="card g"><b>${num(t.closeb)} boss wins with under a quarter of health left.</b> <span class="small dim">(Flow, Chen: a hard fight you just win sits at the top of the flow zone.)</span></div>`);
  const bw = Object.entries(bosswins).sort((a, b) => a[0] - b[0]);
  if (bw.length) A(`<div class="card g"><b>Bosses beaten:</b> ${bw.map(([f, n]) => `floor ${f}: ${n} time${n === 1 ? "" : "s"}${n < FEW ? " (few)" : ""}`).join(", ")}. <span class="small dim">(Counted from boss-win events.)</span></div>`);
  if (rpm != null) A(`<div class="card g"><b>About ${f1(rpm)} rewards per game-minute</b> (gear, chests, first sightings, level-ups; middle value across players)${gaps.length ? `, and the longest stretch with nothing new at all was about ${fl(Math.max(...gaps))} game-minutes` : ""}. <span class="small dim">(a327ex: mix steady rewards with event rewards; de Mesentier Silva: check that rewards actually matter.)</span></div>`);
  if (!t.clutch && !t.closeb && !bw.length && rpm == null) A(`<p class="dim">Nothing stood out.</p>`);
}

function playersSection(d, A) {
  A(`<h2>The bot players</h2><p>Each player type plays as a "new" and a "good" player: "new" reacts slower, aims worse and presses fewer buttons per second. Those skill numbers are our own assumptions.</p>
<div class="tw"><table><tr><th>Player</th><th class="r">campaigns</th><th class="r">deepest floor</th><th class="r">runs</th><th class="r">game-min</th><th class="r">deaths with nothing gained</th><th class="r">runs in a row, no new floor</th><th class="r">close calls / hour</th><th class="r">warnings</th><th>how the campaigns ended</th></tr>`);
  for (const [k, g] of ordered(d)) {
    const ends = Object.entries(g.M11?.endReasons ?? {}).map(([r, n]) => `${r} x${n}`).join(", ");
    const nw = (d.warnings ?? []).filter((w) => `${w.persona}/${w.skill}` === k).length;
    A(`<tr><td>${esc(k)}</td><td class="r">${g.campaigns}</td><td class="r">${fl(g.furthest?.median)}</td><td class="r">${num(g.runs)}</td><td class="r">${fl(g.gameMinutes)}</td><td class="r">${g.M6?.share == null ? "-" : `${pctR(g.M6.share)} of ${g.M6.deaths}`}</td><td class="r">${fl(g.M7?.plateauRuns)}</td><td class="r">${fl(g.M9?.clutchPerHour)}</td><td class="r">${nw}</td><td>${esc(ends)}</td></tr>`);
  }
  A(`</table></div><p class="small dim">Why a few player types: Holmgard, Green, Liapis and Togelius 2018: a handful of archetype players, picked by designer intuition, covers much of how people play. Why a masher: Politowski 2023: if a mindless bot does better than a thoughtful one, balance is off. "plateau" = ${PLATEAU_RUNS} runs in a row with nothing new; "max-runs" = hit the run budget.</p>`);
}

function warningsSection(d, A) {
  const ws = d.warnings ?? [];
  A(`<h2>All warnings</h2><details><summary>Show all ${ws.length} warnings (hints only)</summary><ul>`);
  for (const w of ws) A(`<li><span class="mono dim">[${esc(w.id)}] ${esc(w.persona)}/${esc(w.skill)}</span> ${esc(w.text)} <span class="small dim">(${esc(cite(w.source))}${w.info ? ", info only" : ""})</span></li>`);
  A("</ul></details>");
}

function mineSection(o, A) {
  const mine = o.playtest;
  if (!mine) return;
  A("<h2>Your measures</h2>");
  if (mine.error) { A(`<div class="card q">Your measures did not run: ${esc(mine.error)}</div>`); return; }
  for (const b of mine.broken ?? []) A(`<div class="card q"><b>BROKEN:</b> ${esc(b.file)} - ${esc(b.reason)}</div>`);
  for (const m of mine.measures ?? []) {
    A(`<div class="card"><h3>${esc(m.title)} <span class="dim">[${esc(m.name)}]</span></h3><div class="tw"><table>`);
    for (const g of m.groups ?? []) A(`<tr><td>${esc(g.group)}</td><td>${esc(g.show)}${(g.warnings ?? []).map((w) => `<br><span style="color:${RED}">! ${esc(w)}</span>`).join("")}</td></tr>`);
    A(`</table></div><p class="small dim">why: ${esc(m.why)}</p></div>`);
  }
}

function limitsSection(d, D, A) {
  const stuckT = D.all.reduce((s, [, g]) => s + (g.stuckAttempts ?? 0), 0), attT = D.all.reduce((s, [, g]) => s + (g.attempts ?? 0), 0);
  const sf = Object.keys(D.stuck).map(Number);
  A(`<h2>What this test cannot tell you</h2><ul>
<li>Bots do not see art, hear sound, read lore or feel anything. They only measure what happened.</li>
<li>The bots got stuck on ${stuckT} of ${num(attT)} floor tries (${pct(attT ? stuckT / attT : 0)})${sf.length ? `, between floors ${Math.min(...sf)} and ${Math.max(...sf)}` : ""}. Those tries are left out of the death counts. A stuck bot is a bot problem.</li>
<li>Numbers that rest on fewer than ${FEW} tries are marked <span class="few">few tries</span>: one lucky or unlucky try can swing them a lot. Deep floors usually have few tries (${num(d.overview?.seeds)} seed${d.overview?.seeds === 1 ? "" : "s"} this time).</li>
<li>The training room is skipped. The hard / easy cut-offs and the bots' skill numbers are our choices, not facts about players.</li>
<li>The same seed gives the same report every time, so you can change one thing and run it again to see what moved.</li>
</ul>`);
}

function sourcesSection(d, A) {
  const src = d.sources ?? {};
  A("<h2>Sources</h2><p>Each measurement follows an idea from one of these. Links open the original.</p><ol>");
  for (const [k, links] of Object.entries(SOURCES)) {
    A(`<li>${esc(src[k] ?? k)}${links.map(([u, used]) => `<br><a href="${esc(u)}">${esc(u)}</a><br><span class="small dim">Used for: ${esc(used)}</span>`).join("")}</li>`);
  }
  A("</ol>");
}

/** field.json -> one HTML page. opts: { area, source (words), playtest (YOUR MEASURES json or null), digest (traceDigest(traces) or null) } */
export function renderFieldHtml(d, opts = {}) {
  const D = digest(d), P = [], A = (x) => P.push(x);
  const meta = d.meta ?? {}, O = d.overview ?? {};
  A(`<h1>${esc(titleOf(d, opts))}</h1>
<p class="dim mono small">Bots played the game from ${opts.area && opts.area !== "whole-game" ? "the start of this field trip" : "a brand-new save"}, over and over. ${esc(meta.mode ?? "full")} mode, ${num(O.seeds)} seed${O.seeds === 1 ? "" : "s"}${opts.source ? `, on ${esc(opts.source)}` : ""}. Game code not changed.</p>
<p>Each bot player type plays whole campaigns: die, go back to town, upgrade, deploy again. Everything below is counted from what happened in those games. These are <b>hints</b>, not verdicts.</p>`);
  const t = summary(d, D, A);
  dangerSection(d, D, A);
  flowSection(d, D, A);
  momentumSection(d, D, A);
  levelSection(d, A);
  rhythmExtra(d, D, opts, A);
  quitSection(d, D, A);
  greatSection(d, D, A, t);
  nextSection(d, D, A);
  playersSection(d, A);
  mineSection(opts, A);
  warningsSection(d, A);
  limitsSection(d, D, A);
  sourcesSection(d, A);
  return page(titleOf(d, opts).replace("THE SIGNAL BELOW", "The Signal Below"), P.join("\n"));
}

// ---------- compare: before vs after ----------
const groupsMed = (d, fn) => median(ordered(d).filter(([k]) => !k.startsWith("masher/")).map(([, g]) => fn(g)).filter(Number.isFinite));
function hardestShare(d) { const D = digest(d); let best = null; for (const [f, r] of Object.entries(D.pool)) if (!isBoss(+f) && r.a >= 20) { const h = r.d / r.a; if (best == null || h > best) best = h; } return best; }
/** [label, get(d), better: +1 higher is better, -1 lower is better, 0 neither, "band" = closer to the healthy band, format] */
const MEASURES = [
  ["How deep a good player gets (middle value)", (d) => d.overview?.goodFurthest, +1, (x) => `floor ${fl(x)}`],
  ["How deep a new player gets (middle value)", (d) => d.overview?.newFurthest, +1, (x) => `floor ${fl(x)}`],
  ["Campaigns that beat floor 100", (d) => d.overview?.wins, +1, num],
  ["Runs played", (d) => d.overview?.runs, 0, num],
  ["Game hours played", (d) => d.overview?.gameHours, 0, (x) => `${fl(x)} h`],
  ["Deadliest normal floor (deaths, 20+ tries)", hardestShare, -1, pct],
  ["Each level-up vs the one before", (d) => groupsMed(d, (g) => g.M4?.medianRatio), "band", (x) => `${fl(Math.round(x * 100) / 100)}x`],
  ["Longest wait for a level-up", (d) => groupsMed(d, (g) => g.M4?.longestDroughtMin), -1, (x) => `${fl(x)} min`],
  ["Longest stretch with nothing new", (d) => groupsMed(d, (g) => g.M5?.longestGapMin), -1, (x) => `${fl(x)} min`],
  ["Rewards per game-minute", (d) => groupsMed(d, (g) => g.M5?.perMinute), +1, f1],
  ["Game-minutes to reach floor 10", (d) => groupsMed(d, (g) => g.M11?.minutesToFloor?.[10]?.minutes), 0, (x) => `${fl(x)} min`],
  ["Close calls per game-hour", (d) => groupsMed(d, (g) => g.M9?.clutchPerHour), +1, f1],
  ["Deaths with nothing gained", (d) => groupsMed(d, (g) => g.M6?.share), -1, pct],
  ["Gear that ever got worn", (d) => groupsMed(d, (g) => g.M5?.equippedShare), +1, pctR],
  ["Runs in a row with no new floor", (d) => groupsMed(d, (g) => g.M7?.plateauRuns), -1, fl],
  ["Warnings", (d) => (d.warnings ?? []).length, -1, num],
  ["Floor tries where a bot got stuck (bot problem)", (d) => d.overview?.stuckShare, -1, pct],
];
function arrow(a, b, better, d) {
  if (a == null || b == null || !Number.isFinite(+a) || !Number.isFinite(+b)) return `<span class="same">-</span>`;
  if (+a === +b) return `<span class="same">= same</span>`;
  let good;
  if (better === "band") { const T = d?.thresholds ?? {}, lo = T.healthyLow ?? 1, hi = T.healthyHigh ?? 1.5, dist = (x) => (x < lo ? lo - x : x > hi ? x - hi : 0); if (dist(a) === dist(b)) return `<span class="moved">~ moved, both ${dist(a) ? "outside" : "inside"} the smooth range</span>`; good = dist(b) < dist(a); }
  else if (!better) return `<span class="moved">${+b > +a ? "&#9650;" : "&#9660;"} moved (neither better nor worse)</span>`;
  else good = better > 0 ? +b > +a : +b < +a;
  return good ? `<span class="up">${+b > +a ? "&#9650;" : "&#9660;"} better</span>` : `<span class="down">${+b > +a ? "&#9650;" : "&#9660;"} worse</span>`;
}

function measuresTable(before, after, bn, an, A, head = "") {
  A(`${head}<div class="tw"><table><tr><th>Measure</th><th class="r">before (${esc(bn)})</th><th class="r">after (${esc(an)})</th><th>change</th></tr>`);
  for (const [label, get, better, fmt] of MEASURES) {
    const a = get(before), b = get(after);
    A(`<tr><td>${esc(label)}</td><td class="r">${a == null ? "-" : fmt(a)}</td><td class="r">${b == null ? "-" : fmt(b)}</td><td>${arrow(a, b, better, after)}</td></tr>`);
  }
  A("</table></div>");
}

/** before/after field.json -> one HTML page. o: { before: "main", after: "your files now", mode } */
export function renderCompareHtml(before, after, o = {}) {
  const bn = o.before ?? "before", an = o.after ?? "after";
  const P = [], A = (x) => P.push(x);
  measuresTable(before, after, bn, an, A, `<h1>THE SIGNAL BELOW - COMPARE</h1>
<p class="dim mono small">Before: ${esc(bn)}. After: ${esc(an)}. ${esc(o.mode ?? after?.meta?.mode ?? "quick")} mode, same seeds, so a number that moved was moved by the change.</p>
${quickBanner(o.mode ?? after?.meta?.mode, after)}
<p>Did your change move the numbers? Each row is one measure. <span class="up">&#9650; better</span> / <span class="down">&#9660; worse</span> is our guess at what players like (deeper, fewer empty deaths, shorter waits); <span class="moved">moved</span> means it changed but neither way is better by itself. Hints, not verdicts.</p>
<h2>Measures</h2>`);
  const keys = [...new Set([...Object.keys(before?.groups ?? {}), ...Object.keys(after?.groups ?? {})])].sort();
  A(`<h2>Each bot player</h2><div class="tw"><table><tr><th>Player</th><th class="r">deepest floor before</th><th class="r">after</th><th>change</th><th class="r">warnings before</th><th class="r">after</th><th>change</th></tr>`);
  for (const k of keys) {
    const ga = before?.groups?.[k], gb = after?.groups?.[k];
    const wa = ga ? (before.warnings ?? []).filter((w) => `${w.persona}/${w.skill}` === k).length : null, wb = gb ? (after.warnings ?? []).filter((w) => `${w.persona}/${w.skill}` === k).length : null;
    A(`<tr><td>${esc(k)}</td><td class="r">${fl(ga?.furthest?.median)}</td><td class="r">${fl(gb?.furthest?.median)}</td><td>${arrow(ga?.furthest?.median, gb?.furthest?.median, +1)}</td><td class="r">${wa ?? "-"}</td><td class="r">${wb ?? "-"}</td><td>${arrow(wa, wb, -1)}</td></tr>`);
  }
  A("</table></div>");
  const Db = digest(before ?? {}), Da = digest(after ?? {});
  A(`<h2>Danger per floor: before</h2><div class="fig">${dangerSvg(Db)}</div><h2>Danger per floor: after</h2><div class="fig">${dangerSvg(Da)}</div>
<div class="key"><span class="sw" style="background:${MINT}"></span>normal floor<span class="sw" style="background:${GOLD}"></span>boss floor<span class="sw" style="background:${MINT};opacity:.4"></span>few tries (under ${FEW}) &nbsp; ? = too few tries to say</div>
<h2>Flow: before</h2><div class="fig">${flowSvg(Db)}</div><h2>Flow: after</h2><div class="fig">${flowSvg(Da)}</div>
<p class="small dim">Same lines = the change did not move that number. Quick mode has few tries per floor, so small moves can be luck; run compare with --full to be surer.</p>`);
  return page("The Signal Below - Compare", P.join("\n"));
}

// ---------- idea lab: before vs after on the same axes ----------
/** count the measure rows by arrow: { better, worse, same, moved, line } (the verdict line of an idea) */
export function verdictCounts(before, after) {
  const c = { better: 0, worse: 0, same: 0, moved: 0 };
  for (const [, get, better] of MEASURES) {
    const h = arrow(get(before), get(after), better, after);
    if (/better/.test(h)) c.better++; else if (/worse/.test(h)) c.worse++; else if (/= same/.test(h)) c.same++; else if (/moved/.test(h)) c.moved++;
  }
  c.line = `${c.better} better, ${c.worse} worse, ${c.same} same${c.moved ? `, ${c.moved} moved (neither way)` : ""}`;
  return c;
}

/** make two digests share one floor axis (f0..maxF), so their charts line up floor for floor */
function alignDigests(...Ds) {
  const f0 = Math.min(...Ds.map((D) => D.f0)), maxF = Math.max(...Ds.map((D) => D.maxF));
  for (const D of Ds) {
    for (let f = 1; f <= maxF; f++) { D.pool[f] ??= { a: 0, d: 0 }; if (!(f in D.feel)) D.feel[f] = null; if (!(f in D.ratio)) D.ratio[f] = null; }
    D.f0 = f0; D.maxF = maxF; D.span = maxF - f0 + 1;
  }
  return Ds;
}

/** danger per floor: before (outlined) and after (filled) side by side in each floor */
function dangerPairSvg(Db, Da) {
  const H = 250, L = 46, B = 30, TP = 14, ph = H - B - TP, bw = (W - L - 8) / Da.span;
  const s = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Deaths per 100 tries on each floor, before and after">`];
  for (const p of [0, 25, 50, 75, 100]) { const y = TP + ph * (1 - p / 100); s.push(`<line x1="${L}" x2="${W - 8}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${GRID}"/><text x="${L - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="ax">${p}</text>`); }
  for (let f = Da.f0; f <= Da.maxF; f++) {
    const x = L + (f - Da.f0) * bw, col = isBoss(f) ? GOLD : MINT, half = Math.max(0.4, bw / 2 - 1);
    [[Db.pool[f], 0, "before"], [Da.pool[f], 1, "after"]].forEach(([r, j, name]) => {
      if (!r || r.a < Da.minA) return;
      const h = r.d / r.a, bh = Math.max(1.5, ph * h), xx = x + 0.5 + j * (bw / 2);
      s.push(`<rect x="${xx.toFixed(1)}" y="${(TP + ph - bh).toFixed(1)}" width="${half.toFixed(1)}" height="${bh.toFixed(1)}" ${j ? `fill="${col}"${r.a < FEW ? ' fill-opacity="0.45"' : ""}` : `fill="${col}" fill-opacity="0.18" stroke="${col}" stroke-width="1"`}><title>Floor ${f}${isBoss(f) ? " (boss)" : ""}, ${name}: ${r.d} deaths in ${r.a} tries (${pct(h)})${fewWord(r.a)}</title></rect>`);
    });
  }
  axisFloors(s, L, bw, TP + ph + 15, Da, true);
  s.push("</svg>");
  return s.join("");
}

/** share of tries in the flow zone (and too hard) per floor: before dashed, after solid, one axis */
function flowLinesSvg(Db, Da) {
  const H = 230, L = 46, B = 30, TP = 12, ph = H - B - TP, bw = (W - L - 8) / Da.span;
  const s = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Share of tries in the flow zone and too hard, per floor, before and after">`];
  for (const p of [0, 25, 50, 75, 100]) { const y = TP + ph * (1 - p / 100); s.push(`<line x1="${L}" x2="${W - 8}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${GRID}"/><text x="${L - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="ax">${p}%</text>`); }
  const line = (D, key, col, dash, name) => {
    let pts = [];
    const out = [];
    const flush = () => { if (pts.length > 1) out.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${col}" stroke-width="${dash ? 1.6 : 2.2}"${dash ? ' stroke-dasharray="5 4" stroke-opacity="0.85"' : ""}/>`); pts = []; };
    for (let f = D.f0; f <= D.maxF; f++) {
      const v = D.feel[f];
      if (!v) { flush(); continue; }
      const x = L + (f - D.f0 + 0.5) * bw, y = TP + ph * (1 - v[key]);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      out.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${dash ? 1.8 : 2.4}" fill="${col}"${dash ? ' fill-opacity="0.6"' : ""}><title>Floor ${f}, ${name}: ${pct(v[key])} of ${v.n} tries${fewWord(v.n)}</title></circle>`);
    }
    flush();
    return out.join("");
  };
  s.push(line(Db, "flo", MINT, true, "flow zone before"), line(Db, "anx", RED, true, "too hard before"), line(Da, "flo", MINT, false, "flow zone after"), line(Da, "anx", RED, false, "too hard after"));
  axisFloors(s, L, bw, TP + ph + 15, Da, true);
  s.push("</svg>");
  return s.join("");
}

/** tiny danger strip for the viewer: one cell per floor, brighter red = more deaths per try (real players pooled) */
export function miniStripSvg(d, w = 300, h = 14) {
  if (!d || !d.groups) return "";
  const D = digest(d), bw = w / D.span, s = [`<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="min-width:0;width:${w}px" role="img" aria-label="Deaths per try on each floor, floors ${D.f0} to ${D.maxF}">`];
  for (let f = D.f0; f <= D.maxF; f++) {
    const r = D.pool[f]; if (!r || !r.a) continue;
    const hz = r.d / r.a, thin = r.a < D.minA;
    s.push(`<rect x="${((f - D.f0) * bw).toFixed(1)}" y="${isBoss(f) ? 0 : 2}" width="${Math.max(0.6, bw - 0.4).toFixed(1)}" height="${isBoss(f) ? h : h - 4}" fill="${thin ? GRID : hz === 0 ? "#123b2f" : RED}"${!thin && hz > 0 ? ` fill-opacity="${(0.25 + 0.75 * hz).toFixed(2)}"` : ""}><title>Floor ${f}: ${r.d} deaths in ${r.a} tries</title></rect>`);
  }
  s.push("</svg>");
  return s.join("");
}

/** the 5 steps of a fair test, in plain words (the idea page and the viewer show the same box) */
/** the quick-mode warning near the top of an idea or compare page (empty for full mode) */
function quickBanner(mode, d) {
  if (mode !== "quick") return "";
  const n = (d?.overview?.personas ?? []).length, seeds = d?.overview?.seeds ?? 1;
  return `<div class="card q"><b>Quick mode: ${n ? `${n} bot players, ` : ""}${seeds} seed${seeds === 1 ? "" : "s"} each.</b> That is a fast first look, not an answer. With so few games, a number can move by luck, even a lot. Before you decide anything, run it again without <span class="mono">--quick</span> (3 seeds each, more players).</div>`;
}

export function methodBox() {
  return `<div class="card g"><h3>How to test an idea (a fair test in 5 steps)</h3><ol>
<li><b>Look</b> at today's report and pick <b>one</b> thing to improve (a red bar, a long wait, a "What to test next" card). Then find the setting that moves it: the list "Which setting moves what?" in <span class="mono">playtest/README.md</span> and in the idea template.</li>
<li><b>Guess first.</b> Write what you think will happen in your idea file, under <span class="mono">expect:</span> (like <span class="mono">- floor 50 boss: fewer deaths</span>).</li>
<li><b>Change one thing</b> in the idea file (<span class="mono">node playtest/playtest.mjs new idea my-idea</span>). One setting at a time, so you know which change moved the numbers. (The run warns you if an idea changes two.)</li>
<li><b>Run it:</b> <span class="mono">node playtest/playtest.mjs idea my-idea --quick</span> for a fast first look, then <b>without --quick</b> before you decide (quick plays each bot once, so it can be luck). The same bots play the same seeds before and after, so any difference comes from your change. Read the arrows, the charts and "Did your guess come true?".</li>
<li><b>Decide:</b> keep it, tweak it (change the number a bit and run again), or drop it. Only then ask Dad or Claude to put it in the real game. Then <b>play it yourself</b>: bots can't feel fun.</li>
</ol><p class="small dim">Why it is fair: same seeds = the same games, and one change = one cause. Like a science experiment with one variable. The measures come from the Field Test's own sources (Isaksen 2018 for danger per floor; Flow, via Chen, for too hard / flow / too easy; Crawford for progress over time; Game Balance Concepts for level-up rhythm; a327ex and de Mesentier Silva for rewards).</p></div>`;
}

const EXPECT_WORD = { yes: ["up", "Yes, it came true"], no: ["down", "No, it went the other way"], same: ["same", "It did not move"], barely: ["same", "Barely moved"], cant: ["same", "Can't check this one automatically"] };

/**
 * before/after field.json of an idea -> one page.
 * o: { name, about, mode, area, changes: [{section, key, from, to}], expect: [checkExpect results], digestBefore, digestAfter, links: [[href, text]] }
 */
export function renderIdeaHtml(before, after, o = {}) {
  const P = [], A = (x) => P.push(x);
  const v = verdictCounts(before, after);
  const area = o.area && o.area !== "whole-game" ? `field trip ${o.area}` : "the whole game";
  A(`<h1>THE SIGNAL BELOW - IDEA: ${esc(String(o.name ?? "").toUpperCase())}</h1>
<p class="dim mono small">${esc(o.mode ?? "quick")} mode, ${esc(area)}${o.persona ? `, only ${esc(o.persona)}` : ""}. Before = today's game. After = a scratch copy with your idea in it. Same seeds and same bot players on both. Your real game files were not changed.</p>
${o.about ? `<p><b>The idea:</b> ${esc(o.about)}</p>` : ""}
<div class="card b"><b>These are hints from bots</b>, not proof. Bots don't feel fun, get bored or get excited; they only count what happened. If the idea looks good here, play it yourself before it goes in the game.</div>
${quickBanner(o.mode, before)}
<div class="tiles"><div class="tile"><div class="n">${v.better}</div><div class="l">measures better</div></div><div class="tile"><div class="n r">${v.worse}</div><div class="l">measures worse</div></div><div class="tile"><div class="n g">${v.same}</div><div class="l">the same</div></div>${v.moved ? `<div class="tile"><div class="n" style="color:${BLUE}">${v.moved}</div><div class="l">moved (neither way is better)</div></div>` : ""}</div>
<p class="mono"><b>Verdict line:</b> ${esc(v.line)}</p>`);
  A(`<h2>What the idea changed</h2><div class="tw"><table><tr><th>Setting in balance.yaml</th><th class="r">today</th><th class="r">your idea</th><th class="r">change</th></tr>`);
  for (const c of o.changes ?? []) {
    const ch = c.from ? `${c.to > c.from ? "+" : ""}${Math.round((c.to - c.from) / c.from * 1000) / 10}%` : "-";
    A(`<tr><td class="mono">${esc(c.section)}.${esc(c.key)}</td><td class="r">${esc(c.from)}</td><td class="r">${esc(c.to)}</td><td class="r">${ch}</td></tr>`);
  }
  A(`</table></div>`);
  if (o.twoAtOnce) A(`<div class="card q"><b>Wait: you changed ${(o.changes ?? []).length} things at once.</b> ${esc(o.twoAtOnce.replace(/^This idea changes \d+ settings at once \([^)]*\)\. /, ""))}</div>`);
  A(`<h2>Did your guess come true?</h2>`);
  if (!(o.expect ?? []).length) A(`<p class="dim">The idea file has no <span class="mono">expect:</span> lines. Next time, write your guess first (step 2 below): it is more fun to see if you were right.</p>`);
  else {
    A(`<p class="small">Each guess is checked against <b>one number</b>: the one in the <b>measure</b> column, only on the floors you named. The tiles at the top count <b>every</b> measure over the whole game, so a guess can say "yes" while a tile says "worse" (or the other way). Both are true: they look at different numbers.</p>`);
    A(`<div class="tw"><table><tr><th>Your guess</th><th>measure</th><th class="r">before</th><th class="r">after</th><th>came true?</th></tr>`);
    for (const e of o.expect) {
      const [cls, word] = EXPECT_WORD[e.verdict] ?? EXPECT_WORD.cant;
      const luck = o.mode === "quick" && (e.verdict === "yes" || e.verdict === "no") ? `<br><span class="few">1 seed: could be luck</span>` : "";
      A(`<tr><td>${esc(e.said)}</td><td>${esc(e.measure ?? "-")}</td><td class="r">${esc(e.before ?? "-")}</td><td class="r">${esc(e.after ?? "-")}</td><td><span class="${cls}">${word}</span>${e.few ? ` <span class="few">few tries</span>` : ""}${luck}</td></tr>`);
      if (e.verdict === "cant" && e.why) A(`<tr><td colspan="5" class="small dim" style="white-space:normal;padding-top:0">Why: ${esc(e.why.replace(/^can't check this one automatically[:,]?\s*/, "").replace(/^\((.*)\)\.?\s*/, "$1. "))}</td></tr>`);
    }
    A(`</table></div><p class="small dim">"Barely moved" = it changed by 2 points or less (5% for other numbers): too small to count as yes or no. "Few tries" = fewer than ${FEW} tries behind the number, so luck can swing it.${o.mode === "quick" ? ` "1 seed: could be luck" = quick mode plays each bot player only once, so even a big move can be luck. Run it without --quick (3 seeds each, more players) before you decide.` : ""}</p>
<p class="small dim"><b>Surprised by a result?</b> Good: that is what pre-testing is for. Three things to check: (1) run it without --quick, in case it was luck; (2) look at the danger bars floor by floor below; (3) if the bots now get deeper, they also reach harder floors, so the deadliest floor can get deadlier even when the game got easier.</p>`);
  }
  A(`<h2>Measures</h2>`);
  measuresTable(before, after, "today", "your idea", A);
  const Db = digest(before ?? {}), Da = digest(after ?? {});
  alignDigests(Db, Da);
  A(`<h2>How dangerous is it? Before vs after</h2><p>Each floor has two bars: <b>left, outlined</b> = before, <b>right, filled</b> = after. Taller = more of the tries ended in death. Gold = boss floor. Same axes, so you can compare floor by floor. Hover a bar for the count.</p>
<div class="fig">${dangerPairSvg(Db, Da)}<div class="key"><span class="sw" style="border:1px solid ${MINT};background:none"></span>before<span class="sw" style="background:${MINT}"></span>after<span class="sw" style="background:${GOLD}"></span>boss floor (before and after)</div></div>
${idea("challenge curve and danger spikes", "Death chance per floor, measured from simulated play, shows where the game gets harder (Isaksen 2018; Politowski 2023).")}
<h3 class="sub">Danger strip, each bot player: before</h3><div class="fig">${heatSvg(before ?? {}, Db)}</div>
<h3 class="sub">Danger strip, each bot player: after</h3><div class="fig">${heatSvg(after ?? {}, Da)}</div>`);
  const rs = [...Object.values(Db.ratio), ...Object.values(Da.ratio)].filter((x) => Number.isFinite(x) && x > 0);
  const yr = { lo: Math.min(1, ...rs), hi: Math.max(4, ...rs) };
  A(`<h2>Is the flow too hard or too easy? Before vs after</h2><p>Share of tries per floor in the <b style="color:${MINT}">flow zone</b> and <b style="color:${RED}">too hard</b>. <b>Dashed</b> = before, <b>solid</b> = after. More green and less red on the floors you changed is what "more flow" looks like.</p>
<div class="fig">${flowLinesSvg(Db, Da)}<div class="key"><span class="sw" style="background:${MINT}"></span>flow zone<span class="sw" style="background:${RED}"></span>too hard &nbsp; dashed = before, solid = after</div></div>
<h3 class="sub">The full flow picture: before</h3><div class="fig">${flowSvg(Db, yr)}</div><h3 class="sub">The full flow picture: after (same axes)</h3><div class="fig">${flowSvg(Da, yr)}</div>
${idea("challenge-skill balance (the flow channel)", "Too hard feels stressful, too easy feels flat; a challenge matched to skill keeps players in (Flow, Csikszentmihalyi, via Jenova Chen).")}`);
  const keysC = (d) => Object.values(d?.groups ?? {}).filter((g) => g.M7?.curve?.length);
  const tmAll = Math.max(1, ...[...keysC(before), ...keysC(after)].map((g) => Math.max(...g.M7.curve.map((p) => p[0])))) / 60000;
  const sc = { tm: tmAll, fmax: Math.max(10, Math.ceil(Da.maxF / 10) * 10) };
  const cb = curveSvg(before ?? {}, Db, sc), ca = curveSvg(after ?? {}, Da, sc);
  if (cb || ca) A(`<h2>Progress over time? Before vs after</h2><p>Deepest floor reached as game time goes by, one line per bot player. Both charts use the same axes: a line that climbs faster or higher after means quicker progress.</p>
<h3 class="sub">Before</h3><div class="fig">${cb}</div><h3 class="sub">After</h3><div class="fig">${ca}</div>
${idea("momentum", "Progress over time should curve smoothly upward; long flat parts are where momentum is lost (Chris Crawford, via Wikipedia: Dynamic game difficulty balancing).")}`);
  const lv = [before, after].flatMap((d) => Object.values(d?.groups ?? {}).flatMap((g) => g.M4 ? [g.M4.earlyMinutes, g.M4.lateMinutes, g.M4.longestDroughtMin] : [])).filter(Number.isFinite);
  const top = Math.max(1, ...lv), lb = levelSvg(before ?? {}, top), la = levelSvg(after ?? {}, top);
  const tb = o.digestBefore?.timeline, ta = o.digestAfter?.timeline, mins = Math.max(tb?.minutes ?? 0, ta?.minutes ?? 0);
  if (lb || la || tb || ta) {
    A(`<h2>What's the rhythm? Before vs after</h2>`);
    if (lb || la) A(`<h3 class="sub">Level-ups: before</h3><div class="fig">${lb}</div><h3 class="sub">Level-ups: after (same axes)</h3><div class="fig">${la}</div><div class="key"><span class="sw" style="background:${MINT}"></span>early levels, each<span class="sw" style="background:${GOLD}"></span>late levels, each<span class="sw" style="background:${RED}"></span>longest wait</div>
${idea("advancement pacing", "Each new level should take a little longer than the last, in a smooth climb (Game Balance Concepts, Level 7).")}`);
    if (tb?.minutes || ta?.minutes) A(`<h3 class="sub">One campaign as a timeline: before (${esc(tb?.name ?? "-")})</h3><div class="fig">${tb?.minutes ? rhythmSvg(tb, mins) : '<p class="dim">no timeline</p>'}</div><h3 class="sub">The same campaign: after (same time axis)</h3><div class="fig">${ta?.minutes ? rhythmSvg(ta, mins) : '<p class="dim">no timeline</p>'}</div>
${idea("reward pacing", "Mix steady rewards (level-ups) with event rewards (bosses, new things) so something keeps happening (a327ex, Roguelite Design Analysis).")}`);
    const tsb = tensionSvg(o.digestBefore, Db), tsa = tensionSvg(o.digestAfter, Da);
    if (tsb || tsa) A(`<h3 class="sub">Close calls per floor: before</h3><div class="fig">${tsb}</div><h3 class="sub">Close calls per floor: after</h3><div class="fig">${tsa}</div><p class="small dim"><b style="color:${BLUE}">blue</b> = nearly died and still cleared the floor; <b style="color:${RED}">red</b> = died (out of 100 tries).</p>
${idea("near-miss tension", "Close calls counted from simulated play (Isaksen 2018); a hard fight you only just win sits at the top of the flow zone (Flow, via Chen).")}`);
  }
  const keys = [...new Set([...Object.keys(before?.groups ?? {}), ...Object.keys(after?.groups ?? {})])].sort();
  A(`<h2>Each bot player</h2><div class="tw"><table><tr><th>Player</th><th class="r">deepest floor before</th><th class="r">after</th><th>change</th></tr>`);
  for (const k of keys) A(`<tr><td>${esc(k)}</td><td class="r">${fl(before?.groups?.[k]?.furthest?.median)}</td><td class="r">${fl(after?.groups?.[k]?.furthest?.median)}</td><td>${arrow(before?.groups?.[k]?.furthest?.median, after?.groups?.[k]?.furthest?.median, +1)}</td></tr>`);
  A(`</table></div>`);
  if ((o.links ?? []).length) A(`<h2>The full reports</h2><ul>${o.links.map(([h, t]) => `<li><a href="${esc(h)}">${esc(t)}</a></li>`).join("")}</ul>`);
  A(`<h2>What next?</h2>${methodBox()}<p class="small dim">${o.mode === "quick" ? "This was quick mode: each bot player played once (1 seed), so moves can be luck. Run it again without --quick before you decide. " : ""}Same seeds = same games, so running this again gives the same page.</p>`);
  return page(`The Signal Below - Idea ${o.name ?? ""}`, P.join("\n"));
}

/** the viewer page wrapper (same look as the reports) */
export const viewerPage = (title, body) => page(title, body);
