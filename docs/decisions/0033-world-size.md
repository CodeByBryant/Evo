# ADR 0033: A bigger world with more food, from the same founders

Status: accepted. Follows [ADR 0021](0021-food-overhaul.md), whose size sweep held the food supply fixed, and [ADR 0032](0032-seeds.md). Config only: a `vast` preset and a wider range for one setting in the editor. No engine change, no hash schema change, no golden entry moves, and **the default world does not change** (see "What this does not decide").

## Why

Every step since ADR 0021 added a niche (a mouth, a part, a food kind) to a world that is food-limited by construction: births fill whatever supply exists, so about two thirds of deaths are starvation at any supply. The owner's question (2026-12-01) was the cheaper one: keep the 20 founders, make the world **bigger and richer** instead. ADR 0021's size sweep (500, 700, 1,000) kept the food fixed, so a bigger field only spread the same food thinner and size alone hurt. Scaling the food **with** the area was never the arm that was tested.

## What was measured

Probe `tests/probe/size.probe.ts` (`tools/probe-queue.mjs`, one process a core). Every arm starts the same 20 founders. "Food x k" multiplies `resources.spawnRate`, `maxCount`, `initialCount`, `plants.maxPlants` and `seeds.maxCount`; hazards, regions and noise scale with the area by themselves (`world/fieldScaling.ts`). The bar was written before the numbers.

**8 seeds x 30,000 ticks:**

| arm             | extinct | mean pop | lowest | starved | species living / founded | part lists | mouth forms | ms a tick\* |
| --------------- | ------- | -------- | ------ | ------- | ------------------------ | ---------- | ----------- | ----------- |
| control 700, x1 | 0 of 8  | 57       | 17     | 61%     | 11 / 44                  | 29         | 2.6         | 1.9         |
| food2 700, x2   | 0 of 8  | 114      | 20     | 63%     | 16 / 84                  | 41         | 2.6         | 4.4         |
| big1 1,000, x1  | 4 of 8  | 27       | 0      | 53%     | 2 / 11                   | 15         | 1.2         | 0.9         |
| big2 1,000, x2  | 1 of 8  | 88       | 0      | 60%     | 13 / 51                  | 43         | 2.9         | 3.2         |
| huge4 1,400, x4 | 0 of 8  | 200      | 11     | 64%     | 34 / 147                 | 82         | 3.0         | 8.9         |

\*Four probes shared the cores, so these read high; the solo figures are below.

**The best arms and the control, 100,000 ticks (seed 3246115366 included):** huge4 4 worlds, food2 and control 8 each.

| arm     | extinct | mean pop | lowest | starved | species living | part lists | mouth forms | plans that took hold | ms a tick (solo) |
| ------- | ------- | -------- | ------ | ------- | -------------- | ---------- | ----------- | -------------------- | ---------------- |
| control | 0       | 61       | 17     | 68%     | 19             | 33         | 3.4         | 254                  | 1.9              |
| food2   | 0       | 119      | 20     | 63%     | 47             | 71         | 2.9         | 165                  | about 4.5        |
| huge4   | 0       | 228      | 11     | 67%     | 96             | 123        | 3.5         | 89                   | 9.2              |

All 16 part types were carried in the huge4 worlds. Births per 1,000 creature-ticks are 0.6 in every arm that lives, so mating is not what limits a populated world; the early limit in the big worlds is dispersal (huge4 seed 1 had 33 creatures at 10,000 ticks and 141 at 20,000).

## What it says

- **Size alone is harmful, as in ADR 0021**: half the 1,000 x 1,000 worlds with the same food died.
- **Food scaled with the area carries a bigger world.** Population follows the food almost linearly (food x2 gives 1.9 times the creatures, x4 gives 3.7 times) and the starved share stays at about two thirds. More food buys more creatures, not an easier life.
- **More creatures does buy variety**: about four times the creatures gives 3.7 times the part lists and five times the living species at 100,000 ticks, with every part type carried. Mouth forms are not higher (3.5 against 3.4): a bigger world did not make a new kind of eater.
- **One indicator went the wrong way and is not explained.** The observatory's "plans that took hold" is 89 (huge4) and 165 (food2) against 254 for the control at 100,000 ticks. It may only be that plans are spread over many more lineages; the probe cannot tell, and this ADR does not claim the extra variety is persistent.

## The bar, and how the arms did

- Viable and scaling (no extinct world, population at least 1.6 times the control's at twice the area and food, lowest at least 15, starved 35 to 70%): **food2 passes**; **huge4 fails two of the four**, narrowly: lowest 11 (slow early growth from 20 founders in a 1,400 world) and starved 72 to 73% in three of its four 100,000-tick worlds.
- Buys something (lists, forms, species and plans at least the control's): food2 and huge4 pass on lists and species, tie on forms, **fail on plans that took hold**.
- Affordable (at most 6 ms a tick): **food2 passes (about 4.5), huge4 fails (9.2, five times the control)**.

## What ships

- `vast` preset (1,400 x 1,400, food x4, 20 founders): the huge4 arm, as plain overrides. It is the variety winner and it is heavy, so it is a choice in the application and a shareable link (the settings editor carries it), not the default. At about 9 ms a tick it plays comfortably at 1x and is slow at high speed multipliers.
- `resources.plants.maxPlants` in the settings editor allows up to 400 (was 200), so the preset's 240 plants is inside the range; the settings test already checks that every preset sits inside the table.

## What this does not decide

- **The default world does not change.** food2 is the arm that passes the bar at an affordable cost, and it is the right candidate if the default is ever moved, but that is its own PR: every golden entry that describes today's default regenerates with the old config pinned, and every statistical gate is re-measured. The unexplained fall in "plans that took hold" should be understood first.
- **The mate-range lever** (`mateSenseRadius`, `searchRadius` times 1.5) was planned and not run: births per capita are equal across arms, so mating is not the limit once a world is populated; slow early growth in the biggest world is the open question.
- The photosynthetic part (a second energy source, not a bigger supply of the same food) is still the next simulation step; a bigger world helps it.

## Cost, said straight

A Vast world holds about four times the creatures and costs about five times a tick. Population is the cost driver, so any later change that raises the supply raises the cost with it.
