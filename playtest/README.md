# Playtest: your field-test lab

Bots play **The Signal Below** for hours in a few seconds, and the Field Test tells you how it felt for them:
which floors are deadly, when level-ups come, where nothing new turns up, where a player might quit.
They are **hints, not proof**. Bots cannot feel fun, so ask real players too.

This folder is yours. You add things by dropping one file in a folder:

| folder | what goes in it | example |
|---|---|---|
| `players/` | a **player type**: how a bot plays and spends its gold | `rusher.ts` dives deep, all gold into the weapon |
| `measures/` | a **measure**: one number worked out from what the bots did, and when it is a problem | `m4-level-ups.mjs` |
| `areas/` | a **field trip**: one part of the game to test (where to start, who plays, when to stop) | `boss-50.ts` |
| `_templates/` | copy-me files with a comment on every line (the `new` command copies them for you) | |
| `reports/` | every run saves its report here (not saved in git) | |

Your game code is never changed by any of this.

## Run it

From the top folder of the repo (the one with `playtest/` in it). Works the same on Windows and Linux.

```
node playtest/playtest.mjs                 the whole Field Test (about a minute on the server)
node playtest/playtest.mjs quick           a short one
node playtest/playtest.mjs list            what is in this folder, and any BROKEN files
node playtest/playtest.mjs run boss-50     one field trip (add --quick for a short one)
node playtest/playtest.mjs compare         main vs your files now: did your change move the numbers?
node playtest/playtest.mjs help            all commands
```

From the game folder you can also type `npm run playtest`, `npm run playtest:quick` or `npm run playtest:list`
(extra words go after `--`, like `npm run playtest -- run boss-50 --quick`).

First time on your laptop: `npm run gauntlet:setup` in the game folder (installs the test tools once).

## The field trips you have

| area | what it tests |
|---|---|
| `whole-game` | today's Field Test: every player from a fresh save, as far as they get |
| `first-10-minutes` | a fresh save, the first 10 game-minutes: does the start pull you in? |
| `boss-50` | start at floor 41 with a matching hero, stop when the floor-50 boss is beaten |
| `floor-70-swarm` | start at floor 61, stop when the floor-70 boss (Dummy's Revenge) is beaten |
| `deep-gear` | start at floor 51 in fresh floor-51 gear: how do floors 51-60 feel? |

The starting heroes (level, upgrades, gold) are what the careful bot really had when it got to that floor in
the Field Test, so they are fair.

## Add a player type

```
node playtest/playtest.mjs new player speed-runner
```
That makes `players/speed-runner.ts`. Open it, change the lines marked `CHANGE ME`. Tiny example: a careful
player (banks when hurt, like `careful`) that puts all its gold into the weapon (like `rusher`):

```ts
import { BOTS, equipBest, upgradeAllInto, lowHp, type Player, type TownAction } from "@field/kit";

const player: Player = {
  name: "speed-runner",                              // same as the file name
  about: "careful fighting, banks when hurt, all gold into the weapon",
  builtOn: "careful",
  makeBot: () => BOTS.careful!(),
  onFloorClear: (run) => (lowHp(run) ? "extract" : "descend"),   // EXTRACT when health is under 35%
  town(state) { const actions: TownAction[] = []; state = equipBest(state, actions); state = upgradeAllInto(state, "weapon", actions); return { state, actions }; },
};
export default player;
```
Try it: `node playtest/playtest.mjs quick --persona speed-runner`. Field trips with `players: "all"` use it too.

## Add a measure

```
node playtest/playtest.mjs new measure boss-deaths
```
A measure gets the **traces** (everything the bots did: every run, floor, death, level-up, loot; the list is in
`deploy/tests/field/trace-format.md`) of one player group, like `careful/good`, and gives back a number.
`warn` says when the number looks like a problem. Tiny example: deaths on boss floors per campaign:

```js
import { attemptsOf, median } from "@field/kit";

export default {
  name: "boss-deaths",
  title: "Boss deaths per campaign",
  why: "my own idea",                                // REQUIRED: a source, or "my own idea"
  compute: (traces) => median(traces.map((t) => attemptsOf(t).filter((a) => a.boss && a.outcome === "died").length)),
  warn: (value) => (value > 10 ? `About ${value} boss deaths per campaign. A player might give up.` : null),
  show: (value) => `${value} boss deaths per campaign`,
};
```
Your measures show up after the report under **YOUR MEASURES**. Rules: same traces in, same answer out (no clock,
no random numbers, no files). The 8 `m1-...` to `m8-...` files are copies of the Field Test's own measures so
you can read how they work. **Editing them does not change the report**; copy one to a new name instead (and
delete its `core` line in your copy).

## Add a field trip

```
node playtest/playtest.mjs new area boss-30
```
Tiny example: can a level-15 hero beat the floor-30 boss?

```ts
import type { Area } from "@field/kit";

const area: Area = {
  name: "boss-30",
  about: "start at floor 21 at level 15, stop when the floor-30 boss is beaten",
  players: ["careful", "grinder"],                   // or "all"
  skills: ["new", "good"],
  seeds: 2,                                          // different games per player (1 to 5)
  start: { floor: 21, level: 15, gold: 200, upgrades: { all: 8 }, gear: "found-on-start-floor" },
  stopAt: { floor: 30 },
  budget: { maxRuns: 40, maxGameMinutes: 60 },
};
export default area;
```
Then `node playtest/playtest.mjs run boss-30 --quick`.
- `start.floor` must be a signal-link floor: 1, 11, 21, 31 ... 91.
- At most 60 campaigns (seeds x players x skills), 300 runs and 300 game-minutes.
- A trip ends a campaign with **goal** when the `stopAt` floor is cleared. The PLAYERS table shows how many did.

## When something is BROKEN

One broken file never stops the others. You get one line, like:

```
BROKEN: players/speed-runner.ts - the file does not load (a typo?): players/speed-runner.ts:5:2: Expected "}" but found "makeBot"
```
That says the file, the line (5) and what is wrong. Fix it and run `list` again. File names use only `a-z`,
`0-9` and `-`. Files starting with `_` are skipped (handy to switch one off: rename `rusher.ts` to `_rusher.ts`).

## Good habits

- Change **one** thing, then `compare` or run the same trip again. Same seed = same game, so any difference
  comes from your change.
- Every number is a hint. If a hint surprises you, play that floor yourself.
- Write down where an idea comes from in `why`. "my own idea" is a fine answer.
