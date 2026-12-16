// AREA gear: gear and vault. Hand-worked: a Common item with power 10 sells for 38 gold; the same at Rare sells for 114;
// a Common power-10 item fused once (rank 1) sells for 91.
import { expect } from "vitest";
import { check } from "../../lib/check";

const gear = (E: any, id: string, o: any = {}): any => ({
  ...E.makeGear(1, o.slot ?? "weapon", o.rarity ?? "Common"),
  id, baseKey: o.baseKey ?? `test:${o.slot ?? "weapon"}:${id}`, count: o.count ?? 1, power: o.power ?? 10, ascensionRank: o.rank ?? 0,
});
const total = (list: any[]) => list.reduce((s, g) => s + g.count, 0);
const fullBank = (E: any): any[] => Array.from({ length: 256 }, (_, i) => gear(E, `fill-${i}`, { baseKey: `test:fill-${i}` }));
const worn = (run: any) => Object.values(run.equippedGear ?? {}).filter(Boolean) as any[];

const newRun = (E: any, S: any, bank: any[] = [], over: any = {}): any => {
  const run = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing");
  return { ...run, ...over, profile: { ...run.profile, bankedGear: bank, ...(over.profile ?? {}) } };
};

check({
  name: "Equipping from the vault swaps: the old piece goes back, nothing is lost or copied",
  area: "gear",
  ifBroken: "Swapping gear would delete your old piece or copy the new one.",
  needs: ["equipBankItem"],
  run: ({ E, S }) => {
    const run = newRun(E, S, [gear(E, "axe", { count: 2, baseKey: "test:axe" })]);
    const before = worn(run).length + total(run.profile.bankedGear);
    const oldWeapon = run.equippedGear.weapon;
    const out = E.equipBankItem(run, "axe");
    expect(out.equippedGear.weapon.id).toBe("axe");
    expect(out.equippedGear.weapon.count).toBe(1);
    expect(out.profile.bankedGear.find((g: any) => g.id === "axe").count).toBe(1);
    expect(out.profile.bankedGear.some((g: any) => g.id === oldWeapon.id)).toBe(true);
    expect(worn(out).length + total(out.profile.bankedGear)).toBe(before);
    expect(out.profile.equippedGear.weapon.id).toBe("axe");
  },
});

check({
  name: "Equipping with a full vault and no room for the old piece changes no gear",
  area: "gear",
  ifBroken: "Swapping gear in a full vault would delete the piece you were wearing.",
  needs: ["equipBankItem"],
  run: ({ E, S }) => {
    const bank = [...fullBank(E).slice(0, 255), gear(E, "pair", { count: 2, baseKey: "test:pair" })];
    const run = newRun(E, S, bank);
    const out = E.equipBankItem(run, "pair");
    expect(out.equippedGear.weapon.id).toBe(run.equippedGear.weapon.id);
    expect(total(out.profile.bankedGear)).toBe(total(bank));
  },
});

check({
  name: "An unknown item id changes nothing (equip, fuse, sell)",
  area: "gear",
  ifBroken: "A wrong or stale item id could equip, fuse or sell the wrong thing.",
  needs: ["equipBankItem", "fuseGearStackInVault", "sellBankItemStack"],
  run: ({ E, S }) => {
    const run = newRun(E, S, [gear(E, "real", { count: 5 })]);
    expect(E.equipBankItem(run, "nope")).toBe(run);
    expect(E.fuseGearStackInVault(run, "nope")).toBe(run);
    expect(E.sellBankItemStack(run, "nope", 3)).toBe(run);
    expect(E.sellBankItemStack(newRun(E, S, []), "real", 1).profile.gold).toBe(run.profile.gold); // empty vault
  },
});

check({
  name: "Taking everything off puts every piece in the vault",
  area: "gear",
  ifBroken: "Unequipping all gear could lose pieces or copy them.",
  needs: ["unequipAllSlotsToBank"],
  run: ({ E, S }) => {
    const run = newRun(E, S, [gear(E, "spare", { slot: "ring" })]);
    const n = worn(run).length;
    const out = E.unequipAllSlotsToBank(run);
    expect(worn(out)).toEqual([]);
    expect(total(out.profile.bankedGear)).toBe(1 + n);
  },
});

check({
  name: "Taking everything off with a full vault keeps it all on your body",
  area: "gear",
  ifBroken: "With a full vault, unequipping would delete the gear you were wearing.",
  needs: ["unequipAllSlotsToBank"],
  run: ({ E, S }) => {
    const run = newRun(E, S, fullBank(E));
    const out = E.unequipAllSlotsToBank(run);
    expect(worn(out).length).toBe(worn(run).length);
    expect(total(out.profile.bankedGear)).toBe(256);
  },
});

check({
  name: "Fusing 3 of rank 0 makes 1 of rank 1 and uses exactly 3",
  area: "gear",
  ifBroken: "Fusing would use the wrong number of copies, or give the wrong rank.",
  needs: ["fuseGearStackInVault"],
  run: ({ E, S, problems }) => {
    const exact = E.fuseGearStackInVault(newRun(E, S, [gear(E, "s3", { count: 3 })]), "s3");
    expect(exact.profile.bankedGear.length).toBe(1);
    expect(exact.profile.bankedGear[0].ascensionRank).toBe(1);
    expect(exact.profile.bankedGear[0].count).toBe(1);

    const seven = E.fuseGearStackInVault(newRun(E, S, [gear(E, "s7", { count: 7 })]), "s7");
    const rank0 = seven.profile.bankedGear.find((g: any) => g.ascensionRank === 0);
    const rank1 = seven.profile.bankedGear.find((g: any) => g.ascensionRank === 1);
    expect(rank0.count).toBe(4);
    expect(rank1.count).toBe(1);
    expect(seven.profile.totalItemsMerged).toBe(1);
    expect(problems(seven)).toEqual([]);
  },
});

check({
  name: "Fusing a stack of rank 2 gives rank 3, and 2 copies are not enough",
  area: "gear",
  ifBroken: "Higher ranks would not fuse properly, or 2 copies would fuse for free.",
  needs: ["fuseGearStackInVault"],
  run: ({ E, S }) => {
    const out = E.fuseGearStackInVault(newRun(E, S, [gear(E, "r2", { count: 3, rank: 2 })]), "r2");
    expect(out.profile.bankedGear.map((g: any) => [g.ascensionRank, g.count])).toEqual([[3, 1]]);
    const two = newRun(E, S, [gear(E, "few", { count: 2 })]);
    expect(E.fuseGearStackInVault(two, "few")).toBe(two);
  },
});

check({
  name: "Selling pays value times copies and removes exactly those copies",
  area: "gear",
  ifBroken: "Selling would pay the wrong gold or remove the wrong number of items.",
  needs: ["sellBankItemStack"],
  run: ({ E, S, problems }) => {
    const run = newRun(E, S, [gear(E, "c", { count: 5 })], { profile: { gold: 100 } });
    const two = E.sellBankItemStack(run, "c", 2);
    expect(two.profile.gold).toBe(100 + 76);
    expect(two.profile.bankedGear[0].count).toBe(3);
    const all = E.sellBankItemStack(run, "c", 99); // asking for more than you own sells what you own
    expect(all.profile.gold).toBe(100 + 190);
    expect(all.profile.bankedGear).toEqual([]);
    const zero = E.sellBankItemStack(run, "c", 0); // 0 still sells 1
    expect(zero.profile.gold).toBe(138);
    expect(problems(two)).toEqual([]);
  },
});

check({
  name: "Gear sells for more when it is rarer or fused",
  area: "gear",
  ifBroken: "Rare or fused gear would sell for the same as plain gear.",
  needs: ["getGearSellValue"],
  run: ({ E }) => {
    expect(E.getGearSellValue(gear(E, "a"))).toBe(38);
    expect(E.getGearSellValue(gear(E, "b", { rarity: "Rare" }))).toBe(114);
    expect(E.getGearSellValue(gear(E, "c", { rank: 1 }))).toBe(91);
  },
});

check({
  name: "Sell-all by rarity sells only that rarity and keeps the rest",
  area: "gear",
  ifBroken: "The sell-many button could sell gear you wanted to keep, or pay the wrong amount.",
  needs: ["sellFilteredBankItems"],
  run: ({ E, S }) => {
    const bank = [gear(E, "c1", { count: 2 }), gear(E, "r1", { rarity: "Rare" }), gear(E, "c2", { slot: "helmet", count: 1 })];
    const run = newRun(E, S, bank, { profile: { gold: 10 } });
    const commons = E.sellFilteredBankItems(run, "Common");
    expect(commons.profile.gold).toBe(10 + 38 * 3);
    expect(commons.profile.bankedGear.map((g: any) => g.id)).toEqual(["r1"]);
    const all = E.sellFilteredBankItems(run, "ALL");
    expect(all.profile.gold).toBe(10 + 38 * 3 + 114);
    expect(all.profile.bankedGear).toEqual([]);
    const none = E.sellFilteredBankItems(run, "Legendary");
    expect(none).toBe(run);
    const empty = newRun(E, S, []);
    expect(E.sellFilteredBankItems(empty, "ALL")).toBe(empty);
  },
});

check({
  name: "A full vault says no room for a new item but yes for a copy of one it has",
  area: "gear",
  ifBroken: "The game would think a full vault has room (items vanish) or refuse copies that fit.",
  needs: ["vaultHasRoomFor"],
  run: ({ E, S }) => {
    const bank = fullBank(E);
    expect(S.vaultHasRoomFor(bank, [gear(E, "brand-new", { baseKey: "test:brand-new" })])).toBe(false);
    expect(S.vaultHasRoomFor(bank, [gear(E, "copy", { baseKey: "test:fill-9", count: 3 })])).toBe(true);
    expect(S.vaultHasRoomFor(bank.slice(0, 255), [gear(E, "brand-new", { baseKey: "test:brand-new" })])).toBe(true);
    expect(S.vaultHasRoomFor([], [])).toBe(true);
  },
});

check({
  name: "Stacking never goes over 256 stacks or 9999 per stack, and never loses a copy that fits",
  area: "gear",
  ifBroken: "Stacks could overflow or copies could vanish while stacking.",
  needs: ["stackGearList"],
  run: ({ E, S }) => {
    const out = S.stackGearList([gear(E, "a", { count: 9999, baseKey: "test:x" }), gear(E, "b", { count: 1, baseKey: "test:x" })]);
    expect(out.map((g: any) => g.count).sort()).toEqual([1, 9999]);
    const merged = S.stackGearList([gear(E, "a1", { count: 2, baseKey: "test:y" }), gear(E, "a2", { count: 3, baseKey: "test:y" })]);
    expect(merged.length).toBe(1);
    expect(merged[0].count).toBe(5);
    const over = S.stackGearList([...fullBank(E), gear(E, "z", { baseKey: "test:z" })]);
    expect(over.length).toBe(256);
  },
});

check({
  name: "Gear the game makes has the slot and rarity you asked for",
  area: "gear",
  ifBroken: "Chests and shops could hand out the wrong slot or rarity.",
  needs: ["makeGear"],
  run: ({ E }) => {
    for (const slot of ["weapon", "helmet", "chestplate", "pants", "shoes", "necklace", "ring"] as const) {
      for (const rarity of ["Common", "Rare", "Legendary"] as const) {
        const g = E.makeGear(20, slot, rarity);
        expect(g.slot).toBe(slot);
        expect(g.rarity).toBe(rarity);
        expect(g.count).toBe(1);
        expect(g.ascensionRank).toBe(0);
        expect(g.power).toBeGreaterThan(0);
      }
    }
  },
});
