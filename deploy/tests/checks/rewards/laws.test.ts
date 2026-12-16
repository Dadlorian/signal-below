// AREA rewards: engine laws 2 and 3 for leaving the cave, banking and spending gold.
import { check } from "../../lib/check";
import { frozen, noEdit } from "../../lib/freeze";
import { repeatable } from "../../lib/repeat";

const gear = (E: any, id: string, o: any = {}): any => ({ ...E.makeGear(1, o.slot ?? "weapon", o.rarity ?? "Common"), id, baseKey: `test:${id}`, count: o.count ?? 1, ascensionRank: 0 });
const newRun = (E: any, S: any, over: any = {}, profileOver: any = {}): any => {
  const run = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing");
  return { ...run, ...over, profile: { ...run.profile, ...profileOver } };
};
const loaded = (E: any, S: any, over: any = {}) =>
  frozen(newRun(E, S, { carriedGold: 250, carriedDiamonds: 5, carriedTapes: ["tape-test"], carriedGear: [gear(E, "c1", { count: 3 }), gear(E, "c2", { slot: "ring" })], ...over },
    { gold: 400, diamonds: 2, bankedGear: [gear(E, "b1", { count: 2 })] }));

check({
  name: "Law 2: extracting does not edit the run it was handed",
  area: "rewards", law: 2,
  ifBroken: "EXTRACT could change your pack and vault in place while moving things, so loot could be lost or counted twice.",
  needs: ["extractFromCave"],
  run: ({ E, S }) => { noEdit("extractFromCave", () => E.extractFromCave(loaded(E, S))); },
});

check({
  name: "Law 2: banking a victory does not edit the run it was handed",
  area: "rewards", law: 2,
  ifBroken: "Winning the game could change the finished run in place while banking the haul.",
  needs: ["bankVictory"],
  run: ({ E, S }) => { noEdit("bankVictory", () => E.bankVictory(loaded(E, S, { status: "victory-ending" }))); },
});

check({
  name: "Law 2: buying upgrades with gold does not edit the run it was handed",
  area: "rewards", law: 2,
  ifBroken: "Upgrading could change gold and levels in place, so a failed or repeated buy would charge the wrong amount.",
  needs: ["upgradeEquippedSlotBulkWithGold"],
  run: ({ E, S }) => {
    for (const mode of [1, 3, "max"] as const) {
      const out = noEdit("upgradeEquippedSlotBulkWithGold", () => E.upgradeEquippedSlotBulkWithGold(loaded(E, S, { carriedGold: 900 }), "weapon", mode));
      if (!out) throw new Error("no result");
    }
  },
});

check({
  name: "Law 2: spending a stat point does not edit the run it was handed",
  area: "rewards", law: 2,
  ifBroken: "Stat points could change your stats in place, so undoing or repeating a choice would go wrong.",
  needs: ["allocateSurveyorStat"],
  run: ({ E, S }) => {
    for (const stat of ["healthPoints", "damagePoints", "agilityPoints"] as const) noEdit("allocateSurveyorStat", () => E.allocateSurveyorStat(loaded(E, S), stat));
  },
});

check({
  name: "Law 3: the same seed gives the same play-then-extract, a different seed does not",
  area: "rewards", law: 3,
  ifBroken: "The same run would pay out different loot each time, so rewards could never be tested or replayed.",
  needs: ["extractFromCave"],
  run: async () => {
    await repeatable(({ E, S, drive }) => {
      let run: any = E.createDeepSignalRun(drive.profileWithFloors(100), 3, "playing");
      for (let f = 0; f < 400; f++) run = drive.frame(run, { attack: f % 10 < 4, moveX: f % 90 < 45 ? 1 : -1, lookX: 1 });
      const before = { gold: run.carriedGold, kills: run.kills };
      return { before, out: E.extractFromCave(run) };
    });
  },
});
