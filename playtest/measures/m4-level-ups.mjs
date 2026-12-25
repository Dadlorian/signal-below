// M4: Level-up rhythm. A READ-ONLY COPY of the Field Test's own measure M4 (minutes between level-ups, and whether each one takes about as long as the one before).
// The main report does NOT use this file: it calls computeMetrics in deploy/tests/field/metrics.mjs, so editing
// this file changes nothing in the report. To try a new rule, copy me:  node playtest/playtest.mjs new measure <name>
// (and delete the `core` line in your copy). The real code of M4 is in deploy/tests/field/metrics.mjs.
import { coreFor, SRC } from "@field/kit";

export default {
  name: "m4-level-ups",
  title: "Level-up rhythm",
  why: SRC.gbc,
  core: "M4",
  // the Field Test's own M4 numbers for this player/skill group
  compute: (traces, ctx) => coreFor(traces).groups[ctx.group].M4,
  // the Field Test's own M4 warnings for this group (plain sentences), or null
  warn: (value, ctx) => { const w = coreFor(ctx.traces).groups[ctx.group].warnings.filter((x) => x.id === "M4").map((x) => x.text); return w.length ? w : null; },
  show: (value) => `${value.count} level-ups, ${value.earlyMinutes} min early, ${value.healthy === false ? "bumpy" : "smooth"}`,
};
