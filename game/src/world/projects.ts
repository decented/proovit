import type * as THREE from 'three'
import type { Garden } from '@core/session/garden'
import type { PicnicProject } from '@core/session/picnic'
import { gardenModel } from './garden'
import type { InteractablesSystem } from './interactables'
import type { FarmPlan, ObstacleCircle, Pt } from './layout'
import { picnicModel, picnicObstacles, picnicRadius, picnicSpot } from './picnic'
import { dist } from './steering'
import { servedTable, villageLunchModel } from './villageLunch'

// Older projects keep first choice of the available grass. A served lunch
// should never move the bed that grew it or displace the fruit picnic.
const order = ['picnic', 'garden', 'lunch'] as const
export type Project = typeof order[number]

/** The three projects share a footprint and a single disposable mesh each.
 * Only rebuild when something visible changes, not on every saved move. */
export class FarmProjects {
  private readonly plots = new Map<Project, { key: string; model: THREE.Mesh }>()

  constructor(private readonly scene: THREE.Scene, private readonly interactables: InteractablesSystem) {}

  private update<T>(id: Project, state: T | undefined, key: string, build: (state: T) => THREE.Mesh): boolean {
    const previous = this.plots.get(id)
    if (previous?.key === (state ? key : undefined)) return false
    if (previous) {
      previous.model.removeFromParent()
      previous.model.geometry.dispose()
      this.plots.delete(id)
    }
    if (state) {
      const model = build(state)
      this.scene.add(model)
      this.plots.set(id, { key, model })
    } else this.interactables.unregister(id)
    return true
  }

  setGarden(garden?: Garden): boolean {
    // A pen can contribute bedding before the keeper chooses to plant.
    if (garden && !garden.border && !garden.bed.some(Boolean)) garden = undefined
    const bed = garden ? [garden.stage, ...garden.bed, garden.border?.cut, ...garden.border?.litres ?? []].join('/') : ''
    const meal = servedTable(garden)
    const changedBed = this.update('garden', garden, bed, gardenModel)
    const changedLunch = this.update('lunch', meal, meal ? [meal.guests, meal.flowers].join('/') : '', villageLunchModel)
    return changedBed || changedLunch
  }

  setPicnic(picnic?: PicnicProject): boolean {
    const key = picnic ? [picnic.round, picnic.cloth, picnic.served].join('/') : ''
    return this.update('picnic', picnic, key, picnicModel)
  }

  place(plan: FarmPlan, live: ObstacleCircle[]) {
    for (const id of order) {
      const plot = this.plots.get(id)
      if (!plot) continue
      const { model } = plot
      const at = picnicSpot(plan, live)
      model.visible = !!at
      if (at) {
        model.position.set(at.x, 0, at.z)
        live.push(...picnicObstacles(at))
        this.interactables.register({ id, object: model, rangeM: 2.4, anchorHeightM: 1.5 })
      } else this.interactables.unregister(id)
    }
  }

  /** A project is placed once it has a mesh and a patch of grass to stand on. */
  isPlaced(id: Project): boolean {
    return !!this.plots.get(id)?.model.visible
  }

  blocks(p: Pt, clearance: number): boolean {
    for (const { model } of this.plots.values()) {
      if (model.visible && dist(p, model.position) < picnicRadius + clearance) return true
    }
    return false
  }

  dispose() {
    for (const [id, { model }] of this.plots) {
      this.interactables.unregister(id)
      model.removeFromParent()
      model.geometry.dispose()
    }
    this.plots.clear()
  }
}
