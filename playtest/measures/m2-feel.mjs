// M2: Too hard / too easy / flow. A READ-ONLY COPY of the Field Test's own measure M2 (for each floor: share of tries that felt anxious (death or near-death), bored (quick and untouched) or in flow).
// The main report does NOT use this file: it calls computeMetrics in deploy/tests/field/metrics.mjs, so editing
// this file changes nothing in the report. To try a new rule, copy me:  node playtest/playtest.mjs new measure <name>
// (and delete the `core` line in your copy). The real code of M2 is in deploy/tests/field/metrics.mjs.
import { coreFor, SRC } from "@field/kit";

export default {
  name: "m2-feel",
  title: "Too hard / too easy / flow",
  why: SRC.flow,
  core: "M2",
  // the Field Test's own M2 numbers for this player/skill group
  compute: (traces, ctx) => coreFor(traces).groups[ctx.group].M2,
  // the Field Test's own M2 warnings for this group (plain sentences), or null
  warn: (value, ctx) => { const w = coreFor(ctx.traces).groups[ctx.group].warnings.filter((x) => x.id === "M2").map((x) => x.text); return w.length ? w : null; },
  show: (value) => `${Object.values(value.feel).filter(Boolean).length} floors measured`,
};
