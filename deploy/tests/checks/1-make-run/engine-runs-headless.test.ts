// FOUNDATION PROOF: can the game engine run with no screen, and do repeated runs match?
// (plus one tiny rule from part 5 so the "prove it can fail" test has something to catch; part 5's own folder will hold the full set)
import { expect } from "vitest";
import { check } from "../../lib/check";

const IDLE = { moveX: 0, moveY: 0, lookX: 1, lookY: 0, attack: false, guard: false, dodge: false, interact: false };

check({
  name: "A new run on floor 1 has a hero and enemies",
  part: 1,
  ifBroken: "The game could not start a floor: empty or broken level.",
  run: ({ E, S }) => {
    const run = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing");
    expect(run.status).toBe("playing");
    expect(run.enemies.length).toBeGreaterThan(0);
  },
});

check({
  name: "Idle frames keep every number a real number",
  part: 1,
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
  part: 1,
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
  part: 1,
  ifBroken: "A player could start on a floor they have not unlocked.",
  run: ({ E, S }) => {
    const run = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 50, "playing");
    expect(run.roomIndex).toBe(0);
  },
});

check({
  name: "Extract banks the gold you carried (small foundation rule for part 5)",
  part: 5,
  ifBroken: "Gold you carried out of the cave would not reach your account.",
  needs: ["extractFromCave"],
  run: ({ E, S }) => {
    const run = { ...E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing"), carriedGold: 37 };
    const out = E.extractFromCave(run);
    expect(out.profile.gold).toBe(run.profile.gold + 37);
    expect(out.carriedGold).toBe(0);
  },
});

check({
  name: "Winning the final boss banks the haul (shows n/a on versions before the fix)",
  part: 5,
  ifBroken: "A victory would lose the gold you carried.",
  needs: ["bankVictory"],
  run: ({ E, S }) => {
    const run = { ...E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing"), status: "victory-ending" as const, carriedGold: 20 };
    const out = E.bankVictory(run);
    expect(out.profile.gold).toBe(run.profile.gold + 20);
  },
});
