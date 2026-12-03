import { describe, it } from 'vitest'
import { appendFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { WorldEvent } from '@evo/contracts'
import { World } from '../../src/index'

/**
 * What the statistical gates that read the default world say about a given world (ADR 0034). The gates
 * (`ecology/exit-criteria`, `species/exit-criteria`) each pin one or two seeds; a default that moves the
 * numbers needs them re-measured over many seeds before a bound is changed. Per seed:
 *
 * - `GATE=species`: peak living species over 30,000 ticks sampled every 1,000, peak population, species
 *   gone extinct and long-lived ones, and the wall seconds (the gates' time budgets).
 * - `GATE=niche`: the share of meals that are fungus in cave terrain, volcanic terrain and the two together
 *   after 12,000 ticks, and the meals counted.
 * - `GATE=stability`: mean, lowest and highest population over 50,000 ticks as the stability gates sample
 *   it (every 1,000 ticks after a 10,000-tick burn-in), for the seeds 1 to 8 and 33 to 40 they use.
 * - `GATE=seasons`: spawns by season over four default years (winter against autumn) and over three years
 *   of a harsh cycle (winter against summer).
 *
 * A measurement, not a test. Environment: `GATE`, `GATE_NAME`, `GATE_CONFIG` (JSON overrides),
 * `GATE_SEEDS` (default 1..8). Appends to `<tmpdir>/evo-probe/gates-<name>.txt`.
 */
const GATE = process.env.GATE ?? 'species'
const NAME = process.env.GATE_NAME ?? 'default'
const EXTRA = JSON.parse(process.env.GATE_CONFIG ?? '{}') as Record<string, unknown>
const SEEDS = (process.env.GATE_SEEDS ?? '1,2,3,4,5,6,7,8').split(',').map(Number)
const SEASON_NAMES = ['spring', 'summer', 'autumn', 'winter']

const f2 = (x: number): string => x.toFixed(2)

function speciesLine(seed: number): string {
  const t0 = performance.now()
  const world = World.create({ seed, config: EXTRA as never })
  let maxActive = 0
  let peakPop = 0
  for (let i = 0; i < 30; i++) {
    world.run(1_000)
    maxActive = Math.max(maxActive, world.species.active().length)
    peakPop = Math.max(peakPop, world.snapshot().population.active)
    if (world.isExtinct) break
  }
  const extinct = world.species.list().filter((s) => s.extinctAtTick !== null)
  const longLived = extinct.filter((s) => (s.extinctAtTick as number) - s.createdAtTick > 2_000)
  return (
    `${NAME} species seed=${seed} extinctWorld=${world.isExtinct} maxActive=${maxActive} peakPop=${peakPop} ` +
    `extinctSpecies=${extinct.length} longLived=${longLived.length} founded=${world.species.size} ` +
    `seconds=${((performance.now() - t0) / 1000).toFixed(0)}`
  )
}

function nicheLine(seed: number): string {
  const t0 = performance.now()
  const world = World.create({
    seed,
    config: { history: { maxEvents: 600_000 }, ...EXTRA } as never
  })
  world.run(12_000)
  const fungus = world.config.ecology.resourceKinds.kinds.findIndex((k) => k.name === 'fungus')
  const meals = new Map<string, { total: number; fungus: number }>()
  for (const e of world.events.list() as readonly WorldEvent[]) {
    if (e.type !== 'resource-consumed') continue
    const type = String(world.regionTypeAt(e.position.x, e.position.y))
    const tally = meals.get(type) ?? { total: 0, fungus: 0 }
    tally.total += 1
    if (e.kind === fungus) tally.fungus += 1
    meals.set(type, tally)
  }
  const share = (types: string[]): string => {
    const total = types.reduce((s, t) => s + (meals.get(t)?.total ?? 0), 0)
    const f = types.reduce((s, t) => s + (meals.get(t)?.fungus ?? 0), 0)
    return total === 0 ? 'none' : `${f2(f / total)}(${f}/${total})`
  }
  const grows = new Set<string>(world.config.ecology.resourceKinds.kinds[fungus]?.regions ?? [])
  const nonGrowing = [...meals.keys()].filter((t) => !grows.has(t))
  return (
    `${NAME} niche seed=${seed} cave=${share(['cave'])} volcanic=${share(['volcanic'])} ` +
    `niche=${share(['cave', 'volcanic'])} nonFungusRegions=${nonGrowing.map((t) => `${t}:${share([t])}`).join('/')} ` +
    `seconds=${((performance.now() - t0) / 1000).toFixed(0)}`
  )
}

/** The stability gates' sampling: 50,000 ticks, every 1,000 after a 10,000-tick burn-in (`support/ecology-stability.ts`). */
function stabilityLine(seed: number): string {
  const t0 = performance.now()
  const world = World.create({ seed, config: EXTRA as never })
  const samples: number[] = []
  for (let i = 0; i < 50; i++) {
    world.run(1_000)
    if (i >= 10) samples.push(world.snapshot().population.active)
    if (world.isExtinct) break
  }
  const mean = samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length)
  return (
    `${NAME} stability seed=${seed} extinct=${world.isExtinct} mean=${mean.toFixed(1)} ` +
    `min=${Math.min(...samples)} max=${Math.max(...samples)} ` +
    `endPop=${world.snapshot().population.active} endLivingSpecies=${world.species.active().length} ` +
    `seconds=${((performance.now() - t0) / 1000).toFixed(0)}`
  )
}

function spawnsBySeason(world: World, ticks: number): Record<string, number> {
  const counts: Record<string, number> = { spring: 0, summer: 0, autumn: 0, winter: 0 }
  for (const e of world.events.list() as readonly WorldEvent[]) {
    if (e.type === 'resource-spawned' && e.tick > 0 && e.tick <= ticks) {
      counts[SEASON_NAMES[Math.floor(e.tick / 2000) % 4] as string]! += 1
    }
  }
  return counts
}

function seasonsLine(seed: number): string {
  const t0 = performance.now()
  const calm = World.create({
    seed,
    config: { history: { maxEvents: 600_000 }, ...EXTRA } as never
  })
  calm.run(32_000)
  const c = spawnsBySeason(calm, 32_000)
  const harshWorld = World.create({
    seed,
    config: {
      history: { maxEvents: 600_000 },
      ...EXTRA,
      ecology: {
        seasons: {
          seasons: {
            winter: { regeneration: 0.2, reproductionScale: 0.3, temperature: -0.5 },
            summer: { regeneration: 1.3 }
          }
        }
      }
    } as never
  })
  harshWorld.run(24_000)
  const h = spawnsBySeason(harshWorld, 24_000)
  return (
    `${NAME} seasons seed=${seed} default winter/autumn=${f2((c['winter'] as number) / Math.max(1, c['autumn'] as number))} ` +
    `(${c['winter']}/${c['autumn']}) harsh winter/summer=${f2((h['winter'] as number) / Math.max(1, h['summer'] as number))} ` +
    `(${h['winter']}/${h['summer']}) seconds=${((performance.now() - t0) / 1000).toFixed(0)}`
  )
}

describe('default gates probe', () => {
  it(`measures ${GATE} for ${NAME}`, () => {
    const lines: string[] = []
    for (const seed of SEEDS) {
      lines.push(
        GATE === 'species'
          ? speciesLine(seed)
          : GATE === 'niche'
            ? nicheLine(seed)
            : GATE === 'stability'
              ? stabilityLine(seed)
              : seasonsLine(seed)
      )
    }
    const dir = join(tmpdir(), 'evo-probe')
    mkdirSync(dir, { recursive: true })
    appendFileSync(join(dir, `gates-${NAME}.txt`), lines.join('\n') + '\n')
    console.log(lines.join('\n'))
  }, 7_200_000)
})
