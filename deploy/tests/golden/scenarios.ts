// The golden scripted runs, in one place. Used by golden/record.test.ts (writes the fingerprints) and by
// checks/world/status-moves.test.ts (walks the same runs and watches every status move). Nothing here judges or writes files.
//
// What is fixed from the outside (his code is not touched):
//   - Math.random: a seeded sequence (lib/setup makeRandom), new seed per scenario.
//   - Date.now and performance.now: a fixed clock (vi.spyOn). The engine reads Date.now only for gear id labels and boss event stamps.
//   - the engine's id counter (nextEntityId, a module variable that only goes up): it cannot be reset from outside, so every
//     scenario loads a FRESH copy of the game (vi.resetModules, the same trick as lib/repeat.ts). The counter then starts at 1
//     every time and ids are compared as they are (no normalising needed). Same for the boss swipe memory and other module state.
//   - the save box: the pretend localStorage from lib/setup, emptied per scenario.
import { vi, expect } from "vitest";
import { useSeed, storage, FIXED_NOW } from "../lib/setup";

export const DT = 16;

// ---------- a fresh, repeatable game ----------
export async function freshGame(seed: number) {
  vi.resetModules();
  storage.clear();
  useSeed(seed);
  vi.spyOn(Date, "now").mockImplementation(() => FIXED_NOW);
  vi.spyOn(performance, "now").mockImplementation(() => 0);
  const E: any = await import("@game/lib/deep-signal-engine");
  const S: any = await import("@game/lib/deep-signal-store");
  const drive: any = await import("../lib/drive");
  return { E, S, drive };
}

/** A profile with floors 1..100 unlocked and the intro watched, at a chosen level and stat points. */
export function hero(drive: any, level: number, dmg = 0, hp = 0, agi = 0) {
  const base = drive.profileWithFloors(100);
  return { ...base, level, stats: { damagePoints: dmg, healthPoints: hp, agilityPoints: agi } };
}

// ---------- the fixed input script ----------
// A pure function of the frame number and what is on screen: no random numbers of its own, so the same game gives the same buttons.
export function script(run: any, f: number) {
  const p = run.player;
  let near: any = null, bd = Infinity;
  for (const e of run.enemies) { if (e.kind === "dummy") continue; const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; near = e; } }
  let tx = 690, ty = 200;
  if (near) { tx = near.x; ty = near.y; }
  else if (run.pickups.length) { tx = run.pickups[0].x; ty = run.pickups[0].y; }
  const dx = tx - p.x, dy = ty - p.y, l = Math.hypot(dx, dy) || 1;
  let mx = near && bd < 34 ? 0 : dx / l, my = near && bd < 34 ? 0 : dy / l;
  if (f % 240 >= 200) { const s = f % 480 >= 240 ? 1 : -1; mx = -dy / l * s; my = dx / l * s; } // side-step now and then (gets round pillars)
  return {
    moveX: mx, moveY: my, lookX: dx / l, lookY: dy / l,
    attack: near ? bd < 70 && f % 2 === 0 : false,
    guard: f % 120 >= 100 && f % 120 < 112,
    dodge: f % 150 === 75,
    interact: f % 50 === 0,
  };
}

export type PlayOpts = { stop?: (r: any) => boolean; before?: (r: any, f: number) => any };

/** The frame loop: `frames` frames (or until `stop` says so). `startF` is how many frames this scenario already played (the script's clock).
 *  `onFrame(run, f)` sees every new run. Returns the last run and how many frames were played. */
export function playLoop(g: any, run: any, frames: number, startF: number, opts: PlayOpts, onFrame: (run: any, f: number) => void) {
  let f = 0;
  for (; f < frames; f++) {
    if (opts.before) run = opts.before(run, f);
    run = g.drive.frame(run, run.status === "playing" ? script(run, startF + f) : {}, DT);
    onFrame(run, f);
    if (opts.stop && opts.stop(run)) { f++; break; }
  }
  return { run, f };
}

export const killAll = (r: any) => ({ ...r, enemies: r.enemies.map((e: any) => ({ ...e, health: 1, x: Math.min(e.x, r.player.x + 40), y: r.player.y })) });

/** What a scenario is handed: `play` runs frames, `see` is told about every run made outside the frame loop (button presses). */
export interface Driver { play(run: any, frames: number, opts?: PlayOpts): any; see(run: any): any; }
type G = Awaited<ReturnType<typeof freshGame>>;
export interface Scenario { title: string; name: string; about: string; seed: number; go(g: G, d: Driver): any; }

// ---------- the scenarios ----------
export const SCENARIOS: Scenario[] = [
  {
    title: "golden: floor 1 (no boss), 600 frames", name: "floor-01", seed: 101,
    about: "Floor 1 from PLAY, a level-1 hero, 600 frames of the input script.",
    go(g, d) {
      let run = d.see(g.E.createDeepSignalRun(hero(g.drive, 1), 1, "title"));
      run = d.see(g.E.startDeepSignalRun(run, 1));
      return d.play(run, 600);
    },
  },
  {
    title: "golden: floor 10 boss fight, 900 frames", name: "floor-10-boss", seed: 202,
    about: "Floor 10 from PLAY (boss intro cutscene, then the fight), a level-12 hero, 900 frames.",
    go(g, d) {
      let run = d.see(g.E.createDeepSignalRun(hero(g.drive, 12, 6, 4, 2), 10, "title"));
      run = d.see(g.E.startDeepSignalRun(run, 10));
      expect(run.status).toBe("boss-intro");
      return d.play(run, 900);
    },
  },
  {
    title: "golden: floor 70 boss (Demo-Drone swarm), 900 frames", name: "floor-70", seed: 303,
    about: "Floor 70 from PLAY, a level-50 hero, 900 frames (the drone swarm boss).",
    go(g, d) {
      let run = d.see(g.E.createDeepSignalRun(hero(g.drive, 50, 30, 20, 8), 70, "title"));
      run = d.see(g.E.startDeepSignalRun(run, 70));
      return d.play(run, 900, { stop: (r) => r.status === "defeated" });
    },
  },
  {
    title: "golden: extract ending (clear floor 2, ride the lift, EXTRACT)", name: "extract", seed: 404,
    about: "Floor 2, a level-8 hero; after 300 frames every enemy is set to 1 HP in front of the hero; walk to the lift, press EXTRACT.",
    go(g, d) {
      let run = d.see(g.E.createDeepSignalRun(hero(g.drive, 8, 4, 2, 0), 2, "title"));
      run = d.see(g.E.startDeepSignalRun(run, 2));
      run = d.play(run, 300);
      run = d.see(killAll(run));
      run = d.play(run, 900, { stop: (r) => r.status === "floor-clear" || r.status === "defeated" });
      expect(run.status, "the extract scenario must reach the lift").toBe("floor-clear");
      run = d.see(g.drive.atFloorClear(run, "extract"));
      expect(run.status).toBe("escaped");
      return run;
    },
  },
  {
    title: "golden: death ending (a level-1 hero on floor 50)", name: "death", seed: 505,
    about: "Floor 50, a level-1 hero with 40 gold carried, played until the suit is lost (max 3000 frames).",
    go(g, d) {
      let run = d.see(g.E.createDeepSignalRun(hero(g.drive, 1), 50, "title"));
      run = d.see(g.E.startDeepSignalRun(run, 50));
      run = d.see({ ...run, carriedGold: 40 });
      run = d.play(run, 3000, { stop: (r) => r.status === "defeated" });
      expect(run.status, "the death scenario must end in defeat").toBe("defeated");
      return run;
    },
  },
  {
    title: "golden: victory ending (floor 100 boss beaten, banked)", name: "victory", seed: 606,
    about: "Floor 100, a level-60 hero; after 200 frames the boss is set to 1 HP in front of the hero; lore, lift, victory, bank.",
    go(g, d) {
      let run = d.see(g.E.createDeepSignalRun(hero(g.drive, 60, 40, 30, 10), 100, "title"));
      run = d.see(g.E.startDeepSignalRun(run, 100));
      run = d.play(run, 200, { stop: (r) => r.status === "defeated" });
      run = d.see(killAll(run));
      run = d.play(run, 1500, { stop: (r) => r.status === "victory-ending" || r.status === "defeated" });
      expect(run.status, "the victory scenario must reach the ending").toBe("victory-ending");
      return d.see(g.E.bankVictory(run));
    },
  },
  {
    title: "golden: descend (floor 9 cleared, DESCEND to the floor 10 boss), 400 frames", name: "descend", seed: 707,
    about: "Floor 9, a level-10 hero; enemies set to 1 HP at frame 100; lift, DESCEND (keeps 25%), 400 frames on floor 10.",
    go(g, d) {
      let run = d.see(g.E.createDeepSignalRun(hero(g.drive, 10, 5, 3, 1), 9, "title"));
      run = d.see(g.E.startDeepSignalRun(run, 9));
      run = d.play(run, 100);
      run = d.see(killAll(run));
      run = d.play(run, 900, { stop: (r) => r.status === "floor-clear" || r.status === "defeated" });
      expect(run.status, "the descend scenario must reach the lift").toBe("floor-clear");
      run = d.see(g.drive.atFloorClear(run, "descend"));
      return d.play(run, 400);
    },
  },
];
