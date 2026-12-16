// AREA rewards: extract and bank. Items are counted, never snapshotted.
import { expect } from "vitest";
import { check } from "../../lib/check";

const gear = (E: any, id: string, o: any = {}): any => ({
  ...E.makeGear(1, o.slot ?? "weapon", o.rarity ?? "Common"),
  id, baseKey: o.baseKey ?? `test:${id}`, count: o.count ?? 1, ascensionRank: 0,
});
const total = (list: any[]) => list.reduce((s, g) => s + g.count, 0);
const fullBank = (E: any): any[] => Array.from({ length: 256 }, (_, i) => gear(E, `fill-${i}`));

const newRun = (E: any, S: any, over: any = {}, profileOver: any = {}): any => {
  const run = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing");
  return { ...run, ...over, profile: { ...run.profile, ...profileOver } };
};

check({
  name: "Extract keeps every item: pack plus vault before equals vault after",
  area: "rewards",
  ifBroken: "Loot you carried out of the cave could vanish.",
  needs: ["extractFromCave"],
  run: ({ E, S, problems }) => {
    const bank = [gear(E, "b1", { count: 2 }), gear(E, "b2", { slot: "helmet" })];
    const pack = [gear(E, "c1", { slot: "ring", count: 3 }), gear(E, "c2", { slot: "shoes" }), gear(E, "b1x", { count: 4, baseKey: "test:b1" })];
    const run = newRun(E, S, { carriedGear: pack }, { bankedGear: bank });
    const out = E.extractFromCave(run);
    expect(total(out.profile.bankedGear) + total(out.carriedGear)).toBe(total(bank) + total(pack)); // 3 + 8 = 11
    expect(out.carriedGear).toEqual([]);
    expect(total(out.profile.bankedGear)).toBe(11);
    expect(out.status).toBe("escaped");
    expect(problems(out)).toEqual([]);
  },
});

check({
  name: "Extract banks gold and gems, empties your pockets and counts the trip",
  area: "rewards",
  ifBroken: "Gold or gems carried out would not reach your account, or would be kept twice.",
  needs: ["extractFromCave"],
  run: ({ E, S }) => {
    const run = newRun(E, S, { carriedGold: 250, carriedDiamonds: 7, carriedTapes: ["tape-test"] }, { gold: 100, diamonds: 3 });
    const out = E.extractFromCave(run);
    expect(out.profile.gold).toBe(350);
    expect(out.profile.diamonds).toBe(10);
    expect(out.carriedGold).toBe(0);
    expect(out.carriedDiamonds).toBe(0);
    expect(out.carriedTapes).toEqual([]);
    expect(out.profile.decodedTapes).toContain("tape-test");
    expect(out.profile.totalExtractions).toBe(run.profile.totalExtractions + 1);
    // extracting a second time must not pay again
    const twice = E.extractFromCave(out);
    expect(twice.profile.gold).toBe(350);
  },
});

check({
  name: "Extract saves your level and XP, even without a level-up",
  area: "rewards",
  ifBroken: "XP from kills would be lost when you extract; you would come back at your old level.",
  needs: ["extractFromCave"],
  run: ({ E, S }) => {
    const run = newRun(E, S);
    const played = { ...run, player: { ...run.player, level: 3, xp: 77, xpToNext: 300 } };
    const out = E.extractFromCave(played);
    expect(out.profile.level).toBe(3);
    expect(out.profile.xp).toBe(77);
    expect(out.profile.xpToNext).toBe(300);
  },
});

check({
  name: "Extract with a full vault keeps the new items in your pack",
  area: "rewards",
  ifBroken: "With a full vault, loot would be deleted instead of staying in your pack.",
  needs: ["extractFromCave"],
  run: ({ E, S }) => {
    const bank = fullBank(E);
    const fresh = gear(E, "new-one", { slot: "necklace", baseKey: "test:new-one" });
    const run = newRun(E, S, { carriedGear: [fresh], carriedGold: 40 }, { bankedGear: bank, gold: 0 });
    const out = E.extractFromCave(run);
    expect(out.profile.bankedGear.length).toBe(256);
    expect(total(out.profile.bankedGear)).toBe(256);
    expect(out.carriedGear.map((g: any) => g.id)).toEqual(["new-one"]);
    expect(out.profile.gold).toBe(40); // gold is still banked
  },
});

check({
  name: "Extract with a full vault still adds copies to a stack you already own",
  area: "rewards",
  ifBroken: "A full vault would refuse items that fit into an existing stack.",
  needs: ["extractFromCave"],
  run: ({ E, S }) => {
    const bank = fullBank(E);
    const copy = gear(E, "copy", { baseKey: "test:fill-5", count: 2 });
    const out = E.extractFromCave(newRun(E, S, { carriedGear: [copy] }, { bankedGear: bank }));
    expect(out.carriedGear).toEqual([]);
    expect(total(out.profile.bankedGear)).toBe(258);
    expect(out.profile.bankedGear.length).toBe(256);
  },
});

check({
  name: "Descend keeps a quarter of the gold and gems still on the floor",
  area: "rewards",
  ifBroken: "Going DOWN would keep too much loot (or none), changing how risky it is to dive.",
  needs: ["descendToNextFloor"],
  run: ({ E, S }) => {
    const pick = (id: number, o: any) => ({ id, x: 100, y: 100, z: 0, vx: 0, vy: 0, vz: 0, ...o });
    const run = newRun(E, S, {
      status: "floor-clear", carriedGold: 10, carriedDiamonds: 1,
      pickups: [pick(1, { goldAmount: 60 }), pick(2, { goldAmount: 40 }), pick(3, { diamondAmount: 4 }), pick(4, { diamondAmount: 4 })],
    });
    const out = E.descendToNextFloor(run);
    expect(out.carriedGold).toBe(10 + 25); // 25% of 100
    expect(out.carriedDiamonds).toBe(1 + 2); // 25% of 8
    expect(out.roomIndex).toBe(run.roomIndex + 1);
    expect(out.pickups).toEqual([]);
    expect(out.profile.gold).toBe(run.profile.gold); // nothing is banked by descending
  },
});

check({
  name: "Descend never loses what you already carry",
  area: "rewards",
  ifBroken: "Going down a floor could drop gold, gems or gear that were already in your pack.",
  needs: ["descendToNextFloor"],
  run: ({ E, S, useSeed, problems }) => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      useSeed(seed);
      const run = newRun(E, S, { status: "floor-clear", carriedGold: 123, carriedDiamonds: 5, carriedGear: [gear(E, "mine", { count: 2 })] });
      const out = E.descendToNextFloor(run);
      expect(out.carriedGold).toBeGreaterThanOrEqual(123);
      expect(out.carriedDiamonds).toBeGreaterThanOrEqual(5);
      expect(out.carriedGear.some((g: any) => g.id === "mine" && g.count === 2)).toBe(true);
      expect(problems(out)).toEqual([]);
    }
  },
});

check({
  name: "A tiny pile still keeps at least 1 when you descend",
  area: "rewards",
  ifBroken: "A single gem or a few gold lying on the floor would be lost entirely when you go down.",
  needs: ["descendToNextFloor"],
  run: ({ E, S }) => {
    const pick = (id: number, o: any) => ({ id, x: 100, y: 100, z: 0, vx: 0, vy: 0, vz: 0, ...o });
    const out = E.descendToNextFloor(newRun(E, S, { status: "floor-clear", pickups: [pick(1, { goldAmount: 2 }), pick(2, { diamondAmount: 1 })] }));
    expect(out.carriedGold).toBe(1);
    expect(out.carriedDiamonds).toBe(1);
  },
});

check({
  name: "Winning the last boss banks gold, items and level like extracting",
  area: "rewards",
  ifBroken: "A victory would lose the whole haul.",
  needs: ["bankVictory"],
  run: ({ E, S }) => {
    const run = newRun(E, S, { status: "victory-ending", carriedGold: 500, carriedGear: [gear(E, "prize", { slot: "ring" })] }, { gold: 5 });
    const out = E.bankVictory({ ...run, player: { ...run.player, level: 4, xp: 12, xpToNext: 400 } });
    expect(out.profile.gold).toBe(505);
    expect(out.carriedGold).toBe(0);
    expect(out.profile.bankedGear.some((g: any) => g.id === "prize")).toBe(true);
    expect(out.profile.level).toBe(4);
  },
});

check({
  name: "bankVictory does nothing unless the game is really won",
  area: "rewards",
  ifBroken: "Banking could be triggered in the middle of a run, paying out gold early.",
  needs: ["bankVictory"],
  run: ({ E, S }) => {
    const run = newRun(E, S, { carriedGold: 500 });
    expect(E.bankVictory(run)).toBe(run);
  },
});
