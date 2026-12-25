// Playtest contract checks (run with every `field`; printed as "Playtest checks: N of M ok" in the PLAYTEST block,
// never counted in the Field Test's own checks). They use the two fake traces in field/fixtures (no game involved).
import { describe, expect, test } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadAll, CORE_MEASURES } from "./plugins";
// @ts-ignore plain .mjs
import { computeMetrics, T } from "./metrics.mjs";

const fx = (f: string) => JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", f), "utf8"));
const traces = [fx("trace-easy.json"), fx("trace-wall.json")];
const SHIPPED_PLAYERS = ["careful", "collector", "grinder", "masher", "rusher"];

describe("playtest contract", async () => {
  const L = await loadAll();
  const core = computeMetrics(traces);
  const groups = Object.keys(core.groups);

  test("the five shipped players load", () => { for (const p of SHIPPED_PLAYERS) expect(L.players[p], `players/${p}.ts`).toBeTruthy(); });
  test("the eight shipped measures load", () => { for (const m of CORE_MEASURES) expect(L.measures[m], `measures/${m}.mjs`).toBeTruthy(); });
  test("whole-game is today's Field Test (core: true)", () => { expect(L.areas["whole-game"]?.core).toBe(true); });

  test("each shipped measure gives the same numbers as the Field Test's own (M1..M8)", () => {
    for (const n of CORE_MEASURES) {
      const m = L.measures[n]; if (!m) continue;
      for (const g of groups) {
        const ts = traces.filter((t) => `${t.meta.persona}/${t.meta.skill}` === g);
        expect(m.compute(ts, { group: g, area: "whole-game", T, traces: ts }), `${n} ${g}`).toEqual(core.groups[g][m.core!]);
      }
    }
  });

  test("every measure gives the same answer twice (no randomness, no clock)", () => {
    for (const [n, m] of Object.entries(L.measures)) {
      for (const g of groups) {
        const ts = traces.filter((t) => `${t.meta.persona}/${t.meta.skill}` === g);
        let a: string, b: string;
        try { a = JSON.stringify(m.compute(ts, { group: g, area: "whole-game", T, traces: ts })); b = JSON.stringify(m.compute([...ts], { group: g, area: "whole-game", T, traces: [...ts] })); }
        catch { continue; } // a measure that stops is reported as BROKEN by the measure pass
        expect(b, `measures/${n}.mjs`).toBe(a);
      }
    }
  });
});
