// FOUNDATION PROOF: can the game engine run with no screen, and do repeated runs match?
import { describe, it, expect } from "vitest";
import { useSeed } from "../lib/setup";
import { createDeepSignalRun, stepDeepSignalRun } from "@game/lib/deep-signal-engine";
import { createDefaultSurveyorProfile } from "@game/lib/deep-signal-store";

const IDLE = { moveX: 0, moveY: 0, lookX: 1, lookY: 0, attack: false, guard: false, dodge: false, interact: false };

function playIdle(frames: number) {
  useSeed(777);
  let run = createDeepSignalRun(createDefaultSurveyorProfile(), 1, "playing");
  for (let i = 0; i < frames; i++) run = stepDeepSignalRun(run, IDLE, 16);
  return run;
}

describe("the engine runs without a screen", () => {
  it("makes a run on floor 1 with a hero and enemies", () => {
    const run = createDeepSignalRun(createDefaultSurveyorProfile(), 1, "playing");
    expect(run.status).toBe("playing");
    expect(run.enemies.length).toBeGreaterThan(0);
  });
  it("plays 300 idle frames and every number stays a real number", () => {
    const run = playIdle(300);
    const bad: string[] = [];
    const walk = (o: unknown, path: string) => {
      if (typeof o === "number" && !Number.isFinite(o)) bad.push(path);
      else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, path + "." + k);
    };
    walk(run.player, "player");
    expect(bad).toEqual([]);
  });
  it("the same seed gives the same game twice", () => {
    const a = playIdle(200), b = playIdle(200);
    expect([a.player.x, a.player.y, a.enemies.length, a.kills]).toEqual([b.player.x, b.player.y, b.enemies.length, b.kills]);
  });
});
