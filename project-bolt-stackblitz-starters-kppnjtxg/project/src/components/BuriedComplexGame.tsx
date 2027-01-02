import { useEffect, useRef, useState } from "react";
import { deepSignalAudio } from "../lib/deep-signal-audio";
import { game, ui, GAME_VERSION } from "../config";
import { SLAM_RADIUS } from "../lib/boss-abilities-early";
import { drawFallingIcicle, drawIcicleShadows, isIcicleStrike } from "../lib/icicle-strike";
import { checkStatusMove } from "../lib/run-status";
import {
  SURVEYOR_SKINS,
  drawAbandonedLabIntroScene,
  drawComplexWireframeMap,
  drawExactBoss,
  drawExactEnemy,
  drawExactGoldCoin,
  drawExactSapphireGem,
  drawExactSurveyor,
  drawPixelBlocker,
  drawPixelProp,
  drawPixelatedRoomMap,
  drawPixelatedTrainingBackground,
  getSkinTheme,
} from "../lib/Pixel-skins";
import {
  ALL_GEAR_SLOTS,
  ASCENSION_MERGE_COUNT,
  BIOMES,
  CHARGE_FULL_MS,
  ENEMY_LORE_CODEX,
  FULL_ITEM_CATALOG,
  MAX_SLOT_UPGRADE_LEVEL,
  SIGNAL_TAPES_DB,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  advanceCutscene,
  acknowledgeBossLore,
  buyDiamondShopOffer,
  computePlayerMaxStats,
  continueOverdriveAfterEnding,
  bankVictory,
  createDeepSignalRun,
  descendToNextFloor,
  equipBestGearFromBank,
  equipFromBankToSlot,
  extractWithLoot,
  fuseEquippedWithVaultCopies,
  fuseGearStackInVault,
  getBaseCopiesEquivalent,
  getBossSpecForFloor,
  getEffectiveGearStats,
  getGearSellValue,
  getMultiSlotUpgradePlan,
  makeGearFromBlueprint,
  sellBankItemStack,
  sellFilteredBankItems,
  setSurveyorSkin,
  skipTrainingTutorial,
  startDeepSignalRun,
  stepDeepSignalRun,
  unequipAllSlotsToBank,
  unequipSlotToBank,
  upgradeEquippedSlotBulkWithGold,
  type BossSpec,
  type DeepSignalRun,
  type Enemy,
  type EnemyClassId,
  type GearItem,
  type GearRarity,
  type GearSlot,
  type PlayerInput,
  type RoomBlocker,
  type WeaponArchetype,
} from "../lib/deep-signal-engine";
import {
  VAULT_PAGE_SIZE,
  VAULT_TOTAL_PAGES,
  loadSurveyorProfile,
  resetSurveyorProfile,
  saveSurveyorProfile,
  takeSaveWarning,
  VAULT_FULL_MESSAGE,
  type SurveyorProfile,
} from "../lib/deep-signal-store";
import { drawSprite, hasSprite, spriteSourceHeight, spriteSourceWidth } from "../lib/sprite-art";

type KeyMap = Record<string, boolean>;

const SAVE_FAIL_TOAST_GAP_MS = 5000;
const FRAME_ERROR_TOAST_GAP_MS = 5000; // at most one "a frame failed" note every 5 seconds
// Only these screens may start a fresh run from the Armory (a live run would lose its haul).
const ARMORY_DEPLOY_STATUSES: DeepSignalRun["status"][] = ["title", "floor-clear", "defeated", "escaped"];
// Starting a fresh run from the Armory drops whatever the current run is carrying. After a floor clear the haul is
// still in the pack, so DEPLOY stays off until the player extracts or goes down (nothing is lost by accident).
const carriesHaul = (run: DeepSignalRun) => run.carriedGold > 0 || run.carriedDiamonds > 0 || run.carriedGear.length > 0 || run.carriedTapes.length > 0;
const armoryDeployBlocked = (run: DeepSignalRun) => !ARMORY_DEPLOY_STATUSES.includes(run.status) || (run.status === "floor-clear" && carriesHaul(run));

// Telegraph sizes for normal enemies (bosses use their own).
const PHASER_WARN_BASE_RADIUS = 16;
const PHASER_WARN_GROW = 6;
const FLYER_DIVE_WARN_RADIUS = 34; // same as the dive's hit radius in the engine
// Bottom-of-screen collection feed: how long a "+98 GOLD" note stays, how many show at once, how long the haul stays bright.
const FEED_SHOW_MS = 1800;
const FEED_MAX = 3;
const HAUL_BRIGHT_MS = 2600;
type FeedNote = { type: string; amount: number; label: string; color: string; fading: boolean };
const CHARGE_FULL_SECONDS_TEXT = (CHARGE_FULL_MS / 1000).toFixed(1);

const RARITY_STYLES: Record<GearRarity, { border: string; bg: string; text: string; hex: string }> = {
  Common: { border: "border-[#637870]", bg: "bg-[#141f1c]", text: "text-[#c4d6cf]", hex: "#9eb3ab" },
  Uncommon: { border: "border-[#54c496]", bg: "bg-[#11261f]", text: "text-[#79f2cc]", hex: "#6fe3c1" },
  Rare: { border: "border-[#57a6ff]", bg: "bg-[#112033]", text: "text-[#7cc0ff]", hex: "#63b3ff" },
  Epic: { border: "border-[#b87aff]", bg: "bg-[#201333]", text: "text-[#d4a8ff]", hex: "#b87aff" },
  Legendary: { border: "border-[#ffcf56]", bg: "bg-[#2b200e]", text: "text-[#ffe082]", hex: "#ffcf56" },
};

const SLOT_LABELS: Record<GearSlot, string> = {
  weapon: ui("slots.weapon", "WEAPON"),
  helmet: ui("slots.helmet", "HELMET"),
  chestplate: ui("slots.chestplate", "CHEST"),
  pants: ui("slots.pants", "PANTS"),
  shoes: ui("slots.shoes", "BOOTS"),
  necklace: ui("slots.necklace", "NECK"),
  ring: ui("slots.ring", "RING"),
};

function getWeaponPalette(rarity?: GearRarity, weaponType?: WeaponArchetype) {
  const type = weaponType ?? "Sword";
  if (type === "Executioner" || rarity === "Legendary") {
    return { blade: "#ffd84d", edge: "#fff7bd", hilt: "#b37412", gem: "#ff2e2e" };
  }
  if (type === "Plasma Cleaver" || rarity === "Epic") {
    return { blade: "#f238ff", edge: "#ffb8ff", hilt: "#4a1766", gem: "#ffffff" };
  }
  if (type === "Broadsword" || rarity === "Rare") {
    return { blade: "#6ef538", edge: "#d4ffb8", hilt: "#2e473b", gem: "#ffffff" };
  }
  if (type === "Rapier" || rarity === "Uncommon") {
    return { blade: "#4da6ff", edge: "#bfe3ff", hilt: "#d49b24", gem: "#e8f7ff" };
  }
  return { blade: "#c4ced4", edge: "#f5f9fa", hilt: "#c99426", gem: "#ffffff" };
}

// Pixel-art file names for each weapon type: gear-weapon-<name>.png, fx-streak-<name>.png, fx-spark-<name>.png
// in src/assets/sprites. A weapon without a type counts as a Sword.
const WEAPON_ART_NAMES: Record<WeaponArchetype, string> = {
  Sword: "sword",
  Rapier: "rapier",
  Broadsword: "broadsword",
  "Plasma Cleaver": "cleaver",
  Executioner: "executioner",
};

function weaponArtName(weaponType?: WeaponArchetype): string {
  return (weaponType && WEAPON_ART_NAMES[weaponType]) || "sword";
}

/** Picture name for a gear icon, e.g. "gear-weapon-rapier" or "gear-helmet-epic" (the file name without .png). */
function gearSpriteName(slot: GearSlot, rarity: GearRarity, weaponType?: WeaponArchetype): string {
  if (slot === "weapon") return `gear-weapon-${weaponArtName(weaponType)}`;
  return `gear-${slot}-${String(rarity).toLowerCase()}`;
}

export function PixelGearIcon({
  slot,
  rarity,
  weaponType,
  size = 28,
}: {
  slot: GearSlot;
  rarity: GearRarity;
  weaponType?: WeaponArchetype;
  size?: number;
}) {
  // New pixel-art icon: when its picture is loaded (and ?art=off is not set) we draw it on a small canvas.
  // Otherwise the old code-drawn icon below is used, exactly as before.
  const spriteName = gearSpriteName(slot, rarity, weaponType);
  const showSprite = hasSprite(spriteName);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Sharp screens have more real pixels per CSS pixel; draw at that size so the icon is not blurry.
  const pixelRatio = typeof window !== "undefined" ? Math.max(1, Math.round(window.devicePixelRatio || 1)) : 1;
  const canvasSize = size * pixelRatio;
  useEffect(() => {
    // Draws only when the icon, its size or the picture changes (no timer), so it stays cheap.
    const canvas = canvasRef.current;
    if (!showSprite || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvasSize, canvasSize);
    ctx.imageSmoothingEnabled = false; // keep the hard pixel edges
    // Fit the picture inside the square without stretching it: the longer side fills the square.
    const w = spriteSourceWidth(spriteName);
    const h = spriteSourceHeight(spriteName);
    if (w <= 0 || h <= 0) return;
    const scale = Math.min(canvasSize / w, canvasSize / h);
    const drawHeight = h * scale;
    // drawSprite places the picture's bottom edge on the given y, centred on x.
    drawSprite(ctx, spriteName, canvasSize / 2, (canvasSize + drawHeight) / 2, drawHeight);
  }, [showSprite, spriteName, canvasSize]);

  if (showSprite) {
    return (
      <canvas
        ref={canvasRef}
        width={canvasSize}
        height={canvasSize}
        style={{ width: size, height: size, imageRendering: "pixelated" }}
        className="shrink-0"
        aria-hidden="true"
      />
    );
  }

  const pal = getWeaponPalette(rarity, weaponType);
  const isHighTier = rarity === "Epic" || rarity === "Legendary";

  return (
    <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" className="shrink-0" aria-hidden="true">
      {isHighTier && <rect x="2" y="2" width="12" height="12" fill={pal.blade} fillOpacity="0.16" />}
      {slot === "weapon" && (
        <>
          {weaponType === "Rapier" ? (
            <>
              <rect x="12" y="2" width="2" height="2" fill={pal.edge} />
              <rect x="10" y="4" width="2" height="2" fill={pal.blade} />
              <rect x="8" y="6" width="2" height="2" fill={pal.blade} />
              <rect x="6" y="8" width="2" height="2" fill={pal.blade} />
              <rect x="3" y="8" width="5" height="2" fill="#f2c138" />
              <rect x="6" y="10" width="2" height="3" fill="#f2c138" />
              <rect x="2" y="12" width="3" height="3" fill={pal.hilt} />
            </>
          ) : weaponType === "Broadsword" ? (
            <>
              <rect x="10" y="2" width="4" height="4" fill={pal.edge} />
              <rect x="8" y="4" width="4" height="4" fill={pal.blade} />
              <rect x="6" y="6" width="4" height="4" fill={pal.blade} />
              <rect x="3" y="8" width="5" height="2" fill="#f5f9fa" />
              <rect x="6" y="10" width="2" height="4" fill="#f5f9fa" />
              <rect x="2" y="12" width="3" height="3" fill={pal.hilt} />
            </>
          ) : weaponType === "Plasma Cleaver" ? (
            <>
              <rect x="9" y="2" width="5" height="2" fill={pal.edge} />
              <rect x="7" y="4" width="6" height="3" fill={pal.blade} />
              <rect x="5" y="6" width="6" height="3" fill={pal.blade} />
              <rect x="4" y="8" width="4" height="2" fill="#4a1766" />
              <rect x="2" y="11" width="3" height="3" fill={pal.hilt} />
            </>
          ) : weaponType === "Executioner" ? (
            <>
              <rect x="10" y="1" width="5" height="5" fill={pal.blade} />
              <rect x="12" y="1" width="3" height="3" fill={pal.edge} />
              <rect x="8" y="4" width="4" height="4" fill={pal.blade} />
              <rect x="6" y="6" width="4" height="4" fill={pal.blade} />
              <rect x="3" y="8" width="6" height="2" fill="#ffd84d" />
              <rect x="5" y="9" width="2" height="2" fill="#ff2e2e" />
              <rect x="2" y="12" width="3" height="3" fill={pal.hilt} />
            </>
          ) : (
            <>
              <rect x="11" y="2" width="3" height="2" fill={pal.edge} />
              <rect x="9" y="4" width="3" height="2" fill={pal.blade} />
              <rect x="7" y="6" width="3" height="2" fill={pal.blade} />
              <rect x="5" y="8" width="3" height="2" fill={pal.blade} />
              <rect x="3" y="8" width="5" height="2" fill="#d9a226" />
              <rect x="6" y="10" width="2" height="4" fill="#d9a226" />
              <rect x="2" y="12" width="3" height="3" fill={pal.hilt} />
            </>
          )}
        </>
      )}
      {slot === "helmet" && (
        <>
          <rect x="4" y="2" width="8" height="2" fill={pal.blade} />
          <rect x="3" y="4" width="10" height="7" fill={pal.blade} />
          <rect x="5" y="3" width="6" height="1" fill={pal.edge} />
          <rect x="4" y="6" width="8" height="3" fill="#0d1715" />
          <rect x="5" y="7" width="6" height="1" fill={pal.edge} />
          <rect x="4" y="11" width="3" height="2" fill={pal.hilt} />
          <rect x="9" y="11" width="3" height="2" fill={pal.hilt} />
        </>
      )}
      {slot === "chestplate" && (
        <>
          <rect x="3" y="3" width="3" height="3" fill={pal.edge} />
          <rect x="10" y="3" width="3" height="3" fill={pal.edge} />
          <rect x="4" y="4" width="8" height="8" fill={pal.blade} />
          <rect x="6" y="3" width="4" height="2" fill="#0d1715" />
          <rect x="6" y="6" width="4" height="3" fill={pal.hilt} />
          <rect x="7" y="7" width="2" height="2" fill={pal.edge} />
          <rect x="5" y="12" width="6" height="2" fill={pal.hilt} />
        </>
      )}
      {slot === "pants" && (
        <>
          <rect x="4" y="2" width="8" height="3" fill={pal.hilt} />
          <rect x="4" y="5" width="3" height="9" fill={pal.blade} />
          <rect x="9" y="5" width="3" height="9" fill={pal.blade} />
          <rect x="4" y="8" width="3" height="2" fill={pal.edge} />
          <rect x="9" y="8" width="3" height="2" fill={pal.edge} />
        </>
      )}
      {slot === "shoes" && (
        <>
          <rect x="2" y="4" width="4" height="7" fill={pal.blade} />
          <rect x="2" y="9" width="6" height="3" fill={pal.blade} />
          <rect x="2" y="12" width="6" height="2" fill={pal.hilt} />
          <rect x="9" y="4" width="4" height="7" fill={pal.blade} />
          <rect x="9" y="9" width="6" height="3" fill={pal.blade} />
          <rect x="9" y="12" width="6" height="2" fill={pal.hilt} />
          <rect x="3" y="6" width="2" height="2" fill={pal.edge} />
          <rect x="10" y="6" width="2" height="2" fill={pal.edge} />
        </>
      )}
      {slot === "necklace" && (
        <>
          <rect x="5" y="2" width="6" height="1" fill="#d8e8e2" />
          <rect x="4" y="3" width="1" height="4" fill="#d8e8e2" />
          <rect x="11" y="3" width="1" height="4" fill="#d8e8e2" />
          <rect x="5" y="7" width="1" height="2" fill="#d8e8e2" />
          <rect x="10" y="7" width="1" height="2" fill="#d8e8e2" />
          <rect x="6" y="8" width="4" height="5" fill={pal.hilt} />
          <rect x="7" y="9" width="2" height="3" fill={pal.edge} />
        </>
      )}
      {slot === "ring" && (
        <>
          <rect x="6" y="2" width="4" height="3" fill={pal.edge} />
          <rect x="7" y="2" width="2" height="1" fill="#ffffff" />
          <rect x="4" y="5" width="8" height="2" fill={pal.blade} />
          <rect x="3" y="7" width="2" height="4" fill={pal.blade} />
          <rect x="11" y="7" width="2" height="4" fill={pal.blade} />
          <rect x="4" y="11" width="8" height="2" fill={pal.hilt} />
          <rect x="5" y="13" width="6" height="1" fill={pal.blade} />
        </>
      )}
    </svg>
  );
}
export function SurveyorPaperdollCanvas({
  skinId,
  equipped,
  previewItem,
  width = 112,
  height = 112,
}: {
  skinId: string;
  equipped: Partial<Record<GearSlot, GearItem>>;
  previewItem?: GearItem | null;
  width?: number;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lookRef = useRef<{ fx: number; fy: number }>({ fx: 1, fy: 0 });

  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = "#070c0a";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = "rgba(111, 227, 193, 0.08)";
        ctx.lineWidth = 1;
        for (let x = 0; x < canvas.width; x += 14) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, canvas.height);
          ctx.stroke();
        }
        for (let y = 0; y < canvas.height; y += 14) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(canvas.width, y);
          ctx.stroke();
        }

        ctx.fillStyle = "#162923";
        ctx.fillRect(Math.round(canvas.width / 2 - 26), Math.round(canvas.height * 0.8), 52, 8);
        ctx.fillStyle = "#6fe3c1";
        ctx.fillRect(Math.round(canvas.width / 2 - 24), Math.round(canvas.height * 0.8), 48, 2);

        drawExactSurveyor(ctx, {
          x: Math.round(canvas.width / 2),
          y: Math.round(canvas.height * 0.78),
          facing: lookRef.current.fx < 0 ? -1 : 1,
          walkPhase: now * 0.004,
          moving: false,
          skin: getSkinTheme(skinId),
          attackProgress: 0,
          isGuarding: false,
          invulnerableMs: 0,
          weaponArchetype: equipped.weapon?.weaponType,
          weaponRarity: equipped.weapon?.rarity,
          previewItem,
          scale: 1.85,
        });
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [skinId, equipped, previewItem]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const dx = e.clientX - (rect.left + rect.width / 2);
        const dy = e.clientY - (rect.top + rect.height / 2);
        const len = Math.max(1, Math.hypot(dx, dy));
        lookRef.current = { fx: dx / len, fy: (dy / len) * 0.45 };
      }}
      onMouseLeave={() => {
        lookRef.current = { fx: 1, fy: 0 };
      }}
      className="rounded-lg border border-[#2d4a40] bg-[#070c0a] shrink-0 cursor-crosshair"
      style={{ imageRendering: "pixelated" }}
    />
  );
}

export function EnemyMiniPreviewCanvas({ enemyKind }: { enemyKind: EnemyClassId }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = "#070c0a";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const dummyEnemy: Enemy = {
          id: 1,
          kind: enemyKind,
          weapon: "Sword",
          x: Math.round(canvas.width / 2),
          y: Math.round(canvas.height * 0.78),
          z: 0,
          health: 100,
          maxHealth: 100,
          speed: 0,
          damage: 10,
          flankAngle: 0,
          windupMs: 0,
          maxWindupMs: 400,
          abilityCooldownMs: 0,
          specialWindupMs: 0,
          maxSpecialWindupMs: 400,
          specialType: "none",
          aimTargetX: 0,
          aimTargetY: 0,
          diveStartX: 0,
          diveStartY: 0,
          attackCooldownMs: 0,
          stunMs: 0,
          hitFlashMs: 0,
          facingX: -1,
          facingY: 0,
          strafeSign: 1,
          stolenGold: 0,
          stolenDiamonds: 0,
          stealEscapeTimerMs: 0,
          groundedVulnerableMs: 0,
          perchX: 0,
          perchY: 0,
          spawnTimerMs: 0,
          barrageRemainingMs: 0,
          barrageShotTimerMs: 0,
          fuseMs: 5000,
          burrowed: false,
          chargeDirX: -1,
          chargeDirY: 0,
        };

        drawExactEnemy(ctx, dummyEnemy, now, 1.9);
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [enemyKind]);

  return (
    <canvas
      ref={canvasRef}
      width={104}
      height={104}
      className="rounded-lg border border-[#2d4a40] bg-[#070c0a] shrink-0"
      style={{ imageRendering: "pixelated" }}
    />
  );
}

export function BossMiniPreviewCanvas({ bossSpec }: { bossSpec: BossSpec }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = "#070c0a";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = "rgba(255,255,255,0.05)";
        ctx.lineWidth = 1;
        for (let x = 0; x < canvas.width; x += 16) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, canvas.height);
          ctx.stroke();
        }
        for (let y = 0; y < canvas.height; y += 16) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(canvas.width, y);
          ctx.stroke();
        }

        drawExactBoss(ctx, {
          boss: bossSpec,
          x: canvas.width / 2,
          y: canvas.height * 0.82,
          facing: -1,
          nowMs: now,
          scale: 1.55,
        });
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [bossSpec]);

  return (
    <canvas
      ref={canvasRef}
      width={104}
      height={104}
      className="rounded-lg border border-[#2d4a40] bg-[#070c0a] shrink-0"
      style={{ imageRendering: "pixelated" }}
    />
  );
}

function drawSpeechBubble(ctx: CanvasRenderingContext2D, text: string, targetX: number, targetY: number, alpha = 1) {
  if (!text || alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.font = "bold 9px monospace";

  const maxLineW = 240;
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxLineW && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const boxW = Math.min(258, Math.max(130, ...lines.map((l) => ctx.measureText(l).width + 18)));
  const boxH = lines.length * 12 + 12;
  const bx = Math.max(16, Math.min(WORLD_WIDTH - boxW - 16, Math.round(targetX - boxW / 2)));
  const by = Math.max(44, Math.round(targetY - boxH - 44));

  ctx.fillStyle = "#f4f8f7";
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeStyle = "#0b1411";
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, boxW, boxH);

  // Pointer triangle
  ctx.fillStyle = "#f4f8f7";
  ctx.beginPath();
  ctx.moveTo(targetX - 5, by + boxH);
  ctx.lineTo(targetX + 5, by + boxH);
  ctx.lineTo(targetX, by + boxH + 7);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#0b1411";
  ctx.textAlign = "center";
  lines.forEach((line, idx) => {
    ctx.fillText(line, bx + boxW / 2, by + 13 + idx * 12);
  });
  ctx.restore();
}

function render25DScene(
  ctx: CanvasRenderingContext2D,
  state: DeepSignalRun,
  nowMs: number,
  cutsceneProgress: number,
) {
  const biome = state.currentRoom.biome;
  const skin = getSkinTheme(state.profile.activeSkin);
  ctx.imageSmoothingEnabled = false;

  ctx.save();
  if (state.shakeMs > 0) {
    const mag = Math.min(7, state.shakeMs * 0.03);
    ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
  }

  if (state.status === "title") {
    drawAbandonedLabIntroScene(ctx, WORLD_WIDTH, WORLD_HEIGHT, 0.35 + Math.sin(nowMs * 0.0005) * 0.1, skin, nowMs);
    ctx.restore();
    return;
  }

  if (state.status === "entering-cave") {
    drawAbandonedLabIntroScene(ctx, WORLD_WIDTH, WORLD_HEIGHT, cutsceneProgress, skin, nowMs);
    ctx.restore();
    return;
  }

  if (state.status === "training") {
    drawPixelatedTrainingBackground(ctx, WORLD_WIDTH, WORLD_HEIGHT, state.doorOpenProgress, nowMs);
  } else {
    drawPixelatedRoomMap(ctx, WORLD_WIDTH, WORLD_HEIGHT, biome, state.roomCleared, state.doorSlamFlashMs, nowMs);
  }

  if (state.currentRoom.rareChest) {
    const ch = state.currentRoom.rareChest;
    const col = RARITY_STYLES[ch.rarity].hex;
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillRect(ch.x - 13, ch.y + 6, 26, 7);
    ctx.fillStyle = ch.opened ? "#3b4743" : col;
    ctx.fillRect(ch.x - 12, ch.y - 10, 24, 18);
    ctx.fillStyle = "#111917";
    ctx.fillRect(ch.x - 12, ch.y - 3, 24, 3);
    if (!ch.opened) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(ch.x - 2, ch.y - 5, 4, 6);
      if (Math.hypot(state.player.x - ch.x, state.player.y - ch.y) < 38) {
        ctx.font = "bold 10px monospace";
        ctx.textAlign = "center";
        ctx.fillText("[E] OPEN", ch.x, ch.y - 16);
        ctx.textAlign = "left";
      }
    }
  }

  for (const prop of state.currentRoom.props) {
    drawPixelProp(ctx, prop, biome);
  }

  const hoverBob = Math.sin(nowMs * 0.008) * 2;
  const coinSpinPhase = Math.floor(nowMs / 170) % 2;
  for (const pk of state.pickups) {
    const px = Math.round(pk.x);
    const py = Math.round(pk.y - pk.z + hoverBob);
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.fillRect(px - 6, Math.round(pk.y + 9), 12, 3);

    if (pk.goldAmount) {
      drawExactGoldCoin(ctx, px, py + 6, coinSpinPhase, 1.15);
    } else if (pk.diamondAmount) {
      drawExactSapphireGem(ctx, px, py + 6, 1.15);
    } else if (pk.tapeId) {
      ctx.fillStyle = "#ffcf56";
      ctx.fillRect(px - 7, py - 5, 14, 10);
      ctx.fillStyle = "#1b2421";
      ctx.fillRect(px - 4, py - 2, 3, 3);
      ctx.fillRect(px + 1, py - 2, 3, 3);
    } else if (pk.item) {
      const col = RARITY_STYLES[pk.item.rarity].hex;
      ctx.fillStyle = col;
      ctx.fillRect(px - 7, py - 7, 14, 14);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1;
      ctx.strokeRect(px - 6.5, py - 6.5, 13, 13);
    }
  }

  // Icicle shadows sit on the floor, under enemies and the player.
  drawIcicleShadows(ctx, state.projectiles);

  type DepthEntity =
    | { kind: "blocker"; ySort: number; blocker: RoomBlocker }
    | { kind: "enemy"; ySort: number; enemy: Enemy }
    | { kind: "player"; ySort: number };

  const depthList: DepthEntity[] = [
    ...state.currentRoom.blockers.map((b) => ({ kind: "blocker" as const, ySort: b.y + b.height, blocker: b })),
    ...state.enemies.filter((e) => e.health > 0 && !e.burrowed).map((e) => ({ kind: "enemy" as const, ySort: e.y, enemy: e })),
    { kind: "player" as const, ySort: state.player.y },
  ];
  depthList.sort((a, b) => a.ySort - b.ySort);

  for (const entry of depthList) {
    if (entry.kind === "blocker") {
      drawPixelBlocker(ctx, entry.blocker, biome);
    } else if (entry.kind === "enemy") {
      if (entry.enemy.kind === "boss" && entry.enemy.bossSpec) {
        const boss = entry.enemy;
        if (boss.specialWindupMs > 0 && (boss.specialType === "slam" || boss.specialType === "phase-blink")) {
          // Warning before a boss special: slam = ring where it will hit, blink = pulsing circle.
          const warnProg = 1 - boss.specialWindupMs / Math.max(1, boss.maxSpecialWindupMs);
          ctx.save();
          if (boss.specialType === "slam") {
            ctx.strokeStyle = "#ffcf56";
            ctx.globalAlpha = 0.35 + 0.5 * warnProg;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(boss.x, boss.y, SLAM_RADIUS, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = "#ffcf56";
            ctx.globalAlpha = 0.12 * warnProg;
            ctx.fill();
          } else {
            ctx.strokeStyle = "#b388ff";
            ctx.globalAlpha = 0.5 + 0.4 * Math.sin(nowMs * 0.03);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(boss.x, boss.y, 26 + 10 * warnProg, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }
        const atkProg = entry.enemy.windupMs > 0 ? 1 - entry.enemy.windupMs / Math.max(1, entry.enemy.maxWindupMs) : 0;
        drawExactBoss(ctx, {
          boss: entry.enemy.bossSpec,
          x: entry.enemy.x,
          y: entry.enemy.y,
          facing: entry.enemy.facingX < 0 ? -1 : 1,
          nowMs,
          hitFlashMs: entry.enemy.hitFlashMs,
          attackProgress: atkProg,
          scale: state.status === "boss-intro" ? 1.45 : 1.15,
        });
      } else {
        const mob = entry.enemy;
        if (mob.kind === "phaser" && mob.specialWindupMs > 0 && mob.specialType === "phase-blink") {
          // Smaller version of the boss blink warning: a pulsing circle around the phaser.
          const mobWarnProg = 1 - mob.specialWindupMs / Math.max(1, mob.maxSpecialWindupMs);
          ctx.save();
          ctx.strokeStyle = "#b388ff";
          ctx.globalAlpha = 0.5 + 0.4 * Math.sin(nowMs * 0.03);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(mob.x, mob.y, PHASER_WARN_BASE_RADIUS + PHASER_WARN_GROW * mobWarnProg, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (mob.kind === "flyer" && mob.specialWindupMs > 0) {
          // Dive warning: a ring on the ground where the flyer will land, filling in as it nears.
          const diveProg = 1 - mob.specialWindupMs / Math.max(1, mob.maxSpecialWindupMs);
          ctx.save();
          ctx.strokeStyle = "#63d2ff";
          ctx.globalAlpha = 0.35 + 0.5 * diveProg;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(mob.aimTargetX, mob.aimTargetY, FLYER_DIVE_WARN_RADIUS, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#63d2ff";
          ctx.globalAlpha = 0.14 * diveProg;
          ctx.fill();
          ctx.restore();
        }
        drawExactEnemy(ctx, mob, nowMs);
      }
    } else {
      const moving = Math.hypot(state.player.vx, state.player.vy) > 10;
      const chargeRatio = state.player.chargeHoldMs / CHARGE_FULL_MS;
      drawExactSurveyor(ctx, {
        x: state.player.x,
        y: state.player.y,
        facing: state.player.facingX < 0 ? -1 : 1,
        walkPhase: moving ? nowMs * 0.015 : 0,
        moving,
        skin,
        attackProgress: state.player.attackMs > 0 ? 1 - state.player.attackMs / 210 : 0,
        chargeRatio,
        isGuarding: state.player.guarding,
        invulnerableMs: state.player.invulnerableMs,
        weaponArchetype: state.equippedGear.weapon?.weaponType,
        weaponRarity: state.equippedGear.weapon?.rarity,
      });

      const swingArt = weaponArtName(state.equippedGear.weapon?.weaponType);
      if (state.player.attackMs > 0 && hasSprite(`fx-streak-${swingArt}`)) {
        // New pixel-art swing: the crescent streak picture for this weapon type, turned to face where the
        // player faces. (If the picture is missing, the plain arc below is drawn instead.)
        const charged = state.player.lastSwingCharged;
        const ang = Math.atan2(state.player.facingY, state.player.facingX);
        const reach = charged ? 46 : 34; // same reach as the old arc
        const lifeLeft = state.player.attackMs / 210; // 1 at the start of the swing, 0 at the end
        const progress = 1 - lifeLeft;
        const streakName = `fx-streak-${swingArt}`;
        // The streak is about 1.6x the reach tall, so a charged swing is 46/34 = about 1.35x bigger.
        const streakHeight = reach * 1.6;
        const streakWidth =
          (spriteSourceWidth(streakName) * streakHeight) / Math.max(1, spriteSourceHeight(streakName));
        ctx.save();
        ctx.imageSmoothingEnabled = false; // keep the hard pixel edges
        // Move to the player's middle and turn so that +x points the way the player faces.
        ctx.translate(state.player.x, state.player.y - 2);
        ctx.rotate(ang);
        // Facing left, the turn above draws the picture upside down; mirror it back so the bright edge stays on top.
        if (Math.cos(ang) < 0) ctx.scale(1, -1);
        ctx.globalAlpha = lifeLeft; // fade out over the swing
        if (charged) {
          // Gold cue for a charged swing: a thin gold arc hugging the outside of the streak.
          ctx.strokeStyle = "#ffcf56";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, reach + 4, -1.2, 1.2);
          ctx.stroke();
        }
        // The picture is a crescent that bulges to the RIGHT, so after the turn the bulge points away from the
        // player. Its right edge sits just past the reach; it is centred up and down on the player.
        drawSprite(ctx, streakName, reach + 3 - streakWidth / 2, streakHeight / 2, streakHeight);
        // A short spark flash at the tip of the swing, around 60% of the way through.
        if (progress >= 0.5 && progress <= 0.75) {
          ctx.globalAlpha = 1;
          const sparkHeight = charged ? 18 : 14;
          drawSprite(ctx, `fx-spark-${swingArt}`, reach + 6, sparkHeight / 2, sparkHeight);
        }
        ctx.restore();
      } else if (state.player.attackMs > 0) {
        const ang = Math.atan2(state.player.facingY, state.player.facingX);
        ctx.save();
        ctx.strokeStyle = state.player.lastSwingCharged ? "#ffcf56" : "#6fe3c1";
        ctx.lineWidth = state.player.lastSwingCharged ? 5 : 3;
        ctx.beginPath();
        ctx.arc(
          state.player.x,
          state.player.y - 2,
          state.player.lastSwingCharged ? 46 : 34,
          ang - (state.player.lastSwingCharged ? 1.2 : 0.85),
          ang + (state.player.lastSwingCharged ? 1.2 : 0.85),
        );
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  if (state.status === "boss-dying" && state.dyingBoss) {
    drawExactBoss(ctx, {
      boss: state.dyingBoss.spec,
      x: state.dyingBoss.x,
      y: state.dyingBoss.y,
      facing: state.dyingBoss.facing,
      nowMs,
      scale: 1.2,
      dissolveProgress: state.dyingBoss.progress,
    });
  }

  if (state.status === "training" && state.dummySpeech) {
    const dummy = state.enemies.find((e) => e.kind === "dummy");
    const bx = dummy ? dummy.x : 465;
    const by = dummy ? dummy.y : WORLD_HEIGHT / 2;
    const alpha = state.dummyGone ? Math.min(1, state.dummySpeechFadeMs / 900) : 1;
    drawSpeechBubble(ctx, state.dummySpeech, bx, by, alpha);
  }

  for (const proj of state.projectiles) {
    if (isIcicleStrike(proj)) {
      drawFallingIcicle(ctx, proj);
    } else if (proj.isArrow) {
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.save();
      ctx.translate(proj.x, proj.y);
      ctx.rotate(ang);
      ctx.fillStyle = "#144d17";
      ctx.fillRect(-8, -2, 16, 4);
      ctx.fillStyle = proj.color;
      ctx.fillRect(-7, -1, 14, 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(4, -2, 4, 4);
      ctx.restore();
    } else {
      ctx.fillStyle = proj.color;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.explosive ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.explosive ? 3 : 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const pt of state.particles) {
    const alpha = Math.max(0, Math.min(1, pt.lifeMs / Math.max(1, pt.maxLifeMs)));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y - pt.z), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  ctx.font = "bold 10px monospace";
  ctx.textAlign = "center";
  for (const pop of state.combatPopups) {
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillText(pop.text, Math.round(pop.x) + 1, Math.round(pop.y) + 1);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y));
  }

  ctx.restore();
}
function ComplexMapCanvas({
  selectedSector,
  highestUnlockedFloor,
}: {
  selectedSector: number;
  highestUnlockedFloor: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    drawComplexWireframeMap(ctx, canvas.width, canvas.height, selectedSector, highestUnlockedFloor);
  }, [selectedSector, highestUnlockedFloor]);

  return (
    <canvas
      ref={canvasRef}
      width={305}
      height={272}
      className="rounded-lg border border-[#1d3f7a] bg-[#03060c] shrink-0 mx-auto"
      style={{ imageRendering: "pixelated" }}
    />
  );
}

function TypewriterText({ text, speedMs = 16 }: { text: string; speedMs?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    setShown(0);
    const id = window.setInterval(() => {
      setShown((prev) => {
        if (prev >= text.length) {
          window.clearInterval(id);
          return text.length;
        }
        return prev + 2;
      });
    }, speedMs);
    return () => window.clearInterval(id);
  }, [text, speedMs]);

  return <span>{text.slice(0, shown)}</span>;
}

export function BuriedComplexGame({ onBackToArcade }: { onBackToArcade: () => void }) {
  const [runState, setRunState] = useState<DeepSignalRun>(() => {
    const profile = loadSurveyorProfile();
    const highestLink = Math.max(1, ...profile.unlockedSignalLinks);
    return createDeepSignalRun(profile, highestLink, "title");
  });
  const [isMuted, setIsMuted] = useState<boolean>(() => deepSignalAudio.isMuted());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  // The whole game (top bar, HUD, canvas, menus) is laid out once at a fixed 1024 px wide design and then
  // enlarged as one piece to fit the window, like zooming a picture. Nothing is rearranged, so every font,
  // bar and button keeps the same proportions at any size. It never shrinks below the normal size.
  const [uiZoom, setUiZoom] = useState<number>(1);
  useEffect(() => {
    const DESIGN_WIDTH = 1024;
    const DESIGN_HEIGHT = 700; // top bar + HUD rows + the 9:5 canvas at 1024 wide
    const fit = () => {
      const k = Math.min((window.innerWidth - 20) / DESIGN_WIDTH, (window.innerHeight - 20) / DESIGN_HEIGHT);
      setUiZoom(Math.max(1, Math.round(k * 100) / 100));
    };
    fit();
    window.addEventListener("resize", fit);
    document.addEventListener("fullscreenchange", fit);
    return () => {
      window.removeEventListener("resize", fit);
      document.removeEventListener("fullscreenchange", fit);
    };
  }, []);
  const [confirmWipe, setConfirmWipe] = useState<boolean>(false);
  const [showArmory, setShowArmory] = useState<boolean>(false);
  const [armoryTab, setArmoryTab] = useState<"vault" | "fusion" | "book">("vault");
  const [bookChapter, setBookChapter] = useState<"map" | "index" | "suits" | "enemies" | "bosses">("map");
  const [selectedIndexBaseKey, setSelectedIndexBaseKey] = useState<string>(FULL_ITEM_CATALOG[0]!.baseKey);
  const [selectedEnemyCodexId, setSelectedEnemyCodexId] = useState<EnemyClassId>("stalker");
  const [selectedBossFloor, setSelectedBossFloor] = useState<number>(10);
  const [previewSuitId, setPreviewSuitId] = useState<string>(() => loadSurveyorProfile().activeSkin);
  const [vaultPage, setVaultPage] = useState<number>(0);
  const [vaultSellRarity, setVaultSellRarity] = useState<GearRarity | "all">("all");
  const [upgradeQty, setUpgradeQty] = useState<number | "MAX">(1);
  const [selectedVaultItemId, setSelectedVaultItemId] = useState<string | null>(null);
  const [indexSlotFilter, setIndexSlotFilter] = useState<GearSlot | "all">("all");
  const [caveCutsceneProgress, setCaveCutsceneProgress] = useState<number>(0);
  const [selectedStartFloor, setSelectedStartFloor] = useState<number>(() => {
    const profile = loadSurveyorProfile();
    return Math.max(1, ...profile.unlockedSignalLinks);
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // The two "sell many" buttons need two taps: the first tap arms the button for 3 seconds (it changes
  // to "TAP AGAIN TO SELL"), a second tap inside that time sells. SELL 1 stays a single tap.
  const [sellArmed, setSellArmed] = useState<string | null>(null);
  const sellArmTimerRef = useRef<number | null>(null);
  const needsSecondTap = (which: string): boolean => {
    if (sellArmTimerRef.current !== null) window.clearTimeout(sellArmTimerRef.current);
    if (sellArmed === which) {
      sellArmTimerRef.current = null;
      setSellArmed(null);
      return false;
    }
    setSellArmed(which);
    sellArmTimerRef.current = window.setTimeout(() => setSellArmed(null), 3000);
    return true;
  };
  const [touchMode, setTouchMode] = useState<boolean>(() =>
    typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0),
  );
  const [stickKnob, setStickKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchStickRef = useRef<{ active: boolean; id: number | null; cx: number; cy: number; mx: number; my: number }>({
    active: false,
    id: null,
    cx: 0,
    cy: 0,
    mx: 0,
    my: 0,
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<KeyMap>({});
  const mouseLookRef = useRef<{ x: number; y: number; active: boolean }>({ x: 1, y: 0, active: false });
  const runStateRef = useRef<DeepSignalRun>(runState);
  checkStatusMove(runStateRef.current.status, runState.status); // console note only, changes nothing
  runStateRef.current = runState;

  const showToast = (msg: string, ms = 2400) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), ms);
  };

  // If the saved game could not be read when the page loaded, say so once (a copy of it was kept).
  useEffect(() => {
    const warning = takeSaveWarning();
    if (warning) showToast(warning, 9000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Collection feed (bottom of the game screen) ----
  // Small notes like "+98 GOLD" that fade away, and a haul line that dims when nothing changes. They float over the
  // game (position: absolute), so they never change the layout: the screen cannot jump when they appear or vanish.
  const [feed, setFeed] = useState<FeedNote[]>([]);
  const [haulBright, setHaulBright] = useState(false);
  const feedPrevRef = useRef<{ gold: number; gems: number; gear: number } | null>(null);
  const feedTimersRef = useRef<Record<string, number[]>>({});
  const haulTimerRef = useRef<number | undefined>(undefined);
  const haulGearCount = runState.carriedGear.reduce((a, b) => a + b.count, 0);
  const pushFeedNote = (type: string, amount: number, label: string, color: string) => {
    // One running note per kind: a shower of coins becomes one "+120 GOLD" that counts up, not ten flickering lines.
    setFeed((cur) => {
      const same = cur.find((f) => f.type === type);
      if (same) return cur.map((f) => (f.type === type ? { ...f, amount: f.amount + amount, fading: false } : f));
      return [...cur.slice(-(FEED_MAX - 1)), { type, amount, label, color, fading: false }];
    });
    (feedTimersRef.current[type] ?? []).forEach((t) => window.clearTimeout(t));
    feedTimersRef.current[type] = [
      window.setTimeout(() => setFeed((cur) => cur.map((f) => (f.type === type ? { ...f, fading: true } : f))), FEED_SHOW_MS),
      window.setTimeout(() => setFeed((cur) => cur.filter((f) => f.type !== type)), FEED_SHOW_MS + 600),
    ];
  };
  useEffect(() => {
    const prev = feedPrevRef.current;
    feedPrevRef.current = { gold: runState.carriedGold, gems: runState.carriedDiamonds, gear: haulGearCount };
    if (!prev) return;
    if (runState.carriedGold > prev.gold) pushFeedNote("gold", runState.carriedGold - prev.gold, "GOLD", "#ffcf4d");
    if (runState.carriedDiamonds > prev.gems) pushFeedNote("gem", runState.carriedDiamonds - prev.gems, "GEM", "#5ec8ff");
    if (haulGearCount > prev.gear) pushFeedNote("gear", haulGearCount - prev.gear, "GEAR", "#e6f5ee");
    if (runState.carriedGold !== prev.gold || runState.carriedDiamonds !== prev.gems || haulGearCount !== prev.gear) {
      setHaulBright(true);
      window.clearTimeout(haulTimerRef.current);
      haulTimerRef.current = window.setTimeout(() => setHaulBright(false), HAUL_BRIGHT_MS);
    }
  }, [runState.carriedGold, runState.carriedDiamonds, haulGearCount]);

  // Saves the profile and warns (at most once per SAVE_FAIL_TOAST_GAP_MS) when the browser refused to store it.
  const lastSaveFailToastRef = useRef(0);
  const saveProfileOrWarn = (profile: SurveyorProfile) => {
    if (saveSurveyorProfile(profile)) return;
    const now = Date.now();
    if (now - lastSaveFailToastRef.current < SAVE_FAIL_TOAST_GAP_MS) return;
    lastSaveFailToastRef.current = now;
    showToast("SAVE FAILED — your progress may not be kept");
  };

  useEffect(() => {
    return () => {
      deepSignalAudio.updateMusicState("off", "outer-bunker");
    };
  }, []);

  useEffect(() => {
    const biomeId = runState.currentRoom.biome.id;
    if (runState.status === "title" || runState.status === "entering-cave") {
      deepSignalAudio.updateMusicState("menu", biomeId);
    } else if (runState.status === "playing" || runState.status === "training") {
      const hasBoss = runState.enemies.some((e) => e.kind === "boss" && e.health > 0);
      const hasEnemies = runState.enemies.some((e) => e.health > 0);
      deepSignalAudio.updateMusicState(hasBoss ? "boss" : hasEnemies ? "combat" : "explore", biomeId);
    } else {
      deepSignalAudio.updateMusicState("menu", biomeId);
    }
  }, [runState.status, runState.currentRoom.biome.id, runState.roomCleared]);

  const prevHitSeq = useRef(0);
  const prevKillSeq = useRef(0);
  const prevPickupSeq = useRef(0);
  const prevBossTs = useRef(0);

  useEffect(() => {
    if (runState.lastHitSound && runState.lastHitSound.seq !== prevHitSeq.current) {
      prevHitSeq.current = runState.lastHitSound.seq;
      deepSignalAudio.playCombatHit(runState.lastHitSound.kind);
    }
    if (runState.lastKillSound && runState.lastKillSound.seq !== prevKillSeq.current) {
      prevKillSeq.current = runState.lastKillSound.seq;
      deepSignalAudio.playEnemyKill(runState.lastKillSound.isBoss);
    }
    if (runState.lastPickupSound && runState.lastPickupSound.seq !== prevPickupSeq.current) {
      prevPickupSeq.current = runState.lastPickupSound.seq;
      deepSignalAudio.playPickup(runState.lastPickupSound.kind);
    }
    if (runState.lastBossEvent && runState.lastBossEvent.timestamp !== prevBossTs.current) {
      prevBossTs.current = runState.lastBossEvent.timestamp;
      deepSignalAudio.triggerCorruptedBossCheckpoint();
      setSelectedStartFloor(runState.lastBossEvent.unlockedLink);
      showToast(runState.lastBossEvent.subtitle);
    }
  }, [runState.lastHitSound, runState.lastKillSound, runState.lastPickupSound, runState.lastBossEvent]);

  useEffect(() => {
    if (runState.status !== "entering-cave") {
      setCaveCutsceneProgress(0);
      return;
    }
    const pct = Math.max(0, Math.min(1, 1 - runState.cutsceneTimerMs / 4200));
    setCaveCutsceneProgress(pct);
  }, [runState.status, runState.cutsceneTimerMs]);


  // Q or I/Tab closes/toggles the Armory & Field Book without exiting browser fullscreen!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === "Tab" || code === "KeyI") {
        e.preventDefault();
        if (e.repeat) return; // holding the key must not flip the Armory open and shut again and again
        setShowArmory((prev) => !prev);
        return;
      }
      if (code === "KeyQ") {
        setShowArmory((prev) => (prev ? false : prev));
        return;
      }
      keysRef.current[code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    // Letting go of the mouse OUTSIDE the game canvas must still end the attack / guard.
    const onWindowMouseUp = (e: MouseEvent) => {
      if (e.button === 0) keysRef.current["MouseLeft"] = false;
      if (e.button === 2) keysRef.current["MouseRight"] = false;
    };

    // Alt-tab swallows the key-up / mouse-up events, so let go of everything when the page loses focus.
    const releaseAllInputs = () => {
      for (const k of Object.keys(keysRef.current)) keysRef.current[k] = false;
      mouseLookRef.current = { ...mouseLookRef.current, active: false };
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") releaseAllInputs();
    };

    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("mouseup", onWindowMouseUp);
    window.addEventListener("blur", releaseAllInputs);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mouseup", onWindowMouseUp);
      window.removeEventListener("blur", releaseAllInputs);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFsChange);
    };
  }, []);

  useEffect(() => {
    let lastTime = performance.now();
    let rafId = 0;

    const runFrame = (now: number) => {
      const dt = Math.min(50, now - lastTime);
      lastTime = now;

      const keys = keysRef.current;
      const kbX = (keys["KeyD"] || keys["ArrowRight"] ? 1 : 0) - (keys["KeyA"] || keys["ArrowLeft"] ? 1 : 0);
      const kbY = (keys["KeyS"] || keys["ArrowDown"] ? 1 : 0) - (keys["KeyW"] || keys["ArrowUp"] ? 1 : 0);
      const stick = touchStickRef.current;
      const moveX = stick.active ? stick.mx : kbX;
      const moveY = stick.active ? stick.my : kbY;

      let lookX = mouseLookRef.current.active ? mouseLookRef.current.x : moveX;
      let lookY = mouseLookRef.current.active ? mouseLookRef.current.y : moveY;
      if (stick.active && Math.hypot(stick.mx, stick.my) > 0.15) {
        lookX = stick.mx;
        lookY = stick.my;
      }

      const input: PlayerInput = {
        moveX,
        moveY,
        lookX,
        lookY,
        attack: Boolean(keys["KeyJ"] || keys["MouseLeft"]),
        guard: Boolean(keys["KeyK"] || keys["ShiftLeft"] || keys["ShiftRight"] || keys["MouseRight"]),
        dodge: Boolean(keys["Space"]),
        interact: Boolean(keys["KeyE"]),
      };
      const curSt = runStateRef.current.status;
      if (!showArmory && (curSt === "entering-cave" || curSt === "boss-intro" || curSt === "boss-dying")) {
        setRunState((prev) => advanceCutscene(prev, dt));
      }

      if (!showArmory && (runStateRef.current.status === "playing" || runStateRef.current.status === "training")) {
        if (input.attack && !runStateRef.current.attackWasDown && runStateRef.current.player.attackCooldownMs <= 0) {
          deepSignalAudio.playWeaponSwing(runStateRef.current.equippedGear.weapon?.weaponType);
        }
        setRunState((prev) => {
          const next = stepDeepSignalRun(prev, input, dt);
          if (next.status === "defeated" && prev.status !== "defeated") {
            saveProfileOrWarn(next.profile);
          }
          return next;
        });
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        render25DScene(ctx, runStateRef.current, now, caveCutsceneProgress);
      }
    };

    // Safety net: one frame that fails must never stop the game for good. The next frame is always
    // scheduled (finally), the error goes to the console, and the player sees a short note at most
    // once every FRAME_ERROR_TOAST_GAP_MS.
    let lastFrameErrorToastAt = -Infinity;
    const frame = (now: number) => {
      try {
        runFrame(now);
      } catch (error) {
        console.error("[frame] one frame failed, the game keeps running", error);
        if (now - lastFrameErrorToastAt > FRAME_ERROR_TOAST_GAP_MS) {
          lastFrameErrorToastAt = now;
          showToast("SOMETHING WENT WRONG. THE GAME KEEPS RUNNING.");
        }
      } finally {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [showArmory, caveCutsceneProgress]);

  const updateProfile = (nextProfile: SurveyorProfile) => {
    saveProfileOrWarn(nextProfile);
    setRunState((prev) => {
      const refreshed = computePlayerMaxStats(
        prev.player.level,
        prev.player.stats,
        nextProfile.equippedGear,
        nextProfile.slotUpgradeLevels,
        nextProfile.activeSkin,
      );
      return {
        ...prev,
        profile: nextProfile,
        equippedGear: { ...nextProfile.equippedGear },
        player: {
          ...prev.player,
          maxHealth: refreshed.maxHealth,
          health: Math.min(refreshed.maxHealth, prev.player.health),
          maxStamina: refreshed.maxStamina,
          stamina: Math.min(refreshed.maxStamina, prev.player.stamina),
        },
      };
    });
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = WORLD_WIDTH / rect.width;
    const scaleY = WORLD_HEIGHT / rect.height;
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;
    mouseLookRef.current = {
      x: cx - runState.player.x,
      y: cy - runState.player.y,
      active: true,
    };
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    handleCanvasMouseMove(e);
    if (e.button === 0) keysRef.current["MouseLeft"] = true;
    if (e.button === 2) keysRef.current["MouseRight"] = true;
  };

  const handleCanvasMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 0) keysRef.current["MouseLeft"] = false;
    if (e.button === 2) keysRef.current["MouseRight"] = false;
  };

  const computedStats = computePlayerMaxStats(
    runState.player.level,
    runState.player.stats,
    runState.equippedGear,
    runState.profile.slotUpgradeLevels,
    runState.profile.activeSkin,
  );

  const activeBoss = runState.enemies.find((e) => e.kind === "boss" && e.health > 0) ?? null;

  const selectedVaultItem =
    runState.profile.bankedGear.find((g) => g.id === selectedVaultItemId) ??
    runState.profile.bankedGear.at(0) ??
    null;

  const pageItems = runState.profile.bankedGear.slice(
    vaultPage * VAULT_PAGE_SIZE,
    (vaultPage + 1) * VAULT_PAGE_SIZE,
  );

  const filteredCatalog =
    indexSlotFilter === "all"
      ? FULL_ITEM_CATALOG
      : FULL_ITEM_CATALOG.filter((bp) => bp.slot === indexSlotFilter);

  const floorNum = runState.status === "training" ? 0 : runState.roomIndex + 1;
  const hpPct = Math.max(0, Math.min(100, (runState.player.health / Math.max(1, runState.player.maxHealth)) * 100));
  const staPct = Math.max(0, Math.min(100, (runState.player.stamina / Math.max(1, runState.player.maxStamina)) * 100));
  const chargePct = Math.min(100, Math.round((runState.player.chargeHoldMs / CHARGE_FULL_MS) * 100));
  const totalMinutesPlayed = Math.floor(runState.profile.totalTimePlayedMs / 60000);
  const formattedPlayTime = `${Math.floor(totalMinutesPlayed / 60)}h ${String(totalMinutesPlayed % 60).padStart(2, "0")}m`;

  const selectedIndexBlueprint =
    FULL_ITEM_CATALOG.find((b) => b.baseKey === selectedIndexBaseKey) ?? FULL_ITEM_CATALOG[0]!;
  const selectedIndexPreviewGear = makeGearFromBlueprint(selectedIndexBlueprint, Math.max(1, floorNum));

  return (
    <div
      ref={containerRef}
      className="min-h-screen bg-[#070d0b] text-[#e6f5ee] font-mono flex flex-col items-center justify-center p-2.5 select-none overflow-hidden"
    >
      <div
        className="w-full flex flex-col items-center"
        style={{ transform: `scale(${uiZoom})`, transformOrigin: "center center" }}
      >
      {/* Top Arcade & Currency Header */}
      <div className="w-full max-w-5xl flex flex-wrap items-center justify-between gap-2 mb-2 px-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              deepSignalAudio.updateMusicState("off", "outer-bunker");
              onBackToArcade();
            }}
            className="px-3 py-1.5 rounded-lg bg-[#121f1b] hover:bg-[#1a2e28] border border-[#2b453c] text-xs font-bold text-[#9be8cf]"
          >
            {ui("title_screen.back_button", "← JB PLAYNET")}
          </button>
          <span className="text-xs font-extrabold tracking-widest text-[#6fe3c1]">
            {game("title.name", "THE SIGNAL BELOW")} · <span className="text-[#5ec8ff]">v{GAME_VERSION}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="px-2.5 py-1.5 rounded-lg bg-[#1d190c] border border-[#6e5619] text-[#ffcf4d] font-bold">
            GOLD: {runState.profile.gold + runState.carriedGold}
          </span>
          <span className="px-2.5 py-1.5 rounded-lg bg-[#0c1b26] border border-[#23567a] text-[#5ec8ff] font-bold">
            GEMS: {runState.profile.diamonds + runState.carriedDiamonds}
          </span>
          <button
            type="button"
            onClick={() => setShowArmory((prev) => !prev)}
            className="px-3.5 py-1.5 rounded-lg bg-[#6fe3c1] hover:bg-[#8cf2d4] text-[#06120e] font-extrabold"
          >
            {showArmory ? "RESUME [Q]" : "ARMORY & BOOK [I]"}
          </button>
          <button
            type="button"
            onClick={() => setIsMuted(deepSignalAudio.toggleMute())}
            className="px-2.5 py-1.5 rounded-lg bg-[#121f1b] border border-[#2b453c] text-[#b8d8cc] font-bold"
          >
            {isMuted ? "🔇" : "🔊"}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="px-2.5 py-1.5 rounded-lg bg-[#121f1b] border border-[#2b453c] text-[#b8d8cc] font-bold"
          >
            {isFullscreen ? "EXIT FULL" : "FULL"}
          </button>
          <button
            type="button"
            onClick={() => setTouchMode((prev) => !prev)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold ${
              touchMode
                ? "bg-[#19382e] border-[#6fe3c1] text-[#8ef7d8]"
                : "bg-[#121f1b] border-[#2b453c] text-[#b8d8cc]"
            }`}
          >
            {touchMode ? "TOUCH ON" : "TOUCH"}
          </button>
        </div>
      </div>

      {/* Main 2.5D Viewport Frame (Slightly Bigger max-w-5xl so menus fit with ZERO scrolling) */}
      <div className="relative w-full max-w-5xl rounded-xl overflow-hidden border-2 border-[#263f36] bg-[#080f0d] shadow-2xl">
        {runState.status !== "title" && runState.status !== "entering-cave" && (
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-3 h-9 overflow-hidden whitespace-nowrap bg-[#0c1613] border-b border-[#1d302a] text-xs">
            {/* Top bar: three fixed columns on ONE line with a fixed height, so it can never wrap or change size (the charge chip and the numbers used to push it onto a second line and make the screen jump). */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-[#ff786b] font-bold">HP</span>
                <div className="w-24 h-2.5 bg-[#1d1110] rounded overflow-hidden border border-[#4a221e]">
                  <div className="h-full bg-[#ff5442] transition-all" style={{ width: `${hpPct}%` }} />
                </div>
                <span className="text-[11px] font-bold tabular-nums min-w-[72px]">
                  {Math.ceil(runState.player.health)}/{runState.player.maxHealth}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#6fe3c1] font-bold">STA</span>
                <div className="w-20 h-2.5 bg-[#0e1f1a] rounded overflow-hidden border border-[#1f473c]">
                  <div className="h-full bg-[#6fe3c1] transition-all" style={{ width: `${staPct}%` }} />
                </div>
              </div>

              <span className="text-[#ffcf56] font-bold tabular-nums min-w-[64px]">ATK {computedStats.totalAttack}</span>
              <span className="text-[#9bc4b4]">LV.{runState.player.level}</span>
            </div>

            <div className="min-w-0 truncate text-right font-extrabold tracking-wider text-[#6fe3c1]" title={runState.currentRoom.name}>
              {runState.currentRoom.name}
            </div>

          </div>
        )}

        {/* Sector 0 Interactive Training Dummy Quest Banner */}
        {runState.status === "training" && !showArmory && (
          <div className="px-4 py-2 bg-[#0d1c17] border-b border-[#2e5245] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-[#ffcf56] text-[#171203] font-black text-[10px]">
                SECTOR 0 · TRAINING DRILL {runState.enemies.length === 0 ? "4/4 DONE" : `${runState.tutorialStep}/4`}
              </span>
              <span className="font-bold text-[#e6f5ee]">{runState.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setRunState((prev) => skipTrainingTutorial(prev))}
              className="px-2.5 py-1 rounded bg-[#182b24] hover:bg-[#233d33] border border-[#3d6959] text-[10px] font-black text-[#9be8cf]"
            >
              SKIP TO FLOOR 01 →
            </button>
          </div>
        )}

        {activeBoss && runState.status === "playing" && (
          <div className="px-4 py-2 bg-gradient-to-r from-[#1a0c0a] via-[#24100d] to-[#1a0c0a] border-b border-[#5e241d]">
            <div className="flex items-center justify-between text-xs mb-1">
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-[#ff5442] text-[#090d0c] font-black text-[10px]">
                  GUARDIAN F{String(floorNum).padStart(2, "0")}
                </span>
                <span className="font-black tracking-wider text-[#ffdf6b]">
                  {activeBoss.bossSpec?.name ?? "SECTOR GUARDIAN"}
                </span>
                <span className="text-[10px] text-[#d4a59a] hidden sm:inline">
                  — {activeBoss.bossSpec?.title} ({activeBoss.bossSpec?.abilityLabel})
                </span>
              </div>
              <span className="font-extrabold text-[#ff9e94]">
                {Math.ceil(activeBoss.health)} / {activeBoss.maxHealth} HP
              </span>
            </div>
            <div className="w-full h-3 bg-[#120706] rounded-full overflow-hidden border border-[#6e2820]">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${Math.max(0, Math.min(100, (activeBoss.health / Math.max(1, activeBoss.maxHealth)) * 100))}%`,
                  backgroundColor: activeBoss.bossSpec?.primaryColor ?? "#ff5442",
                }}
              />
            </div>
          </div>
        )}

        {toastMsg && (
          <div className="absolute top-12 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded bg-[#0d1c17] border border-[#6fe3c1] text-[#8ef7d8] text-xs font-extrabold shadow-lg">
            {toastMsg}
          </div>
        )}

        <canvas
          ref={canvasRef}
          width={WORLD_WIDTH}
          height={WORLD_HEIGHT}
          onMouseMove={handleCanvasMouseMove}
          onMouseDown={handleCanvasMouseDown}
          onMouseUp={handleCanvasMouseUp}
          onContextMenu={(e) => e.preventDefault()}
          className="w-full h-auto block cursor-crosshair"
          style={{ imageRendering: "pixelated" }}
        />

        {/* Bottom overlay: haul, charge meter and the pickup feed. It floats over the game, so it takes no room and can
            never make the screen jump. The haul dims when nothing is changing; the notes fade away on their own. */}
        {(runState.status === "playing" || runState.status === "training") && !showArmory && (
          <div
            className={`absolute inset-x-0 ${touchMode ? "bottom-28" : "bottom-0"} z-10 pointer-events-none select-none flex items-end justify-between gap-3 px-3 pb-2 pt-8 bg-gradient-to-t from-[#050908]/70 to-transparent text-[11px]`}
          >
            <div className={`whitespace-nowrap tabular-nums text-[#9bc4b4] transition-opacity duration-500 ${haulBright ? "opacity-100" : "opacity-40"}`}>
              HAUL: <span className="text-[#ffcf4d] font-bold">{runState.carriedGold}G</span> ·{" "}
              <span className="text-[#5ec8ff] font-bold">{runState.carriedDiamonds} GEM</span> ·{" "}
              <span className="text-[#e6f5ee] font-bold">{haulGearCount} GEAR</span>
            </div>
            <div className={`flex items-center gap-2 transition-opacity duration-150 ${chargePct > 5 ? "opacity-100" : "opacity-0"}`}>
              <div className="w-40 h-2.5 rounded bg-[#0e1f1a]/80 border border-[#1f473c] overflow-hidden">
                <div className={`h-full ${chargePct >= 100 ? "bg-[#ffcf56]" : "bg-[#6fe3c1]"}`} style={{ width: `${chargePct}%` }} />
              </div>
              <span className={`w-[68px] text-[10px] font-black tabular-nums ${chargePct >= 100 ? "text-[#ffcf56]" : "text-[#6fe3c1]"}`}>
                {chargePct >= 100 ? "2X READY!" : `CHARGE ${chargePct}%`}
              </span>
            </div>
            <div className="flex flex-col items-end justify-end gap-0.5 w-[120px] h-[46px]">
              {feed.map((f) => (
                <div
                  key={f.type}
                  className="font-extrabold tabular-nums whitespace-nowrap transition-opacity duration-500"
                  style={{ color: f.color, opacity: f.fading ? 0 : 1 }}
                >
                  +{f.amount} {f.label}
                </div>
              ))}
            </div>
          </div>
        )}

        {touchMode && (runState.status === "playing" || runState.status === "training") && !showArmory && (
          <div className="absolute inset-0 pointer-events-none flex items-end justify-between p-4 z-10 select-none">
            <div
              onTouchStart={(e) => {
                const t = e.changedTouches.item(0);
                if (!t) return;
                const rect = e.currentTarget.getBoundingClientRect();
                touchStickRef.current = {
                  active: true,
                  id: t.identifier,
                  cx: rect.left + rect.width / 2,
                  cy: rect.top + rect.height / 2,
                  mx: 0,
                  my: 0,
                };
                setStickKnob({ x: 0, y: 0 });
              }}
              onTouchMove={(e) => {
                const st = touchStickRef.current;
                if (!st.active) return;
                for (let i = 0; i < e.changedTouches.length; i++) {
                  const t = e.changedTouches[i];
                  if (t && t.identifier === st.id) {
                    const maxR = 38;
                    const dx = t.clientX - st.cx;
                    const dy = t.clientY - st.cy;
                    const dist = Math.hypot(dx, dy);
                    const clamped = Math.min(maxR, dist);
                    const ang = Math.atan2(dy, dx);
                    const kx = dist > 4 ? Math.cos(ang) * clamped : 0;
                    const ky = dist > 4 ? Math.sin(ang) * clamped : 0;
                    st.mx = kx / maxR;
                    st.my = ky / maxR;
                    setStickKnob({ x: kx, y: ky });
                  }
                }
              }}
              onTouchEnd={() => {
                touchStickRef.current = { active: false, id: null, cx: 0, cy: 0, mx: 0, my: 0 };
                setStickKnob({ x: 0, y: 0 });
              }}
              onTouchCancel={() => {
                touchStickRef.current = { active: false, id: null, cx: 0, cy: 0, mx: 0, my: 0 };
                setStickKnob({ x: 0, y: 0 });
              }}
              className="pointer-events-auto w-28 h-28 rounded-full bg-[#0a1411]/70 border-2 border-[#6fe3c1]/50 flex items-center justify-center touch-none"
            >
              <div
                style={{ transform: `translate(${stickKnob.x}px, ${stickKnob.y}px)` }}
                className="w-11 h-11 rounded-full bg-[#6fe3c1]/85 border-2 border-[#ffffff] shadow-lg"
              />
            </div>

            <div className="pointer-events-auto flex items-end gap-2.5 touch-none">
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  keysRef.current["Space"] = true;
                }}
                onTouchEnd={() => {
                  keysRef.current["Space"] = false;
                }}
                onTouchCancel={() => {
                  keysRef.current["Space"] = false;
                }}
                className="w-14 h-14 rounded-full bg-[#1a2b36]/85 active:bg-[#5ec8ff] border-2 border-[#5ec8ff] text-[10px] font-black text-[#e6f7ff] shadow-lg"
              >
                DASH
              </button>

              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  keysRef.current["KeyK"] = true;
                }}
                onTouchEnd={() => {
                  keysRef.current["KeyK"] = false;
                }}
                onTouchCancel={() => {
                  keysRef.current["KeyK"] = false;
                }}
                className="w-16 h-16 rounded-full bg-[#2b220d]/85 active:bg-[#ffcf56] border-2 border-[#ffcf56] text-[11px] font-black text-[#ffe699] shadow-lg"
              >
                GUARD
              </button>

              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  keysRef.current["KeyJ"] = true;
                }}
                onTouchEnd={() => {
                  keysRef.current["KeyJ"] = false;
                }}
                onTouchCancel={() => {
                  keysRef.current["KeyJ"] = false;
                }}
                className="w-20 h-20 rounded-full bg-[#6fe3c1]/90 active:bg-[#ffffff] border-2 border-[#ffffff] text-xs font-black text-[#06120e] shadow-xl"
              >
                SLASH
              </button>
            </div>
          </div>
        )}
        {runState.status === "title" && !showArmory && (
          <div className="absolute inset-0 bg-gradient-to-t from-[#060c0a]/92 via-[#060c0a]/38 to-[#060c0a]/72 flex flex-col justify-between p-6">
            <div className="flex items-start justify-between">
              <div className="px-3 py-1.5 rounded bg-[#0c1714]/90 border border-[#29453b] text-xs">
                <div className="text-[#6fe3c1] font-extrabold">
                  CURRENT FLOOR: F{String(selectedStartFloor).padStart(2, "0")} · LV.{runState.profile.level}
                </div>
              </div>

              <div>
                {!confirmWipe ? (
                  <button
                    type="button"
                    onClick={() => setConfirmWipe(true)}
                    className="px-3.5 py-2 rounded-lg bg-[#2b1010] hover:bg-[#3d1515] border border-[#8f2929] text-[#ff8a80] text-xs font-bold"
                  >
                    {ui("title_screen.wipe_save", "WIPE SAVE")}
                  </button>
                ) : (
                  <div className="flex items-center gap-2 bg-[#240c0c] border border-[#ff5442] px-3 py-1.5 rounded-lg text-xs">
                    <span className="text-[#ff9e94] font-bold">{ui("title_screen.confirm_wipe", "CONFIRM WIPE?")}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const fresh = resetSurveyorProfile();
                        setRunState(createDeepSignalRun(fresh, 1, "title"));
                        setSelectedStartFloor(1);
                        setConfirmWipe(false);
                        showToast("SAVE PROFILE RESET");
                      }}
                      className="px-3 py-1 rounded bg-[#ff5442] text-[#080f0d] font-extrabold"
                    >
                      YES
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmWipe(false)}
                      className="px-3 py-1 rounded bg-[#182621] text-[#d8eee4] font-bold"
                    >
                      {ui("title_screen.cancel", "CANCEL")}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="text-center my-auto">
              <div className="inline-block px-3 py-1 rounded-full bg-[#0c1a15]/90 border border-[#2f5749] text-[11px] tracking-[0.25em] text-[#6fe3c1] font-black mb-2">
                VERSION {GAME_VERSION} · {game("credits.line", "CODE & GAME DESIGN BY BRAYDEN · ART & WORLD DESIGN BY MAX")}
              </div>
              <h1 className="text-4xl sm:text-6xl font-black tracking-widest text-[#f2fff9] drop-shadow-[0_4px_0_#133027]">
                {game("title.name", "THE SIGNAL BELOW")}
              </h1>

              {runState.profile.unlockedSignalLinks.length > 1 && (
                <div className="mt-4 flex items-center justify-center gap-1.5 flex-wrap">
                  <span className="text-[11px] text-[#8fb5a6] font-bold">FLOOR:</span>
                  {runState.profile.unlockedSignalLinks.map((fl) => (
                    <button
                      key={fl}
                      type="button"
                      onClick={() => setSelectedStartFloor(fl)}
                      className={`px-3 py-1 rounded-md text-xs font-extrabold border ${
                        selectedStartFloor === fl
                          ? "bg-[#6fe3c1] text-[#06120e] border-[#6fe3c1]"
                          : "bg-[#101c18] text-[#9bc4b4] border-[#284239]"
                      }`}
                    >
                      F{String(fl).padStart(2, "0")}
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-6 flex items-center justify-center gap-4 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    deepSignalAudio.playUiChime("extract");
                    setRunState((prev) => startDeepSignalRun(prev, selectedStartFloor));
                  }}
                  className="px-10 py-4 rounded-xl bg-[#6fe3c1] hover:bg-[#8cf2d4] text-[#06120e] font-black text-lg tracking-widest shadow-xl"
                >
                  {ui("title_screen.play_prefix", "▶ PLAY (FLOOR")} {String(selectedStartFloor).padStart(2, "0")})
                </button>
                <button
                  type="button"
                  onClick={() => setShowArmory(true)}
                  className="px-6 py-4 rounded-xl bg-[#13221d]/90 hover:bg-[#1b3029] border-2 border-[#34574b] text-[#d8eee4] font-extrabold text-sm"
                >
                  {ui("title_screen.armory_button", "ARMORY & FIELD BOOK")}
                </button>
              </div>
            </div>

            <div className="h-4" />
          </div>
        )}

        {runState.status === "entering-cave" && (
          <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-6 bg-gradient-to-t from-[#050908]/80 via-transparent to-[#050908]/65">
            <div className="text-center space-y-1">
              <div className="text-xs font-black tracking-[0.28em] text-[#6fe3c1]">
                {game("credits.presents", "JB PLAYNET PRESENTS")} · VERSION {GAME_VERSION}
              </div>
              <div className="text-xs font-extrabold tracking-widest text-[#e6f5ee]">
                {game("credits.line", "CODE & GAME DESIGN BY BRAYDEN · ART & WORLD DESIGN BY MAX")}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-[#9be8cf] bg-[#0b1613]/90 px-3 py-1.5 rounded border border-[#2a4a3f]">
                APPROACHING SEALED BRIGHT TOMORROWS COMPANY LABORATORY...
              </div>
              <button
                type="button"
                onClick={() => setRunState((prev) => ({ ...prev, status: "training", cutsceneTimerMs: 0 }))}
                className="pointer-events-auto px-4 py-2 rounded-lg bg-[#0d1c17] border border-[#6fe3c1] text-xs font-bold text-[#d8eee4]"
              >
                SKIP →
              </button>
            </div>
          </div>
        )}

        {runState.status === "boss-intro" && activeBoss?.bossSpec && !showArmory && (
          <div className="absolute inset-0 bg-[#070508]/75 flex flex-col justify-between p-6 z-20">
            <div className="flex items-center justify-between">
              <span className="px-3 py-1 rounded bg-[#ff5442] text-[#090d0c] font-black text-xs tracking-widest">
                {ui("boss_intro.guardian_before", "SECTOR")} {Math.min(11, Math.ceil(floorNum / 10))} {ui("boss_intro.guardian_after", "GUARDIAN ENCOUNTERED")}
              </span>
              <button
                type="button"
                onClick={() => setRunState((prev) => ({ ...prev, status: "playing", cutsceneTimerMs: 0 }))}
                className="px-4 py-1.5 rounded-lg bg-[#141f1c] border border-[#6fe3c1] text-xs font-bold text-[#d8eee4]"
              >
                SKIP →
              </button>
            </div>
            <div className="my-auto text-center pointer-events-none">
              <div className="text-xs font-black tracking-[0.3em] text-[#ffcf56]">
                FLOOR {String(floorNum).padStart(2, "0")} · {activeBoss.bossSpec.title}
              </div>
              <div className="text-4xl sm:text-5xl font-black tracking-wider text-[#ffffff] drop-shadow-[0_4px_0_#3b0d0d] mt-1">
                {activeBoss.bossSpec.name}
              </div>
              <div className="text-xs font-extrabold text-[#ff9e94] mt-2">
                {activeBoss.maxHealth.toLocaleString()} HP · {activeBoss.bossSpec.abilityLabel}
              </div>
            </div>
            <div className="h-4" />
          </div>
        )}

        {runState.status === "boss-dying" && runState.dyingBoss && !showArmory && (
          <div className="absolute inset-0 pointer-events-none flex items-end justify-center p-6 z-20">
            <div className="px-4 py-2 rounded-lg bg-[#0b1411]/90 border border-[#ffcf56] text-xs font-black tracking-widest text-[#ffcf56]">
              CARRIER SIGNATURE DISSOLVING INTO DATA STREAM...
            </div>
          </div>
        )}

        {runState.status === "boss-lore" && runState.pendingBossLore && !showArmory && (
          <div className="absolute inset-0 bg-[#060b0a]/95 flex flex-col items-center justify-center p-5 gap-4 text-center z-20">
            <div className="text-xs font-black tracking-[0.25em] text-[#ffcf56]">
              {ui("boss_lore.heading", "GUARDIAN DIGITIZED · LORE TRANSMISSION DECODED")}
            </div>

            <div className="max-w-xl w-full p-4 rounded-xl bg-[#0c1613] border-2 border-[#3a5c50] flex flex-col sm:flex-row items-center gap-4 text-left shadow-2xl">
              <BossMiniPreviewCanvas bossSpec={runState.pendingBossLore.bossSpec} />
              <div className="space-y-1.5 flex-1">
                <div className="text-base font-black text-[#ffdf6b]">
                  {runState.pendingBossLore.bossName}
                </div>
                <div className="text-[11px] font-bold text-[#6fe3c1]">
                  {runState.pendingBossLore.bossTitle} · {runState.pendingBossLore.abilityLabel}
                </div>
                {runState.pendingBossLore.loreTape ? (
                  <>
                    <div className="text-xs font-extrabold text-[#e6f5ee] pt-1">
                      {runState.pendingBossLore.loreTape.title}
                    </div>
                    <p className="text-xs text-[#a5ccc0] leading-relaxed font-mono">
                      “<TypewriterText text={runState.pendingBossLore.loreTape.transcript} />”
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-[#a5ccc0] leading-relaxed font-mono">
                    <TypewriterText
                      text={`Regional carrier wave stabilized. Signal Link F${runState.pendingBossLore.unlockedLink} permanently locked for future deployments.`}
                    />
                  </p>
                )}
              </div>
            </div>

            <button
            type="button"
            onClick={() => {
              deepSignalAudio.playUiChime("extract");
              setRunState((prev) => acknowledgeBossLore(prev));
            }}
            className="px-8 py-3.5 rounded-xl bg-[#6fe3c1] hover:bg-[#8cf2d4] text-[#06120e] font-black text-sm tracking-wider shadow-lg"
          >
            {ui("boss_lore.continue_button", "CONTINUE TO EXTRACTION LIFT →")}
          </button>
        </div>
      )}

      {runState.status === "floor-clear" && !showArmory && (
        <div className="absolute inset-0 bg-[#060c0a]/90 flex flex-col items-center justify-center p-5 gap-3 text-center">
          <div className="text-2xl font-black text-[#6fe3c1]">
            {ui("floor_clear.title_before", "FLOOR")} {String(floorNum).padStart(2, "0")} {ui("floor_clear.title_after", "CLEARED!")}
          </div>
          <div className="text-xs text-[#b8d8cc]">
            Unbanked Haul: <span className="text-[#ffcf4d] font-bold">{runState.carriedGold} Gold</span> ·{" "}
            <span className="text-[#5ec8ff] font-bold">{runState.carriedDiamonds} Gems</span> ·{" "}
            <span className="font-bold">{runState.carriedGear.reduce((a, b) => a + b.count, 0)} Gear</span>
          </div>

          <div className="max-w-lg w-full p-3 rounded-lg bg-[#0c1714] border border-[#29473c] text-left text-[11px] text-[#a5ccc0] space-y-1">
            <div className="text-[#6fe3c1] font-black text-xs tracking-wider">{ui("floor_clear.controls_heading", "FIELD CONTROLS & TACTICS")}</div>
            <div>• <strong className="text-[#e6f5ee]">{ui("controls.move_label", "MOVE:")}</strong> {ui("controls.move_text", "W A S D / Arrow Keys")}</div>
            <div>• <strong className="text-[#e6f5ee]">{ui("controls.slash_label", "SLASH / 2X CHARGE CLEAVE:")}</strong> {ui("controls.slash_before", "Left-Click (Hold")} {CHARGE_FULL_SECONDS_TEXT}{ui("controls.slash_after", "s until gold for 2x DMG)")}</div>
            <div>• <strong className="text-[#e6f5ee]">{ui("controls.dash_label", "INVINCIBLE DASH:")}</strong> {ui("controls.dash_text", "Spacebar (phases through attacks & explosions)")}</div>
            <div>• <strong className="text-[#e6f5ee]">{ui("controls.block_label", "SHIELD BLOCK / JUST GUARD:")}</strong> {ui("controls.block_text", "Right-Click (tap right on impact for 0 DMG parry)")}</div>
            <div>• <strong className="text-[#e6f5ee]">{ui("controls.armory_label", "ARMORY & FIELD BOOK:")}</strong> {ui("controls.armory_text", "[I] or [Tab] (Close with [Q])")}</div>
          </div>

          <div className="flex flex-wrap justify-center gap-4 mt-2">
            <button
              type="button"
              onClick={() => {
                deepSignalAudio.playUiChime("extract");
                const next = extractWithLoot(runState);
                saveProfileOrWarn(next.profile);
                setRunState(next);
                setShowArmory(true);
              }}
              className="px-6 py-3 rounded-xl bg-[#2b220d] hover:bg-[#3b2f12] border-2 border-[#ffcf56] text-[#ffe394] text-sm font-extrabold"
            >
              {ui("floor_clear.extract_button", "EXTRACT & OPEN ARMORY")}
            </button>
            <button
              type="button"
              onClick={() => setRunState((prev) => descendToNextFloor(prev))}
              className="px-7 py-3 rounded-xl bg-[#6fe3c1] hover:bg-[#8cf2d4] text-[#06120e] text-sm font-black"
            >
              {ui("floor_clear.descend_prefix", "DESCEND TO FLOOR")} {floorNum + 1} →
            </button>
          </div>
        </div>
      )}

        {(runState.status === "escaped" || runState.status === "defeated" || runState.status === "victory-ending") &&
          !showArmory && (
            <div className="absolute inset-0 bg-[#060a09]/92 flex flex-col items-center justify-center p-6 gap-3 text-center">
              <div
                className={`text-2xl font-black ${
                  runState.status === "defeated" ? "text-[#ff6b5e]" : "text-[#6fe3c1]"
                }`}
              >
                {runState.status === "defeated"
                  ? ui("end_screen.defeated", "SIGNAL LOST · RUN TERMINATED")
                  : runState.status === "victory-ending"
                    ? ui("end_screen.victory", "FLOOR 100 SOVEREIGN SHATTERED!")
                    : ui("end_screen.escaped", "EXTRACTION COMPLETE · HAUL BANKED")}
              </div>
              <div className="text-xs text-[#b8d8cc] max-w-md">{runState.message}</div>
              <div className="flex flex-wrap justify-center gap-4 mt-4">
                <button
                  type="button"
                  onClick={() => setShowArmory(true)}
                  className="px-6 py-3 rounded-xl bg-[#13221d] border-2 border-[#6fe3c1] text-[#d8eee4] text-sm font-extrabold"
                >
                  {ui("end_screen.open_armory", "OPEN ARMORY & FIELD BOOK")}
                </button>
                {runState.status === "victory-ending" && (
                  <button
                    type="button"
                    onClick={() => setRunState((prev) => continueOverdriveAfterEnding(prev))}
                    className="px-6 py-3 rounded-xl bg-[#ffcf56] text-[#1a1304] text-sm font-black"
                  >
                    {ui("end_screen.overdrive_button", "ENTER OVERDRIVE (F101+)")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const highestLink = Math.max(1, ...runState.profile.unlockedSignalLinks);
                    const deployFl = runState.profile.unlockedSignalLinks.includes(selectedStartFloor)
                      ? selectedStartFloor
                      : highestLink;
                    setSelectedStartFloor(deployFl);
                    const banked = bankVictory(runState); // a win is banked like EXTRACT first (other endings are unchanged)
                    saveProfileOrWarn(banked.profile); // and saved right away, like the EXTRACT button does
                    setRunState(startDeepSignalRun(banked, deployFl));
                  }}
                  className="px-7 py-3 rounded-xl bg-[#6fe3c1] text-[#06120e] text-sm font-black"
                >
                  {ui("end_screen.deploy_prefix", "DEPLOY AGAIN (F")}{String(Math.max(selectedStartFloor, Math.max(1, ...runState.profile.unlockedSignalLinks))).padStart(2, "0")})
                </button>
              </div>
            </div>
          )}

        {/* ZERO-SCROLL ARMORY & 5-BOOKMARK SURVEYOR FIELD BOOK */}
        {showArmory && (
          <div className="absolute inset-0 bg-[#060b09]/98 flex flex-col p-2.5 gap-2 overflow-hidden z-30">
            {/* Single-Row Top Bar (3 Tabs + Q Close) */}
            <div className="flex items-center justify-between gap-2 border-b border-[#1d322b] pb-1.5 shrink-0">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: "vault", label: "GEAR & VAULT" },
                    { id: "fusion", label: "FUSION (3 → 9 → 27)" },
                    { id: "book", label: "FIELD BOOK (5 CHAPTERS)" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setArmoryTab(t.id);
                      if (t.id === "book") {
                        setSelectedBossFloor(
                          Math.min(100, Math.max(10, Math.ceil(Math.max(1, runState.profile.lastBattledFloor) / 10) * 10)),
                        );
                      }
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-extrabold border ${
                      armoryTab === t.id
                        ? "bg-[#6fe3c1] text-[#06120e] border-[#6fe3c1]"
                        : "bg-[#0e1a16] text-[#9bc4b4] border-[#253f36] hover:bg-[#152620]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowArmory(false)}
                className="px-3 py-1 rounded-lg bg-[#182923] hover:bg-[#233b32] border border-[#3a5e51] text-[#e6f5ee] text-xs font-extrabold"
              >
                CLOSE [Q]
              </button>
            </div>

            {/* TAB 1: GEAR & VAULT (Live Mini-Surveyor Paperdoll + 7 Slots on Left; 8x8 Grid + Bottom Page Bar on Right) */}
            {armoryTab === "vault" && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 flex-1 min-h-0 overflow-hidden">
                {/* Left Column: Live Mini-Surveyor + Current Floor + 7 Slots */}
                <div className="md:col-span-5 bg-[#0b1411] border border-[#1f362e] rounded-lg p-2 flex flex-col justify-between gap-1.5 overflow-hidden">
                  <div className="flex items-center gap-2.5 bg-[#080e0c] border border-[#1a2e27] rounded-lg p-1.5">
                    <SurveyorPaperdollCanvas
                      skinId={runState.profile.activeSkin}
                      equipped={runState.profile.equippedGear}
                      width={78}
                      height={78}
                    />
                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black text-[#6fe3c1]">
                          FLOOR {String(floorNum).padStart(2, "0")} · LV.{runState.player.level}
                        </span>
                        <span className="text-[10px] font-bold text-[#ffcf4d]">
                          ATK {computedStats.totalAttack} · HP {computedStats.maxHealth}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const nextRun = equipBestGearFromBank(runState);
                            updateProfile(nextRun.profile); // once: it was called twice, which saved the profile twice
                            deepSignalAudio.playUiChime("upgrade");
                            showToast("EQUIPPED BEST GEAR");
                          }}
                          className="flex-1 py-1 rounded bg-[#6fe3c1] hover:bg-[#8cf2d4] text-[#06120e] text-[10px] font-black"
                        >
                          ★ EQUIP BEST
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextRun = unequipAllSlotsToBank(runState);
                            if (nextRun.profile === runState.profile && nextRun.message === VAULT_FULL_MESSAGE) {
                              showToast(VAULT_FULL_MESSAGE);
                              return;
                            }
                            updateProfile(nextRun.profile);
                            deepSignalAudio.playUiChime("shop");
                            showToast("UNEQUIPPED ALL");
                          }}
                          className="flex-1 py-1 rounded bg-[#182923] hover:bg-[#233b32] border border-[#36594d] text-[#bfe3d5] text-[10px] font-extrabold"
                        >
                          UNEQUIP ALL
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[9px] font-bold text-[#ffcf4d]">UPGRADE:</span>
                        <div className="flex items-center gap-0.5">
                          {([1, 5, 10, 20, "MAX"] as const).map((qty) => (
                            <button
                              key={String(qty)}
                              type="button"
                              onClick={() => setUpgradeQty(qty)}
                              className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${
                                upgradeQty === qty
                                  ? "bg-[#ffcf4d] text-[#171203] border-[#ffcf4d]"
                                  : "bg-[#111c18] text-[#9bc4b4] border-[#253f36]"
                              }`}
                            >
                              {qty === "MAX" ? "MAX" : `${qty}x`}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* All 7 Equipped Slots (Compact so all 7 fit with ZERO scrolling) */}
                  <div className="flex flex-col gap-1 flex-1 justify-between">
                    {ALL_GEAR_SLOTS.map((slot) => {
                      const item = runState.profile.equippedGear[slot];
                      const slotLv = runState.profile.slotUpgradeLevels[slot] ?? 1;
                      const plan = getMultiSlotUpgradePlan(
                        slotLv,
                        runState.profile.gold + runState.carriedGold,
                        upgradeQty === "MAX" ? "max" : upgradeQty,
                      );
                      const canUpgrade = slotLv < MAX_SLOT_UPGRADE_LEVEL && plan.levelsGained > 0;
                      const eff = item ? getEffectiveGearStats(item, slotLv) : null;

                      return (
                        <div
                          key={slot}
                          className={`px-2 py-1 rounded border flex items-center justify-between gap-1.5 ${
                            item
                              ? `${RARITY_STYLES[item.rarity].border} ${RARITY_STYLES[item.rarity].bg}`
                              : "border-[#1d302a] bg-[#080e0c]"
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {item ? (
                              <PixelGearIcon slot={slot} rarity={item.rarity} weaponType={item.weaponType} size={20} />
                            ) : (
                              <div className="w-5 h-5 rounded bg-[#101c18] border border-[#223830] flex items-center justify-center text-[8px] text-[#557066]">
                                —
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-[10px] font-extrabold truncate flex items-center gap-1">
                                <span className="text-[#7ca394]">{SLOT_LABELS[slot]}</span>
                                <span className="text-[#ffcf4d]">LV.{slotLv}</span>
                                {item ? (
                                  <span className={RARITY_STYLES[item.rarity].text}>
                                    · {item.name} {item.ascensionRank > 0 ? `★${item.ascensionRank}` : ""}
                                  </span>
                                ) : (
                                  <span className="text-[#557066]">· Empty</span>
                                )}
                              </div>
                              {eff && (
                                <div className="text-[9px] text-[#9bc4b4] leading-none">
                                  {eff.attack > 0 ? `+${eff.attack} ATK ` : ""}
                                  {eff.health > 0 ? `+${eff.health} HP ` : ""}
                                  {eff.guard > 0 ? `+${eff.guard} STA ` : ""}
                                  {eff.agility > 0 ? `+${eff.agility} SPD` : ""}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={!canUpgrade}
                              onClick={() => {
                                const nextRun = upgradeEquippedSlotBulkWithGold(
                                  runState,
                                  slot,
                                  upgradeQty === "MAX" ? "max" : upgradeQty,
                                );
                                if (nextRun !== runState) {
                                  updateProfile(nextRun.profile);
                                  // The engine pays from banked gold first, then from the haul. Take the haul part off the
                                  // run too (before this, only the banked part was charged, so haul gold was never spent).
                                  const haulSpent = runState.carriedGold - nextRun.carriedGold;
                                  if (haulSpent > 0) setRunState((prev) => ({ ...prev, carriedGold: Math.max(0, prev.carriedGold - haulSpent) }));
                                  deepSignalAudio.playUiChime("upgrade");
                                  showToast(`${SLOT_LABELS[slot]} +${plan.levelsGained} LV (-${plan.totalCost}G)`);
                                }
                              }}
                              className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                                canUpgrade
                                  ? "bg-[#ffcf4d] hover:bg-[#ffe082] text-[#171203]"
                                  : "bg-[#1a241e] text-[#5c6e64]"
                              }`}
                            >
                              {slotLv >= MAX_SLOT_UPGRADE_LEVEL
                                ? "MAX"
                                : plan.levelsGained > 0
                                  ? `+${plan.levelsGained} (${plan.totalCost}G)`
                                  : "LOW G"}
                            </button>
                            {item && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextProfile = unequipSlotToBank(runState.profile, slot);
                                  if (nextProfile === runState.profile) showToast(VAULT_FULL_MESSAGE);
                                  else updateProfile(nextProfile);
                                }}
                                className="px-1.5 py-0.5 rounded bg-[#15241f] border border-[#2b473d] text-[9px] text-[#9bc4b4]"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right Column: Filter Bar + Zero-Scroll 8x8 Vault Grid + Bottom Page Bar */}
                <div className="md:col-span-7 bg-[#0b1411] border border-[#1f362e] rounded-lg p-2 flex flex-col justify-between gap-1.5 overflow-hidden">
                  {/* Top Rarity Filter & Bulk Sell */}
                  <div className="flex flex-wrap items-center justify-between gap-1 bg-[#080e0c] border border-[#1a2e27] rounded px-2 py-1 shrink-0">
                    <div className="flex items-center gap-1">
                      {(["all", "Common", "Uncommon", "Rare", "Epic", "Legendary"] as const).map((rar) => (
                        <button
                          key={rar}
                          type="button"
                          onClick={() => setVaultSellRarity(rar)}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold border ${
                            vaultSellRarity === rar
                              ? "bg-[#6fe3c1] text-[#06120e] border-[#6fe3c1]"
                              : "bg-[#101c18] text-[#9bc4b4] border-[#253f36]"
                          }`}
                        >
                          {rar === "all" ? "ALL" : rar.slice(0, 4).toUpperCase()}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (needsSecondTap(`filter:${vaultSellRarity}`)) return;
                        const nextRun = sellFilteredBankItems(
                          runState,
                          vaultSellRarity === "all" ? "ALL" : vaultSellRarity,
                        );
                        if (nextRun !== runState) {
                          updateProfile(nextRun.profile);
                          deepSignalAudio.playUiChime("sell");
                          showToast(`SOLD FILTERED (+${nextRun.profile.gold - runState.profile.gold}G)`);
                        } else {
                          showToast("NO ITEMS MATCH FILTER");
                        }
                      }}
                    className="px-2 py-0.5 rounded bg-[#361614] hover:bg-[#4a1e1b] border border-[#9c362f] text-[#ff9b94] text-[9px] font-black"
                  >
                    {sellArmed === `filter:${vaultSellRarity}` ? "TAP AGAIN TO SELL" : `SELL ${vaultSellRarity === "all" ? "ALL" : vaultSellRarity.toUpperCase()}`}
                  </button>
                </div>

                {/* 8x8 Vault Grid (Proportioned height so all 64 slots fit with ZERO scrolling) */}
                <div className="grid grid-cols-8 gap-1 flex-1 min-h-0">
                  {Array.from({ length: VAULT_PAGE_SIZE }).map((_, idx) => {
                    const item = pageItems.at(idx);
                    const matchesFilter = !item || vaultSellRarity === "all" || item.rarity === vaultSellRarity;
                    const isSelected = item && selectedVaultItem?.id === item.id;
                    const canFuseStack = item && item.count >= ASCENSION_MERGE_COUNT;

                    return (
                      <button
                        key={item ? item.id : `empty-${vaultPage}-${idx}`}
                        type="button"
                        onClick={() => item && setSelectedVaultItemId(item.id)}
                        onDoubleClick={() => {
                          if (item) {
                            const nextProfile = equipFromBankToSlot(runState.profile, item.id);
                            if (nextProfile === runState.profile) {
                              showToast(VAULT_FULL_MESSAGE);
                              return;
                            }
                            updateProfile(nextProfile);
                            deepSignalAudio.playPickup("gear");
                          }
                        }}
                        className={`h-8 rounded border relative flex items-center justify-center transition ${
                          item
                            ? `${RARITY_STYLES[item.rarity].border} ${RARITY_STYLES[item.rarity].bg} ${
                                isSelected ? "ring-2 ring-[#ffffff]" : ""
                              } ${matchesFilter ? "" : "opacity-30"}`
                            : "border-[#162621] bg-[#070d0b]"
                        }`}
                      >
                        {item && (
                          <>
                            <PixelGearIcon
                              slot={item.slot}
                              rarity={item.rarity}
                              weaponType={item.weaponType}
                              size={20}
                            />
                            {item.ascensionRank > 0 && (
                              <span className="absolute top-0 left-0.5 text-[#eabfff] text-[8px] font-black leading-none">
                                ★{item.ascensionRank}
                              </span>
                            )}
                            {canFuseStack && (
                              <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[#d18ce8]" />
                            )}
                            <span className="absolute bottom-0 right-0.5 text-[8px] font-black text-[#ffffff] leading-none">
                              x{item.count}
                            </span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Item Action Bar */}
                {selectedVaultItem ? (
                  <div
                    className={`px-2 py-1.5 rounded border flex flex-wrap items-center justify-between gap-1.5 shrink-0 ${
                      RARITY_STYLES[selectedVaultItem.rarity].border
                    } ${RARITY_STYLES[selectedVaultItem.rarity].bg}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PixelGearIcon
                        slot={selectedVaultItem.slot}
                        rarity={selectedVaultItem.rarity}
                        weaponType={selectedVaultItem.weaponType}
                        size={24}
                      />
                      <div className="min-w-0">
                        <div className={`text-[11px] font-black truncate ${RARITY_STYLES[selectedVaultItem.rarity].text}`}>
                          {selectedVaultItem.name}{" "}
                          {selectedVaultItem.ascensionRank > 0 ? `(★${selectedVaultItem.ascensionRank})` : ""} · x
                          {selectedVaultItem.count}
                        </div>
                        <div className="text-[9px] text-[#b8d8cc]">
                          {SLOT_LABELS[selectedVaultItem.slot]} · Sell: {getGearSellValue(selectedVaultItem)}G
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const nextProfile = equipFromBankToSlot(runState.profile, selectedVaultItem.id);
                          if (nextProfile === runState.profile) {
                            showToast(VAULT_FULL_MESSAGE);
                            return;
                          }
                          updateProfile(nextProfile);
                          deepSignalAudio.playPickup("gear");
                          showToast(`EQUIPPED ${selectedVaultItem.name.toUpperCase()}`);
                        }}
                        className="px-2 py-1 rounded bg-[#6fe3c1] hover:bg-[#8cf2d4] text-[#06120e] text-[9px] font-black"
                      >
                        EQUIP
                      </button>

                      {selectedVaultItem.count >= ASCENSION_MERGE_COUNT && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextRun = fuseGearStackInVault(runState, selectedVaultItem.id);
                            if (nextRun.lastAscensionResult) {
                              updateProfile(nextRun.profile);
                              deepSignalAudio.playUiChime("ascend");
                              showToast(`FUSED -> ★${nextRun.lastAscensionResult.newRank}!`);
                            }
                          }}
                          className="px-2 py-1 rounded bg-[#d18ce8] text-[#17071f] text-[9px] font-black"
                        >
                          ✦ FUSE 3
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          const nextRun = sellBankItemStack(runState, selectedVaultItem.id, 1);
                          const goldEarned = nextRun.profile.gold - runState.profile.gold;
                          if (goldEarned > 0) {
                            updateProfile(nextRun.profile);
                            deepSignalAudio.playUiChime("sell");
                            showToast(`+${goldEarned}G`);
                          }
                        }}
                        className="px-2 py-1 rounded bg-[#2b220d] border border-[#8f6d1d] text-[#ffcf4d] text-[9px] font-extrabold"
                      >
                        SELL 1
                      </button>

                      {selectedVaultItem.count > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (needsSecondTap(`stack:${selectedVaultItem.id}`)) return;
                            const nextRun = sellBankItemStack(runState, selectedVaultItem.id, selectedVaultItem.count);
                            const goldEarned = nextRun.profile.gold - runState.profile.gold;
                            if (goldEarned > 0) {
                              updateProfile(nextRun.profile);
                              deepSignalAudio.playUiChime("sell");
                              showToast(`+${goldEarned}G`);
                            }
                          }}
                          className="px-2 py-1 rounded bg-[#361614] border border-[#9c362f] text-[#ff9b94] text-[9px] font-extrabold"
                        >
                          {sellArmed === `stack:${selectedVaultItem.id}` ? "TAP AGAIN TO SELL" : "SELL ALL"}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="px-2 py-1.5 rounded border border-[#1a2e27] bg-[#080e0c] text-[10px] text-[#6d8f82] shrink-0">
                    Click any stack in your Vault to Equip, Fuse (3 → ★), or Sell.
                  </div>
                )}

                {/* Bottom Vault Page Bar */}
                <div className="flex items-center justify-between pt-1 border-t border-[#1a2e27] shrink-0">
                  <span className="text-[10px] font-bold text-[#8fb5a6]">
                    VAULT STACKS: {runState.profile.bankedGear.length}/{VAULT_PAGE_SIZE * VAULT_TOTAL_PAGES}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setVaultPage((p) => Math.max(0, p - 1))}
                      disabled={vaultPage === 0}
                      className="px-2 py-0.5 rounded bg-[#101c18] border border-[#253f36] text-[10px] font-black text-[#9bc4b4] disabled:opacity-40"
                    >
                      ◀
                    </button>
                    {Array.from({ length: VAULT_TOTAL_PAGES }).map((_, pIdx) => (
                      <button
                        key={pIdx}
                        type="button"
                        onClick={() => setVaultPage(pIdx)}
                        className={`px-2.5 py-0.5 rounded text-[10px] font-black border ${
                          vaultPage === pIdx
                            ? "bg-[#6fe3c1] text-[#06120e] border-[#6fe3c1]"
                            : "bg-[#0e1a16] text-[#8fb5a6] border-[#253f36]"
                        }`}
                      >
                        PAGE {pIdx + 1}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setVaultPage((p) => Math.min(VAULT_TOTAL_PAGES - 1, p + 1))}
                      disabled={vaultPage === VAULT_TOTAL_PAGES - 1}
                      className="px-2 py-0.5 rounded bg-[#101c18] border border-[#253f36] text-[10px] font-black text-[#9bc4b4] disabled:opacity-40"
                    >
                      ▶
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: FUSION (3 -> 9 -> 27) */}
          {armoryTab === "fusion" && (
            <div className="flex flex-col gap-2.5 flex-1 min-h-0 overflow-hidden">
              <div className="p-2 rounded-lg bg-[#170f21] border border-[#4a2b6b] shrink-0">
                <div className="text-xs font-black text-[#eabfff]">
                  ✦ EXPONENTIAL ASCENSION FORGE (3 → 9 → 27 → 81...)
                </div>
                <div className="text-[11px] text-[#c7a9de]">
                  Merge <strong>3 identical rank copies</strong> into <strong>1 higher-star item</strong> (+28% multiplicative power per star).
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 flex-1 min-h-0 overflow-hidden">
                <div className="bg-[#0b1411] border border-[#1f362e] rounded-lg p-2.5 flex flex-col gap-1.5 overflow-hidden">
                  <div className="text-xs font-extrabold text-[#6fe3c1]">
                    EQUIPPED GEAR (FUSE WITH 2 VAULT COPIES)
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {ALL_GEAR_SLOTS.map((slot) => {
                      const eq = runState.profile.equippedGear[slot];
                      if (!eq) return null;
                      const vaultMatches = runState.profile.bankedGear
                        .filter(
                          (g) =>
                            g.slot === eq.slot &&
                            g.baseKey === eq.baseKey &&
                            g.rarity === eq.rarity &&
                            g.ascensionRank === eq.ascensionRank,
                        )
                        .reduce((acc, g) => acc + g.count, 0);
                      const canFuseEq = vaultMatches >= ASCENSION_MERGE_COUNT - 1;

                      return (
                        <div
                          key={slot}
                          className={`px-2 py-1.5 rounded border flex items-center justify-between gap-2 ${
                            RARITY_STYLES[eq.rarity].border
                          } ${RARITY_STYLES[eq.rarity].bg}`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <PixelGearIcon slot={eq.slot} rarity={eq.rarity} weaponType={eq.weaponType} size={22} />
                            <div className="min-w-0">
                              <div className={`text-xs font-extrabold truncate ${RARITY_STYLES[eq.rarity].text}`}>
                                {eq.name} ★{eq.ascensionRank}
                              </div>
                              <div className="text-[9px] text-[#9bc4b4]">
                                Copies: {1 + vaultMatches}/{ASCENSION_MERGE_COUNT} ({getBaseCopiesEquivalent(eq.ascensionRank)}x base)
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!canFuseEq}
                            onClick={() => {
                              const nextRun = fuseEquippedWithVaultCopies(runState, slot);
                              if (nextRun.lastAscensionResult) {
                                updateProfile(nextRun.profile);
                                deepSignalAudio.playUiChime("ascend");
                                showToast(
                                  `ASCENDED ${nextRun.lastAscensionResult.itemName.toUpperCase()} -> ★${nextRun.lastAscensionResult.newRank}!`,
                                );
                              }
                            }}
                            className={`px-2.5 py-1 rounded text-[10px] font-black shrink-0 ${
                              canFuseEq
                                ? "bg-[#d18ce8] hover:bg-[#e5aef7] text-[#17071f]"
                                : "bg-[#1a1821] text-[#5e566b]"
                            }`}
                          >
                            {canFuseEq ? `FUSE → ★${eq.ascensionRank + 1}` : "NEED 3"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-[#0b1411] border border-[#1f362e] rounded-lg p-2.5 flex flex-col gap-1.5 overflow-hidden">
                  <div className="text-xs font-extrabold text-[#6fe3c1]">
                    READY VAULT STACKS (3+ IDENTICAL COPIES)
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {runState.profile.bankedGear
                      .filter((g) => g.count >= ASCENSION_MERGE_COUNT)
                      .slice(0, 7)
                      .map((g) => (
                        <div
                          key={g.id}
                          className={`px-2 py-1.5 rounded border flex items-center justify-between gap-2 ${
                            RARITY_STYLES[g.rarity].border
                          } ${RARITY_STYLES[g.rarity].bg}`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <PixelGearIcon slot={g.slot} rarity={g.rarity} weaponType={g.weaponType} size={22} />
                            <div className="min-w-0">
                              <div className={`text-xs font-extrabold truncate ${RARITY_STYLES[g.rarity].text}`}>
                                {g.name} ★{g.ascensionRank}
                              </div>
                              <div className="text-[9px] text-[#b8d8cc]">
                                Stack: x{g.count} · Base: {getBaseCopiesEquivalent(g.ascensionRank)}x
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const nextRun = fuseGearStackInVault(runState, g.id);
                              if (nextRun.lastAscensionResult) {
                                updateProfile(nextRun.profile);
                                deepSignalAudio.playUiChime("ascend");
                                showToast(
                                  `MERGED 3x -> ${nextRun.lastAscensionResult.itemName.toUpperCase()} ★${nextRun.lastAscensionResult.newRank}!`,
                                );
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-[#d18ce8] hover:bg-[#e5aef7] text-[#17071f] text-[10px] font-black shrink-0"
                          >
                            3 → ★{g.ascensionRank + 1}
                          </button>
                        </div>
                      ))}
                    {runState.profile.bankedGear.filter((g) => g.count >= ASCENSION_MERGE_COUNT).length === 0 && (
                      <div className="p-3 rounded bg-[#080e0c] border border-[#1a2e27] text-[11px] text-[#6d8f82]">
                        Collect 3 copies of any gear piece to fuse it into a higher star rank!
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: UNIFIED 5-BOOKMARK FIELD BOOK (1. MAP, 2. INDEX, 3. SUITS, 4. ENEMIES, 5. BOSSES) */}
          {armoryTab === "book" && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 flex-1 min-h-0 overflow-hidden">
              {/* Left Spine: Live Mini-Surveyor Paperdoll + Context Career Telemetry */}
              <div className="md:col-span-4 bg-[#0b1411] border border-[#1f362e] rounded-lg p-2.5 flex flex-col justify-between gap-2 overflow-hidden">
                <div className="flex flex-col items-center text-center gap-1.5 bg-[#080e0c] border border-[#1a2e27] rounded-lg p-2">
                  <div className="text-[10px] font-black tracking-widest text-[#6fe3c1]">
                    SURVEYOR DOSSIER · LV.{runState.player.level}
                  </div>
                  <SurveyorPaperdollCanvas
                    skinId={bookChapter === "suits" ? previewSuitId : runState.profile.activeSkin}
                    equipped={runState.profile.equippedGear}
                    previewItem={bookChapter === "index" ? selectedIndexPreviewGear : null}
                    width={116}
                    height={116}
                  />
                  <div className="text-[10px] text-[#9bc4b4]">
                    {bookChapter === "index"
                      ? `HOLDING: ${selectedIndexBlueprint.name.toUpperCase()}`
                      : `SUIT: ${SURVEYOR_SKINS.find((s) => s.id === (bookChapter === "suits" ? previewSuitId : runState.profile.activeSkin))?.name ?? "STANDARD"}`}
                  </div>
                </div>

                {/* Context-Sensitive Stats on Left Page */}
                <div className="bg-[#080e0c] border border-[#1a2e27] rounded-lg p-2 flex flex-col gap-1 text-[10px] flex-1 justify-center">
                  <div className="flex justify-between">
                    <span className="text-[#7ca394]">TIME PLAYED:</span>
                    <span className="font-bold text-[#e6f5ee]">{formattedPlayTime}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#7ca394]">DEEPEST FLOOR:</span>
                    <span className="font-bold text-[#6fe3c1]">F{String(runState.profile.deepestFloor).padStart(2, "0")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#7ca394]">TOTAL GOLD GAINED:</span>
                    <span className="font-bold text-[#ffcf4d]">{runState.profile.totalGoldEarned.toLocaleString()}G</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#7ca394]">TOTAL GEMS GAINED:</span>
                    <span className="font-bold text-[#5ec8ff]">{runState.profile.totalDiamondsEarned.toLocaleString()} ◆</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#7ca394]">HUSKS / BOSSES SLAIN:</span>
                    <span className="font-bold text-[#ff8a80]">
                      {Object.values(runState.profile.enemyRecords).reduce((a, b) => a + b.kills, 0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#7ca394]">ITEMS FOUND / MERGED:</span>
                    <span className="font-bold text-[#d4a8ff]">
                      {runState.profile.totalItemsFound} / {runState.profile.totalItemsMerged}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Pages + 5 Chapter Bookmarks (1. MAP, 2. INDEX, 3. SUITS, 4. ENEMIES, 5. BOSSES) */}
              <div className="md:col-span-8 flex flex-col gap-2 min-h-0 overflow-hidden">
                {/* 5 Colored Chapter Bookmarks */}
                <div className="grid grid-cols-5 gap-1 shrink-0">
                  {(
                    [
                      { id: "map", label: "1. MAP" },
                      { id: "index", label: "2. INDEX" },
                      { id: "suits", label: "3. SUITS" },
                      { id: "enemies", label: "4. ENEMIES" },
                      { id: "bosses", label: "5. BOSSES" },
                    ] as const
                  ).map((bm) => (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => setBookChapter(bm.id)}
                      className={`py-1.5 rounded-t-lg text-[10px] font-black border-b-2 transition ${
                        bookChapter === bm.id
                          ? "bg-[#142922] text-[#6fe3c1] border-[#6fe3c1]"
                          : "bg-[#0a120f] text-[#7ca394] border-[#1f362e] hover:text-[#cfe8de]"
                      }`}
                    >
                      {bm.label}
                    </button>
                  ))}
                </div>

                {/* CHAPTER 1: COMPLEX WIREFRAME WORLD MAP (Max's Schematic + Boss Floor vs Next Floor Deploy) */}
                {bookChapter === "map" && (() => {
                  const activeSector = Math.min(11, Math.max(0, Math.ceil(selectedStartFloor / 10)));
                  const highestUnlocked = Math.max(1, ...runState.profile.unlockedSignalLinks);
                  const sectorBossFloor = activeSector >= 1 && activeSector <= 10 ? activeSector * 10 : activeSector === 11 ? 110 : 0;
                  const sectorNextFloor = activeSector >= 1 && activeSector <= 10 ? activeSector * 10 + 1 : activeSector === 11 ? 101 : 1;
                  const bossUnlocked = sectorBossFloor > 0 && runState.profile.unlockedSignalLinks.includes(sectorNextFloor);

                  return (
                    <div className="bg-[#0b1411] border border-[#1f362e] rounded-lg p-2.5 flex flex-col justify-between gap-2 flex-1 min-h-0 overflow-hidden">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-black text-[#6fe3c1]">
                            BTC COMPLEX WORLD MAP (SECTORS 0–11)
                          </div>
                          <div className="text-[10px] text-[#9bc4b4]">
                            Select any unlocked sector to refight its Boss or push deeper!
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {armoryDeployBlocked(runState) && (
                            <div className="text-[10px] font-bold text-[#ffcf56]">Finish or extract the run first.</div>
                          )}
                          {!armoryDeployBlocked(runState) && bossUnlocked && (
                            <button
                              type="button"
                              onClick={() => {
                                deepSignalAudio.playUiChime("extract");
                                setRunState((prev) => startDeepSignalRun(prev, sectorBossFloor));
                                setShowArmory(false);
                                showToast(`CHALLENGING GUARDIAN F${sectorBossFloor}`);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#2b1412] hover:bg-[#3d1c19] border border-[#ff6b5e] text-[#ff9e94] text-[10px] font-black"
                            >
                              ⚔ BOSS F{sectorBossFloor}
                            </button>
                          )}
                          {!armoryDeployBlocked(runState) && (
                          <button
                            type="button"
                            onClick={() => {
                              deepSignalAudio.playUiChime("extract");
                              setRunState((prev) => startDeepSignalRun(prev, selectedStartFloor));
                              setShowArmory(false);
                              showToast(`DEPLOYING TO FLOOR ${String(selectedStartFloor).padStart(2, "0")}`);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#6fe3c1] hover:bg-[#8cf2d4] text-[#06120e] text-[10px] font-black shadow"
                          >
                            ▶ DEPLOY F{String(selectedStartFloor).padStart(2, "0")}
                          </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 flex-1 min-h-0 items-center">
                        <div className="sm:col-span-6 flex justify-center">
                          <ComplexMapCanvas selectedSector={activeSector} highestUnlockedFloor={highestUnlocked} />
                        </div>
                        <div className="sm:col-span-6 grid grid-cols-2 gap-1 max-h-64 overflow-y-auto pr-0.5">
                          {BIOMES.map((b) => {
                            const deployTarget = b.minFloor === 0 ? 1 : b.minFloor;
                            const unlocked = b.minFloor <= 1 || runState.profile.unlockedSignalLinks.includes(deployTarget);
                            const isSelected =
                              (b.minFloor === 0 && selectedStartFloor === 1 && !runState.profile.introWatched) ||
                              (selectedStartFloor >= Math.max(1, b.minFloor) && selectedStartFloor <= b.maxFloor);

                            return (
                              <button
                                key={b.id}
                                type="button"
                                disabled={!unlocked && b.minFloor > 0}
                                onClick={() => {
                                  if (b.minFloor === 0) {
                                    setSelectedStartFloor(1);
                                    setRunState((prev) => ({
                                      ...prev,
                                      profile: { ...prev.profile, introWatched: false },
                                    }));
                                    showToast("SECTOR 0 COURTYARD SELECTED");
                                  } else if (unlocked) {
                                    setSelectedStartFloor(deployTarget);
                                  }
                                }}
                                className={`p-1.5 rounded border text-left transition ${
                                  isSelected
                                    ? "border-[#6fe3c1] bg-[#132922]"
                                    : unlocked || b.minFloor === 0
                                      ? "border-[#253f36] bg-[#080e0c] hover:bg-[#101c18]"
                                      : "border-[#16241f] bg-[#070b0a] opacity-45"
                                }`}
                              >
                                <div className="text-[9px] font-black text-[#e6f5ee] truncate">
                                  S{b.sectorNumber}: {b.name}
                                </div>
                                <div className="text-[8px] font-bold text-[#ffcf4d]">
                                  {unlocked || b.minFloor === 0 ? b.floorRangeLabel : `🔒 Defeat F${b.minFloor - 1}`}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}


                {/* CHAPTER 2: ITEM INDEX (Compact 15x7 Matrix + Live Item-In-Hand Preview & Stats) */}
                {bookChapter === "index" && (
                  <div className="bg-[#0b1411] border border-[#1f362e] rounded-lg p-2 flex flex-col justify-between gap-1.5 flex-1 min-h-0 overflow-hidden">
                    <div className="flex items-center justify-between gap-1 shrink-0">
                      <span className="text-[10px] font-black text-[#6fe3c1]">
                        CATALOG ({runState.profile.discoveredItems.length}/{FULL_ITEM_CATALOG.length})
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {(["all", ...ALL_GEAR_SLOTS] as const).map((slotKey) => (
                          <button
                            key={slotKey}
                            type="button"
                            onClick={() => setIndexSlotFilter(slotKey)}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold border ${
                              indexSlotFilter === slotKey
                                ? "bg-[#6fe3c1] text-[#06120e] border-[#6fe3c1]"
                                : "bg-[#0e1a16] text-[#9bc4b4] border-[#253f36]"
                            }`}
                            >
                              {slotKey === "all" ? "ALL" : SLOT_LABELS[slotKey]}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Compact Zero-Scroll 15-Column Icon Matrix */}
                      <div className="grid grid-cols-15 gap-0.5 flex-1 min-h-0 content-start overflow-y-auto" style={{ gridTemplateColumns: "repeat(15, minmax(0, 1fr))" }}>
                        {filteredCatalog.map((bp) => {
                          const discovered = runState.profile.discoveredItems.includes(bp.baseKey);
                          const isSelected = bp.baseKey === selectedIndexBaseKey;
                          return (
                            <button
                              key={bp.baseKey}
                              type="button"
                              onClick={() => setSelectedIndexBaseKey(bp.baseKey)}
                              className={`h-7 rounded border flex items-center justify-center ${
                                isSelected ? "ring-2 ring-[#ffffff]" : ""
                              } ${
                                discovered
                                  ? `${RARITY_STYLES[bp.rarity].border} ${RARITY_STYLES[bp.rarity].bg}`
                                  : "border-[#182923] bg-[#080e0c] opacity-55"
                              }`}
                            >
                              <div className={discovered ? "" : "brightness-0 invert opacity-25"}>
                                <PixelGearIcon slot={bp.slot} rarity={bp.rarity} weaponType={bp.weaponType} size={16} />
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Selected Item Stats, Found Count & Kills With Item */}
                      {(() => {
                        const discovered = runState.profile.discoveredItems.includes(selectedIndexBlueprint.baseKey);
                        const foundTimes = runState.profile.itemFoundCount[selectedIndexBlueprint.baseKey] ?? 0;
                        const killsWithItem = runState.profile.itemKillsCount[selectedIndexBlueprint.baseKey] ?? 0;
                        return (
                          <div className="p-2 rounded bg-[#080e0c] border border-[#1f362e] flex items-center justify-between gap-2 shrink-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className={discovered ? "" : "brightness-0 invert opacity-30"}>
                                <PixelGearIcon
                                  slot={selectedIndexBlueprint.slot}
                                  rarity={selectedIndexBlueprint.rarity}
                                  weaponType={selectedIndexBlueprint.weaponType}
                                  size={28}
                                />
                              </div>
                              <div className="min-w-0">
                                <div className={`text-xs font-black truncate ${discovered ? RARITY_STYLES[selectedIndexBlueprint.rarity].text : "text-[#6d8f82]"}`}>
                                  {discovered ? selectedIndexBlueprint.name : "??? UNDISCOVERED RELIC"}
                                </div>
                                <div className="text-[10px] text-[#9bc4b4]">
                                  {selectedIndexBlueprint.rarity.toUpperCase()} {SLOT_LABELS[selectedIndexBlueprint.slot]} ·{" "}
                                  {selectedIndexPreviewGear.attackBonus > 0 ? `+${selectedIndexPreviewGear.attackBonus} ATK ` : ""}
                                  {selectedIndexPreviewGear.healthBonus > 0 ? `+${selectedIndexPreviewGear.healthBonus} HP ` : ""}
                                  {selectedIndexPreviewGear.guardBonus > 0 ? `+${selectedIndexPreviewGear.guardBonus} STA ` : ""}
                                  {selectedIndexPreviewGear.agilityBonus > 0 ? `+${selectedIndexPreviewGear.agilityBonus} SPD` : ""}
                                </div>
                              </div>
                            </div>

                            <div className="text-right text-[10px] shrink-0">
                              <div className="text-[#ffcf4d] font-bold">FOUND: {foundTimes}x</div>
                              <div className="text-[#ff8a80] font-bold">SLAIN WITH IT: {killsWithItem}</div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* CHAPTER 3: 10 MILESTONE SUITS (Unlocked Every 10 Floors + History & Tiny Buffs) */}
                  {bookChapter === "suits" && (
                    <div className="bg-[#0b1411] border border-[#1f362e] rounded-lg p-2.5 flex flex-col justify-between gap-2 flex-1 min-h-0 overflow-hidden">
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                        {SURVEYOR_SKINS.map((sk) => {
                          const unlocked =
                            runState.profile.unlockedSkins.includes(sk.id) ||
                            runState.profile.deepestFloor >= sk.unlockFloor;
                          const active = runState.profile.activeSkin === sk.id;
                          const selected = previewSuitId === sk.id;
                          return (
                            <button
                              key={sk.id}
                              type="button"
                              onClick={() => setPreviewSuitId(sk.id)}
                              className={`p-1.5 rounded border text-left flex flex-col justify-between ${
                                selected
                                  ? "border-[#ffcf56] bg-[#1c1a0e]"
                                  : active
                                    ? "border-[#6fe3c1] bg-[#132922]"
                                    : unlocked
                                      ? "border-[#253f36] bg-[#080e0c]"
                                      : "border-[#16241f] bg-[#070b0a] opacity-55"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span
                                  className="w-3 h-3 rounded-sm border border-black"
                                  style={{ backgroundColor: sk.body }}
                                />
                                <span className="text-[9px] font-black text-[#ffcf4d]">F{sk.unlockFloor}</span>
                              </div>
                              <div className="text-[9px] font-extrabold text-[#e6f5ee] truncate mt-1">
                                {sk.name}
                              </div>
                              <div className="text-[8px] text-[#6fe3c1] truncate">{sk.buffLabel}</div>
                            </button>
                          );
                        })}
                      </div>

                      {(() => {
                        const suit = SURVEYOR_SKINS.find((s) => s.id === previewSuitId) ?? SURVEYOR_SKINS[0]!;
                        const unlocked =
                          runState.profile.unlockedSkins.includes(suit.id) ||
                          runState.profile.deepestFloor >= suit.unlockFloor;
                        const active = runState.profile.activeSkin === suit.id;
                        return (
                          <div className="p-2.5 rounded bg-[#080e0c] border border-[#1f362e] flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-black text-[#ffdf6b]">
                                {suit.name} · <span className="text-[#6fe3c1]">{suit.buffLabel}</span>
                              </div>
                              <div className="text-[10px] text-[#a5ccc0] mt-0.5 leading-snug">
                                {suit.history}
                              </div>
                              <div className="text-[9px] text-[#7ca394] mt-1">
                                UNLOCK CONDITION: {suit.unlockNote}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!unlocked || active}
                              onClick={() => {
                                updateProfile(setSurveyorSkin(runState.profile, suit.id));
                                deepSignalAudio.playUiChime("upgrade");
                                showToast(`EQUIPPED ${suit.name}`);
                              }}
                              className={`px-3.5 py-2 rounded-lg text-[10px] font-black shrink-0 ${
                                active
                                  ? "bg-[#19382e] text-[#6fe3c1] border border-[#6fe3c1]"
                                  : unlocked
                                    ? "bg-[#6fe3c1] hover:bg-[#8cf2d4] text-[#06120e]"
                                    : "bg-[#141f1c] text-[#5c736b]"
                              }`}
                            >
                              {active ? "EQUIPPED" : unlocked ? "EQUIP SUIT" : "LOCKED"}
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* CHAPTER 4: ALL 8 ENEMIES (Sprite Always Visible; Lore & Combat Intel Locked Until Defeated) */}
                  {bookChapter === "enemies" && (
                    <div className="bg-[#0b1411] border border-[#1f362e] rounded-lg p-2.5 flex flex-col justify-between gap-2 flex-1 min-h-0 overflow-hidden">
                      <div className="grid grid-cols-3 sm:grid-cols-9 gap-1">
                        {(["stalker", "brute", "archer", "phaser", "flyer", "bandit", "burrower", "mimic", "demodrone"] as const).map((eid) => {
                          const entry = ENEMY_LORE_CODEX[eid];
                          const selected = selectedEnemyCodexId === eid;
                          return (
                            <button
                              key={eid}
                              type="button"
                              onClick={() => setSelectedEnemyCodexId(eid)}
                              className={`py-1 px-1 rounded border text-[8px] font-black truncate ${
                                selected
                                  ? "border-[#6fe3c1] bg-[#132922] text-[#6fe3c1]"
                                  : "border-[#253f36] bg-[#080e0c] text-[#9bc4b4]"
                              }`}
                            >
                              {entry.title.replace("Husk ", "").replace("Mutant ", "")}
                            </button>
                          );
                        })}
                      </div>

                      {(() => {
                        const entry = ENEMY_LORE_CODEX[selectedEnemyCodexId];
                        const rec = runState.profile.enemyRecords[selectedEnemyCodexId] ?? {
                          kills: 0,
                          deathsTo: 0,
                          goldDropped: 0,
                          gemsDropped: 0,
                        };
                        const unlocked = rec.kills > 0;
                        return (
                          <div className="p-3 rounded bg-[#080e0c] border border-[#1f362e] flex flex-col sm:flex-row items-center gap-3 flex-1">
                            <EnemyMiniPreviewCanvas enemyKind={selectedEnemyCodexId} />
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-sm font-black text-[#e6f5ee]">{entry.title}</div>
                                <span className="px-2 py-0.5 rounded bg-[#132922] border border-[#2f5749] text-[9px] font-black text-[#6fe3c1]">
                                  {entry.role.toUpperCase()}
                                </span>
                              </div>
                              {unlocked ? (
                                <>
                                  <p className="text-[10px] text-[#a5ccc0] leading-snug">{entry.lore}</p>
                                  <div className="p-1.5 rounded bg-[#0d1915] border border-[#25453a] text-[10px] text-[#ffdf6b] leading-snug">
                                    <strong>WHAT THEY CAN DO:</strong> {entry.combatIntel}
                                  </div>
                                </>
                              ) : (
                                <div className="p-2.5 rounded bg-[#0d1412] border border-[#1f332c] text-[10px] text-[#7ca394] italic">
                                  🔒 Defeat at least 1 <strong>{entry.title}</strong> in combat to unlock its Lore and Combat Intel!
                                </div>
                              )}
                              <div className="grid grid-cols-4 gap-1.5 pt-1 text-[10px]">
                                <div className="p-1.5 rounded bg-[#0d1714] border border-[#1f362e]">
                                  <div className="text-[#7ca394] text-[8px]">SLAIN</div>
                                  <div className="font-black text-[#6fe3c1]">{rec.kills}</div>
                                </div>
                                <div className="p-1.5 rounded bg-[#0d1714] border border-[#1f362e]">
                                  <div className="text-[#7ca394] text-[8px]">DEATHS TO</div>
                                  <div className="font-black text-[#ff786b]">{rec.deathsTo}</div>
                                </div>
                                <div className="p-1.5 rounded bg-[#0d1714] border border-[#1f362e]">
                                  <div className="text-[#7ca394] text-[8px]">GOLD LOOT</div>
                                  <div className="font-black text-[#ffcf4d]">{rec.goldDropped}G</div>
                                </div>
                                <div className="p-1.5 rounded bg-[#0d1714] border border-[#1f362e]">
                                  <div className="text-[#7ca394] text-[8px]">GEMS / TIER</div>
                                  <div className="font-black text-[#5ec8ff]">
                                    {rec.gemsDropped}◆ {rec.bestRarity ? `(${rec.bestRarity.slice(0, 3)})` : ""}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* CHAPTER 5: ALL 11 SECTOR BOSSES (Sprite Always Visible; Lore & Combat Intel Locked Until Defeated) */}
                  {bookChapter === "bosses" && (
                    <div className="bg-[#0b1411] border border-[#1f362e] rounded-lg p-2.5 flex flex-col justify-between gap-2 flex-1 min-h-0 overflow-hidden">
                      <div className="grid grid-cols-6 sm:grid-cols-11 gap-1">
                        {Array.of(10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110).map((fl) => {
                          const selected = selectedBossFloor === fl;
                          const rec = runState.profile.enemyRecords[`boss-${fl}`];
                          const unlocked = (rec?.kills ?? 0) > 0 || runState.profile.unlockedSignalLinks.includes(fl + 1);
                          return (
                            <button
                              key={fl}
                              type="button"
                              onClick={() => setSelectedBossFloor(fl)}
                              className={`py-1 rounded border text-[9px] font-black ${
                                selected
                                  ? "border-[#ffcf56] bg-[#241e0d] text-[#ffdf6b]"
                                  : unlocked
                                    ? "border-[#2b4a3f] bg-[#0e1a16] text-[#9bc4b4]"
                                    : "border-[#16241f] bg-[#070b0a] text-[#4e695f]"
                              }`}
                            >
                              F{fl}
                            </button>
                          );
                        })}
                      </div>

                      {(() => {
                        const bossSpec = getBossSpecForFloor(selectedBossFloor);
                        const tape = SIGNAL_TAPES_DB.find((t) => t.floorFound === selectedBossFloor);
                        const rec = runState.profile.enemyRecords[`boss-${selectedBossFloor}`] ?? {
                          kills: 0,
                          deathsTo: 0,
                          goldDropped: 0,
                          gemsDropped: 0,
                        };
                        const unlocked =
                          rec.kills > 0 ||
                          (tape && runState.profile.decodedTapes.includes(tape.id)) ||
                          runState.profile.unlockedSignalLinks.includes(selectedBossFloor + 1);

                        return (
                          <div className="p-3 rounded bg-[#080e0c] border border-[#1f362e] flex flex-col sm:flex-row items-center gap-3 flex-1">
                            <BossMiniPreviewCanvas bossSpec={bossSpec} />
                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="text-sm font-black text-[#ffdf6b]">
                                {bossSpec.name} <span className="text-[10px] text-[#6fe3c1]">(FLOOR {selectedBossFloor})</span>
                              </div>
                              <div className="text-[10px] font-bold text-[#9bc4b4]">
                                {bossSpec.title} · {bossSpec.abilityLabel}
                              </div>
                              {unlocked ? (
                                <p className="text-[10px] text-[#a5ccc0] leading-snug">
                                  {tape
                                    ? `“${tape.transcript}”`
                                    : "A fourth-dimensional entity that imitates the beings in our dimension. Chase him through the endless Digital Complex!"}
                                </p>
                              ) : (
                                <div className="p-2 rounded bg-[#0d1412] border border-[#1f332c] text-[10px] text-[#7ca394] italic">
                                  🔒 Defeat <strong>{bossSpec.name}</strong> on Floor {selectedBossFloor} to decode its Lore &amp; Combat Intel!
                                </div>
                              )}
                              <div className="grid grid-cols-4 gap-1.5 pt-1 text-[10px]">
                                <div className="p-1.5 rounded bg-[#0d1714] border border-[#1f362e]">
                                  <div className="text-[#7ca394] text-[8px]">VICTORIES</div>
                                  <div className="font-black text-[#6fe3c1]">{rec.kills}</div>
                                </div>
                                <div className="p-1.5 rounded bg-[#0d1714] border border-[#1f362e]">
                                <div className="text-[#7ca394] text-[8px]">DEATHS TO</div>
                                  <div className="font-black text-[#ff786b]">{rec.deathsTo}</div>
                                </div>
                                <div className="p-1.5 rounded bg-[#0d1714] border border-[#1f362e]">
                                  <div className="text-[#7ca394] text-[8px]">GOLD LOOT</div>
                                  <div className="font-black text-[#ffcf4d]">{rec.goldDropped}G</div>
                                </div>
                                <div className="p-1.5 rounded bg-[#0d1714] border border-[#1f362e]">
                                  <div className="text-[#7ca394] text-[8px]">GEMS / TIER</div>
                                  <div className="font-black text-[#5ec8ff]">
                                    {rec.gemsDropped}◆ {rec.bestRarity ? `(${rec.bestRarity.slice(0, 3)})` : ""}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

export default BuriedComplexGame;
