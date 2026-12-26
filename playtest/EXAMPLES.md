# Playtest examples: dream it, test it, then build it

The README tells you **how** the lab works. This file shows **what you can do with it**: real game ideas,
worked through step by step. Every setting name, player and field trip used here exists in your game today.

Read the README's **Start here** first. Then pick any example below that sounds fun.

---

## First: which kind of question is it?

Every idea fits one of three kinds. The kind tells you what to use.

| Kind of question | Example | What you use | Do you need new code? |
|---|---|---|---|
| **A. Tune something that exists** | "Is the floor 50 boss too tough?" | an **idea** file (`ideas/`) that changes numbers in `balance.yaml` | No |
| **B. How do different people play it?** | "Does saving gold beat spending it?" | a **player** (`players/`) and a **field trip** (`areas/`) | No |
| **C. Something brand new** | "Add a skill tree" | first **fake it** with A and B to see if the *feeling* is worth it, then build it in code and test it with `compare` | Yes, later |

Kind C is the big one: the lab can't test a skill tree that doesn't exist yet. But it **can** tell you whether
the problem the skill tree should fix is real, and what "more choice in how you grow" might do to the numbers.
That saves you from building a big feature that doesn't help.

---

## Example 1: Equipment upgrades (kind A + B)

**The question:** "Are upgrades too expensive? Do players feel stuck because they can't afford the next one?"

**Look first.** Run the full test and open the picture report:
```
node playtest/playtest.mjs
```
Check **Progress over time?** (do the lines go flat?) and the **plateau** warnings in "Moments a player might quit".

**The settings** (in `src/config/balance.yaml`, section `costs`):

| setting | today | what it does |
|---|---|---|
| `costs.slotUpgrade` | 45 | the price of the first upgrade |
| `costs.slotUpgradePerLevel` | 28 | how much more each next upgrade costs |
| `costs.slotUpgradePower` | 1.45 | how steeply prices climb |

**The idea:** `node playtest/playtest.mjs new idea cheaper-upgrades`, then write:
```yaml
about: each next upgrade costs a bit less extra (28 -> 22)
expect:
  - how deep a good player gets: deeper
  - runs in a row with no new floor: fewer
costs:
  slotUpgradePerLevel: 22
```
Run it: `node playtest/playtest.mjs idea cheaper-upgrades --quick`, then without `--quick`.

**Also try kind B: spend all on one item, or spread it out?** You already have both kinds of players:
- `rusher` puts **all** gold into the weapon;
- `careful` **spreads** gold over every slot.

In the full report's PLAYERS table, which one gets deeper? That tells you whether "all into the weapon" is the
one right answer. If it is, upgrades might feel like a non-choice.

**Watch out:** cheaper upgrades make the hero stronger, and a stronger hero attack makes enemies hit harder too
(`enemyPowerScale`). Read what got **worse**.

---

## Example 2: A skill tree (kind C)

**The dream:** at each level-up you pick a branch, like **Tank** (more health), **Blade** (more attack) or
**Runner** (more speed and stamina).

**What the game does today:** a level-up adds attack only. The game *has* points for health, attack, stamina and
speed (`hero.healthPerPoint`, `hero.attackPerPoint`, `hero.staminaPerPoint`, `hero.speedPerPoint`), but in a
normal game the points always go to attack. (Card 8 in the game report: "Level-ups only add attack".)

### Step 1: is the problem real? (lab, today, no code)
Run the full test and check:
- **Level-up rhythm:** do level-ups feel like a reward, or just a number? Look at the longest wait.
- **Flow:** on which floors does the hero feel too weak (red)? Those are the floors a skill tree should help.

### Step 2: fake each branch with numbers (lab, today, no code)
Make **one idea per branch**. Each is a "what if every level-up gave this instead":

```yaml
# ideas/branch-tank.yaml
about: fake Tank branch - more health from each level (14 -> 24)
expect:
  - floors 41-50: fewer deaths
hero:
  healthPerLevel: 24
```
```yaml
# ideas/branch-blade.yaml
about: fake Blade branch - more attack from each level (2 -> 3)
expect:
  - floors 41-50: fewer deaths
hero:
  attackPerLevel: 3
```
Run both with the same field trip:
```
node playtest/playtest.mjs idea branch-tank --area boss-50
node playtest/playtest.mjs idea branch-blade --area boss-50
```
Open both pages in the viewer, side by side. **If the two branches give clearly different results** (one is
safer, one is faster), a real choice could be interesting. **If they come out almost the same,** players won't
feel the difference, so think about bigger or stranger branches before you code.

### Step 3: build it for real (code, with Dad or Claude)
1. Write the design on paper: the branches, what each step gives, and how many points you get.
2. Add the new numbers to `balance.yaml` (for example a `skills:` section), so they can be tested as ideas later.
3. Build it, then run `npm run gauntlet` (nothing broke?) and `node playtest/playtest.mjs compare` (what changed?).
4. Make a **player per branch** (a Tank bot, a Blade bot) and see which one does best. If one branch always wins,
   it needs balancing.

---

## Example 3: Gear that matters (kind A)

**The problem the lab found:** the bots picked up about 47,000 pieces of gear and wore only about 2% of it.
Most loot changes nothing.

**Question:** "Would fewer drops make each drop more exciting?"

```yaml
# ideas/fewer-drops.yaml
about: fewer gear drops (42% -> 30%), so each one counts more
expect:
  - how deep a good player gets: same
rewards:
  gearDropChance: 0.3
```

Look at **Gear that ever got worn** and **Rewards per game-minute** on the before vs after page.

**Watch out:** fewer drops means fewer rewards per minute. The **rhythm** chart shows whether the game feels
emptier. Bigger idea for later (kind C): gear that is *different*, not just stronger, like a sword that slows
enemies. That needs code.

---

## Example 4: Dying and risk (kind A)

**The question:** "When you die, does it feel like you lost everything?"

The lab counts **deaths with nothing gained**: about a quarter of deaths gave nothing back. That's a quit risk.

| setting | today | what it does |
|---|---|---|
| `banking.deathKeepShare` | 0.4 | share of carried gold you keep when you die |
| `banking.descendKeepShare` | 0.25 | share kept when you DESCEND |
| `banking.descendGearKeepChance` | 0.25 | chance to keep each piece of gear when you DESCEND |

There's a ready-made idea: `node playtest/playtest.mjs idea kinder-deaths`.

**Think about the trade:** if death costs less, is extracting still exciting? Compare how often the `careful`
player extracts before and after (`try careful` prints every choice).

---

## Example 5: A boss that's a wall (kind A + a field trip)

**The question:** "Floor 50 and floor 60 kill most players. Too hard, or a good challenge?"

A field trip is faster and more focused than the whole game:
```
node playtest/playtest.mjs idea easier-floor-50 --area boss-50
```
Make your own boss trip for floor 60:
```
node playtest/playtest.mjs new area boss-60 --from boss-50
```
In `areas/boss-60.ts`, change `start: { floor: 51, ... }` and `stopAt: { floor: 60 }`. (Start on the signal link
just before the boss: 1, 11, 21 ... 51.) Also change the `about:` line (a copy keeps the old one), and give the
hero a level and upgrades that fit floor 51: the copied ones were for floor 41. Then the idea:
```yaml
about: floor 60 boss 10% less health (9200 -> 8280)
expect:
  - floor 60 boss: fewer deaths
bossHealth:
  60: 8280
```
**A good challenge** usually has close calls (the hero nearly dies, then wins). **A wall** just has deaths. Check
the **close calls per floor** chart.

---

## Example 6: Level-up rhythm (kind A)

**The question:** "Late levels take forever. Is that boring?"

| setting | today | what it does |
|---|---|---|
| `hero.xpGrowth` | 1.22 | how much more XP each level needs (late levels feel this most) |
| `rewards.killXp` | 24 | XP per kill |
| `rewards.bossXp` | 240 | XP per boss |

There's a ready-made idea: `node playtest/playtest.mjs idea faster-levels`. Look at **Longest wait for a level-up**
and the **rhythm** timeline (level-up ticks should keep coming).

**Rule of thumb** (Game Balance Concepts): each level can take a bit longer than the last, but not suddenly much
longer.

---

## Example 7: The first 10 minutes (kind A + a field trip)

**The question:** "Does the start pull a new player in?"

```
node playtest/playtest.mjs run first-10-minutes
```
Look at the floors 1-10 part of the report. Grey (too easy) means it might be boring, red (too hard) means
it might be frustrating. Setting to try: `enemyDamageFactor.early` (today 0.85: how hard enemies hit up to floor 20).

---

## Example 8: Play like your friends (kind B)

Real players are different. Make a player for each friend's style.

**The hoarder** never spends gold. Copy `careful` and make `town` do nothing:
```
node playtest/playtest.mjs new player hoarder --from careful
```
In `players/hoarder.ts`, change the town part to:
```ts
town(state) { return { state, actions: [] }; },   // never equips or upgrades: just keeps the gold
```
Change its `about:` line too (a copy keeps the old one). Check it: `node playtest/playtest.mjs try hoarder`. Then `node playtest/playtest.mjs quick --persona hoarder`.

**What you learn:** if the hoarder gets almost as deep as `careful`, upgrades don't matter much. That's a hint for
Example 1.

Other styles to try: **the speed runner** (`onFloorClear` always `"descend"`) and **the nervous one** (extracts
at 70% health: `healthPercent(run) < 70 ? "extract" : "descend"`).

---

## Example 9: A new measure for what YOU care about

The 8 built-in measures count danger, flow, rhythm and more. You can add your own.

**"How often do bosses lose?"** A measure from the README, counting boss deaths per campaign:
```
node playtest/playtest.mjs new measure boss-deaths
```
Then fill it in the way the README's **Add a measure** shows. Your measure appears under **YOUR MEASURES** after
every run, so it follows every idea you test from now on.

Ideas for your own measures (look in `deploy/tests/field/trace-format.md` to see what the diary records):
- how many floors in a row the hero clears without dropping under half health;
- how many runs end with gold left unspent;
- how often a boss is beaten on the first try.

---

## Example 10: Before you add a new enemy, boss or area (kind C)

When you build something new, **make its field trip first**:

1. Pick where it appears (say, a new enemy on floors 31-40).
2. Make the trip: `new area new-enemy-test --from boss-50`, with `start: { floor: 31, ... }` and `stopAt: { floor: 40 }`.
3. Run it **before** you add the enemy: `node playtest/playtest.mjs run new-enemy-test`. Save the result.
4. Add the enemy (code), with its numbers in `balance.yaml` (`enemyHealth`, `enemyDamage`).
5. Run the trip again, and run `compare`. Did floors 31-40 become more interesting (more close calls) or just
   deadlier (more deaths)?
6. Now its numbers are settings, so you can tune it with idea files like everything else.

---

## Your idea notebook

Keep every idea file, even the ones you drop. The viewer keeps every result. A notebook could look like:

| idea | why | result | decision |
|---|---|---|---|
| easier-floor-50 | the floor 50 boss is a wall | 8 better, 3 worse; deaths 73% -> 63%; level-up wait got longer | tweak: try 10% instead of 15% |
| faster-levels | late levels take forever | (run it!) | |
| kinder-deaths | a quarter of deaths give nothing back | (run it!) | |
| your idea here | | | |

---

## Remember

- **One change at a time**, and **full before you decide**.
- Read what got **worse**. Every change is a trade.
- The bots count what happened. **They can't feel fun.** When an idea wins, play it yourself, then ask your
  friends.
- Big new features (kind C): fake them with numbers first, then build them, then test them with `compare` and a
  field trip.
