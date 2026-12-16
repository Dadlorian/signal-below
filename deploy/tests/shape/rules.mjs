// THE GAUNTLET - code shape signals. Plain text rules (regex over lines), no code of his is ever run.
// A signal is a HINT that a law may be bent, never a pass/fail. Every rule has one plain sentence (label).
// Area ids match map/areas.mjs: world, controls, combat, rewards, gear, profile ("other" = not mapped, listed in the report).

// Files the copy-paste and magic-number rules look at (art tables, audio, shadcn ui, the other mini game are data/noise).
export const RULE_FILE_SKIP = /(^|\/)(Pixel-skins|sprite-art|deep-signal-audio|zombie-sniper-engine|ZombieSniperGame|arcade-store|utils|use-toast)\.tsx?$|(^|\/)components\/ui\/|(^|\/)config\//;

// Where a line lives -> area. First match wins. fn is matched on the top-level function name the line is inside.
export const AREA_TABLE = [
  { file: /lib\/boss-abilities-|lib\/mob-abilities|lib\/projectile-rules|lib\/icicle-strike/, area: "combat" },
  { file: /lib\/chest-loot|lib\/mimic/, area: "world" },
  { file: /lib\/deep-signal-store/, fn: /stackGearList|vaultHasRoomFor|equip|vault|bank/i, area: "gear" },
  { file: /lib\/deep-signal-store/, area: "profile" },
  { file: /lib\/deep-signal-engine/, fn: /^(stepDeepSignalRun|advanceCutscene|moveCharacter|moveEnemyToPoint)$/, area: "controls" },
  { file: /lib\/deep-signal-engine/, fn: /^(computePlayerMaxStats|getEarlyDamageFactor|getWeaponSwingSpec|spawnHitSparks)$/, area: "combat" },
  { file: /lib\/deep-signal-engine/, fn: /gear|equip|vault|fuse|sell|shop|Diamond|Skin|Gear|bank(Item)?/i, area: "gear" },
  { file: /lib\/deep-signal-engine/, fn: /Upgrade|extract|bankVictory|descend|allocate|addXP|Surveyor|Overdrive/i, area: "rewards" },
  { file: /lib\/deep-signal-engine/, fn: /room|Room|enemy|Enemy|Biome|Boss|Floor|create|start|skip|find|pick|rollRarity|make|generate|recordDiscovered|acknowledge|record/, area: "world" },
];

// The screen file(s): a signal is placed by keywords in its own line / handler text. First match wins.
export const SCREEN_AREA_WORDS = [
  { area: "gear", re: /sell|equip|vault|fuse|gear|shop|skin|suit|bank/i },
  { area: "rewards", re: /gold|xp|upgrade|haul|extract|descend|diamond/i },
  { area: "combat", re: /damage|boss|hit|guard/i },
  { area: "profile", re: /profile|save|storage/i },
  { area: "controls", re: /key|input|move|dash|touch/i },
  { area: "world", re: /floor|status|cutscene|training|chest|room|sector/i },
];

// ---- Law 4: each number lives in one place ----
// kind "line" = test one source line. area (optional) overrides the function->area table.
export const LAW4_RULES = [
  { id: "hit-damage", area: "combat", re: /Math\.max\([^,]+,\s*Math\.round\([^;]*\.damage\s*\*\s*(?:ctx\.)?enemyPowerScale/,
    label: "enemy hit damage worked out by hand again (its own Math.max floor)" },
  { id: "gear-score", area: "gear", re: /\.power\s*\*\s*Math\.pow\(/,
    label: "gear score formula written out again (power times ascension multiplier)" },
  { id: "ascend-1.28", area: "gear", re: /Math\.pow\(\s*1\.28\b/,
    label: "the 1.28 ascension multiplier typed in as a bare number" },
  { id: "death-gold-0.4", area: "rewards", re: /carriedGold\s*\*\s*0\.4\b/,
    label: "0.4 share of gold kept on death typed in as a bare number" },
  { id: "keep-0.25", area: "rewards", re: /(?:carried\w*|haul\w*)\s*\*\s*0\.25\b/i,
    label: "0.25 keep share typed in as a bare number (a named constant exists)" },
  { id: "block-0.25", area: "combat", re: /blocked\s*\?\s*0\.25\s*:\s*1/,
    label: "0.25 blocked-hit share typed in as a bare number (BLOCKED_BULLET_DAMAGE_FACTOR exists)" },
  { id: "level-cap-250", area: "rewards", re: /(?<![\w.])250(?![\w.])(?=[^;]*(?:level|lv|slot|upgrade))|(?:level|lv|slot|upgrade)[^;]*(?<![\w.])250(?![\w.])/i, defLine: /MAX_SLOT_UPGRADE_LEVEL\s*=/,
    label: "250 level cap typed in as a bare number (MAX_SLOT_UPGRADE_LEVEL exists)" },
  { id: "vault-256", area: "gear", re: /(?<![\w.])256(?![\w.])(?=[^;]*(?:vault|slot|stack|bank))|(?:vault|slot|stack|bank)[^;]*(?<![\w.])256(?![\w.])/i,
    label: "256 vault size typed in as a bare number" },
];
// Generic: the same line (numbers blanked) seen at least GENERIC_MIN times, at least GENERIC_LEN characters long.
export const GENERIC = { minCopies: 3, minLen: 55 };

// ---- Law 5: the screen only shows, the engine decides ----
// Only these files count as "the screen".
export const SCREEN_FILE = /(^|\/)components\/(?!ui\/)[^/]+\.tsx$/;
export const LAW5_LINE_RULES = [
  { id: "screen-guard", re: /^\s*const\s+(?:can[A-Z]\w*|\w*Blocked)\s*=/,
    label: "the screen works out a yes/no game rule itself (a guard defined in the screen file)" },
  { id: "sell-timer", area: "gear", re: /\b(?:sellArm\w*|needsSecondTap)\b.*(?:useState|useRef|=\s*\()/,
    label: "the SELL two-tap timer state lives in the screen" },
  { id: "money-write", re: /\b(?:carriedGold|carriedDiamonds|gold|xp)\s*:\s*[^,}]*(?:prev|\bnext\w*)\./,
    label: "the screen writes gold/xp straight into the run or profile" },
  { id: "money-math", re: /^\s*(?:const|let)\s+\w+\s*=[^;]*\b(?:carriedGold|\.gold|\.xp)\b[^;]*\s[-+*]\s/,
    label: "the screen does gold/xp arithmetic itself" },
];
// A whole onClick/onKeyDown handler counts when the screen builds new run state by hand inside it.
export const LAW5_HANDLER = { re: /setRunState\(\s*\(?\s*\w*\)?\s*(?:=>)?\s*\(\{\s*\.\.\./,
  label: "a click handler builds the new run state itself instead of asking the engine" };
// localStorage reached from anywhere except a *-store file.
export const LOCALSTORAGE = { okFile: /-store\.tsx?$/, re: /\b(?:window\.)?localStorage\b/,
  label: "localStorage touched outside the store helpers" };
export const BIG_FUNCTION_LINES = 150;
