import { describe, it } from 'vitest'
import { appendFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PART_TYPES } from '@evo/contracts'
import { World } from '../../src/index'
import { mouthsOf } from '../../src/organisms/mouths'

/**
 * The chloroplast (ADR 0035): does a second energy source take hold, and what does it do to a world?
 * Per world: extinct, mean and lowest population, the share of bodies with a working chloroplast at
 * 25,000 / 50,000 / 100,000 ticks (and when one was first seen), how many bodies at the end have no
 * working mouth (pure autotrophs), the share of all energy taken in that was made from light, the starved
 * share of deaths, living species and species founded, distinct part lists and mouth forms at the end, the
 * observatory's plans that took hold, and milliseconds a tick. A measurement, not a test.
 *
 * Environment: `PHOTO_NAME` (label), `PHOTO_CONFIG` (JSON overrides), `PHOTO_SEEDS` (default 1..8),
 * `PHOTO_TICKS` (default 100000). Appends to `<tmpdir>/evo-probe/photo-<name>.txt`.
 */
const NAME = process.env.PHOTO_NAME ?? 'default'
const EXTRA = JSON.parse(process.env.PHOTO_CONFIG ?? '{}') as Record<string, unknown>
const SEEDS = (process.env.PHOTO_SEEDS ?? '1,2,3,4,5,6,7,8').split(',').map(Number)
const TICKS = Number(process.env.PHOTO_TICKS ?? 100_000)
const SAMPLE = 2_500
const MARKS = [25_000, 50_000, 100_000]

const f1 = (x: number): string => x.toFixed(1)
const pct = (x: number): string => `${Math.round(100 * x)}%`

describe('photosynthesis probe', () => {
  it(`measures ${NAME}`, () => {
    const lines: string[] = []
    const totals = {
      worlds: 0,
      extinct: 0,
      pop: 0,
      lowest: Infinity,
      starved: 0,
      deaths: 0,
      lists: 0,
      forms: 0,
      species: 0,
      founded: 0,
      plans: 0,
      light: 0,
      food: 0,
      ms: 0,
      ticks: 0,
      held: 0,
      shareAtEnd: 0,
      auto: 0
    }
    for (const seed of SEEDS) {
      const world = World.create({ seed, config: EXTRA as never })
      const marks = new Map<number, string>()
      let starved = 0
      let deaths = 0
      let food = 0
      let popSum = 0
      let samples = 0
      let lowest = Infinity
      let steps = 0
      let wallMs = 0
      let firstSeen = -1
      let shareAtEnd = 0
      const bearers = (): { n: number; total: number } => {
        const organisms = world.snapshot().organisms
        let n = 0
        for (const o of organisms) {
          if (
            (world.anatomyOf(o.id)?.anatomy.parts ?? []).some(
              (p) => p.functional && p.type === 'chloroplast'
            )
          ) {
            n++
          }
        }
        return { n, total: organisms.length }
      }
      for (let tick = 1; tick <= TICKS; tick++) {
        const t0 = performance.now()
        world.step()
        wallMs += performance.now() - t0
        steps++
        if (world.isExtinct) break
        for (const e of world.events.eventsThisTick()) {
          if (e.type === 'organism-died') {
            deaths++
            if (e.cause === 'starvation') starved++
          } else if (e.type === 'resource-bitten') food += e.intake
          else if (e.type === 'organism-bitten') food += e.intake
          else if (e.type === 'egg-eaten') food += e.intake
          else if (e.type === 'resource-consumed' && !world.config.feeding.enabled)
            food += e.energyGained
        }
        if (tick % SAMPLE === 0) {
          const snap = world.snapshot()
          popSum += snap.organisms.length
          lowest = Math.min(lowest, snap.organisms.length)
          samples++
          if (firstSeen < 0 && bearers().n > 0) firstSeen = tick
        }
        if (MARKS.includes(tick)) {
          const b = bearers()
          marks.set(tick, `${b.n}/${b.total}`)
          if (tick === TICKS) shareAtEnd = b.total > 0 ? b.n / b.total : 0
        }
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
      const auto = snap.organisms.filter((o) => {
        const parts = world.anatomyOf(o.id)?.anatomy.parts ?? []
        return (
          parts.some((p) => p.functional && p.type === 'chloroplast') &&
          !parts.some((p) => p.functional && p.type === 'mouth')
        )
      }).length
      const last = world.observatory()?.samples.at(-1)
      const living = world.species.active().length
      const founded = world.species.size
      const extinct = world.isExtinct
      const light = world.lightEnergyMade
      const end = bearers()
      const held = end.n / Math.max(1, end.total)
      totals.worlds++
      if (extinct) totals.extinct++
      totals.pop += popSum / Math.max(1, samples)
      totals.lowest = Math.min(totals.lowest, extinct ? 0 : lowest)
      totals.starved += starved
      totals.deaths += deaths
      totals.lists += lists.size
      totals.forms += forms.size
      totals.species += living
      totals.founded += founded
      totals.plans += last?.persistentPlans ?? 0
      totals.light += light
      totals.food += food
      totals.ms += wallMs
      totals.ticks += steps
      totals.held += held
      totals.shareAtEnd += shareAtEnd
      totals.auto += auto
      lines.push(
        `${NAME} seed=${seed} extinct=${extinct} mean=${f1(popSum / Math.max(1, samples))} lowest=${extinct ? 0 : lowest} ` +
          `bearers@25k/50k/100k=${MARKS.map((m) => marks.get(m) ?? '-').join(' ')} firstSeen=${firstSeen} autotrophs=${auto} ` +
          `lightShareOfEnergyIn=${pct(light / Math.max(1e-9, light + food))} starved=${pct(deaths > 0 ? starved / deaths : 0)} ` +
          `species(living/founded)=${living}/${founded} lists=${lists.size} forms=${forms.size} plansTookHold=${last?.persistentPlans ?? 0} ` +
          `ms/tick=${(wallMs / Math.max(1, steps)).toFixed(2)}`
      )
    }
    const n = Math.max(1, totals.worlds)
    lines.push(
      `${NAME} TOTAL worlds=${totals.worlds} extinct=${totals.extinct} meanPop=${f1(totals.pop / n)} lowest=${totals.lowest} ` +
        `meanBearerShareEnd=${pct(totals.held / n)} meanAutotrophsEnd=${f1(totals.auto / n)} ` +
        `lightShareOfEnergyIn=${pct(totals.light / Math.max(1e-9, totals.light + totals.food))} starved=${pct(totals.deaths > 0 ? totals.starved / totals.deaths : 0)} ` +
        `species(living/founded)=${f1(totals.species / n)}/${f1(totals.founded / n)} meanLists=${f1(totals.lists / n)} meanForms=${f1(totals.forms / n)} ` +
        `plansTookHold=${f1(totals.plans / n)} partTypes=${PART_TYPES.length} ms/tick=${(totals.ms / Math.max(1, totals.ticks)).toFixed(2)}`
    )
    const dir = join(tmpdir(), 'evo-probe')
    mkdirSync(dir, { recursive: true })
    appendFileSync(join(dir, `photo-${NAME}.txt`), lines.join('\n') + '\n')
    console.log(lines.join('\n'))
  }, 7_200_000)
})
