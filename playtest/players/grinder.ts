// GRINDER: pushes one floor past its own best, then banks. Sells Common gear when the vault gets full.
// One of the Field Test's five shipped players (moved here from deploy/tests/field/personas.ts, same code).
import { careful, equipBest, spreadGold, sellCommons, type Player, type TownAction } from "@field/kit";

const player: Player = {
  name: "grinder",
  about: "pushes one floor past its best, then banks; sells Commons when the vault is full",
  builtOn: "careful",
  makeBot: () => careful("grinder", () => "descend"),
  // pushes ONE floor past its own best (and at least 2 past the start), then banks. Integrator change: "2 floors past
  // the start" alone kept it on floors 1-3 for ever (links only unlock after bosses), so it never got past floor 4.
  onFloorClear: (run, startFloor, startDeepest) => (run.roomIndex + 1 >= Math.max(startFloor + 2, startDeepest + 1) ? "extract" : "descend"),
  town(state) { const actions: TownAction[] = []; state = equipBest(state, actions); state = spreadGold(state, actions); state = sellCommons(state, actions); return { state, actions }; },
};
export default player;
