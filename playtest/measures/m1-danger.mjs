// M1: Danger per floor. A READ-ONLY COPY of the Field Test's own measure M1 (how often a try on each floor ends in death (the hazard), and the danger spikes).
// The main report does NOT use this file: it calls computeMetrics in deploy/tests/field/metrics.mjs, so editing
// this file changes nothing in the report. To try a new rule, copy me:  node playtest/playtest.mjs new measure <name>
// (and delete the `core` line in your copy). The real code of M1 is in deploy/tests/field/metrics.mjs.
import { coreFor, SRC } from "@field/kit";

export default {
  name: "m1-danger",
  title: "Danger per floor",
  why: SRC.isaksen + "; " + SRC.politowski,
  core: "M1",
  // the Field Test's own M1 numbers for this player/skill group
  compute: (traces, ctx) => coreFor(traces).groups[ctx.group].M1,
  // the Field Test's own M1 warnings for this group (plain sentences), or null
  warn: (value, ctx) => { const w = coreFor(ctx.traces).groups[ctx.group].warnings.filter((x) => x.id === "M1").map((x) => x.text); return w.length ? w : null; },
  show: (value) => value.spikes.length ? `spikes on floor ${value.spikes.join(", ")}` : "no danger spikes",
};
