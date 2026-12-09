# ADR 0035: The chloroplast, a part that makes energy from light, built and measured and shipped off

Status: accepted. Follows [ADR 0034](0034-default-food.md) (the default world has twice the food), against which it is measured. Config and engine, no hash schema change: with the switch off, which is the default, all 64 golden entries reproduce unchanged. The `leafy` preset turns it on.

## What it is

A seventeenth part type, `chloroplast`, appended after the join so every older index stays put. Its two stats are leaf area and pigment. A body with working chloroplasts makes, each second,

`rate x power x light x shade`

energy, where `power` is the sum over its chloroplasts of `strength x size x integrity x m(area) x m(pigment)`, `light` is `max(0, 1 + lightContrast x (visibility - 1))` with `visibility` the place's own (region times season, the number perception already uses, 1 in the open), and `shade` is `1 / (1 + shadeStrength x n)` for the `n` other creatures within `shadeRadius`. The income is added in `MetabolismSystem` next to the body's costs and **never fills a body past its energy capacity** (juveniles to their smaller one), and never takes energy from a body above it. The part needs no mouth, so a body with leaves and no mouth is valid (a pure autotroph); it is mass and upkeep like any part (0.12 and 0.004 per unit of size).

`anatomy.photosynthesis { enabled: false, rate: 0.4, lightContrast: 3, shadeRadius: 20, shadeStrength: 0.5 }`. With `enabled` off:

- the `type` gene's range stops at the join (`partTypeCountOf`), so no draw, mutation or body of any older world changes (all 64 golden tests, over the 62 pinned entries, pass unchanged: `tests/determinism/golden.test.ts` run on this change);
- `capabilitiesOf` reports 0 power and `MetabolismSystem` never scans for neighbours;
- a founder, a forced starter or a founder group that uses a chloroplast is **rejected** by the configuration check (the `phototroph` starter is listed but unused).

A group-only `phototroph` starter (the grazer with two leaves on its flanks, still biting and digesting), a leaf glyph in the renderer, `World.lightEnergyMade` (a cumulative diagnostic, not state) and the settings-editor entries (`Chloroplast` and `Light energy`) go with it.

## Measured

Eight worlds each, 100,000 ticks, on the new default (`tests/probe/photosynthesis.probe.ts`). "Emergent" arms start with the default's founders only, so the chloroplast has to arise by mutation (a type change jumps to any of the 17 types, and a woken slot draws a random one).

| arm (rate)                                               | extinct | mean creatures | lowest | bodies with a chloroplast at 100,000 (mean) | worlds in 3 to 40 percent | worlds above 40             | light as share of energy in                 | starved share of deaths | living species / founded | part lists | mouth forms | plans that took hold | ms a tick |
| -------------------------------------------------------- | ------- | -------------- | ------ | ------------------------------------------- | ------------------------- | --------------------------- | ------------------------------------------- | ----------------------- | ------------------------ | ---------- | ----------- | -------------------- | --------- |
| control (off)                                            | 0       | 117.1          | 20     | 0                                           | -                         | -                           | 0                                           | 61%                     | 47.0 / 1,052             | 70.5       | 2.8         | 181.9                | 4.5       |
| emergent, 0.4                                            | 0       | 121.9          | 20     | 47%                                         | 4                         | 3                           | 3%                                          | 64%                     | 48.5 / 1,005             | 66.3       | 2.5         | 176.6                | 4.8       |
| emergent, 0.2                                            | 0       | 117.1          | 20     | 11%                                         | 5                         | 0                           | 0%                                          | 63%                     | 45.1 / 915               | 62.9       | 3.4         | 173.8                | 4.5       |
| emergent, 0.1                                            | 0       | 121.7          | 20     | 11%                                         | 5                         | 0                           | 0%                                          | 66%                     | 46.1 / 977               | 70.4       | 3.1         | 163.9                | 4.5       |
| founder group, 0.4 (30% phototrophs, the `leafy` preset) | 0       | 152.6          | 23     | 87%                                         | 0                         | 8 of 8 above 40 (48 to 100) | 13% (22 to 24% in the three highest worlds) | 56%                     | 76.0 / 1,538             | 99.4       | 3.6         | 192.1                | 6.2       |

What each arm says:

- **The chloroplast arises on its own and is not a trap.** At 0.4 it appeared in 8 of 8 worlds by 12,500 ticks, and no arm lost a world. With leaves worth little (0.2, 0.1) it drifts: a few percent of bodies, light 0 percent of the energy taken in.
- **At 0.4 it is a real advantage in some worlds and nothing in others.** Three worlds went to 93, 96 and 100 percent of bodies (seeds 4, 6, 7), four stayed at 13 to 39 percent, one lost it (1 percent). The worlds where it spread are also the ones with the most creatures and the most part lists (seeds 6 and 7: 91 and 104 part lists against 63 and 78 for the same seeds in the control), so a takeover here is not a monoculture of one body plan.
- **Light stays a minority of the energy.** At most 24 percent of energy taken in in any world, 3 percent on average when emergent, 13 percent with 30 percent of the founders starting with leaves. Creatures still live mostly on what they eat: pure autotrophs (leaves and no working mouth) exist (1 per world on average with the group, 0.3 emergent) and are rare.
- **Seeded with leaves it is better than the default by most measures**: 30 percent more creatures (152.6 against 117.1), 1.6 times the living species (76 against 47), 1.4 times the part lists (99 against 71), the same extinct count, a starved share of deaths of 56 against 61 percent, plans that took hold 192 against 182. It costs 6.2 ms a tick against 4.5, because there are more creatures.

## The bar, and the decision

The bar set before the build: **no extinct world; a chloroplast on 3 to 40 percent of bodies in at least 6 of 8 worlds at 100,000 ticks; light at most a quarter of the energy in; variety (part lists, forms, living species) not lower than the default.**

- No extinct world: met in every arm.
- Light at most a quarter: met (24 percent at most).
- Variety not lower: met in the sense that nothing fell outside the spread of the control's (part lists 66 against 71, living species 48.5 against 47.0, forms 2.5 against 2.8, plans 177 against 182 for the 0.4 arm; the seeded arm is higher on every one).
- **3 to 40 percent in at least 6 of 8 worlds: not met in any emergent arm**: 4 of 8 at 0.4 (three worlds above the band and one below it), 5 of 8 at 0.2 and 0.1 (the others below it; the chloroplast there is nearly neutral). The rate that matters (0.4) takes over in three worlds, and the rates that do not take over do nothing.

By the rule this project follows (ADR 0031, 0032), **it ships off**. It is a mechanism and a number set, not a change to any world, and the numbers are the record.

## What this says straight

- **I wrote the band to catch a part that either never takes hold or takes everything. It caught the second, and the worlds it caught look healthy.** The three worlds above 40 percent have more creatures and as many part lists as the control. If the owner does not mind a part that becomes common in some worlds, the case to switch it on is stronger than the case against it, and the band was the wrong thing to be strict about. That is a decision about what the world should look like, not something the numbers settle, and it is why the preset exists.
- **The leaf's income is small and mostly a tie-breaker.** In the worlds where it spread, light was 4 to 9 percent of energy taken in. A few percent more energy in a food-limited world is enough to fill it (births fill the supply, ADR 0033), which is the whole effect: it is a better-fed body, not a second kind of creature.
- **The seeded arm is not emergence.** It starts with 6 of 20 founders carrying leaves, so its gains (30 percent more creatures, more species) say what a world with leaves does once they are there, not that leaves will arise.
- **Rate 0.4 was the first guess and 0.2 and 0.1 were the only follow-up.** No value between 0.2 and 0.4, no other shading or light setting was measured; the band might be reachable at 0.3, and I have not shown it is not.
- **Cost**: more creatures means a dearer tick (6.2 against 4.5 ms) in the leafy preset; off, nothing changes.

## What ships

- `anatomy.photosynthesis.enabled: false` by default and everything above gated on it.
- The `leafy` preset: the switch on, a `phototroph` group of 30 percent beside the default's hunters (a group list replaces the default's, so the hunters are named again). Plain overrides: no hash, golden or gate moves.
- Settings editor: a `Chloroplast` toggle and a `Light energy` slider (0 to 1).
- Tests with negatives (`tests/anatomy/photosynthesis.test.ts`): the gated gene range (rejects the chloroplast type with the switch off, accepts it on, no other gene's range moves), validation, the capability (none for the founder or with the switch off, grows with size, area and pigment), the income (exactly `rate x power x dt` in full light, 0.4 of it at visibility 0.8, none below the contrast's floor, divided by `1 + 0.5 n` with neighbours, dead neighbours not counted, the capacity and juvenile clamps, no change for a body without one), chunked equals stepped, and with the switch off no body ever has one.

## What this does not decide

Whether the chloroplast becomes part of the default world. That is the same kind of change as ADR 0034 (new goldens, the statistical gates re-measured, test budgets) and wants its own decision; this PR leaves the default alone.
