// AREA profile: engine laws 2 and 3 for saving and loading.
import { expect } from "vitest";
import { check } from "../../lib/check";
import { frozen, noEdit } from "../../lib/freeze";
import { repeatable, stable } from "../../lib/repeat";
import { storage } from "../../lib/setup";

const NEEDS = ["saveSurveyorProfile", "loadSurveyorProfile"];
const rich = (E: any, S: any): any => {
  const p = S.createDefaultSurveyorProfile();
  const bank = S.stackGearList([E.makeGear(5, "weapon", "Rare"), E.makeGear(5, "weapon", "Rare"), E.makeGear(9, "helmet", "Common")]);
  return { ...p, gold: 1234, diamonds: 7, level: 5, xp: 40, xpToNext: 300, bankedGear: bank, slotUpgradeLevels: { ...p.slotUpgradeLevels, weapon: 12 } };
};

check({
  name: "Law 2: saving does not edit the profile it was handed",
  area: "profile", law: 2,
  ifBroken: "Saving could change your profile in place (a tidy-up or a version stamp), so what you see and what is saved would differ.",
  needs: NEEDS,
  run: ({ E, S }) => {
    const ok = noEdit("saveSurveyorProfile", () => S.saveSurveyorProfile(frozen(rich(E, S))));
    expect(ok, "the save should work on a frozen profile").toBe(true);
    noEdit("saveSurveyorProfile (default profile)", () => S.saveSurveyorProfile(frozen(S.createDefaultSurveyorProfile())));
  },
});

check({
  name: "Law 2: loading hands back a profile you can freeze and save again, and its own copy each time",
  area: "profile", law: 2,
  ifBroken: "Loading could hand out the game's own inner copy, so changing what you loaded would change the next load too.",
  needs: NEEDS,
  run: ({ E, S }) => {
    S.saveSurveyorProfile(rich(E, S));
    const a = noEdit("loadSurveyorProfile", () => S.loadSurveyorProfile());
    const before = stable(a);
    a.gold = -5; a.bankedGear.length = 0; // a screen that scribbles on its copy...
    const b = S.loadSurveyorProfile();
    expect(b.gold, "load must hand out its own copy each time").toBe(1234);
    expect(b.bankedGear.length).toBeGreaterThan(0);
    expect(stable(b)).toBe(before);
    expect(noEdit("saveSurveyorProfile (a loaded profile)", () => S.saveSurveyorProfile(frozen(b)))).toBe(true);
    expect(stable(S.loadSurveyorProfile())).toBe(before);
  },
});

check({
  name: "Law 3: save then load gives the identical profile, every time",
  area: "profile", law: 3,
  ifBroken: "The same save could load back different each time, so progress would drift every time you reopen the game.",
  needs: NEEDS,
  run: async () => {
    const outcomes: string[] = [];
    await repeatable(({ E, S }) => {
      const p = rich(E, S);
      S.saveSurveyorProfile(p);
      const first = S.loadSurveyorProfile();
      const second = S.loadSurveyorProfile();
      outcomes.push(stable(first));
      expect(stable(second), "two loads of one save differ").toBe(stable(first));
      return { saved: storage.data.size, text: [...storage.data.values()], first };
    });
    expect(outcomes[0]).toBe(outcomes[1]); // same seed, same profile back
  },
});
