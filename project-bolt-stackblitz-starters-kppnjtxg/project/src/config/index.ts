// All config sections, loaded once when the game starts (bundled into the build, no fetch).
// Problems are collected in configWarnings and printed in the dev console (npm run dev) only.
// One line per section; add yours below.
export { configWarnings } from "./load";
export { SECTOR_TEXT, applySectorText } from "./sectors";
export { BOSS_TEXT, applyBossText } from "./bosses";
export { MESSAGE_TEXT, msg } from "./messages";
export { ui, game, GAME_VERSION, GAME_TEXT, UI_TEXT } from "./ui";
export { ITEM_NAMES, EXTRA_ITEMS, catalogItemName, starterItemName } from "./items";
export { SUIT_TEXT, applySuitText } from "./suits";
export { ENEMY_TEXT, applyEnemyText } from "./enemies";
export { TAPE_TEXT, applyTapeText } from "./tapes";
export { BALANCE, type Balance } from "./balance";
