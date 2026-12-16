// AREA gear: engine laws 1, 2 and 3 for the vault and the equipment rules.
import { expect } from "vitest";
import { check } from "../../lib/check";
import { frozen, noEdit } from "../../lib/freeze";
import { repeatable } from "../../lib/repeat";

const gear = (E: any, id: string, o: any = {}): any => ({
  ...E.makeGear(1, o.slot ?? "weapon", o.rarity ?? "Common"),
  id, baseKey: `test:${o.slot ?? "weapon"}:${id}`, count: o.count ?? 1, power: o.power ?? 10, ascensionRank: o.rank ?? 0,
});
const vault = (E: any): any[] => [
  gear(E, "axe", { count: 3 }), gear(E, "hat", { slot: "helmet", count: 2, rarity: "Rare" }), gear(E, "ring", { slot: "ring", count: 5 }),
  gear(E, "boots", { slot: "shoes" }), gear(E, "r1", { count: 4, rank: 1 }),
];
const newRun = (E: any, S: any, bank: any[]): any => {
  const run = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing");
  return { ...run, profile: { ...run.profile, bankedGear: bank } };
};
const handed = (E: any, S: any) => frozen(newRun(E, S, vault(E)));

check({
  name: "Law 2: equipping from the vault does not edit the run it was handed",
  area: "gear", law: 2,
  ifBroken: "Swapping gear could change the vault list in place, so an item might be copied or vanish.",
  needs: ["equipBankItem"],
  run: ({ E, S }) => { for (const id of ["axe", "hat", "boots"]) noEdit("equipBankItem", () => E.equipBankItem(handed(E, S), id)); },
});

check({
  name: "Law 2: EQUIP BEST does not edit the run it was handed",
  area: "gear", law: 2,
  ifBroken: "EQUIP BEST could re-order or change your vault in place while picking the best pieces.",
  needs: ["equipBestGearFromBank"],
  run: ({ E, S }) => { noEdit("equipBestGearFromBank", () => E.equipBestGearFromBank(handed(E, S))); },
});

check({
  name: "Law 2: taking everything off does not edit the run it was handed",
  area: "gear", law: 2,
  ifBroken: "Unequipping could change the worn gear and the vault in place, so pieces might be lost or doubled.",
  needs: ["unequipAllSlotsToBank"],
  run: ({ E, S }) => { noEdit("unequipAllSlotsToBank", () => E.unequipAllSlotsToBank(handed(E, S))); },
});

check({
  name: "Law 2: fusing a stack does not edit the run it was handed",
  area: "gear", law: 2,
  ifBroken: "Fusing could change the stack in place while making the new piece, so you could lose or gain copies.",
  needs: ["fuseGearStackInVault"],
  run: ({ E, S }) => { for (const id of ["axe", "ring", "r1"]) noEdit("fuseGearStackInVault", () => E.fuseGearStackInVault(handed(E, S), id)); },
});

check({
  name: "Law 2: selling does not edit the run it was handed",
  area: "gear", law: 2,
  ifBroken: "Selling could change the vault list in place, so gold and items could stop adding up.",
  needs: ["sellBankItemStack", "sellFilteredBankItems"],
  run: ({ E, S }) => {
    noEdit("sellBankItemStack", () => E.sellBankItemStack(handed(E, S), "ring", 2));
    noEdit("sellBankItemStack (all)", () => E.sellBankItemStack(handed(E, S), "axe", 3));
    noEdit("sellFilteredBankItems", () => E.sellFilteredBankItems(handed(E, S), "ALL"));
    noEdit("sellFilteredBankItems (Rare)", () => E.sellFilteredBankItems(handed(E, S), "Rare"));
  },
});

const STEPS = (E: any) => [
  (r: any) => E.equipBestGearFromBank(r), (r: any) => E.unequipAllSlotsToBank(r), (r: any) => E.fuseGearStackInVault(r, "axe"),
  (r: any) => E.equipBankItem(r, "hat"), (r: any) => E.sellBankItemStack(r, "ring", 2), (r: any) => E.sellFilteredBankItems(r, "Common"),
];

check({
  name: "Law 1: after equipping, fusing and selling the numbers are still sane",
  area: "gear", law: 1,
  ifBroken: "Vault actions could leave a stack with a bad count, a vault over its limit, health or stamina out of range, or gold below zero.",
  open: "equipBankItem (deep-signal-engine.ts:2477), unequipAllSlotsToBank (:2519) and fuseGearStackInVault (:2569) cut health down to the new maximum but not stamina, so after taking off stamina gear the stamina bar can read above its maximum until the next frame (the frame step trims it, :1699).",
  needs: ["equipBankItem", "fuseGearStackInVault", "sellBankItemStack", "sellFilteredBankItems", "equipBestGearFromBank", "unequipAllSlotsToBank"],
  run: ({ E, S, problems }) => {
    let run = newRun(E, S, vault(E));
    for (const step of STEPS(E)) { run = step(run); expect(problems(run)).toEqual([]); }
  },
});

check({
  name: "Law 1: after equipping, fusing and selling the vault and gold are still sane",
  area: "gear", law: 1,
  ifBroken: "Vault actions could leave a stack with a bad count, a vault over its limit, or gold below zero.",
  needs: ["equipBankItem", "fuseGearStackInVault", "sellBankItemStack", "sellFilteredBankItems", "equipBestGearFromBank", "unequipAllSlotsToBank"],
  run: ({ E, S, problems }) => {
    let run = newRun(E, S, vault(E));
    for (const step of STEPS(E)) { run = step(run); expect(problems({ profile: run.profile, carriedGold: run.carriedGold, carriedGear: run.carriedGear })).toEqual([]); }
  },
});

check({
  name: "Law 3: making 50 pieces of gear with the same seed gives the same 50, a different seed does not",
  area: "gear", law: 3,
  ifBroken: "The same seed would drop different loot each time, so a loot bug could never be replayed.",
  needs: ["makeGear"],
  run: async () => {
    await repeatable(({ E }) => {
      const out: any[] = [];
      for (const [floor, slot] of [[10, "weapon"], [40, "helmet"]] as const) for (let i = 0; i < 25; i++) out.push(E.makeGear(floor, slot));
      return out;
    });
  },
});
