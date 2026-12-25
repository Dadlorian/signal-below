// A NEW FIELD TRIP (area). Made by: node playtest/playtest.mjs new area NAME_HERE
// A field trip tests one part of the game: where the players start, who plays, and when to stop.
// Run it with: node playtest/playtest.mjs run NAME_HERE --quick   (leave out --quick for the full one)
// Testing a boss? Start on the link floor BEFORE it: floor-30 boss = start 21, stopAt 30. Floor-50 boss = 41 and 50.
import type { Area } from "@field/kit";               // the shape of an area (so the editor can help you)

const area: Area = {
  name: "NAME_HERE",                                  // must be the same as the file name
  about: "CHANGE ME: one line saying what this trip tests",    // shown by: playtest list (at most 80 letters)
  players: "all",                                     // "all", or a list like ["careful", "rusher"] (your own players too)
  skills: ["good"],                                   // ["new"], ["good"] or ["new", "good"] (quick uses good only)
  seeds: 2,                                           // how many different games EACH player plays (1 to 5)
  start: {                                            // the save they start from (leave start out = a fresh save)
    floor: 21,                                        // a signal-link floor: 1, 11, 21, 31 ... 91 (you start ON it)
    level: 15,                                        // hero level (1 to 100)
    gold: 200,                                        // gold in the bank
    upgrades: { all: 8 },                             // every slot at upgrade 8 (or one slot: { weapon: 12 })
    gear: "found-on-start-floor",                     // one piece of gear per slot made for that floor,
                                                      //   or "none" = the plain Common starter gear a new save wears
  },
  stopAt: { floor: 30 },                              // stop once this floor is cleared (the trip's goal)
  budget: { maxRuns: 40, maxGameMinutes: 60 },        // EACH game (one player, one seed): at most 40 runs / 60 minutes
                                                      //   so 2 players x 2 seeds x 40 runs = up to 160 runs in all
  quick: { seeds: 1, maxRuns: 15, maxGameMinutes: 20 },   // what --quick uses
  measures: "all",                                    // your measures to show after the report ("all" or a list)
};
export default area;                                  // the Field Test finds the area here
