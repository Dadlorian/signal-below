// The hero's part of a step, in today's order: timers, aim, dash, guard, walk, attack button.
// Each one changes f.player (the hero copy for this step) like the old long step did.
import type { DeepSignalRun, PlayerInput } from "../../deep-signal-engine";
import type { Frame } from "./frame";
import { msg } from "../../../config";

/** Player timers: attack, dash and invincible timers count down. */
export function tickPlayerTimers(_state: DeepSignalRun, _input: PlayerInput, deltaMs: number, f: Frame) {
  const { player } = f;
  player.attackCooldownMs = Math.max(0, player.attackCooldownMs - deltaMs);
  player.attackMs = Math.max(0, player.attackMs - deltaMs);
  player.dodgeCooldownMs = Math.max(0, player.dodgeCooldownMs - deltaMs);
  player.dodgeMs = Math.max(0, player.dodgeMs - deltaMs);
  player.invulnerableMs = Math.max(0, player.invulnerableMs - deltaMs);
}

/** Aim: the hero faces where he looks, or else where he walks. */
export function aimPlayer(_state: DeepSignalRun, input: PlayerInput, _deltaMs: number, f: Frame) {
  const { player, hasLook, hasMove } = f;
  const { normalized } = f.tools;
  if (hasLook) {
    const dir = normalized(input.lookX, input.lookY, player.facingX, player.facingY);
    player.facingX = dir.x;
    player.facingY = dir.y;
  } else if (hasMove) {
    const dir = normalized(input.moveX, input.moveY, player.facingX, player.facingY);
    player.facingX = dir.x;
    player.facingY = dir.y;
  }
}

/** Dash: a new press of dodge starts an invincible dash (and counts for tutorial step 3). */
export function dodge(state: DeepSignalRun, input: PlayerInput, _deltaMs: number, f: Frame) {
  const { player, hasMove, particles, combatPopups, isTraining } = f;
  const { normalized, spawnHitSparks, nextId } = f.tools;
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
    combatPopups.push({ id: nextId(), x: player.x, y: player.y - 20, text: msg("popup.invincible_dash", "INVINCIBLE DASH"), color: "#63d2ff", lifeMs: 520 });
    if (isTraining && f.tutorialStep === 3 && !f.dummyGone) {
      f.tutorialReps += 1;
      if (f.tutorialReps >= 3) {
        f.tutorialStep = 4;
        f.tutorialReps = 0;
        f.dummySpeech = msg("tutorial.dummy.step4_intro", "ENOUGH! DODGE THIS—HOLD RIGHT-CLICK TO SHIELD-BLOCK MY BOLTS (0/3)!");
      } else {
        f.dummySpeech = msg("tutorial.dummy.step3_progress", `GRR! TOO FAST—STOP SHOWING OFF! PRESS SPACE TO DASH (${f.tutorialReps}/3)!`, { reps: f.tutorialReps });
      }
    }
  }
}

/** Guard: holding guard raises the shield and uses stamina; otherwise stamina comes back. */
export function guard(_state: DeepSignalRun, input: PlayerInput, deltaMs: number, f: Frame) {
  const { player, seconds } = f;
  const wantsGuard = input.guard && player.stamina > 3 && player.dodgeMs <= 0;
  if (wantsGuard && !player.guarding) player.guardHeldMs = 0;
  else if (wantsGuard) player.guardHeldMs += deltaMs;
  player.guarding = wantsGuard;
  player.stamina = player.guarding ? Math.max(0, player.stamina - 10 * seconds) : Math.min(player.maxStamina, player.stamina + 16 * seconds);
}

/** Walk: the hero moves (dash speed while dashing, slower while guarding or charging). */
export function movePlayer(state: DeepSignalRun, input: PlayerInput, _deltaMs: number, f: Frame) {
  const { player, hasMove, seconds, computed } = f;
  const { normalized, moveCharacter } = f.tools;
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
}

/** Attack button: holding charges the swing, letting go swings (a full charge is a 2x cleave). */
export function readAttackButton(state: DeepSignalRun, input: PlayerInput, deltaMs: number, f: Frame) {
  const { player } = f;
  const { CHARGE_FULL_MS } = f.tools;
  if (input.attack) {
    player.chargeHoldMs = Math.min(CHARGE_FULL_MS + 400, player.chargeHoldMs + deltaMs);
  } else if (state.attackWasDown && player.attackCooldownMs <= 0) {
    f.triggerSwing = true;
    f.isChargedSwing = player.chargeHoldMs >= CHARGE_FULL_MS;
    player.chargeHoldMs = 0;
  } else if (!input.attack) {
    player.chargeHoldMs = 0;
  }
}
