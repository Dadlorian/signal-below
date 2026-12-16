// AREA world: making a run. Rules for how a floor starts (create / start / skip tutorial).
import { expect } from "vitest";
import { check } from "../../lib/check";

check({
  name: "A floor you unlocked starts on that floor",
  area: "world",
  ifBroken: "Pressing PLAY on a floor you unlocked would drop you on the wrong floor.",
  run: ({ E, drive }) => {
    const run = E.createDeepSignalRun(drive.profileWithFloors(5), 3, "playing");
    expect(run.roomIndex).toBe(2);
    expect(run.startFloor).toBe(3);
    const started = E.startDeepSignalRun(run, 4);
    expect(started.roomIndex).toBe(3);
    expect(started.status).toBe("playing");
  },
});

check({
  name: "A floor you have not unlocked sends you to floor 1",
  area: "world",
  ifBroken: "You could jump to a deep floor without earning it.",
  run: ({ E, drive }) => {
    const profile = drive.profileWithFloors(3);
    const asked = E.createDeepSignalRun(profile, 7, "playing");
    expect(asked.roomIndex).toBe(0);
    expect(asked.startFloor).toBe(1);
    const started = E.startDeepSignalRun(E.createDeepSignalRun(profile, 1, "title"), 9);
    expect(started.roomIndex).toBe(0);
  },
});

check({
  name: "The run starts in the mode you asked for",
  area: "world",
  ifBroken: "The game would open on the wrong screen (title, play, cutscene).",
  run: ({ E, drive }) => {
    for (const status of ["title", "playing", "boss-intro"] as const) {
      expect(E.createDeepSignalRun(drive.profileWithFloors(1), 1, status).status).toBe(status);
    }
  },
});

check({
  name: "Every tenth floor opens with the boss cutscene",
  area: "world",
  ifBroken: "A boss floor would start with no warning, or a normal floor would show a boss intro.",
  run: ({ E, drive }) => {
    const base = E.createDeepSignalRun(drive.profileWithFloors(100), 1, "title");
    for (const floor of [10, 20, 50, 100]) {
      const s = E.startDeepSignalRun(base, floor);
      expect(s.status, `floor ${floor}`).toBe("boss-intro");
      expect(s.cutsceneTimerMs).toBeGreaterThan(0);
    }
    for (const floor of [2, 9, 11, 99]) {
      expect(E.startDeepSignalRun(base, floor).status, `floor ${floor}`).toBe("playing");
    }
  },
});

check({
  name: "A fresh floor has nothing broken in it",
  area: "world",
  law: 1,
  ifBroken: "A new floor starts with a bad number (health, gold, enemies) and may glitch right away.",
  run: ({ E, drive, problems, useSeed }) => {
    const profile = drive.profileWithFloors(100);
    for (const floor of [1, 2, 10, 25, 50, 75, 100]) {
      useSeed(floor);
      const run = E.createDeepSignalRun(profile, floor, "playing");
      expect(problems(run), `floor ${floor}`).toEqual([]);
      expect(run.carriedGold).toBe(0);
      expect(run.kills).toBe(0);
    }
  },
});

check({
  name: "Your first ever start shows the cave walk-in and a training dummy",
  area: "world",
  ifBroken: "A new player would skip the tutorial or start with no dummy to practise on.",
  run: ({ E, S }) => {
    const profile = S.createDefaultSurveyorProfile();
    const s = E.startDeepSignalRun(E.createDeepSignalRun(profile, 1, "title"));
    expect(s.status).toBe("entering-cave");
    expect(s.enemies.length).toBe(1);
    expect(s.enemies[0].kind).toBe("dummy");
  },
});

check({
  name: "Skipping the tutorial puts you on floor 1 and remembers it",
  area: "world",
  ifBroken: "The tutorial would come back every time, or skipping would leave you stuck.",
  needs: ["skipTrainingTutorial"],
  run: ({ E, S, problems }) => {
    const before = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "training");
    const after = E.skipTrainingTutorial(before);
    expect(after.status).toBe("playing");
    expect(after.roomIndex).toBe(0);
    expect(after.profile.introWatched).toBe(true);
    expect(problems(after)).toEqual([]);
  },
});

check({
  name: "Starting a floor remembers it as your last floor",
  area: "world",
  ifBroken: "The game would forget which floor you were playing.",
  run: ({ E, drive }) => {
    const base = E.createDeepSignalRun(drive.profileWithFloors(6), 1, "title");
    const s = E.startDeepSignalRun(base, 6);
    expect(s.profile.lastBattledFloor).toBe(6);
  },
});
