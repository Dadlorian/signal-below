// Extract basics: the first two small rules for what you carry out of a Cave.
import { expect } from "vitest";
import { check } from "../../lib/check";

const IDLE = { moveX: 0, moveY: 0, lookX: 1, lookY: 0, attack: false, guard: false, dodge: false, interact: false };

check({
  name: "Extract banks the gold you carried (small foundation rule)",
  area: "rewards",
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
  area: "rewards",
  ifBroken: "A victory would lose the gold you carried.",
  needs: ["bankVictory"],
  run: ({ E, S }) => {
    const run = { ...E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing"), status: "victory-ending" as const, carriedGold: 20 };
    const out = E.bankVictory(run);
    expect(out.profile.gold).toBe(run.profile.gold + 20);
  },
});
