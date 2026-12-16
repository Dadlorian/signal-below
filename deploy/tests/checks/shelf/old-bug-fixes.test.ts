// SHELF: old bugs that were fixed. Each one must FAIL on the old build and be OK on the new one.
import { expect } from "vitest";
import { check } from "../../lib/check";
import { storage } from "../../lib/setup";

const newRun = (E: any, S: any, over: any = {}, profileOver: any = {}): any => {
  const run = E.createDeepSignalRun(S.createDefaultSurveyorProfile(), 1, "playing");
  return { ...run, ...over, profile: { ...run.profile, ...profileOver } };
};

check({
  name: "Shelf: XP earned by kills is saved when you extract (fixed in 891e961)",
  area: "rewards",
  group: "shelf",
  ifBroken: "You kill things, extract, and come back at the old XP: the kills were wasted.",
  needs: ["extractFromCave"],
  run: ({ E, S }) => {
    // The saved profile said 15 XP; the hero earned up to 77 by killing (no level-up yet).
    const run = newRun(E, S, {}, { xp: 15 });
    const played = { ...run, player: { ...run.player, xp: 77 } };
    const out = E.extractFromCave(played);
    expect(out.profile.xp).toBe(77);
  },
});

check({
  name: "Shelf: winning the last boss banks your haul (fixed in 891e961)",
  area: "rewards",
  group: "shelf",
  ifBroken: "After beating the final boss, DEPLOY AGAIN would start from the old save and the haul was lost.",
  needs: ["bankVictory"],
  run: ({ E, S }) => {
    const run = newRun(E, S, { status: "victory-ending", carriedGold: 300 }, { gold: 20 });
    const out = E.bankVictory(run);
    expect(out.profile.gold).toBe(320);
    expect(out.carriedGold).toBe(0);
  },
});

check({
  name: "Shelf: a save the game cannot read is kept as a copy and the player is warned (fixed in 0e0df40)",
  area: "profile",
  group: "shelf",
  ifBroken: "A damaged save would be wiped silently and the player would never know why the progress was gone.",
  run: ({ S }) => {
    const garbage = "{this is not a save";
    const mainKey = "jb-playnet-deep-signal-profile-v5";
    storage.setItem(mainKey, garbage);
    const p = S.loadSurveyorProfile();
    expect(p.gold).toBe(S.createDefaultSurveyorProfile().gold); // a fresh start, no crash
    const copies = Array.from(storage.data.entries()).filter(([k, v]) => k !== mainKey && v === garbage);
    expect(copies.length).toBe(1); // a copy of the broken text is still in the box
    const warning = typeof (S as any).takeSaveWarning === "function" ? (S as any).takeSaveWarning() : null;
    expect(typeof warning).toBe("string");
  },
});
