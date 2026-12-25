// A NEW FIELD TRIP (area). Made by: node playtest/playtest.mjs new area NAME_HERE
// A field trip tests one part of the game: where the players start, who plays, and when to stop.
// Run it with: node playtest/playtest.mjs run NAME_HERE --quick   (leave out --quick for the full one)
import type { Area } from "@field/kit";               // the shape of an area (so the editor can help you)

const area: Area = {
  name: "NAME_HERE",                                  // must be the same as the file name
  about: "CHANGE ME: one line saying what this trip tests",    // shown by: playtest list (at most 80 letters)
  players: "all",                                     // "all", or a list like ["careful", "rusher"]
  skills: ["good"],                                   // ["new"], ["good"] or ["new", "good"] (quick uses good only)
  seeds: 2,                                           // how many different games per player (1 to 5)
  start: {                                            // the save they start from (leave start out = a fresh save)
    floor: 21,                                        // a signal-link floor: 1, 11, 21, 31 ... 91
    level: 15,                                        // hero level (1 to 100)
    gold: 200,                                        // gold in the bank
    upgrades: { all: 8 },                             // every slot at upgrade 8 (or one slot: { weapon: 12 })
    gear: "found-on-start-floor",                     // one piece of gear per slot made for that floor, or "none"
  },
  stopAt: { floor: 30 },                              // stop once this floor is cleared (the trip's goal)
  budget: { maxRuns: 40, maxGameMinutes: 60 },        // the full trip: at most this many runs / game-minutes
  quick: { seeds: 1, maxRuns: 15, maxGameMinutes: 20 },   // what --quick uses
  measures: "all",                                    // your measures to show after the report ("all" or a list)
};
export default area;                                  // the Field Test finds the area here
