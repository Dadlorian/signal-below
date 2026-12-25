// PLAYTEST VIEWER: playtest/reports/index.html, one page listing every saved report (normal runs, field trips,
// compares, ideas), newest first. Host-only plain Node: it reads the report JSON files the runs already wrote (plain
// JSON, no game code), and writes one self-contained HTML page (no scripts, nothing loaded from the internet).
//   writeViewer(reportsDir) -> { ok, file, count } | { ok: false, error }
import fs from "node:fs";
import path from "node:path";
import { miniStripSvg, methodBox, verdictCounts, viewerPage } from "./report-html.mjs";
import { twoAtOnce } from "./idea.mjs";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fl = (x) => (x == null || !Number.isFinite(+x) ? "-" : String(Math.round(+x)));
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };
const MODE = { quick: "quick: 1 seed, a first look", full: "full: 3 seeds, surer" };
const modeTag = (m) => (m ? ` (${m})` : "");
const stamp = (ms) => { const d = new Date(ms), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };

/** the few numbers that say how a run went */
function headline(d, mode) {
  const O = d?.overview ?? {};
  const fw = (x) => (x == null ? (mode === "quick" ? "only in full mode" : "not played") : `floor ${fl(x)}`);
  return `good player: ${fw(O.goodFurthest)} &middot; new player: ${fw(O.newFurthest)} &middot; ${fl(O.campaigns)} campaigns, ${fl(O.runs)} runs &middot; beat floor 100: ${fl(O.wins)}`;
}

function entryOf(dir, file) {
  const base = file.replace(/\.json$/, ""), full = path.join(dir, file);
  const j = readJson(full);
  if (!j) return null;
  const has = (ext) => fs.existsSync(path.join(dir, base + ext));
  const links = [[`${base}.html`, "picture report"], ...(has(".txt") ? [[`${base}.txt`, "text report"]] : [])].filter(([h]) => fs.existsSync(path.join(dir, h)));
  const when = fs.statSync(has(".html") ? path.join(dir, base + ".html") : full).mtimeMs;
  if (j.kind === "idea") {
    const ok = (j.expect ?? []).filter((e) => e.verdict === "yes").length, n = (j.expect ?? []).length;
    if (links[0]?.[0] === `${base}.html`) links[0][1] = "before vs after page";
    if (has("-after.html")) links.push([`${base}-after.html`, "AFTER only: the normal report of the game with your idea in"]);
    const v = verdictCounts(j.before, j.after), two = twoAtOnce(j.changes);
    return { when, kind: "idea", title: `Idea: ${j.name}${j.area && j.area !== "whole-game" ? ` on trip ${j.area}` : ""}${j.persona ? `, only ${j.persona}` : ""}${modeTag(j.mode)}`, what: `${j.about || "(no about line)"} [${MODE[j.mode] ?? j.mode}${j.area && j.area !== "whole-game" ? `, trip ${j.area}` : ""}${j.persona ? `, only ${j.persona}` : ""}]`,
      verdict: `${v.line}${n ? `; guesses that came true: ${ok} of ${n}` : ""}`, warn: two ? `${(j.changes ?? []).length} settings changed at once: you can't tell which one did it` : null,
      head: headline(j.after, j.mode), strips: [["before", j.before], ["after", j.after]], links };
  }
  if (j.kind === "compare") {
    const v = verdictCounts(j.before, j.after);
    return { when, kind: "compare", title: `Compare: ${j.ref} vs your files${modeTag(j.mode)}`, what: `${MODE[j.mode] ?? j.mode}, same seeds`, verdict: v.line, head: headline(j.after, j.mode), strips: [[j.ref, j.before], ["now", j.after]], links };
  }
  if (j.field && j.area) {
    if (/-after$/.test(base)) return null; // the AFTER half of an idea: linked from its idea
    const trip = j.area !== "whole-game";
    return { when, kind: trip ? "trip" : "run", title: `${trip ? `Field trip: ${j.area}` : "Field Test"}${modeTag(j.mode)}`, what: `${MODE[j.mode] ?? j.mode}, on ${j.game === "here" ? "your files" : j.game === "src" ? "a scratch copy" : `version ${j.game}`}`, verdict: null, head: headline(j.field, j.mode), strips: [["", j.field]], links };
  }
  return null;
}

export function collectReports(dir) {
  let files = [];
  try { files = fs.readdirSync(dir); } catch { return []; }
  const out = [];
  const seen = new Set();
  for (const f of files.filter((x) => x.endsWith(".json")).sort()) {
    const e = entryOf(dir, f);
    if (e) { out.push(e); for (const [h] of e.links) seen.add(h); }
    seen.add(f.replace(/\.json$/, ".html"));
  }
  // a picture page with no JSON next to it (an older compare): listed with its date only
  for (const f of files.filter((x) => x.endsWith(".html") && x !== "index.html" && !seen.has(x)).sort()) {
    out.push({ when: fs.statSync(path.join(dir, f)).mtimeMs, kind: "page", title: f.replace(/\.html$/, ""), what: "an older picture page (no numbers saved with it)", verdict: null, head: "", strips: [], links: [[f, "picture report"]] });
  }
  return out.sort((a, b) => b.when - a.when || a.title.localeCompare(b.title));
}

const TAG = { idea: ["IDEA", "#ffd169"], compare: ["COMPARE", "#7fb4ff"], trip: ["TRIP", "#c99bff"], run: ["RUN", "#74e2be"], page: ["PAGE", "#8fa89f"] };
export function renderViewerHtml(entries) {
  const P = [], A = (x) => P.push(x);
  A(`<h1>THE SIGNAL BELOW - PLAYTEST VIEWER</h1>
<p class="dim mono small">Every report in playtest/reports, newest first. ${entries.length} report${entries.length === 1 ? "" : "s"}. Remade after every playtest run (or: node playtest/playtest.mjs viewer).</p>
<p>Click a link to open a report. The little strip is the danger per floor (left = floor 1; brighter red = more deaths per try; tall cells = boss floors). Ideas and compares show two strips: before and after.</p>
<p class="small dim">An idea has two links: the <b>before vs after page</b> (start there: arrows, your guesses, charts side by side) and <b>AFTER only</b> (the normal Field Test report of the game with your idea in it, for digging deeper). <b>(quick)</b> = each bot played once, a first look that can be luck; <b>(full)</b> = 3 seeds each and more players, surer. Same name twice = the same idea run quick and full: trust the full one.</p>`);
  A(methodBox());
  A(`<h2>Reports</h2>`);
  if (!entries.length) A(`<p class="dim">No reports yet. Run: <span class="mono">node playtest/playtest.mjs quick</span></p>`);
  for (const e of entries) {
    const [tag, col] = TAG[e.kind] ?? TAG.page;
    A(`<div class="card" style="border-left-color:${col}"><h3><span class="few" style="background:${col}">${tag}</span> ${esc(e.title)} <span class="dim small">${esc(stamp(e.when))}</span></h3>
<div class="small">${esc(e.what)}</div>${e.verdict ? `<div class="mono" style="color:#ffd169">${esc(e.verdict)}</div>` : ""}${e.warn ? `<div class="small" style="color:#ff7d6e"><b>Wait:</b> ${esc(e.warn)}</div>` : ""}${e.head ? `<div class="small dim">${e.head}</div>` : ""}
${e.strips.map(([label, d]) => `<div class="small dim" style="display:flex;gap:8px;align-items:center;margin:3px 0"><span class="mono" style="width:56px">${esc(label)}</span>${miniStripSvg(d)}</div>`).join("")}
<div class="small">${e.links.map(([h, t]) => `<a href="${esc(h)}">${esc(t)}</a>`).join(" &middot; ")}</div></div>`);
  }
  return viewerPage("The Signal Below - Playtest viewer", P.join("\n"));
}

export function writeViewer(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const entries = collectReports(dir);
    const file = path.join(dir, "index.html");
    fs.writeFileSync(file, renderViewerHtml(entries));
    return { ok: true, file, count: entries.length };
  } catch (e) { return { ok: false, error: e.message }; }
}
