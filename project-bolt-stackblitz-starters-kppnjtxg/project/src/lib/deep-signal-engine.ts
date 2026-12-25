import {
  ALL_GEAR_SLOTS,
  ASCENSION_MERGE_COUNT,
  MAX_SLOT_UPGRADE_LEVEL,
  VAULT_FULL_MESSAGE,
  createDefaultSurveyorProfile,
  stackGearList,
  vaultHasRoomFor,
  type EnemyCombatRecord,
  type EquippedGearMap,
  type GearItem,
  type GearRarity,
  type GearSlot,
  type SlotUpgradeMap,
  type SurveyorProfile,
  type SurveyorStats,
  type WeaponArchetype,
} from "./deep-signal-store";
import { getSkinTheme } from "./Pixel-skins";
import { tryOpenChest, keepSomeLoot } from "./chest-loot";
import { MIMIC_CHANCE, MIMIC_LOOT_RARITY, wakeMimic, dropMimicLoot } from "./mimic";
import { runMobAbility } from "./mob-abilities";
import { runEarlyBossAbility } from "./boss-abilities-early";
import { afterBossSwipe, canSpawnBurrower, farBlinkSpot, noLootEnemy, resetBossSwipes, thermalCoreShot } from "./boss-abilities-late";
import { BLOCKED_BULLET_DAMAGE_FACTOR, BLOCKED_BULLET_STAMINA_COST, swarmBossTurn } from "./boss-abilities-swarm";
import { shotSurvivesWalls, swingBlockedByWall } from "./projectile-rules";
import { isIcicleStrike, makeIcicleStrikes, tickIcicleStrike } from "./icicle-strike";
import { dice } from "./dice";
import { applyBossText, applySectorText, catalogItemName, EXTRA_ITEMS } from "../config";
import { applyEnemyText, applyTapeText, msg } from "../config";
import { BALANCE } from "../config"; // balance numbers from src/config/balance.yaml

export {

  ALL_GEAR_SLOTS,
  ASCENSION_MERGE_COUNT,
  MAX_SLOT_UPGRADE_LEVEL,
  type EnemyCombatRecord,
  type EquippedGearMap,
  type GearItem,
  type GearRarity,
  type GearSlot,
  type SlotUpgradeMap,
  type SurveyorProfile,
  type SurveyorStats,
  type WeaponArchetype,
};

export const WORLD_WIDTH = 720;
export const WORLD_HEIGHT = 400;
export const PLAYER_RADIUS = 13;
export const CHARGE_FULL_MS = 900; // Hold attack 0.9s for 2x Charge Cleave

export type BiomeId =
  | "outside-warehouse"
  | "outer-bunker"
  | "science-labs"
  | "cpu-towers"
  | "archives"
  | "coolant-conduits"
  | "thermal-core"
  | "barracks"
  | "refinery"
  | "armory"
  | "vault-antechamber"
  | "signal-core";

export type BiomeDefinition = {
  id: BiomeId;
  sectorNumber: number;
  name: string;
  minFloor: number;
  maxFloor: number;
  floorRangeLabel: string;
  floorColor: string;
  gridColor: string;
  wallColor: string;
  trimColor: string;
  accentColor: string;
  voidTopColor: string;
  voidBottomColor: string;
  ambientNote: string;
};

// Text in src/config/sectors.yaml replaces the names and notes below when it is valid.
export const BIOMES: BiomeDefinition[] = applySectorText([
  {
    id: "outside-warehouse",
    sectorNumber: 0,
    name: "WAREHOUSE TRAINING YARD",
    minFloor: 0,
    maxFloor: 0,
    floorRangeLabel: "SECTOR 0 · TRAINING",
    floorColor: "#383530",
    gridColor: "#2b2824",
    wallColor: "#4a5659",
    trimColor: "#75654e",
    accentColor: "#ffcf56",
    voidTopColor: "#141c1e",
    voidBottomColor: "#222624",
    ambientNote: "Surface BTC Shipping Warehouse. Practice slashes, 2X charges, dashes, and parries before entering the cave.",
  },
  {
    id: "outer-bunker",
    sectorNumber: 1,
    name: "OUTER BUNKER",
    minFloor: 1,
    maxFloor: 10,
    floorRangeLabel: "FLOORS 01–10",
    floorColor: "#192622",
    gridColor: "#131e1b",
    wallColor: "#22342f",
    trimColor: "#38524a",
    accentColor: "#6fe3c1",
    voidTopColor: "#060b0a",
    voidBottomColor: "#0c1513",
    ambientNote: "Concrete security perimeter sealed during the Bright Tomorrows evacuation.",
  },
  {
    id: "science-labs",
    sectorNumber: 2,
    name: "SCIENCE LABS",
    minFloor: 11,
    maxFloor: 20,
    floorRangeLabel: "FLOORS 11–20",
    floorColor: "#16261d",
    gridColor: "#101d16",
    wallColor: "#1f3829",
    trimColor: "#365e45",
    accentColor: "#80eb28",
    voidTopColor: "#060c08",
    voidBottomColor: "#0b1710",
    ambientNote: "Mutagenic containment vats & shattered cryo-glass under Head Scientist Elijah.",
  },
  {
    id: "cpu-towers",
    sectorNumber: 3,
    name: "CPU TOWERS",
    minFloor: 21,
    maxFloor: 30,
    floorRangeLabel: "FLOORS 21–30",
    floorColor: "#151e30",
    gridColor: "#101726",
    wallColor: "#1d2b47",
    trimColor: "#30497a",
    accentColor: "#63b3ff",
    voidTopColor: "#050812",
    voidBottomColor: "#0a1121",
    ambientNote: "Monolithic mainframe cooling spires humming with carrier-wave relays.",
  },
  {
    id: "archives",
    sectorNumber: 4,
    name: "THE ARCHIVES",
    minFloor: 31,
    maxFloor: 40,
    floorRangeLabel: "FLOORS 31–40",
    floorColor: "#1e162b",
    gridColor: "#171121",
    wallColor: "#2c2040",
    trimColor: "#4b366e",
    accentColor: "#d4a8ff",
    voidTopColor: "#08050f",
    voidBottomColor: "#110b1c",
    ambientNote: "Subterranean magnetic tape vaults guarded by Archivist Null.",
  },
  {
    id: "coolant-conduits",
    sectorNumber: 5,
    name: "COOLANT CONDUITS",
    minFloor: 41,
    maxFloor: 50,
    floorRangeLabel: "FLOORS 41–50",
    floorColor: "#14242b",
    gridColor: "#0f1c22",
    wallColor: "#1d3540",
    trimColor: "#31586b",
    accentColor: "#7ce8ff",
    voidTopColor: "#050a0d",
    voidBottomColor: "#0b151a",
    ambientNote: "Frost-crusted liquid-nitrogen pipelines feeding the lower reactors.",
  },
  {
    id: "thermal-core",
    sectorNumber: 6,
    name: "THERMAL CORE",
    minFloor: 51,
    maxFloor: 60,
    floorRangeLabel: "FLOORS 51–60",
    floorColor: "#291814",
    gridColor: "#21120f",
    wallColor: "#3d221c",
    trimColor: "#6b392e",
    accentColor: "#ff7a45",
    voidTopColor: "#0d0605",
    voidBottomColor: "#1a0c0a",
    ambientNote: "Geothermal magma vents superheating the Complex's central turbines.",
  },
  {
    id: "barracks",
    sectorNumber: 7,
    name: "SECURITY BARRACKS",
    minFloor: 61,
    maxFloor: 70,
    floorRangeLabel: "FLOORS 61–70",
    floorColor: "#182420",
    gridColor: "#121c19",
    wallColor: "#233630",
    trimColor: "#3b5950",
    accentColor: "#9ee6cf",
    voidTopColor: "#060a09",
    voidBottomColor: "#0d1412",
    ambientNote: "Living quarters and tactical armories of BTC's subterranean garrison.",
  },
  {
    id: "refinery",
    sectorNumber: 8,
    name: "ALLOY REFINERY",
    minFloor: 71,
    maxFloor: 80,
    floorRangeLabel: "FLOORS 71–80",
    floorColor: "#262015",
    gridColor: "#1e1910",
    wallColor: "#382f1e",
    trimColor: "#615133",
    accentColor: "#f5c76e",
    voidTopColor: "#0c0905",
    voidBottomColor: "#17120a",
    ambientNote: "Automated smelting crucibles forging deep-earth conductive alloys.",
  },
  {
    id: "armory",
    sectorNumber: 9,
    name: "EXECUTIONER ARMORY",
    minFloor: 81,
    maxFloor: 90,
    floorRangeLabel: "FLOORS 81–90",
    floorColor: "#24191e",
    gridColor: "#1c1317",
    wallColor: "#36242c",
    trimColor: "#5e3d4b",
    accentColor: "#ff8fb8",
    voidTopColor: "#0b0608",
    voidBottomColor: "#140c10",
    ambientNote: "High-security prototype weapons cache locked behind biometric bulkheads.",
  },
  {
    id: "vault-antechamber",
    sectorNumber: 10,
    name: "VAULT ANTECHAMBER",
    minFloor: 91,
    maxFloor: 99,
    floorRangeLabel: "FLOORS 91–99",
    floorColor: "#241f14",
    gridColor: "#1c180f",
    wallColor: "#362e1d",
    trimColor: "#635434",
    accentColor: "#ffe680",
    voidTopColor: "#0b0905",
    voidBottomColor: "#141109",
    ambientNote: "Gilded resonance corridor leading directly into the Signal Sovereign's chamber.",
  },
  {
    id: "signal-core",
    sectorNumber: 11,
    name: "THE SIGNAL CORE",
    minFloor: 100,
    maxFloor: 9999,
    floorRangeLabel: "FLOOR 100+",
    floorColor: "#26141b",
    gridColor: "#1d0f15",
    wallColor: "#3b1d29",
    trimColor: "#6b3248",
    accentColor: "#ff477e",
    voidTopColor: "#0d0508",
    voidBottomColor: "#17090f",
    ambientNote: "Origin point of the subterranean carrier broadcast.",
  },
]);

export type BossArchetypeId =
  | "warden-10"
  | "riot-20"
  | "matriarch-30"
  | "archivist-40"
  | "cryo-50"
  | "thermal-60"
  | "vanguard-70"
  | "smelter-80"
  | "armory-90"
  | "sovereign-100"
  | "overdrive-apex";

export type BossSpec = {
  archetype: BossArchetypeId;
  floor: number;
  name: string;
  title: string;
  abilityLabel: string;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
};

// Text in src/config/bosses.yaml replaces the name, title and abilityLabel below when it is valid.
export const BOSS_ROSTER: BossSpec[] = applyBossText([
  {
    archetype: "warden-10",
    floor: 10,
    name: "VANCE-01",
    title: "IRON WARDEN",
    abilityLabel: "SHOCKWAVE SLASH",
    primaryColor: "#e62e2e",
    secondaryColor: "#9c1414",
    glowColor: "#ffcf56",
  },
  {
    archetype: "riot-20",
    floor: 20,
    name: "E1-IJ-4H",
    title: "RIOT ARCHITECT",
    abilityLabel: "TOXIC TRI-BOLT",
    primaryColor: "#80eb28",
    secondaryColor: "#227a26",
    glowColor: "#d8ff9e",
  },
  {
    archetype: "matriarch-30",
    floor: 30,
    name: "FLYER MATRIARCH",
    title: "BROOD MOTHER",
    abilityLabel: "BROOD SWARM",
    primaryColor: "#3a66f2",
    secondaryColor: "#1c389e",
    glowColor: "#80e8ff",
  },
  {
    archetype: "archivist-40",
    floor: 40,
    name: "ARCHIVIST NULL",
    title: "MEMORY KEEPER",
    abilityLabel: "PHASE NOVA",
    primaryColor: "#8028eb",
    secondaryColor: "#4b148f",
    glowColor: "#f238ff",
  },
  {
    archetype: "cryo-50",
    floor: 50,
    name: "CRYO SENTINEL",
    title: "ZERO-POINT WARD",
    abilityLabel: "ICICLE COLLAPSE",
    primaryColor: "#2da8ff",
    secondaryColor: "#1565a8",
    glowColor: "#e8f9ff",
  },
  {
    archetype: "thermal-60",
    floor: 60,
    name: "THERMAL TITAN",
    title: "FURNACE COLOSSUS",
    abilityLabel: "MAGMA SHELL",
    primaryColor: "#e62e2e",
    secondaryColor: "#8f1111",
    glowColor: "#ff7a45",
  },
  {
    archetype: "vanguard-70",
    floor: 70,
    name: "DUMMY'S REVENGE",
    title: "MUTATED BURLAP COLOSSUS",
    abilityLabel: "DEMO-DRONE SWARM",
    primaryColor: "#d9a066",
    secondaryColor: "#6e4219",
    glowColor: "#fff3e0",
  },
  {
    archetype: "smelter-80",
    floor: 80,
    name: "BURROWER LEVIATHAN",
    title: "AEGIS REFINERY APEX",
    abilityLabel: "HOMONCULUS ERUPTION",
    primaryColor: "#78909c",
    secondaryColor: "#37474f",
    glowColor: "#cfd8dc",
  },
  {
    archetype: "armory-90",
    floor: 90,
    name: "AEGIS PRIME",
    title: "VAULT SENTINEL",
    abilityLabel: "PROTOCOL M1-N0-74UR",
    primaryColor: "#d94878",
    secondaryColor: "#691934",
    glowColor: "#ff9ec0",
  },
  {
    archetype: "sovereign-100",
    floor: 100,
    name: "SIGNAL SOVEREIGN",
    title: "ARCHITECT OF THE CORE",
    abilityLabel: "CARRIER BARRAGE",
    primaryColor: "#ffcf33",
    secondaryColor: "#996a08",
    glowColor: "#fffbe0",
  },
]);

export const FINAL_BOSS_FLOOR = 100;
const JUST_GUARD_WINDOW_MS = 280; // a guard raised this recently (game time) blocks a hit completely
const BOSS_MELEE_REACH = 50;

export function getBiomeForFloor(floor: number): BiomeDefinition {
  if (floor <= 0) return BIOMES[0]!;
  return BIOMES.find((b) => floor >= b.minFloor && floor <= b.maxFloor) ?? BIOMES[BIOMES.length - 1]!;
}

export function getBossSpecForFloor(floor: number): BossSpec {
  const exact = BOSS_ROSTER.find((b) => b.floor === floor);
  if (exact) return exact;
  if (floor > FINAL_BOSS_FLOOR) {
    const cycle = Math.floor((floor - 100) / 10);
    return {
      archetype: "overdrive-apex",
      floor,
      name: `APEX ANOMALY-${cycle}`,
      title: "4TH-DIMENSIONAL ENTITY",
      abilityLabel: "DIMENSIONAL IMITATION",
      primaryColor: "#ff2bd6",
      secondaryColor: "#4a0e4e",
      glowColor: "#ff80ea",
    };
  }
  return BOSS_ROSTER[Math.max(0, Math.min(BOSS_ROSTER.length - 1, Math.floor((floor - 1) / 10)))]!;
}

export function getBossMaxHpForFloor(floor: number): number {
  const table: Readonly<Record<number, number>> = BALANCE.bossHealth;
  const B = BALANCE.boss;
  if (table[floor]) return table[floor]!;
  if (floor > 100) {
    const extraTiers = Math.max(0, Math.floor((floor - B.overdriveFirstFloor) / 10));
    return Math.round(B.overdriveHealth * Math.pow(B.overdriveGrowth, extraTiers));
  }
  return Math.round(B.healthBetween * Math.pow(B.healthBetweenGrowth, Math.floor(floor / 10)));
}

export type EnemyClassId =
  | "dummy"
  | "stalker"
  | "brute"
  | "archer"
  | "phaser"
  | "flyer"
  | "bandit"
  | "burrower"
  | "mimic"
  | "demodrone"
  | "boss";

export type EnemyLoreEntry = {
  id: EnemyClassId;
  title: string;
  role: string;
  weapon: WeaponArchetype;
  abilityName: string;
  lore: string;
  combatIntel: string;
};

export const ENEMY_LORE_CODEX: Record<EnemyClassId, EnemyLoreEntry> = applyEnemyText({
  dummy: {
    id: "dummy",
    title: "Training Dummy",
    role: "Courtyard Gatekeeper",
    weapon: "Sword",
    abilityName: "3-Rep Combat Trial",
    lore: "A couple of sewn-together burlap sacks filled with cotton standing outside the sealed lab doors. Skeptical of every Surveyor who approaches.",
    combatIntel: `Requires 3 Left-Click slashes, 3 Hold-Left-Click ${(CHARGE_FULL_MS / 1000).toFixed(1)}s Charge Cleaves, 3 Space Dashes, and 3 Right-Click Shield Blocks before unlocking the lab doors.`,
  },
  stalker: {
    id: "stalker",
    title: "Husk Stalker",
    role: "Melee Enemy",
    weapon: "Sword",
    abilityName: "Relentless Slash",
    lore: "The most common enemy in the Complex. They wield swords and attack with great ferocity. You must be careful, because just a couple hits can be lethal.",
    combatIntel: "Chases aggressively on foot and swings a crimson sword in a wide close-range arc. Guard or dash right as the blade raises.",
  },
  brute: {
    id: "brute",
    title: "Husk Brute",
    role: "Armored Sword & Shield Enemy",
    weapon: "Plasma Cleaver",
    abilityName: "Shield Advance & Stab",
    lore: "These heavily armored husks were once the workers and guards of the Complex. Once the Signal took effect, their uniforms fused to their bodies as armor, making them much harder to eliminate.",
    combatIntel: "Advances behind a pink energy shield that reduces frontal damage, then thrusts its magenta blade forward to stab.",
  },
  archer: {
    id: "archer",
    title: "Husk Archer",
    role: "Ranged Enemy",
    weapon: "Rapier",
    abilityName: "Evasive Arrow Volley",
    lore: "These agile husks use bows and arrows to strike targets from afar. They aren’t much for melee combat, so they will often try to flee if approached.",
    combatIntel: "Draws its bow to fire high-speed green arrows from afar and sprints away whenever you close the distance.",
  },
  phaser: {
    id: "phaser",
    title: "Husk Phaser",
    role: "Teleporting Melee Enemy",
    weapon: "Plasma Cleaver",
    abilityName: "Laser-Aimed Dimension Blink",
    lore: "Scientists who worked in the Quantum Testing Area, they were mutated by an anomalous machine and given the ability to teleport over short distances.",
    combatIntel: "Projects a magenta phase-beam and blinks to a spot right next to you (it can land on any side) before unleashing a quick plasma-sword slash.",
  },
  flyer: {
    id: "flyer",
    title: "Mutant Flyer",
    role: "Flying Melee Enemy",
    weapon: "Rapier",
    abilityName: "Coolant Perch & Dive-Bomb",
    lore: "These hideous mutants are mutated bats that lived near the Complex when the Signal went off. They prefer to roost in high places and swoop down at enemies.",
    combatIntel: "Perches atop blue coolant towers until you walk near, then dive-bombs and stays stunned on the ground for 1.0s before taking off again.",
  },
  bandit: {
    id: "bandit",
    title: "Husk Bandit",
    role: "Non-Lethal Stealing Enemy",
    weapon: "Sword",
    abilityName: "Timed Loot Snatch",
    lore: "The Signal corrupted these workers’ minds so much that they feel a compulsion to hoard whatever shiny objects they see, which happens to be your coins and gems. They’re weak, however, and unable to attack.",
    combatIntel: "Deals zero damage—rushes in to snatch your gold and Sapphire Gems, then flees. Slay it before it escapes to reclaim everything!",
  },
  burrower: {
    id: "burrower",
    title: "Mutant Burrower",
    role: "Waved Melee Enemy",
    weapon: "Sword",
    abilityName: "Subterranean Ambush Wave",
    lore: "Illegally created homonculi the BTC created to mine Aegis for them. They wait underground until everyone else is gone.",
    combatIntel: "Remains hidden beneath the floor until all other enemies in the room are defeated, then erupts in a fast pickaxe ambush wave.",
  },
  mimic: {
    id: "mimic",
    title: "Mutant Mimic",
    role: "Ambush Chaser",
    weapon: "Sword",
    abilityName: "Chest Disguise",
    lore: "A form of homunculus created by the BTC to act as spies against other companies, these creepy crawlers have since gone feral.",
    combatIntel: "Looks like a normal chest until you get close, then sprouts spider legs and chases you. Drops real chest loot if you defeat it.",
  },
  demodrone: {
    id: "demodrone",
    title: "Demo-Drone",
    role: "Explosive Enemy",
    weapon: "Sword",
    abilityName: "5.0s Detonation Fuse",
    lore: "Literal walking bombs, these were the first war machines developed by the BTC. Their main goal is to blow up.",
    combatIntel: "Sprints straight toward you with a lit fuse and detonates in a heavy blast 5 seconds after spawning—dash clear before the fuse hits zero!",
  },
  boss: {
    id: "boss",
    title: "Sector Guardian / Sovereign",
    role: "Sector Guardian",
    weapon: "Executioner",
    abilityName: "Signature Sector Overload",
    lore: "Anchors of the subterranean broadcast. Each Guardian locks a regional relay frequency until shattered.",
    combatIntel: "Each Sector Guardian commands unique mechanics, massive escalating HP, and high-tier gear caches.",
  },
});

export type SignalTape = {
  id: string;
  floorFound: number;
  title: string;
  transcript: string;
};

export const SIGNAL_TAPES_DB: SignalTape[] = applyTapeText([
  { id: "tape-10", floorFound: 10, title: "TAPE 01 // VANCE-01 LOCKDOWN (F10)", transcript: "When the signal went out, only a few of the higher-ups escaped. Director Vance was one of them. He left Warden model VANCE-01 to guard the complex. He welded the bulkheads shut so none of the mutants – or survivors – could get out." },
  { id: "tape-20", floorFound: 20, title: "TAPE 02 // E1-IJ-4H RIOT SUIT (F20)", transcript: "Head scientist Elijah saw what would happen when the Signal reached him. In a last-ditch effort to save himself, he took shelter in his riot suit. It didn’t save him." },
  { id: "tape-30", floorFound: 30, title: "TAPE 03 // CPU TOWER NEST (F30)", transcript: "An overgrown Mutant Flyer that made its nest in the CPU towers. Kill it to keep the coolant flowing. It gets hot near the core." },
  { id: "tape-40", floorFound: 40, title: "TAPE 04 // ARCHIVIST NULL (F40)", transcript: "Once a regular scientist for BTC, after the signal went out he became Archivist Null, the keeper of the archives." },
  { id: "tape-50", floorFound: 50, title: "TAPE 05 // CRYO SENTINEL (F50)", transcript: "Once head engineer for the BTC, she was in charge of the coolant flow throughout the complex. Equipped with a cold-resistant riot suit, she can withstand freezing temperatures. Even so, she couldn't resist the Signal." },
  { id: "tape-60", floorFound: 60, title: "TAPE 06 // THERMAL TITAN (F60)", transcript: "He once worked as a stoker and was strong enough to toss large chunks of coal for hours at a time, until he met the Signal, which turned him into a bloodthirsty monster." },
  { id: "tape-70", floorFound: 70, title: "TAPE 07 // DUMMY'S REVENGE (F70)", transcript: "I…I didn’t know this could happen. Let me check my notes…yeah, I’ve got nothing on this guy. Sorry." },
  { id: "tape-80", floorFound: 80, title: "TAPE 08 // BURROWER LEVIATHAN (F80)", transcript: "A massive mutant created by the Signal—a fusion of 3 Mutant Burrowers in the Aegis Refinery shafts. You’ll need more than an iron pickaxe to take this guy down." },
  { id: "tape-90", floorFound: 90, title: "TAPE 09 // AEGIS PRIME (F90)", transcript: "The ultimate security system, Aegis Prime is a prototype Warden unit made with Aegis. Equipped with Protocol M1-N0-74UR, it rams into enemies with blinding speed." },
  { id: "tape-100", floorFound: 100, title: "TAPE 10 // THE SIGNAL SOVEREIGN (F100)", transcript: "He is the owner of the Bright Tomorrows Company, which made the facility—until he found something deep in the cave. It made him go mad. Now he’s just a being of pure energy." },
]);

export type CatalogBlueprint = {
  baseKey: string;
  slot: GearSlot;
  rarity: GearRarity;
  name: string;
  weaponType?: WeaponArchetype;
  variantIndex: number;
  basePower: number;
  /** Extra items only: the floors where it can drop. No range = any floor. */
  minFloor?: number;
  maxFloor?: number;
};

const CATALOG_NAMES: Record<GearSlot, Record<GearRarity, [string, string, string]>> = {
  weapon: {
    Common: ["Rusted Trench Blade", "Salvaged Rebar Cutter", "Bunker Utility Saber"],
    Uncommon: ["Cobalt Needle Rapier", "Cryo-Etched Foil", "Vanguard Duelsword"],
    Rare: ["Seismic Claymore", "Tectonic Broadsword", "Bastion Breaker"],
    Epic: ["Arc-Plasma Cleaver", "Harmonic Ripper", "Void-Edge Sawblade"],
    Legendary: ["Sovereign Executioner", "Omega Carrier Greatsword", "Chrono-Shatter Halberd"],
  },
  helmet: {
    Common: ["Scout Visor", "Miner Hardhat", "Padded Recon Cap"],
    Uncommon: ["Blast Helm", "Sonar Field Hood", "Reinforced Welder Mask"],
    Rare: ["Cryo Hood", "Tactical Optics Cowl", "Cobalt Assault Helm"],
    Epic: ["Aegis Cowl", "Phase-Shift Visor", "Neural Relay Crown"],
    Legendary: ["Sovereign Crown", "Apex Astral Helm", "Eternal Signal Crest"],
  },
  chestplate: {
    Common: ["Composite Vest", "Quilted Hazmat Tunic", "Scrap-Plate Jerkin"],
    Uncommon: ["Impact Cuirass", "Ballistic Carrier Vest", "Thermal Liner Rig"],
    Rare: ["Alloy Rig", "Cryo-Core Breastplate", "Shock-Absorb Harness"],
    Epic: ["Titan Plate", "Harmonic Carapace", "Phase-Weave Cuirass"],
    Legendary: ["Core Exo", "Sovereign Dreadplate", "Singularity Aegis"],
  },
  pants: {
    Common: ["Reinforced Greaves", "Canvas Work Trousers", "Patched Knee-Guards"],
    Uncommon: ["Cargo Slacks", "Padded Trench Leggings", "Rivet-Strapped Chaps"],
    Rare: ["Shock Leggings", "Hydraulic Striders", "Cobalt Shin-Plates"],
    Epic: ["Aegis Tassets", "Phase-Step Cuisses", "Gravity-Damp Greaves"],
    Legendary: ["Void Striders", "Sovereign War-Tassets", "Omega Kinetic Leggings"],
  },
  shoes: {
    Common: ["Tread Boots", "Rubber Sump Waders", "Steel-Toe Workboots"],
    Uncommon: ["Mag Soles", "Grip-Spike Cleats", "Scout Trail Runners"],
    Rare: ["Cryo Runners", "Piston-Spring Boots", "Cobalt Dash Greaves"],
    Epic: ["Phase Greaves", "Vector Thruster Boots", "Zero-G Sabatons"],
    Legendary: ["Apex Thrusters", "Sovereign Warp-Boots", "Chrono-Step Treads"],
  },
  necklace: {
    Common: ["Copper Dogtag", "Frayed Wire Charm", "Brass Bolt Pendant"],
    Uncommon: ["Quartz Locket", "Tuning-Fork Amulet", "Amber Relay Bead"],
    Rare: ["Cobalt Torc", "Cryo-Prism Choker", "Resonance Medallion"],
    Epic: ["Phase Reliquary", "Void-Glass Talisman", "Harmonic Core Locket"],
    Legendary: ["Signal Pendulum", "Sovereign Heart-Stone", "Singularity Astrolabe"],
  },
  ring: {
    Common: ["Iron Band", "Copper Washer Ring", "Scavenged Hex-Nut"],
    Uncommon: ["Capacitor Ring", "Static Coil Band", "Silver Survey Signet"],
    Rare: ["Cryo Signet", "Cobalt Pulse Ring", "Tectonic Seal"],
    Epic: ["Harmonic Loop", "Phase-Lock Band", "Aether Circuit Ring"],
    Legendary: ["Sovereign Seal", "Omega Carrier Signet", "Infinity Core Loop"],
  },
};

export const WEAPON_TIER_ORDER: WeaponArchetype[] = ["Sword", "Rapier", "Broadsword", "Plasma Cleaver", "Executioner"];

export const FULL_ITEM_CATALOG: CatalogBlueprint[] = (() => {
  const list: CatalogBlueprint[] = [];
  const rarities: GearRarity[] = ["Common", "Uncommon", "Rare", "Epic", "Legendary"];
  for (const slot of ALL_GEAR_SLOTS) {
    for (let rIdx = 0; rIdx < rarities.length; rIdx++) {
      const rarity = rarities.at(rIdx)!;
      const rank = rIdx + 1;
      const trio = CATALOG_NAMES[slot][rarity];
      for (let v = 0; v < 3; v++) {
        const builtInName = trio.at(v)!; // the id for saves comes from this built-in name; the shown name may come from items.yaml
        const name = catalogItemName(slot, rarity, builtInName);
        const weaponType: WeaponArchetype | undefined = slot === "weapon" ? WEAPON_TIER_ORDER.at(rIdx) : undefined;
        list.push({
          baseKey: `${slot}:${rarity}:${builtInName.toLowerCase()}`,
          slot,
          rarity,
          name,
          weaponType,
          variantIndex: v,
          basePower: rank * 4 + v,
        });
      }
    }
  }
  // Extra items from items.yaml `extra:` come after the built-in 105 (their order never changes the built-ins).
  // Same stat strength as built-ins of that rarity; the save id is the extra's id.
  const taken = new Set(list.map((b) => b.baseKey));
  const addedCount: Record<string, number> = {};
  for (const extra of EXTRA_ITEMS) {
    const slot = extra.slot as GearSlot;
    const rarity = extra.rarity as GearRarity;
    const baseKey = `${slot}:${rarity}:${extra.id}`;
    if (taken.has(baseKey)) continue; // never reuse a built-in or earlier save id
    taken.add(baseKey);
    const rIdx = rarities.indexOf(rarity);
    if (rIdx < 0) continue;
    const countKey = `${slot}:${rarity}`;
    const added = addedCount[countKey] ?? 0;
    addedCount[countKey] = added + 1;
    const variantIndex = added % 3;
    const bp: CatalogBlueprint = {
      baseKey,
      slot,
      rarity,
      name: extra.name,
      weaponType: slot === "weapon" ? WEAPON_TIER_ORDER.at(rIdx) : undefined,
      variantIndex,
      basePower: (rIdx + 1) * 4 + variantIndex,
    };
    if (extra.minFloor !== undefined) bp.minFloor = extra.minFloor;
    if (extra.maxFloor !== undefined) bp.maxFloor = extra.maxFloor;
    list.push(bp);
  }
  return list;
})();

export type BlockerShape = "octagon-reactor" | "diamond-monolith" | "angled-shield" | "relay-console";
export type RoomBlocker = { x: number; y: number; width: number; height: number; shape: BlockerShape };
export type BreakablePropKind = "crate" | "canister" | "crystal" | "pipe-tree";
export type BreakableProp = { id: number; x: number; y: number; radius: number; kind: BreakablePropKind; health: number; maxHealth: number; broken: boolean };
export type RareChest = { x: number; y: number; opened: boolean; rarity: GearRarity; isMimic?: boolean };
export type ShopOffer = { id: string; kind: "gear" | "stim" | "mystery"; label: string; description: string; diamondCost: number; item?: GearItem; purchased: boolean };
export type RoomDefinition = { name: string; biome: BiomeDefinition; signalNote: string; blockers: RoomBlocker[]; props: BreakableProp[]; isBossFloor: boolean; isFinalBoss: boolean; bossSpec?: BossSpec; rareChest: RareChest | null };
export type EnemyProjectile = { id: number; x: number; y: number; vx: number; vy: number; damage: number; lifeMs: number; color: string; isArrow?: boolean; explosive?: boolean; ignoresWalls?: boolean; strikeMs?: number; strikeMaxMs?: number; strikeRadius?: number; guardChips?: boolean };
export type CombatPopup = { id: number; x: number; y: number; text: string; color: string; lifeMs: number };
export type VisualParticle = { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; color: string; lifeMs: number; maxLifeMs: number };
export type BossEvent = { bossFloor: number; bossName: string; bossTitle: string; abilityLabel: string; subtitle: string; unlockedLink: number; bossSpec: BossSpec; loreTape: SignalTape | null; timestamp: number };
export type RunStatus =
  | "title"
  | "entering-cave"
  | "training"
  | "boss-intro"
  | "playing"
  | "boss-dying"
  | "boss-lore"
  | "floor-clear"
  | "shop"
  | "victory-ending"
  | "escaped"
  | "defeated";
export type TutorialStep = 1 | 2 | 3 | 4;
export type PlayerInput = { moveX: number; moveY: number; lookX: number; lookY: number; attack: boolean; guard: boolean; dodge: boolean; interact: boolean };

export type Enemy = {
  id: number;
  kind: EnemyClassId;
  weapon: WeaponArchetype;
  bossSpec?: BossSpec;
  x: number;
  y: number;
  z: number;
  health: number;
  maxHealth: number;
  speed: number;
  damage: number;
  flankAngle: number;
  windupMs: number;
  maxWindupMs: number;
  abilityCooldownMs: number;
  specialWindupMs: number;
  maxSpecialWindupMs: number;
  specialType:
    | "none"
    | "laser-tp"
    | "arrow"
    | "slam"
    | "explosive-shot"
    | "brood-spawn"
    | "cryo-nova"
    | "phase-blink"
    | "cross-beam"
    | "lava-shot"
    | "sovereign-barrage"
    | "starburst"
    | "aegis-charge";
  aimTargetX: number;
  aimTargetY: number;
  diveStartX: number;
  diveStartY: number;
  attackCooldownMs: number;
  stunMs: number;
  hitFlashMs: number;
  facingX: number;
  facingY: number;
  strafeSign: number;
  stolenGold: number;
  stolenDiamonds: number;
  stealEscapeTimerMs: number;
  groundedVulnerableMs: number;
  perchX: number;
  perchY: number;
  spawnTimerMs: number;
  barrageRemainingMs: number;
  barrageShotTimerMs: number;
  fuseMs: number;
  burrowed: boolean;
  chargeDirX: number;
  chargeDirY: number;
  noLoot?: boolean;
  lootRarity?: GearRarity; // mimic: rarity of the chest it was hiding as
};

export type LootPickup = {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  item?: GearItem;
  tapeId?: string;
  goldAmount?: number;
  diamondAmount?: number;
};

export type DeepSignalRun = {
  status: RunStatus;
  roomIndex: number;
  startFloor: number;
  tutorialStep: TutorialStep;
  tutorialReps: number;
  dummySpeech: string;
  dummySpeechFadeMs: number;
  dummyGone: boolean;
  doorOpenProgress: number;
  doorSlamFlashMs: number;
  cutsceneTimerMs: number;
  dyingBoss: { spec: BossSpec; x: number; y: number; facing: 1 | -1; progress: number } | null;
  currentRoom: RoomDefinition;
  overdriveMode: boolean;
  profile: SurveyorProfile;
  player: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    health: number;
    maxHealth: number;
    stamina: number;
    maxStamina: number;
    level: number;
    xp: number;
    xpToNext: number;
    stats: SurveyorStats;
    facingX: number;
    facingY: number;
    attackCooldownMs: number;
    attackMs: number;
    chargeHoldMs: number;
    lastSwingCharged: boolean;
    dodgeCooldownMs: number;
    dodgeMs: number;
    invulnerableMs: number;
    guarding: boolean;
    guardHeldMs: number; // game-time ms the current guard has been held (for the just-guard window)
  };
  enemies: Enemy[];
  projectiles: EnemyProjectile[];
  combatPopups: CombatPopup[];
  particles: VisualParticle[];
  hitstopMs: number;
  shakeMs: number;
  lastHitSound: { kind: "hit" | "parry" | "hurt"; seq: number } | null;
  lastKillSound: { isBoss: boolean; seq: number } | null;
  lastPickupSound: { kind: "gold" | "diamond" | "gear"; seq: number } | null;
  pickups: LootPickup[];
  carriedGear: GearItem[];
  carriedTapes: string[];
  carriedGold: number;
  carriedDiamonds: number;
  shopOffers: ShopOffer[];
  equippedGear: EquippedGearMap;
  kills: number;
  score: number;
  damageBlocked: number;
  roomCleared: boolean;
  lostGearCount: number;
  lastBossEvent: BossEvent | null;
  pendingBossLore: BossEvent | null;
  lastAscensionResult: {
    itemName: string;
    newRank: number;
    copiesUsed: number;
  } | null;
  message: string;
  attackWasDown: boolean;
  dodgeWasDown: boolean;
  interactWasDown: boolean;
};

export const RARITY_RANK: Record<GearRarity, number> = {
  Common: 1,
  Uncommon: 2,
  Rare: 3,
  Epic: 4,
  Legendary: 5,
};

let nextEntityId = 1;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function normalized(x: number, y: number, fallbackX = 1, fallbackY = 0) {
  const length = Math.hypot(x, y);
  if (length < 0.001) return { x: fallbackX, y: fallbackY };
  return { x: x / length, y: y / length };
}

function rectOverlaps(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number, padding = 0) {
  return ax - padding < bx + bw && ax + aw + padding > bx && ay - padding < by + bh && ay + ah + padding > by;
}

function collidesWithBlocker(x: number, y: number, room: RoomDefinition, radius = PLAYER_RADIUS) {
  const hitsWall = room.blockers.some(
    (blocker) =>
      x + radius > blocker.x &&
      x - radius < blocker.x + blocker.width &&
      y + radius > blocker.y &&
      y - radius < blocker.y + blocker.height,
  );
  if (hitsWall) return true;
  return room.props.some((prop) => !prop.broken && Math.hypot(x - prop.x, y - prop.y) < radius + prop.radius);
}

function rollRarity(floor: number, minRarity?: GearRarity): GearRarity {
  const bonus = Math.min(44, floor * 0.5);
  const roll = dice.roll() * 100 + bonus;
  let rolled: GearRarity = "Common";
  if (roll > 122) rolled = "Legendary";
  else if (roll > 102) rolled = "Epic";
  else if (roll > 80) rolled = "Rare";
  else if (roll > 52) rolled = "Uncommon";
  if (minRarity && RARITY_RANK[rolled] < RARITY_RANK[minRarity]) return minRarity;
  return rolled;
}

export function makeGearFromBlueprint(bp: CatalogBlueprint, floor = 1): GearItem {
  const rank = RARITY_RANK[bp.rarity];
  const power = bp.basePower + Math.floor((floor - 1) / 6);
  const vBonus = bp.variantIndex * 2;
  return {
    id: "gear-" + Date.now().toString(36) + "-" + nextEntityId++,
    baseKey: bp.baseKey,
    name: bp.name,
    rarity: bp.rarity,
    slot: bp.slot,
    count: 1,
    power,
    attackBonus: bp.slot === "weapon" ? 8 + power * 2 + vBonus : bp.slot === "necklace" ? power * 2 + bp.variantIndex : bp.slot === "ring" ? power + bp.variantIndex : 0,
    healthBonus: bp.slot === "chestplate" ? 18 + power * 7 + vBonus * 3 : bp.slot === "helmet" ? 12 + power * 4 + vBonus * 2 : bp.slot === "pants" ? 14 + power * 5 + vBonus * 2 : bp.slot === "necklace" ? power * 4 : 0,
    guardBonus: bp.slot === "pants" ? 10 + power * 4 : bp.slot === "helmet" ? 8 + power * 4 : bp.slot === "ring" ? power * 5 : 0,
    agilityBonus: bp.slot === "shoes" ? 2 + rank * 2 + bp.variantIndex : bp.slot === "ring" ? rank * 2 : bp.slot === "necklace" ? rank : 0,
    weaponType: bp.weaponType,
    ascensionRank: 0,
  };
}

export function makeGear(floor: number, forcedSlot?: GearSlot, forcedRarity?: GearRarity): GearItem {
  const slot = forcedSlot ?? ALL_GEAR_SLOTS.at(Math.floor(dice.roll() * ALL_GEAR_SLOTS.length))!;
  const rarity = forcedRarity ?? rollRarity(floor);
  const allCandidates = FULL_ITEM_CATALOG.filter((b) => b.slot === slot && b.rarity === rarity);
  // Extras with a floor range only drop inside it; with none left, fall back to the full list.
  const fitting = allCandidates.filter((b) => (b.minFloor === undefined || floor >= b.minFloor) && (b.maxFloor === undefined || floor <= b.maxFloor));
  const candidates = fitting.length > 0 ? fitting : allCandidates;
  const picked = candidates.at(Math.floor(dice.roll() * candidates.length))!;
  return makeGearFromBlueprint(picked, floor);
}

function generateTrainingRoom(): RoomDefinition {
  const biome = getBiomeForFloor(0);
  return {
    name: "SECTOR 0 · OUTSIDE FACILITY COURTYARD",
    biome,
    signalNote: "Prove your combat skills to the Training Dummy to unlock the laboratory doors.",
    blockers: [],
    props: [
      { id: 9001, x: 240, y: 92, radius: 13, kind: "crate", health: 20, maxHealth: 20, broken: false },
      { id: 9002, x: 240, y: 318, radius: 13, kind: "crate", health: 20, maxHealth: 20, broken: false },
    ],
    isBossFloor: false,
    isFinalBoss: false,
    rareChest: null,
  };
}

function generateProceduralRoom(roomIndex: number): RoomDefinition {
  const floor = roomIndex + 1;
  const biome = getBiomeForFloor(floor);
  const isFinalBoss = floor === FINAL_BOSS_FLOOR;
  const isBossFloor = floor % 10 === 0;
  const bossSpec = isBossFloor ? getBossSpecForFloor(floor) : undefined;
  const blockerCount = isBossFloor ? 2 : 2 + (floor % 3);
  const blockers: RoomBlocker[] = [];
  const shapes: BlockerShape[] = ["octagon-reactor", "angled-shield", "diamond-monolith", "relay-console"];

  for (let i = 0; i < blockerCount; i++) {
    const shape = shapes.at((floor + i * 2) % shapes.length)!;
    for (let attempt = 0; attempt < 35; attempt++) {
      let width = 50;
      let height = 50;
      if (shape === "angled-shield") {
        const horizontal = (floor + i + attempt) % 2 === 0;
        width = horizontal ? 82 : 28;
        height = horizontal ? 26 : 74;
      } else if (shape === "diamond-monolith") {
        width = 44;
        height = 44;
      } else if (shape === "relay-console") {
        width = 66;
        height = 36;
      } else {
        width = 52;
        height = 52;
      }
      const bx = 185 + Math.floor(dice.roll() * (WORLD_WIDTH - 365 - width));
      const by = 60 + Math.floor(dice.roll() * (WORLD_HEIGHT - 120 - height));
      const hitsOther = blockers.some((existing) => rectOverlaps(bx, by, width, height, existing.x, existing.y, existing.width, existing.height, 48));
      if (hitsOther) continue;
      blockers.push({ x: bx, y: by, width, height, shape });
      break;
    }
  }

  const props: BreakableProp[] = [];
  const propCount = isBossFloor ? 3 : 4 + (floor % 3);
  const propKinds: BreakablePropKind[] = floor >= 21 && floor <= 50 ? ["pipe-tree", "canister", "crystal", "pipe-tree"] : ["crate", "canister", "crystal"];
  for (let p = 0; p < propCount; p++) {
    const kind = propKinds.at((floor + p) % propKinds.length)!;
    for (let attempt = 0; attempt < 30; attempt++) {
      const px = 140 + Math.floor(dice.roll() * (WORLD_WIDTH - 250));
      const py = 56 + Math.floor(dice.roll() * (WORLD_HEIGHT - 112));
      const blocked = blockers.some((b) => rectOverlaps(px - 22, py - 22, 44, 44, b.x, b.y, b.width, b.height, 14));
      const nearOtherProp = props.some((other) => Math.hypot(px - other.x, py - other.y) < 42);
      const nearSpawn = Math.hypot(px - 74, py - WORLD_HEIGHT / 2) < 95;
      if (!blocked && !nearOtherProp && !nearSpawn) {
        const hp = kind === "pipe-tree" ? 32 : kind === "crystal" ? 28 : kind === "canister" ? 18 : 22;
        props.push({ id: floor * 5000 + nextEntityId++, x: px, y: py, radius: kind === "pipe-tree" ? 15 : 13, kind, health: hp, maxHealth: hp, broken: false });
        break;
      }
    }
  }

  let rareChest: RareChest | null = null;
  if (dice.roll() < (isBossFloor ? 0.45 : 0.22)) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const cx = 220 + Math.floor(dice.roll() * (WORLD_WIDTH - 320));
      const cy = 62 + Math.floor(dice.roll() * (WORLD_HEIGHT - 124));
      const blocked = blockers.some((b) => rectOverlaps(cx - 18, cy - 18, 36, 36, b.x, b.y, b.width, b.height, 26));
      const hitsProp = props.some((pr) => Math.hypot(cx - pr.x, cy - pr.y) < 36);
      if (!blocked && !hitsProp) {
        rareChest = { x: cx, y: cy, opened: false, rarity: rollRarity(floor, "Rare"), isMimic: dice.roll() < MIMIC_CHANCE };
        break;
      }
    }
  }

  const sectorName = isFinalBoss
    ? "GRAND HALL · SIGNAL SOVEREIGN F100"
    : isBossFloor
      ? `SECTOR ${biome.sectorNumber}: ${biome.name} · GUARDIAN F${floor}`
      : `SECTOR ${biome.sectorNumber}: ${biome.name} · FLOOR ${String(floor).padStart(2, "0")}`;

  return {
    name: sectorName,
    biome,
    signalNote: isFinalBoss ? "The origin broadcast resonates at full amplitude." : isBossFloor ? "Seismic anchor detected. Defeating the Guardian locks a Signal Link." : biome.ambientNote,
    blockers,
    props,
    isBossFloor,
    isFinalBoss,
    bossSpec,
    rareChest,
  };
}

function findClearEnemySpawn(room: RoomDefinition, radius: number, minX: number, maxX: number, preferredY?: number) {
  if (preferredY !== undefined) {
    const startX = clamp(maxX - 30, minX, maxX);
    if (!collidesWithBlocker(startX, preferredY, room, radius + 8)) return { x: startX, y: preferredY };
  }
  for (let attempt = 0; attempt < 50; attempt++) {
    const x = minX + Math.floor(dice.roll() * Math.max(1, maxX - minX));
    const y = 52 + Math.floor(dice.roll() * (WORLD_HEIGHT - 104));
    if (Math.hypot(x - 74, y - WORLD_HEIGHT / 2) > 190 && !collidesWithBlocker(x, y, room, radius + 8)) return { x, y };
  }
  for (let y = 56; y <= WORLD_HEIGHT - 56; y += 24) {
    if (!collidesWithBlocker(WORLD_WIDTH - 115, y, room, radius + 6)) return { x: WORLD_WIDTH - 115, y };
  }
  return { x: WORLD_WIDTH - 110, y: WORLD_HEIGHT / 2 };
}

function pickEnemyClassForFloor(floor: number, index: number): EnemyClassId {
  if (floor <= 2) return index % 3 === 2 ? "brute" : "stalker";
  if (floor <= 10) {
    const pool: EnemyClassId[] = ["stalker", "archer", "brute"];
    return pool.at((floor + index) % pool.length)!;
  }
  if (floor <= 20) {
    const pool: EnemyClassId[] = ["stalker", "archer", "brute", "phaser"];
    return pool.at((floor * 3 + index) % pool.length)!;
  }
  if (floor <= 60) {
    const pool: EnemyClassId[] = ["stalker", "archer", "brute", "phaser", "flyer"];
    return pool.at((floor * 3 + index) % pool.length)!;
  }
  const pool: EnemyClassId[] = ["stalker", "archer", "brute", "phaser", "flyer", "demodrone"];
  return pool.at((floor * 3 + index) % pool.length)!;
}

function weaponForEnemyClass(kind: EnemyClassId): WeaponArchetype {
  switch (kind) {
    case "dummy":
    case "stalker":
    case "burrower":
    case "mimic":
    case "demodrone": return "Sword";
    case "brute": return "Plasma Cleaver";
    case "archer": return "Rapier";
    case "phaser": return "Plasma Cleaver";
    case "flyer": return "Rapier";
    case "bandit": return "Sword";
    case "boss": return "Executioner";
  }
}

const FLANK_SLOTS = Array.of(0, -0.95, 0.95, -1.75, 1.75, 2.5, -2.5, 3.14);

function getEarlyDamageFactor(floor: number): number {
  const F = BALANCE.enemyDamageFactor;
  if (floor <= F.earlyUntilFloor) return F.early;
  if (floor <= F.middleUntilFloor) return F.early + ((floor - F.earlyUntilFloor) / F.middleFloors) * F.middleRise;
  return F.late + (floor - F.middleUntilFloor) * F.latePerFloor;
}

function makeEnemyEntity(floor: number, id: number, kind: EnemyClassId, x: number, y: number, index = 0, burrowed = false): Enemy {
  const standardScale = 1 + (floor - 1) * BALANCE.enemyGrowth.healthPerFloor;
  const hpTable: Readonly<Record<string, number>> = BALANCE.enemyHealth;
  const baseHp =
    kind === "dummy" ? 9999 :
    Object.prototype.hasOwnProperty.call(hpTable, kind) ? hpTable[kind]! : hpTable.stalker!;
  const hp = kind === "dummy" ? 9999 : Math.round(baseHp * standardScale);
  const baseSpeed =
    kind === "dummy" ? 0 :
    kind === "bandit" ? 132 :
    kind === "demodrone" ? 128 :
    kind === "burrower" ? 122 :
    kind === "mimic" ? 112 :
    kind === "flyer" ? 118 :
    kind === "archer" ? 96 :
    kind === "phaser" ? 92 :
    kind === "brute" ? 72 : 102;
  const dmgTable: Readonly<Record<string, number>> = BALANCE.enemyDamage;
  const baseDamage =
    kind === "dummy" ? 6 :
    kind === "bandit" ? 0 :
    Object.prototype.hasOwnProperty.call(dmgTable, kind) ? dmgTable[kind]! : dmgTable.stalker!;

  return {
    id,
    kind,
    weapon: weaponForEnemyClass(kind),
    x,
    y,
    z: kind === "flyer" ? 36 : 0,
    health: hp,
    maxHealth: hp,
    speed: kind === "dummy" ? 0 : Math.min(182, baseSpeed + floor * 0.4),
    damage: kind === "bandit" ? 0 : Math.round(baseDamage * (1 + Math.max(0, floor - 1) * BALANCE.enemyGrowth.damagePerFloor) * getEarlyDamageFactor(floor)),
    flankAngle: FLANK_SLOTS.at(index % FLANK_SLOTS.length) ?? 0,
    windupMs: 0,
    maxWindupMs: kind === "brute" ? 560 : 420,
    abilityCooldownMs: 1400 + index * 280,
    specialWindupMs: 0,
    maxSpecialWindupMs: kind === "phaser" ? 420 : 400,
    specialType: "none",
    aimTargetX: 74,
    aimTargetY: WORLD_HEIGHT / 2,
    diveStartX: x,
    diveStartY: y,
    attackCooldownMs: 220 + index * 90,
    stunMs: 0,
    hitFlashMs: 0,
    facingX: -1,
    facingY: 0,
    strafeSign: index % 2 === 0 ? 1 : -1,
    stolenGold: 0,
    stolenDiamonds: 0,
    stealEscapeTimerMs: 0,
    groundedVulnerableMs: 0,
    perchX: x,
    perchY: y,
    spawnTimerMs: 0,
    barrageRemainingMs: 0,
    barrageShotTimerMs: 0,
    fuseMs: kind === "demodrone" ? 5000 : 0,
    burrowed,
    chargeDirX: -1,
    chargeDirY: 0,
  };
}

function createEnemiesForRoom(roomIndex: number, room: RoomDefinition): Enemy[] {
  const floor = roomIndex + 1;
  const enemies: Enemy[] = [];

  if (room.isBossFloor) {
    const spec = room.bossSpec ?? getBossSpecForFloor(floor);
    const bossHp = getBossMaxHpForFloor(floor);
    const bossPos = findClearEnemySpawn(room, 24, WORLD_WIDTH - 220, WORLD_WIDTH - 135, WORLD_HEIGHT / 2);
    const isPassiveSummoner = spec.archetype === "matriarch-30" || spec.archetype === "vanguard-70";

    enemies.push({
      id: floor * 1000 + 1,
      kind: "boss",
      weapon: "Executioner",
      bossSpec: spec,
      x: bossPos.x,
      y: bossPos.y,
      z: 0,
      health: bossHp,
      maxHealth: bossHp,
      speed: spec.archetype === "vanguard-70" ? 0 : spec.archetype === "matriarch-30" ? 62 : Math.min(138, 76 + floor * 0.4),
      damage: isPassiveSummoner ? 0 : Math.round((room.isFinalBoss ? BALANCE.boss.finalBossDamage : BALANCE.boss.damage) * (1 + (floor - 1) * BALANCE.boss.damagePerFloor) * getEarlyDamageFactor(floor)),
      flankAngle: 0,
      windupMs: 0,
      maxWindupMs: 560,
      abilityCooldownMs: 2000,
      specialWindupMs: 0,
      maxSpecialWindupMs: 680,
      specialType: "none",
      aimTargetX: 74,
      aimTargetY: WORLD_HEIGHT / 2,
      diveStartX: bossPos.x,
      diveStartY: bossPos.y,
      attackCooldownMs: 420,
      stunMs: 0,
      hitFlashMs: 0,
      facingX: -1,
      facingY: 0,
      strafeSign: 1,
      stolenGold: 0,
      stolenDiamonds: 0,
      stealEscapeTimerMs: 0,
      groundedVulnerableMs: 0,
      perchX: bossPos.x,
      perchY: bossPos.y,
      spawnTimerMs: spec.archetype === "vanguard-70" ? 2000 : 3000,
      barrageRemainingMs: 0,
      barrageShotTimerMs: 0,
      fuseMs: 0,
      burrowed: false,
      chargeDirX: -1,
      chargeDirY: 0,
    });
  }

  const pipeTrees = room.props.filter((p) => p.kind === "pipe-tree" && !p.broken);
  const mobCount = room.isBossFloor
    ? (room.bossSpec?.archetype === "matriarch-30" || room.bossSpec?.archetype === "vanguard-70" ? 0 : Math.min(4, 1 + Math.floor(floor / 25)))
    : Math.min(11, 3 + Math.floor(floor / 4));

  for (let i = 0; i < mobCount; i++) {
    const kind = pickEnemyClassForFloor(floor, i);
    const radius = kind === "brute" ? 15 : 12;
    let spawn = findClearEnemySpawn(room, radius, 290, WORLD_WIDTH - 95);
    if (kind === "flyer" && pipeTrees.length > 0) {
      const tree = pipeTrees.at(i % pipeTrees.length)!;
      spawn = { x: tree.x, y: tree.y };
    }
    enemies.push(makeEnemyEntity(floor, floor * 1000 + i + 10, kind, spawn.x, spawn.y, i));
  }

  if (!room.isBossFloor && floor >= 71) {
    const burrowCount = 2 + (floor % 2);
    for (let b = 0; b < burrowCount; b++) {
      const bSpot = findClearEnemySpawn(room, 12, 260, WORLD_WIDTH - 95);
      enemies.push(makeEnemyEntity(floor, floor * 1000 + 70 + b, "burrower", bSpot.x, bSpot.y, b, true));
    }
  }

  if (!room.isBossFloor && dice.roll() < 0.28) {
    const bSpawn = findClearEnemySpawn(room, 12, 320, WORLD_WIDTH - 95);
    enemies.push(makeEnemyEntity(floor, floor * 1000 + 99, "bandit", bSpawn.x, bSpawn.y, 0));
  }

  return enemies;
}

export function getEffectiveGearStats(item: GearItem, slotLevel = 1) {
  const slotMult = 1 + (Math.max(1, slotLevel) - 1) * 0.08;
  const ascendMult = Math.pow(1.28, Math.max(0, item.ascensionRank));
  const mult = slotMult * ascendMult;
  return {
    attack: Math.round(item.attackBonus * mult),
    health: Math.round(item.healthBonus * mult),
    guard: Math.round(item.guardBonus * mult),
    agility: Math.round(item.agilityBonus * (1 + (Math.max(1, slotLevel) - 1) * 0.04 + item.ascensionRank * 0.12)),
  };
}

export function computePlayerMaxStats(level: number, stats: SurveyorStats, equipped: EquippedGearMap, slotUpgrades?: SlotUpgradeMap, activeSkinId?: string) {
  let bonusHp = 0;
  let bonusStamina = 0;
  let bonusAtk = 0;
  let bonusAgi = 0;
  for (const slot of ALL_GEAR_SLOTS) {
    const item = equipped[slot];
    if (!item) continue;
    const eff = getEffectiveGearStats(item, slotUpgrades ? slotUpgrades[slot] : 1);
    bonusHp += eff.health;
    bonusStamina += eff.guard;
    bonusAtk += eff.attack;
    bonusAgi += eff.agility;
  }
  const skin = activeSkinId ? getSkinTheme(activeSkinId) : null;
  const H = BALANCE.hero;
  const baseHp = H.health + (level - 1) * H.healthPerLevel + stats.healthPoints * H.healthPerPoint + bonusHp;
  const baseAtk = H.attack + (level - 1) * H.attackPerLevel + stats.damagePoints * H.attackPerPoint + bonusAtk;
  return {
    maxHealth: Math.round(baseHp * (1 + (skin?.healthPct ?? 0))),
    maxStamina: H.stamina + stats.agilityPoints * H.staminaPerPoint + Math.round(bonusStamina * H.staminaFromGuard) + (skin?.staminaBonus ?? 0),
    totalAttack: Math.round(baseAtk * (1 + (skin?.attackPct ?? 0))),
    moveSpeedBonus: Math.min(H.speedBonusCap, stats.agilityPoints * H.speedPerPoint + bonusAgi + (skin?.speedBonus ?? 0)),
    goldMultiplier: 1 + (skin?.goldPct ?? 0),
  };
}

function makePlayerForProfile(profile: SurveyorProfile) {
  const computed = computePlayerMaxStats(profile.level, profile.stats, profile.equippedGear, profile.slotUpgradeLevels, profile.activeSkin);
  return {
    x: 74,
    y: WORLD_HEIGHT / 2,
    vx: 0,
    vy: 0,
    health: computed.maxHealth,
    maxHealth: computed.maxHealth,
    stamina: computed.maxStamina,
    maxStamina: computed.maxStamina,
    level: profile.level,
    xp: profile.xp,
    xpToNext: profile.xpToNext,
    stats: { ...profile.stats },
    facingX: 1,
    facingY: 0,
    attackCooldownMs: 0,
    attackMs: 0,
    chargeHoldMs: 0,
    lastSwingCharged: false,
    dodgeCooldownMs: 0,
    dodgeMs: 0,
    invulnerableMs: 0,
    guarding: false,
    guardHeldMs: 0,
  };
}

function generateDiamondShopOffers(floor: number): ShopOffer[] {
  const mysteryCost = 3 + Math.floor(dice.roll() * 10);
  const featuredSlot: GearSlot = ALL_GEAR_SLOTS.at(Math.floor(dice.roll() * ALL_GEAR_SLOTS.length))!;
  const featuredItem = makeGear(floor + 3, featuredSlot, floor >= 25 ? "Legendary" : "Epic");
  return [
    { id: "shop-stim", kind: "stim", label: "Nanite Repair Stim", description: "Restores 100% HP & Stamina immediately.", diamondCost: 2, purchased: false },
    { id: "shop-mystery", kind: "mystery", label: "Mystery Relic Cache", description: "Decrypts a random gear piece across all rarities.", diamondCost: mysteryCost, purchased: false },
    { id: "shop-gear-featured", kind: "gear", label: `${featuredItem.name} (${featuredItem.rarity})`, description: `Tier ${featuredItem.power} ${featuredItem.slot.toUpperCase()} · Stackable for Fusion.`, diamondCost: featuredItem.rarity === "Legendary" ? 14 : 9, item: featuredItem, purchased: false },
  ];
}
export function createDeepSignalRun(profile: SurveyorProfile = createDefaultSurveyorProfile(), startFloor = 1, initialStatus: RunStatus = "title"): DeepSignalRun {
  const validStart = profile.unlockedSignalLinks.includes(startFloor) ? startFloor : 1;
  const roomIndex = Math.max(0, validStart - 1);
  const firstRoom = generateProceduralRoom(roomIndex);
  return {
    status: initialStatus,
    roomIndex,
    startFloor: validStart,
    tutorialStep: 1,
    tutorialReps: 0,
    dummySpeech: "",
    dummySpeechFadeMs: 0,
    dummyGone: false,
    doorOpenProgress: 0,
    doorSlamFlashMs: 0,
    cutsceneTimerMs: 0,
    dyingBoss: null,
    currentRoom: firstRoom,
    overdriveMode: false,
    profile,
    player: makePlayerForProfile(profile),
    enemies: createEnemiesForRoom(roomIndex, firstRoom),
    projectiles: [],
    combatPopups: [],
    particles: [],
    hitstopMs: 0,
    shakeMs: 0,
    lastHitSound: null,
    lastKillSound: null,
    lastPickupSound: null,
    pickups: [],
    carriedGear: [],
    carriedTapes: [],
    carriedGold: 0,
    carriedDiamonds: 0,
    shopOffers: [],
    equippedGear: { ...profile.equippedGear },
    kills: 0,
    score: 0,
    damageBlocked: 0,
    roomCleared: false,
    lostGearCount: 0,
    lastBossEvent: null,
    pendingBossLore: null,
    lastAscensionResult: null,
    message: msg("run.press_play", "Press PLAY to enter the subterranean complex."),
    attackWasDown: false,
    dodgeWasDown: false,
    interactWasDown: false,
  };
}

export function startDeepSignalRun(state: DeepSignalRun, requestedFloor?: number): DeepSignalRun {
  resetBossSwipes();
  const chosenFloor = requestedFloor && state.profile.unlockedSignalLinks.includes(requestedFloor) ? requestedFloor : state.startFloor;
  if (chosenFloor === 1 && !state.profile.introWatched) {
    const trainingRoom = generateTrainingRoom();
    const dummy = makeEnemyEntity(0, 99999, "dummy", 465, WORLD_HEIGHT / 2, 0);
    return {
      ...createDeepSignalRun(state.profile, 1, "entering-cave"),
      status: "entering-cave",
      cutsceneTimerMs: 4200,
      tutorialStep: 1,
      tutorialReps: 0,
      dummySpeech: msg("tutorial.dummy.step1_intro", "HA! YOU THINK YOU CAN SURVIVE DOWN THERE? PROVE IT—LEFT-CLICK TO SLASH ME (0/3)!"),
      dummySpeechFadeMs: 0,
      dummyGone: false,
      doorOpenProgress: 0,
      currentRoom: trainingRoom,
      enemies: [dummy],
      message: msg("run.approaching_outpost", "APPROACHING BRIGHT TOMORROWS COMPANY OUTPOST..."),
    };
  }
  const updatedProfile: SurveyorProfile = { ...state.profile, lastBattledFloor: chosenFloor };
  const fresh = createDeepSignalRun(updatedProfile, chosenFloor, "playing");
  const isBoss = chosenFloor % 10 === 0 && fresh.currentRoom.bossSpec;
  return {
    ...fresh,
    status: isBoss ? "boss-intro" : "playing",
    cutsceneTimerMs: isBoss ? 2200 : 0,
    message: msg("floor.enter", "FLOOR " + String(chosenFloor).padStart(2, "0") + " · " + fresh.currentRoom.biome.name, { floor: String(chosenFloor).padStart(2, "0"), sector: fresh.currentRoom.biome.name }),
  };
}

export function skipTrainingTutorial(state: DeepSignalRun): DeepSignalRun {
  const updatedProfile: SurveyorProfile = { ...state.profile, introWatched: true, lastBattledFloor: 1 };
  const fresh = createDeepSignalRun(updatedProfile, 1, "playing");
  return { ...fresh, doorSlamFlashMs: 900, message: msg("run.bulkhead_sealed", "BULKHEAD SEALED BEHIND YOU · FLOOR 01") };
}

export function advanceCutscene(state: DeepSignalRun, dtMs: number): DeepSignalRun {
  if (state.status === "entering-cave") {
    const nextTimer = state.cutsceneTimerMs - dtMs;
    if (nextTimer <= 0) {
      return {
        ...state,
        status: "training",
        cutsceneTimerMs: 0,
        message: msg("run.outside_courtyard", "OUTSIDE COURTYARD · PROVE YOUR SKILL TO THE TRAINING DUMMY"),
      };
    }
    return { ...state, cutsceneTimerMs: nextTimer };
  }
  if (state.status === "boss-intro") {
    const nextTimer = state.cutsceneTimerMs - dtMs;
    if (nextTimer <= 0) {
      return { ...state, status: "playing", cutsceneTimerMs: 0 };
    }
    return { ...state, cutsceneTimerMs: nextTimer };
  }
  if (state.status === "boss-dying" && state.dyingBoss) {
    const nextProgress = state.dyingBoss.progress + dtMs / 1750;
    const particles = [...state.particles];
    if (dice.roll() < 0.75) {
      spawnHitSparks(particles, state.dyingBoss.x + (dice.roll() - 0.5) * 36, state.dyingBoss.y - 24 * (1 - Math.min(1, nextProgress)), state.dyingBoss.spec.glowColor, 3, 75);
    }
    if (nextProgress >= 1) {
      return {
        ...state,
        status: "boss-lore",
        dyingBoss: null,
        particles,
      };
    }
    return {
      ...state,
      dyingBoss: { ...state.dyingBoss, progress: nextProgress },
      particles,
    };
  }
  return state;
}
function moveCharacter(x: number, y: number, dx: number, dy: number, room: RoomDefinition, radius = PLAYER_RADIUS, ignoreBlockers = false) {
  let nextX = clamp(x + dx, 28, WORLD_WIDTH - 28);
  if (!ignoreBlockers && collidesWithBlocker(nextX, y, room, radius)) nextX = x;
  let nextY = clamp(y + dy, 28, WORLD_HEIGHT - 28);
  if (!ignoreBlockers && collidesWithBlocker(nextX, nextY, room, radius)) nextY = y;
  return { x: nextX, y: nextY };
}

function moveEnemyToPoint(enemy: Enemy, targetX: number, targetY: number, seconds: number, room: RoomDefinition, ignoreBlockers = false) {
  const radius = enemy.kind === "boss" ? 20 : enemy.kind === "brute" ? 14 : 11;
  const stepDist = enemy.speed * seconds;
  const baseAngle = Math.atan2(targetY - enemy.y, targetX - enemy.x);
  const candidateAngles = [baseAngle, baseAngle + enemy.strafeSign * 0.5, baseAngle - enemy.strafeSign * 0.5, baseAngle + enemy.strafeSign * 1.1, baseAngle - enemy.strafeSign * 1.1];
  for (let i = 0; i < candidateAngles.length; i++) {
    const angle = candidateAngles.at(i)!;
    const vx = Math.cos(angle);
    const vy = Math.sin(angle);
    const lookAheadX = clamp(enemy.x + vx * Math.max(stepDist, 14), 28, WORLD_WIDTH - 28);
    const lookAheadY = clamp(enemy.y + vy * Math.max(stepDist, 14), 28, WORLD_HEIGHT - 28);
    if (ignoreBlockers || !collidesWithBlocker(lookAheadX, lookAheadY, room, radius)) {
      const moved = moveCharacter(enemy.x, enemy.y, vx * stepDist, vy * stepDist, room, radius, ignoreBlockers);
      if (Math.hypot(moved.x - enemy.x, moved.y - enemy.y) > stepDist * 0.35) {
        return { x: moved.x, y: moved.y, flipStrafe: i >= 3 && i % 2 === 1 };
      }
    }
  }
  const toward = normalized(targetX - enemy.x, targetY - enemy.y, -1, 0);
  const fallback = moveCharacter(enemy.x, enemy.y, toward.x * stepDist, toward.y * stepDist, room, radius, ignoreBlockers);
  return { x: fallback.x, y: fallback.y, flipStrafe: true };
}

function getWeaponSwingSpec(weapon?: WeaponArchetype) {
  switch (weapon) {
    case "Rapier": return { range: 54, coneDot: 0.35, cooldown: 205, knockback: 9, damageMult: 0.98 };
    case "Broadsword": return { range: 50, coneDot: -0.05, cooldown: 330, knockback: 18, damageMult: 1.14 };
    case "Plasma Cleaver": return { range: 58, coneDot: 0.08, cooldown: 285, knockback: 15, damageMult: 1.22 };
    case "Executioner": return { range: 56, coneDot: -0.15, cooldown: 370, knockback: 22, damageMult: 1.38 };
    default: return { range: 48, coneDot: 0.12, cooldown: 270, knockback: 13, damageMult: 1.0 };
  }
}

function addXP(player: DeepSignalRun["player"], xpGained: number) {
  let xp = player.xp + xpGained;
  let level = player.level;
  let xpToNext = player.xpToNext;
  let unspentStatPoints = 0;
  while (xp >= xpToNext) {
    xp -= xpToNext;
    level += 1;
    unspentStatPoints += 1;
    xpToNext = Math.round(xpToNext * BALANCE.hero.xpGrowth + BALANCE.hero.xpGrowthAdd);
  }
  return { xp, level, xpToNext, unspentStatPoints };
}

function recordDiscoveredItem(profile: SurveyorProfile, baseKey: string, count = 1): SurveyorProfile {
  const discoveredItems = profile.discoveredItems.includes(baseKey) ? profile.discoveredItems : [...profile.discoveredItems, baseKey];
  return { ...profile, discoveredItems, totalItemsFound: profile.totalItemsFound + count, itemFoundCount: { ...profile.itemFoundCount, [baseKey]: (profile.itemFoundCount[baseKey] ?? 0) + count } };
}

function recordEnemyKillTelemetry(profile: SurveyorProfile, enemyKey: string, equippedWeaponKey?: string): SurveyorProfile {
  const prev = profile.enemyRecords[enemyKey] ?? { kills: 0, deathsTo: 0, goldDropped: 0, gemsDropped: 0 };
  return {
    ...profile,
    enemyRecords: { ...profile.enemyRecords, [enemyKey]: { ...prev, kills: prev.kills + 1 } },
    itemKillsCount: equippedWeaponKey ? { ...profile.itemKillsCount, [equippedWeaponKey]: (profile.itemKillsCount[equippedWeaponKey] ?? 0) + 1 } : profile.itemKillsCount,
  };
}

function recordEnemyLootTelemetry(profile: SurveyorProfile, enemyKey: string, gold: number, gems: number, rarity?: GearRarity): SurveyorProfile {
  const prev = profile.enemyRecords[enemyKey] ?? { kills: 0, deathsTo: 0, goldDropped: 0, gemsDropped: 0 };
  const bestRarity = rarity && (!prev.bestRarity || RARITY_RANK[rarity] > RARITY_RANK[prev.bestRarity]) ? rarity : prev.bestRarity;
  return { ...profile, enemyRecords: { ...profile.enemyRecords, [enemyKey]: { ...prev, goldDropped: prev.goldDropped + gold, gemsDropped: prev.gemsDropped + gems, bestRarity } } };
}

function recordEnemyDeathTelemetry(profile: SurveyorProfile, killerKey: string): SurveyorProfile {
  const prev = profile.enemyRecords[killerKey] ?? { kills: 0, deathsTo: 0, goldDropped: 0, gemsDropped: 0 };
  return { ...profile, enemyRecords: { ...profile.enemyRecords, [killerKey]: { ...prev, deathsTo: prev.deathsTo + 1 } } };
}

function spawnHitSparks(particles: VisualParticle[], x: number, y: number, color: string, count = 6, speed = 115) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (dice.roll() - 0.5) * 0.6;
    const spd = speed * (0.55 + dice.roll() * 0.7);
    particles.push({ id: nextEntityId++, x, y, z: 12, vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd, vz: 60 + dice.roll() * 80, size: 3, color, lifeMs: 260, maxLifeMs: 260 });
  }
}

function spawnLootBounce(pickups: LootPickup[], x: number, y: number, payload: { item?: GearItem; tapeId?: string; goldAmount?: number; diamondAmount?: number }) {
  const angle = dice.roll() * Math.PI * 2;
  const speed = 42 + dice.roll() * 68;
  pickups.push({ id: nextEntityId++, x, y, z: 8, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, vz: 145 + dice.roll() * 75, ...payload });
}

function findDummyTeleportSpot(currentX: number, currentY: number, playerX: number, playerY: number) {
  const candidates = [{ x: 520, y: 120 }, { x: 520, y: 300 }, { x: 340, y: 115 }, { x: 340, y: 305 }, { x: 465, y: WORLD_HEIGHT / 2 }];
  for (const spot of candidates) {
    if (Math.hypot(spot.x - currentX, spot.y - currentY) > 90 && Math.hypot(spot.x - playerX, spot.y - playerY) > 105) return spot;
  }
  return { x: 465, y: WORLD_HEIGHT / 2 };
}

export function stepDeepSignalRun(state: DeepSignalRun, input: PlayerInput, dtMs: number): DeepSignalRun {
  if (state.status !== "playing" && state.status !== "training") return state;
  const isTraining = state.status === "training";
  const deltaMs = Math.min(50, Math.max(0, dtMs));
  let hitstopMs = Math.max(0, state.hitstopMs - deltaMs);
  const shakeMs = Math.max(0, state.shakeMs - deltaMs);
  let lastHitSound = state.lastHitSound;
  let lastKillSound = state.lastKillSound;
  let lastPickupSound = state.lastPickupSound;
  const doorSlamFlashMs = Math.max(0, state.doorSlamFlashMs - deltaMs);
  const combatPopups = state.combatPopups.map((p) => ({ ...p, y: p.y - 0.025 * deltaMs, lifeMs: p.lifeMs - deltaMs })).filter((p) => p.lifeMs > 0);
  const particles = state.particles
    .map((pt) => {
      const s = deltaMs / 1000;
      const nz = Math.max(0, pt.z + pt.vz * s);
      return { ...pt, x: pt.x + pt.vx * s, y: pt.y + pt.vy * s, z: nz, vz: nz > 0 ? pt.vz - 460 * s : 0, lifeMs: pt.lifeMs - deltaMs };
    })
    .filter((pt) => pt.lifeMs > 0);

  if (hitstopMs > 0) return { ...state, hitstopMs, shakeMs, doorSlamFlashMs, combatPopups, particles };

  const seconds = deltaMs / 1000;
  const floor = state.roomIndex + 1;
  let tutorialStep = state.tutorialStep;
  let tutorialReps = state.tutorialReps;
  let dummySpeech = state.dummySpeech;
  let dummySpeechFadeMs = state.dummySpeechFadeMs > 0 ? Math.max(0, state.dummySpeechFadeMs - deltaMs) : 0;
  let dummyGone = state.dummyGone;
  let doorOpenProgress = dummyGone ? Math.min(1, state.doorOpenProgress + seconds * 1.4) : state.doorOpenProgress;

  let profile = { ...state.profile, totalTimePlayedMs: state.profile.totalTimePlayedMs + deltaMs };
  const computed = computePlayerMaxStats(state.player.level, state.player.stats, state.equippedGear, profile.slotUpgradeLevels, profile.activeSkin);
  const player = { ...state.player, maxHealth: computed.maxHealth, maxStamina: computed.maxStamina, health: Math.min(computed.maxHealth, state.player.health) };

  player.attackCooldownMs = Math.max(0, player.attackCooldownMs - deltaMs);
  player.attackMs = Math.max(0, player.attackMs - deltaMs);
  player.dodgeCooldownMs = Math.max(0, player.dodgeCooldownMs - deltaMs);
  player.dodgeMs = Math.max(0, player.dodgeMs - deltaMs);
  player.invulnerableMs = Math.max(0, player.invulnerableMs - deltaMs);

  const hasLook = Math.hypot(input.lookX, input.lookY) > 0.1;
  const hasMove = Math.hypot(input.moveX, input.moveY) > 0.1;
  if (hasLook) {
    const dir = normalized(input.lookX, input.lookY, player.facingX, player.facingY);
    player.facingX = dir.x;
    player.facingY = dir.y;
  } else if (hasMove) {
    const dir = normalized(input.moveX, input.moveY, player.facingX, player.facingY);
    player.facingX = dir.x;
    player.facingY = dir.y;
  }

  const dodgePressed = input.dodge && !state.dodgeWasDown;
  if (dodgePressed && player.dodgeCooldownMs <= 0 && player.stamina >= 20) {
    const dashDir = hasMove ? normalized(input.moveX, input.moveY) : { x: player.facingX, y: player.facingY };
    player.vx = dashDir.x * 435;
    player.vy = dashDir.y * 435;
    player.dodgeMs = 210;
    player.dodgeCooldownMs = 680;
    player.invulnerableMs = 450;
    player.stamina = Math.max(0, player.stamina - 20);
    spawnHitSparks(particles, player.x, player.y, "#63d2ff", 8, 95);
    combatPopups.push({ id: nextEntityId++, x: player.x, y: player.y - 20, text: msg("popup.invincible_dash", "INVINCIBLE DASH"), color: "#63d2ff", lifeMs: 520 });
    if (isTraining && tutorialStep === 3 && !dummyGone) {
      tutorialReps += 1;
      if (tutorialReps >= 3) {
        tutorialStep = 4;
        tutorialReps = 0;
        dummySpeech = msg("tutorial.dummy.step4_intro", "ENOUGH! DODGE THIS—HOLD RIGHT-CLICK TO SHIELD-BLOCK MY BOLTS (0/3)!");
      } else {
        dummySpeech = msg("tutorial.dummy.step3_progress", `GRR! TOO FAST—STOP SHOWING OFF! PRESS SPACE TO DASH (${tutorialReps}/3)!`, { reps: tutorialReps });
      }
    }
  }

  const wantsGuard = input.guard && player.stamina > 3 && player.dodgeMs <= 0;
  if (wantsGuard && !player.guarding) player.guardHeldMs = 0;
  else if (wantsGuard) player.guardHeldMs += deltaMs;
  player.guarding = wantsGuard;
  player.stamina = player.guarding ? Math.max(0, player.stamina - 10 * seconds) : Math.min(player.maxStamina, player.stamina + 16 * seconds);

  if (player.dodgeMs > 0) {
    const moved = moveCharacter(player.x, player.y, player.vx * seconds, player.vy * seconds, state.currentRoom);
    player.x = moved.x;
    player.y = moved.y;
  } else if (hasMove) {
    const moveDir = normalized(input.moveX, input.moveY);
    const speed = (178 + computed.moveSpeedBonus) * (player.guarding ? 0.62 : 1) * (player.chargeHoldMs > 180 ? 0.78 : 1);
    const moved = moveCharacter(player.x, player.y, moveDir.x * speed * seconds, moveDir.y * speed * seconds, state.currentRoom);
    player.x = moved.x;
    player.y = moved.y;
  }

  let triggerSwing = false;
  let isChargedSwing = false;
  if (input.attack) {
    player.chargeHoldMs = Math.min(CHARGE_FULL_MS + 400, player.chargeHoldMs + deltaMs);
  } else if (state.attackWasDown && player.attackCooldownMs <= 0) {
    triggerSwing = true;
    isChargedSwing = player.chargeHoldMs >= CHARGE_FULL_MS;
    player.chargeHoldMs = 0;
  } else if (!input.attack) {
    player.chargeHoldMs = 0;
  }

  let enemies = state.enemies.map((e) => ({
    ...e,
    attackCooldownMs: Math.max(0, e.attackCooldownMs - deltaMs),
    abilityCooldownMs: Math.max(0, e.abilityCooldownMs - deltaMs),
    stunMs: Math.max(0, e.stunMs - deltaMs),
    hitFlashMs: Math.max(0, e.hitFlashMs - deltaMs),
    groundedVulnerableMs: Math.max(0, e.groundedVulnerableMs - deltaMs),
    stealEscapeTimerMs: e.stealEscapeTimerMs > 0 ? Math.max(0, e.stealEscapeTimerMs - deltaMs) : 0,
    fuseMs: e.kind === "demodrone" ? Math.max(0, e.fuseMs - deltaMs) : e.fuseMs,
  }));

  const surfaceAlive = enemies.some((e) => !e.burrowed);
  if (!surfaceAlive && enemies.some((e) => e.burrowed)) {
    enemies = enemies.map((e) => {
      if (!e.burrowed) return e;
      spawnHitSparks(particles, e.x, e.y, "#90a4ae", 12, 130);
      combatPopups.push({ id: nextEntityId++, x: e.x, y: e.y - 22, text: msg("popup.burrower_ambush", "BURROWER AMBUSH!"), color: "#cfd8dc", lifeMs: 750 });
      return { ...e, burrowed: false };
    });
  }

  const props = state.currentRoom.props.map((p) => ({ ...p }));
  let rareChest = state.currentRoom.rareChest ? { ...state.currentRoom.rareChest } : null;
  let kills = state.kills;
  let score = state.score;
  let damageBlocked = state.damageBlocked;
  const pickups = [...state.pickups];
  let carriedGold = state.carriedGold;
  let carriedDiamonds = state.carriedDiamonds;
  let message = state.message;
  let dyingBoss = state.dyingBoss;
  const mimicWake = wakeMimic(rareChest, player, floor, enemies, makeEnemyEntity, () => nextEntityId++);
  rareChest = mimicWake.chest;
  enemies = mimicWake.enemies;
  if (mimicWake.woke) combatPopups.push({ id: nextEntityId++, x: player.x, y: player.y - 30, text: msg("popup.mimic_wakes", "IT'S A MIMIC!"), color: "#ff5f6d", lifeMs: 900 });
  rareChest = tryOpenChest(rareChest, player, input.interact && !state.interactWasDown, floor, pickups, makeGear, spawnLootBounce);
  const newlySpawnedEnemies: Enemy[] = [];
  const equippedWeaponKey = state.equippedGear.weapon?.baseKey;

  if (triggerSwing && player.attackCooldownMs <= 0) {
    const swing = getWeaponSwingSpec(state.equippedGear.weapon?.weaponType);
    player.attackMs = isChargedSwing ? 210 : 155;
    player.attackCooldownMs = swing.cooldown;
    player.lastSwingCharged = isChargedSwing;

    if (isChargedSwing) {
      spawnHitSparks(particles, player.x + player.facingX * 20, player.y + player.facingY * 20, "#ffcf56", 12, 145);
      combatPopups.push({ id: nextEntityId++, x: player.x, y: player.y - 26, text: msg("popup.charge_cleave", "2X CHARGE CLEAVE!"), color: "#ffcf56", lifeMs: 650 });
    }

    const effectiveRange = isChargedSwing ? swing.range + 16 : swing.range;
    const effectiveCone = isChargedSwing ? -0.35 : swing.coneDot;

    for (const prop of props) {
      if (prop.broken) continue;
      const dist = Math.hypot(prop.x - player.x, prop.y - player.y);
      if (dist <= effectiveRange + prop.radius) {
        prop.health -= Math.max(10, Math.round(computed.totalAttack * (isChargedSwing ? 1.5 : 0.7)));
        spawnHitSparks(particles, prop.x, prop.y, prop.kind === "pipe-tree" ? "#63d2ff" : "#f5b971", 7, 95);
        if (prop.health <= 0) {
          prop.broken = true;
          player.stamina = Math.min(player.maxStamina, player.stamina + 8);
          if (dice.roll() < BALANCE.healing.crateFullHealChance) {
            player.health = player.maxHealth;
            spawnHitSparks(particles, player.x, player.y, "#69f0ae", 16, 130);
            combatPopups.push({ id: nextEntityId++, x: prop.x, y: prop.y - 22, text: msg("popup.full_heal", "100% FULL HEAL!"), color: "#69f0ae", lifeMs: 850 });
          } else {
            combatPopups.push({ id: nextEntityId++, x: prop.x, y: prop.y - 14, text: msg("popup.stamina_boost", "+8 STA"), color: "#6fe3c1", lifeMs: 520 });
          }
          if (dice.roll() < BALANCE.rewards.crateGoldChance) spawnLootBounce(pickups, prop.x, prop.y, { goldAmount: Math.round((BALANCE.rewards.crateGold + Math.floor(floor * BALANCE.rewards.crateGoldPerFloor)) * computed.goldMultiplier) });
          if (dice.roll() < BALANCE.rewards.crateGemChance) spawnLootBounce(pickups, prop.x, prop.y, { diamondAmount: 1 });
        }
      }
    }

    const swingRoom = { ...state.currentRoom, props }; // props broken by this swing no longer block it
    enemies = enemies
      .map((enemy) => {
        if (enemy.burrowed || (enemy.kind === "flyer" && enemy.z > 10)) return enemy;
        const dx = enemy.x - player.x;
        const dy = enemy.y - player.y;
        const dist = Math.hypot(dx, dy);
        const reach = enemy.kind === "boss" ? effectiveRange + 14 : effectiveRange;
        if (dist > reach) return enemy;
        const toEnemy = normalized(dx, dy, player.facingX, player.facingY);
        const dot = player.facingX * toEnemy.x + player.facingY * toEnemy.y;
        if (dist > 28 && dot < effectiveCone) return enemy;
        if (enemy.kind !== "dummy" && swingBlockedByWall(player.x, player.y, enemy.x, enemy.y, enemy.kind === "boss" ? 20 : enemy.kind === "brute" ? 14 : 11, swingRoom)) return enemy;

        if (enemy.kind === "dummy") {
          const dmg = Math.max(8, Math.round(computed.totalAttack * (isChargedSwing ? 2 : 1)));
          const nextSpot = findDummyTeleportSpot(enemy.x, enemy.y, player.x, player.y);
          spawnHitSparks(particles, enemy.x, enemy.y, "#63d2ff", 14, 140);
          lastHitSound = { kind: "hit", seq: (lastHitSound?.seq ?? 0) + 1 };
          combatPopups.push({ id: nextEntityId++, x: enemy.x, y: enemy.y - 20, text: isChargedSwing ? msg("popup.charge_hit", `2X CHARGE -${dmg}!`, { dmg }) : `-${dmg}!`, color: isChargedSwing ? "#ffcf56" : "#63d2ff", lifeMs: 650 });

          if (isTraining && tutorialStep === 1 && !isChargedSwing) {
            tutorialReps += 1;
            if (tutorialReps >= 3) {
              tutorialStep = 2;
              tutorialReps = 0;
              dummySpeech = msg("tutorial.dummy.step2_intro", `TCH... PURE LUCK. HOLD LEFT-CLICK FOR ${(CHARGE_FULL_MS / 1000).toFixed(1)}s UNTIL YOU GLOW GOLD, THEN RELEASE (0/3)!`, { secs: (CHARGE_FULL_MS / 1000).toFixed(1) });
            } else {
              dummySpeech = msg("tutorial.dummy.step1_progress", `OW! HEY, THAT ACTUALLY HURT! LUCKY SHOT—LEFT-CLICK AGAIN (${tutorialReps}/3)!`, { reps: tutorialReps });
            }
          } else if (isTraining && tutorialStep === 2 && isChargedSwing) {
            tutorialReps += 1;
            if (tutorialReps >= 3) {
              tutorialStep = 3;
              tutorialReps = 0;
              dummySpeech = msg("tutorial.dummy.step3_intro", "STOP IT, I'M MADE OF BURLAP! PRESS SPACE TO DASH PAST ME (0/3)!");
            } else {
              dummySpeech = msg("tutorial.dummy.step2_progress", `OUCH!! QUIT SWINGING SO HARD! DO THAT 2X CHARGE AGAIN (${tutorialReps}/3)!`, { reps: tutorialReps });
            }
          }
          return { ...enemy, x: nextSpot.x, y: nextSpot.y, hitFlashMs: 160 };
        }

        if (enemy.kind === "boss" && enemy.bossSpec?.archetype === "vanguard-70") {
          const blink = farBlinkSpot(() => findClearEnemySpawn(state.currentRoom, 22, 220, WORLD_WIDTH - 90), player.x, player.y);
          spawnHitSparks(particles, enemy.x, enemy.y, "#d9a066", 14, 140);
          enemy = { ...enemy, x: blink.x, y: blink.y };
        }

        const crit = dice.roll() < 0.18;
        const bruteArmorFactor = enemy.kind === "brute" ? 0.78 : 1;
        const chargeMult = isChargedSwing ? 2.0 : 1.0;
        const finalDamage = Math.max(4, Math.round(computed.totalAttack * swing.damageMult * chargeMult * bruteArmorFactor * (crit ? 1.5 : 1)));
        const push = (enemy.kind === "boss" ? swing.knockback * 0.2 : swing.knockback) * (isChargedSwing ? 1.45 : 1);
        const pushed = moveCharacter(enemy.x, enemy.y, toEnemy.x * push, toEnemy.y * push, state.currentRoom, enemy.kind === "boss" ? 20 : 12);
        const nextHp = enemy.health - finalDamage;
        hitstopMs = enemy.kind === "boss" ? 26 : isChargedSwing ? 22 : 14;
        lastHitSound = { kind: "hit", seq: (lastHitSound?.seq ?? 0) + 1 };
        spawnHitSparks(particles, enemy.x, enemy.y, isChargedSwing || crit ? "#ffcf56" : "#ff6b6b", isChargedSwing ? 11 : 6, 140);
        combatPopups.push({ id: nextEntityId++, x: enemy.x, y: enemy.y - 18, text: (isChargedSwing ? "2X -" : crit ? "CRIT -" : "-") + finalDamage, color: isChargedSwing || crit ? "#ffcf56" : "#ffffff", lifeMs: 650 });

        const enemyRecordKey = enemy.kind === "boss" ? `boss-${floor}` : enemy.kind;
        if (nextHp <= 0) {
          kills += 1;
          profile = recordEnemyKillTelemetry(profile, enemyRecordKey, equippedWeaponKey);
          const isBoss = enemy.kind === "boss";
          player.stamina = Math.min(player.maxStamina, player.stamina + (isBoss ? 50 : 22));
          lastKillSound = { isBoss, seq: (lastKillSound?.seq ?? 0) + 1 };
          score += isBoss ? 1200 * floor : 95 + floor * 12;
          const leveled = addXP(player, isBoss ? BALANCE.rewards.bossXp + floor * BALANCE.rewards.bossXpPerFloor : BALANCE.rewards.killXp + floor * BALANCE.rewards.killXpPerFloor);
          player.xp = leveled.xp;
          player.level = leveled.level;
          player.xpToNext = leveled.xpToNext;
          if (leveled.unspentStatPoints > 0) {
            profile = { ...profile, level: leveled.level, xp: leveled.xp, xpToNext: leveled.xpToNext, stats: { ...profile.stats, damagePoints: profile.stats.damagePoints + leveled.unspentStatPoints } };
          }
          spawnHitSparks(particles, enemy.x, enemy.y, isBoss ? "#ffcf56" : "#79f2cc", isBoss ? 26 : 12, 175);

          if (isBoss && enemy.bossSpec) {
            dyingBoss = { spec: enemy.bossSpec, x: enemy.x, y: enemy.y, facing: enemy.facingX >= 0 ? 1 : -1, progress: 0 };
            let droppedGoldTotal = 0;
            for (let c = 0; c < BALANCE.rewards.bossGoldPiles; c++) {
              const gAmt = Math.round((BALANCE.rewards.bossGold + floor * BALANCE.rewards.bossGoldPerFloor) * computed.goldMultiplier);
              droppedGoldTotal += gAmt;
              spawnLootBounce(pickups, enemy.x, enemy.y, { goldAmount: gAmt });
            }
            const gemCount = BALANCE.rewards.bossGems + Math.floor(floor / BALANCE.rewards.bossFloorsPerExtraGem);
            for (let g = 0; g < gemCount; g++) spawnLootBounce(pickups, enemy.x, enemy.y, { diamondAmount: 1 });
            const primaryRarity: GearRarity = floor >= 60 ? "Legendary" : floor >= 30 ? "Epic" : "Rare";
            spawnLootBounce(pickups, enemy.x, enemy.y, { item: makeGear(floor + 3, undefined, primaryRarity) });
            spawnLootBounce(pickups, enemy.x, enemy.y, { item: makeGear(floor + 2, undefined, floor >= FINAL_BOSS_FLOOR ? "Legendary" : floor >= 40 ? "Epic" : "Rare") });
            profile = recordEnemyLootTelemetry(profile, enemyRecordKey, droppedGoldTotal, gemCount, primaryRarity);
          } else if (enemy.kind === "bandit") {
            const returnGold = enemy.stolenGold + Math.round((BALANCE.rewards.banditGold + floor * BALANCE.rewards.banditGoldPerFloor) * computed.goldMultiplier);
            const returnDiamonds = enemy.stolenDiamonds + (dice.roll() < BALANCE.rewards.banditGemChance ? 1 : 0);
            profile = recordEnemyLootTelemetry(profile, enemyRecordKey, returnGold, returnDiamonds);
            spawnLootBounce(pickups, enemy.x, enemy.y, { goldAmount: returnGold });
            if (returnDiamonds > 0) spawnLootBounce(pickups, enemy.x, enemy.y, { diamondAmount: returnDiamonds });
          } else if (enemy.kind === "mimic") {
            const mimicLoot = dropMimicLoot(enemy, floor, pickups, makeGear, spawnLootBounce, enemy.lootRarity ?? MIMIC_LOOT_RARITY);
            profile = recordEnemyLootTelemetry(profile, enemyRecordKey, mimicLoot.gold, mimicLoot.gems, mimicLoot.rarity);
          } else if (!enemy.noLoot) {
            const gAmt = Math.round((BALANCE.rewards.killGold + Math.floor(floor * BALANCE.rewards.killGoldPerFloor)) * computed.goldMultiplier);
            spawnLootBounce(pickups, enemy.x, enemy.y, { goldAmount: gAmt });
            let droppedRarity: GearRarity | undefined;
            if (dice.roll() < BALANCE.rewards.gearDropChance) {
              const gearDrop = makeGear(floor);
              droppedRarity = gearDrop.rarity;
              spawnLootBounce(pickups, enemy.x, enemy.y, { item: gearDrop });
            }
            profile = recordEnemyLootTelemetry(profile, enemyRecordKey, gAmt, 0, droppedRarity);
          }
          return null;
        }
        return { ...enemy, x: pushed.x, y: pushed.y, health: nextHp, hitFlashMs: 130, windupMs: enemy.kind === "boss" ? enemy.windupMs : 0 };
      })
      .filter((e): e is Enemy => e !== null);
  }

  let projectiles = state.projectiles
    .map((proj) => ({ ...proj, x: proj.x + proj.vx * seconds, y: proj.y + proj.vy * seconds, lifeMs: proj.lifeMs - deltaMs }))
    .filter((proj) => shotSurvivesWalls(proj, state.currentRoom, player, isTraining, combatPopups, () => nextEntityId++))
    .filter((proj) => proj.lifeMs > 0 && proj.x >= 22 && proj.x <= WORLD_WIDTH - 22 && proj.y >= 22 && proj.y <= WORLD_HEIGHT - 22);

  const enemyPowerScale = 1 + Math.max(0, (computed.totalAttack - BALANCE.enemyPowerScale.heroAttackStart) / BALANCE.enemyPowerScale.heroAttackPerStep);

  enemies = enemies
    .map((enemy) => {
      if (enemy.burrowed) return enemy;
      if (enemy.kind === "dummy") {
        if (isTraining && tutorialStep === 4 && !dummyGone && enemy.abilityCooldownMs <= 0) {
          const aim = normalized(player.x - enemy.x, player.y - enemy.y, -1, 0);
          projectiles.push({ id: nextEntityId++, x: enemy.x + aim.x * 16, y: enemy.y + aim.y * 16, vx: aim.x * 175, vy: aim.y * 175, damage: 5, lifeMs: 2800, color: "#63d2ff", isArrow: true });
          return { ...enemy, abilityCooldownMs: 1650, facingX: aim.x, facingY: aim.y };
        }
        return enemy;
      }

      if (enemy.kind === "demodrone") {
        if (enemy.fuseMs <= 0 || Math.hypot(player.x - enemy.x, player.y - enemy.y) <= PLAYER_RADIUS + 16) {
          spawnHitSparks(particles, enemy.x, enemy.y, "#ff6d00", 20, 175);
          combatPopups.push({ id: nextEntityId++, x: enemy.x, y: enemy.y - 24, text: msg("popup.detonated", "DETONATED!"), color: "#ff6d00", lifeMs: 700 });
          if (Math.hypot(player.x - enemy.x, player.y - enemy.y) <= 56 && player.invulnerableMs <= 0) {
            const dmg = Math.max(8, Math.round(enemy.damage * enemyPowerScale * (player.guarding ? 0.3 : 1)));
            player.health = Math.max(0, player.health - dmg);
            if (player.health <= 0) profile = recordEnemyDeathTelemetry(profile, "demodrone");
            combatPopups.push({ id: nextEntityId++, x: player.x, y: player.y - 20, text: `-${dmg}`, color: "#ff5f6d", lifeMs: 650 });
          }
          return null;
        }
      }

      if (enemy.stunMs > 0) return enemy;
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const dist = Math.hypot(dx, dy);
      const toward = normalized(dx, dy, enemy.facingX, enemy.facingY);

      if (enemy.kind === "boss" && enemy.bossSpec) {
        const arch = enemy.bossSpec.archetype;
        const earlyBoss = runEarlyBossAbility(enemy, { player, dist, toward, deltaMs, enemyPowerScale, projectiles, combatPopups, nextId: () => nextEntityId++, collidesWithBlocker: (x, y, r) => collidesWithBlocker(x, y, state.currentRoom, r), room: state.currentRoom, onPlayerKilled: () => { profile = recordEnemyDeathTelemetry(profile, `boss-${floor}`); } });
        if (earlyBoss) return earlyBoss;
        if (arch === "vanguard-70") {
          const nextSpawn = enemy.spawnTimerMs - deltaMs;
          if (nextSpawn <= 0) {
            for (let d = 0; d < 3; d++) {
              newlySpawnedEnemies.push(makeEnemyEntity(floor, nextEntityId++, "demodrone", clamp(enemy.x - 24, 60, WORLD_WIDTH - 60), clamp(enemy.y + (d - 1) * 42, 50, WORLD_HEIGHT - 50), d));
            }
            combatPopups.push({ id: nextEntityId++, x: enemy.x, y: enemy.y - 34, text: msg("boss.riot.spawn_drones", "SPAWNED 3 DEMO-DRONES!"), color: "#ff6d00", lifeMs: 800 });
            return { ...enemy, spawnTimerMs: 2000, facingX: toward.x, facingY: toward.y };
          }
          return { ...enemy, spawnTimerMs: nextSpawn, facingX: toward.x, facingY: toward.y };
        }
        if (arch === "smelter-80") {
          const nextSpawn = enemy.spawnTimerMs - deltaMs;
          if (nextSpawn <= 0 && !canSpawnBurrower(enemies, newlySpawnedEnemies, 2)) return { ...enemy, spawnTimerMs: 3000, facingX: toward.x, facingY: toward.y };
          if (nextSpawn <= 0) {
            for (let b = 0; b < 2; b++) {
              newlySpawnedEnemies.push(noLootEnemy(makeEnemyEntity(floor, nextEntityId++, "burrower", clamp(enemy.x - 28, 60, WORLD_WIDTH - 60), clamp(enemy.y + (b === 0 ? -40 : 40), 50, WORLD_HEIGHT - 50), b, false)));
            }
            combatPopups.push({ id: nextEntityId++, x: enemy.x, y: enemy.y - 34, text: msg("boss.minotaur.spawn_burrowers", "SPAWNED 2 BURROWERS!"), color: "#cfd8dc", lifeMs: 800 });
            return { ...enemy, spawnTimerMs: 3000, facingX: toward.x, facingY: toward.y };
          }
          enemy = { ...enemy, spawnTimerMs: nextSpawn };
        }
        if (arch === "armory-90") {
          if (enemy.specialType === "aegis-charge") {
            const nextX = enemy.x + enemy.chargeDirX * 420 * seconds;
            const nextY = enemy.y + enemy.chargeDirY * 420 * seconds;
            if (Math.hypot(player.x - nextX, player.y - nextY) <= PLAYER_RADIUS + 20 && player.invulnerableMs <= 0) {
              const dmg = Math.max(12, Math.round(enemy.damage * enemyPowerScale * (player.guarding ? 0.3 : 1)));
              player.health = Math.max(0, player.health - dmg);
              player.invulnerableMs = 350;
              if (player.health <= 0) profile = recordEnemyDeathTelemetry(profile, `boss-${floor}`);
              combatPopups.push({ id: nextEntityId++, x: player.x, y: player.y - 22, text: msg("boss.minotaur.hit", `M1-N0-74UR -${dmg}!`, { dmg }), color: "#ff26d4", lifeMs: 700 });
            }
            if (nextX <= 36 || nextX >= WORLD_WIDTH - 36 || nextY <= 46 || nextY >= WORLD_HEIGHT - 36) {
              spawnHitSparks(particles, nextX, nextY, "#ff26d4", 18, 160);
              combatPopups.push({ id: nextEntityId++, x: nextX, y: nextY - 28, text: msg("boss.minotaur.wall_impact", "WALL IMPACT! STUNNED 2.0s!"), color: "#80d8ff", lifeMs: 950 });
              return { ...enemy, x: clamp(nextX, 38, WORLD_WIDTH - 38), y: clamp(nextY, 48, WORLD_HEIGHT - 48), specialType: "none", stunMs: 2000, abilityCooldownMs: 2600 };
            }
            return { ...enemy, x: nextX, y: nextY };
          }
          if (enemy.abilityCooldownMs <= 0) {
            combatPopups.push({ id: nextEntityId++, x: enemy.x, y: enemy.y - 32, text: msg("boss.minotaur.protocol", "PROTOCOL M1-N0-74UR!"), color: "#ff26d4", lifeMs: 700 });
            return { ...enemy, specialType: "aegis-charge", chargeDirX: toward.x, chargeDirY: toward.y, facingX: toward.x, facingY: toward.y };
          }
        }
        const coreShot = thermalCoreShot(enemy, toward, Math.max(8, Math.round(enemy.damage * enemyPowerScale * 0.9)), { projectiles, popups: combatPopups, nextId: () => nextEntityId++ });
        if (coreShot) return coreShot;
        if (arch === "cryo-50" && enemy.abilityCooldownMs <= 0 && enemy.specialWindupMs <= 0) {
          // Icicles show a shadow first and only hurt when they land (see icicle-strike.ts).
          projectiles.push(...makeIcicleStrikes(player, Math.max(8, Math.round(enemy.damage * enemyPowerScale * 0.85)), () => nextEntityId++));
          combatPopups.push({ id: nextEntityId++, x: enemy.x, y: enemy.y - 32, text: msg("boss.cryo.icicle_collapse", "ICICLE COLLAPSE!"), color: "#80deea", lifeMs: 750 });
          return { ...enemy, abilityCooldownMs: 3000, facingX: toward.x, facingY: toward.y };
        }
        const swarmTurn = swarmBossTurn(enemy, { player, projectiles, combatPopups, newlySpawnedEnemies, enemies, floor, deltaMs, enemyPowerScale, nextId: () => nextEntityId++, makeEnemyEntity, move: (e, tx, ty, sec) => moveEnemyToPoint(e, tx, ty, sec, state.currentRoom) });
        if (swarmTurn) return swarmTurn;
      }

      if (enemy.kind === "flyer") {
        if (enemy.groundedVulnerableMs > 0) {
          return { ...enemy, z: 0 };
        }
        if (enemy.specialWindupMs > 0) {
          const nextSpecial = enemy.specialWindupMs - deltaMs;
          const progress = clamp(1 - nextSpecial / Math.max(1, enemy.maxSpecialWindupMs), 0, 1);
          const swoopX = enemy.diveStartX + (enemy.aimTargetX - enemy.diveStartX) * progress;
          const swoopY = enemy.diveStartY + (enemy.aimTargetY - enemy.diveStartY) * progress;
          const swoopZ = Math.max(0, Math.round((1 - progress) * 36));
          if (nextSpecial <= 0) {
            const land = moveCharacter(enemy.aimTargetX, enemy.aimTargetY, 0, 0, state.currentRoom, 11, true);
            if (Math.hypot(player.x - land.x, player.y - land.y) <= 34 && player.invulnerableMs <= 0) {
              const justGuarded = player.guarding && player.guardHeldMs <= JUST_GUARD_WINDOW_MS;
              const blocked = player.guarding && player.stamina > 2;
              const dmg = justGuarded ? 0 : Math.max(4, Math.round(enemy.damage * enemyPowerScale * (blocked ? 0.25 : 1)));
              if (dmg > 0) {
                player.health = Math.max(0, player.health - dmg);
                if (player.health <= 0) profile = recordEnemyDeathTelemetry(profile, "flyer");
              } else {
                damageBlocked += Math.round(enemy.damage * enemyPowerScale);
              }
              player.invulnerableMs = 260;
              lastHitSound = { kind: blocked ? "parry" : "hurt", seq: (lastHitSound?.seq ?? 0) + 1 };
              combatPopups.push({ id: nextEntityId++, x: player.x, y: player.y - 20, text: justGuarded ? msg("popup.just_guard", "JUST GUARD!") : blocked ? msg("popup.guard_hit", `GUARD -${dmg}`, { dmg }) : `-${dmg}`, color: blocked ? "#63d2ff" : "#ff5f6d", lifeMs: 650 });
            }
            spawnHitSparks(particles, land.x, land.y, "#63d2ff", 10, 125);
            return { ...enemy, x: land.x, y: land.y, z: 0, specialWindupMs: 0, specialType: "none", groundedVulnerableMs: 1000, abilityCooldownMs: 2400 };
          }
          return { ...enemy, x: swoopX, y: swoopY, z: swoopZ, specialWindupMs: nextSpecial };
        }
        const targetZ = 36;
        const nextZ = enemy.z < targetZ ? Math.min(targetZ, enemy.z + 90 * seconds) : targetZ;
        if (dist <= 155 && enemy.abilityCooldownMs <= 0 && nextZ >= 28) {
          return {
            ...enemy,
            z: nextZ,
            specialType: "slam",
            specialWindupMs: 440,
            maxSpecialWindupMs: 440,
            diveStartX: enemy.x,
            diveStartY: enemy.y,
            aimTargetX: player.x,
            aimTargetY: player.y,
            facingX: toward.x,
            facingY: toward.y,
          };
        }
        const moved = moveEnemyToPoint(enemy, player.x, player.y, seconds * 0.72, state.currentRoom, true);
        return { ...enemy, x: moved.x, y: moved.y, z: nextZ, facingX: toward.x, facingY: toward.y };
      }

      const mobResult = runMobAbility(enemy, { player, deltaMs, room: state.currentRoom, projectiles, popups: combatPopups, damageScale: enemyPowerScale, nextId: () => nextEntityId++, move: (e, tx, ty, sec) => moveEnemyToPoint(e, tx, ty, sec, state.currentRoom), isClear: (x, y, r) => !collidesWithBlocker(x, y, state.currentRoom, r), takeGold: (f) => { const n = Math.floor(carriedGold * f); carriedGold -= n; return n; }, takeGems: (f) => { const n = Math.floor(carriedDiamonds * f); carriedDiamonds -= n; return n; } });
      if (mobResult !== undefined) return mobResult;
      const meleeReach = enemy.kind === "boss" ? BOSS_MELEE_REACH : enemy.kind === "brute" ? 42 : 36;
      if (enemy.windupMs > 0) {
        const nextWindup = enemy.windupMs - deltaMs;
        if (nextWindup <= 0) {
          if (dist <= meleeReach + 8 && player.invulnerableMs <= 0 && enemy.damage > 0) {
            const justGuarded = player.guarding && player.guardHeldMs <= JUST_GUARD_WINDOW_MS;
            const blocked = player.guarding && player.stamina > 2;
            const dmg = justGuarded ? 0 : Math.max(3, Math.round(enemy.damage * enemyPowerScale * (blocked ? 0.25 : 1)));
            if (dmg > 0) {
              player.health = Math.max(0, player.health - dmg);
              if (player.health <= 0) profile = recordEnemyDeathTelemetry(profile, enemy.kind === "boss" ? `boss-${floor}` : enemy.kind);
            } else {
              damageBlocked += Math.round(enemy.damage * enemyPowerScale);
            }
            player.invulnerableMs = 240;
            lastHitSound = { kind: blocked ? "parry" : "hurt", seq: (lastHitSound?.seq ?? 0) + 1 };
            combatPopups.push({ id: nextEntityId++, x: player.x, y: player.y - 20, text: justGuarded ? msg("popup.just_guard", "JUST GUARD!") : blocked ? msg("popup.guard_hit", `GUARD -${dmg}`, { dmg }) : `-${dmg}`, color: blocked ? "#63d2ff" : "#ff5f6d", lifeMs: 650 });
          }
          return afterBossSwipe(enemy, { ...enemy, windupMs: 0, attackCooldownMs: enemy.kind === "boss" ? 780 : 900 });
        }
        return { ...enemy, windupMs: nextWindup, facingX: toward.x, facingY: toward.y };
      }

      if (dist <= meleeReach && enemy.attackCooldownMs <= 0 && enemy.damage > 0) {
        return { ...enemy, windupMs: enemy.maxWindupMs, facingX: toward.x, facingY: toward.y };
      }
      const moved = moveEnemyToPoint(enemy, player.x, player.y, seconds, state.currentRoom);
      return { ...enemy, x: moved.x, y: moved.y, facingX: toward.x, facingY: toward.y, strafeSign: moved.flipStrafe ? -enemy.strafeSign : enemy.strafeSign };
    })
    .filter((e): e is Enemy => e !== null);

  if (newlySpawnedEnemies.length > 0) enemies = [...enemies, ...newlySpawnedEnemies];

  projectiles = projectiles.filter((proj) => {
    if (isIcicleStrike(proj)) {
      // Falling icicle: harmless while its shadow warns; when it lands, sparks, then a normal hit only if he is in the shadow.
      const strike = tickIcicleStrike(proj, deltaMs, player);
      if (strike === "warning") return true;
      spawnHitSparks(particles, proj.x, proj.y, proj.color, 8, 120);
      if (strike === "miss") return false;
    } else if (Math.hypot(proj.x - player.x, proj.y - player.y) > PLAYER_RADIUS + 5) return true;
    if (player.invulnerableMs <= 0) {
      const blocked = player.guarding && player.stamina > 2;
      if (blocked && isTraining && tutorialStep === 4 && !dummyGone) {
        tutorialReps += 1;
        if (tutorialReps >= 3) {
          dummyGone = true;
          dummySpeech = msg("tutorial.dummy.farewell", "UNBELIEVABLE! FINE, GO IN—BUT MARK MY WORDS... I'LL HAVE MY REVENGE!");
          dummySpeechFadeMs = 2600;
          enemies = [];
          spawnHitSparks(particles, 465, WORLD_HEIGHT / 2, "#ffd54f", 24, 150);
        } else {
          dummySpeech = msg("tutorial.dummy.step4_progress", `WHAT?! HOW DID YOU BLOCK THAT?! STOP MAKING ME LOOK BAD (${tutorialReps}/3)!`, { reps: tutorialReps });
        }
      }
      const dmg = isTraining ? 0 : blocked ? (proj.guardChips ? Math.max(1, Math.round(proj.damage * BLOCKED_BULLET_DAMAGE_FACTOR)) : 0) : Math.max(3, Math.round(proj.damage));
      if (blocked && proj.guardChips && !isTraining) player.stamina = Math.max(0, player.stamina - BLOCKED_BULLET_STAMINA_COST);
      if (dmg > 0) player.health = Math.max(0, player.health - dmg);
      player.invulnerableMs = 220;
      combatPopups.push({ id: nextEntityId++, x: player.x, y: player.y - 20, text: isTraining ? msg("popup.blocked", "BLOCKED!") : blocked ? (proj.guardChips ? msg("popup.guard_hit", `GUARD -${dmg}`, { dmg }) : msg("popup.blocked", "BLOCKED!")) : `-${dmg}`, color: "#63d2ff", lifeMs: 650 });
    }
    return false;
  });

  const carriedGear = [...state.carriedGear];
  const carriedTapes = [...state.carriedTapes];
  const remainingPickups: LootPickup[] = [];
  for (const pk of pickups) {
    const nx = clamp(pk.x + pk.vx * seconds, 32, WORLD_WIDTH - 32);
    const ny = clamp(pk.y + pk.vy * seconds, 32, WORLD_HEIGHT - 32);
    const nz = Math.max(0, pk.z + pk.vz * seconds);
    const toPlayer = normalized(player.x - nx, player.y - ny, 0, 0);
    const magPull = Math.hypot(player.x - nx, player.y - ny) < 115 ? 220 : 0;
    const mx = clamp(nx + toPlayer.x * magPull * seconds, 32, WORLD_WIDTH - 32);
    const my = clamp(ny + toPlayer.y * magPull * seconds, 32, WORLD_HEIGHT - 32);
    if (Math.hypot(player.x - mx, player.y - my) <= PLAYER_RADIUS + 14) {
      if (pk.goldAmount) {
        carriedGold += pk.goldAmount;
        profile = { ...profile, totalGoldEarned: profile.totalGoldEarned + pk.goldAmount };
        lastPickupSound = { kind: "gold", seq: (lastPickupSound?.seq ?? 0) + 1 };
        combatPopups.push({ id: nextEntityId++, x: player.x, y: player.y - 22, text: msg("popup.gold_pickup", `+${pk.goldAmount} GOLD`, { n: pk.goldAmount }), color: "#ffcf56", lifeMs: 600 });
      } else if (pk.diamondAmount) {
        carriedDiamonds += pk.diamondAmount;
        profile = { ...profile, totalDiamondsEarned: profile.totalDiamondsEarned + pk.diamondAmount };
        lastPickupSound = { kind: "diamond", seq: (lastPickupSound?.seq ?? 0) + 1 };
        combatPopups.push({ id: nextEntityId++, x: player.x, y: player.y - 22, text: msg("popup.gem_pickup", `+${pk.diamondAmount} GEM`, { n: pk.diamondAmount }), color: "#63d2ff", lifeMs: 680 });
      } else if (pk.item) {
        carriedGear.push(pk.item);
        profile = recordDiscoveredItem(profile, pk.item.baseKey, pk.item.count);
        lastPickupSound = { kind: "gear", seq: (lastPickupSound?.seq ?? 0) + 1 };
        combatPopups.push({ id: nextEntityId++, x: player.x, y: player.y - 24, text: pk.item.name, color: "#79f2cc", lifeMs: 750 });
      }
    } else {
      remainingPickups.push({ ...pk, x: mx, y: my, z: nz, vx: nz > 0 ? pk.vx * 0.96 : pk.vx * 0.78, vy: nz > 0 ? pk.vy * 0.96 : pk.vy * 0.78, vz: nz > 0 ? pk.vz - 460 * seconds : 0 });
    }
  }

  if (player.health <= 0 && !isTraining) {
    return {
      ...state,
      status: "defeated",
      profile: { ...profile, gold: profile.gold + Math.floor(carriedGold * BALANCE.banking.deathKeepShare), deepestFloor: Math.max(profile.deepestFloor, floor), lastBattledFloor: floor },
      player,
      enemies,
      projectiles,
      combatPopups,
      particles,
      pickups: remainingPickups,
      carriedGear: [],
      carriedTapes: [],
      carriedGold: 0,
      carriedDiamonds: 0,
      kills,
      score,
      damageBlocked,
      lostGearCount: carriedGear.length,
      message: msg("run.suit_lost", "Suit integrity lost! Unbanked gear dropped in the shaft."),
      attackWasDown: input.attack,
      dodgeWasDown: input.dodge,
      interactWasDown: input.interact,
    };
  }

  const roomCleared = enemies.length === 0;
  let lastBossEvent = state.lastBossEvent;
  let pendingBossLore = state.pendingBossLore;
  let nextStatus: RunStatus = isTraining ? "training" : "playing";

  if (isTraining) {
    if (roomCleared) {
      message = msg("training.lab_doors_open", "LAB DOORS OPEN! Walk through the doorway to enter Floor 01!");
      if (player.x >= WORLD_WIDTH - 92) return skipTrainingTutorial({ ...state, profile });
    }
  } else if (roomCleared && !state.roomCleared && state.currentRoom.isBossFloor && state.currentRoom.bossSpec && state.lastBossEvent?.bossFloor !== floor) {
    const spec = state.currentRoom.bossSpec;
    const nextLink = floor + 1;
    const unlockedLinks = profile.unlockedSignalLinks.includes(nextLink) ? profile.unlockedSignalLinks : [...profile.unlockedSignalLinks, nextLink].sort((a, b) => a - b);
    const loreTape = SIGNAL_TAPES_DB.find((t) => t.floorFound === floor) ?? null;
    const updatedTapes = loreTape && !profile.decodedTapes.includes(loreTape.id) ? [...profile.decodedTapes, loreTape.id] : profile.decodedTapes;
    profile = { ...profile, unlockedSignalLinks: unlockedLinks, decodedTapes: updatedTapes, deepestFloor: Math.max(profile.deepestFloor, floor), lastBattledFloor: nextLink };
    const event: BossEvent = { bossFloor: floor, bossName: spec.name, bossTitle: spec.title, abilityLabel: spec.abilityLabel, subtitle: `SIGNAL LINK F${String(nextLink).padStart(2, "0")} SYNCHRONIZED`, unlockedLink: nextLink, bossSpec: spec, loreTape, timestamp: Date.now() };
    lastBossEvent = event;
    pendingBossLore = event;
    nextStatus = dyingBoss ? "boss-dying" : "boss-lore";
  } else if (roomCleared && player.x >= WORLD_WIDTH - 92) {
    nextStatus = state.currentRoom.isFinalBoss && !state.overdriveMode ? "victory-ending" : "floor-clear";
  }

  return {
    ...state,
    status: nextStatus,
    tutorialStep,
    tutorialReps,
    dummySpeech,
    dummySpeechFadeMs,
    dummyGone,
    doorOpenProgress,
    doorSlamFlashMs,
    dyingBoss,
    currentRoom: { ...state.currentRoom, props, rareChest },
    profile: { ...profile, deepestFloor: Math.max(profile.deepestFloor, floor), lastBattledFloor: floor },
    player,
    enemies,
    projectiles,
    combatPopups,
    particles,
    hitstopMs,
    shakeMs,
    lastHitSound,
    lastKillSound,
    lastPickupSound,
    pickups: remainingPickups,
    carriedGear,
    carriedTapes,
    carriedGold,
    carriedDiamonds,
    kills,
    score,
    damageBlocked,
    roomCleared,
    lastBossEvent,
    pendingBossLore,
    message: isTraining ? message : roomCleared ? msg("sector.clear", "SECTOR CLEAR — Move right into the Extraction Lift!") : message,
    attackWasDown: input.attack,
    dodgeWasDown: input.dodge,
    interactWasDown: input.interact,
  };
}

export function acknowledgeBossLore(state: DeepSignalRun): DeepSignalRun {
  if (state.status !== "boss-lore") return state;
  return { ...state, status: "playing", pendingBossLore: null, message: msg("boss.guardian_neutralized", "GUARDIAN NEUTRALIZED — Enter the Extraction Lift on the right!") };
}
export function descendToNextFloor(state: DeepSignalRun): DeepSignalRun {
  resetBossSwipes();
  const nextIndex = state.roomIndex + 1;
  const nextFloor = nextIndex + 1;
  const nextRoom = generateProceduralRoom(nextIndex);
  const nextPlayer = { ...state.player, x: 74, y: WORLD_HEIGHT / 2, vx: 0, vy: 0, dodgeMs: 0, attackMs: 0 };
  const isBoss = nextFloor % 10 === 0 && Boolean(nextRoom.bossSpec);
  const kept = keepSomeLoot(state.pickups, state.profile, state.carriedGold, state.carriedDiamonds, state.carriedGear, recordDiscoveredItem);
  return {
    ...state,
    carriedGold: kept.carriedGold,
    carriedDiamonds: kept.carriedDiamonds,
    carriedGear: kept.carriedGear,
    status: isBoss ? "boss-intro" : "playing",
    cutsceneTimerMs: isBoss ? 2200 : 0,
    roomIndex: nextIndex,
    currentRoom: nextRoom,
    profile: { ...kept.profile, lastBattledFloor: nextFloor },
    player: nextPlayer,
    enemies: createEnemiesForRoom(nextIndex, nextRoom),
    projectiles: [],
    pickups: [],
    roomCleared: false,
    pendingBossLore: null,
    message: kept.note + msg("floor.enter", "FLOOR " + String(nextFloor).padStart(2, "0") + " · " + nextRoom.biome.name, { floor: String(nextFloor).padStart(2, "0"), sector: nextRoom.biome.name }),
  };
}

export function enterOverdriveEndless(state: DeepSignalRun): DeepSignalRun {
  return descendToNextFloor({ ...state, overdriveMode: true });
}

export function openDiamondMerchant(state: DeepSignalRun): DeepSignalRun {
  const floor = state.roomIndex + 1;
  return { ...state, status: "shop", shopOffers: generateDiamondShopOffers(floor) };
}

export function closeDiamondMerchant(state: DeepSignalRun): DeepSignalRun {
  return { ...state, status: "floor-clear" };
}

export function buyDiamondShopOffer(state: DeepSignalRun, offerId: string): DeepSignalRun {
  const offer = state.shopOffers.find((o) => o.id === offerId);
  if (!offer || offer.purchased) return state;
  const totalDiamonds = state.profile.diamonds + state.carriedDiamonds;
  if (totalDiamonds < offer.diamondCost) return state;

  let remainingCost = offer.diamondCost;
  let carriedDiamonds = state.carriedDiamonds;
  let profileDiamonds = state.profile.diamonds;
  const fromCarried = Math.min(carriedDiamonds, remainingCost);
  carriedDiamonds -= fromCarried;
  remainingCost -= fromCarried;
  profileDiamonds -= remainingCost;

  let player = { ...state.player };
  const carriedGear = [...state.carriedGear];
  let profile = { ...state.profile, diamonds: profileDiamonds };

  if (offer.kind === "stim") {
    player = { ...player, health: player.maxHealth, stamina: player.maxStamina };
  } else if (offer.kind === "mystery") {
    const mysteryItem = makeGear(state.roomIndex + 3);
    carriedGear.push(mysteryItem);
    profile = recordDiscoveredItem(profile, mysteryItem.baseKey, 1);
  } else if (offer.kind === "gear" && offer.item) {
    carriedGear.push(offer.item);
    profile = recordDiscoveredItem(profile, offer.item.baseKey, 1);
  }

  return {
    ...state,
    profile,
    player,
    carriedGear,
    carriedDiamonds,
    shopOffers: state.shopOffers.map((o) => (o.id === offerId ? { ...o, purchased: true } : o)),
  };
}

export function extractFromCave(state: DeepSignalRun): DeepSignalRun {
  const floor = state.roomIndex + 1;
  let mergedBank = state.profile.bankedGear;
  const leftBehind: GearItem[] = [];
  for (const carried of state.carriedGear) {
    if (vaultHasRoomFor(mergedBank, [carried])) mergedBank = stackGearList([...mergedBank, carried]);
    else leftBehind.push(carried);
  }
  let discovered = [...state.profile.discoveredItems];
  for (const item of state.carriedGear) {
    if (!discovered.includes(item.baseKey)) discovered.push(item.baseKey);
  }
  const decodedTapes = Array.from(new Set([...state.profile.decodedTapes, ...state.carriedTapes]));
  const updatedProfile: SurveyorProfile = {
    ...state.profile,
    gold: state.profile.gold + state.carriedGold,
    diamonds: state.profile.diamonds + state.carriedDiamonds,
    bankedGear: mergedBank,
    equippedGear: { ...state.equippedGear },
    discoveredItems: discovered,
    decodedTapes,
    deepestFloor: Math.max(state.profile.deepestFloor, floor),
    totalExtractions: state.profile.totalExtractions + 1,
    // XP from kills used to reach the saved profile only on a level-up, so extracting lost it.
    level: state.player.level,
    xp: state.player.xp,
    xpToNext: state.player.xpToNext,
  };
  return {
    ...state,
    status: "escaped",
    profile: updatedProfile,
    carriedGear: leftBehind,
    carriedTapes: [],
    carriedGold: 0,
    carriedDiamonds: 0,
    message: leftBehind.length > 0
      ? msg("descend.left_behind", "Extraction complete, but the vault is full: " + leftBehind.length + " item stack(s) stayed in your pack. Sell or fuse something first.", { n: leftBehind.length })
      : msg("extract.complete", "Extraction complete! All loot & currencies banked."),
  };
}

/**
 * Winning the final boss used to bank nothing: DEPLOY AGAIN then started a new run from the saved profile and the
 * haul was lost. This banks a victory the same way EXTRACT does (same function, same rules). Any other status is unchanged.
 */
export function bankVictory(state: DeepSignalRun): DeepSignalRun {
  return state.status === "victory-ending" ? extractFromCave(state) : state;
}

export function allocateSurveyorStat(state: DeepSignalRun, stat: "healthPoints" | "damagePoints" | "agilityPoints"): DeepSignalRun {
  const nextStats: SurveyorStats = { ...state.profile.stats, [stat]: state.profile.stats[stat] + 1 };
  const nextProfile: SurveyorProfile = { ...state.profile, stats: nextStats };
  const computed = computePlayerMaxStats(nextProfile.level, nextStats, state.equippedGear, nextProfile.slotUpgradeLevels, nextProfile.activeSkin);
  return {
    ...state,
    profile: nextProfile,
    player: { ...state.player, stats: nextStats, maxHealth: computed.maxHealth, health: Math.min(computed.maxHealth, state.player.health + BALANCE.healing.statPointHeal), maxStamina: computed.maxStamina },
  };
}

export function getSlotUpgradeCost(level: number): number {
  const C = BALANCE.costs;
  return Math.round(C.slotUpgrade + level * C.slotUpgradePerLevel + Math.pow(level, C.slotUpgradePower) * C.slotUpgradePowerTimes);
}

export function getMultiSlotUpgradePlan(currentLevel: number, availableGold: number, countMode: number | "max") {
  let lv = currentLevel;
  let totalCost = 0;
  let levelsGained = 0;
  const limit = countMode === "max" ? MAX_SLOT_UPGRADE_LEVEL - currentLevel : countMode;
  for (let i = 0; i < limit; i++) {
    if (lv >= MAX_SLOT_UPGRADE_LEVEL) break;
    const cost = getSlotUpgradeCost(lv);
    if (totalCost + cost > availableGold) break;
    totalCost += cost;
    lv += 1;
    levelsGained += 1;
  }
  return { levelsGained, totalCost, nextLevel: lv };
}

export function upgradeEquippedSlotBulkWithGold(state: DeepSignalRun, slot: GearSlot, countMode: number | "max"): DeepSignalRun {
  const currentLevel = state.profile.slotUpgradeLevels[slot] ?? 1;
  const totalGold = state.profile.gold + state.carriedGold;
  const plan = getMultiSlotUpgradePlan(currentLevel, totalGold, countMode);
  if (plan.levelsGained <= 0) return state;

  let remaining = plan.totalCost;
  let carriedGold = state.carriedGold;
  let profileGold = state.profile.gold;
  const fromProfile = Math.min(profileGold, remaining);
  profileGold -= fromProfile;
  remaining -= fromProfile;
  carriedGold = Math.max(0, carriedGold - remaining); // gold can never go below zero

  const nextLevels: SlotUpgradeMap = { ...state.profile.slotUpgradeLevels, [slot]: plan.nextLevel };
  const nextProfile: SurveyorProfile = { ...state.profile, gold: profileGold, slotUpgradeLevels: nextLevels };
  const computed = computePlayerMaxStats(state.player.level, state.player.stats, state.equippedGear, nextLevels, nextProfile.activeSkin);

  return {
    ...state,
    profile: nextProfile,
    carriedGold,
    player: { ...state.player, maxHealth: computed.maxHealth, health: Math.min(computed.maxHealth, state.player.health + 10 * plan.levelsGained), maxStamina: computed.maxStamina },
  };
}

export function equipBankItem(state: DeepSignalRun, bankItemId: string): DeepSignalRun {
  const idx = state.profile.bankedGear.findIndex((i) => i.id === bankItemId);
  if (idx < 0) return state;
  const target = state.profile.bankedGear.at(idx)!;
  const singleEquip: GearItem = { ...target, count: 1 };
  const nextBank = [...state.profile.bankedGear];
  if (target.count > 1) {
    nextBank[idx] = { ...target, count: target.count - 1 };
  } else {
    nextBank.splice(idx, 1);
  }
  const previousEquipped = state.equippedGear[target.slot];
  if (previousEquipped && !vaultHasRoomFor(nextBank, [{ ...previousEquipped, count: 1 }])) {
    return { ...state, message: msg("chest.vault_full", VAULT_FULL_MESSAGE) };
  }
  const finalBank = previousEquipped ? stackGearList([...nextBank, { ...previousEquipped, count: 1 }]) : nextBank;
  const nextEquipped: EquippedGearMap = { ...state.equippedGear, [target.slot]: singleEquip };
  const nextProfile: SurveyorProfile = { ...state.profile, bankedGear: finalBank, equippedGear: nextEquipped };
  const computed = computePlayerMaxStats(state.player.level, state.player.stats, nextEquipped, nextProfile.slotUpgradeLevels, nextProfile.activeSkin);
  return {
    ...state,
    profile: nextProfile,
    equippedGear: nextEquipped,
    player: { ...state.player, maxHealth: computed.maxHealth, health: Math.min(computed.maxHealth, state.player.health), maxStamina: computed.maxStamina },
  };
}

export function equipBestGearFromBank(state: DeepSignalRun): DeepSignalRun {
  let current = state;
  for (const slot of ALL_GEAR_SLOTS) {
    const candidates = current.profile.bankedGear.filter((i) => i.slot === slot);
    if (candidates.length === 0) continue;
    const bestBank = [...candidates].sort((a, b) => {
      const scoreA = a.power * Math.pow(1.28, a.ascensionRank);
      const scoreB = b.power * Math.pow(1.28, b.ascensionRank);
      return scoreB - scoreA;
    }).at(0)!;
    const equipped = current.equippedGear[slot];
    const eqScore = equipped ? equipped.power * Math.pow(1.28, equipped.ascensionRank) : -1;
    const bankScore = bestBank.power * Math.pow(1.28, bestBank.ascensionRank);
    if (bankScore > eqScore) {
      current = equipBankItem(current, bestBank.id);
    }
  }
  return current;
}

export function unequipAllSlotsToBank(state: DeepSignalRun): DeepSignalRun {
  const returned: GearItem[] = [];
  const nextEquipped: EquippedGearMap = { ...state.equippedGear };
  for (const slot of ALL_GEAR_SLOTS) {
    if (nextEquipped[slot]) {
      returned.push({ ...nextEquipped[slot]!, count: 1 });
      nextEquipped[slot] = undefined;
    }
  }
  if (returned.length === 0) return state;
  if (!vaultHasRoomFor(state.profile.bankedGear, returned)) return { ...state, message: msg("chest.vault_full", VAULT_FULL_MESSAGE) };
  const nextBank = stackGearList([...state.profile.bankedGear, ...returned]);
  const nextProfile: SurveyorProfile = { ...state.profile, bankedGear: nextBank, equippedGear: nextEquipped };
  const computed = computePlayerMaxStats(state.player.level, state.player.stats, nextEquipped, nextProfile.slotUpgradeLevels, nextProfile.activeSkin);
  return {
    ...state,
    profile: nextProfile,
    equippedGear: nextEquipped,
    player: { ...state.player, maxHealth: computed.maxHealth, health: Math.min(computed.maxHealth, state.player.health), maxStamina: computed.maxStamina },
  };
}

export function fuseGearStackInVault(state: DeepSignalRun, bankItemId: string): DeepSignalRun {
  const idx = state.profile.bankedGear.findIndex((i) => i.id === bankItemId);
  if (idx < 0) return state;
  const target = state.profile.bankedGear.at(idx)!;
  if (target.count < ASCENSION_MERGE_COUNT) return state;

  const nextBank = [...state.profile.bankedGear];
  if (target.count === ASCENSION_MERGE_COUNT) {
    nextBank.splice(idx, 1);
  } else {
    nextBank[idx] = { ...target, count: target.count - ASCENSION_MERGE_COUNT };
  }
  const ascended: GearItem = { ...target, id: "gear-asc-" + Date.now().toString(36) + "-" + nextEntityId++, count: 1, ascensionRank: target.ascensionRank + 1 };
  const mergedBank = stackGearList([...nextBank, ascended]);
  return {
    ...state,
    profile: { ...state.profile, bankedGear: mergedBank, totalItemsMerged: state.profile.totalItemsMerged + 1 },
    lastAscensionResult: { itemName: ascended.name, newRank: ascended.ascensionRank, copiesUsed: ASCENSION_MERGE_COUNT },
  };
}

export function fuseEquippedWithVaultCopies(state: DeepSignalRun, slot: GearSlot): DeepSignalRun {
  const equipped = state.equippedGear[slot];
  if (!equipped) return state;
  const idx = state.profile.bankedGear.findIndex(
    (b) => b.slot === equipped.slot && b.baseKey === equipped.baseKey && b.rarity === equipped.rarity && b.ascensionRank === equipped.ascensionRank,
  );
  if (idx < 0) return state;
  const vaultStack = state.profile.bankedGear.at(idx)!;
  const neededFromVault = ASCENSION_MERGE_COUNT - 1;
  if (vaultStack.count < neededFromVault) return state;

  const nextBank = [...state.profile.bankedGear];
  if (vaultStack.count === neededFromVault) {
    nextBank.splice(idx, 1);
  } else {
    nextBank[idx] = { ...vaultStack, count: vaultStack.count - neededFromVault };
  }
  const ascendedEquipped: GearItem = { ...equipped, ascensionRank: equipped.ascensionRank + 1 };
  const nextEquipped: EquippedGearMap = { ...state.equippedGear, [slot]: ascendedEquipped };
  const nextProfile: SurveyorProfile = { ...state.profile, bankedGear: nextBank, equippedGear: nextEquipped, totalItemsMerged: state.profile.totalItemsMerged + 1 };
  const computed = computePlayerMaxStats(state.player.level, state.player.stats, nextEquipped, nextProfile.slotUpgradeLevels, nextProfile.activeSkin);
  return {
    ...state,
    profile: nextProfile,
    equippedGear: nextEquipped,
    player: { ...state.player, maxHealth: computed.maxHealth, health: Math.min(computed.maxHealth, state.player.health), maxStamina: computed.maxStamina },
    lastAscensionResult: { itemName: ascendedEquipped.name, newRank: ascendedEquipped.ascensionRank, copiesUsed: ASCENSION_MERGE_COUNT },
  };
}

export function getGearSellValue(item: GearItem): number {
  const rankMult = RARITY_RANK[item.rarity];
  const C = BALANCE.costs;
  return Math.round((C.sellValue + item.power * C.sellValuePerPower) * rankMult * Math.pow(C.sellValuePerRank, item.ascensionRank));
}

export function sellBankItemStack(state: DeepSignalRun, bankItemId: string, quantity = 1): DeepSignalRun {
  const idx = state.profile.bankedGear.findIndex((i) => i.id === bankItemId);
  if (idx < 0) return state;
  const target = state.profile.bankedGear.at(idx)!;
  const sellCount = Math.min(target.count, Math.max(1, quantity));
  const goldGain = getGearSellValue(target) * sellCount;
  const nextBank = [...state.profile.bankedGear];
  if (target.count <= sellCount) {
    nextBank.splice(idx, 1);
  } else {
    nextBank[idx] = { ...target, count: target.count - sellCount };
  }
  return { ...state, profile: { ...state.profile, gold: state.profile.gold + goldGain, bankedGear: nextBank } };
}

export function sellFilteredBankItems(state: DeepSignalRun, rarityFilter: GearRarity | "ALL"): DeepSignalRun {
  let goldGain = 0;
  const kept: GearItem[] = [];
  for (const item of state.profile.bankedGear) {
    if (rarityFilter === "ALL" || item.rarity === rarityFilter) {
      goldGain += getGearSellValue(item) * item.count;
    } else {
      kept.push(item);
    }
  }
  if (goldGain === 0) return state;
  return { ...state, profile: { ...state.profile, gold: state.profile.gold + goldGain, bankedGear: kept } };
}

export function selectSurveyorSkin(state: DeepSignalRun, skinId: string): DeepSignalRun {
  const unlocked = state.profile.unlockedSkins.includes(skinId) ? state.profile.unlockedSkins : [...state.profile.unlockedSkins, skinId];
  return { ...state, profile: { ...state.profile, unlockedSkins: unlocked, activeSkin: skinId } };
}

export const continueOverdriveAfterEnding = enterOverdriveEndless;
export const extractWithLoot = extractFromCave;

export function getBaseCopiesEquivalent(ascensionRank: number): number {
  return Math.pow(ASCENSION_MERGE_COUNT, Math.max(0, ascensionRank));
}

export function setSurveyorSkin(profile: SurveyorProfile, skinId: string): SurveyorProfile {
  const unlocked = profile.unlockedSkins.includes(skinId) ? profile.unlockedSkins : [...profile.unlockedSkins, skinId];
  return { ...profile, unlockedSkins: unlocked, activeSkin: skinId };
}

export function equipFromBankToSlot(profile: SurveyorProfile, bankItemId: string): SurveyorProfile {
  const dummy = createDeepSignalRun(profile);
  return equipBankItem(dummy, bankItemId).profile;
}

export function unequipSlotToBank(profile: SurveyorProfile, slot: GearSlot): SurveyorProfile {
  const equipped = profile.equippedGear[slot];
  if (!equipped) return profile;
  if (!vaultHasRoomFor(profile.bankedGear, [{ ...equipped, count: 1 }])) return profile;
  const nextEquipped = { ...profile.equippedGear, [slot]: undefined };
  return { ...profile, equippedGear: nextEquipped, bankedGear: stackGearList([...profile.bankedGear, { ...equipped, count: 1 }]) };
}
