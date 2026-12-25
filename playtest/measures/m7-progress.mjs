// M7: Progress and plateaus. A READ-ONLY COPY of the Field Test's own measure M7 (runs in a row without reaching a new floor, and how much of the playtime that is).
// The main report does NOT use this file: it calls computeMetrics in deploy/tests/field/metrics.mjs, so editing
// this file changes nothing in the report. To try a new rule, copy me:  node playtest/playtest.mjs new measure <name>
// (and delete the `core` line in your copy). The real code of M7 is in deploy/tests/field/metrics.mjs.
import { coreFor, SRC } from "@field/kit";

export default {
  name: "m7-progress",
  title: "Progress and plateaus",
  why: SRC.crawford,
  core: "M7",
  // the Field Test's own M7 numbers for this player/skill group
  compute: (traces, ctx) => coreFor(traces).groups[ctx.group].M7,
  // the Field Test's own M7 warnings for this group (plain sentences), or null
  warn: (value, ctx) => { const w = coreFor(ctx.traces).groups[ctx.group].warnings.filter((x) => x.id === "M7").map((x) => x.text); return w.length ? w : null; },
  show: (value) => `up to ${value.plateauRuns} runs with no new floor`,
};
