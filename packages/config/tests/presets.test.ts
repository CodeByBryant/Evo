import { describe, expect, it } from 'vitest'
import { DEFAULT_PRESET, PRESETS, presetByName, resolveWorldConfig } from '../src/index'

describe('presets', () => {
  it('have unique names, labels and descriptions', () => {
    expect(new Set(PRESETS.map((p) => p.name)).size).toBe(PRESETS.length)
    expect(new Set(PRESETS.map((p) => p.label)).size).toBe(PRESETS.length)
    for (const preset of PRESETS) expect(preset.description.length).toBeGreaterThan(10)
  })

  it('include the default preset, which changes nothing', () => {
    expect(presetByName(DEFAULT_PRESET)?.overrides).toEqual({})
    expect(PRESETS[0]?.name).toBe(DEFAULT_PRESET)
  })

  it.each(PRESETS.map((p) => [p.name, p] as const))(
    '%s resolves to a valid configuration',
    (_n, p) => {
      expect(() => resolveWorldConfig(p.overrides)).not.toThrow()
    }
  )

  it('actually changes what it says it changes', () => {
    const base = resolveWorldConfig({})
    expect(resolveWorldConfig(presetByName('lush')?.overrides).resources.spawnRate).toBeGreaterThan(
      base.resources.spawnRate
    )
    expect(resolveWorldConfig(presetByName('harsh')?.overrides).resources.spawnRate).toBeLessThan(
      base.resources.spawnRate
    )
    expect(
      resolveWorldConfig(presetByName('rapid-evolution')?.overrides).genetics.mutationRateScale
    ).toBe(3)
    expect(resolveWorldConfig(presetByName('clusters')?.overrides).environment.layout).toBe(
      'clusters'
    )
    expect(base.environment.layout).toBe('field')
    expect(resolveWorldConfig(presetByName('fixed-bodies')?.overrides).anatomy.enabled).toBe(false)
    expect(base.anatomy.enabled).toBe(true)
    const classic = resolveWorldConfig(presetByName('classic')?.overrides)
    expect(classic.ecology.regions.enabled).toBe(false)
    expect(classic.ecology.seasons.enabled).toBe(false)
    expect(classic.ecology.hazards.enabled).toBe(false)
  })

  it('looks up unknown names as undefined', () => {
    expect(presetByName('nope')).toBeUndefined()
  })

  it('worlds that evolve bodies draw a starting body; classic, fixed-bodies and clusters keep the founder plan', () => {
    const mode = (name: string): string =>
      resolveWorldConfig(presetByName(name)?.overrides).anatomy.startingBody.mode
    for (const name of ['balanced', 'lush', 'harsh', 'rapid-evolution']) {
      expect(mode(name)).toBe('archetypes')
    }
    for (const name of ['classic', 'fixed-bodies', 'clusters']) {
      expect(mode(name)).toBe('reference')
    }
  })

  it('the default world and the plant presets have patches, plants and a 700 field; classic and clusters keep free food on 500', () => {
    for (const name of ['balanced', 'lush', 'harsh', 'rapid-evolution', 'fixed-bodies']) {
      const config = resolveWorldConfig(presetByName(name)?.overrides)
      expect(config.resources.plants.enabled).toBe(true)
      expect(config.resources.distribution.mode).toBe('noise')
      expect(config.environment.width).toBe(700)
    }
    for (const name of ['classic', 'clusters']) {
      const config = resolveWorldConfig(presetByName(name)?.overrides)
      expect(config.resources.plants.enabled).toBe(false)
      expect(config.resources.distribution.mode).toBe('uniform')
      expect(config.environment.width).toBe(500)
      expect(config.resources.spawnRate).toBe(2)
      expect(config.resources.maxCount).toBe(200)
      expect(config.resources.initialCount).toBe(100)
    }
  })

  it('vast is a bigger world with its food scaled by the area, the same founders, and the same patches and plants (ADR 0033)', () => {
    const base = resolveWorldConfig({})
    const vast = resolveWorldConfig(presetByName('vast')?.overrides)
    const areaRatio =
      (vast.environment.width * vast.environment.height) /
      (base.environment.width * base.environment.height)
    expect(areaRatio).toBe(4)
    // Four times the area at twice the default's food (ADR 0034 doubled the default after ADR 0033 built
    // this world, so its food is the old default's times four, the new default's times two).
    const foodRatio = 2
    expect(vast.resources.spawnRate).toBeCloseTo(base.resources.spawnRate * foodRatio, 10)
    expect(vast.resources.maxCount).toBe(base.resources.maxCount * foodRatio)
    expect(vast.resources.initialCount).toBe(base.resources.initialCount * foodRatio)
    expect(vast.resources.plants.maxPlants).toBe(base.resources.plants.maxPlants * foodRatio)
    expect(vast.resources.seeds.maxCount).toBe(base.resources.seeds.maxCount * foodRatio)
    expect(vast.organisms.initialCount).toBe(base.organisms.initialCount)
    expect(vast.resources.plants.enabled).toBe(true)
    expect(vast.resources.distribution.mode).toBe('noise')
    expect(vast.anatomy.startingBody.mode).toBe('archetypes')
    // The population cap never binds: four times the creatures of the default stay well under it.
    expect(vast.maxPopulation).toBeGreaterThanOrEqual(1000)
  })

  it('lush has more food than the default and harsh less, whatever the default is', () => {
    const base = resolveWorldConfig({})
    const lush = resolveWorldConfig(presetByName('lush')?.overrides)
    const harsh = resolveWorldConfig(presetByName('harsh')?.overrides)
    expect(lush.resources.spawnRate / base.resources.spawnRate).toBeCloseTo(4 / 3, 1)
    expect(harsh.resources.spawnRate / base.resources.spawnRate).toBeLessThan(0.8)
    expect(harsh.resources.spawnRate / base.resources.spawnRate).toBeGreaterThan(0.6)
  })

  it('leafy turns the chloroplast on and starts a phototroph group beside the hunters, and nothing else (ADR 0035)', () => {
    const base = resolveWorldConfig({})
    const leafy = resolveWorldConfig(presetByName('leafy')?.overrides)
    expect(leafy.anatomy.photosynthesis).toEqual({ ...base.anatomy.photosynthesis, enabled: true })
    expect(leafy.anatomy.startingBody.groups).toEqual([
      { archetype: 'hunter', share: 0.1 },
      { archetype: 'phototroph', share: 0.3 }
    ])
    // the world is the default's: same field, food and founders
    expect(leafy.environment).toEqual(base.environment)
    expect(leafy.resources.spawnRate).toBe(base.resources.spawnRate)
    expect(leafy.organisms.initialCount).toBe(base.organisms.initialCount)
    // negative: no other preset, and not the default, switches it on
    expect(base.anatomy.photosynthesis.enabled).toBe(false)
    for (const preset of PRESETS) {
      if (preset.name === 'leafy') continue
      expect(resolveWorldConfig(preset.overrides).anatomy.photosynthesis.enabled).toBe(false)
    }
  })

  it('lush has more plants and more energy than balanced, harsh fewer, and harsh has more storms', () => {
    const balanced = resolveWorldConfig(presetByName('balanced')?.overrides)
    const lush = resolveWorldConfig(presetByName('lush')?.overrides)
    const harsh = resolveWorldConfig(presetByName('harsh')?.overrides)
    expect(lush.resources.plants.maxPlants).toBeGreaterThan(balanced.resources.plants.maxPlants)
    expect(lush.resources.plants.photosynthesis).toBeGreaterThan(
      balanced.resources.plants.photosynthesis
    )
    expect(lush.resources.spawnRate).toBeGreaterThan(balanced.resources.spawnRate)
    expect(harsh.resources.plants.maxPlants).toBeLessThan(balanced.resources.plants.maxPlants)
    expect(harsh.resources.spawnRate).toBeLessThan(balanced.resources.spawnRate)
    expect(harsh.ecology.hazards.stormRate).toBeGreaterThan(balanced.ecology.hazards.stormRate)
  })
})
