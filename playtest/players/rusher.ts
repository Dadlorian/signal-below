// RUSHER: runs deep as fast as it can and never banks early. Puts every gold piece into the weapon.
// One of the Field Test's five shipped players (moved here from deploy/tests/field/personas.ts, same code).
// Copy it to make your own:  node playtest/playtest.mjs new player <name>
import { BOTS, equipBest, upgradeAllInto, type Player, type TownAction } from "@field/kit";

const player: Player = {
  name: "rusher",
  about: "dives deep as fast as it can, never banks early, all gold into the weapon",
  builtOn: "deep-diver",
  makeBot: () => BOTS["deep-diver"]!(),
  onFloorClear: () => "descend",
  town(state) { const actions: TownAction[] = []; state = equipBest(state, actions); state = upgradeAllInto(state, "weapon", actions); return { state, actions }; },
};
export default player;
