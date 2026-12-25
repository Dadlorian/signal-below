// MASHER: just mashes the buttons. A BASELINE (baseline: true): the Field Test uses it to ask "does careful play
// beat button-mashing?". Baseline players are left out of "all" and of the pooled numbers.
// One of the Field Test's five shipped players (moved here from deploy/tests/field/personas.ts, same code).
import { BOTS, equipBest, type Player, type TownAction } from "@field/kit";

const player: Player = {
  name: "masher",
  about: "mashes buttons, to compare with (not a real way to play)",
  builtOn: "masher",
  baseline: true,
  makeBot: () => BOTS.masher!(),
  onFloorClear: () => "descend",
  town(state) { const actions: TownAction[] = []; state = equipBest(state, actions); return { state, actions }; },
};
export default player;
