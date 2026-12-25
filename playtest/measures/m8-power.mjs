// M8: Power: in the run vs carried. A READ-ONLY COPY of the Field Test's own measure M8 (how much of the hero's power comes from this run versus what was carried in from before).
// The main report does NOT use this file: it calls computeMetrics in deploy/tests/field/metrics.mjs, so editing
// this file changes nothing in the report. To try a new rule, copy me:  node playtest/playtest.mjs new measure <name>
// (and delete the `core` line in your copy). The real code of M8 is in deploy/tests/field/metrics.mjs.
import { coreFor, SRC } from "@field/kit";

export default {
  name: "m8-power",
  title: "Power: in the run vs carried",
  why: SRC.gdx,
  core: "M8",
  // the Field Test's own M8 numbers for this player/skill group
  compute: (traces, ctx) => coreFor(traces).groups[ctx.group].M8,
  // the Field Test's own M8 warnings for this group (plain sentences), or null
  warn: (value, ctx) => { const w = coreFor(ctx.traces).groups[ctx.group].warnings.filter((x) => x.id === "M8").map((x) => x.text); return w.length ? w : null; },
  show: (value) => value.inRun == null ? "?" : `${Math.round(value.inRun * 100)}% of power found in the run`,
};
