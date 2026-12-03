import type { WorldConfig } from '@evo/contracts'
import type { RegenBuffer } from '../buffers/types'
import type { EcologyModel } from '../ecology/EcologyModel'
import type { OrganismState, OrganismStore } from '../entities/OrganismStore'
import type { EventLog } from '../events/EventLog'
import type { SpatialHash } from '../spatial/SpatialHash'
import { lifeStageFor } from '../organisms/lifeStage'
import { ageingCostFactor } from '../organisms/ageing'
import { factorsOf } from '../organisms/bodyFactors'
import {
  basalCostOf,
  learningCostOf,
  maxEnergyOf,
  outlineDragFactor,
  sensorCostOf
} from '../organisms/traits'

/**
 * Charges the explicit, tested metabolic cost
 * `(basalCost + movementCost*speed^2 + turningCost*lastTurnMagnitude^2 + sensorCost + learningCost) *
 * juvenileMetabolicScale (if juvenile, else 1)` (per second of simulated time) and ages every
 * organism. Never clamps energy at zero: `DeathSystem`, which runs immediately afterward, is the
 * sole owner of removing organisms.
 *
 * A body with a working chloroplast (`anatomy.photosynthesis`, ADR 0035) also makes energy from light:
 * `rate * photosynthesis power * light * shade * dt`, never past the body's energy capacity, and
 * never at all with the switch off (nothing is read, so every older world is untouched).
 */
export class MetabolismSystem {
  private readonly emitVerbose: boolean
  private readonly photosynthesis: WorldConfig['anatomy']['photosynthesis']
  /** Creatures counted by the shade scan in progress (reused so a tick does not allocate a callback per body). */
  private shaders = 0
  /** Energy made from light so far (a diagnostic for probes; not part of the state hash). */
  lightMade = 0
  private shadedId = 0
  private readonly countShader = (other: OrganismState): void => {
    if (other.id !== this.shadedId && this.organisms.has(other.id)) this.shaders += 1
  }

  constructor(
    private readonly config: WorldConfig,
    private readonly organisms: OrganismStore,
    private readonly events: EventLog,
    private readonly ecology: EcologyModel | null = null,
    private readonly regen?: RegenBuffer,
    /** Who stands near whom, for shade; only read for a body with a chloroplast. */
    private readonly organismIndex?: SpatialHash<OrganismState>
  ) {
    this.emitVerbose = config.history.eventDetail === 'verbose'
    this.photosynthesis = config.anatomy.photosynthesis
  }

  /** Energy a body makes from light this tick: its chloroplast power, the light where it stands, the shade of its neighbours. */
  private lightIncome(organism: OrganismState, power: number, tick: number, dt: number): number {
    const { rate, lightContrast, shadeRadius, shadeStrength } = this.photosynthesis
    const visibility =
      this.ecology === null ? 1 : this.ecology.visibilityScale(organism.x, organism.y, tick)
    const light = Math.max(0, 1 + lightContrast * (visibility - 1))
    let shade = 1
    if (shadeStrength > 0 && this.organismIndex !== undefined) {
      this.shaders = 0
      this.shadedId = organism.id
      this.organismIndex.scan(organism, shadeRadius, this.countShader)
      shade = 1 / (1 + shadeStrength * this.shaders)
    }
    return rate * power * light * shade * dt
  }

  update(tick: number): void {
    const dt = this.config.timestep
    const { juvenileMetabolicScale } = this.config.organisms

    for (const organism of this.organisms.values()) {
      const speedSquared = organism.vx * organism.vx + organism.vy * organism.vy
      const turnSquared = organism.lastTurnMagnitude * organism.lastTurnMagnitude
      const genome = organism.genome
      const stage = lifeStageFor(organism.age, genome.physical)
      const scale = stage === 'juvenile' ? juvenileMetabolicScale : 1
      const drag = outlineDragFactor(genome, this.config)
      const body = factorsOf(genome, this.config)
      const cost =
        (basalCostOf(genome, this.config) +
          this.config.organisms.movementCost * speedSquared * drag +
          this.config.organisms.turningCost * turnSquared * drag +
          sensorCostOf(genome, this.config) +
          body.upkeepDelta +
          learningCostOf(genome, this.config) +
          (this.ecology === null
            ? 0
            : this.ecology.environmentalCost(
                organism.x,
                organism.y,
                tick,
                body.temperatureTolerance
              ))) *
        scale *
        // An old creature burns more (ADR 0027); exactly 1 with ageing off or before senescence.
        ageingCostFactor(this.config.ageing, organism.age, genome.physical) *
        dt
      const previous = organism.energy
      const healing = this.regen?.get(organism.id) ?? 0
      // A female carrying a clutch pays to carry it (ADR 0027); never, with eggs off.
      const total =
        organism.pregnancy === null ? cost : cost + this.config.reproduction.eggs.carryCost * dt
      let energy = healing > 0 ? previous - total - healing : previous - total
      if (this.photosynthesis.enabled && body.photosynthesis > 0) {
        const capacity =
          maxEnergyOf(genome, this.config) *
          (stage === 'juvenile' ? this.config.organisms.juvenileSizeScale : 1)
        // Light tops a body up to its capacity and never pulls it down from above it.
        if (energy < capacity) {
          const before = energy
          energy = Math.min(
            capacity,
            energy + this.lightIncome(organism, body.photosynthesis, tick, dt)
          )
          this.lightMade += energy - before
        }
      }
      organism.energy = energy
      organism.age = organism.age + dt

      if (this.emitVerbose) {
        this.events.record({
          type: 'energy-changed',
          tick,
          organismId: organism.id,
          previous,
          current: organism.energy,
          reason: 'metabolism'
        })
      }
    }
  }
}
