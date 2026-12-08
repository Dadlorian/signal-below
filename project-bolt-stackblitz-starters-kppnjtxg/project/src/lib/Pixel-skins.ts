// === FILE: src/lib/Pixel-skins.ts | CHUNK 1 OF 4 (Lines 1–172) ===
import type {
  BiomeDefinition,
  BossSpec,
  BreakableProp,
  Enemy,
  GearItem,
  GearRarity,
  GearSlot,
  RoomBlocker,
  WeaponArchetype,
} from "./deep-signal-engine";
import {
  BOSS_ART_HEIGHT,
  drawArtRegion,
  drawBackgroundArt,
  drawSprite,
  ENEMY_ART_HEIGHT,
  PLAYER_ART_HEIGHT,
  SMALL_ENEMY_ART_HEIGHT,
  spriteSourceHeight,
  spriteSourceWidth,
} from "./sprite-art";
import { applySuitText } from "../config";

export type SkinTheme = {
  id: string;
  name: string;
  unlockFloor: number;
  unlockNote: string;
  history: string;
  buffLabel: string;
  attackPct?: number;
  healthPct?: number;
  staminaBonus?: number;
  speedBonus?: number;
  goldPct?: number;
  body: string;
  bodyShadow: string;
  visor: string;
  visorGlow: string;
  trim: string;
};

export const SURVEYOR_SKINS: SkinTheme[] = applySuitText([
  {
    id: "standard-issue",
    name: "STANDARD SURVEYOR",
    unlockFloor: 1,
    unlockNote: "Default BTC Expedition Rig",
    history: "Standard-issue Bright Tomorrows Company hazmat shell engineered for initial subterranean reconnaissance.",
    buffLabel: "+2% Move Speed",
    speedBonus: 4,
    body: "#f4f8f7",
    bodyShadow: "#cbd6d3",
    visor: "#0a0d0f",
    visorGlow: "rgba(244, 248, 247, 0.35)",
    trim: "#0a0d0f",
  },
  {
    id: "bulkhead-welder",
    name: "BULKHEAD WELDER",
    unlockFloor: 10,
    unlockNote: "Defeat VANCE-01 (Floor 10)",
    history: "Reinforced iron-slag plating salvaged from the welded Outer Bunker doors after Warden VANCE-01's lockdown.",
    buffLabel: "+4% Max Health",
    healthPct: 0.04,
    body: "#f29b7e",
    bodyShadow: "#a63d29",
    visor: "#1f0906",
    visorGlow: "rgba(255, 138, 128, 0.4)",
    trim: "#59130b",
  },
  {
    id: "mutagen-lab",
    name: "LAB CONTAINMENT",
    unlockFloor: 20,
    unlockNote: "Defeat E1-IJ-4H (Floor 20)",
    history: "Chemical-sealed polymer weave worn by Science Lab researchers before Head Scientist Elijah sealed himself inside his riot suit.",
    buffLabel: "+5 Max Stamina",
    staminaBonus: 5,
    body: "#a8f573",
    bodyShadow: "#4a9c28",
    visor: "#0c2408",
    visorGlow: "rgba(157, 255, 77, 0.4)",
    trim: "#184d12",
  },
  {
    id: "cpu-overclock",
    name: "TOWER OVERCLOCK",
    unlockFloor: 30,
    unlockNote: "Defeat Flyer Matriarch (Floor 30)",
    history: "Cobalt-insulated relay mesh designed to ground high-voltage arcs inside the CPU Towers.",
    buffLabel: "+4% Move Speed",
    speedBonus: 8,
    body: "#75a8ff",
    bodyShadow: "#2b52b8",
    visor: "#091538",
    visorGlow: "rgba(117, 168, 255, 0.42)",
    trim: "#13296e",
  },
  {
    id: "archive-phantom",
    name: "ARCHIVE PHANTOM",
    unlockFloor: 40,
    unlockNote: "Defeat Archivist Null (Floor 40)",
    history: "Phase-dampening violet cloak woven from magnetic tape shielding used by Archive curators.",
    buffLabel: "+4% Attack Power",
    attackPct: 0.04,
    body: "#cf9eff",
    bodyShadow: "#7638b8",
    visor: "#1c0933",
    visorGlow: "rgba(207, 158, 255, 0.42)",
    trim: "#3c1269",
  },
  {
    id: "cryo-sentinel",
    name: "CRYO-CONDUIT RIG",
    unlockFloor: 50,
    unlockNote: "Defeat Cryo Sentinel (Floor 50)",
    history: "Sub-zero thermal suit built by BTC's Head Coolant Engineer to survive liquid-nitrogen shaft ruptures.",
    buffLabel: "+6% Max Health",
    healthPct: 0.06,
    body: "#7ce8ff",
    bodyShadow: "#288cb3",
    visor: "#061d29",
    visorGlow: "rgba(124, 232, 255, 0.45)",
    trim: "#10455c",
  },
  {
    id: "thermal-stoker",
    name: "THERMAL STOKER",
    unlockFloor: 60,
    unlockNote: "Defeat Thermal Titan (Floor 60)",
    history: "Basalt-lined furnace armor forged to withstand radiant heat beside the Complex's lava core.",
    buffLabel: "+5% Attack Power",
    attackPct: 0.05,
    body: "#ff9e5e",
    bodyShadow: "#b84414",
    visor: "#290d03",
    visorGlow: "rgba(255, 158, 94, 0.45)",
    trim: "#611c05",
  },
  {
    id: "barracks-vanguard",
    name: "BURLAP RECLUSE",
    unlockFloor: 70,
    unlockNote: "Defeat Dummy's Revenge (Floor 70)",
    history: "Stitched burlap-and-kevlar weave recovered after the Training Dummy's sudden mutative rampage in Sector 7.",
    buffLabel: "+8 Max Stamina",
    staminaBonus: 8,
    body: "#e6be8a",
    bodyShadow: "#966936",
    visor: "#291807",
    visorGlow: "rgba(230, 190, 138, 0.42)",
    trim: "#4a3219",
  },
  {
    id: "refinery-smelter",
    name: "AEGIS EXCAVATOR",
    unlockFloor: 80,
    unlockNote: "Defeat Burrower Leviathan (Floor 80)",
    history: "Reinforced subterranean carapace forged from raw Aegis ore mined in the deep Refinery shafts.",
    buffLabel: "+8% Gold Gain",
    goldPct: 0.08,
    body: "#b8c2c7",
    bodyShadow: "#5c666b",
    visor: "#121617",
    visorGlow: "rgba(184, 194, 199, 0.45)",
    trim: "#2d3438",
  },
  {
    id: "sovereign-gold",
    name: "AEGIS PRIME SHELL",
    unlockFloor: 90,
    unlockNote: "Defeat Aegis Prime (Floor 90)",
    history: "Prototype hot-magenta Warden plating engineered to withstand the Signal Sovereign's carrier wave.",
    buffLabel: "+6% ATK & +6% HP",
    attackPct: 0.06,
    healthPct: 0.06,
    body: "#ff5ce6",
    bodyShadow: "#991480",
    visor: "#24031d",
    visorGlow: "rgba(255, 92, 230, 0.5)",
    trim: "#4d083f",
  },
]);

export function getSkinTheme(skinId: string): SkinTheme {
  return SURVEYOR_SKINS.find((s) => s.id === skinId) ?? SURVEYOR_SKINS.at(0)!;
}

function stampPixelMatrix(
  ctx: CanvasRenderingContext2D,
  rows: string[],
  palette: Record<string, string>,
  anchorX: number,
  anchorY: number,
  pxSize = 2,
  flipX = false,
  dissolveProgress = 0,
) {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const startX = Math.round(anchorX - (w * pxSize) / 2);
  const startY = Math.round(anchorY - h * pxSize);

  for (let r = 0; r < h; r++) {
    const rowNorm = r / Math.max(1, h);
    if (dissolveProgress > 0 && rowNorm < dissolveProgress - 0.14) continue;
    const row = rows[r]!;
    for (let c = 0; c < row.length; c++) {
      const ch = row[c]!;
      if (ch === "." || ch === " ") continue;
      if (dissolveProgress > 0 && rowNorm < dissolveProgress + 0.08) {
        const hash = ((r * 31 + c * 17) % 100) / 100;
        if (hash < (dissolveProgress - rowNorm + 0.14) * 3.5) continue;
      }
      const col = palette[ch];
      if (!col) continue;
      const drawCol = flipX ? w - 1 - c : c;
      ctx.fillStyle = col;
      ctx.fillRect(startX + drawCol * pxSize, startY + r * pxSize, pxSize, pxSize);
    }
  }
}
// === FILE: src/lib/Pixel-skins.ts | PART 2 (Surveyor, Weapons, Pickups & 8 Enemies) ===
const SURVEYOR_IDLE_ROWS = [
  "..KKKKK...",
  ".KBBBBBK..",
  ".KBVBVBK..",
  ".KBVBVBK..",
  ".KBBBBBK..",
  "..KKKKK...",
  ".KBBBBBK..",
  ".KBSSSBK..",
  ".KBBBBBK..",
  ".KBBBBBK..",
  "..KBBBK...",
  ".KK...KK..",
  ".KB...BK..",
  ".KKK.KKK..",
];

const SURVEYOR_WALK_ROWS = [
  "..KKKKK...",
  ".KBBBBBK..",
  ".KBVBVBK..",
  ".KBVBVBK..",
  ".KBBBBBK..",
  "..KKKKK...",
  ".KBBBBBK..",
  ".KBSSSBK..",
  ".KBBBBBK..",
  ".KBBBBBK..",
  "..KBBBK...",
  "...KKK....",
  "...KBK....",
  "..KKKKK...",
];

const TRAINING_DUMMY_ROWS = [
  "..DDDDD...",
  ".DBBBBBBD.",
  "DBBEEBBEBD",
  "DBBBBBBBBD",
  ".DBBBBBBD.",
  "..DDDDDD..",
  ".DBBBBBBD.",
  ".DBBBBBSD.",
  ".DBBBBBBD.",
  ".DBBBBBBD.",
  "..DDDDDD..",
  "....DD....",
  "....DD....",
  "..DDDDDD..",
];

const SWORD_LEGENDARY_ROWS = [
  "..KK..",
  ".KGGK.",
  ".KGWK.",
  ".KGWK.",
  ".KGWK.",
  ".KGWK.",
  "KKRKKK",
  ".KRRK.",
  "KKGKKK",
  "..KK..",
  "..KK..",
];

const SWORD_EPIC_ROWS = [
  "...KK.",
  "..KMMK",
  ".KMMMK",
  ".KMWMK",
  ".KMWMK",
  ".KMWMK",
  ".KMMMK",
  "KKKKKK",
  ".K..K.",
  "KK..KK",
];

const SWORD_RARE_ROWS = [
  "..KK..",
  ".KLLK.",
  ".KLWK.",
  ".KLWK.",
  ".KLWK.",
  ".KLWK.",
  ".KLLK.",
  "KWWWWK",
  "..KK..",
  "..KK..",
];

const SWORD_UNCOMMON_ROWS = [
  "...KK.",
  "..KCCK",
  ".KCWCK",
  ".KCWCK",
  ".KCWCK",
  ".KCCK.",
  "KGGGGK",
  "..KK..",
  "..KK..",
];

const SWORD_COMMON_ROWS = [
  "..KK..",
  ".KSSK.",
  ".KSWK.",
  ".KSWK.",
  ".KSWK.",
  "KGGGGK",
  "..KK..",
  "..KK..",
];
export function drawExactPixelWeapon(
  ctx: CanvasRenderingContext2D,
  archetype: WeaponArchetype | undefined,
  rarity: GearRarity | undefined,
  x: number,
  y: number,
  angle: number,
  scale = 1,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + Math.PI / 2);
  const px = Math.max(2, Math.round(2 * scale));
  const pal: Record<string, string> = {
    K: "#090c0e",
    G: "#ffd426",
    W: "#ffffff",
    R: "#e62e2e",
    M: "#ff1ce8",
    L: "#82ff29",
    C: "#26e8ff",
    S: "#c8d4dc",
  };
  let rows = SWORD_COMMON_ROWS;
  let swordArt = "sword-6"; // his sword sheet, left to right: 1 gold, 2 and 3 pink, 4 green, 5 blue, 6 white
  if (rarity === "Legendary" || archetype === "Executioner") { rows = SWORD_LEGENDARY_ROWS; swordArt = "sword-1"; }
  else if (rarity === "Epic" || archetype === "Plasma Cleaver") { rows = SWORD_EPIC_ROWS; swordArt = "sword-2"; }
  else if (rarity === "Rare" || archetype === "Broadsword") { rows = SWORD_RARE_ROWS; swordArt = "sword-4"; }
  else if (rarity === "Uncommon" || archetype === "Rapier") { rows = SWORD_UNCOMMON_ROWS; swordArt = "sword-5"; }
  // New art first (the tallest sword picture is 72 px and is drawn 12 squares tall, like the grid swords).
  // If the picture is not there, the grid sword is drawn as before.
  const swordHeight = (spriteSourceHeight(swordArt) / 72) * 12 * px;
  if (!drawSprite(ctx, swordArt, 0, 2, swordHeight)) {
    stampPixelMatrix(ctx, rows, pal, 0, 2, px, false);
  }
  ctx.restore();
}

export function drawExactSurveyor(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    facing: 1 | -1;
    walkPhase: number;
    moving: boolean;
    skin: SkinTheme;
    attackProgress: number;
    chargeRatio?: number;
    isGuarding: boolean;
    invulnerableMs: number;
    weaponArchetype?: WeaponArchetype;
    weaponRarity?: GearRarity;
    previewItem?: GearItem | null;
    scale?: number;
  },
) {
  const {
    x,
    y,
    facing,
    walkPhase,
    moving,
    skin,
    attackProgress,
    chargeRatio = 0,
    isGuarding,
    invulnerableMs,
    weaponArchetype,
    weaponRarity,
    previewItem,
    scale = 1,
  } = opts;
  const px = Math.max(2, Math.round(2.1 * scale));

  ctx.save();
  if (invulnerableMs > 0 && Math.floor(invulnerableMs / 45) % 2 === 1) {
    ctx.globalAlpha = 0.52;
  }

  ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
  ctx.fillRect(Math.round(x - 10 * scale), Math.round(y - 2 * scale), Math.round(20 * scale), Math.round(4 * scale));

  if (chargeRatio > 0.05) {
    ctx.save();
    ctx.strokeStyle = chargeRatio >= 1 ? "#ffd54f" : "rgba(255, 213, 79, 0.72)";
    ctx.lineWidth = chargeRatio >= 1 ? 3 : 2;
    ctx.beginPath();
    ctx.arc(x, y - 14 * scale, (17 + Math.sin(performance.now() * 0.02) * 1.5) * scale, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, chargeRatio));
    ctx.stroke();
    ctx.restore();
  }

  const stepFrame = moving && Math.floor(walkPhase * 2) % 2 === 1;
  const rows = stepFrame ? SURVEYOR_WALK_ROWS : SURVEYOR_IDLE_ROWS;
  const bobY = stepFrame ? -1 : 0;

  // New art first: his walk picks are poses 1 and 3. The art faces left, so it is mirrored to face right.
  // The first suit shows his drawing as it is; the other suits colour its white parts with the suit colour.
  const usedArt = drawSprite(ctx, stepFrame ? "player-3" : "player-1", x, y + bobY, PLAYER_ART_HEIGHT * scale, {
    flip: facing === 1,
    tint: skin.id === SURVEYOR_SKINS[0]?.id ? undefined : skin.body,
  });
  if (!usedArt) {
    stampPixelMatrix(
      ctx,
      rows,
      {
        K: skin.trim,
        B: skin.body,
        S: skin.bodyShadow,
        V: skin.visor,
      },
      x,
      y + bobY,
      px,
      facing === -1,
    );
  }

  if (previewItem) {
    drawCatalogItemIcon(ctx, previewItem.slot, previewItem.rarity, x + facing * 13 * scale, y - 13 * scale, 1.05 * scale);
  } else {
    const restAngle = facing === 1 ? -0.52 : Math.PI + 0.52;
    const swingAngle =
      attackProgress > 0
        ? (facing === 1 ? -1.45 + attackProgress * 2.55 : Math.PI + 1.45 - attackProgress * 2.55)
        : chargeRatio > 0.05
          ? (facing === 1 ? -1.45 : Math.PI + 1.45)
          : restAngle;
    drawExactPixelWeapon(
      ctx,
      weaponArchetype,
      weaponRarity,
      x + facing * 9 * scale,
      y - 12 * scale,
      swingAngle,
      scale,
    );
  }

  if (isGuarding) {
    ctx.fillStyle = "rgba(128, 222, 234, 0.35)";
    ctx.fillRect(Math.round(x + facing * 12 * scale - 3), Math.round(y - 26 * scale), 6, Math.round(24 * scale));
    ctx.strokeStyle = "#80deea";
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(x + facing * 12 * scale - 3), Math.round(y - 26 * scale), 6, Math.round(24 * scale));
  }

  ctx.restore();
}

export function drawExactGoldCoin(ctx: CanvasRenderingContext2D, x: number, y: number, phase = 0, scale = 1) {
  const px = Math.max(2, Math.round(2 * scale));
  const sideOn = Math.floor(phase) % 2 === 1;
  const rows = sideOn
    ? ["OOO", "OGO", "OGO", "OGO", "OGO", "OOO"]
    : [".OOOO.", "OGGGGO", "OGWWGO", "OGWWGO", "OGGGGO", ".OOOO."];
  stampPixelMatrix(ctx, rows, { O: "#9e7308", G: "#ffd426", W: "#fff3a1" }, x, y, px, false);
}

export function drawExactSapphireGem(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1) {
  const px = Math.max(2, Math.round(2 * scale));
  const rows = [
    ".OOOO.",
    "OCCBBO",
    "OCBBBO",
    "OBBCBO",
    ".OBBO.",
    "..OO..",
  ];
  stampPixelMatrix(ctx, rows, { O: "#112378", B: "#2962ff", C: "#80d8ff" }, x, y, px, false);
}

// A loose weapon picture (blade pointing up in the art) held at (x, y) and turned to `angle`,
// the same way drawExactPixelWeapon turns the grid swords.
function drawHeldArt(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, angle: number, height: number, flash: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + Math.PI / 2);
  drawSprite(ctx, name, 0, 2, height, { flash });
  ctx.restore();
}

// New hand-drawn art for the normal enemies. Returns false when this enemy's pictures are not loaded,
// and drawExactEnemy then draws the grid art below exactly as before.
// Pose numbers are the ones picked in the animation proofs. All of his art faces LEFT, so it is mirrored
// when the enemy looks right.
function drawEnemyArt(
  ctx: CanvasRenderingContext2D,
  enemy: Enemy,
  nowMs: number,
  s: number,
  facing: 1 | -1,
  stepFrame: boolean,
  attackProgress: number,
): boolean {
  const { x, y, kind } = enemy;
  const flip = facing === 1;
  const flash = enemy.hitFlashMs > 0;
  const tall = ENEMY_ART_HEIGHT * s;
  const small = SMALL_ENEMY_ART_HEIGHT * s;

  if (kind === "stalker") {
    // poses 2 and 4 walk; picture 1 on his sheet is the loose sword, swung with the game's own attack timing
    if (!drawSprite(ctx, stepFrame ? "stalker-4" : "stalker-2", x, y, tall, { flip, flash })) return false;
    const swordAngle = attackProgress > 0
      ? (facing === 1 ? -1.35 + attackProgress * 2.4 : Math.PI + 1.35 - attackProgress * 2.4)
      : (facing === 1 ? -0.35 : Math.PI + 0.35);
    drawHeldArt(ctx, "stalker-1", x + facing * 9 * s, y - 10 * s, swordAngle, tall * (48 / 72), flash);
    return true;
  }
  if (kind === "brute") {
    // poses 1 and 5 (feet apart, feet together). The cleaver is part of his drawing, so the whole body thrusts.
    const thrust = attackProgress > 0 ? facing * attackProgress * 7 * s : 0;
    return drawSprite(ctx, stepFrame ? "brute-5" : "brute-1", x + thrust, y, tall, { flip, flash });
  }
  if (kind === "archer") {
    // bodies are poses 4 and 6; pictures 1 and 2 are his bow at rest and drawn back
    if (!drawSprite(ctx, stepFrame ? "archer-6" : "archer-4", x, y, tall, { flip, flash })) return false;
    drawSprite(ctx, enemy.specialWindupMs > 0 ? "archer-2" : "archer-1", x + facing * 9 * s, y - 5 * s, tall * (51 / 102), { flip, flash });
    return true;
  }
  if (kind === "phaser") {
    // poses 2 and 4 walk; picture 1 on his sheet is the sword
    if (!drawSprite(ctx, stepFrame ? "phaser-4" : "phaser-2", x, y, tall, { flip, flash })) return false;
    const swordAngle = attackProgress > 0
      ? (facing === 1 ? -1.35 + attackProgress * 2.4 : Math.PI + 1.35 - attackProgress * 2.4)
      : (facing === 1 ? -0.4 : Math.PI + 0.4);
    drawHeldArt(ctx, "phaser-1", x + facing * 9 * s, y - 10 * s, swordAngle, tall * (83 / 150), flash);
    return true;
  }
  if (kind === "flyer") {
    // in the air: wings out (poses 1 and 2); on the ground after a dive: wings folded (poses 3 and 4)
    const isGrounded = enemy.groundedVulnerableMs > 0 || enemy.z <= 4;
    const beat = Math.floor(nowMs / 130) % 2 === 0;
    const hoverY = isGrounded ? 0 : -14 * s + Math.sin(nowMs * 0.01) * 3;
    const pose = isGrounded ? (beat ? "flyer-3" : "flyer-4") : (beat ? "flyer-1" : "flyer-2");
    return drawSprite(ctx, pose, x, y + hoverY, small, { flip, flash });
  }
  if (kind === "bandit") {
    if (!drawSprite(ctx, stepFrame ? "bandit-3" : "bandit-1", x, y, tall, { flip, flash })) return false;
    if (enemy.stolenGold > 0 || enemy.stolenDiamonds > 0) {
      ctx.fillStyle = "#ffd54f";
      ctx.fillRect(Math.round(x - facing * 10 * s - 3), Math.round(y - 14 * s), 7, 7);
    }
    return true;
  }
  if (kind === "burrower") {
    // he glides (no walk); pose 1 is the one that carries his axe
    return drawSprite(ctx, "burrower-1", x, y, tall, { flip, flash });
  }
  if (kind === "demodrone") {
    const pulse = enemy.fuseMs < 1600 && Math.floor(nowMs / 80) % 2 === 0;
    return drawSprite(ctx, stepFrame ? "demodrone-2" : "demodrone-1", x, y, small, { flip, flash: flash || pulse });
  }
  return false;
}

export function drawExactEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: Enemy,
  nowMs: number,
  scaleOverride?: number,
) {
  if (enemy.burrowed) return;
  const { x, y, facingX, kind, windupMs, hitFlashMs } = enemy;
  const facing: 1 | -1 = facingX < 0 ? -1 : 1;
  const s = scaleOverride ?? 1;
  const flip = facing === -1;
  const stepFrame = Math.floor(nowMs / 170) % 2 === 1;
  const attackProgress = windupMs > 0 ? Math.min(1, 1 - windupMs / Math.max(1, enemy.maxWindupMs)) : 0;

  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
  ctx.fillRect(Math.round(x - 10 * s), Math.round(y - 2 * s), Math.round(20 * s), Math.round(4 * s));
  if (kind === "dummy") {
    const shakeX = hitFlashMs > 0 ? Math.sin(nowMs * 0.08) * 3 : 0;
    // New art first (it already faces left, toward the player's start side); grid art if it is missing.
    if (!drawSprite(ctx, "dummy-1", x + shakeX, y, ENEMY_ART_HEIGHT * s, { flash: hitFlashMs > 0 })) {
      stampPixelMatrix(
        ctx,
        TRAINING_DUMMY_ROWS,
        { D: "#4a2c11", B: hitFlashMs > 0 ? "#fff3e0" : "#d9a066", E: "#2b1706", S: "#9c6b3b" },
        x + shakeX,
        y,
        Math.max(2, Math.round(2.4 * s)),
        false,
      );
    }
    ctx.restore();
    return;
  }
  // New art first. If this enemy's pictures are missing, the grid art below is used as before.
  if (drawEnemyArt(ctx, enemy, nowMs, s, facing, stepFrame, attackProgress)) {
    ctx.restore();
    return;
  }
    if (kind === "stalker") {
      const pal = hitFlashMs > 0
        ? { D: "#ffffff", R: "#ff8a80", V: "#ffffff", S: "#ffcdd2" }
        : { D: "#590909", R: "#e52525", V: "#ffb3b3", S: "#a81414" };
      stampPixelMatrix(ctx, stepFrame ? STALKER_WALK_ROWS : STALKER_IDLE_ROWS, pal, x, y, Math.max(2, Math.round(2 * s)), flip);
      const swordAngle = attackProgress > 0
        ? (facing === 1 ? -1.35 + attackProgress * 2.4 : Math.PI + 1.35 - attackProgress * 2.4)
        : (facing === 1 ? -0.35 : Math.PI + 0.35);
      drawExactPixelWeapon(ctx, "Sword", "Common", x + facing * 9 * s, y - 10 * s, swordAngle, 0.85 * s);
    } else if (kind === "brute") {
      const pal = hitFlashMs > 0
        ? { D: "#ffffff", M: "#ff80ea", R: "#ffffff", S: "#f8bbd0" }
        : { D: "#520642", M: "#ff26d4", R: "#ff1744", S: "#b81296" };
      stampPixelMatrix(ctx, stepFrame ? BRUTE_PINK_WALK_ROWS : BRUTE_PINK_IDLE_ROWS, pal, x, y, Math.max(2, Math.round(2.35 * s)), flip);
      const thrustX = attackProgress > 0 ? facing * (14 + attackProgress * 10) * s : facing * 11 * s;
      drawExactPixelWeapon(ctx, "Plasma Cleaver", "Epic", x + thrustX, y - 13 * s, facing === 1 ? 0 : Math.PI, 0.95 * s);
      if (attackProgress <= 0) {
        ctx.fillStyle = "#8a0c70";
        ctx.fillRect(Math.round(x + facing * 6 * s - 3), Math.round(y - 21 * s), 6, Math.round(14 * s));
        ctx.strokeStyle = "#ff80ea";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(Math.round(x + facing * 6 * s - 3), Math.round(y - 21 * s), 6, Math.round(14 * s));
      }
    } else if (kind === "archer") {
      const pal = hitFlashMs > 0
        ? { D: "#ffffff", G: "#b9f6ca", V: "#ffffff", S: "#ccff90" }
        : { D: "#12420b", G: "#59e62e", V: "#d4ffba", S: "#339916" };
      stampPixelMatrix(ctx, stepFrame ? ARCHER_WALK_ROWS : ARCHER_IDLE_ROWS, pal, x, y, Math.max(2, Math.round(2 * s)), flip);
      ctx.strokeStyle = "#82ff29";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + facing * 8 * s, y - 12 * s, 7 * s, facing === 1 ? -1.1 : Math.PI - 1.1, facing === 1 ? 1.1 : Math.PI + 1.1);
      ctx.stroke();
      if (enemy.specialWindupMs > 0) {
        ctx.fillStyle = "#d4ffba";
        ctx.fillRect(Math.round(x + facing * 4 * s), Math.round(y - 13 * s), Math.round(facing * 12 * s), 2);
      }
    } else if (kind === "phaser") {
      const pal = hitFlashMs > 0
        ? { D: "#ffffff", P: "#ea80fc", M: "#ffffff", S: "#f3e5f5" }
        : { D: "#2b084f", P: "#7b1fa2", M: "#ff26e8", S: "#4a148c" };
      stampPixelMatrix(ctx, stepFrame ? PHASER_WALK_ROWS : PHASER_IDLE_ROWS, pal, x, y, Math.max(2, Math.round(2 * s)), flip);
      const swordAngle = attackProgress > 0
        ? (facing === 1 ? -1.35 + attackProgress * 2.4 : Math.PI + 1.35 - attackProgress * 2.4)
        : (facing === 1 ? -0.4 : Math.PI + 0.4);
      drawExactPixelWeapon(ctx, "Plasma Cleaver", "Epic", x + facing * 9 * s, y - 10 * s, swordAngle, 0.85 * s);
    } else if (kind === "flyer") {
      const isGrounded = enemy.groundedVulnerableMs > 0 || enemy.z <= 4;
      const flapOpen = !isGrounded && Math.floor(nowMs / 130) % 2 === 0;
      const hoverY = isGrounded ? 0 : -14 * s + Math.sin(nowMs * 0.01) * 3;
      const pal = hitFlashMs > 0
        ? { D: "#ffffff", B: "#82b1ff", C: "#ffffff" }
        : { D: "#0d2466", B: "#2962ff", C: "#80d8ff" };
      stampPixelMatrix(ctx, flapOpen ? FLYER_SPREAD_ROWS : FLYER_TUCKED_ROWS, pal, x, y + hoverY, Math.max(2, Math.round(2 * s)), flip);
    } else if (kind === "bandit") {
      const pal = hitFlashMs > 0
        ? { D: "#ffffff", Y: "#fff59d", W: "#ffffff" }
        : { D: "#6e4704", Y: "#ffb300", W: "#fff59d" };
      stampPixelMatrix(ctx, stepFrame ? BANDIT_WALK_ROWS : BANDIT_IDLE_ROWS, pal, x, y, Math.max(2, Math.round(2 * s)), flip);
      if (enemy.stolenGold > 0 || enemy.stolenDiamonds > 0) {
        ctx.fillStyle = "#ffd54f";
        ctx.fillRect(Math.round(x - facing * 10 * s - 3), Math.round(y - 14 * s), 7, 7);
      }
    } else if (kind === "burrower") {
      const pal = hitFlashMs > 0
        ? { D: "#ffffff", G: "#cfd8dc", W: "#ffffff", S: "#eceff1" }
        : { D: "#263238", G: "#78909c", W: "#ffffff", S: "#546e7a" };
      stampPixelMatrix(ctx, stepFrame ? BURROWER_WALK_ROWS : BURROWER_IDLE_ROWS, pal, x, y, Math.max(2, Math.round(2.1 * s)), flip);
      ctx.fillStyle = "#5d4037";
      ctx.fillRect(Math.round(x + facing * 8 * s), Math.round(y - 16 * s), 2, Math.round(11 * s));
      ctx.fillStyle = "#b0bec5";
      ctx.fillRect(Math.round(x + facing * 4 * s), Math.round(y - 17 * s), Math.round(10 * s), 3);
    } else if (kind === "mimic") {
      const pal = hitFlashMs > 0
        ? { D: "#ffffff", W: "#ffe0b2", L: "#ffffff", R: "#ff8a80" }
        : { D: "#2b1706", W: "#8d5a2b", L: "#4e342e", R: "#ff5252" };
      stampPixelMatrix(ctx, stepFrame ? MIMIC_WALK_ROWS : MIMIC_IDLE_ROWS, pal, x, y, Math.max(2, Math.round(2 * s)), flip);
    } else if (kind === "demodrone") {
      const pulse = enemy.fuseMs < 1600 && Math.floor(nowMs / 80) % 2 === 0;
      const pal = hitFlashMs > 0 || pulse
        ? { K: "#ffffff", O: "#ff5252", Y: "#ffff8d", G: "#b0bec5" }
        : { K: "#261202", O: "#ff6d00", Y: "#ffd600", G: "#78909c" };
      stampPixelMatrix(ctx, stepFrame ? DEMODRONE_WALK_ROWS : DEMODRONE_IDLE_ROWS, pal, x, y, Math.max(2, Math.round(2 * s)), flip);
    }
  
    ctx.restore();

ctx.restore();
}

const STALKER_IDLE_ROWS = ["..DDDD..", ".DRRRRD.", ".DRVVVR.", ".DRRRRR.", "..DDDD..", ".DRRRRD.", ".DRSSRD.", ".DRRRRD.", "..DRRD..", ".DD..DD.", ".DR..RD.", ".DD..DD."];
const STALKER_WALK_ROWS = ["..DDDD..", ".DRRRRD.", ".DRVVVR.", ".DRRRRR.", "..DDDD..", ".DRRRRD.", ".DRSSRD.", ".DRRRRD.", "..DRRD..", "...DD...", "...RD...", "..DDDD.."];
const BRUTE_PINK_IDLE_ROWS = ["..DDDDDDD...", ".DMMMMMMMD..", ".DMRRRRRMD..", ".DMMMMMMMD..", "..DDDDDDD...", "DDMMMMMMMDD.", "DMMSSSSSMMD.", "DMMMMMMMMMD.", ".DMMMMMMMD..", "..DMMMMMD...", ".DDD...DDD..", ".DMD...DMD..", "DDDD...DDDD."];
const BRUTE_PINK_WALK_ROWS = ["..DDDDDDD...", ".DMMMMMMMD..", ".DMRRRRRMD..", ".DMMMMMMMD..", "..DDDDDDD...", "DDMMMMMMMDD.", "DMMSSSSSMMD.", "DMMMMMMMMMD.", ".DMMMMMMMD..", "..DMMMMMD...", "....DDD.....", "....DMD.....", "...DDDDD...."];
const ARCHER_IDLE_ROWS = ["..DDDD..", ".DGGGGD.", ".DGVGVG.", ".DGGGGD.", "..DDDD..", ".DGGGGD.", ".DGSSGD.", ".DGGGGD.", "..DGGD..", ".DD..DD.", ".DG..GD.", ".DD..DD."];
const ARCHER_WALK_ROWS = ["..DDDD..", ".DGGGGD.", ".DGVGVG.", ".DGGGGD.", "..DDDD..", ".DGGGGD.", ".DGSSGD.", ".DGGGGD.", "..DGGD..", "...DD...", "...GD...", "..DDDD.."];
const PHASER_IDLE_ROWS = ["..DDDD..", ".DPPPPD.", ".DPMMMP.", ".DPPMMP.", "..DDDD..", ".DPPPPD.", ".DPSSPD.", ".DPPPPD.", "..DPPD..", ".DD..DD.", ".DP..PD.", ".DD..DD."];
const PHASER_WALK_ROWS = ["..DDDD..", ".DPPPPD.", ".DPMMMP.", ".DPPMMP.", "..DDDD..", ".DPPPPD.", ".DPSSPD.", ".DPPPPD.", "..DPPD..", "...DD...", "...PD...", "..DDDD.."];
const FLYER_SPREAD_ROWS = ["....DDDD....", "...DBBBBD...", "DD.DBCCBD.DD", "DBBDBBBBDBBD", "DBBBBBBBBBBD", ".DD.DBBD.DD.", "...DD..DD...", "...DB..BD..."];
const FLYER_TUCKED_ROWS = ["....DDDD....", "...DBBBBD...", "...DBCCBD...", "..DDBBBBD...", "..DBBBBBBD..", "..DBBBBBBD..", "...DD..DD...", "...DB..BD..."];
const BANDIT_IDLE_ROWS = [".D..DD..D.", "DYD.DYD.DY", "DYYYYYYYYD", "DYYWYYWYYD", "DYYYYYYYYD", ".DYYYYYYD.", "..DYYYYD..", ".DYYYYYYD.", "..DYYYYD..", ".DD....DD.", "DYYD..DYYD"];
const BANDIT_WALK_ROWS = [".D..DD..D.", "DYD.DYD.DY", "DYYYYYYYYD", "DYYWYYWYYD", "DYYYYYYYYD", ".DYYYYYYD.", "..DYYYYD..", ".DYYYYYYD.", "..DYYYYD..", "...DDDD...", "..DYYYYD.."];
const BURROWER_IDLE_ROWS = ["....DDDDD..", "..DDGGGGGD.", ".DGGGGWGGGD", "DGGGGGGGGGD", "DGGSSSSSGGD", ".DGGGGGGGD.", "..DGGGGGD..", ".DD....DD..", "DGGD..DGGD."];
const BURROWER_WALK_ROWS = ["....DDDDD..", "..DDGGGGGD.", ".DGGGGWGGGD", "DGGGGGGGGGD", "DGGSSSSSGGD", ".DGGGGGGGD.", "..DGGGGGD..", "...DDDD....", "..DGGGGD..."];
const MIMIC_IDLE_ROWS = ["..DDDDDDDD..", ".DWWWWWWWWD.", ".DWRWWWWRWD.", ".DDDDDDDDDD.", ".DWWWWWWWWD.", "LDWWWWWWWWDL", "L.DDDDDDDD.L", "L.L..DD..L.L", "LL........LL"];
const MIMIC_WALK_ROWS = ["..DDDDDDDD..", ".DWWWWWWWWD.", ".DWRWWWWRWD.", ".DDDDDDDDDD.", ".DWWWWWWWWD.", ".LDWWWWWWDL.", "L..DDDDDD..L", ".L.L.DD.L.L.", "L..L....L..L"];
const DEMODRONE_IDLE_ROWS = ["....KK....", "...KYYK...", "...KGGK...", "..KOOOOK..", ".KOOYYOOK.", "KOOYYYYOOK", "KOOYYYYOOK", ".KOOOOOOK.", "..KOOOOK..", ".KK....KK.", "KOOK..KOOK"];
const DEMODRONE_WALK_ROWS = ["....KK....", "...KYYK...", "...KGGK...", "..KOOOOK..", ".KOOYYOOK.", "KOOYYYYOOK", "KOOYYYYOOK", ".KOOOOOOK.", "..KOOOOK..", "...KKKK...", "..KOOOOK.."];
const VANCE_ROWS = ["...DDDDDD...", "..DRRRRRRD..", ".DRVVVVVVRD.", ".DRRRRRRRRD.", "..DDDDDDDD..", "DDRRRRRRRRDD", "DRRSSSSSSRRD", "DRRRRRRRRRRD", "DRRRRRRRRRRD", ".DRRRRRRRRD.", "..DRRRRRRD..", ".DDD....DDD.", "DRRRD..DRRRD"];
const ELIJAH_ROWS = ["...DDDDDDD..", "..DGGGGGGGD.", ".DGVGVGVGVGD", ".DGVGVGVGVGD", ".DGGGGGGGGGD", "..DDDDDDDDD.", "DDGGGGGGGGDD", "DGGSSSSSSGGD", "DGGGGGGGGGGD", ".DGGGGGGGGD.", "..DGGGGGGD..", ".DDD....DDD.", "DGGGD..DGGGD"];
const MATRIARCH_ROWS = ["......D..D..D......", ".....DBB.DB.BBD....", "DD...DBBBBBBBBD..DD", "DBBD.DBCCBBBBBDDBBD", "DBBBDBBCCBBBBBBBBBD", "DBBBDBBCBBBBBBBBBBD", ".DDBBDBBBBBBBBBBDD.", "...DD.DBBBBBBD.DD..", "......DDBBBBDD.....", "..DDD...DDDD...DDD.", ".DBBBD.DBBBBD.DBBBD"];
const ARCHIVIST_ROWS = ["...DDDDDD...", "..DPPPPPPD..", ".DPMMPPPPMD.", ".DPMMMMMMPD.", ".DPMMPPPPMD.", "..DDDDDDDD..", "..DPPPPPPD..", ".DPPSSSSPPD.", ".DPPPPPPPPD.", "..DPPPPPPD..", "...DPPPPD...", ".DDD....DDD.", "DPPPD..DPPPD"];
const CRYO_ROWS = [".....DD.....", "....DCCD....", "...DCCWCD...", "..DCCWWCCD..", ".DCCCWWCCCD.", "..DDDDDDDD..", "DDCCCCCCCCDD", "DCCSSSSSSCCD", "DCCCCCCCCCCD", ".DCCCCCCCCD.", "..DCCCCCCCD.", ".DDD....DDD.", "DCCCD..DCCCD"];
const TITAN_ROWS = [".DD......DD.", "DGGD....DGGD", ".DGGDDDDGGD.", ".DRRRRRRRRD.", "DRYYRRRRRYYD", "DRRRYYYYRRRD", "DRRRRRRRRRRD", "DRRRYYYYRRRD", "DRRRRRRRRRRD", "DRRSSSSSSRRD", "DRRRRRRRRRRD", ".DRRRRRRRRD.", ".DDD....DDD.", "DRRRD..DRRRD"];
const DUMMY_BOSS_ROWS = ["...DDDDDD...", "..DBBBBBBD..", ".DBEBBEBBED.", ".DBBBEBBBBD.", ".DBEBBEBBED.", ".DBWWWWWWBD.", "..DDDDDDDD..", ".DBBBBBBBBD.", ".DBWWWWWWBD.", ".DBBBBBBBBD.", ".DBBBBBBBBD.", "..DDDDDDDD..", "...DD..DD...", "..DDDDDDDD.."];
const LEVIATHAN_ROWS = ["......DDDDDD....", "....DDGGGGGGD...", "..DDGGGGWGGGGD..", ".DGGGGWGGGWGGGD.", "WWGGGGGGGGGGGGGD", ".DGGGSSSSSSSGGGD", "..DDGGGGGGGGGGGD", "....DDGGGGGGGGDD", "......DDDDDDDD..", "....DDD....DDD..", "...DGGGD..DGGGD."];
const AEGIS_BOSS_ROWS = ["..DD..DDDDDD..", ".DMMD.DMMMMMD.", ".DMMMDMRRRRMMD", "..DMMMMMMMMMMD", "...DDDDDDDDDD.", ".DDMMMMMMMMMDD", "DMMMSSSSSSSSMD", "DMMMMMMMMMMMMD", ".DMMMMMMMMMMD.", "..DMMMMMMMMD..", ".DDD......DDD.", "DMMMD....DMMMD"];
const SOVEREIGN_ROWS = [".D..D..DD..D..D.", "DYD.DYDYYDYD.DYD", "DYYYYYYYYYYYYYYD", "DYYYYWWYYYYYYYYD", "DYYYWWWWYYYYYYYD", "DYYYYWWYYYYYYYYD", ".DYYYYYYYYYYYYD.", "..DDDDDDDDDDDD..", "DDYYYYYYYYYYYYDD", "DYYYYWWYYYYYYYYD", "DYYYWWWWYYYYYYYD", "DYYYYWWYYYYYYYYD", ".DYYYYYYYYYYYYD.", "..DYYYYYYYYYYD..", ".DDD........DDD.", "DYYYD......DYYYD"];
// New hand-drawn art for the bosses: the two walk poses picked in the animation proofs, per boss.
const BOSS_ART_POSES: Record<string, [string, string]> = {
  "warden-10": ["vance-1", "vance-2"],
  "riot-20": ["e1-1", "e1-3"],
  "matriarch-30": ["matriarch-1", "matriarch-2"],
  "archivist-40": ["archivist-1", "archivist-3"],
  "cryo-50": ["cryo-1", "cryo-2"],
  "thermal-60": ["titan-1", "titan-3"],
  "vanguard-70": ["dummyboss-1", "dummyboss-1"],
  "smelter-80": ["leviathan-1", "leviathan-2"],
  "armory-90": ["aegis-1", "aegis-2"],
  "sovereign-100": ["sovereign-1", "sovereign-3"],
};

// Returns false when this boss's pictures are not loaded; drawExactBoss then draws the grid art as before.
// His art faces LEFT, so it is mirrored when the boss looks right. Bosses are 1.5x the player's height.
// In a small preview box a very wide boss is shrunk just enough to fit inside the box.
function drawBossArt(
  ctx: CanvasRenderingContext2D,
  archetype: string,
  x: number,
  feetY: number,
  facing: 1 | -1,
  nowMs: number,
  flash: boolean,
  scale: number,
  dissolveProgress: number,
): boolean {
  const poses = BOSS_ART_POSES[archetype];
  if (!poses) return false;
  const name = Math.floor(nowMs / 260) % 2 === 1 ? poses[1] : poses[0];
  const srcH = spriteSourceHeight(name);
  if (!srcH) return false;
  let height = BOSS_ART_HEIGHT * scale;
  const width = (spriteSourceWidth(name) * height) / srcH;
  const room = ctx.canvas.width - 8;
  if (width > room) height *= room / width;
  if (dissolveProgress > 0) {
    // defeated: fades out and disappears from the top down
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - dissolveProgress);
    ctx.beginPath();
    ctx.rect(x - 400, feetY - height * (1 - dissolveProgress), 800, height);
    ctx.clip();
    const drawn = drawSprite(ctx, name, x, feetY, height, { flip: facing === 1 });
    ctx.restore();
    return drawn;
  }
  return drawSprite(ctx, name, x, feetY, height, { flip: facing === 1, flash });
}

export function drawExactBoss(
  ctx: CanvasRenderingContext2D,
  opts: {
    boss: BossSpec;
    x: number;
    y: number;
    facing: 1 | -1;
    nowMs: number;
    hitFlashMs?: number;
    attackProgress?: number;
    scale?: number;
    dissolveProgress?: number;
  },
) {
  const { boss, x, y, facing, nowMs, hitFlashMs = 0, attackProgress = 0, scale = 1, dissolveProgress = 0 } = opts;
  const flip = facing === -1;
  const bob = Math.sin(nowMs * 0.006) * 2 * scale;
  const flash = hitFlashMs > 0;

  ctx.save();
  if (dissolveProgress <= 0) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(Math.round(x - 16 * scale), Math.round(y - 3 * scale), Math.round(32 * scale), Math.round(6 * scale));
  }

  let effectiveArch = boss.archetype;
  if (boss.archetype === "overdrive-apex") {
    const forms: BossSpec["archetype"][] = ["sovereign-100", "armory-90", "thermal-60", "cryo-50", "archivist-40", "warden-10"];
    effectiveArch = forms[Math.floor(nowMs / 1100) % forms.length]!;
  }

  // New art first. If this boss's pictures are missing, the grid art below is used as before.
  if (drawBossArt(ctx, effectiveArch, x, y + bob, facing, nowMs, flash, scale, dissolveProgress)) {
    ctx.restore();
    return;
  }

  if (effectiveArch === "warden-10") {
    const px = Math.max(2, Math.round(2.6 * scale));
    stampPixelMatrix(ctx, VANCE_ROWS, flash ? { D: "#ffffff", R: "#ff8a80", V: "#ffffff", S: "#ffcdd2" } : { D: "#4d0707", R: "#e52525", V: "#ffb3b3", S: "#9e1111" }, x, y + bob, px, flip, dissolveProgress);
    if (dissolveProgress <= 0) {
      ctx.fillStyle = "#e52525";
      ctx.strokeStyle = "#4d0707";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x - facing * 19 * scale, y - 16 * scale + bob, 4.5 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const swAngle = attackProgress > 0 ? (facing === 1 ? -1.5 + attackProgress * 2.8 : Math.PI + 1.5 - attackProgress * 2.8) : (facing === 1 ? -0.3 : Math.PI + 0.3);
      drawExactPixelWeapon(ctx, "Executioner", "Legendary", x + facing * 17 * scale, y - 16 * scale + bob, swAngle, 1.2 * scale);
    }
  } else if (effectiveArch === "riot-20") {
    const px = Math.max(2, Math.round(2.6 * scale));
    stampPixelMatrix(ctx, ELIJAH_ROWS, flash ? { D: "#ffffff", G: "#b9f6ca", V: "#ffffff", S: "#ccff90" } : { D: "#0e3808", G: "#59e62e", V: "#d4ffba", S: "#2f8c14" }, x, y + bob, px, flip, dissolveProgress);
    if (dissolveProgress <= 0) {
      ctx.strokeStyle = "#82ff29";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x + facing * 16 * scale, y - 17 * scale + bob, 10 * scale, facing === 1 ? -1.1 : Math.PI - 1.1, facing === 1 ? 1.1 : Math.PI + 1.1);
      ctx.stroke();
      ctx.fillStyle = "#d4ffba";
      ctx.fillRect(Math.round(x + facing * 10 * scale), Math.round(y - 18 * scale + bob), Math.round(facing * 16 * scale), 3);
    }
  } else if (effectiveArch === "matriarch-30") {
    const px = Math.max(2, Math.round(2.5 * scale));
    stampPixelMatrix(ctx, MATRIARCH_ROWS, flash ? { D: "#ffffff", B: "#82b1ff", C: "#ffffff" } : { D: "#0a1d54", B: "#2962ff", C: "#80d8ff" }, x, y + bob, px, flip, dissolveProgress);
  } else if (effectiveArch === "archivist-40") {
    const px = Math.max(2, Math.round(2.6 * scale));
    stampPixelMatrix(ctx, ARCHIVIST_ROWS, flash ? { D: "#ffffff", P: "#ea80fc", M: "#ffffff", S: "#f3e5f5" } : { D: "#260647", P: "#7b1fa2", M: "#ff26e8", S: "#4a148c" }, x, y + bob, px, flip, dissolveProgress);
    if (dissolveProgress <= 0) {
      ctx.fillStyle = "#7b1fa2";
      ctx.strokeStyle = "#260647";
      ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(x + side * 19 * scale, y - 14 * scale + Math.sin(nowMs * 0.01 + side) * 2, 4.5 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  } else if (effectiveArch === "cryo-50") {
    const px = Math.max(2, Math.round(2.6 * scale));
    stampPixelMatrix(ctx, CRYO_ROWS, flash ? { D: "#ffffff", C: "#84ffff", W: "#ffffff", S: "#e0f7fa" } : { D: "#07344a", C: "#26c6da", W: "#ffffff", S: "#00838f" }, x, y + bob, px, flip, dissolveProgress);
    if (dissolveProgress <= 0) {
      ctx.fillStyle = "#80deea";
      for (const side of [-1, 1]) {
        const hx = x + side * 19 * scale;
        const hy = y - 16 * scale - (attackProgress > 0 ? 5 * scale : 0);
        ctx.fillRect(Math.round(hx - 4 * scale), Math.round(hy - 4 * scale), Math.round(8 * scale), Math.round(8 * scale));
      }
    }
  } else if (effectiveArch === "thermal-60") {
    const px = Math.max(2, Math.round(2.7 * scale));
    stampPixelMatrix(ctx, TITAN_ROWS, flash ? { D: "#ffffff", R: "#ff8a80", Y: "#ffffff", G: "#eceff1", S: "#ffcdd2" } : { D: "#4a0808", R: "#e52525", Y: "#ffd600", G: "#90a4ae", S: "#9e1111" }, x, y + bob, px, flip, dissolveProgress);
    if (dissolveProgress <= 0) {
      ctx.fillStyle = "#263238";
      ctx.fillRect(Math.round(x + facing * 17 * scale), Math.round(y - 28 * scale), 3, Math.round(18 * scale));
      ctx.fillStyle = "#b0bec5";
      ctx.fillRect(Math.round(x + facing * 14 * scale), Math.round(y - 33 * scale), Math.round(9 * scale), Math.round(7 * scale));
      ctx.fillStyle = "#e52525";
      ctx.fillRect(Math.round(x - facing * 22 * scale), Math.round(y - 18 * scale), Math.round(10 * scale), Math.round(7 * scale));
    }
  } else if (effectiveArch === "vanguard-70") {
    const px = Math.max(2, Math.round(2.8 * scale));
    stampPixelMatrix(ctx, DUMMY_BOSS_ROWS, flash ? { D: "#ffffff", B: "#fff3e0", E: "#ffffff", W: "#ffffff" } : { D: "#4a2c11", B: "#d9a066", E: "#2b1706", W: "#6e4219" }, x, y + bob, px, flip, dissolveProgress);
    if (dissolveProgress <= 0) {
      ctx.fillStyle = "#d9a066";
      ctx.strokeStyle = "#4a2c11";
      ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(x + side * 21 * scale, y - 16 * scale + bob, 6 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  } else if (effectiveArch === "smelter-80") {
    const px = Math.max(2, Math.round(2.8 * scale));
    stampPixelMatrix(ctx, LEVIATHAN_ROWS, flash ? { D: "#ffffff", G: "#eceff1", W: "#ffffff", S: "#cfd8dc" } : { D: "#1c2529", G: "#78909c", W: "#ffffff", S: "#455a64" }, x, y + bob, px, flip, dissolveProgress);
  } else if (effectiveArch === "armory-90") {
    const px = Math.max(2, Math.round(2.8 * scale));
    stampPixelMatrix(ctx, AEGIS_BOSS_ROWS, flash ? { D: "#ffffff", M: "#ff80ea", R: "#ffffff", S: "#f8bbd0" } : { D: "#4d053e", M: "#ff26d4", R: "#ff1744", S: "#ad148c" }, x, y + bob, px, flip, dissolveProgress);
    if (dissolveProgress <= 0) {
      ctx.fillStyle = "#ff26d4";
      ctx.strokeStyle = "#4d053e";
      ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(x + side * 21 * scale, y - 16 * scale + bob, 5.5 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  } else {
    const px = Math.max(2, Math.round(2.85 * scale));
    stampPixelMatrix(ctx, SOVEREIGN_ROWS, flash ? { D: "#ffffff", Y: "#fff9c4", W: "#ffffff" } : { D: "#8a5a00", Y: "#ffca28", W: "#ffff8d" }, x, y + bob, px, flip, dissolveProgress);
    if (dissolveProgress <= 0) {
      ctx.fillStyle = "#ffca28";
      ctx.strokeStyle = "#8a5a00";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x - facing * 22 * scale, y - 16 * scale + bob, 5 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(Math.round(x + facing * 18 * scale), Math.round(y - 21 * scale + bob), Math.round(10 * scale), Math.round(9 * scale));
    }
  }

  if (boss.archetype === "overdrive-apex" && dissolveProgress <= 0) {
    ctx.strokeStyle = "rgba(255, 64, 232, 0.72)";
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(x - 24 * scale), Math.round(y - 44 * scale), Math.round(48 * scale), Math.round(46 * scale));
  }

  ctx.restore();
}

const RARITY_PALETTE: Record<GearRarity, { main: string; light: string; dark: string }> = {
  Common: { main: "#b0bec5", light: "#eceff1", dark: "#37474f" },
  Uncommon: { main: "#26e8ff", light: "#b2ebf2", dark: "#006064" },
  Rare: { main: "#82ff29", light: "#ccff90", dark: "#1b5e20" },
  Epic: { main: "#ff1ce8", light: "#f8bbd0", dark: "#4a148c" },
  Legendary: { main: "#ffd426", light: "#fff9c4", dark: "#e65100" },
};

export function drawCatalogItemIcon(
  ctx: CanvasRenderingContext2D,
  slot: GearSlot,
  rarity: GearRarity,
  x: number,
  y: number,
  scale = 1,
) {
  if (slot === "weapon") {
    drawExactPixelWeapon(ctx, undefined, rarity, x, y, -0.45, scale);
    return;
  }
  const p = RARITY_PALETTE[rarity];
  const pal = { K: "#0b0f12", M: p.main, L: p.light, D: p.dark };
  const matrices: Record<Exclude<GearSlot, "weapon">, string[]> = {
    helmet: [".KKKK.", "KLLLLK", "KMDDMK", "KMMMMK", "KK..KK"],
    chestplate: ["KK..KK", "KLLLLK", "KMMMMK", "KMMMMK", ".KKKK."],
    pants: [".KKKK.", "KMMMMK", "KM..MK", "KM..MK", "KK..KK"],
    shoes: ["KK..KK", "KM..MK", "KLLLLK", "KKKKKK"],
    necklace: [".KKKK.", "K....K", "K....K", ".KLLK.", "..KK.."],
    ring: ["..KK..", ".KLLK.", "KM..MK", ".KMMK.", "..KK.."],
  };
  stampPixelMatrix(ctx, matrices[slot], pal, x, y + 6 * scale, Math.max(2, Math.round(2 * scale)), false);
}

export function drawAbandonedLabIntroScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  progress: number,
  skin: SkinTheme,
  nowMs: number,
) {
  ctx.save();
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#090f18");
  sky.addColorStop(0.55, "#13222b");
  sky.addColorStop(1, "#0d1a14");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#162936";
  ctx.beginPath();
  ctx.moveTo(0, 210);
  ctx.lineTo(130, 125);
  ctx.lineTo(290, 175);
  ctx.lineTo(470, 105);
  ctx.lineTo(630, 155);
  ctx.lineTo(w, 120);
  ctx.lineTo(w, 250);
  ctx.lineTo(0, 250);
  ctx.closePath();
  ctx.fill();

  const bx = 430;
  const by = 135;
  ctx.fillStyle = "#222c33";
  ctx.fillRect(bx, by, 175, 105);
  ctx.strokeStyle = "#3c4b54";
  ctx.lineWidth = 3;
  ctx.strokeRect(bx, by, 175, 105);

  ctx.fillStyle = "#37474f";
  ctx.fillRect(bx + 135, by - 46, 6, 46);
  const pulse = Math.sin(nowMs * 0.008) * 0.5 + 0.5;
  ctx.fillStyle = `rgba(255, 61, 61, ${0.4 + pulse * 0.6})`;
  ctx.beginPath();
  ctx.arc(bx + 138, by - 48, 5 + pulse * 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#0e151a";
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(bx + 18 + i * 28, by + 24, 16, 18);
  }
  ctx.fillStyle = "#141d22";
  ctx.fillRect(bx + 54, by + 56, 66, 49);
  ctx.strokeStyle = "#607d8b";
  ctx.strokeRect(bx + 54, by + 56, 66, 49);

  ctx.fillStyle = "#162619";
  ctx.fillRect(0, 235, w, h - 235);
  ctx.fillStyle = "#263327";
  ctx.fillRect(0, 275, w, 46);

  const treeXs = Array.of(70, 165, 280, 385, 645);
  for (const tx of treeXs) {
    ctx.fillStyle = "#3e2723";
    ctx.fillRect(tx - 4, 215, 8, 28);
    ctx.fillStyle = "#1b4328";
    ctx.beginPath();
    ctx.moveTo(tx, 162);
    ctx.lineTo(tx - 24, 218);
    ctx.lineTo(tx + 24, 218);
    ctx.closePath();
    ctx.fill();
  }

  const walkX = 95 + progress * 320;
  drawExactSurveyor(ctx, {
    x: walkX,
    y: 298,
    facing: 1,
    walkPhase: nowMs * 0.009,
    moving: true,
    skin,
    attackProgress: 0,
    isGuarding: false,
    invulnerableMs: 0,
    scale: 1.15,
  });

  ctx.restore();
}

export function drawPixelatedTrainingBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  doorOpenProgress: number,
  nowMs: number,
) {
  ctx.save();
  // New art first: one picture for the whole yard. The moving door below is still drawn by code on top.
  const usedYardArt = drawBackgroundArt(ctx, "bg-training", w, h);
  if (!usedYardArt) {
  ctx.fillStyle = "#152418";
  ctx.fillRect(0, 0, w, h);

  for (let y = 52; y < h - 20; y += 28) {
    for (let x = 24; x < w - 24; x += 28) {
      ctx.fillStyle = (Math.floor(x / 28) + Math.floor(y / 28)) % 2 === 0 ? "#1f3022" : "#1a291d";
      ctx.fillRect(x, y, 27, 27);
    }
  }

  const trees = Array.of(
    Array.of(46, 95),
    Array.of(46, 175),
    Array.of(46, 270),
    Array.of(46, 355),
    Array.of(150, 72),
    Array.of(260, 72),
    Array.of(380, 72),
    Array.of(500, 72),
    Array.of(150, 375),
    Array.of(275, 375),
    Array.of(415, 375),
    Array.of(545, 375),
  );
  for (const [tx, ty] of trees) {
    ctx.fillStyle = "#3e2723";
    ctx.fillRect(tx - 3, ty - 6, 6, 12);
    ctx.fillStyle = "#1e4d2b";
    ctx.beginPath();
    ctx.moveTo(tx, ty - 34);
    ctx.lineTo(tx - 16, ty - 6);
    ctx.lineTo(tx + 16, ty - 6);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = "#263238";
  ctx.fillRect(w - 96, 40, 72, h - 80);
  ctx.strokeStyle = "#546e7a";
  ctx.lineWidth = 3;
  ctx.strokeRect(w - 96, 40, 72, h - 80);
  }

  const doorY = h / 2 - 44;
  const doorH = 88;
  ctx.fillStyle = "#070b0e";
  ctx.fillRect(w - 92, doorY, 64, doorH);
  if (doorOpenProgress > 0.2) {
    ctx.fillStyle = `rgba(110, 231, 183, ${0.18 + Math.sin(nowMs * 0.01) * 0.08})`;
    ctx.fillRect(w - 90, doorY + 4, 60, doorH - 8);
  }

  const slide = Math.round(doorOpenProgress * 38);
  ctx.fillStyle = "#455a64";
  ctx.fillRect(w - 92, doorY - slide, 64, 44);
  ctx.fillRect(w - 92, doorY + 44 + slide, 64, 44);
  ctx.strokeStyle = "#90a4ae";
  ctx.lineWidth = 2;
  ctx.strokeRect(w - 92, doorY - slide, 64, 44);
  ctx.strokeRect(w - 92, doorY + 44 + slide, 64, 44);

  ctx.restore();
}

// Where the doorway sits inside each sector's door picture: [left, top, width, height] as fractions of the
// picture. Measured from the pictures (the area that differs between the shut and the open version, plus
// a little of the frame around it). A sector without an entry here keeps the plain coloured exit box.
const EXIT_DOOR_CROPS: Record<number, readonly [number, number, number, number]> = {
  1: [0.489, 0.203, 0.288, 0.610],
  2: [0.368, 0.199, 0.514, 0.575],
  3: [0.240, 0.171, 0.518, 0.670],
  4: [0.385, 0.173, 0.479, 0.676],
  5: [0.292, 0.109, 0.414, 0.567],
  6: [0.077, 0.057, 0.840, 0.897],
  7: [0.056, 0.001, 0.944, 0.956],
  8: [0.335, 0.224, 0.391, 0.562],
  9: [0.335, 0.155, 0.418, 0.636],
  10: [0.297, 0.022, 0.516, 0.623],
  11: [0.060, 0.168, 0.719, 0.662],
};

export function drawPixelatedRoomMap(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  biome: BiomeDefinition,
  doorOpen: boolean,
  doorSlamFlashMs: number,
  nowMs: number,
) {
  ctx.save();
  // New art first: one picture per sector for the whole room (bg-sector-01 ... bg-sector-11).
  // If the picture is not there (or still downloading) the floor, grid and walls are drawn by code as before.
  const sectorTag = String(biome.sectorNumber).padStart(2, "0");
  const usedRoomArt = drawBackgroundArt(ctx, `bg-sector-${sectorTag}`, w, h);
  if (!usedRoomArt) {
  ctx.fillStyle = biome.floorColor;
  ctx.fillRect(0, 0, w, h);

  if (biome.sectorNumber === 11) {
    ctx.strokeStyle = "rgba(255, 43, 214, 0.32)";
    ctx.lineWidth = 1;
    for (let x = 24; x <= w - 24; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 44);
      ctx.lineTo(x, h - 24);
      ctx.stroke();
    }
    for (let y = 44; y <= h - 24; y += 28) {
      ctx.beginPath();
      ctx.moveTo(24, y);
      ctx.lineTo(w - 24, y);
      ctx.stroke();
    }
  } else {
    for (let y = 48; y < h - 24; y += 32) {
      for (let x = 28; x < w - 28; x += 32) {
        ctx.fillStyle = (Math.floor(x / 32) + Math.floor(y / 32)) % 2 === 0 ? biome.gridColor : biome.floorColor;
        ctx.fillRect(x, y, 31, 31);
      }
    }
  }

  ctx.fillStyle = biome.wallColor;
  ctx.fillRect(0, 36, w, 12);
  ctx.fillRect(0, h - 20, w, 20);
  ctx.fillRect(0, 36, 22, h - 36);
  ctx.fillRect(w - 22, 36, 22, h - 36);
  }

  ctx.fillStyle = doorSlamFlashMs > 0 ? "#ff5252" : "#37474f";
  ctx.fillRect(8, h / 2 - 36, 16, 72);
  ctx.strokeStyle = "#90a4ae";
  ctx.strokeRect(8, h / 2 - 36, 16, 72);

  const exitX = w - 68;
  const exitY = h / 2 - 42;
  // The way down: a shut door while the room is locked, and the same doorway open with stairs going down
  // once the room is cleared (door-NN-shut / door-NN-open, cut to the doorway with EXIT_DOOR_CROPS).
  // The exit spot itself has not moved, so walking into it works exactly as before.
  const doorCrop = EXIT_DOOR_CROPS[biome.sectorNumber];
  const usedDoorArt =
    usedRoomArt &&
    doorCrop !== undefined &&
    drawArtRegion(ctx, `door-${sectorTag}-${doorOpen ? "open" : "shut"}`, doorCrop, exitX + 22, exitY - 4, 92);
  if (!usedDoorArt) {
    ctx.fillStyle = doorOpen ? "rgba(110, 231, 183, 0.16)" : "rgba(239, 83, 80, 0.14)";
    ctx.fillRect(exitX, exitY, 44, 84);
  }
  ctx.strokeStyle = doorOpen ? "#6ee7b7" : "#ef5350";
  ctx.lineWidth = usedDoorArt ? 1.5 : 2.5;
  ctx.strokeRect(exitX, exitY, 44, 84);

  ctx.fillStyle = doorOpen ? "#6ee7b7" : "#ef5350";
  ctx.font = "bold 9px monospace";
  ctx.textAlign = "center";
  ctx.fillText(doorOpen ? "DESCEND" : "LOCKED", exitX + 22, exitY + 45 + Math.sin(nowMs * 0.008) * 1.5);
  ctx.restore();
}

export function drawPixelBlocker(ctx: CanvasRenderingContext2D, b: RoomBlocker, biome: BiomeDefinition) {
  ctx.save();
  ctx.fillStyle = biome.wallColor;
  ctx.fillRect(b.x, b.y, b.width, b.height);
  ctx.strokeStyle = biome.accentColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(b.x, b.y, b.width, b.height);
  ctx.restore();
}

export function drawPixelProp(ctx: CanvasRenderingContext2D, p: BreakableProp, biome: BiomeDefinition) {
  if (p.broken) return;
  ctx.save();
  const w = p.radius * 2;
  const h = p.radius * 2;
  const x = Math.round(p.x - p.radius);
  const y = Math.round(p.y - p.radius);
  if (p.kind === "pipe-tree") {
    ctx.fillStyle = "#1976d2";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#80d8ff";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#40c4ff";
    ctx.fillRect(x + 4, y + 4, w - 8, 6);
  } else if (p.kind === "crystal") {
    ctx.fillStyle = biome.accentColor;
    ctx.beginPath();
    ctx.moveTo(p.x, y);
    ctx.lineTo(x + w, p.y);
    ctx.lineTo(p.x, y + h);
    ctx.lineTo(x, p.y);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = p.kind === "canister" ? "#37474f" : "#6d4c41";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = biome.accentColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
  }
  ctx.restore();
}

export function drawComplexWireframeMap(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  selectedSector: number,
  highestUnlockedFloor: number,
) {
  ctx.save();
  ctx.fillStyle = "#03060c";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "#2962ff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10, 26);
  ctx.lineTo(75, 16);
  ctx.lineTo(135, 26);
  ctx.lineTo(220, 12);
  ctx.lineTo(295, 26);
  ctx.stroke();

  ctx.strokeRect(110, 16, 46, 16);
  ctx.strokeRect(120, 32, 34, 22);
  ctx.strokeRect(116, 54, 42, 22);
  ctx.strokeRect(94, 76, 86, 22);
  ctx.strokeRect(116, 98, 42, 22);
  ctx.strokeRect(110, 120, 54, 24);
  ctx.strokeRect(118, 144, 38, 22);
  ctx.strokeRect(98, 166, 78, 24);
  ctx.strokeRect(114, 190, 46, 22);
  ctx.strokeRect(102, 212, 70, 22);

  ctx.strokeStyle = "#ff2bd6";
  ctx.strokeRect(96, 234, 82, 30);
  for (let gx = 106; gx < 178; gx += 12) {
    ctx.beginPath();
    ctx.moveTo(gx, 234);
    ctx.lineTo(gx, 264);
    ctx.stroke();
  }

  const nodes = [
    { sector: 1, x: 133, y: 24, label: "S1 · F01–10" },
    { sector: 2, x: 137, y: 43, label: "S2 · F11–20" },
    { sector: 3, x: 137, y: 65, label: "S3 · F21–30" },
    { sector: 4, x: 137, y: 87, label: "S4 · F31–40" },
    { sector: 5, x: 137, y: 109, label: "S5 · F41–50" },
    { sector: 6, x: 137, y: 132, label: "S6 · F51–60" },
    { sector: 7, x: 137, y: 155, label: "S7 · F61–70" },
    { sector: 8, x: 137, y: 178, label: "S8 · F71–80" },
    { sector: 9, x: 137, y: 201, label: "S9 · F81–90" },
    { sector: 10, x: 137, y: 223, label: "S10 · F91–100" },
    { sector: 11, x: 137, y: 249, label: "S11 · F101+" },
  ];

  ctx.font = "bold 9px monospace";
  for (const n of nodes) {
    const unlocked = highestUnlockedFloor >= (n.sector - 1) * 10 + 1;
    const isSel = selectedSector === n.sector;
    ctx.fillStyle = isSel ? "#6ee7b7" : unlocked ? "#40c4ff" : "#455a64";
    ctx.fillRect(n.x - 4, n.y - 4, 8, 8);
    ctx.textAlign = n.sector % 2 === 1 ? "left" : "right";
    const textX = n.sector % 2 === 1 ? n.x + 14 : n.x - 14;
    ctx.fillText(n.label, textX, n.y + 3);
  }
  ctx.restore();
}

