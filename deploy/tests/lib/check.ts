// check(): the one way to write a rule check. Sets the plain-words info the report prints.
import { test } from "vitest";
import { game, type Game } from "./game";

export type Part = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type Result = "ok" | "fail" | "open" | "now-passes" | "broken" | "not-in-version";
export type { Game };

export interface Check {
  name: string;
  part: Part;
  ifBroken: string;                       // one plain line: what goes wrong for a player if this rule breaks
  group?: "rules" | "reach" | "open" | "shelf"; // default "rules"
  open?: string;                          // known problem: must fail its own expect() -> "open"; if it passes -> "now-passes"
  needs?: string[];                       // exports the game version must have; missing -> "not-in-version", not a crash
  run: (g: Game) => void | Promise<void>;
}

export function check(c: Check): void {
  test(c.name, async (ctx) => {
    const m = ctx.task.meta as any;
    Object.assign(m, { part: c.part, group: c.group ?? "rules", ifBroken: c.ifBroken, openNote: c.open });
    const miss = (c.needs ?? []).filter((n) => !game.has(n));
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
export function feel(title: string, rows: string[][] | (() => { rows: string[][]; notes?: string[] }), notes?: string[]): void {
  test(`feel: ${title}`, async (ctx) => {
    const got = typeof rows === "function" ? rows() : { rows, notes };
    Object.assign(ctx.task.meta as any, { group: "feel", feel: { title, rows: got.rows, notes: got.notes ?? notes ?? [] }, result: "ok" });
  });
}
