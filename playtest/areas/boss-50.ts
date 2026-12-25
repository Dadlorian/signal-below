// BOSS 50: start at the floor-41 link and try to beat the floor-50 boss.
// The starting save (level 21, every slot at upgrade 13, 131 gold) is what the careful/good bot had when it
// first started from floor 41 in the Field Test of 2026-12-25 (seed 2000). Floor 50 was in today's top 5 (M2).
import type { Area } from "@field/kit";

const area: Area = {
  name: "boss-50",
  about: "start at floor 41 with a matching hero, stop when the floor-50 boss is beaten",
  players: ["careful", "collector", "grinder", "rusher"],
  skills: ["new", "good"],
  seeds: 2,
  start: { floor: 41, level: 21, gold: 131, upgrades: { all: 13 }, gear: "found-on-start-floor" },
  stopAt: { floor: 50 },
  budget: { maxRuns: 60, maxGameMinutes: 90 },
  quick: { seeds: 1, maxRuns: 20, maxGameMinutes: 30 },
};
export default area;
