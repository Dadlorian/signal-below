// AREA profile: save and load, using a pretend browser save box (FakeStorage).
import { expect, vi } from "vitest";
import { check } from "../../lib/check";
import { storage } from "../../lib/setup";
import { SCENARIOS, freshGame, playLoop } from "../../golden/scenarios";

const NEEDS = ["saveSurveyorProfile", "loadSurveyorProfile", "takeSaveWarning", "BROKEN_SAVE_BACKUP_KEY"];
const saveKey = (S: any) => S.BROKEN_SAVE_BACKUP_KEY.replace(/-broken-backup$/, "");
const readSave = (S: any) => {
  const text = storage.getItem(saveKey(S));
  expect(text, "nothing was saved").not.toBeNull();
  return JSON.parse(text as string);
};
const everything = () => JSON.stringify([...storage.data.entries()]);

check({
  name: "Saving really writes to the save box",
  area: "profile",
  ifBroken: "Your progress would not be saved: close the tab and it is gone.",
  needs: NEEDS,
  run: ({ S }) => {
    const p = S.createDefaultSurveyorProfile();
    const before = everything();
    expect(S.saveSurveyorProfile({ ...p, gold: 4321 })).toBe(true);
    const after = everything();
    expect(after).not.toBe(before);
    expect(storage.getItem(saveKey(S))).toContain("4321");
    const again = { ...p, gold: 4322 };
    S.saveSurveyorProfile(again);
    expect(everything()).not.toBe(after);
  },
});

check({
  name: "Your gold, vault and levels come back after a reload",
  area: "profile",
  ifBroken: "After closing the game you could lose gold, vault items or upgrade levels.",
  needs: NEEDS,
  run: ({ S, E }) => {
    const p = S.createDefaultSurveyorProfile();
    const slot = Object.keys(p.slotUpgradeLevels)[0];
    const gear = [E.makeGear(5, "weapon", "Rare"), E.makeGear(5, "weapon", "Rare"), E.makeGear(9, "helmet", "Common")];
    const mine = {
      ...p, gold: 1234, diamonds: 7, level: 5, xp: 40, xpToNext: 300,
      slotUpgradeLevels: { ...p.slotUpgradeLevels, [slot]: 12 },
      bankedGear: S.stackGearList(gear),
    };
    const total = (l: any[]) => l.reduce((n, g) => n + g.count, 0);
    expect(S.saveSurveyorProfile(mine)).toBe(true);
    const got = S.loadSurveyorProfile();
    expect(got.gold).toBe(1234);
    expect(got.diamonds).toBe(7);
    expect(got.level).toBe(5);
    expect(got.xp).toBe(40);
    expect(got.slotUpgradeLevels[slot]).toBe(12);
    expect(total(got.bankedGear)).toBe(3);
    expect(got.bankedGear.map((g: any) => g.baseKey).sort()).toEqual(mine.bankedGear.map((g: any) => g.baseKey).sort());
  },
});

check({
  name: "An empty save box starts a fresh hero",
  area: "profile",
  ifBroken: "A brand new player would get an error or a hero with wrong numbers.",
  needs: NEEDS,
  run: ({ S }) => {
    S.takeSaveWarning();
    const got = S.loadSurveyorProfile();
    const fresh = S.createDefaultSurveyorProfile();
    expect(got.gold).toBe(fresh.gold);
    expect(got.level).toBe(1);
    expect(got.introWatched).toBe(false);
    expect(S.takeSaveWarning()).toBeNull();
  },
});

check({
  name: "A broken save is kept as a copy and you are told",
  area: "profile",
  ifBroken: "A damaged save would be thrown away silently, with no way to get it back.",
  needs: NEEDS,
  run: ({ S }) => {
    S.takeSaveWarning();
    const junk = "{this is not a save!!";
    storage.setItem(saveKey(S), junk);
    const got = S.loadSurveyorProfile();
    const fresh = S.createDefaultSurveyorProfile();
    expect(got.gold).toBe(fresh.gold);
    expect(got.level).toBe(1);
    expect(storage.getItem(S.BROKEN_SAVE_BACKUP_KEY)).toBe(junk);
    const warning = S.takeSaveWarning();
    expect(typeof warning).toBe("string");
    expect((warning as string).length).toBeGreaterThan(0);
    expect(S.takeSaveWarning()).toBeNull();
  },
});

check({
  name: "A bad item in the vault is dropped and the rest is kept",
  area: "profile",
  ifBroken: "One damaged item in a save could crash the game or wipe the whole vault.",
  needs: NEEDS,
  run: ({ S, E }) => {
    S.takeSaveWarning();
    const good = E.makeGear(3, "weapon", "Rare");
    S.saveSurveyorProfile({ ...S.createDefaultSurveyorProfile(), bankedGear: [good] });
    const raw = readSave(S);
    raw.bankedGear = [...raw.bankedGear, null, "junk", 42, { id: 1, name: "x" }, { ...good, id: "bad-rarity", rarity: "Mythic9" }, { ...good, id: "bad-slot", slot: "toaster" }];
    storage.setItem(saveKey(S), JSON.stringify(raw));
    const got = S.loadSurveyorProfile();
    expect(got.bankedGear.length).toBe(1);
    expect(got.bankedGear[0].baseKey).toBe(good.baseKey);
  },
});

check({
  name: "Your gold is never below zero after loading",
  area: "profile",
  law: 1,
  ifBroken: "A damaged or edited save could give you negative gold or silly levels.",
  needs: NEEDS,
  run: ({ S, problems }) => {
    S.saveSurveyorProfile(S.createDefaultSurveyorProfile());
    const raw = readSave(S);
    Object.assign(raw, { gold: -500, diamonds: -3, level: -4, xp: -1 });
    storage.setItem(saveKey(S), JSON.stringify(raw));
    const got = S.loadSurveyorProfile();
    expect(got.gold).toBeGreaterThanOrEqual(0);
    expect(got.diamonds).toBeGreaterThanOrEqual(0);
    expect(got.level).toBeGreaterThanOrEqual(1);
    expect(problems({ profile: got })).toEqual([]);
  },
});

check({
  name: "Saving and loading twice does not change the vault",
  area: "profile",
  ifBroken: "Every save and load could slowly eat or duplicate vault items.",
  needs: NEEDS,
  run: ({ S, E }) => {
    const bank = S.stackGearList([E.makeGear(2, "weapon", "Common"), E.makeGear(2, "weapon", "Common"), E.makeGear(6, "shoes", "Rare")]);
    S.saveSurveyorProfile({ ...S.createDefaultSurveyorProfile(), bankedGear: bank });
    const once = S.loadSurveyorProfile();
    S.saveSurveyorProfile(once);
    const twice = S.loadSurveyorProfile();
    const shape = (l: any[]) => l.map((g) => `${g.baseKey}x${g.count}`).sort();
    expect(shape(twice.bankedGear)).toEqual(shape(once.bankedGear));
    expect(shape(once.bankedGear)).toEqual(shape(bank));
  },
});

// ---------- the save door (core fix 6a) ----------

/** Load the save text into an empty box, load it, save it again, and return the new text. */
const roundTrip = (S: any, text: string) => {
  storage.clear();
  storage.setItem(saveKey(S), text);
  const loaded = S.loadSurveyorProfile();
  expect(S.saveSurveyorProfile(loaded)).toBe(true);
  return storage.getItem(saveKey(S));
};

check({
  name: "A copy of a real save comes back byte for byte after load and save",
  area: "profile",
  ifBroken: "Just opening the game could quietly change a friend's save (lose gear, change numbers).",
  needs: NEEDS,
  run: async () => {
    const texts: string[] = [];
    // the saves the golden scripted runs make at their end (title, fights, lift, extract, death, victory, descend)
    for (const sc of SCENARIOS) {
      const g = await freshGame(sc.seed);
      let total = 0;
      const run = await sc.go(g, {
        see: (r: any) => r,
        play: (r: any, frames: number, opts: any = {}) => { const got = playLoop(g, r, frames, total, opts, () => {}); total += got.f; return got.run; },
      });
      expect(g.S.saveSurveyorProfile(run.profile), `${sc.name}: saved`).toBe(true);
      texts.push(storage.getItem(saveKey(g.S)) as string);
    }
    const g = await freshGame(4242);
    const { S, E } = g;
    // a hero with a full set of gear, stacks and upgrades (totalItemsFound at least the items seen, as the game keeps it)
    const p = S.createDefaultSurveyorProfile();
    const gear = [E.makeGear(5, "weapon", "Rare"), E.makeGear(5, "weapon", "Rare"), E.makeGear(40, "ring", "Legendary"), E.makeGear(12, "helmet", "Epic")];
    S.saveSurveyorProfile({ ...p, gold: 98765, diamonds: 12, level: 33, totalItemsFound: 50, bankedGear: S.stackGearList(gear), equippedGear: { ...p.equippedGear, ring: { ...gear[2], count: 1 } } });
    texts.push(storage.getItem(saveKey(S)) as string);
    // a fresh hero, saved the way a new player gets one
    storage.clear();
    S.loadSurveyorProfile();
    texts.push(storage.getItem(saveKey(S)) as string);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      for (const [i, text] of texts.entries()) {
        expect(typeof text, `save ${i} exists`).toBe("string");
        expect(roundTrip(S, text), `save ${i} after load and save`).toBe(text);
        expect(roundTrip(S, text), `save ${i} after a second load and save`).toBe(text);
      }
      // none of these honest saves sets off the checksum warning (older versions have no warning at all)
      expect(warn.mock.calls.filter((c) => String(c[0]).startsWith("[save]")).length, "checksum warnings for honest saves").toBe(0);
    } finally {
      warn.mockRestore();
    }
  },
});

check({
  name: "The save checksum only warns: an edited save still loads as it is",
  area: "profile",
  ifBroken: "A save with a wrong checksum could be reset or blocked, so an honest older save might be lost.",
  needs: [...NEEDS, "checkSaveChecksum"],
  run: ({ S }) => {
    S.takeSaveWarning();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const saveWarnings = () => warn.mock.calls.filter((c) => String(c[0]).startsWith("[save]")).length;
    try {
      // an honest save: no warning
      S.saveSurveyorProfile({ ...S.createDefaultSurveyorProfile(), gold: 777 });
      expect(S.loadSurveyorProfile().gold).toBe(777);
      expect(saveWarnings(), "warnings for an honest save").toBe(0);
      // a save without a checksum: no warning, loads as it is
      const raw = readSave(S);
      delete raw.checksum;
      storage.setItem(saveKey(S), JSON.stringify(raw));
      expect(S.loadSurveyorProfile().gold).toBe(777);
      expect(saveWarnings(), "warnings for a save with no checksum").toBe(0);
      // an edited save: one console warning, and the edited numbers load anyway
      S.saveSurveyorProfile({ ...S.createDefaultSurveyorProfile(), gold: 777 });
      const edited = readSave(S);
      edited.gold = 5000;
      const text = JSON.stringify(edited);
      storage.setItem(saveKey(S), text);
      const got = S.loadSurveyorProfile();
      expect(got.gold, "the edited gold still loads").toBe(5000);
      expect(saveWarnings(), "warnings for an edited save").toBe(1);
      expect(S.takeSaveWarning(), "no message on screen").toBeNull();
      expect(storage.getItem(S.BROKEN_SAVE_BACKUP_KEY), "no broken-save copy").toBeNull();
      expect(storage.getItem(saveKey(S)), "the save box is not touched by loading").toBe(text);
    } finally {
      warn.mockRestore();
    }
  },
});
