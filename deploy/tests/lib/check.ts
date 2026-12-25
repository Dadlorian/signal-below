// check(): the one way to write a rule check. Sets the plain-words info the report prints.
import { test } from "vitest";
import { game, type Game } from "./game";
import fs from "node:fs";
import path from "node:path";

// The six areas of the game rules. Names and taglines live only in map/areas.mjs (a wrong id here is a TypeScript error).
export const AREA_IDS = ["world", "controls", "combat", "rewards", "gear", "profile"] as const;
export type Area = (typeof AREA_IDS)[number];
export type Result = "ok" | "fail" | "open" | "now-passes" | "broken" | "not-in-version";
export type Law = 1 | 2 | 3 | 4 | 5;       // the five engine laws (names live only in map/laws.mjs)
export type { Game };

export interface Check {
  name: string;
  area: Area;
  ifBroken: string;                       // one plain line: what goes wrong for a player if this rule breaks
  group?: "rules" | "reach" | "open" | "shelf"; // default "rules"
  open?: string;                          // known problem: must fail its own expect() -> "open"; if it passes -> "now-passes"
  law?: Law;                              // which engine law this check measures (1 state valid, 2 no editing inputs, 3 repeatable)
  needs?: string[];                       // exports the game version must have; missing -> "not-in-version", not a crash
  needsFiles?: string[];                  // files (under the game's src) the version must have; missing -> "not-in-version"
  run: (g: Game) => void | Promise<void>;
}

export function check(c: Check): void {
  test(c.name, async (ctx) => {
    const m = ctx.task.meta as any;
    Object.assign(m, { area: c.area, group: c.group ?? "rules", ifBroken: c.ifBroken, openNote: c.open, law: c.law });
    const miss = (c.needs ?? []).filter((n) => !game.has(n));
    const src = process.env.GAME_SRC ?? "";
    for (const f of c.needsFiles ?? []) if (!fs.existsSync(path.join(src, f))) miss.push(f);
    if (miss.length) { m.result = "not-in-version"; m.missing = miss; return; }
    try {
      await c.run(game);
      m.result = c.open ? "now-passes" : "ok";
    } catch (e: any) {
      const isAssert = e?.name === "AssertionError";
      if (c.open && isAssert) { m.result = "open"; return; }
      m.result = isAssert ? "fail" : "broken";
      m.error = String(e?.message ?? e).split("\n")[0].slice(0, 300);
      throw e;
    }
  });
}

/** Game-feel numbers (not pass/fail). Call at the top of a file. `rows` is the table (or a function that computes it when the test runs). Read by print and compare. */
export function feel(title: string, rows: string[][] | (() => { rows: string[][]; notes?: string[] }), notes?: string[], area?: Area): void {
  test(`feel: ${title}`, async (ctx) => {
    const got = typeof rows === "function" ? rows() : { rows, notes };
    Object.assign(ctx.task.meta as any, { group: "feel", area, feel: { title, rows: got.rows, notes: got.notes ?? notes ?? [] }, result: "ok" });
  });
}
