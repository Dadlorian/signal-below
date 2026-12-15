// Drives a run the way the screen does. Pure functions: they return a new run, never touch the screen.
import * as E from "@game/lib/deep-signal-engine";
import * as S from "@game/lib/deep-signal-store";

export const IDLE = { moveX: 0, moveY: 0, lookX: 1, lookY: 0, attack: false, guard: false, dodge: false, interact: false };
export type Input = typeof IDLE;

/** One screen frame. playing -> step; boss-intro / boss-dying / entering-cave -> advanceCutscene; boss-lore -> acknowledge. Other statuses come back unchanged. */
export function frame(run: any, input: Partial<Input> = {}, dtMs = 16): any {
  const inp = { ...IDLE, ...input };
  switch (run.status) {
    case "playing": case "training": return E.stepDeepSignalRun(run, inp, dtMs);
    case "boss-intro": case "boss-dying": case "entering-cave": return E.advanceCutscene(run, dtMs);
    case "boss-lore": return E.acknowledgeBossLore(run);
    default: return run;
  }
}

/** Put a run in the "floor clear" state and press the button: DESCEND or EXTRACT. */
export function atFloorClear(run: any, choice: "descend" | "extract"): any {
  const cleared = run.status === "floor-clear" ? run : { ...run, status: "floor-clear" };
  return choice === "descend" ? E.descendToNextFloor(cleared) : E.extractFromCave(cleared);
}

/** A profile that has watched the intro and unlocked floors 1..n. */
export function profileWithFloors(n: number): any {
  const base = S.createDefaultSurveyorProfile();
  return { ...base, introWatched: true, unlockedSignalLinks: Array.from({ length: n }, (_, i) => i + 1), deepestFloor: Math.max(base.deepestFloor, n) };
}
