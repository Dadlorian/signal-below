// FOUNDATION PROOF: can the game engine run with no screen, and do repeated runs match?
// (plus two tiny rewards rules so the "prove it can fail" test has something to catch; the full set lives in checks/rewards)
import { expect } from "vitest";
import { check } from "../../lib/check";

const IDLE = { moveX: 0, moveY: 0, lookX: 1, lookY: 0, attack: false, guard: false, dodge: false, interact: false };

check({
  name: "A new run on floor 1 has a hero and enemies",
  area: "world",
  ifBroken: "The game could not start a floor: empty or broken level.",
  run: ({ E, S }) => {
    const run = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing");
    expect(run.status).toBe("playing");
    expect(run.enemies.length).toBeGreaterThan(0);
  },
});

check({
  name: "Idle frames keep every number a real number",
  area: "world",
  law: 1,
  ifBroken: "A number turns into NaN or Infinity and the hero or enemies can vanish or freeze.",
  run: ({ E, S, useSeed, problems }) => {
    useSeed(777);
    let run = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing");
    for (let i = 0; i < 300; i++) run = E.stepDeepSignalRun(run, IDLE, 16);
    expect(problems(run)).toEqual([]);
  },
});

check({
  name: "The same seed plays the same game twice",
  area: "world",
  ifBroken: "Runs are no longer repeatable, so a test (or a bug report) cannot be replayed.",
  run: ({ E, S, useSeed }) => {
    const play = () => {
      useSeed(777);
      let run = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing");
      for (let i = 0; i < 200; i++) run = E.stepDeepSignalRun(run, IDLE, 16);
      return [run.player.x, run.player.y, run.enemies.length, run.kills];
    };
    expect(play()).toEqual(play());
  },
});

check({
  name: "Asking for a locked floor starts floor 1",
  area: "world",
  ifBroken: "A player could start on a floor they have not unlocked.",
  run: ({ E, S }) => {
    const run = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 50, "playing");
    expect(run.roomIndex).toBe(0);
  },
});
