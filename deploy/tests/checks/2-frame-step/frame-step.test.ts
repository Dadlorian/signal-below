// PART 2: The frame step. One call = one screen frame.
import { expect } from "vitest";
import { check } from "../../lib/check";

const IDLE = { moveX: 0, moveY: 0, lookX: 1, lookY: 0, attack: false, guard: false, dodge: false, interact: false };

check({
  name: "Menus and cutscenes do not move when the game steps",
  part: 2,
  ifBroken: "The game would run fights while you are on a menu or result screen.",
  run: ({ E, drive }) => {
    for (const status of ["title", "floor-clear", "defeated", "boss-lore", "victory-ending"] as const) {
      const run = { ...E.createDeepSignalRun(drive.profileWithFloors(1), 1, "playing"), status };
      expect(E.stepDeepSignalRun(run, IDLE, 16), status).toBe(run);
    }
  },
});

check({
  name: "Time played goes up by the frame time",
  part: 2,
  ifBroken: "Your play-time counter would stand still or run too fast.",
  run: ({ E, drive }) => {
    let run = E.createDeepSignalRun(drive.profileWithFloors(1), 1, "playing");
    const t0 = run.profile.totalTimePlayedMs;
    for (let i = 0; i < 10; i++) run = E.stepDeepSignalRun(run, IDLE, 16);
    expect(run.profile.totalTimePlayedMs - t0).toBe(160);
  },
});

check({
  name: "A huge lag spike counts as a short frame",
  part: 2,
  ifBroken: "After the computer freezes for a second, enemies could jump across the room or teleport through you.",
  run: ({ E, drive, problems }) => {
    const run = E.createDeepSignalRun(drive.profileWithFloors(1), 1, "playing");
    const out = E.stepDeepSignalRun(run, IDLE, 9999);
    expect(out.profile.totalTimePlayedMs - run.profile.totalTimePlayedMs).toBe(50);
    expect(problems(out)).toEqual([]);
  },
});

check({
  name: "A negative frame time never rewinds the game",
  part: 2,
  ifBroken: "A clock hiccup could run the game backwards and break timers.",
  run: ({ E, drive, problems }) => {
    const run = E.createDeepSignalRun(drive.profileWithFloors(1), 1, "playing");
    const out = E.stepDeepSignalRun(run, IDLE, -500);
    expect(out.profile.totalTimePlayedMs).toBe(run.profile.totalTimePlayedMs);
    expect(problems(out)).toEqual([]);
  },
});

check({
  name: "A broken frame time (not a number) does not wreck the hero",
  part: 2,
  ifBroken: "One bad clock reading could turn your hero's numbers into NaN and freeze the game.",
  open: "stepDeepSignalRun clamps dt with Math.min(50, Math.max(0, dt)); NaN passes straight through (E:1622). The screen only sends real numbers, so low risk.",
  run: ({ E, drive, problems }) => {
    let run = E.createDeepSignalRun(drive.profileWithFloors(1), 1, "playing");
    run = E.stepDeepSignalRun(run, IDLE, NaN);
    run = E.stepDeepSignalRun(run, IDLE, 16);
    expect(problems(run)).toEqual([]);
  },
});

check({
  name: "Standing still on an empty floor costs no health",
  part: 2,
  ifBroken: "The hero would lose health for nothing, even with no enemy around.",
  run: ({ E, drive }) => {
    let run: any = E.createDeepSignalRun(drive.profileWithFloors(1), 1, "playing");
    run = { ...run, enemies: [] };
    const hp = run.player.health;
    for (let i = 0; i < 120; i++) run = drive.frame(run, {});
    expect(run.player.health).toBe(hp);
  },
});

check({
  name: "Random button mashing never breaks the game (40 runs x 600 frames)",
  part: 2,
  ifBroken: "Some mix of buttons breaks the game: bad numbers, gold below zero, health out of range.",
  run: ({ E, drive, problems, useSeed }) => {
    const profile = drive.profileWithFloors(100);
    const started = Date.now;
    const t0 = performance.now();
    for (let seed = 1; seed <= 40; seed++) {
      useSeed(seed * 101);
      const floor = 1 + ((seed * 7) % 100);
      let run: any = E.startDeepSignalRun(E.createDeepSignalRun(profile, floor, "title"), floor);
      for (let f = 0; f < 600; f++) {
        const r = Math.random;
        const input = {
          moveX: Math.round(r() * 2 - 1), moveY: Math.round(r() * 2 - 1),
          lookX: r() * 2 - 1, lookY: r() * 2 - 1,
          attack: r() < 0.4, guard: r() < 0.15, dodge: r() < 0.1, interact: r() < 0.1,
        };
        run = drive.frame(run, input, 8 + Math.floor(r() * 40));
        const bad = problems(run);
        if (bad.length) expect(bad, `seed ${seed}, floor ${floor}, frame ${f}`).toEqual([]);
      }
    }
    void started;
    expect(performance.now() - t0).toBeLessThan(15000);
  },
});
