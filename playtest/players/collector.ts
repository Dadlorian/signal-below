// COLLECTOR: fights like careful, but walks to loot, props and chests whenever no enemy is close.
// Banks the haul once it has beaten its own best floor. Spreads gold over all slots.
// One of the Field Test's five shipped players (moved here from deploy/tests/field/personas.ts, same code).
import { IDLE, careful, nearest, walk, tap, norm, chest, equipBest, spreadGold, lowHp, lowestUpgradeCost, type Player, type TownAction, type Bot, type Mem, type Input } from "@field/kit";

// ---------- collector: careful fighting, plus a loot goal when no enemy is within 120 px ----------
const LOOT_CALM_PX = 120;
const LOOT_GIVE_UP_MS = 20_000; // our choice: stop chasing loot on a floor after 20 s of trying (an unreachable prop would get it stuck)

function collectorBot(): Bot {
  const base = careful("collector", () => "descend");
  let floor = -1, lootMs = 0;
  return {
    name: "collector",
    input(run: any, mem: Mem): Input {
      if (run.roomIndex !== floor) { floor = run.roomIndex; lootMs = 0; }
      const near = nearest(run);
      if ((near && near.d < LOOT_CALM_PX) || lootMs >= LOOT_GIVE_UP_MS) return base.input(run, mem);
      const p = run.player;
      let goal: { x: number; y: number; kind: "pickup" | "prop" | "chest"; r: number } | null = null, gd = Infinity;
      for (const pk of run.pickups) { const d = Math.hypot(pk.x - p.x, pk.y - p.y); if (d < gd) { gd = d; goal = { x: pk.x, y: pk.y, kind: "pickup", r: 0 }; } }
      if (!goal) for (const pr of run.currentRoom.props) { if (pr.broken) continue; const d = Math.hypot(pr.x - p.x, pr.y - p.y); if (d < gd) { gd = d; goal = { x: pr.x, y: pr.y, kind: "prop", r: pr.radius }; } }
      const c = run.currentRoom.rareChest;
      if (!goal && c && !c.opened) { gd = Math.hypot(c.x - p.x, c.y - p.y); goal = { x: c.x, y: c.y, kind: "chest", r: 0 }; }
      if (!goal) return base.input(run, mem);
      lootMs += 16;
      mem.frame++;
      const w = walk(run, mem, null, 0, goal);
      const look = norm(goal.x - p.x, goal.y - p.y);
      if (goal.kind === "prop" && gd <= 40 + goal.r) return { ...IDLE, lookX: look.x, lookY: look.y, attack: tap(mem) };
      if (goal.kind === "chest" && gd <= (chest.CHEST_OPEN_RADIUS ?? 38) - 6) return { ...IDLE, lookX: look.x, lookY: look.y, interact: tap(mem) };
      return { ...IDLE, moveX: w.mx, moveY: w.my, lookX: w.look.x, lookY: w.look.y };
    },
    onFloorClear: () => "descend",
  };
}

const player: Player = {
  name: "collector",
  about: "fights carefully, picks up every loot, prop and chest when no enemy is close",
  builtOn: "careful",
  makeBot: collectorBot,
  // banks the haul once it has beaten its own best floor (integrator change: banking at the first full bag, as first
  // written, extracted on floor 1-3 every run, because links only unlock after bosses, so it never got past floor 4)
  onFloorClear: (run, _start, startDeepest) => (lowHp(run) || (run.roomIndex + 1 > startDeepest && (run.carriedGear.length >= 3 || run.carriedGold >= lowestUpgradeCost(run))) ? "extract" : "descend"),
  town(state) { const actions: TownAction[] = []; state = equipBest(state, actions); state = spreadGold(state, actions); return { state, actions }; },
};
export default player;
