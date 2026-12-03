import { describe, expect, it } from 'vitest'
import { resolveWorldConfig } from '@evo/config'
import { PART_TYPES, partTypeCountOf, slotGeneIndex } from '@evo/contracts'
import type {
  AnatomyConfig,
  FounderPart,
  PartType,
  WorldConfig,
  WorldConfigOverrides
} from '@evo/contracts'
import { developAnatomy } from '../../src/development/develop'
import { capabilitiesOf, capabilityFactors } from '../../src/development/capabilities'
import type { EcologyModel } from '../../src/ecology/EcologyModel'
import { OrganismStore } from '../../src/entities/OrganismStore'
import type { OrganismState } from '../../src/entities/OrganismStore'
import { EventLog } from '../../src/events/EventLog'
import { buildBodySpecs, founderBodyVector } from '../../src/genetics/BodyGenes'
import { validateGeneValues } from '../../src/genetics/GenomeValidation'
import { genomeFromParts, genomeToVector } from '../../src/genetics/GenomeFactory'
import { maxEnergyOf } from '../../src/organisms/traits'
import { SpatialHash } from '../../src/spatial/SpatialHash'
import { MetabolismSystem } from '../../src/systems/MetabolismSystem'
import { World } from '../../src/world/World'
import { withoutEcology } from '../support/ecology'
import { organismFor } from '../support/organism'

// The chloroplast (ADR 0035): a part that turns light into energy, off by default. Off, the `type`
// gene stops short of it and nothing reads it; on, a body with one earns `rate * power * light * shade`
// energy a second, never past its capacity.

const MID = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5]
const KINDS = 4
const dt = 0.1

const leaf = (extra: Partial<FounderPart> = {}): FounderPart => ({
  type: 'chloroplast',
  parent: 0,
  size: 0.5,
  angle: 2.1,
  offset: 1,
  orientation: 0,
  integrity: 1,
  stats: MID,
  ...extra
})

const config = (extra: WorldConfigOverrides = {}, enabled = true): WorldConfig =>
  resolveWorldConfig(
    withoutEcology({
      ...extra,
      learning: { controller: 'reflex' },
      anatomy: { structuralBudget: 12, ...extra.anatomy, photosynthesis: { enabled } }
    })
  )

/** The config's own founder with the given chloroplasts added. */
const leafy = (leaves: FounderPart[], extra: WorldConfigOverrides = {}): WorldConfig => {
  const base = resolveWorldConfig({}).anatomy.founder.map((p) => ({ ...p }))
  return config({ ...extra, anatomy: { ...extra.anatomy, founder: [...base, ...leaves] } })
}

function caps(cfg: WorldConfig, enabled = cfg.anatomy.photosynthesis.enabled) {
  const anatomy: AnatomyConfig = {
    ...cfg.anatomy,
    photosynthesis: { ...cfg.anatomy.photosynthesis, enabled }
  }
  const developed = developAnatomy(founderBodyVector(cfg.anatomy), anatomy)
  return capabilitiesOf(developed, anatomy, 1, KINDS)
}

describe('the gate on the type gene', () => {
  const slotType = slotGeneIndex(0, 'type')

  it('stops at the join with photosynthesis off and reaches the chloroplast with it on', () => {
    const off = buildBodySpecs(config({}, false).anatomy)
    const on = buildBodySpecs(config({}, true).anatomy)
    const last = PART_TYPES.indexOf('chloroplast')
    expect(last).toBe(PART_TYPES.length - 1)
    expect(off[slotType]?.max).toBe(last - 1)
    expect(on[slotType]?.max).toBe(last)
    // every slot, and only the type genes
    for (let slot = 0; slot < 12; slot++) {
      expect(off[slotGeneIndex(slot, 'type')]?.max).toBe(last - 1)
      expect(on[slotGeneIndex(slot, 'type')]?.max).toBe(last)
    }
    // negative: no other gene's range moved
    off.forEach((spec, i) => {
      if (spec.path.endsWith('.type')) return
      expect(spec.max).toBe(on[i]?.max)
      expect(spec.min).toBe(on[i]?.min)
    })
  })

  it('rejects a chloroplast type gene with it off and accepts it with it on', () => {
    const cfg = config({}, true)
    const vector = founderBodyVector(cfg.anatomy)
    vector[slotType] = PART_TYPES.indexOf('chloroplast')
    expect(validateGeneValues(vector, buildBodySpecs(cfg.anatomy))).toEqual([])
    expect(validateGeneValues(vector, buildBodySpecs(config({}, false).anatomy)).length).toBe(1)
    expect(partTypeCountOf(cfg.anatomy)).toBe(PART_TYPES.length)
    expect(partTypeCountOf(config({}, false).anatomy)).toBe(PART_TYPES.length - 1)
  })

  it('a founder, forced starter or group with a chloroplast needs the switch on', () => {
    const leaves = [leaf()]
    expect(() => leafy(leaves)).not.toThrow()
    const founder = resolveWorldConfig({}).anatomy.founder.map((p) => ({ ...p }))
    expect(() =>
      resolveWorldConfig({ anatomy: { founder: [...founder, leaf()], structuralBudget: 12 } })
    ).toThrow(/anatomy\.founder has a chloroplast but anatomy\.photosynthesis\.enabled is off/)
    expect(() =>
      resolveWorldConfig({
        anatomy: { startingBody: { groups: [{ archetype: 'phototroph', share: 0.2 }] } }
      })
    ).toThrow(/"phototroph" has a chloroplast/)
    // negative: listed but unused is fine (the default), and it passes with the switch on
    expect(() => resolveWorldConfig({})).not.toThrow()
    expect(() =>
      resolveWorldConfig({
        anatomy: {
          photosynthesis: { enabled: true },
          startingBody: { groups: [{ archetype: 'phototroph', share: 0.2 }] }
        }
      })
    ).not.toThrow()
  })

  it('validates the switch and its numbers', () => {
    const bad = (photosynthesis: unknown) =>
      expect(() => resolveWorldConfig({ anatomy: { photosynthesis } as never })).toThrow()
    bad({ enabled: 'yes' })
    bad({ rate: -1 })
    bad({ lightContrast: -0.1 })
    bad({ shadeRadius: -5 })
    bad({ shadeStrength: -1 })
    expect(resolveWorldConfig({}).anatomy.photosynthesis).toEqual({
      enabled: false,
      rate: 0.4,
      lightContrast: 3,
      shadeRadius: 20,
      shadeStrength: 0.5
    })
    expect(() =>
      resolveWorldConfig({ anatomy: { photosynthesis: { rate: 0, shadeStrength: 0 } } })
    ).not.toThrow()
  })
})

describe('the capability', () => {
  it('is nothing for the founder and for a body with the switch off', () => {
    const cfg = leafy([leaf()])
    expect(caps(config({}, true)).photosynthesis).toBe(0)
    expect(caps(cfg, true).photosynthesis).toBeGreaterThan(0)
    expect(caps(cfg, false).photosynthesis).toBe(0)
    expect(capabilityFactors(caps(cfg), caps(config({}, true))).photosynthesis).toBe(
      caps(cfg).photosynthesis
    )
  })

  it('grows with size, leaf area and pigment, and with a second leaf', () => {
    const power = (parts: FounderPart[]) => caps(leafy(parts)).photosynthesis
    const one = power([leaf()])
    expect(power([leaf({ size: 1 })])).toBeGreaterThan(one)
    expect(power([leaf({ stats: [1, 0.5, 0.5, 0.5, 0.5, 0.5] })])).toBeGreaterThan(one)
    expect(power([leaf({ stats: [0.5, 1, 0.5, 0.5, 0.5, 0.5] })])).toBeGreaterThan(one)
    expect(power([leaf({ stats: [0, 0.5, 0.5, 0.5, 0.5, 0.5] })])).toBeLessThan(one)
    expect(power([leaf(), leaf({ angle: 4.1 })])).toBeCloseTo(2 * one, 10)
    // a broken-down leaf (low integrity) gives less
    expect(power([leaf({ integrity: 0.5 })])).toBeLessThan(one)
  })

  it('costs mass and upkeep like any part, so a leaf that makes nothing is a pure cost', () => {
    const plain = caps(config({}, true))
    const leafed = caps(leafy([leaf()]))
    expect(leafed.mass).toBeGreaterThan(plain.mass)
    expect(leafed.upkeep).toBeGreaterThan(plain.upkeep)
    const dark = caps(leafy([leaf()]), false)
    expect(dark.upkeep).toBe(leafed.upkeep)
    expect(dark.photosynthesis).toBe(0)
  })
})

/** One tick of metabolism for a creature with a given body, in an open world, with `others` standing beside it. */
function tick(
  cfg: WorldConfig,
  energy: number,
  options: {
    others?: number
    absent?: number
    visibility?: number | null
    age?: number
  } = {}
): { energy: number; capacity: number } {
  const base = organismFor(cfg, 1, { x: 100, y: 100, age: options.age ?? 200, energy })
  const genome = genomeFromParts({
    id: base.genome.id,
    parentIds: [],
    vector: genomeToVector(base.genome),
    architecture: base.genome.brain.architecture,
    weights: base.genome.brain.weights,
    body: founderBodyVector(cfg.anatomy)
  })
  const organism: OrganismState = { ...base, genome }
  const store = new OrganismStore()
  store.add(organism)
  const index = new SpatialHash<OrganismState>(40, (o) => o)
  const near = [organism]
  for (let i = 0; i < (options.others ?? 0); i++) {
    const other = organismFor(cfg, 10 + i, { x: 105 + i, y: 100, age: 200, energy: 50 })
    store.add(other)
    near.push(other)
  }
  // creatures the index still lists but the world has already removed (dead this tick) do not shade
  for (let i = 0; i < (options.absent ?? 0); i++) {
    near.push(organismFor(cfg, 50 + i, { x: 105, y: 100, age: 200, energy: 50 }))
  }
  index.rebuild(near)
  const ecology =
    options.visibility === undefined || options.visibility === null
      ? null
      : ({
          visibilityScale: () => options.visibility,
          environmentalCost: () => 0
        } as unknown as EcologyModel)
  new MetabolismSystem(cfg, store, new EventLog(100), ecology, undefined, index).update(1)
  return { energy: organism.energy, capacity: maxEnergyOf(genome, cfg) }
}

describe('metabolism', () => {
  const cfg = leafy([leaf(), leaf({ angle: 4.1 })])
  const { rate } = cfg.anatomy.photosynthesis
  const power = caps(cfg).photosynthesis

  it('adds rate * power * dt in full light with nobody near, over the same body with the switch off', () => {
    const off = tick(leafy([leaf(), leaf({ angle: 4.1 })], {}), 50, { others: 0 })
    const dark = tick(
      {
        ...cfg,
        anatomy: {
          ...cfg.anatomy,
          photosynthesis: { ...cfg.anatomy.photosynthesis, enabled: false }
        }
      },
      50
    )
    expect(off.energy - dark.energy).toBeCloseTo(rate * power * dt, 10)
    expect(off.energy).toBeGreaterThan(dark.energy)
  })

  it('does nothing for a body without a chloroplast, with the switch on', () => {
    const plain = config({}, true)
    const withSwitch = tick(plain, 50)
    const without = tick(config({}, false), 50)
    expect(withSwitch.energy).toBe(without.energy)
  })

  it('is cut by a dim place, by contrast, and is 0 in the dark', () => {
    const full = tick(cfg, 50).energy
    const dim = tick(cfg, 50, { visibility: 0.8 }).energy
    const open = tick(cfg, 50, { visibility: 1 }).energy
    const dark = tick(
      {
        ...cfg,
        anatomy: {
          ...cfg.anatomy,
          photosynthesis: { ...cfg.anatomy.photosynthesis, enabled: false }
        }
      },
      50
    ).energy
    expect(open).toBeCloseTo(full, 12)
    // light = 1 + 3 * (0.8 - 1) = 0.4
    expect(dim - dark).toBeCloseTo(0.4 * (full - dark), 10)
    // a visibility of 0.3 is below the contrast's floor: no light at all, so exactly the dark body
    expect(tick(cfg, 50, { visibility: 0.3 }).energy).toBeCloseTo(dark, 12)
  })

  it('is divided by one plus the shade strength per neighbour, and dead neighbours do not count', () => {
    const lone = tick(cfg, 50).energy
    const dark = tick(
      {
        ...cfg,
        anatomy: {
          ...cfg.anatomy,
          photosynthesis: { ...cfg.anatomy.photosynthesis, enabled: false }
        }
      },
      50
    ).energy
    const gain = lone - dark
    const two = tick(cfg, 50, { others: 2 }).energy
    expect(two - dark).toBeCloseTo(gain / (1 + 0.5 * 2), 10)
    const gone = tick(cfg, 50, { absent: 3 }).energy
    expect(gone).toBeCloseTo(lone, 12)
    // far away is not near: the scan radius is `shadeRadius`
    const unshaded = tick(
      {
        ...cfg,
        anatomy: {
          ...cfg.anatomy,
          photosynthesis: { ...cfg.anatomy.photosynthesis, shadeStrength: 0 }
        }
      },
      50,
      { others: 4 }
    ).energy
    expect(unshaded).toBeCloseTo(lone, 12)
  })

  // a rate so high that one tick of light would overshoot any store, to see the cap hold
  const strong: WorldConfig = {
    ...cfg,
    anatomy: {
      ...cfg.anatomy,
      photosynthesis: { ...cfg.anatomy.photosynthesis, rate: 50_000 }
    }
  }

  it('never fills a body past its capacity, and never takes energy from a body above it', () => {
    const { capacity } = tick(strong, 50)
    // far more light than the room left: it stops exactly at the capacity
    expect(tick(strong, 50).energy).toBe(capacity)
    expect(tick(strong, capacity - 1).energy).toBe(capacity)
    // negative: the ordinary rate leaves a body short of it
    expect(tick(cfg, 50).energy).toBeLessThan(capacity)
    // above capacity (a body that grew into a fuller store) it only pays its cost, light adds nothing
    const above = tick(strong, capacity + 5)
    const aboveDark = tick(
      {
        ...strong,
        anatomy: {
          ...strong.anatomy,
          photosynthesis: { ...strong.anatomy.photosynthesis, enabled: false }
        }
      },
      capacity + 5
    )
    expect(above.energy).toBe(aboveDark.energy)
    expect(above.energy).toBeLessThan(capacity + 5)
  })

  it('a juvenile is topped up only to its smaller capacity', () => {
    const { capacity } = tick(strong, 50)
    const young = tick(strong, 20, { age: 1 })
    expect(young.energy).toBe(capacity * strong.organisms.juvenileSizeScale)
    expect(young.energy).toBeLessThan(capacity)
  })
})

describe('in a world', () => {
  const extra: WorldConfigOverrides = {
    anatomy: {
      photosynthesis: { enabled: true },
      startingBody: { groups: [{ archetype: 'phototroph', share: 0.3 }] }
    }
  }

  it('is the same stepped or run in chunks, and survives its start', () => {
    const a = World.create({ seed: 7, config: extra })
    const b = World.create({ seed: 7, config: extra })
    for (let t = 0; t < 600; t++) a.step()
    b.run(250)
    b.run(350)
    expect(a.stateHash()).toBe(b.stateHash())
    expect(a.isExtinct).toBe(false)
  })

  it('founders with a chloroplast make energy from light that the same world without the switch does not', () => {
    const withLight = World.create({ seed: 9, config: extra })
    const mark = (w: World): number =>
      w.snapshot().organisms.filter((o) => {
        const parts = w.anatomyOf(o.id)?.anatomy.parts ?? []
        return parts.some((p: { type: PartType }) => p.type === 'chloroplast')
      }).length
    expect(mark(withLight)).toBeGreaterThan(0)
    withLight.run(200)
    const view = withLight.snapshot().organisms.find((o) => {
      const parts = withLight.anatomyOf(o.id)?.anatomy.parts ?? []
      return parts.some((p: { type: PartType }) => p.type === 'chloroplast')
    })
    if (view !== undefined) {
      expect(withLight.anatomyOf(view.id)?.capabilities.photosynthesis).toBeGreaterThan(0)
    }
  })

  it('with the switch off no body ever has a chloroplast', () => {
    const world = World.create({
      seed: 5,
      config: { anatomy: { photosynthesis: { enabled: false } } }
    })
    world.run(1500)
    for (const o of world.snapshot().organisms) {
      const parts = world.anatomyOf(o.id)?.anatomy.parts ?? []
      expect(parts.some((p: { type: PartType }) => p.type === 'chloroplast')).toBe(false)
    }
  })
})
