// FLOOR 70 SWARM: start at the floor-61 link and try to get past the floor-70 boss (Dummy's Revenge and its
// Demo-Drones; the Gauntlet has an OPEN check about how many drones are alive at once).
// Starting save: level 30, every slot at upgrade 36, 624 gold = the careful/good bot at its first floor-61 start
// in the Field Test of 2026-12-25 (seed 2000).
import type { Area } from "@field/kit";

const area: Area = {
  name: "floor-70-swarm",
  about: "start at floor 61 with a matching hero, stop when the floor-70 boss is beaten",
  players: ["careful", "collector", "grinder"],
  skills: ["good"],
  seeds: 2,
  start: { floor: 61, level: 30, gold: 624, upgrades: { all: 36 }, gear: "found-on-start-floor" },
  stopAt: { floor: 70 },
  budget: { maxRuns: 60, maxGameMinutes: 90 },
  quick: { seeds: 1, maxRuns: 20, maxGameMinutes: 30 },
};
export default area;
