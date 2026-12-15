// The 8 parts of the game rules: which file and which function names each one covers.
// The runner looks up the line numbers in the game code every run (so this file never has wrong numbers).
export const PARTS = [
  { n: 1, dir: "1-make-run",    name: "Making a run",        file: "lib/deep-signal-engine.ts", fns: ["createDeepSignalRun", "startDeepSignalRun", "skipTrainingTutorial"] },
  { n: 2, dir: "2-frame-step",  name: "Frame step",          file: "lib/deep-signal-engine.ts", fns: ["stepDeepSignalRun", "advanceCutscene"] },
  { n: 3, dir: "3-fight",       name: "Fight",               file: "lib/deep-signal-engine.ts", fns: ["computePlayerMaxStats", "getBossMaxHpForFloor"] },
  { n: 4, dir: "4-gold-xp",     name: "Gold and XP",         file: "lib/deep-signal-engine.ts", fns: ["getSlotUpgradeCost", "getMultiSlotUpgradePlan", "upgradeEquippedSlotBulkWithGold", "allocateSurveyorStat"] },
  { n: 5, dir: "5-extract-bank", name: "Extract and bank",   file: "lib/deep-signal-engine.ts", fns: ["extractFromCave", "bankVictory", "descendToNextFloor"] },
  { n: 6, dir: "6-save-load",   name: "Save and load",       file: "lib/deep-signal-store.ts",  fns: ["saveSurveyorProfile", "loadSurveyorProfile", "takeSaveWarning", "BROKEN_SAVE_BACKUP_KEY"] },
  { n: 7, dir: "7-gear-vault",  name: "Gear and vault",      file: "lib/deep-signal-engine.ts", fns: ["makeGear", "equipBankItem", "equipBestGearFromBank", "unequipAllSlotsToBank", "fuseGearStackInVault", "sellBankItemStack", "sellFilteredBankItems", "getGearSellValue"],
    extra: [{ file: "lib/deep-signal-store.ts", fns: ["stackGearList", "vaultHasRoomFor"] }] },
  { n: 8, dir: "8-floors",      name: "Floors, bosses, chests", file: "lib/deep-signal-engine.ts", fns: ["getBiomeForFloor", "getBossSpecForFloor", "getBossMaxHpForFloor", "openDiamondMerchant", "buyDiamondShopOffer"],
    extra: [{ file: "lib/chest-loot.ts", fns: ["tryOpenChest"] }, { file: "lib/mimic.ts", fns: ["wakeMimic"] }] },
];

export const partByN = (n) => PARTS.find((p) => p.n === Number(n));
