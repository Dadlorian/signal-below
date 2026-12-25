// Balance numbers from balance.yaml (how strong enemies, bosses and the hero are, rewards and costs).
// Every number has a built-in copy below. A value from the file is used only when it is a number
// inside its allowed range; anything else keeps the built-in number and writes a [config] note.
// The maths (which numbers are added, multiplied and rounded) stays in src/lib/deep-signal-engine.ts.
import balanceRaw from "./balance.yaml?raw";
import { isMap, loadConfigSection, type ConfigWarn } from "./load";

type Rule = { value: number; min: number; max: number; whole: boolean };
/** One balance number: the built-in value and the smallest and biggest value the file may set. */
const n = (value: number, min: number, max: number, whole = false): Rule => ({ value, min, max, whole });

const BUILT_IN = {
  enemyHealth: {
    stalker: n(44, 1, 10000), brute: n(86, 1, 10000), phaser: n(54, 1, 10000), archer: n(44, 1, 10000),
    flyer: n(42, 1, 10000), burrower: n(52, 1, 10000), mimic: n(70, 1, 10000), demodrone: n(36, 1, 10000),
    bandit: n(48, 1, 10000),
  },
  enemyDamage: {
    stalker: n(13, 0, 1000), brute: n(20, 0, 1000), phaser: n(16, 0, 1000), archer: n(14, 0, 1000),
    flyer: n(15, 0, 1000), burrower: n(15, 0, 1000), mimic: n(18, 0, 1000), demodrone: n(28, 0, 1000),
  },
  enemyGrowth: {
    healthPerFloor: n(0.16, 0, 1),
    damagePerFloor: n(0.055, 0, 1),
  },
  enemyDamageFactor: {
    early: n(0.85, 0, 5),
    earlyUntilFloor: n(20, 1, 200, true),
    middleUntilFloor: n(50, 1, 200, true),
    middleFloors: n(30, 1, 200, true),
    middleRise: n(0.25, 0, 5),
    late: n(1.1, 0, 5),
    latePerFloor: n(0.022, 0, 1),
  },
  enemyPowerScale: {
    heroAttackStart: n(25, 0, 1000),
    heroAttackPerStep: n(150, 1, 10000),
  },
  boss: {
    damage: n(24, 0, 1000),
    finalBossDamage: n(36, 0, 1000),
    damagePerFloor: n(0.06, 0, 1),
    healthBetween: n(650, 1, 1000000),
    healthBetweenGrowth: n(1.24, 1, 3),
    overdriveHealth: n(38000, 1, 10000000),
    overdriveGrowth: n(1.26, 1, 3),
    overdriveFirstFloor: n(110, 101, 1000, true),
  },
  bossHealth: {
    "10": n(650, 1, 1000000), "20": n(1450, 1, 1000000), "30": n(2600, 1, 1000000), "40": n(4200, 1, 1000000),
    "50": n(6400, 1, 1000000), "60": n(9200, 1, 1000000), "70": n(12800, 1, 1000000), "80": n(17200, 1, 1000000),
    "90": n(22500, 1, 1000000), "100": n(30000, 1, 1000000),
  },
  hero: {
    health: n(180, 1, 10000),
    healthPerLevel: n(14, 0, 1000),
    healthPerPoint: n(22, 0, 1000),
    attack: n(16, 1, 1000),
    attackPerLevel: n(2, 0, 100),
    attackPerPoint: n(5, 0, 100),
    stamina: n(65, 1, 1000),
    staminaPerPoint: n(5, 0, 100),
    staminaFromGuard: n(0.25, 0, 5),
    speedPerPoint: n(5, 0, 100),
    speedBonusCap: n(140, 0, 1000),
    xpGrowth: n(1.22, 1, 3),
    xpGrowthAdd: n(25, 0, 10000),
  },
  healing: {
    statPointHeal: n(14, 0, 10000),
    crateFullHealChance: n(0.5, 0, 1),
  },
  rewards: {
    killXp: n(24, 0, 100000),
    killXpPerFloor: n(4, 0, 10000),
    bossXp: n(240, 0, 100000),
    bossXpPerFloor: n(32, 0, 10000),
    killGold: n(7, 0, 100000),
    killGoldPerFloor: n(1.6, 0, 1000),
    gearDropChance: n(0.42, 0, 1),
    bossGoldPiles: n(8, 0, 50, true),
    bossGold: n(28, 0, 100000),
    bossGoldPerFloor: n(5, 0, 1000),
    bossGems: n(4, 0, 50, true),
    bossFloorsPerExtraGem: n(12, 1, 1000),
    banditGold: n(18, 0, 100000),
    banditGoldPerFloor: n(2, 0, 1000),
    banditGemChance: n(0.45, 0, 1),
    crateGoldChance: n(0.72, 0, 1),
    crateGold: n(5, 0, 100000),
    crateGoldPerFloor: n(1.4, 0, 1000),
    crateGemChance: n(0.14, 0, 1),
    chestGemsMin: n(2, 0, 50, true),
    chestGemsMax: n(4, 0, 50, true),
    chestGold: n(10, 0, 100000),
    chestGoldPerFloor: n(2, 0, 1000),
  },
  banking: {
    deathKeepShare: n(0.4, 0, 1),
    descendKeepShare: n(0.25, 0, 1),
    descendGearKeepChance: n(0.25, 0, 1),
  },
  costs: {
    slotUpgrade: n(45, 0, 100000),
    slotUpgradePerLevel: n(28, 0, 100000),
    slotUpgradePower: n(1.45, 0, 3),
    slotUpgradePowerTimes: n(6, 0, 10000),
    sellValue: n(8, 0, 100000),
    sellValuePerPower: n(3, 0, 10000),
    sellValuePerRank: n(2.4, 1, 10),
  },
};

type Rules = Record<string, Record<string, Rule>>;
export type Balance = { readonly [S in keyof typeof BUILT_IN]: { readonly [K in keyof (typeof BUILT_IN)[S]]: number } };

const has = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);

/** Keeps only the numbers that are known and inside their range; warns about everything else. */
function checkBalance(parsed: unknown, warn: ConfigWarn): Record<string, Record<string, number>> {
  if (!isMap(parsed)) throw new Error("the file must be `section:` blocks of `name: number` lines");
  const rules = BUILT_IN as Rules;
  const out: Record<string, Record<string, number>> = {};
  for (const section of Object.keys(parsed)) {
    const block = parsed[section];
    if (!has(rules, section)) { warn(`"${section}" is not a section here and is ignored`); continue; }
    if (!isMap(block)) { warn(`"${section}" must be a block of \`name: number\` lines and is ignored`); continue; }
    const good: Record<string, number> = {};
    for (const key of Object.keys(block)) {
      if (!has(rules[section], key)) { warn(`${section}.${key} is not a setting here and is ignored`); continue; }
      const rule = rules[section][key];
      const v = block[key];
      const ok = typeof v === "number" && Number.isFinite(v) && v >= rule.min && v <= rule.max && (!rule.whole || Number.isInteger(v));
      if (ok) good[key] = v;
      else warn(`${section}.${key} must be a ${rule.whole ? "whole " : ""}number from ${rule.min} to ${rule.max}; the built-in ${rule.value} is kept`);
    }
    out[section] = good;
  }
  return out;
}

const FROM_FILE = loadConfigSection("balance", balanceRaw, checkBalance) as Readonly<Record<string, Readonly<Record<string, number>>>>;

function build(): Balance {
  const out: Record<string, Record<string, number>> = {};
  for (const [section, rules] of Object.entries(BUILT_IN as Rules)) {
    const fromFile = has(FROM_FILE, section) ? FROM_FILE[section] : {};
    out[section] = {};
    for (const [key, rule] of Object.entries(rules)) out[section][key] = has(fromFile, key) ? fromFile[key] : rule.value;
    Object.freeze(out[section]);
  }
  return Object.freeze(out) as unknown as Balance;
}

/** The balance numbers the game uses: balance.yaml where valid, the built-in number everywhere else. */
export const BALANCE: Balance = build();
