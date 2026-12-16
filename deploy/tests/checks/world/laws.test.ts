// AREA world: engine laws 2 and 3. Law 2: setting up a run must not edit the profile or run it was handed.
// Law 3: the same seed builds the same world, floor by floor.
import { check } from "../../lib/check";
import { frozen, noEdit } from "../../lib/freeze";
import { repeatable } from "../../lib/repeat";

check({
  name: "Law 2: building a run does not edit the profile it was handed",
  area: "world", law: 2,
  ifBroken: "Starting a run could secretly change your saved profile (gold, vault, upgrades) before you even press play.",
  needs: ["createDeepSignalRun"],
  run: ({ E, drive }) => {
    for (const floor of [1, 10, 50]) {
      const profile = frozen(drive.profileWithFloors(100));
      noEdit("createDeepSignalRun", () => E.createDeepSignalRun(profile, floor, "title"));
    }
  },
});

check({
  name: "Law 2: starting a run does not edit the run it was handed",
  area: "world", law: 2,
  ifBroken: "Pressing DEPLOY could change the title-screen run in place instead of making a new one.",
  needs: ["createDeepSignalRun", "startDeepSignalRun"],
  run: ({ E, drive }) => {
    for (const floor of [1, 10, 50]) {
      const title = frozen(E.createDeepSignalRun(drive.profileWithFloors(100), floor, "title"));
      noEdit("startDeepSignalRun", () => E.startDeepSignalRun(title, floor));
    }
  },
});

check({
  name: "Law 2: going down a floor does not edit the run it was handed",
  area: "world", law: 2,
  ifBroken: "DESCEND could change the old floor's state in place (loot, pack, enemies) while building the next one.",
  needs: ["descendToNextFloor"],
  run: ({ E, drive }) => {
    for (const floor of [1, 9, 10, 49]) {
      const run = E.createDeepSignalRun(drive.profileWithFloors(100), floor, "playing");
      const clear = frozen({ ...run, status: "floor-clear", carriedGold: 90, carriedDiamonds: 3, pickups: [{ id: 1, x: 1, y: 1, z: 0, vx: 0, vy: 0, vz: 0, goldAmount: 40 }] });
      noEdit("descendToNextFloor", () => E.descendToNextFloor(clear));
    }
  },
});

check({
  name: "Law 3: the same seed builds the same worlds (floors 1, 10 and 50), a different seed builds different ones",
  area: "world", law: 3,
  ifBroken: "The same seed would give different floors, so nobody could replay a world, and bugs could not be reproduced.",
  needs: ["createDeepSignalRun", "startDeepSignalRun"],
  run: async () => {
    await repeatable(({ E, drive }) => [1, 10, 50].map((f) => {
      const run = E.createDeepSignalRun(drive.profileWithFloors(100), f, "playing");
      return { floor: f, run, started: E.startDeepSignalRun(E.createDeepSignalRun(drive.profileWithFloors(100), f, "title"), f) };
    }));
  },
});
