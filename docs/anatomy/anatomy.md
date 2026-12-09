# Anatomy

How an organism's body works. The decisions are in [ADR 0012](../decisions/0012-anatomy.md) and [ADR 0016](../decisions/0016-part-stats-and-attachment.md) (the vision is [ADR 0004](../decisions/0004-dynamic-evolvable-anatomy-and-morphology.md)); the genes are in [genome.md](../genetics/genome.md). Status: **the parts act** (ADR 0015): every system multiplies a quantity it already used by the body's founder-relative factor, and speed, turning, sensing and movement cost no longer have genes of their own.

```text
genome.body (203 genes)  ->  developAnatomy()  ->  Anatomy  ->  capabilitiesOf()  ->  Capabilities
                              pure, no randomness                                      |
                                                                    capabilityFactors() against the founder
```

## The outline

Every creature has a silhouette of `n` points, 5 to 16 ([ADR 0013](../decisions/0013-creature-bodies.md)). `developOutline(body)` turns the outline genes into a closed polygon: sector `i` of `n` holds point `i`, at its `radius` gene and at an angle inside the sector set by its `angle` gene, so the polygon never crosses itself. It reports the area, the area-equivalent radius, the perimeter and the roughness (`perimeter / (2 pi areaRadius)`).

Two things follow from the outline, both measured against the founder outline and both exactly 1 for it:

- **Size**: effective body radius = the `radius` gene * `areaRadius / founderAreaRadius`. It feeds energy capacity, basal cost, health, eating reach and the drawn size.
- **Drag**: movement and turning energy * `max(0.25, 1 + outlineDrag * (roughness - founderRoughness))`: spiky bodies pay more to move.

The renderer draws the outline as a smooth closed curve through the points, with eyes at the front and a pattern in the accent color. The "Evolving bodies" preset turns `anatomy.enabled` on so outlines evolve.

## The seventeen parts

The first ten are the original parts; the next six (eyestalk, gyro, lipid, pheromone, skeleton, join) were appended to the `type` gene so earlier indices and the founder stay put, and the chloroplast (ADR 0035) after them, gated: while `anatomy.photosynthesis.enabled` is off the gene never reaches it.

A body has 12 slots; each is empty or holds one part. The types are in the order of the `type` gene. Besides `size`, every part carries up to six per-type **stats** (ADR 0016):

| Type          | Stats (in gene order)                                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flagellum`   | length, thickness, force, efficiency                                                                                                                                            |
| `cilia`       | length, density, rate                                                                                                                                                           |
| `eye`         | range, resolution, field of view (a cone about the eye's axis; narrower reaches further, see Directional vision)                                                                |
| `sniffer`     | range, sensitivity, selectivity (which food kind)                                                                                                                               |
| `mouth`       | reach, gape, form (sprout, proboscis, mandible, radula, jaw; the jaw is meat only; with `anatomy.scavenger` on, a sixth, the scavenger, eats carrion only, ADR 0031), bite rate |
| `intestine`   | length, absorption, filter                                                                                                                                                      |
| `stomach`     | capacity, throughput                                                                                                                                                            |
| `armor`       | thickness, coverage, hardness                                                                                                                                                   |
| `membrane`    | insulation, thickness                                                                                                                                                           |
| `mender`      | rate, efficiency                                                                                                                                                                |
| `eyestalk`    | length, stiffness                                                                                                                                                               |
| `gyro`        | stability                                                                                                                                                                       |
| `lipid`       | reserve                                                                                                                                                                         |
| `pheromone`   | potency                                                                                                                                                                         |
| `skeleton`    | rigidity, length                                                                                                                                                                |
| `join`        | length, flexibility                                                                                                                                                             |
| `chloroplast` | leaf area, pigment                                                                                                                                                              |

| Type          | Feeds                        | Needs       | Provides    | Default mass / upkeep / strength |
| ------------- | ---------------------------- | ----------- | ----------- | -------------------------------- |
| `flagellum`   | thrust (strong)              | -           | -           | 0.30 / 0.010 / 1.0               |
| `cilia`       | thrust (weak)                | -           | -           | 0.10 / 0.004 / 0.35              |
| `eye`         | sense range                  | -           | -           | 0.10 / 0.010 / 1.0               |
| `sniffer`     | food detection               | -           | -           | 0.08 / 0.008 / 1.0               |
| `mouth`       | eating reach                 | -           | `intake`    | 0.15 / 0.006 / 1.0               |
| `intestine`   | digestion, toxin tolerance   | `intake`    | -           | 0.20 / 0.008 / 1.0               |
| `stomach`     | energy capacity              | `intake`    | `digestion` | 0.25 / 0.006 / 1.0               |
| `armor`       | damage resistance            | -           | -           | 0.40 / 0.002 / 1.0               |
| `membrane`    | temperature tolerance        | -           | -           | 0.10 / 0.005 / 1.0               |
| `mender`      | health regeneration          | `digestion` | -           | 0.15 / 0.012 / 1.0               |
| `eyestalk`    | range of a carried eye       | -           | -           | 0.10 / 0.004 / 1.0               |
| `gyro`        | turning without thrust       | -           | -           | 0.15 / 0.010 / 1.0               |
| `lipid`       | energy capacity (heavy)      | `digestion` | -           | 0.35 / 0.002 / 1.0               |
| `pheromone`   | mating signal reach          | -           | -           | 0.08 / 0.008 / 1.0               |
| `skeleton`    | structural budget            | -           | -           | 0.30 / 0.002 / 1.0               |
| `join`        | a connector for chains       | -           | -           | 0.05 / 0.001 / 1.0               |
| `chloroplast` | energy from light (ADR 0035) | -           | -           | 0.12 / 0.004 / 1.0               |

Mass and upkeep are per unit of part `size`. All numbers are provisional config (`anatomy.parts`), to be set by measurement when bodies start to matter.

## Development

`developAnatomy(body, config)` reads the slots in order:

1. a slot with `present = 1` becomes a part;
2. parts are admitted while the running total of `size` stays within `anatomy.structuralBudget` (default 6); a part that would exceed it does **not develop** and its slot is listed as undeveloped, so lower slots win and bodies cannot bloat without limit;
3. each part is **anchored to the outline** (ADR 0016): surface types (flagellum, cilia, sniffer, mouth, armor, membrane) sit on the rim at `angle` (`rimAt`: ray-polygon intersection giving the point and outward normal), interior types (eye, intestine, stomach, mender) at `offset` times the rim radius at that angle; `orientation` is relative to the outward normal. A part with a `parent` gene is anchored along its parent's axis instead (`offset` times the parent's extent) with orientation relative to the parent's axis, and is dormant if its parent is. The part reports anchor, axis, tip, resolved stat values and integrity;
4. dependencies are resolved to a fixed point: a part is **functional** only if every capability token it needs is provided by a functional part. A part with an unmet need is **dormant**: it stays in the body and still costs mass and upkeep, but adds nothing. The resolver is generic over the token table (tests run ADR 0004's gland, sac and stinger chain through it).

It uses the engine's own `cos` and `sin`, no randomness, and never modifies its input, so the same genes always give the same body.

## Capabilities

`capabilitiesOf(anatomy, config, bodyScale, kindCount)`. Sums run over functional parts of the named type; `p = strength * size * integrity`; `m(stat)` is the stat's multiplier `0.5 + gene`, exactly 1 at the founder's value, so every line is the founder's at founder stats. Gene tables per type are in [ADR 0016](../decisions/0016-part-stats-and-attachment.md).

| Capability                | Formula                                                                                                                                                                                                                           |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| mass                      | `bodyMass * bodyScale` + `sum(mass * size * massScale)` over **all** parts (`massScale` follows the part's own dimensions)                                                                                                        |
| upkeep                    | `sum(upkeep * size * upkeepScale)` over **all** parts (`upkeepScale` follows force, rate or range; energy per second)                                                                                                             |
| thrust strength           | flagellum `p * m(force) * sqrt(m(length)) * (0.8 + 0.2 m(thickness))`; cilia `p * m(density) * sqrt(m(length) * m(rate))`                                                                                                         |
| forward / lateral thrust  | `strength * max(0, fx)` / `strength * abs(fy)` with the push `(fx, fy) = -(cos axis, sin axis)` (a tail trails along its axis)                                                                                                    |
| torque                    | `strength * abs(x * fy - y * fx)`: the moment of the force about the centre, from the part's anchor                                                                                                                               |
| sense range               | `senseFloor + sqrt(sum(p * m(range)))` over eyes (so each extra eye adds less)                                                                                                                                                    |
| vision cone, per eye      | axis = the eye's facing; half-angle = field of view / 2; reach = sense range `* (1 + effects.visionNarrowing * (sqrt(6.28 / fov) - 1))` (an all-round eye reaches exactly the sense range)                                        |
| food detection, kind `k`  | `(1 + sum(p * (m(range) + m(sensitivity)) / 2)) * (1 + 0.25 * sum(p * m(resolution)))`; a sniffer's selectivity stat picks `k`; eye resolution lifts every kind                                                                   |
| reach                     | `1 + sum(p * m(reach))` over mouths                                                                                                                                                                                               |
| bite size / bite rate     | `sum(p * m(gape))` / `sum(p * m(rate))` over mouths; zero without a working mouth, which then cannot bite (ADR 0017)                                                                                                              |
| diet efficiency, kind `k` | power-weighted mean over mouths of the form's yield for that kind (config `anatomy.mouthForms`; the mandible is exactly 1; a bite takes in the yield of the mouth that bites, not the blend over all the body's mouths, ADR 0026) |
| absorption                | `1 + sum(p * (m(absorption) + m(length)) / 2)` over intestines `+ sum(p * m(throughput) / 2)` over stomachs: how fast the gut empties                                                                                             |
| digestion                 | `1 + sum(p * (m(absorption) + m(length)) / 2)` over intestines `+ sum(p * m(gape) / 2)` over mouths `+ sum(p * m(throughput) / 2)` over stomachs                                                                                  |
| toxin tolerance           | `x / (1 + x)` with `x = sum(p * m(filter))` over intestines, in `[0, 1)`                                                                                                                                                          |
| gyro torque               | `sum(p * m(stability) * effects.gyroTorque)` over gyros, added to the torque above: turning with no thrust                                                                                                                        |
| eye on an eyestalk        | an eye whose parent is a working eyestalk has its range term multiplied by `1 + effects.eyestalkLift * m(length)`                                                                                                                 |
| mating signal             | `min(effects.pheromoneCap, 1 + sum(p * m(potency) * effects.pheromoneSignal))` over pheromone glands: a creature is heard by a searcher out to `mateSenseRadius` times this                                                       |
| energy capacity           | `1 + sum(p * m(capacity))` over stomachs `+ sum(p * m(reserve) * effects.lipidCapacity)` over lipid stores                                                                                                                        |
| damage taken              | `1 / (1 + sum(p * (m(thickness) + m(coverage) + m(hardness)) / 3))` over armor, in `(0, 1]`                                                                                                                                       |
| temperature tolerance     | `1 + sum(p * m(insulation) * (0.8 + 0.2 m(thickness)))` over membranes                                                                                                                                                            |
| regeneration              | `1 + sum(p * m(rate))` over menders                                                                                                                                                                                               |

The consequences are the point: a flagellum pushing forward drives speed; pushing sideways it strafes; placed off the axis it turns the body; one at the rear on the axis cannot. Every part costs mass and upkeep, a dormant part costs them for nothing, and armor can reduce damage but never to zero.

**Factors.** `capabilityFactors(capabilities, founder)` expresses each capability relative to the founder body plan (`anatomy.founder`): speed, strafe and turn are thrust per unit mass over the founder's; damage and toxin factors are multipliers (below 1 is better); `upkeepDelta` is extra energy per second. The founder compared with itself is **exactly 1** for every factor, so switching anatomy on cannot change behavior until a body differs. A capability the founder lacks entirely is compared as neutral (1) rather than dividing by zero.

## What each factor does in the engine

| Factor                 | Read by                              | Effect                                                 |
| ---------------------- | ------------------------------------ | ------------------------------------------------------ |
| `speed`, `strafe`      | movement, brain scaling              | top speed and the lateral limit follow thrust per mass |
| `turn`                 | movement, brain                      | turn rate follows torque per mass                      |
| `senseRange`           | perception, observation, sensor cost | sensor radius and what it costs to run                 |
| `foodDetection[k]`     | perception                           | a sniffer finds food of kind `k` from further          |
| `reach`                | interaction                          | contact radius to food                                 |
| `digestion`            | interaction                          | energy gained per unit of food                         |
| `energyCapacity`       | `maxEnergyOf`                        | how much a body holds                                  |
| `toxinDamage`          | interaction, health                  | damage from toxic food                                 |
| `damageTaken`          | health                               | hazard damage (armor never reduces it to zero)         |
| `temperatureTolerance` | ecology                              | the comfortable temperature range                      |
| `regeneration`         | health                               | healing rate                                           |
| `upkeepDelta`          | metabolism                           | energy per second; every part costs, dormant ones too  |

The baselines are `organisms.maxSpeed`, `maxTurnRate`, `sensorRadius`, `movementCost` and `turningCost`; a founder body delivers exactly the baseline. Factors are cached per immutable body-gene array (`organisms/bodyFactors.ts`), so reading one in a system is a lookup. Mass is the outline's area relative to the founder's, so a bigger body is slower for the same thrust.

## Using it

- `World.anatomyOf(id)` returns `{ anatomy, capabilities, factors }` for a living organism, computed from its genome on demand. It is a read: it never changes state or the hash.
- `anatomy.enabled` (default `false`): with it off every genome carries the founder body; with it on body genes recombine and mutate on their own `anatomy` stream.
- The founder body: two rear flagellum (size 0.6, rooted on the rim at about 149 degrees, trailing back and pushing forward), two side cilia (0.4, at 90 and 270 degrees, pushing sideways), an eye (0.5, front), a mouth (0.5, rim) and a stomach (0.5, rear). Total size 3.5 of a budget of 6.

## What is verified

Unit tests for the layout, founder body, gene table, development (placement, budget, dependencies, purity), the capability formulas (including that placement and orientation matter, that every part has a cost, and that values stay finite under extreme mutation), and a world-level test that turning anatomy on leaves snapshots, events, records and every legacy gene identical to anatomy off. An equivalence harness against the previous commit gave identical results in 20 of 20 scenarios with the default configuration.

## Starting bodies

The founder plan (`anatomy.founder`) is the reference every factor is measured against, and the body of `classic`, `fixed-bodies` and `clusters`. In the other presets a world starts with one of five hand-designed bodies instead (`anatomy.starters`, [ADR 0020](../decisions/0020-starting-bodies.md)): _grazer_ (sprout mouth, roomy stomach), _nectar sipper_ (proboscis, nectar-tuned sniffer), _fungus scraper_ (radula, filtering intestine), _scout_ (eye on an eyestalk, narrow far view, three tails) and _tank_ (armour, fat reserve). The world draws one from its seed (one draw, always), every founder of the world gets it except a small **hunter group** (a fifth of the founders, `anatomy.startingBody.groups`: the grazer with a jaw, [ADR 0023](../decisions/0023-predation.md); two more group-only starters, _omnivore-sprout_ and _omnivore-mandible_, are the grazer with a second mouth, a jaw, and can be named in a group, [ADR 0028](../decisions/0028-omnivore-founders.md), but the default group is still the jaw-only hunter), and the left rail says "Started as ..." and "Plus hunter x4". Factors in the inspector are still against the founder plan, so a scout reads fast and sharp-sighted rather than 1. Measured, none of them raised how many part types evolution reaches; what they change is what each world looks like and eats at the start.

## Directional vision

An eye sees a cone about its axis (its `orientation` placed on the outline), not a circle (ADR 0016, addendum "Directional vision"). A body's **vision** is one cone per working eye plus an all-round touch radius of `senseFloor` times the baseline sensor radius, so a creature always feels what it touches.

- **Food, other organisms and hazards** are perceived only inside a cone (or the touch radius) and only within that cone's reach. The mating signal and the home sense are not vision and stay all-round.
- **Range for angle.** A cone narrower than all-round reaches further: `1 + effects.visionNarrowing * (sqrt(6.28 / fov) - 1)` times the sense range, so a 90 degree eye reaches about twice as far. `visionNarrowing` runs from 0 (no trade) to 1.
- **The founder's eye is a 135 degree forward cone** (field of view 2.356 radians, looking straight ahead): it reaches about 1.63 times the sensor radius, and the sector covers the same area as the old full circle, so a stationary creature sees as much ground as before but only the ground it faces. A body whose eyes are all all-round, or that has no eye, is `omni` and takes the plain circle path (the test helper `ALL_ROUND` is the founder as it was). Evolution can widen or narrow the cone; two narrow eyes on opposite sides cover both ends and the sides stay blind.
- A creature sees through the nearest-first rule inside its cones: the nearest visible food, the nearest visible peer, the nearest visible hazard edge.

## Seeds as food (ADR 0032)

Plants drop seeds, a hard food (three times the bites of grass) every mouth form eats at its own yield: mandible 1, radula 1.3, sprout 0.5, proboscis 0.2, jaw and scavenger 0. A wide gape pays. Measured, worlds with seeds carry more mouth forms (3.4 against 2.4 alive at 100,000 ticks); see [ADR 0032](../decisions/0032-seeds.md).

## The chloroplast (ADR 0035, off)

The seventeenth part, the chloroplast, makes energy from light: `rate x power x light x shade` a second, where light is the place's visibility (region times season) through `lightContrast` and shade is `1 / (1 + shadeStrength x neighbours within shadeRadius)`. It adds to a body's energy but never past its capacity, needs no mouth (a body with leaves and no mouth is valid), and costs mass and upkeep like any part. It is switched off (`anatomy.photosynthesis.enabled`): the `type` gene stops at the join, nothing reads it, and every older world is byte-identical. Measured (8 worlds x 100,000 ticks on the default world) it arises in every world and is never fatal, takes over (above 40 percent of bodies) in three of eight at the first rate tried and does nothing at lower ones, and with 30 percent of the founders starting with leaves (the `Leafy` preset) gives 30 percent more creatures and 1.6 times the living species. The bar (3 to 40 percent of bodies in 6 of 8 worlds) was not met, so it ships off; see [ADR 0035](../decisions/0035-chloroplast.md).

## The scavenger mouth (ADR 0031, off)

A sixth mouth form, the scavenger, is built and switched off (`anatomy.scavenger.enabled`): a narrow band (mouth stat 0.95 and up) at the top of the jaw's, eating carrion at 1.6 and nothing else (no plant, creature or egg). Measured, it cannot live: a founder group of 2, 4 or 8 of 20 left a scavenger lineage alive at 30,000 ticks in 0 of 16 worlds each (4 and 8 founders lost 1 and 4 worlds), a ceiling arm with every carrion lever at its limit kept 0 of 8, and by emergence in the default world there were 5 births and 0 of 8 worlds with one alive at 100,000 ticks. Carrion is what dying bodies leave and most die starved and empty, so the niche is thin by construction. [ADR 0031](../decisions/0031-scavenger-mouth.md) has the table and what could make it viable.

## Limbs and stacking (ADR 0029)

A part with a part parent sits along the parent's axis, so a mouth hung on a flagellum sits at the tail's tip, 2 to 5 body radii out, and bites from there. On seed 4120846439 that plan went from one creature to every creature between 155,000 and 220,000 ticks (limb bodies bred 23 percent more). Three switches in `anatomy.effects`, all **off** (none met the bar, ADR 0029): `maxMouthOffset` clamps the bite point (it did not stop the takeover on its own), `carrierParentsOnly` lets only an eyestalk, skeleton or join carry a part (it removes the exploit everywhere but cost one world in eight), `limbUpkeep` prices the lever arm (unreliable). With `maxMouthOffset` on, a tail mouth is still drawn at the tip. A fourth, **on by default** (ADR 0030): `limbEfficiency` 0.25 cuts a part hung on a non-carrier part to a quarter of its power for each such parent (a mouth on a tail bites and digests at a quarter, on two tails a sixteenth; mass and upkeep stay full; an eye on an eyestalk is not cut). It stopped the takeover on all four seeds that had it, where the three above did not, without losing worlds.

Stacking copies of one part is linear for stomach, intestine, mouth, lipid, mender, membrane, gyro and sniffer, and saturates for eye range, armor, toxin tolerance and the pheromone signal. In the world the copies are rare (30,000 ticks: stomach 2 or more in 6 percent of bodies) and bodies with more copies have no measured edge over bodies with one and the same part count, so nothing diminishes.

## What the renderer and inspector are given

Each drawn part (`PartSnapshot`) carries its `slot`, its `parent` (the index of the part it hangs from in the same array, always smaller than its own index, or `-1` for the body), its `sight` (a working eye's half-angle and reach in world units, else `null`) and the geometry it had before. The inspector's `InspectorPart` adds the parent slot, the tip, the integrity, the part's mass and upkeep (`partCostOf`: the parts plus the bare body add up to the body's mass, and the parts' upkeep to its upkeep) and the part's stats in real units from `PART_STATS`.
