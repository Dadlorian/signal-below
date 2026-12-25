// M6: Deaths that gave nothing. A READ-ONLY COPY of the Field Test's own measure M6 (share of deaths that gave nothing back (no level, no new floor, no new gear, no gold)).
// The main report does NOT use this file: it calls computeMetrics in deploy/tests/field/metrics.mjs, so editing
// this file changes nothing in the report. To try a new rule, copy me:  node playtest/playtest.mjs new measure <name>
// (and delete the `core` line in your copy). The real code of M6 is in deploy/tests/field/metrics.mjs.
import { coreFor, SRC } from "@field/kit";

export default {
  name: "m6-empty-deaths",
  title: "Deaths that gave nothing",
  why: SRC.gdx,
  core: "M6",
  // the Field Test's own M6 numbers for this player/skill group
  compute: (traces, ctx) => coreFor(traces).groups[ctx.group].M6,
  // the Field Test's own M6 warnings for this group (plain sentences), or null
  warn: (value, ctx) => { const w = coreFor(ctx.traces).groups[ctx.group].warnings.filter((x) => x.id === "M6").map((x) => x.text); return w.length ? w : null; },
  show: (value) => value.share == null ? "no deaths" : `${Math.round(value.share * 100)}% of ${value.deaths} deaths gave nothing`,
};
