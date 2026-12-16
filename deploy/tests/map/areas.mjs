// The 6 areas of the game rules. THE ONLY PLACE a display name, tagline or job sentence lives.
// Each area lists the game file and function names it covers; the runner looks up line numbers every run
// (so this file never has wrong numbers). Check files live in checks/<id>/ and carry  area: "<id>"  (type Area in lib/check.ts:
// keep that list of ids in step with this one).
export const AREAS = [
  { id: "world", name: "WORLD", tagline: "the Signal Below, floor by floor",
    job: "Sets up a new run and builds the world: floors, sectors, rooms, what spawns, bosses and chests.",
    file: "lib/deep-signal-engine.ts",
    fns: ["createDeepSignalRun", "startDeepSignalRun", "skipTrainingTutorial", "getBiomeForFloor", "getBossSpecForFloor", "getBossMaxHpForFloor", "openDiamondMerchant", "buyDiamondShopOffer"],
    extra: [{ file: "lib/chest-loot.ts", fns: ["tryOpenChest"] }, { file: "lib/mimic.ts", fns: ["wakeMimic"] }] },
  { id: "controls", name: "CONTROLS", tagline: "your hands on the hero",
    job: "What your buttons do, and the game's heartbeat: the step that runs every single frame.",
    file: "lib/deep-signal-engine.ts", fns: ["stepDeepSignalRun", "advanceCutscene"] },
  { id: "combat", name: "COMBAT", tagline: "hit hard, stay alive",
    job: "How hard hits land, how enemies and bosses attack, what happens when you die, and how tough things get.",
    file: "lib/deep-signal-engine.ts", fns: ["computePlayerMaxStats", "getBossMaxHpForFloor"] },
  { id: "rewards", name: "REWARDS", tagline: "what you earn and what you keep",
    job: "Counting gold and XP, level-ups, loot, and what you keep when you leave or go deeper.",
    file: "lib/deep-signal-engine.ts",
    fns: ["getSlotUpgradeCost", "getMultiSlotUpgradePlan", "upgradeEquippedSlotBulkWithGold", "allocateSurveyorStat", "extractFromCave", "bankVictory", "descendToNextFloor"] },
  { id: "gear", name: "GEAR", tagline: "the stuff you carry and wear",
    job: "Making items, the vault, equipping, fusing, selling, upgrades and the shop.",
    file: "lib/deep-signal-engine.ts",
    fns: ["makeGear", "equipBankItem", "equipBestGearFromBank", "unequipAllSlotsToBank", "fuseGearStackInVault", "sellBankItemStack", "sellFilteredBankItems", "getGearSellValue"],
    extra: [{ file: "lib/deep-signal-store.ts", fns: ["stackGearList", "vaultHasRoomFor"] }] },
  { id: "profile", name: "PROFILE", tagline: "the game remembers you",
    job: "Saving and loading, what the game remembers about you, and coping with a broken save.",
    file: "lib/deep-signal-store.ts", fns: ["saveSurveyorProfile", "loadSurveyorProfile", "takeSaveWarning", "BROKEN_SAVE_BACKUP_KEY"] },
];

export const AREA_IDS = AREAS.map((a) => a.id);
export const areaById = (id) => AREAS.find((a) => a.id === id);
export const areaName = (id) => areaById(id)?.name ?? "OTHER";
