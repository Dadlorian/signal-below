// All config sections, loaded once when the game starts (bundled into the build, no fetch).
// Problems are collected in configWarnings and printed in the dev console (npm run dev) only.
// One line per section; add yours below.
export { configWarnings } from "./load";
export { SECTOR_TEXT, applySectorText } from "./sectors";
export { BOSS_TEXT, applyBossText } from "./bosses";
