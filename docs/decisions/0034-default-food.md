# ADR 0034: The default world has twice the food

Status: accepted. Follows [ADR 0033](0033-world-size.md), which measured a bigger world and found the cheaper arm (the same field with twice the food) the one that passed its bar. Config only, no hash schema change, no engine change. The new default moves every world that does not pin its food, so the 59 older golden entries pin the old five values and reproduce unchanged, three new entries pin the new default, and the statistical gates that read the default world were re-measured over eight seeds (below).

## What changes

`resources.spawnRate` 0.3 to 0.6, `maxCount` 480 to 960, `initialCount` 245 to 490, `plants.maxPlants` 60 to 120, `seeds.maxCount` 60 to 120. The field stays 700 x 700 and the founders stay 20. The `lush` preset keeps its meaning (a third more food than the default: 0.8, 1,280 items, 160 plants) and so does `harsh` (about three quarters of it: 0.44, 90 plants); `vast` is the same world as before (its absolute numbers are unchanged, which is now twice the default's food on four times the area); `classic` and `clusters` pin their own food.

## Why this arm, and what was in the way

ADR 0033's 100,000-tick sweep (8 worlds each): the control (the old default) held 61 creatures, this arm 119, with no extinct world in either, a lowest population of 17 against 20, the starved share of deaths 68 against 63 percent, living species 19 against 47, part lists 33 against 71. It costs about 4.5 ms a tick against 1.9 (a solo run; four probes sharing the cores read higher). The one bar item it missed was the observatory's "plans that took hold": 165 against 254.

**That miss is the metric, not the world** (`tests/probe/plans.probe.ts`, which replays the observatory's tracker: its 2 percent count is 253.4 and 164.6 over the same 16 worlds against the observatory's own 253.6 and 164.6). A plan "takes hold" when it is alive three samples in a row and has reached 2 percent of the population at some sample; with twice the creatures spread over twice the plans, fewer reach 2 percent. Counted with an absolute floor instead (alive three samples in a row with at least 3 creatures at some sample, then at least 5), the new default has **more**: 134 against 86 (at least 3) and 50 against 36 (at least 5), 1,302 plans ever seen against 671 and 73 alive at the end against 35. The indicator is left as it is (it is gated and shown in the application); this ADR records that it reads low in larger populations.

## The gates

Four statistical gates read the default world. Each was measured over seeds 1 to 8 on the old default and the new one (`tests/probe/default-gates.probe.ts`) and **re-pinned only with those numbers**; the claims are kept where the measurements support them and the bound or the budget moves where they do not. Two of the old bounds were one seed's luck, which this changes for the better:

| gate                                                  | old default, seeds 1 to 8              | new default, seeds 1 to 8              | what changed in the test                                                                                                                                         |
| ----------------------------------------------------- | -------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| fungus is the diet of the dark and hot niche (seed 3) | cave 0.15 to 0.71, niche 0.32 to 0.67  | cave 0.32 to 0.60, niche 0.35 to 0.62  | bound 0.6 to 0.3 (the 0.6 was seed 3's 0.67 to 0.71); the contrast (at most 0.04 of meals in regions without fungus) carries the claim                           |
| default seasons change the resource supply (seed 6)   | winter over autumn spawns 0.87 to 1.24 | winter over autumn spawns 1.09 to 1.26 | the claim "winter below autumn" was a 10 percent parameter difference read from noise; now "mild": winter within half of autumn's either way                     |
| harsh winter suppresses supply (seed 4)               | winter over summer 0.32 to 0.85        | winter over summer 0.56 to 0.93        | bound 0.75 unchanged (seed 4 is 0.66); the harsh cycle's response is weaker at twice the food (mean 0.72 against 0.58) because the item and plant caps bind more |
| living species bounded (seeds 1 and 3)                | peak 7 to 20 (mean 13), 83 to 128 pop  | peak 9 to 33 (mean 19), 173 to 358 pop | limit 30 to 50 (half as much again as the highest seen)                                                                                                          |

The time budgets of five tests grew with the cost (two species gates to 900 s, the seasons and harsh-cycle gates to 600 s, one species test to 240 s); their claims are unchanged. A host test that runs 40,000 ticks halves the spawn rate so it costs what it did.

## What this says straight

- **Seasonal pressure in the default world is weaker in realised terms.** At twice the food the caps decide what spawns, so a mild cycle no longer shows in spawn counts and a harsh one shows less (0.72 against 0.58 of summer). The seasons still act on regeneration, movement and breeding; a world that wants strong seasons uses the harsh cycle's parameters.
- **More creatures per world is the point and the cost**: 119 against 61 at 100,000 ticks, about 2.4 times the tick time. The application's budget logic is unchanged; the "5x" speed costs more.
- The fungus niche did not change (cave and niche shares are the same distribution before and after) and the starved share of deaths did not get worse (68 and 63 percent); part lists and living species roughly doubled.

## What it costs, said straight

- **Every long test and every determinism shard takes about 2.4 times as long**: the 50,000-tick stability worlds went from about 90 s to 175 to 263 s alone, and the species gate file from about 4 minutes to 13. The time budgets of the tests that held up were raised (to 900 s for the 50,000-tick bands, 1,050 s for the 100,000-tick runs); the determinism job is not required to merge but runs longer on both operating systems.
- **The application was not re-measured in a browser**: no interface code changed, and the host spends a fixed frame budget, so a slower tick lowers the speed a world reaches rather than the frame rate; at about 4.5 ms a tick the 1x speed is comfortable and the highest multipliers reach less than before.

## What this does not decide

The chloroplast (a second energy source, ADR 0035) is measured against this default. The mate-range lever ADR 0033 planned and did not run is still not needed: births per creature-tick are the same at both foods.
