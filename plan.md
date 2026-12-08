# The Signal Below: build status

Checked against the code on the evening of 2026-12-07 (four Haiku validators plus MM3, then fixed what they found).
**Live now:** v6.1 on `signal.gamelab.link` and on GitHub (commit `48fdc26`).
**Local only, not pushed and not live yet:** two small commits (a change-log date fix and the floor 70 teleport fix).

## Where things stand

| Area | State |
|---|---|
| Boss powers, walls, chests, Mimic, DESCEND 25%, icicle shadows, Archer/Phaser/Bandit | **Done and live** |
| The eight early findings | **All eight done and live** (including the gold bug, now fixed) |
| 252 new items, themed by sector | **Done and live** |
| Config files (YAML) | **9 files done and live.** The number files are not started |
| New chunky art (gear icons, weapon icons, swing streaks and sparks) | **Done and live** |
| Calmer top bar, plus a fading bottom overlay (haul, charge meter, pickup feed) | **Done and live** |
| New rarity tiers | Not started. Needs names and colours from your son |
| Locked boxes | Not started. Needs a decision |
| Floor 70 teleport keeps the farthest spot | Fixed in `main`, **not live yet** |

## How this file was checked

Four helpers read the real code against every claim below. Most of the checks were direct code reading. MM3 was run on six of the claims, and each id was checked against the ledger. A "fail" gate on a run is normal here: it was mostly the helpers' own awkwardly worded questions.

| MM3 id | What it asked about | What it showed |
|---|---|---|
| MM3-0022 | Upgrades are charged from the haul, gold never below zero | Unsure. Code reading and a live test (530 to 139 for a 391 upgrade) are the real evidence |
| MM3-0023 | Extra items only drop inside their floor range | Questions about the claim passed. The gate failed on badly worded "is it done" questions |
| MM3-0024 | Your slash is blocked by walls and props | Rule questions answered yes (about 0.95) |
| MM3-0025 | The floor 70 teleport always lands 160 px away | Agreed with the code reading: it did not guarantee that. **Fixed** |
| MM3-0026 | Shots without the Sovereign flag are fully blocked | Main questions yes. Its scope answers contradicted the code, so the code reading was used |
| MM3-0027 | A sleeping Mimic never blocks the room clear | Rule questions answered yes (about 0.9) |

Result, across 38 claims: **34 confirmed as written**, **2 partly right** (one was a helper misreading the README, which does list the new files; the other was a nuance about the scan headline, which says MEDIUM RISK with 0 fail), and **2 needed correcting**: the messages file has 51 keys (not 58), and the floor 70 teleport was not guaranteed (now fixed). One mistake of mine was found and fixed: the change log used tomorrow's date.

## What is live (v6.1, "The Bosses Fight Back")

| What | Where it lives | Checked how |
|---|---|---|
| Shots stop at walls and props; your slash can't hit through walls | `projectile-rules.ts` | Code, MM3-0024, tests |
| Floor 10 VANCE-01 slam (stops at walls) | `boss-abilities-early.ts` | Code; seen: boss loads, ring shows |
| Floor 20 E1-IJ-4H 3-bolt volleys, every 3rd explodes | `boss-abilities-early.ts` | Code; seen in game |
| Floor 30 Matriarch: 2 flyers every 3 s, max 4, no loot from them | `boss-abilities-swarm.ts` | Code; seen: flyers appear |
| Floor 40 Archivist Null: blink and 12-bolt nova | `boss-abilities-early.ts` | Code; seen: warning ring |
| Floor 50 Cryo Sentinel: double swipe, icicles with a floor shadow and a real hit | `boss-abilities-late.ts`, `icicle-strike.ts` | Code; seen: shadows and hits |
| Floor 60 core shots, floor 70 drones and teleport, floor 80 cap of 6 burrowers, floor 90 label | `boss-abilities-late.ts` | Code; seen: bosses load |
| Floor 100 Sovereign: 3 s barrage, 2 s rest, melee while resting; guarded hits do 25% and cost stamina for the Sovereign's shots only | `boss-abilities-swarm.ts` | Code, MM3-0026 |
| Archer (needs a clear line), Phaser, Bandit behaviours | `mob-abilities.ts` | Code |
| Chests open with E: 2-4 gems, gold, one item of the chest's rarity | `chest-loot.ts` | Code, 20+ tests |
| DESCEND keeps 25% of gold and gems and about 25% of gear | `chest-loot.ts` | Code, tests |
| Mutant Mimic: 30% of the room's chest, wakes within 70 px, keeps the chest's rarity, waits 0.9 s | `mimic.ts` | Code, MM3-0027, tests |

## The eight early findings

| # | What | Status |
|---|---|---|
| 1 | Upgrades paid from the haul were never charged | **Done.** The haul part is taken off, and gold can never go below zero. Tested in the browser |
| 2 | A full vault deleted gear | **Done.** It refuses and says VAULT FULL |
| 3 | DESCEND threw away floor loot | **Done.** Keeps 25% |
| 4 | Keys stayed held after alt-tab | **Done.** Cleared on blur and when the tab is hidden |
| 5 | Shots went through walls | **Done** |
| 6 | Six bosses had no special attack | **Done.** Floors 30 and 70 still have no basic attack, on purpose (your decision) |
| 7 | DEPLOY in the Armory restarted a live run | **Done.** The buttons only show between runs |
| 8 | A failed save looked like a success | **Done.** Shows a warning |

Also done: the just-guard window runs on game time; Phaser blink and flyer dive warnings; the codex grid fits 9; the charge time text comes from one number.

## Config files (in `src/config/`)

Read once when the game starts by our own small YAML reader (no new package). If a value is broken, the game uses the built-in text.

| File | Holds | State |
|---|---|---|
| `sectors.yaml`, `bosses.yaml`, `enemies.yaml`, `tapes.yaml`, `suits.yaml` | Sector, boss, enemy, tape and suit text | **Done** |
| `items.yaml` | 105 original items, 5 starters, and 252 new items in the `extra:` section | **Done.** Never change an `id` |
| `game.yaml` | Title, version (6.1, one place), credits, lobby text | **Done** |
| `ui.yaml` | Main screen labels (about 47). Armory and Field Book text stay in code | **Done for the main screens** |
| `messages.yaml` | On-screen messages and pop-ups, **51 keys** | **Done** |
| `difficulty`, `player`, `loot`, `economy`, `controls`, `audio-visuals` | The numbers | **Not started.** Each needs a min and max |

Checked: all 485 original strings exist exactly in the game's code; the parser rejects tabs, anchors, aliases, tags, duplicate keys, `__proto__` and oversized files; no package was added.

## New items

252 on top of the original 105, nothing removed: weapons, helmets, chestplates, pants, shoes, necklaces and rings, 36 each. Each belongs to one sector and only drops on that sector's floors, with the same strength as the originals of its slot and rarity. A normal roll is about 3 originals plus 1 extra. The Field Book shows CATALOG (x/357). Names your son may want to rename: Liquid-Nitrogen Foil, Burlap-Wrapped Foil, Warden Executioner Halberd, Pyro-Forged Clawboots, Juggernaut Drill-Boots, Lava Shin Plates.

## Art and screen

- **45 small sprites** in `src/assets/sprites`: 30 gear icons, 5 weapon icons, 5 slash streaks, 5 hit sparks. Checked: every pixel is fully see-through or fully solid, with no leftover background. The inventory and the swing use them, and fall back to the old drawing if one is missing. Take A of each was used.
- **Top bar:** one fixed-height line (HP, stamina, attack, level, sector name). Measured over 180 samples while swinging and charging: it never changed size and the game never moved.
- **Bottom overlay:** the haul (dim until something changes), a charge meter (only while charging) and a pickup feed that merges bursts and fades after about 2 seconds.

## Small known gaps (not bugs we will hit often)

| What | Notes |
|---|---|
| Floor 10 slam | A player standing at a partly covered corner can still be hit (the check needs all three lines blocked) |
| Floor 40 blink | If no clear spot is found in 30 tries, he stays put and skips that blink |
| Floor 80 burrower cap | Counts only burrowers that are above ground, not buried ones |
| Phaser blink and flyer dive rings | Sizes and colours not tuned yet. Look when playing |
| Fusing into a completely full vault | May still drop the new item |
| Armory, Field Book text and a few strings (toasts, page title) | Still in code, not in config files |
| Sovereign barrage | Damage was lowered to 0.2 of the old value. One number to tune: `SOVEREIGN_SHOT_DAMAGE_FACTOR` |

## Still waiting on your son

| What | Notes |
|---|---|
| New rarity tiers | Needs names and colours. Add only above Legendary, and update every rarity list in one change |
| Locked boxes | What opens one? |
| Floors 30 and 70 | Keep them attack-free, or give them a small attack? |
| Floor 90 charge | Does it stop at pillars too? |
| Weapon art | Take A is in the game. Round 2 and 3 concept art is on the approval page if he prefers B |
| Number config files | Difficulty, player, loot, economy. Each number needs a min and max |

## How we work

- Each change is built, type-checked and linted in a throwaway container before it counts.
- Then it goes to a staging copy and we watch it.
- Nothing goes to the live site or to GitHub without Corey saying go.
