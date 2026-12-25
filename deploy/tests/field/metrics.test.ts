// Unit checks for the Field Test metrics and report, using hand-made fake traces (no game involved).
import { describe, expect, test } from "vitest";
// @ts-ignore plain .mjs
import { computeMetrics, attemptsOf } from "./metrics.mjs";
// @ts-ignore plain .mjs
import { renderReport } from "./report.mjs";
// @ts-ignore plain .mjs
import { makeTrace } from "./fixtures/fake.mjs";
import fs from "node:fs";
import path from "node:path";

const many = (n: number, f: (i: number) => any) => Array.from({ length: n }, (_, i) => f(i));
const ids = (m: any, id: string) => m.warnings.filter((w: any) => w.id === id);

describe("field metrics", () => {
  test("a floor with fewer than 5 tries is '?' (null), never 0", () => {
    const m = computeMetrics([makeTrace({ plan: [{ to: 3, sec: 20 }] })]);
    expect(m.groups["careful/good"].M1.hazard[2].h).toBeNull();
    expect(m.groups["careful/good"].M2.feel[2]).toBeNull();
  });

  test("M1: a deadly floor among calm ones is flagged as a danger spike, with its source", () => {
    const plan = [...many(8, () => ({ from: 4, to: 5, die: true, sec: 20 })), ...many(4, () => ({ from: 4, to: 8, sec: 20 }))];
    const m = computeMetrics([makeTrace({ plan })]);
    const g = m.groups["careful/good"];
    expect(g.M1.hazard[5].h).toBeCloseTo(8 / 12, 2);
    expect(g.M1.spikes).toContain(5);
    expect(ids(m, "M1")[0].source).toMatch(/Isaksen/);
  });

  test("M1: boss floors are listed apart and never counted as spikes", () => {
    const plan = [...many(8, () => ({ from: 9, to: 10, die: true, sec: 20 })), ...many(4, () => ({ from: 9, to: 12, sec: 20 }))];
    const g = computeMetrics([makeTrace({ plan })]).groups["careful/good"];
    expect(g.M1.spikes).not.toContain(10);
    expect(g.M1.bossHazard[10]).toBeTruthy();
  });

  test("M2: a run of 5+ quick, untouched floors says 'too easy'; hard floors say 'too hard'", () => {
    // "quick" means faster than the player's own fastest quarter of clears, so most of the plan must be slower
    const plan = many(6, () => ({ from: 1, to: 6, sec: 5, minHp: 100 }));
    plan.push(...many(16, () => ({ from: 7, to: 13, sec: 80, minHp: 60 })));
    const m = computeMetrics([makeTrace({ plan })]);
    expect(m.warnings.some((w: any) => w.id === "M2" && /too easy/.test(w.text) && w.source.match(/Chen|Flow/))).toBe(true);
    const hard = computeMetrics([makeTrace({ plan: many(6, () => ({ from: 3, to: 3, die: true, sec: 10, minHp: 5 })) })]);
    expect(hard.warnings.some((w: any) => w.id === "M2" && /too hard/.test(w.text))).toBe(true);
  });

  test("M3: a floor that takes 2x longer than its neighbours is flagged", () => {
    const plan = many(6, () => ({ from: 1, to: 7, sec: (f: number) => (f === 4 ? 100 : 20) }));
    const m = computeMetrics([makeTrace({ plan })]);
    expect(ids(m, "M3").some((w: any) => w.floor === 4)).toBe(true);
  });

  test("M4: a level-up that takes 5x longer than the one before is a wall", () => {
    const gaps = [30000, 30000, 150000, 150000];
    const m = computeMetrics([makeTrace({ plan: many(8, (i) => ({ from: 1, to: 3, sec: 40, minHp: 60 })), levelUpEvery: (lv: number) => gaps[lv - 1] ?? 999999 })]);
    expect(m.groups["careful/good"].M4.walls).toBeGreaterThan(0);
    expect(ids(m, "M4").some((w: any) => /wall/.test(w.text))).toBe(true);
  });

  test("M5: 5+ floors in a row with nothing new are a dead zone; new things end it", () => {
    const plan = many(6, () => ({ from: 1, to: 8, sec: 20 }));
    const m = computeMetrics([makeTrace({ plan })]);
    expect(m.groups["careful/good"].M5.longestDeadRun).toEqual([1, 8]);
    expect(ids(m, "M5").some((w: any) => /nothing new/.test(w.text))).toBe(true);
    const fresh = many(6, () => ({ from: 1, to: 8, sec: 20, extra: (f: number) => [{ type: "first-seen", what: "enemy", id: `e${f}` }] }));
    expect(computeMetrics([makeTrace({ plan: fresh })]).groups["careful/good"].M5.deadZones).toEqual([]);
  });

  test("M6: deaths that return nothing are counted (stuck runs are not)", () => {
    const m = computeMetrics([makeTrace({ plan: many(6, () => ({ from: 2, to: 3, die: true, sec: 10, gold: 0 })) })]);
    expect(m.groups["careful/good"].M6.share).toBeGreaterThan(0.8); // the first death still found a new floor
    expect(ids(m, "M6")[0].source).toMatch(/GameDesignerX.*rule of thumb/);
    const paid = computeMetrics([makeTrace({ plan: many(6, () => ({ from: 2, to: 3, die: true, sec: 10, gold: 50 })) })]);
    expect(paid.groups["careful/good"].M6.share).toBe(0);
  });

  test("M7: 8+ runs without a new deepest floor is a stall", () => {
    const m = computeMetrics([makeTrace({ plan: [{ to: 5 }, ...many(9, () => ({ from: 5, to: 5, die: true, sec: 10 }))] })]);
    expect(ids(m, "M7").length).toBe(1);
  });

  test("M9: close calls in the first 30 minutes are counted as clutch clears", () => {
    const m = computeMetrics([makeTrace({ plan: many(4, () => ({ from: 1, to: 3, sec: 20, minHp: 10 })) })]);
    expect(m.groups["careful/good"].M9.clutchPerHour).toBeGreaterThan(0);
  });

  test("M10: mashing that beats careful play is a warning", () => {
    const m = computeMetrics([
      makeTrace({ persona: "careful", plan: [{ to: 5 }] }), makeTrace({ persona: "masher", plan: [{ to: 9 }] }),
    ]);
    expect(m.overview.M10.masherBeatsCareful).toBe(true);
    expect(ids(m, "M10")[0].source).toMatch(/Politowski/);
    const ok = computeMetrics([makeTrace({ persona: "careful", plan: [{ to: 9 }] }), makeTrace({ persona: "masher", plan: [{ to: 5 }] })]);
    expect(ids(ok, "M10")).toEqual([]);
  });

  test("every warning names a source; same traces give identical numbers", () => {
    const traces = [makeTrace({ plan: many(8, () => ({ from: 4, to: 5, die: true, sec: 10, minHp: 5 })) })];
    const a = computeMetrics(traces), b = computeMetrics(JSON.parse(JSON.stringify(traces)));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    for (const w of a.warnings) expect(w.source).toBeTruthy();
    expect(attemptsOf(traces[0]).length).toBeGreaterThan(0);
  });

  test("the two fixture files load and compute", () => {
    for (const f of ["trace-easy.json", "trace-wall.json"]) {
      const t = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", f), "utf8"));
      expect(computeMetrics([t]).overview.campaigns).toBe(1);
    }
  });
});

describe("field report", () => {
  const traces = [
    makeTrace({ persona: "careful", plan: [...many(8, () => ({ from: 4, to: 5, die: true, sec: 20 })), ...many(4, () => ({ from: 4, to: 12, sec: 20, minHp: 10 }))], levelUpEvery: () => 60000 }),
    makeTrace({ persona: "masher", plan: many(6, () => ({ from: 1, to: 4, die: true, sec: 20 })) }),
  ];
  const lines = renderReport(computeMetrics(traces), { mode: "quick", expected: 3, broken: [{ name: "grinder/good/2000", error: "boom" }] });

  test("fits in 80 columns, says RAN and BROKEN, never says 'boring' and says 'fun' only in the disclaimer", () => {
    expect(Math.max(...lines.map((l: string) => l.length))).toBeLessThanOrEqual(80);
    const txt = lines.join("\n");
    expect(txt).toMatch(/RAN 2 of 3 campaigns, 1 BROKEN/);
    expect(txt).not.toMatch(/boring/i);
    expect(txt.match(/\bfun\b/gi)).toHaveLength(1);
    for (const h of ["BIG PICTURE", "FLOOR STRIP", "MOMENTS A PLAYER MIGHT QUIT", "WHERE IT MIGHT FEEL GREAT", "PLAYERS", "WARNINGS"]) expect(txt).toContain(h);
  });

  test("the same input prints the same report; no traces prints a plain message", () => {
    expect(renderReport(computeMetrics(traces), { mode: "quick", expected: 3, broken: [{ name: "grinder/good/2000", error: "boom" }] })).toEqual(lines);
    expect(renderReport(computeMetrics([]), { mode: "quick", expected: 4 }).join("\n")).toMatch(/nothing to measure/);
  });
});
