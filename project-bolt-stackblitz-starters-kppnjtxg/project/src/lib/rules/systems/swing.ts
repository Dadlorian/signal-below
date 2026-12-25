// The hero's swing, in today's order: crates and props first, then every enemy in reach
// (the training dummy, the floor 70 boss blink, damage, push, and the kill in kill-rewards.ts).
import type { DeepSignalRun, Enemy, EngineTools, PlayerInput } from "../../deep-signal-engine";
import type { Frame } from "./frame";
import { rewardKill } from "./kill-rewards";
import { farBlinkSpot } from "../../boss-abilities-late";
import { swingBlockedByWall } from "../../projectile-rules";
import { dice } from "../../dice";
import { BALANCE, msg } from "../../../config";

type SwingSpec = ReturnType<EngineTools["getWeaponSwingSpec"]>;

/** Swing: if the attack button was let go, swing the weapon at props and enemies. */
export function swingWeapon(state: DeepSignalRun, _input: PlayerInput, _deltaMs: number, f: Frame) {
  const { player, particles, combatPopups, props } = f;
  const { getWeaponSwingSpec, spawnHitSparks, nextId } = f.tools;
  if (f.triggerSwing && player.attackCooldownMs <= 0) {
    const swing = getWeaponSwingSpec(state.equippedGear.weapon?.weaponType);
    player.attackMs = f.isChargedSwing ? 210 : 155;
    player.attackCooldownMs = swing.cooldown;
    player.lastSwingCharged = f.isChargedSwing;

    if (f.isChargedSwing) {
      spawnHitSparks(particles, player.x + player.facingX * 20, player.y + player.facingY * 20, "#ffcf56", 12, 145);
      combatPopups.push({ id: nextId(), x: player.x, y: player.y - 26, text: msg("popup.charge_cleave", "2X CHARGE CLEAVE!"), color: "#ffcf56", lifeMs: 650 });
    }

    const effectiveRange = f.isChargedSwing ? swing.range + 16 : swing.range;
    const effectiveCone = f.isChargedSwing ? -0.35 : swing.coneDot;

    hitProps(f, effectiveRange);

    const swingRoom = { ...state.currentRoom, props }; // props broken by this swing no longer block it
    f.enemies = f.enemies
      .map((enemy) => hitEnemy(state, enemy, f, swing, effectiveRange, effectiveCone, swingRoom))
      .filter((e): e is Enemy => e !== null);
  }
}

/** Props: crates in reach take damage; a broken one gives stamina, maybe a full heal, gold or a gem. */
function hitProps(f: Frame, effectiveRange: number) {
  const { player, particles, combatPopups, props, pickups, computed, floor } = f;
  const { spawnHitSparks, spawnLootBounce, nextId } = f.tools;
  for (const prop of props) {
    if (prop.broken) continue;
    const dist = Math.hypot(prop.x - player.x, prop.y - player.y);
    if (dist <= effectiveRange + prop.radius) {
      prop.health -= Math.max(10, Math.round(computed.totalAttack * (f.isChargedSwing ? 1.5 : 0.7)));
      spawnHitSparks(particles, prop.x, prop.y, prop.kind === "pipe-tree" ? "#63d2ff" : "#f5b971", 7, 95);
      if (prop.health <= 0) {
        prop.broken = true;
        player.stamina = Math.min(player.maxStamina, player.stamina + 8);
        if (dice.roll() < BALANCE.healing.crateFullHealChance) {
          player.health = player.maxHealth;
          spawnHitSparks(particles, player.x, player.y, "#69f0ae", 16, 130);
          combatPopups.push({ id: nextId(), x: prop.x, y: prop.y - 22, text: msg("popup.full_heal", "100% FULL HEAL!"), color: "#69f0ae", lifeMs: 850 });
        } else {
          combatPopups.push({ id: nextId(), x: prop.x, y: prop.y - 14, text: msg("popup.stamina_boost", "+8 STA"), color: "#6fe3c1", lifeMs: 520 });
        }
        if (dice.roll() < BALANCE.rewards.crateGoldChance) spawnLootBounce(pickups, prop.x, prop.y, { goldAmount: Math.round((BALANCE.rewards.crateGold + Math.floor(floor * BALANCE.rewards.crateGoldPerFloor)) * computed.goldMultiplier) });
        if (dice.roll() < BALANCE.rewards.crateGemChance) spawnLootBounce(pickups, prop.x, prop.y, { diamondAmount: 1 });
      }
    }
  }
}

/** One enemy: is it in reach and in front, then damage and push it (null when it dies). */
function hitEnemy(state: DeepSignalRun, enemy: Enemy, f: Frame, swing: SwingSpec, effectiveRange: number, effectiveCone: number, swingRoom: DeepSignalRun["currentRoom"]): Enemy | null {
  const { player, particles, combatPopups, computed, floor } = f;
  const { normalized, moveCharacter, findClearEnemySpawn, spawnHitSparks, nextId, WORLD_WIDTH } = f.tools;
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

  if (enemy.kind === "dummy") return hitTrainingDummy(enemy, f);

  if (enemy.kind === "boss" && enemy.bossSpec?.archetype === "vanguard-70") {
    const blink = farBlinkSpot(() => findClearEnemySpawn(state.currentRoom, 22, 220, WORLD_WIDTH - 90), player.x, player.y);
    spawnHitSparks(particles, enemy.x, enemy.y, "#d9a066", 14, 140);
    enemy = { ...enemy, x: blink.x, y: blink.y };
  }

  const crit = dice.roll() < 0.18;
  const bruteArmorFactor = enemy.kind === "brute" ? 0.78 : 1;
  const chargeMult = f.isChargedSwing ? 2.0 : 1.0;
  const finalDamage = Math.max(4, Math.round(computed.totalAttack * swing.damageMult * chargeMult * bruteArmorFactor * (crit ? 1.5 : 1)));
  const push = (enemy.kind === "boss" ? swing.knockback * 0.2 : swing.knockback) * (f.isChargedSwing ? 1.45 : 1);
  const pushed = moveCharacter(enemy.x, enemy.y, toEnemy.x * push, toEnemy.y * push, state.currentRoom, enemy.kind === "boss" ? 20 : 12);
  const nextHp = enemy.health - finalDamage;
  f.hitstopMs = enemy.kind === "boss" ? 26 : f.isChargedSwing ? 22 : 14;
  f.lastHitSound = { kind: "hit", seq: (f.lastHitSound?.seq ?? 0) + 1 };
  spawnHitSparks(particles, enemy.x, enemy.y, f.isChargedSwing || crit ? "#ffcf56" : "#ff6b6b", f.isChargedSwing ? 11 : 6, 140);
  combatPopups.push({ id: nextId(), x: enemy.x, y: enemy.y - 18, text: (f.isChargedSwing ? "2X -" : crit ? "CRIT -" : "-") + finalDamage, color: f.isChargedSwing || crit ? "#ffcf56" : "#ffffff", lifeMs: 650 });

  const enemyRecordKey = enemy.kind === "boss" ? `boss-${floor}` : enemy.kind;
  if (nextHp <= 0) {
    rewardKill(enemy, f, enemyRecordKey);
    return null;
  }
  return { ...enemy, x: pushed.x, y: pushed.y, health: nextHp, hitFlashMs: 130, windupMs: enemy.kind === "boss" ? enemy.windupMs : 0 };
}

/** Training dummy: it hops away and talks; hits count for tutorial steps 1 and 2. */
function hitTrainingDummy(enemy: Enemy, f: Frame): Enemy {
  const { player, particles, combatPopups, computed, isTraining } = f;
  const { findDummyTeleportSpot, spawnHitSparks, nextId, CHARGE_FULL_MS } = f.tools;
  const dmg = Math.max(8, Math.round(computed.totalAttack * (f.isChargedSwing ? 2 : 1)));
  const nextSpot = findDummyTeleportSpot(enemy.x, enemy.y, player.x, player.y);
  spawnHitSparks(particles, enemy.x, enemy.y, "#63d2ff", 14, 140);
  f.lastHitSound = { kind: "hit", seq: (f.lastHitSound?.seq ?? 0) + 1 };
  combatPopups.push({ id: nextId(), x: enemy.x, y: enemy.y - 20, text: f.isChargedSwing ? msg("popup.charge_hit", `2X CHARGE -${dmg}!`, { dmg }) : `-${dmg}!`, color: f.isChargedSwing ? "#ffcf56" : "#63d2ff", lifeMs: 650 });

  if (isTraining && f.tutorialStep === 1 && !f.isChargedSwing) {
    f.tutorialReps += 1;
    if (f.tutorialReps >= 3) {
      f.tutorialStep = 2;
      f.tutorialReps = 0;
      f.dummySpeech = msg("tutorial.dummy.step2_intro", `TCH... PURE LUCK. HOLD LEFT-CLICK FOR ${(CHARGE_FULL_MS / 1000).toFixed(1)}s UNTIL YOU GLOW GOLD, THEN RELEASE (0/3)!`, { secs: (CHARGE_FULL_MS / 1000).toFixed(1) });
    } else {
      f.dummySpeech = msg("tutorial.dummy.step1_progress", `OW! HEY, THAT ACTUALLY HURT! LUCKY SHOT—LEFT-CLICK AGAIN (${f.tutorialReps}/3)!`, { reps: f.tutorialReps });
    }
  } else if (isTraining && f.tutorialStep === 2 && f.isChargedSwing) {
    f.tutorialReps += 1;
    if (f.tutorialReps >= 3) {
      f.tutorialStep = 3;
      f.tutorialReps = 0;
      f.dummySpeech = msg("tutorial.dummy.step3_intro", "STOP IT, I'M MADE OF BURLAP! PRESS SPACE TO DASH PAST ME (0/3)!");
    } else {
      f.dummySpeech = msg("tutorial.dummy.step2_progress", `OUCH!! QUIT SWINGING SO HARD! DO THAT 2X CHARGE AGAIN (${f.tutorialReps}/3)!`, { reps: f.tutorialReps });
    }
  }
  return { ...enemy, x: nextSpot.x, y: nextSpot.y, hitFlashMs: 160 };
}
