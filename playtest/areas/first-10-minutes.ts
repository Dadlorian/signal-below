// FIRST 10 MINUTES: a brand-new player's first ten minutes of play. Does the start pull you in?
// Watch the level-ups (M4), the rewards (M5) and whether the first floors feel too easy (M2).
import type { Area } from "@field/kit";

const area: Area = {
  name: "first-10-minutes",
  about: "a fresh save, the first 10 game-minutes: does the start pull you in?",
  players: "all",                         // every player in players/ (not the masher baseline)
  skills: ["new", "good"],                // a new player and a good player
  seeds: 3,                               // 3 different games each
  budget: { maxRuns: 40, maxGameMinutes: 10 },
  quick: { seeds: 1, maxRuns: 40, maxGameMinutes: 10 },
};
export default area;
