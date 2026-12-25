# Field Test: design (our tool, not his game)

`node gauntlet.mjs field --contained` lets bot "players" play whole campaigns of The Signal Below with
no screen, then prints a short report on how the game plays: how hard each floor is, the level-up rhythm,
the reward rhythm, and moments where a player might quit. Bots cannot feel fun. Every number here is a
*proxy* measured from simulated play. None of it proves the game is fun or boring.

Rules: the game code is never edited. It runs only inside `--contained` (Docker, no network, tools from
`~/.cache/gauntlet/node_modules`, nothing installed). Plain Node `.mjs` and Vitest `.ts` only, with no shell
scripts (the son is on Windows 11). The output of the existing commands stays the same. `field` is
not part of `all`.

## 1. Command

```
node gauntlet.mjs field [--quick] [--seeds N] [--seed N] [--persona NAME] [--skill new|good] [--contained] [--no-color]
```

| mode    | personas x skills                         | seeds | budget per campaign            | wall-time target |
|---------|-------------------------------------------|-------|--------------------------------|------------------|
| --quick | 4 personas x `good`                       | 1     | 30 runs or 90 game-minutes     | under 60 s       |
| full    | 4 x {`new`,`good`} + baseline `masher`/good | 3     | 150 runs or 300 game-minutes   | under 5 min      |

`--seeds N` changes the seed count. `--seed N` sets the first seed (default 2000; campaign i uses seed+i).
`--persona` and `--skill` run only those. The budget numbers live in ONE place (`BUDGETS` in
`field/campaign.ts`). The integrator measures frames per second in the container and tunes them to hit
the wall-time targets. The ~5 s contained `feel` run with 4 runs x 4 bots is the starting estimate
(our reading, not measured per campaign).

## 2. Personas (after Holmgård, Green, Liapis, Togelius 2018)

Holmgård et al. found that a few archetypal personas, chosen by designer intuition, cover much of the
play space and match human decision styles about as well as clones of human players. We use four, each
built on the existing bots in `bots/bots.ts` (imported, not copied):

| persona   | built on                 | in a run                                                        | at floor clear                                   | between runs (town)                              |
|-----------|--------------------------|-----------------------------------------------------------------|--------------------------------------------------|--------------------------------------------------|
| rusher    | `deep-diver` (careful walk) | fights straight through, never goes for pickups or chests on purpose | always DESCEND                                    | EQUIP BEST, then upgrade weapon with all gold     |
| careful   | `careful`                 | guards, backs off below 35% HP                                  | EXTRACT below 35% HP, else DESCEND                | EQUIP BEST, spread gold over the lowest slots     |
| collector | `careful` walk + loot goal | when no enemy is within 120 px: walks to pickups, breaks props, opens the chest (E) | EXTRACT below 35% HP, or once past its own best floor when the haul has 3+ gear items or gold >= one upgrade, else DESCEND | EQUIP BEST, spread gold                          |
| grinder   | `careful`                 | as careful                                                      | EXTRACT at max(start floor + 2, own best floor + 1) | EQUIP BEST, spread gold, sells Common stacks when the vault has over 200 stacks |
| baseline `masher` | `masher`         | mashes attack, walks at the nearest enemy                       | always DESCEND                                    | EQUIP BEST only                                   |

The baseline exists for the Politowski et al. (2023) check: if mashing does better than playing carefully,
the balance is off (metric M10). Every persona deploys at the highest unlocked link, like the
DEPLOY AGAIN button does.

### Skill model (after Isaksen, Nealen et al. 2018)

Isaksen et al. model a player by motor skill: precision and actions per second. Field wraps any persona's
input with three numbers. The numbers are OUR assumptions. Only the model's shape comes from the paper.

| skill  | reaction delay        | aim error (sd of look angle) | actions per second (attack/dodge/guard press changes) |
|--------|-----------------------|------------------------------|-------------------------------------------------------|
| new    | 300 ms (19 frames)    | 20 degrees                   | 4                                                     |
| good   | 150 ms (9 frames)     | 6 degrees                    | 8                                                     |
| (raw)  | 0                     | 0                            | unlimited (what `feel` measures; not run by `field`)  |

- Reaction delay: the persona decides from the state it saw `delay` frames ago (a ring buffer of decided inputs).
- Aim error: Gaussian noise added to the look angle. It is drawn again on each new press, not on every frame.
- APS: a button state change is allowed only when 1000/APS ms have passed since the last change. Otherwise the last button state is held. Movement is never limited.
- Skill noise uses its own `makeRandom(seed * 31 + skillIndex)`, never `Math.random`.

## 3. Campaign

One campaign = one player from a fresh save to the end of the budget, carrying the profile between runs
exactly as the screen does (`components/BuriedComplexGame.tsx`, read only):

1. `useSeed(seed)` once and `Date.now = () => FIXED_NOW` (as in `lib/setup.ts`). The random stream runs on across the whole campaign, so seed and persona replay exactly (law 3).
2. Profile = `S.createDefaultSurveyorProfile()` with `introWatched: true`. The training room is skipped and not measured. This is stated in the report.
3. Each run: `run = E.startDeepSignalRun(prevEndState, highestUnlockedLink)`. The first run uses `E.createDeepSignalRun(profile, 1, "title")`. Frames go through `lib/drive.ts` `frame()` at 16 ms. Cutscenes and boss lore count as game time.
4. A run ends on:
   - `defeated`: the engine already keeps 40% of carried gold, the levels and the deepest floor. The profile's
     xp is written only at a level-up, so a death loses the xp gained since the last level-up (our reading of
     lines 2170-2176; MM3-0001 Q7 leaned yes at 0.69, unsure). The campaign does exactly what the engine does.
     It does not fix this.
   - `escaped`: the `extractFromCave` result, through `atFloorClear(run, "extract")`.
   - `victory-ending`: `E.bankVictory`, then the campaign ends.
   - `stuck`: 3750 frames on one floor, as in `bots/play.ts`. The profile goes back to the run-start profile, as if the player closed the tab, and the floor is marked `bot-stuck`. A human may not get stuck there. Stuck floors are left out of the hazard numbers and listed apart as "the bots got stuck here".
5. Town phase, between runs, 0 game time: the persona's town actions, using only the engine's exported functions (`equipBestGearFromBank`, `upgradeEquippedSlotBulkWithGold`, `sellBankItemStack`). Each action that changes something becomes an event.
6. The campaign stops on: victory, the run budget, the game-minute budget, or a plateau (12 runs in a row with no new deepest floor, no level-up and no new item). A plateau is itself a quit-risk finding.

## 4. Metrics (builder B; pure functions over traces)

Persona x skill groups are pooled over seeds. The warning thresholds are OUR choices unless the source gives one.

| id  | metric | formula (from the trace) | warning when | source |
|-----|--------|--------------------------|--------------|--------|
| M1  | survival and hazard per floor | attempts_f = `floor-start` on f (minus bot-stuck); h_f = deaths_f / attempts_f; S(f) = product of (1 - h) | spike: h_f > max(0.15, 2 x median h of floors f-3..f+3 without f). Boss floors are listed apart | Isaksen et al. 2018 (hazard and difficulty curves from Monte Carlo playtests); Politowski et al. 2023 (spikes between levels) |
| M2  | flow channel | each floor attempt is *anxiety* (died or minHp < 15%), *boredom* (minHp >= 90% and clear time < persona p25), or *flow* (the rest). Context: R_f = hitsToDie / hitsToKill from the `floor-start` challenge and hero power | 5+ floors in a row with boredom >= 60%; a non-boss floor with anxiety >= 50%; a boss floor with anxiety >= 80% | Csikszentmihalyi via Chen, *Flow in Games*; Game Developer, "The flow applied to game design"; GameFlow "challenge" (Sweetser and Wyeth) |
| M3  | time and attempts per floor | median, min, max and average clear seconds; runs that reached f before its first clear | f is 2x slower than the mean of its neighbours, or needs 5+ attempts to first clear | Politecnico di Torino coverage-metrics thesis |
| M4  | level-up rhythm | D_k = campaign game-seconds from level k to k+1; ratio r_k = D_(k+1) / D_k | r_k > 3 ("wall"); no level-up for 10+ game-minutes ("drought"). Healthy band: median r between 1.0 and 1.5 | Game Balance Concepts, Level 7 ("each level takes a little longer than the last") |
| M5  | reward rhythm and dead zones | reward = item, chest, first-seen, level-up, boss-win, upgrade; rate per game-minute; longest gap with nothing new (first-seen, level-up, Rare+ item). Dead-zone floor = no first-seen, no level-up and no Rare+ item in any attempt | 5+ dead-zone floors in a row; gap > 5 game-minutes; < 5% of found gear is ever equipped ("rewards that change nothing") | de Mesentier Silva et al., AAAI (imbalances, inconsequential rewards); Game Balance Concepts L7 (random drops tied to a deliberate action); a327ex (pacing types) |
| M6  | zero-reward deaths (quit risk) | a died or stuck run with no level gain, no new deepest floor, no new item, and banked gold < the cheapest next slot upgrade (`getSlotUpgradeCost`) | share > 25%, or 2+ in a row | GameDesignerX blog, **rule of thumb, not research** |
| M7  | progress curve | P(t) = deepest floor and power index at campaign time t; plateau = no new deepest floor | longest plateau > 25% of campaign time or 8+ runs | Chris Crawford in Wikipedia, "Dynamic game difficulty balancing" (score should curve smoothly and steadily upward) |
| M8  | in-run vs carried power | power index Pw = totalAttack x maxHealth (`computePlayerMaxStats`). For runs that set a new deepest floor: inRun = (Pw_end - Pw_start) / Pw_end, carried = (Pw_start - Pw_fresh) / Pw_end. Skill share = the gap between the `new` and `good` results | info only. The note is printed when inRun < 10% | GameDesignerX blog (~60% in-run, 15-20% meta), **rule of thumb** |
| M9  | tension and near-miss moments | clutch = `near-death` followed by `floor-clear` on the same floor; close boss win = `boss-win` with hp < 25%; rate per game-hour | none in the first 30 game-minutes ("may feel flat") | Chen / GameFlow challenge; Isaksen et al. (near-fail outcomes in the difficulty curve) |
| M10 | mashing beats skill | median furthest floor of baseline `masher`/good vs `careful`/good | masher goes deeper | Politowski et al. 2023 (if a random-like agent does better, the balance is off; agents complement human testing) |
| M11 | momentum per persona | runs to beat each boss floor, game-minutes to floor 10/20/.../100, campaign end reason | (summary only) | de Mesentier Silva et al. (compare progression across builds and personas) |

`metrics.mjs` exports `computeMetrics(traces) -> { groups: {"<persona>/<skill>": {...M1..M11}}, warnings: [{id, persona, skill, floor?, text, source}] }`.
Every warning carries `source`, the name of its paper or blog.

## 5. Report (builder B; `report.mjs`)

`renderReport(metrics, meta) -> string[]`, at most 80 columns, plain words for a 14-year-old. Colour is
added only in the wiring, through a new `paint(fmt, text)` export in `runner/color.mjs` (the existing
exports stay as they are).

```
The Gauntlet - FIELD TEST on your files right now (full: 9 players, 3 seeds)
Bots played 27 campaigns: 61 game-hours, 1,904 runs. 5 beat floor 100.

BIG PICTURE
  How far a new player gets ...... floor 34   good player ...... floor 71
  Level-ups ...................... every 2 min early, every 7 min by level 30 (smooth)
  Hardest floor (not a boss) ..... 47 (1 in 3 tries end in death)
  Longest stretch with nothing new  floors 52-58

FLOOR STRIP  1........10........20 ... 100
  danger   ▁▁▂▁▃▁▁▂▂█ ...        (taller = more deaths; █ boss)
  feel     ~~~~..~~!~ ...        (~ flow  . too easy  ! too hard  x bots stuck)
  new      * *  *  ** ...        (* something new found)

MOMENTS A PLAYER MIGHT QUIT (top 5)    floor, what, how often, why it matters (source)
WHERE IT FEELS GREAT (top 5)           clutch wins, boss wins, bursts of new stuff
PLAYERS                                one line per persona/skill: furthest, runs, minutes, how it ended
WARNINGS (n)                           one line each, with the source name
Bots can't feel fun. These are hints from simulated play, measured; ask real players.
```

## 6. Files and owners

| file | owner | what |
|------|-------|------|
| `field/personas.ts` | builder A | the skill wrapper (`SkillHands`, `SKILL_MODEL`). Since 2026-12-25 the 4 personas + baseline are one file each in `playtest/players/` (same code, moved; loaded by `field/plugins.ts`), their town helpers are in `field/kit.ts`. See `playtest/DESIGN-NOTES.md` |
| `field/kit.ts`, `field/plugins.ts` | playtest | the one module playtest files import (`@field/kit`); the loader for `playtest/players`, `measures`, `areas` (one broken file = one BROKEN line), plus `tripPlan` for field trips |
| `field/plugins.test.ts`, `field/measure-pass.test.ts`, `field/playtest-contract.test.ts` | playtest | `--list`; his own measures (a second short pass, only when he has one); contract checks (counted apart from the Field Test's own checks) |
| `field/campaign.ts` | builder A | `runCampaign(persona, skill, seed, budget) -> Trace` (see `trace-format.md`), plus `BUDGETS` |
| `field/metrics.mjs` | builder B | pure `computeMetrics(traces)`; no engine import, no fs |
| `field/report.mjs`  | builder B | pure `renderReport(metrics, meta)` |
| `field/fixtures/*.json` | builder B | 2 small hand-made traces for builder B's own unit checks |
| `field/run.test.ts` + `field/run-<persona>.test.ts` | integrator | each reads `FIELD_*` env, runs its campaigns, writes `$GAUNTLET_OUT/field/trace-<persona>-<skill>-<seed>.json`, registers one test `field: <persona>`. One file per persona so Vitest runs them in parallel |
| `gauntlet.mjs`, `runner/options.mjs`, `runner/launch.mjs`, `runner/help.mjs` | integrator | add the `field` command and the flags `--quick --seeds --persona --skill`; `job.env` passes `FIELD_*` into the container; `INCLUDE.field = ["field/**/*.test.ts"]`, kept out of `all`. After Vitest the host reads the traces, runs metrics + report, prints, and writes `out/field.txt` and `out/field.json` |

## 7. Honesty rules (they answer the MM3-0002 risk flags on "proxy shown as proof" and "fails silently")

- Every section header in the report says "hints". Words like "fun" or "boring" never appear as findings. The report says "might feel too easy" and "a player might quit here".
- The report always prints a `RAN / NOT RUN` line: how many campaigns, personas and seeds came back, any campaign that threw (BROKEN, with its error line), and the share of floors where the bots got stuck.
- A metric with too little data (fewer than 5 attempts on a floor) is printed as `?`, never as 0.
- Every number in `out/field.json` can be traced to a field in `trace-format.md`.

Exit code: 0 when the traces were made (warnings are not failures); 2 when no trace came back.
Check before merging: `test`, `feel`, `all` and `selftest` print the same as on `main`. `field --quick`
on the same seed gives a byte-identical `out/field.json` twice.

## 8. Integrator notes (wiring, 2026-12-24)

- Personas changed after the first measurements: collector and grinder, as first written, never got past floor 4.
  Links unlock only after bosses, so "2 floors past the start" and "bank at the first full bag" kept them on
  floors 1-3 for ever. Now both push past their own best floor before they bank (table above).
  `onFloorClear` gets a third argument, the deepest floor at run start.
- Parallel play: instead of one file per persona, `field/lanes/lane-01..12.test.ts` are 12 identical workers.
  Each one claims the next campaign from the list in `field/jobs.mjs` by making a folder (mkdir is atomic), so
  a long campaign never holds the others up. Which lane plays a campaign never changes its trace.
- The container for `field` gets 6g of memory (12 workers each hold a copy of the game); every other
  command keeps 2g. `job.env` carries the FIELD_* variables; the other commands pass none.
- `field` also runs `field/metrics.test.ts` and prints "Field Test's own checks: N of 15 ok".
