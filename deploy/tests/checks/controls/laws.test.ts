// AREA controls: engine laws 2 and 3 for the frame step (the game's heartbeat).
import { check } from "../../lib/check";
import { frozen, noEdit } from "../../lib/freeze";
import { repeatable } from "../../lib/repeat";

/** A fixed button script (no randomness): walk, swing, guard, dodge and use, in turns. */
const script = (f: number) => ({
  moveX: [1, 1, 0, -1, 0, 1][Math.floor(f / 7) % 6], moveY: [0, 1, -1, 0, 1, 0][Math.floor(f / 11) % 6],
  lookX: f % 2 ? 1 : -0.5, lookY: f % 3 ? 0 : 1,
  attack: f % 10 < 4, guard: f % 37 > 30, dodge: f % 29 === 0, interact: f % 17 === 0,
});

check({
  name: "Law 2: the frame step does not edit the run it was handed (120 frames of walking, swinging, guarding, dodging)",
  area: "controls", law: 2,
  ifBroken: "A frame could change the previous frame's state in place, so the screen and the engine would disagree about what happened.",
  needs: ["stepDeepSignalRun"],
  run: ({ E, drive }) => {
    for (const floor of [1, 10]) {
      let run: any = frozen(E.createDeepSignalRun(drive.profileWithFloors(100), floor, "playing"));
      for (let f = 0; f < 120; f++) {
        const input = frozen({ ...drive.IDLE, ...script(f) });
        run = frozen(noEdit("stepDeepSignalRun", () => drive.frame(run, input)));
      }
    }
  },
});

check({
  name: "Law 3: the same seed and the same buttons give the same 300 frames, a different seed does not",
  area: "controls", law: 3,
  ifBroken: "Two runs with the same seed and the same button presses would play out differently, so nothing could be replayed or tested.",
  needs: ["stepDeepSignalRun"],
  run: async () => {
    await repeatable(({ E, drive }) => {
      let run: any = E.createDeepSignalRun(drive.profileWithFloors(100), 5, "playing");
      const trace: number[] = [];
      for (let f = 0; f < 300; f++) { run = drive.frame(run, script(f)); trace.push(run.player.x, run.player.y, run.player.health, run.enemies.length); }
      return { run, trace };
    });
  },
});
