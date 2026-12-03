import type { WorldConfigOverrides } from '@evo/contracts'

/** A named starting point for a world: a set of overrides on the defaults. */
export interface WorldPreset {
  readonly name: string
  readonly label: string
  readonly description: string
  readonly overrides: WorldConfigOverrides
}

/**
 * The presets a user can pick in the application. They are plain overrides, validated like any
 * other configuration (`resolveWorldConfig`); a test resolves every one and runs it.
 *
 * `balanced` is the default world and the one the engine is tuned and gated on. The others change
 * one thing each, so what they do is easy to see in the interface.
 */
/** The breeding of the worlds that predate the life cycle: one sex, an instant birth, no mate choice (ADR 0027). */
const OLD_REPRODUCTION = {
  minEnergy: 75,
  cooldown: 45,
  searchRadius: 50,
  mateSenseRadius: 250,
  sexes: { enabled: false },
  eggs: { enabled: false },
  mateChoice: { enabled: false }
}

export const PRESETS: readonly WorldPreset[] = [
  {
    name: 'balanced',
    label: 'Balanced',
    description:
      'The default world: patches of renewable plants over regions, seasons, hazards, obstacles and several kinds of food.',
    overrides: {}
  },
  {
    name: 'lush',
    label: 'Lush',
    description: 'Plentiful food. Populations grow large and species have room to diverge.',
    overrides: {
      // A third more than the default's food, as it was before the default doubled (ADR 0034).
      resources: {
        spawnRate: 0.8,
        maxCount: 1280,
        plants: { maxPlants: 160, photosynthesis: 2 }
      }
    }
  },
  {
    name: 'vast',
    label: 'Vast',
    description:
      'A 1,400 x 1,400 world with four times the area and twice the default food per area, started from the same 20 founders: far more creatures, species and body plans, at about five times the cost per tick of the old default.',
    // ADR 0033: size alone starves a world (the founders cannot find each other or food), food
    // scaled with the area carries it. Hazards, regions and noise scale with the area by themselves
    // (`fieldScaling`); the food does not, so it is scaled here: spawn rate, item cap, starting
    // food, plant count and seed cap, all times four of the default before ADR 0034 doubled it (so twice
    // the default's now, on four times the area). `maxPopulation` (1000) does not bind.
    overrides: {
      environment: { width: 1400, height: 1400 },
      resources: {
        spawnRate: 1.2,
        maxCount: 1920,
        initialCount: 980,
        plants: { maxPlants: 240 },
        seeds: { maxCount: 240 }
      }
    }
  },
  {
    name: 'leafy',
    label: 'Leafy',
    description:
      'Creatures can grow chloroplasts and make energy from light, and three in ten of the founders start with two leaves: more creatures, species and body plans than the default.',
    // ADR 0035: the chloroplast is built and measured and ships off; this turns it on, with the
    // `phototroph` founder group beside the default's hunters (a group list replaces the default's,
    // so the hunters are named again).
    overrides: {
      anatomy: {
        photosynthesis: { enabled: true },
        startingBody: {
          groups: [
            { archetype: 'hunter', share: 0.1 },
            { archetype: 'phototroph', share: 0.3 }
          ]
        }
      }
    }
  },
  {
    name: 'harsh',
    label: 'Harsh',
    description: 'Scarcer food and twice the storms. Survival is hard and extinction is real.',
    overrides: {
      // About three quarters of the default's food, as it was before the default doubled (ADR 0034).
      resources: { spawnRate: 0.44, plants: { maxPlants: 90 } },
      ecology: { hazards: { stormRate: 0.004, areaCount: 3 } }
    }
  },
  {
    name: 'rapid-evolution',
    label: 'Rapid evolution',
    description: 'Mutation three times as frequent and half again as strong: fast change.',
    overrides: { genetics: { mutationRateScale: 3, mutationStrengthScale: 1.5 } }
  },
  {
    name: 'clusters',
    label: 'Clusters',
    description:
      'The prototype world: six circular clusters with several biomes each, empty void between them, three species per cluster.',
    // The cluster founders build on one body; the parked cluster world keeps the founder plan.
    overrides: {
      environment: { layout: 'clusters', width: 500, height: 500 },
      // The cluster layout keeps its free food: its food scaling is tuned on this (ADR 0014).
      resources: {
        initialCount: 100,
        maxCount: 200,
        spawnRate: 2,
        distribution: { mode: 'uniform' },
        plants: { enabled: false }
      },
      anatomy: { startingBody: { mode: 'reference' } },
      // The cluster layout has no region map to place obstacles by; it has none (ADR 0022), and it
      // keeps its creatures to their food (ADR 0023).
      ecology: { obstacles: { enabled: false } },
      predation: { enabled: false },
      // ...and one sex with an instant birth and a hard lifespan, as it was tuned (ADR 0027).
      reproduction: { ...OLD_REPRODUCTION },
      ageing: { enabled: false }
    }
  },
  {
    name: 'fixed-bodies',
    label: 'Fixed bodies',
    description:
      'Every creature keeps the founder body: no part, outline or colour ever changes, so only brains and the other genes evolve.',
    // Anatomy off reads every body as the founder plan, so an archetype would only be paint.
    overrides: {
      anatomy: { enabled: false, startingBody: { mode: 'reference' } },
      // No body ever changes, so no jaw ever appears: nothing to bite with (ADR 0023).
      predation: { enabled: false }
    }
  },
  {
    name: 'classic',
    label: 'Classic',
    description:
      'One kind of food on an even field: no regions, seasons, hazards or health, and creatures eat by touching food.',
    overrides: {
      // The phase 3 world starts with the one founder body it always had.
      anatomy: { startingBody: { mode: 'reference' } },
      // ...on a 500 x 500 field of free food, an even spread, as it always was.
      environment: { width: 500, height: 500 },
      resources: {
        initialCount: 100,
        maxCount: 200,
        spawnRate: 2,
        distribution: { mode: 'uniform' },
        plants: { enabled: false }
      },
      // The phase 3 world: touch food and take it whole, with the phase 3 breeding and lifespans.
      // That way of eating wastes about a third of the food, so it cannot carry the restrained
      // breeding and shorter lives of the default world (3 of 8 worlds went extinct).
      feeding: { enabled: false },
      // ...and nothing eats anything but food (ADR 0023).
      predation: { enabled: false },
      // ...and creatures see through each other, as they always did (ADR 0016 "Line of sight").
      perception: { organismsBlockSight: false },
      // ...with one sex, an instant birth and a hard lifespan (ADR 0027).
      reproduction: { ...OLD_REPRODUCTION, minEnergy: 60, cooldown: 30 },
      ageing: { enabled: false },
      organisms: { maxAge: 600, senescenceAge: 510 },
      ecology: {
        health: { enabled: false },
        regions: { enabled: false },
        seasons: { enabled: false },
        hazards: { enabled: false },
        resourceKinds: { enabled: false },
        migration: { enabled: false },
        // ...and an open field, as it always was (ADR 0022).
        obstacles: { enabled: false }
      }
    }
  }
]

export const DEFAULT_PRESET = 'balanced'

/** The preset with this name, or `undefined`. */
export function presetByName(name: string): WorldPreset | undefined {
  return PRESETS.find((preset) => preset.name === name)
}
