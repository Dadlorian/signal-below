// GEAR-SHARE: how much of a hero's power comes from worn gear vs from level-ups and slot upgrades.
//
// WHY this exists: the Field Test's M5 says "Only 4% of the gear found ever got worn, so most finds change
// nothing", but it counts DROPS, not POWER. It never answers the question a player would ask: "does the loot
// I pick up actually make me stronger?" Dropped gear competes with slot upgrades for the same gold, so if
// slot upgrades win, every gear drop is wasted gold AND a wasted drop.
//
// This measure answers it from the trace: for each campaign, the share of the final power index that came
// from worn gear. The trace has the power index before and after every town action (equip / upgrade / sell),
// so we can attribute the gain.
//
// LIMITATIONS (honest): events are not linked to each other. We match a "town" action to the change it made by
// comparing powerBefore/powerAfter on that same event, which is safe because those two numbers are on the event
// itself. We do NOT try to link a loot event to the equip event that wore it: loot falls on the floor and is
// picked up later, so "same run and floor" would be a guess. The gear share is therefore an upper bound on
// what gear contributed: it counts power gained while gear was being swapped, and cannot separate "gear got
// better" from "the slot upgrade made the hero better in the same town phase".
//
// SOURCE: my own idea (started from the Field Test's M5 warning "Only 4% of the gear found ever got worn",
// which counts drops rather than power).
import { median } from "@field/kit";

/** the share of power that gear gave, per campaign (0..1), or null when the campaign told us nothing */
function gearShare(t) {
  const towns = (t.events || []).filter((e) => e.type === "town");
  if (!towns.length) return null;

  let gearGain = 0;
  let totalGain = 0;
  for (const e of towns) {
    const before = e.powerBefore;
    const after = e.powerAfter;
    if (typeof before !== "number" || typeof after !== "number") continue;
    const gain = after - before;
    if (gain <= 0) continue;
    totalGain += gain;
    // an equip action changed the worn gear: the power it added came from gear
    if (e.action === "equip") gearGain += gain;
  }
  if (totalGain <= 0) return null;
  return gearGain / totalGain;
}

export default {
  name: "gear-share",
  title: "Power from worn gear",
  why: "my own idea (from the Field Test's M5 warning that only 4% of gear found is ever worn: drops, not power)",
  compute(traces) {
    const shares = traces.map(gearShare).filter((x) => x != null);
    if (!shares.length) return null;
    return {
      share: median(shares),
      campaigns: shares.length,
      // how much gear was actually put on, and how much gear was found, per campaign
      worn: median(traces.map((t) => (t.events || []).filter((e) => e.type === "town" && e.action === "equip").reduce((s, e) => s + (e.changed || 0), 0))),
      found: median(traces.map((t) => (t.events || []).filter((e) => e.type === "loot" && e.kind === "gear").length)),
    };
  },
  warn(value) {
    if (!value) return null;
    if (value.share < 0.1)
      return `Almost all the hero's power comes from level-ups and slot upgrades: only ${Math.round(value.share * 100)}% came from worn gear. Loot may not be worth the gold it costs.`;
    if (value.share < 0.25)
      return `Worn gear gives only ${Math.round(value.share * 100)}% of the hero's power. Loot may be under-used.`;
    return null;
  },
  show(value) {
    if (!value) return "no data: no town actions in these runs";
    return `${Math.round(value.share * 100)}% of power from gear (${value.worn} worn of ${value.found} found)`;
  },
};
