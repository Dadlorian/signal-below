// DEEP GEAR: start at the floor-51 link wearing fresh floor-51 gear and see how floors 51-60 feel.
// From the game review of 2026-12-24 (fix sheet card 6, "Deep floors: enemies hit harder when your attack goes
// up"): is it the gear, the upgrades or the enemies that make the deep floors hard? Copy this file and change
// one thing (the upgrades, the level, or gear: "none") to see which one moves the numbers.
// Starting save: level 25, every slot at upgrade 20, 615 gold = the careful/good bot at its first floor-51 start
// in the Field Test of 2026-12-25 (seed 2000).
import type { Area } from "@field/kit";

const area: Area = {
  name: "deep-gear",
  about: "start at floor 51 in fresh floor-51 gear: how do floors 51-60 feel?",
  players: "all",
  skills: ["good"],
  seeds: 2,
  start: { floor: 51, level: 25, gold: 615, upgrades: { all: 20 }, gear: "found-on-start-floor" },
  stopAt: { floor: 60 },
  budget: { maxRuns: 60, maxGameMinutes: 90 },
  quick: { seeds: 1, maxRuns: 20, maxGameMinutes: 30 },
};
export default area;
