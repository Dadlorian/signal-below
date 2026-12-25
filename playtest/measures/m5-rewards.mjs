// M5: Reward rhythm. A READ-ONLY COPY of the Field Test's own measure M5 (rewards per game-minute, the longest stretch with nothing new, floors that give nothing new).
// The main report does NOT use this file: it calls computeMetrics in deploy/tests/field/metrics.mjs, so editing
// this file changes nothing in the report. To try a new rule, copy me:  node playtest/playtest.mjs new measure <name>
// (and delete the `core` line in your copy). The real code of M5 is in deploy/tests/field/metrics.mjs.
import { coreFor, SRC } from "@field/kit";

export default {
  name: "m5-rewards",
  title: "Reward rhythm",
  why: SRC.mesentier + "; " + SRC.gbc + "; " + SRC.a327,
  core: "M5",
  // the Field Test's own M5 numbers for this player/skill group
  compute: (traces, ctx) => coreFor(traces).groups[ctx.group].M5,
  // the Field Test's own M5 warnings for this group (plain sentences), or null
  warn: (value, ctx) => { const w = coreFor(ctx.traces).groups[ctx.group].warnings.filter((x) => x.id === "M5").map((x) => x.text); return w.length ? w : null; },
  show: (value) => `${value.perMinute} rewards/min, longest gap ${value.longestGapMin} min`,
};
