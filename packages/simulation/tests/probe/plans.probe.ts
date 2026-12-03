import { describe, it } from 'vitest'
import { appendFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { scavengerFromOf } from '@evo/contracts'
import { World } from '../../src/index'
import {
  bodySignature,
  PERSISTENT_SAMPLES,
  PERSISTENT_SHARE
} from '../../src/observatory/signatures'

/**
 * Why did "plans that took hold" read lower in bigger populations (ADR 0033, ADR 0034)? The observatory
 * counts a body plan as having taken hold when it is alive for three samples in a row **and has reached
 * 2 percent of the population** once. In a population that holds more plans, fewer reach 2 percent, so
 * the count can fall while the plans that persist do not. This replays the observatory's novelty
 * tracking beside two **absolute** floors (a plan alive three samples in a row with at least 3, and at
 * least 5, creatures at some sample), and checks its own 2 percent count against the observatory's.
 * A measurement, not a test.
 *
 * Environment: `PLANS_NAME`, `PLANS_CONFIG` (JSON overrides), `PLANS_SEEDS` (default 1..8),
 * `PLANS_TICKS` (default 30000). Appends to `<tmpdir>/evo-probe/plans-<name>.txt`.
 */
const NAME = process.env.PLANS_NAME ?? 'default'
const EXTRA = JSON.parse(process.env.PLANS_CONFIG ?? '{}') as Record<string, unknown>
const SEEDS = (process.env.PLANS_SEEDS ?? '1,2,3,4,5,6,7,8').split(',').map(Number)
const TICKS = Number(process.env.PLANS_TICKS ?? 30_000)
const SAMPLE_EVERY = 500

/** The observatory's tracker, with the floor for "has reached" as a count and/or a share. */
class Tracker {
  private readonly streak = new Map<string, number>()
  private readonly reached = new Set<string>()
  readonly counted = new Set<string>()
  constructor(
    private readonly minShare: number,
    private readonly minCount: number
  ) {}

  observe(populations: ReadonlyMap<string, number>): void {
    let total = 0
    for (const count of populations.values()) total += count
    const next = new Map<string, number>()
    for (const [signature, count] of populations) {
      if (count <= 0) continue
      next.set(signature, (this.streak.get(signature) ?? 0) + 1)
      if ((total > 0 && count / total >= this.minShare) || count >= this.minCount) {
        this.reached.add(signature)
      }
      if (
        !this.counted.has(signature) &&
        (next.get(signature) as number) >= PERSISTENT_SAMPLES &&
        this.reached.has(signature)
      ) {
        this.counted.add(signature)
      }
    }
    this.streak.clear()
    for (const [signature, run] of next) this.streak.set(signature, run)
  }
}

describe('plans probe', () => {
  it(`measures ${NAME}`, () => {
    const lines: string[] = []
    const sums = { share: 0, count3: 0, count5: 0, observatory: 0, ever: 0, alive: 0, pop: 0, n: 0 }
    for (const seed of SEEDS) {
      const world = World.create({ seed, config: EXTRA as never })
      // Share only (the observatory's rule), then an absolute floor alone (a share of 2 means never).
      const share = new Tracker(PERSISTENT_SHARE, Infinity)
      const count3 = new Tracker(2, 3)
      const count5 = new Tracker(2, 5)
      const ever = new Set<string>()
      let aliveLast = 0
      let popSum = 0
      let samples = 0
      const scavenger = scavengerFromOf(world.config.anatomy)
      for (let tick = 1; tick <= TICKS; tick++) {
        world.step()
        if (world.isExtinct) break
        if (tick % SAMPLE_EVERY !== 0) continue
        const populations = new Map<string, number>()
        for (const o of world.snapshot().organisms) {
          const parts = world.anatomyOf(o.id)?.anatomy.parts ?? []
          const key = bodySignature(parts, scavenger)
          populations.set(key, (populations.get(key) ?? 0) + 1)
          ever.add(key)
        }
        share.observe(populations)
        count3.observe(populations)
        count5.observe(populations)
        aliveLast = populations.size
        popSum += world.snapshot().organisms.length
        samples++
      }
      const observed = world.observatory()?.samples.at(-1)?.persistentPlans ?? 0
      sums.share += share.counted.size
      sums.count3 += count3.counted.size
      sums.count5 += count5.counted.size
      sums.observatory += observed
      sums.ever += ever.size
      sums.alive += aliveLast
      sums.pop += popSum / Math.max(1, samples)
      sums.n++
      lines.push(
        `${NAME} seed=${seed} extinct=${world.isExtinct} pop=${(popSum / Math.max(1, samples)).toFixed(1)} ` +
          `observatory=${observed} share2pct=${share.counted.size} count>=3=${count3.counted.size} ` +
          `count>=5=${count5.counted.size} plansEver=${ever.size} plansAlive=${aliveLast}`
      )
    }
    const n = Math.max(1, sums.n)
    lines.push(
      `${NAME} TOTAL worlds=${sums.n} meanPop=${(sums.pop / n).toFixed(1)} observatory=${(sums.observatory / n).toFixed(1)} ` +
        `share2pct=${(sums.share / n).toFixed(1)} count>=3=${(sums.count3 / n).toFixed(1)} count>=5=${(sums.count5 / n).toFixed(1)} ` +
        `plansEver=${(sums.ever / n).toFixed(1)} plansAlive=${(sums.alive / n).toFixed(1)}`
    )
    const dir = join(tmpdir(), 'evo-probe')
    mkdirSync(dir, { recursive: true })
    appendFileSync(join(dir, `plans-${NAME}.txt`), lines.join('\n') + '\n')
    console.log(lines.join('\n'))
  }, 7_200_000)
})
