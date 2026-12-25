// CAREFUL: fights carefully and banks (EXTRACT) when its health is low. Spreads gold over all slots.
// One of the Field Test's five shipped players (moved here from deploy/tests/field/personas.ts, same code).
import { BOTS, equipBest, spreadGold, lowHp, type Player, type TownAction } from "@field/kit";

const player: Player = {
  name: "careful",
  about: "fights carefully, banks when health is low, spreads gold over all slots",
  builtOn: "careful",
  makeBot: () => BOTS.careful!(),
  onFloorClear: (run) => (lowHp(run) ? "extract" : "descend"),
  town(state) { const actions: TownAction[] = []; state = equipBest(state, actions); state = spreadGold(state, actions); return { state, actions }; },
};
export default player;
