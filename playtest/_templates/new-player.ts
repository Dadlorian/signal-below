// A NEW PLAYER TYPE. Made by: node playtest/playtest.mjs new player NAME_HERE
// A player is a bot (it presses the buttons) plus two choices: what to do when a floor is cleared, and what to
// do in town between runs. Start small: change ONE thing from careful and see if the numbers move.
// Want a player that picks up loot and opens chests? Start from the collector instead (it has its own bot):
//   node playtest/playtest.mjs new player NAME_HERE --from collector
import {                    // everything comes from the Field Test kit (the only import you need)
  BOTS,                     // the ready-made bots (how it FIGHTS): BOTS.careful!() or BOTS.masher!(). That's it:
                            //   careful = guards, dodges when hurt, backs off at low health
                            //   masher  = runs at the nearest enemy and hits, no guard, no dodge
                            //   (BOTS["deep-diver"] and BOTS["extract-early"] fight exactly like careful)
  equipBest,                // town: press EQUIP BEST
  spreadGold,               // town: spread gold over all slots, one level at a time
  lowHp,                    // true when health is under 35%
  healthPercent,            // health as 0-100, e.g. healthPercent(run) < 50 = "under half health"
  type Player,              // the shape of a player (so the editor can help you)
  type TownAction,          // one thing done in town (the Field Test records it)
} from "@field/kit";

// What `run` has (the ones you will want; a name that is not here gives NaN, and `list` shows a CHECK line):
//   run.player.health  run.player.maxHealth  run.player.level     the hero right now
//   run.roomIndex      (floor - 1: floor 5 is roomIndex 4)        run.carriedGold  run.carriedGear.length  (the bag)
//   run.enemies.length (enemies still alive)                      run.profile.deepestFloor  (best floor so far)

const player: Player = {
  name: "NAME_HERE",                                  // must be the same as the file name
  about: "CHANGE ME: one line saying how this player plays",   // shown by: playtest list (at most 80 letters)
  builtOn: "careful",                                 // which bot it starts from (just a note)
  makeBot: () => BOTS.careful!(),                     // a fresh bot for every run. CHANGE ME: or BOTS.masher!()
  onFloorClear: (run, startFloor, startDeepest) =>    // called when a floor is cleared (startDeepest = best floor before this run)
    (lowHp(run) ? "extract" : "descend"),             // CHANGE ME: "extract" banks the haul, "descend" goes deeper
                                                      //   half health: (healthPercent(run) < 50 ? "extract" : "descend")
  town(state) {                                       // between runs, in town:
    const actions: TownAction[] = [];                 // the Field Test records what you did here
    state = equipBest(state, actions);                // wear the best gear
    state = spreadGold(state, actions);               // spend the gold. CHANGE ME: or leave this line out
    return { state, actions };                        // always give both back
  },
};
export default player;                                // the Field Test finds the player here
// See if it does what you meant: node playtest/playtest.mjs try NAME_HERE   (every floor: health and its choice)
