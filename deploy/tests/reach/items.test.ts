// REACHABILITY: items. Every item the game defines (105 built-in + extras from items.yaml) must drop for a player.
import { check } from "../lib/check";
import { writeNote } from "./note";

const SEEDS = 40;      // 40 x 100 floors = 4000 natural drops
const FOCUS_DRAWS = 1500; // for items not seen in the wide pass: draws per floor inside the item's own floor range

check({
  name: "Every item in the catalogue can drop (natural drops, floors 1-100)",
  area: "gear",
  group: "reach",
  ifBroken: "Some items exist in the game but players can never find them.",
  needs: ["FULL_ITEM_CATALOG", "makeGear"],
  run: ({ E, drive, useSeed }) => {
    const catalog = E.FULL_ITEM_CATALOG;
    const seen = new Map<string, number>();
    for (let s = 1; s <= SEEDS; s++) {
      useSeed(s * 7919);
      for (let f = 1; f <= 100; f++) {
        const k = E.makeGear(f).baseKey;
        seen.set(k, (seen.get(k) ?? 0) + 1);
      }
    }
    const wideMissing = catalog.filter((b: any) => !seen.has(b.baseKey));

    // focused pass: for each item the wide pass missed, draw many times on the floors where it is allowed (natural rarity, its own slot)
    const veryRare = new Map<string, string>(); // baseKey -> "n in N draws"
    const neverNatural: any[] = [];
    useSeed(424242);
    for (const b of wideMissing) {
      const lo = Math.max(1, b.minFloor ?? 1);
      const hi = Math.min(100, b.maxFloor ?? 100);
      let hits = 0, draws = 0;
      for (let f = lo; f <= hi; f++) {
        for (let i = 0; i < FOCUS_DRAWS; i++) { draws++; if (E.makeGear(f, b.slot).baseKey === b.baseKey) hits++; }
      }
      if (hits > 0) veryRare.set(b.baseKey, `${hits} in ${draws} draws`);
      else neverNatural.push(b);
    }

    // information only: gear that real chests and the diamond shop hand out
    const other = new Map<string, string>();
    const prof = drive.profileWithFloors(100);
    for (let s = 1; s <= 10; s++) {
      for (let f = 1; f <= 100; f++) {
        useSeed(s * 104729 + f);
        const run = E.createDeepSignalRun(prof, f, "playing");
        const c = run.currentRoom.rareChest;
        if (c) other.set(E.makeGear(f, undefined, c.rarity).baseKey, "a chest");
        const shop = E.openDiamondMerchant({ ...run, status: "floor-clear" });
        for (const o of shop.shopOffers) if (o.item) other.set(o.item.baseKey, "the diamond shop");
      }
    }
    const range = (b: any) => (b.minFloor || b.maxFloor ? ` [floors ${b.minFloor ?? 1}-${b.maxFloor ?? "any"}]` : "");
    writeNote("items", [
      `ITEMS: ${catalog.length - neverNatural.length}/${catalog.length} catalogue items can drop naturally (wide pass: ${SEEDS * 100} drops saw ${catalog.length - wideMissing.length}; focused pass saw ${veryRare.size} more)`,
      ...(veryRare.size ? ["seen only very rarely (real but unlikely drops):", ...[...veryRare].map(([k, v]) => `  ${k}: ${v}`)] : []),
      ...(neverNatural.length ? ["NEVER seen as a normal drop:", ...neverNatural.map((b: any) => `  ${b.baseKey}${range(b)}${other.has(b.baseKey) ? ` (only ${other.get(b.baseKey)} can give it)` : " (no other source found either)"}`)] : []),
    ]);
    if (neverNatural.length) {
      throw Object.assign(new Error(`never seen (${neverNatural.length}/${catalog.length}): ${neverNatural.map((b: any) => b.baseKey).join(", ")}`), { name: "AssertionError" });
    }
  },
});
