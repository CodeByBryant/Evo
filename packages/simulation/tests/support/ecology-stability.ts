import { describe, expect, it } from 'vitest'
import { World } from '../../src/index'

/**
 * The held-out seeds are split over four files (ecology-stability-1 to -4) so CI can run them in
 * parallel; each file checks its half with this function.
 *
 * Held-out seeds for the ecology stability measurement (docs/ecology/ecology.md, "Measured
 * behavior"). Seeds 1-4 are the strict Phase 5 gate in brain-long-run.test.ts; these four were
 * not used to pick the defaults' direction and are allowed a little more room, because worlds
 * with regions, seasons and hazards vary more from map to map. Measured when the defaults were
 * set (50,000 ticks, sampled every 1,000 after a 10,000-tick burn-in): means 23.8-41, minimum 13,
 * maximum 62. The bounds below are looser than that. Across 32 seeds one world went extinct, so
 * the property tested here is "these worlds persist", not "every world must".
 *
 * Phase 7 (ADR 0010, mate seeking) added seeds 33-40, held out from the tuning that set the
 * mating-signal range and the food supply. Measured then: means 25.9-41.3, minimum 15, maximum 57.
 * Across 128 seeds one world went extinct, so these are a guard against regressions of the
 * mate-seeking benefit (the baseline lost 2 of 64), not a proof that no world can.
 *
 * Bites (ADR 0017) stop food energy being wasted, so populations are larger: over these 12 seeds
 * (same sampling) means are 57.0-68.7, minimum 41, maximum 85, and no world went extinct. The
 * bounds were widened to match (mean 25-90, minimum 15, maximum 110); the starvation tuning
 * decides where the population should settle. *
 * Patches, plants and the 700 field (ADR 0021): over these 16 seeds (1-8 and 33-40, same sampling)
 * means are 43.0-81.5, minimum 16, maximum 123, and no world went extinct. Only the ceiling
 * moved: 110 became 140 (it was 87 and 85 before bites and plants), still a seventh of
 * `maxPopulation`; means and the floor of 15 are as they were.
 *
 * Carcasses for the jaw alone (ADR 0026, the owner's decision) take the carrion energy away from the
 * herbivores that were eating it (5 percent of all intake): over these 12 seeds (5-8 and 33-40, same
 * sampling) means are 37.7-77.2, minimum 10 (seed 6; the next lowest is 17), maximum 118, and no world
 * went extinct. The floor moved from 15 to 8; means and the ceiling hold.
 *
 * Twice the food (ADR 0034): over all 16 seeds (1-8 and 33-40, same sampling) means are 110.2-140.8,
 * minimum 53, maximum 358 (seed 2's one boom; the next highest is 242), and no world went extinct. The
 * population follows the food (61 creatures became 119 at 100,000 ticks in ADR 0033's sweep), so every
 * bound moved with it: mean 50-200 (it was 25-90), floor 30 (it was 8; the lowest seen is 53, so the
 * floor is a guard against a collapse, not a measurement of the old thin worlds) and ceiling 500
 * (it was 140; a half of `maxPopulation`, 1.4 times the highest seen).
 */
export function describeStability(seeds: readonly number[]): void {
  describe('the default ecology keeps held-out worlds alive', () => {
    it.each(seeds)(
      'seed %i: 50,000 ticks stay valid, populated and bounded',
      (seed) => {
        const world = World.create({ seed, validateEveryTicks: 2000 })
        const samples: number[] = []
        for (let i = 0; i < 50; i++) {
          world.run(1000)
          if (i >= 10) samples.push(world.snapshot().population.active)
        }
        const mean = samples.reduce((a, b) => a + b, 0) / samples.length
        expect(world.isExtinct).toBe(false)
        expect(mean).toBeGreaterThan(50)
        expect(mean).toBeLessThan(200)
        expect(Math.min(...samples)).toBeGreaterThanOrEqual(30)
        expect(Math.max(...samples)).toBeLessThanOrEqual(500)
        expect(world.validate()).toEqual({ ok: true, errors: [] })
        // the ecology was actually in play
        const { metrics, hazards } = world.snapshot()
        expect(metrics.organismsBorn).toBeGreaterThan(200)
        expect(world.regionTypeAt(10, 10)).not.toBeNull()
        expect(hazards.length).toBeGreaterThan(0)
      },
      // 50,000 ticks of a world with twice the creatures (ADR 0034): 175 to 263 s alone and over 300 s with two
      // shards sharing four cores, so the budget is over three times the slowest; the bounds above are the claim.
      900_000
    )
  })
}
