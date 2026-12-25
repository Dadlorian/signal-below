// AREA world: the status table (src/lib/run-status.ts). Walks the golden scripted runs (golden/scenarios.ts) and
// asks the table about every status move they make. The table only warns in the console, so this check is
// what proves it knows every move those runs make (title, cutscenes, fights, lift, extract, death, victory, descend).
import { expect, vi } from "vitest";
import { check } from "../../lib/check";
import { SCENARIOS, freshGame, playLoop } from "../../golden/scenarios";

const RUN_STATUS = "@game/lib/run-status"; // loaded by name at run time, so a version without the file is "not in version", not a crash

check({
  name: "Law 1: every status move in the golden runs is in the status table (no console warning)",
  area: "world", law: 1,
  ifBroken: "The status table would be missing a move the game really makes, so the console would warn during normal play.",
  needs: ["startDeepSignalRun", "advanceCutscene"],
  needsFiles: ["lib/run-status.ts"],
  run: async () => {
    const unknown: string[] = [];
    const seen = new Set<string>();
    let warnings = 0;
    for (const sc of SCENARIOS) {
      const g = await freshGame(sc.seed);
      const RS: any = await import(/* @vite-ignore */ RUN_STATUS);
      expect(RS.RUN_STATUSES.length, "the table lists all 12 statuses").toBe(12);
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      let last: string | null = null;
      let total = 0;
      const see = (run: any) => {
        if (last !== null && last !== run.status) {
          const pair = `${last} -> ${run.status}`;
          seen.add(pair);
          if (!RS.checkStatusMove(last, run.status)) unknown.push(`${sc.name}: ${pair}`);
        }
        last = run.status;
        return run;
      };
      await sc.go(g, {
        see,
        play: (run, frames, opts = {}) => {
          const r = playLoop(g, run, frames, total, opts, (now) => see(now));
          total += r.f;
          return r.run;
        },
      });
      warnings += warn.mock.calls.filter((c) => String(c[0]).startsWith("[run-status]")).length;
      warn.mockRestore();
    }
    expect(unknown, "status moves the table does not know").toEqual([]);
    expect(warnings, "console warnings from the status table").toBe(0);
    // the runs really do move: the table is tested on more than one screen change
    expect(seen.size, `moves seen: ${[...seen].join(", ")}`).toBeGreaterThanOrEqual(8);
  },
});
