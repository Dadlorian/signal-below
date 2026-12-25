// A NEW PLAYER TYPE. Made by: node playtest/playtest.mjs new player NAME_HERE
// A player is a bot (it presses the buttons) plus two choices: what to do when a floor is cleared, and what to
// do in town between runs. Start small: change ONE thing from careful and see if the numbers move.
import {                    // everything comes from the Field Test kit (the only import you need)
  BOTS,                     // the ready-made bots: BOTS.careful, BOTS["deep-diver"], BOTS.masher, ...
  equipBest,                // town: press EQUIP BEST
  spreadGold,               // town: spread gold over all slots, one level at a time
  lowHp,                    // true when health is under 35%
  type Player,              // the shape of a player (so the editor can help you)
  type TownAction,          // one thing done in town (the Field Test records it)
} from "@field/kit";

const player: Player = {
  name: "NAME_HERE",                                  // must be the same as the file name
  about: "CHANGE ME: one line saying how this player plays",   // shown by: playtest list (at most 80 letters)
  builtOn: "careful",                                 // which bot it starts from (just a note)
  makeBot: () => BOTS.careful!(),                     // a fresh bot for every run. CHANGE ME: try BOTS["deep-diver"]!()
  onFloorClear: (run, startFloor, startDeepest) =>    // called when a floor is cleared:
    (lowHp(run) ? "extract" : "descend"),             // CHANGE ME: "extract" banks the haul, "descend" goes deeper
  town(state) {                                       // between runs, in town:
    const actions: TownAction[] = [];                 // the Field Test records what you did here
    state = equipBest(state, actions);                // wear the best gear
    state = spreadGold(state, actions);               // spend the gold. CHANGE ME: or leave this line out
    return { state, actions };                        // always give both back
  },
};
export default player;                                // the Field Test finds the player here
