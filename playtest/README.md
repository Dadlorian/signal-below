# Playtest: your field-test lab

Bots play **The Signal Below** for hours in a few seconds, and the Field Test tells you how it felt for them:
which floors are deadly, when level-ups come, where nothing new turns up, where a player might quit.
They are **hints, not proof**. Bots cannot feel fun, so ask real players too.

> **New here? Read "Start here" first** (the next part). It tells the story of how this lab was made, shows you a
> map of your game, and walks you through 6 levels, from "press run" to "build your own world". Everything after
> "Start here" is the reference: come back to it when you need the details.
>
> **Want ideas for what to test?** Read [`EXAMPLES.md`](EXAMPLES.md): equipment upgrades, a skill tree, gear that
> matters, dying and risk, boss walls, level-up rhythm, playing like your friends, and more, step by step.

---

## Start here

### Where this came from (the story so far)

Your game got big: 100 floors, bosses, gear, a vault, a whole world. In December 2026 Dad and Claude did a big
check-up of it:

1. **A game report.** Six reviewers read the whole game and found 63 things to look at, from small (a label that
   gets cut off) to big (gear in your pack disappearing when the vault is full).
2. **Six roots.** Most of those 63 things grew from a few root causes: numbers spread over many files, the same
   maths copied in many places, one giant 640-line function, and no single place that decides what you keep when a
   run ends. Fix a root and many problems go away together.
3. **Core fixes that change nothing you can feel.** The engine was tidied up so that each job has one home (the
   map below). To prove it plays **exactly** the same, three robot checks had to match the old game perfectly:
   - the **golden recording**: 8 scripted runs, compared frame by frame;
   - the **replay test**: 1,500 random runs with random button-mashing, every frame compared;
   - the **Field Test**: 27 bot campaigns (43 hours of game time), every number compared.

   All three matched. Same numbers, same luck, same timing, same saves. That became version **6.1.1**.
4. **This lab.** The Field Test was so useful that it became this folder: **your** place to test how the game
   plays, and to try design ideas *before* anyone writes code.

So you start with: a game that plays the way you made it, but is much easier to change safely, and a lab that
shows you what a change would do.

### A map of your game (where things live now)

Think of the game like a restaurant. Each part has **one job**:

| Part | Its job | Where it is (in the game folder `src/`) |
|---|---|---|
| **Recipe book** | all the balance numbers: enemy health and hits, boss health, hero growth, rewards, costs (94 numbers, each with a note) | `config/balance.yaml` (the allowed range of each number is in `config/balance.ts`) |
| **Words** | names, lore, items, messages, screen text | `config/*.yaml` (bosses, enemies, items, sectors, suits, tapes, ui, messages) |
| **Cook** | the rules: one frame of the game, step by step | `lib/deep-signal-engine.ts`, which calls the small **systems** in `lib/rules/systems/` (player, swing, chest, enemies, boss-turn, shots, pickups, room-end ...) |
| **Shared tools** | maths used in many places, written once | `lib/rules/walls.ts`, `lib/rules/damage.ts`, `lib/dice.ts` (every random roll) |
| **Manager** | what you keep when a run ends (extract, victory, death, descend) | `lib/settle.ts` |
| **Status list** | which game state can follow which (title, playing, escaped, defeated ...) | `lib/run-status.ts` |
| **Save door** | every save and load goes through one place | `lib/deep-signal-store.ts` |
| **Dining room** | the screen: draws everything, sends button presses | `components/BuriedComplexGame.tsx` |

The lab reads the **recipe book**. That is why an idea file can say "floor 50 boss health 5440" and the bots
play that version, without touching the code.

### The lab in one picture

```
   players/  (HOW bots play)        areas/  (WHERE and HOW LONG)        ideas/  (WHAT to change)
          \                               |                                   /
           \______________________  the Field Test  _________________________/
                                          |
                    bots play whole campaigns, same seeds every time
                                          |
                         measures/  (WHAT to count: danger, flow, rhythm ...)
                                          |
          reports/:  text report  +  picture report (.html)  +  the viewer (index.html)
```

### Your path: 6 levels

Do them in order. Each level takes about 10-20 minutes. Every command is run from the **top folder of the repo**
(the one that has `playtest/` in it). On your laptop you can also use `npm run playtest -- <words>` from the game
folder (see "Run it" below).

**Level 1: run it and read it**
```
node playtest/playtest.mjs quick
```
Wait about 10 seconds. At the end it prints two paths: `Picture report:` and `Viewer:`. Open the picture report in
your browser (double-click it). Read the four questions: **How dangerous is it? Is the flow too hard or too easy?
Progress over time? What's the rhythm?** Then look at **What to test next** at the bottom.
*Goal: say one thing about your game you didn't know before.*

**Level 2: run the big one**
```
node playtest/playtest.mjs
```
About a minute. 27 campaigns, 3 seeds each, new and good players. Compare it with the quick one: which numbers
changed? (Quick is a first look; full is surer. When they disagree, trust full.)
*Goal: find the hardest boss and the longest wait for a level-up.*

**Level 3: test a ready-made idea**
```
node playtest/playtest.mjs idea easier-floor-50
```
Open `playtest/ideas/easier-floor-50.yaml` first: it is 10 lines. Then open the before vs after page it makes.
Read the arrows, the charts, and **Did your guess come true?** Notice: some measures got better and some got
**worse**. That trade-off is the whole point: now you know it before coding.
*Goal: decide if you would keep this idea, and say why.*

**Level 4: your own idea**
```
node playtest/playtest.mjs new idea my-first-idea
```
Follow **How to test an idea (5 steps)** below. Use **Which setting moves what?** to find the setting.
Change **one** setting, write your guess under `expect:`, run it with `--quick`, then without.
*Goal: one idea, one change, one guess, one decision (keep / tweak / drop).*

**Level 5: your own player type and field trip**
```
node playtest/playtest.mjs new player sneaky --from collector
node playtest/playtest.mjs try sneaky
node playtest/playtest.mjs new area my-boss-test --from boss-50
node playtest/playtest.mjs run my-boss-test --quick
```
A player is a strategy (when to bank, how to spend gold). A field trip is a test setup (start floor, hero, who
plays, when to stop). See **Add a player type** and **Add a field trip** below.
*Goal: a player that plays the way **you** play, sent on a trip to the boss you find hardest.*

**Level 6: build your own world**
Now you can grow the lab in any direction:
- **New measures** for what *you* care about ("how often does a chest give gear I actually wear?"). See **Add a measure**.
- **A test for every new feature.** Before you add a new boss or item tier, make a field trip that starts just
  before it, so you can see how it plays the moment it exists.
- **A set of ideas.** Keep one idea file per change you're thinking about. The viewer keeps every result, so you
  build up your own design notebook.
- **Your own player gallery.** Copy how your friends play: the rusher friend, the collector friend. Real players
  are different, and the lab can play like each of them.

### From a good idea to the real game

The lab never changes your game. When an idea wins, this is how it goes in:

1. **Full run** of the idea (not quick), and you've read the page, including what got worse.
2. **Play it yourself.** Change the number in a copy, or ask Dad to put it on the test copy of the site. Bots can't feel fun.
3. **Change the real number** in `src/config/balance.yaml` (only the setting from your idea).
4. **Check nothing broke:** `npm run gauntlet` from the game folder (or `cd deploy/tests` then `node gauntlet.mjs all`).
   The rules checks must still pass.
5. **Compare:** `node playtest/playtest.mjs compare` shows your game now vs `main` (the last version saved in git).
   It should look like your idea page.
6. **Ask Dad** to put it live. Write in the commit what you changed and why (the idea name is a good start).

Bigger changes (a new enemy, a new boss attack, new code) follow the same idea: make a field trip for it, run the
lab before and after, and let the robot checks (`npm run gauntlet`) catch anything that broke.

---

## Reference

This folder is yours. You add things by dropping one file in a folder:

| folder | what goes in it | example |
|---|---|---|
| `players/` | a **player type**: how a bot plays and spends its gold | `rusher.ts` dives deep, all gold into the weapon |
| `measures/` | a **measure**: one number worked out from what the bots did, and when it is a problem | `m4-level-ups.mjs` |
| `areas/` | a **field trip**: one part of the game to test (where to start, who plays, when to stop) | `boss-50.ts` |
| `_templates/` | copy-me files with a comment on every line (the `new` command copies them for you) | |
| `ideas/` | an **idea**: a few balance numbers to change, to pre-test before anyone codes it | `easier-floor-50.yaml` |
| `reports/` | **your reports**: every run saves its report here, plus YOUR MEASURES (not saved in git); `index.html` lists them all | |

Your game code is never changed by any of this.

New words (run, campaign, seed, trace, flow ...) are explained in **Words you will see** at the end.

## Run it

From the top folder of the repo (the one with `playtest/` in it). Works the same on Windows and Linux.

```
node playtest/playtest.mjs                 the whole Field Test (about a minute on the server)
node playtest/playtest.mjs quick           a short one
node playtest/playtest.mjs list            what is in this folder, and any BROKEN files
node playtest/playtest.mjs run boss-50     one field trip (add --quick for a short one)
node playtest/playtest.mjs try careful     a short game with one player, then its diary (health + choice per floor)
node playtest/playtest.mjs compare         main vs your files now: did your change move the numbers?
node playtest/playtest.mjs idea easier-floor-50 --quick    pre-test a design idea: before vs after
node playtest/playtest.mjs viewer          remake the page that lists every report
node playtest/playtest.mjs help            all commands
```

From the game folder you can also type `npm run playtest`, `npm run playtest:quick` or `npm run playtest:list`
(extra words go after `--`, like `npm run playtest -- run boss-50 --quick`).

Which report is mine? `playtest/reports/<trip>-<quick|full>-here.txt`. The `out/field.txt` the run also
mentions is the Gauntlet's copy of the same report without the PLAYTEST part; you can ignore it.

**Picture report.** Every run also saves the same report with charts: `playtest/reports/<trip>-<quick|full>-here.html`.
The run prints `Picture report: <path>` at the end: open that file in your browser (double-click it). It needs no
internet. `compare` makes one too (`compare-main-quick.html`): before and after side by side, with better/worse arrows.

First time on your laptop: `npm run gauntlet:setup` in the game folder (installs the test tools once).

## Test an idea before anyone codes it

You have a design idea ("the floor 50 boss is too hard", "late levels take forever"). You can **pre-test** it:
the bots play today's game and a copy with your idea in it, and you see before vs after side by side.
Your real game files are never changed: the idea goes into a scratch copy under `deploy/tests/out/`.

```
node playtest/playtest.mjs new idea boss-50-weaker        make playtest/ideas/boss-50-weaker.yaml from the template
node playtest/playtest.mjs idea boss-50-weaker --quick    before vs after, same seeds (about 15 seconds)
node playtest/playtest.mjs idea boss-50-weaker            the same, full (about 1.5 minutes, surer)
node playtest/playtest.mjs idea boss-50-weaker --area boss-50 --quick    on one field trip instead of the whole game
```

An idea file has only the numbers to change, with the **same section and names as the game's**
`src/config/balance.yaml` (open that file to see all 94 numbers, each with a note), plus your guess:

```yaml
about: the floor 50 boss has 15% less health (6400 -> 5440)
expect:
  - floor 50 boss: fewer deaths
  - flow on floors 41-50: more flow
bossHealth:
  50: 5440
```

A wrong name or a number outside its allowed range (the ranges are in `src/config/balance.ts`) gives a plain error
that names the line, and **nothing runs**. `list` shows your ideas too, with BROKEN if one has a problem.

The result is `playtest/reports/idea-<name>-<quick|full>.html`: better/worse arrows for every measure, the danger
bars, danger strips, flow, progress and rhythm charts drawn before vs after on the same axes, and a
**Did your guess come true?** box that checks each `expect:` line (or says it can't check that one automatically).
Say a thing and a direction (fewer, more, shorter, longer, deeper, same). It can check:

- **Per floor, so name the floors:** deaths, flow, too hard, too easy. Write `floors 31-40: fewer deaths` or
  `floor 50 boss: fewer deaths`. A plain `deaths: fewer` can't be checked (which floors?), and the page says so.
- **Whole game, no floor needed:** close calls, level-ups, the wait for a level-up, how deep a good or new player
  gets, rewards, deaths with nothing gained, runs in a row with no new floor.
- **One boss:** runs to beat the floor N boss (like `runs to beat the floor 50 boss: fewer`).

Each guess is checked against **one number**: the one shown in its "measure" column, only on the floors you named.
The coloured tiles at the top count **every** measure over the whole game. So a guess can say "yes" while a tile
says "worse": both are true, they look at different numbers.

### Which setting moves what?

Step 1 is "pick one thing". To find the setting for it, start here (all in `src/config/balance.yaml`, each with a note):

| What you want to change | Settings to try |
| --- | --- |
| Floors 1-20 are too deadly / too easy | `enemyDamageFactor.early` (enemy hits up to floor 20) |
| Floors 20-50 are too deadly | `enemyDamageFactor.middleRise` (how fast hits grow from floor 20 to 50) |
| Floors after 50 are too deadly | `enemyDamageFactor.late`, `enemyDamageFactor.latePerFloor` |
| Every floor gets harder too fast | `enemyGrowth.damagePerFloor`, `enemyGrowth.healthPerFloor` |
| One enemy type is too strong | `enemyDamage.<enemy>` or `enemyHealth.<enemy>` (like `enemyDamage.brute`) |
| One boss is a wall | `bossHealth.<floor>` (like `bossHealth.50`), or `boss.damage` / `boss.damagePerFloor` for every boss |
| Level-ups take too long | `hero.xpGrowth` (late levels most), `hero.xpGrowthAdd`, `rewards.killXp`, `rewards.bossXp` |
| The hero feels weak | `hero.health`, `hero.healthPerLevel`, `hero.attack`, `hero.attackPerLevel` |
| Dying feels like losing everything | `banking.deathKeepShare` (gold kept when you die) |
| Too little loot or gold | `rewards.gearDropChance`, `rewards.killGold`, `rewards.chestGold`, `rewards.crateGoldChance` |
| Healing is too rare | `healing.crateFullHealChance`, `healing.statPointHeal` |
| Upgrades cost too much | `costs.slotUpgrade`, `costs.slotUpgradePerLevel` |

Careful: a stronger hero attack also makes enemies hit harder (`enemyPowerScale`), so a hero change can surprise you.

### Quick first, then full

`--quick` plays each bot player **once** (1 seed, 4 players, about 15 seconds). It is a fast first look, and the
page says so in a red box: with so few games a number can move by luck, even a lot. Before you keep or drop an
idea, run it **without** `--quick` (3 seeds each, more players, about 1.5 minutes). If quick and full disagree,
trust full. If a result surprises you (like "weaker enemies, more deaths"), run full first, then look at the
danger bars floor by floor: bots that get deeper also reach harder floors, so the deadliest floor can get deadlier
even when the game got easier.

Three ideas are ready to try, each from a "What to test next" card of the Field Test: `easier-floor-50`,
`faster-levels` and `kinder-deaths`.

### How to test an idea (a fair test in 5 steps)

1. **Look** at today's report and pick **one** thing to improve: a red bar, a long wait, a "What to test next" card.
   Then find its setting in **Which setting moves what?** above.
2. **Guess first.** Write what you think will happen under `expect:` in your idea file.
3. **Change one thing** in the idea file. If you change two things and the numbers move, you can't tell which
   change did it. If an idea changes two or more settings, the run prints **WAIT** and the page shows a red box
   (it still runs, so you can look). `list` marks those ideas too.
4. **Run it** (`idea <name> --quick` for a first look, then **without** `--quick` before you decide: quick can be luck). The same bots play the **same seeds**
   before and after, so they play the same games, and any difference comes from your change. Read the arrows, the
   charts and "Did your guess come true?".
5. **Decide:** keep it, tweak it (change the number a bit and run again), or drop it. Only then ask Dad or Claude to
   put it in the real game.

Why this is a fair test: one change and the same seeds is like a science experiment with one variable. But the
bots only count what happened (deaths, waits, close calls): **they can't feel fun**, so play it yourself too.
The measures follow the Field Test's own sources: danger per floor and close calls (Isaksen 2018), too hard / flow /
too easy (Flow, via Jenova Chen), progress over time (Crawford), level-up rhythm (Game Balance Concepts, Level 7),
reward pacing (a327ex; de Mesentier Silva). The links are at the end of every picture report.

## The viewer: every report on one page

`playtest/reports/index.html` lists every report (normal runs, field trips, compares, ideas), newest first, with the
headline numbers, a small danger strip and links. Ideas show their verdict line (like `3 better, 1 worse, 9 same`).
It is remade after every run, and the run prints `Viewer: <path>` at the end. To remake it by hand:
`node playtest/playtest.mjs viewer`. It needs no internet.

Every title says `(quick)` or `(full)`. The same idea run both ways shows twice: trust the full one. An idea card has
two links: **before vs after page** (start there) and **AFTER only** (the normal Field Test report of the game with
your idea in it, for digging deeper). A red **Wait:** line means the idea changed more than one setting. In quick
mode "new player: only in full mode" is normal: new-skill players only play in full runs.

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
node playtest/playtest.mjs new player speed-runner                     from the template (fights like careful)
node playtest/playtest.mjs new player sneaky --from collector          a copy of a player you already have
```
Open the new file in `players/` and change the lines marked `CHANGE ME`.

**How it fights** comes from `makeBot`. There are two ready-made fighting styles:

| write | how it fights |
|---|---|
| `makeBot: () => BOTS.careful!()` | guards, dodges when hurt, backs off at low health |
| `makeBot: () => BOTS.masher!()` | runs at the nearest enemy and hits, no guard, no dodge |

(`BOTS["deep-diver"]` and `BOTS["extract-early"]` fight exactly like careful.) There is no `BOTS.collector`:
the collector player has its own bot inside `players/collector.ts`. For a player that **grabs loot and chests**,
use `--from collector` and change its `onFloorClear` or `town`.

**What `run` has** (what `onFloorClear` can look at):

| write | means |
|---|---|
| `run.player.health`, `run.player.maxHealth` | health now, and full health |
| `healthPercent(run)` | health as 0-100 (import it from `@field/kit`) |
| `lowHp(run)` | true when health is under 35% |
| `run.roomIndex + 1` | the floor you are on |
| `run.carriedGold`, `run.carriedGear.length` | gold and gear in the bag (lost if you die) |
| `run.enemies.length` | enemies still alive |
| `run.player.level` | the hero level |
| `run.profile.deepestFloor` | the best floor of the save so far |
| `startDeepest` (3rd input of `onFloorClear`) | the best floor before this run |

A name that is not there (like `run.hp`) does not crash: it gives `NaN`, and the bot quietly never extracts.
`list` catches that with a **CHECK** line: `reads run.hp, but a run has no "hp": health is run.player.health ...`.

Tiny example: careful fighting, banks at **half** health, all gold into the weapon:

```ts
import { BOTS, equipBest, upgradeAllInto, healthPercent, type Player, type TownAction } from "@field/kit";

const player: Player = {
  name: "speed-runner",                              // same as the file name
  about: "careful fighting, banks at half health, all gold into the weapon",
  builtOn: "careful",
  makeBot: () => BOTS.careful!(),
  onFloorClear: (run) => (healthPercent(run) < 50 ? "extract" : "descend"),   // EXTRACT under half health
  town(state) { const actions: TownAction[] = []; state = equipBest(state, actions); state = upgradeAllInto(state, "weapon", actions); return { state, actions }; },
};
export default player;
```
**Check it does what you meant:** `node playtest/playtest.mjs try speed-runner`. That plays one short game and
prints its diary. This is real output from a test player that banks under half health (careful town):

```
TRY halfy: its diary (good skill, seed 2000). Every floor it cleared: health, then its choice.
  run 1 starts on floor 1
    floor   1  health 100%  -> descend
    floor   2  health  88%  -> descend
    ...
    floor  19  health  89%  -> descend
    floor  20  health   6%  -> EXTRACT
  run 2 starts on floor 21
  ...
  It chose EXTRACT 24 times (health 6% to 49%) and descend 165 times (health 50% to 100%).
```
Every EXTRACT under 50% and every descend at 50% or more: it works. Then `quick --persona speed-runner` for the
full quick report with only that player. Field trips with `players: "all"` use it too.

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
When there is nothing to count (a trip with no chests, say), give back `null`: the report says
`no data: nothing to count in these runs` instead of `null%`. `NaN` is shown as a hint that compute used a
field that is not there.

Events are **not linked** to each other. A `chest` event and the `loot` events after it do not say the loot came
from that chest (chest loot drops on the floor and is picked up later). Matching them by "same run and floor"
is a guess, so write that in `why`.

Your measures show up after the report under **YOUR MEASURES**. Rules: same traces in, same answer out (no clock,
no random numbers, no files). The 8 `m1-...` to `m8-...` files are copies of the Field Test's own measures so
you can read how they work. **Editing them does not change the report**; copy one to a new name instead (and
delete its `core` line in your copy).

## Add a field trip

```
node playtest/playtest.mjs new area boss-30
```
Or copy one you have: `new area boss-60 --from boss-50`. Tiny example: can a level-15 hero beat the floor-30 boss?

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
- `start.floor` must be a signal-link floor: 1, 11, 21, 31 ... 91, and you start **on** it. To test a boss, start
  on the link before it:

  | to test | start.floor | stopAt.floor |
  |---|---|---|
  | floor-30 boss | 21 | 30 |
  | floor-40 boss | 31 | 40 |
  | floor-50 boss | 41 | 50 |

- `gear: "none"` = the plain Common starter gear a new save wears. `"found-on-start-floor"` = one new piece per
  slot, made for the start floor.
- One **campaign** = one player, one skill, one seed, played from the start save until it stops. `budget.maxRuns`
  and `maxGameMinutes` are **per campaign**. `seeds: 2` with `maxRuns: 10` = each player plays 2 campaigns of up
  to 10 runs, so the PLAYERS table can show 20 runs for one player.
- Limits: at most 60 campaigns (seeds x players x skills); `maxRuns` up to 300 and `maxGameMinutes` up to 300.
- A trip uses its own `players` list. `quick --persona X` is the whole-game quick with only X; to send X on a
  trip, add it to `players`, or run `run boss-30 --quick --persona X` (only X plays that trip).
- A trip ends a campaign with **goal** when the `stopAt` floor is cleared. The PLAYERS table shows how many did.

## When something is BROKEN

One broken file never stops the others. You get one line, like:

```
BROKEN: players/speed-runner.ts - the file does not load (a typo?): players/speed-runner.ts:5:2: Expected "}" but found "makeBot"
```
That says the file, the line (5) and what is wrong. Fix it and run `list` again. A wrong bot name is BROKEN
too: `makeBot stopped: there is no BOTS.collector. Use BOTS.careful!() or BOTS.masher!() ...`.

A **CHECK** line means the file loads and runs, but something looks wrong (a field a run does not have, or an
`onFloorClear` answer that is not `"descend"` or `"extract"`). Those players still play: fix them first. File names use only `a-z`,
`0-9` and `-`. Files starting with `_` are skipped (handy to switch one off: rename `rusher.ts` to `_rusher.ts`).

## Good habits

- Change **one** thing, then `compare` or run the same trip again. Same seed = same game, so any difference
  comes from your change.
- Every number is a hint. If a hint surprises you, play that floor yourself.
- Write down where an idea comes from in `why`. "my own idea" is a fine answer.
- Quick first, full before you decide.
- Read what got **worse**, not only what got better. Every change is a trade.
- Keep your idea files even when you drop the idea: the viewer remembers the result, and a dropped idea can come
  back later with a smaller number.

## Words you will see

| word | means |
|---|---|
| **run** | one dive: DEPLOY until you extract or die |
| **campaign** | one bot playing many runs in a row from one save, like a real player over days |
| **seed** | the starting number for the dice. Same seed = same luck = the same game, so a test is fair |
| **quick / full** | quick: 4 players, 1 seed each (a first look). full: more players, 3 seeds each (surer) |
| **trace** | the diary of one campaign: every run, floor, death, level-up, loot |
| **measure** | one number worked out from the traces (deaths per try, minutes per level-up ...) |
| **flow** | the zone where the challenge fits the player: not too easy (boring), not too hard (stressful) |
| **close call** | the hero dropped under 15% health and still cleared the floor: the exciting moments |
| **plateau** | many runs in a row with no new floor, no level-up and no new item: where a player might stop |
| **golden recording** | a saved fingerprint of the game, frame by frame, used to prove a clean-up changed nothing |
| **balance.yaml** | the recipe book: all the balance numbers of the game in one file |
| **BROKEN / CHECK** | BROKEN: your file can't load or crashed. CHECK: it runs but something looks wrong |
| `NaN` | "not a number": what you get when you do sums with something that is not there |
