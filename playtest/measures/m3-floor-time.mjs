// M3: Time and tries per floor. A READ-ONLY COPY of the Field Test's own measure M3 (seconds to clear each floor, and how many tries before the first clear).
// The main report does NOT use this file: it calls computeMetrics in deploy/tests/field/metrics.mjs, so editing
// this file changes nothing in the report. To try a new rule, copy me:  node playtest/playtest.mjs new measure <name>
// (and delete the `core` line in your copy). The real code of M3 is in deploy/tests/field/metrics.mjs.
import { coreFor, SRC } from "@field/kit";

export default {
  name: "m3-floor-time",
  title: "Time and tries per floor",
  why: SRC.polito,
  core: "M3",
  // the Field Test's own M3 numbers for this player/skill group
  compute: (traces, ctx) => coreFor(traces).groups[ctx.group].M3,
  // the Field Test's own M3 warnings for this group (plain sentences), or null
  warn: (value, ctx) => { const w = coreFor(ctx.traces).groups[ctx.group].warnings.filter((x) => x.id === "M3").map((x) => x.text); return w.length ? w : null; },
  show: (value) => `${Object.values(value).filter(Boolean).length} floors timed`,
};
