import { describe, it } from 'vitest'
import { appendFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PART_TYPES } from '@evo/contracts'
import { World } from '../../src/index'
import { mouthsOf } from '../../src/organisms/mouths'

/**
 * World size and food (ADR 0033): what a bigger world with more food does to a run that starts with the
 * same founders. Per world: extinct, population at 10,000, 20,000 and 30,000 ticks (how fast it fills), mean
 * and lowest, starved share of deaths, births and successful matings per 1,000 creature-ticks (mate
 * finding), living species and species ever founded, part types ever carried, distinct part lists and mouth
 * forms at the end, the observatory's plans that took hold, and milliseconds a tick (wall time of the
 * stepping loop, so it reads high when several probes share the cores). A measurement, not a test.
 *
 * Environment: `SIZE_NAME` (label), `SIZE_CONFIG` (JSON overrides), `SIZE_SEEDS` (default 1..8),
 * `SIZE_TICKS` (default 30000). Appends to `<tmpdir>/evo-probe/size-<name>.txt`.
 */
const NAME = process.env.SIZE_NAME ?? 'default'
const EXTRA = JSON.parse(process.env.SIZE_CONFIG ?? '{}') as Record<string, unknown>
const SEEDS = (process.env.SIZE_SEEDS ?? '1,2,3,4,5,6,7,8').split(',').map(Number)
const TICKS = Number(process.env.SIZE_TICKS ?? 30_000)
const SAMPLE = 2_500
const MARKS = [10_000, 20_000, 30_000]

const f1 = (x: number): string => x.toFixed(1)
const pct = (x: number): string => `${Math.round(100 * x)}%`

describe('size probe', () => {
  it(`measures ${NAME}`, () => {
    const lines: string[] = []
    const typesEver = new Set<string>()
    const totals = {
      worlds: 0,
      extinct: 0,
      pop: 0,
      lowest: Infinity,
      starved: 0,
      deaths: 0,
      births: 0,
      matings: 0,
      creatureTicks: 0,
      species: 0,
      founded: 0,
      lists: 0,
      forms: 0,
      plans: 0,
      ms: 0,
      ticks: 0
    }
    for (const seed of SEEDS) {
      const world = World.create({ seed, config: EXTRA as never })
      const marks = new Map<number, number>()
      let starved = 0
      let deaths = 0
      let births = 0
      let matings = 0
      let creatureTicks = 0
      let popSum = 0
      let samples = 0
      let lowest = Infinity
      let steps = 0
      let wallMs = 0

      for (let tick = 1; tick <= TICKS; tick++) {
        const t0 = performance.now()
        world.step()
        wallMs += performance.now() - t0
        steps++
        if (world.isExtinct) break
        for (const e of world.events.eventsThisTick()) {
          if (e.type === 'organism-born') births++
          else if (e.type === 'organism-died') {
            deaths++
            if (e.cause === 'starvation') starved++
          } else if (e.type === 'reproduction-attempted' && e.succeeded) matings += 2
        }
        if (tick % 100 === 0) creatureTicks += world.snapshot().population.active * 100
        if (tick % SAMPLE === 0) {
          const snap = world.snapshot()
          popSum += snap.organisms.length
          lowest = Math.min(lowest, snap.organisms.length)
          samples++
          for (const o of snap.organisms) {
            for (const p of world.anatomyOf(o.id)?.anatomy.parts ?? []) {
              if (p.functional) typesEver.add(p.type)
            }
          }
        }
        if (MARKS.includes(tick)) marks.set(tick, world.snapshot().population.active)
      }
      const snap = world.snapshot()
      const lists = new Set(
        snap.organisms.map((o) =>
          (world.anatomyOf(o.id)?.anatomy.parts ?? [])
            .filter((p) => p.functional)
            .map((p) => p.type)
            .sort()
            .join(',')
        )
      )
      const forms = new Set(
        snap.organisms.map(
          (o) => mouthsOf(world.genomeOf(o.id) as never, world.config)[0]?.form ?? 'none'
        )
      )
      const series = world.observatory()
      const last = series?.samples.at(-1)
      const living = world.species.active().length
      const founded = world.species.size
      const extinct = world.isExtinct
      totals.worlds++
      if (extinct) totals.extinct++
      totals.pop += popSum / Math.max(1, samples)
      totals.lowest = Math.min(totals.lowest, extinct ? 0 : lowest)
      totals.starved += starved
      totals.deaths += deaths
      totals.births += births
      totals.matings += matings
      totals.creatureTicks += creatureTicks
      totals.species += living
      totals.founded += founded
      totals.lists += lists.size
      totals.forms += forms.size
      totals.plans += last?.persistentPlans ?? 0
      totals.ms += wallMs
      totals.ticks += steps
      lines.push(
        `${NAME} seed=${seed} extinct=${extinct} pop@10k/20k/30k=${MARKS.map((m) => marks.get(m) ?? '-').join('/')} ` +
          `mean=${f1(popSum / Math.max(1, samples))} lowest=${extinct ? 0 : lowest} starved=${pct(deaths > 0 ? starved / deaths : 0)} ` +
          `births/1000ct=${f1((1000 * births) / Math.max(1, creatureTicks))} matings/1000ct=${f1((1000 * matings) / Math.max(1, creatureTicks))} ` +
          `species(living/founded)=${living}/${founded} lists=${lists.size} forms=${forms.size} plansTookHold=${last?.persistentPlans ?? 0} ` +
          `ms/tick=${(wallMs / Math.max(1, steps)).toFixed(2)}`
      )
    }
    const n = Math.max(1, totals.worlds)
    lines.push(
      `${NAME} TOTAL worlds=${totals.worlds} extinct=${totals.extinct} meanPop=${f1(totals.pop / n)} lowest=${totals.lowest} ` +
        `starved=${pct(totals.deaths > 0 ? totals.starved / totals.deaths : 0)} births/1000ct=${f1((1000 * totals.births) / Math.max(1, totals.creatureTicks))} ` +
        `matings/1000ct=${f1((1000 * totals.matings) / Math.max(1, totals.creatureTicks))} species(living/founded)=${f1(totals.species / n)}/${f1(totals.founded / n)} ` +
        `partTypesEver=${typesEver.size}/${PART_TYPES.length} meanLists=${f1(totals.lists / n)} meanForms=${f1(totals.forms / n)} ` +
        `plansTookHold=${f1(totals.plans / n)} ms/tick=${(totals.ms / Math.max(1, totals.ticks)).toFixed(2)}`
    )
    const dir = join(tmpdir(), 'evo-probe')
    mkdirSync(dir, { recursive: true })
    appendFileSync(join(dir, `size-${NAME}.txt`), lines.join('\n') + '\n')
    console.log(lines.join('\n'))
  }, 7_200_000)
})
