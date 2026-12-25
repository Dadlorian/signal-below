// Loot on the floor: it slides and bounces, the magnet pulls it in when the hero is near,
// and touching it picks it up (gold, gems or gear go into the carried pack).
import type { DeepSignalRun, PlayerInput } from "../../deep-signal-engine";
import type { Frame } from "./frame";
import { clamp } from "../numbers";
import { msg } from "../../../config";

/** Pickups: move every loot drop and collect the ones the hero touches. */
export function collectPickups(_state: DeepSignalRun, _input: PlayerInput, _deltaMs: number, f: Frame) {
  const { player, seconds, pickups, carriedGear, remainingPickups, combatPopups } = f;
  const { normalized, nextId, recordDiscoveredItem, PLAYER_RADIUS, WORLD_WIDTH, WORLD_HEIGHT } = f.tools;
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
        f.carriedGold += pk.goldAmount;
        f.profile = { ...f.profile, totalGoldEarned: f.profile.totalGoldEarned + pk.goldAmount };
        f.lastPickupSound = { kind: "gold", seq: (f.lastPickupSound?.seq ?? 0) + 1 };
        combatPopups.push({ id: nextId(), x: player.x, y: player.y - 22, text: msg("popup.gold_pickup", `+${pk.goldAmount} GOLD`, { n: pk.goldAmount }), color: "#ffcf56", lifeMs: 600 });
      } else if (pk.diamondAmount) {
        f.carriedDiamonds += pk.diamondAmount;
        f.profile = { ...f.profile, totalDiamondsEarned: f.profile.totalDiamondsEarned + pk.diamondAmount };
        f.lastPickupSound = { kind: "diamond", seq: (f.lastPickupSound?.seq ?? 0) + 1 };
        combatPopups.push({ id: nextId(), x: player.x, y: player.y - 22, text: msg("popup.gem_pickup", `+${pk.diamondAmount} GEM`, { n: pk.diamondAmount }), color: "#63d2ff", lifeMs: 680 });
      } else if (pk.item) {
        carriedGear.push(pk.item);
        f.profile = recordDiscoveredItem(f.profile, pk.item.baseKey, pk.item.count);
        f.lastPickupSound = { kind: "gear", seq: (f.lastPickupSound?.seq ?? 0) + 1 };
        combatPopups.push({ id: nextId(), x: player.x, y: player.y - 24, text: pk.item.name, color: "#79f2cc", lifeMs: 750 });
      }
    } else {
      remainingPickups.push({ ...pk, x: mx, y: my, z: nz, vx: nz > 0 ? pk.vx * 0.96 : pk.vx * 0.78, vy: nz > 0 ? pk.vy * 0.96 : pk.vy * 0.78, vz: nz > 0 ? pk.vz - 460 * seconds : 0 });
    }
  }
}
