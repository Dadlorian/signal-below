// The second, short Field Test pass: runs HIS measures (playtest/measures, the ones without `core`) over the traces
// the lanes wrote, one player/skill group at a time, and writes out/field/playtest.json. Only started by the host
// when there is at least one measure of his own, so a plain Field Test run takes the same time as before.
// A measure that throws, or gives back nothing, is one BROKEN line; the others still show.
import { test } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { loadAll } from "./plugins";
// @ts-ignore plain .mjs
import { T } from "./metrics.mjs";

const firstLine = (e: any) => String(e?.message ?? e).split("\n")[0]!.slice(0, 160);
const asList = (w: any): string[] => (w == null || w === false ? [] : Array.isArray(w) ? w.map(String) : [String(w)]);

test("playtest: his own measures", async () => {
  const out = path.join(process.env.GAUNTLET_OUT || path.join(process.cwd(), "out"), "field");
  const area = process.env.FIELD_TRIP || "whole-game";
  const L = await loadAll();
  const traces = fs.readdirSync(out).filter((f) => /^trace-.*\.json$/.test(f)).sort().map((f) => JSON.parse(fs.readFileSync(path.join(out, f), "utf8")));
  const groups = new Map<string, any[]>();
  for (const t of traces) { const k = `${t.meta.persona}/${t.meta.skill}`; (groups.get(k) || groups.set(k, []).get(k)!).push(t); }
  const pick = L.areas[area]?.measures;
  const names = Object.keys(L.measures).filter((n) => !L.measures[n]!.core && (pick == null || pick === "all" || pick.includes(n)));
  const result: any = { area, measures: [], broken: [] };
  for (const n of names) {
    const m = L.measures[n]!;
    const rows: any[] = [];
    try {
      for (const [group, ts] of [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
        const ctx = { group, area, T, traces: ts };
        const value = m.compute(ts, ctx);
        if (value === undefined || typeof value === "function") throw new Error("compute gave back nothing (add a return line)");
        // null = nothing to count (say so, instead of "null%"); NaN = a sum used a field that is not there
        const empty = value === null, nan = typeof value === "number" && Number.isNaN(value);
        const shown = empty ? "no data: nothing to count in these runs" : nan ? "NaN: compute used a field that is not there?" : m.show ? String(m.show(value, ctx)) : JSON.stringify(value);
        rows.push({ group, value, show: (shown ?? "").slice(0, 60), warnings: empty || nan ? [] : asList(m.warn(value, ctx)).map((w) => w.slice(0, 160)) });
      }
      result.measures.push({ name: n, title: m.title, why: m.why, groups: rows });
    } catch (e) { result.broken.push({ file: `measures/${n}.mjs`, reason: `compute stopped: ${firstLine(e)}` }); }
  }
  fs.writeFileSync(path.join(out, "playtest.json"), JSON.stringify(result, null, 1) + "\n");
});
