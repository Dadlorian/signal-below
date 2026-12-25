// A NEW MEASURE. Made by: node playtest/playtest.mjs new measure NAME_HERE
// A measure reads the traces (everything the bots did, see deploy/tests/field/trace-format.md) of ONE player
// group (like careful/good) and gives back a number. warn says when that number looks like a problem.
// Rules: same traces in = same answer out. No clock, no random numbers, no files.
// Good to know: events are not linked to each other. A "chest" event and the "loot" events after it do not say
// that the loot came from that chest (chest loot falls on the floor and is picked up later), so a match by
// "same run and floor" is a guess. Say so in why.
import { attemptsOf, median } from "@field/kit";      // helpers: every floor try of a trace; the middle number

export default {
  name: "NAME_HERE",                                  // must be the same as the file name
  title: "CHANGE ME: a short label",                  // shown in the report (at most 40 letters)
  why: "my own idea",                                 // where the idea comes from: a source, or "my own idea"
  compute(traces, ctx) {                              // traces of one group; ctx.group says which (careful/good)
    const deaths = traces.map(                        // for every campaign (trace) in the group...
      (t) => attemptsOf(t).filter((a) => a.boss && a.outcome === "died").length);  // ...count the deaths on boss floors
    return median(deaths);                            // CHANGE ME: the number you care about
  },                                                  // give back null when there is nothing to count (no chests, say):
                                                      //   the report then says "no data" instead of "null%"
  warn(value, ctx) {                                  // value = what compute gave back (never null here)
    if (value > 10)                                   // CHANGE ME: when is it a problem?
      return `About ${value} boss deaths per campaign. A player might give up.`;   // one plain sentence
    return null;                                      // null = all fine
  },
  show: (value) => `${value} boss deaths per campaign`,   // one short line for the report (at most 60 letters)
};
