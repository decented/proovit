import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { deliver, newGarden, type Garden } from '@core/session/garden'
import { changeLunch, lunchIngredients } from '@core/session/lunch'
import { InteractablesSystem } from './interactables'
import { fullFarm, insideHabitat, staticObstacles } from './layout'
import { disposePartGeometries } from './models/parts'
import { disposeMaterials, P } from './palette'
import { picnicObstacles, picnicRadius } from './picnic'
import { FarmProjects } from './projects'
import { isStandable, standingSpotNear } from './steering'
import { servedTable, villageLunchModel } from './villageLunch'

afterEach(() => {
  disposePartGeometries()
  disposeMaterials()
})

/** A finished order, optionally with a lunch laid for the given guests. */
function harvested(): Garden {
  return deliver({ ...newGarden(), bed: ['flowers', 'beans', 'flowers', 'lettuce', 'lettuce', null], stage: 'share' }, 'pantry')
}
function lunchFor(guests: number, serve = true): Garden {
  let g = changeLunch(changeLunch(harvested(), 'open'), { guests })
  for (let plate = 0; plate < guests; plate++) g = changeLunch(changeLunch(g, { plate }), { plate })
  return serve ? changeLunch(g, 'serve') : g
}

describe('the served table', () => {
  it('exists only once lunch is served', () => {
    expect(servedTable(undefined)).toBeUndefined()
    expect(servedTable(newGarden())).toBeUndefined()
    expect(servedTable(harvested())).toBeUndefined()
    expect(servedTable(lunchFor(4, false))).toBeUndefined()
    for (const guests of [2, 4, 6]) {
      const garden = lunchFor(guests)
      expect(servedTable(garden)).toEqual({ guests, flowers: lunchIngredients(garden)!.used.flowers })
    }
  })

  it('goes away when the keeper replants', () => {
    expect(servedTable(newGarden(lunchFor(2)))).toBeUndefined()
  })

  /** One mesh, so count each kind of piece by its own colour and vertices. */
  function counts(guests: number, flowers: number) {
    const mesh = villageLunchModel({ guests, flowers })
    const colours = mesh.geometry.getAttribute('color')
    const tally = (hex: string) => {
      const want = new THREE.Color(hex)
      let n = 0
      for (let i = 0; i < colours.count; i++) {
        if (Math.abs(colours.getX(i) - want.r) + Math.abs(colours.getY(i) - want.g) + Math.abs(colours.getZ(i) - want.b) < 1e-4) n++
      }
      return n
    }
    const vertices = (geometry: THREE.BufferGeometry) => geometry.getAttribute('position').count
    const result = {
      plates: tally(P.feedPellet) / vertices(new THREE.CylinderGeometry(0.147, 0.128, 0.08, 12)),
      beans: tally('#9b3550') / vertices(new THREE.IcosahedronGeometry(0.06, 0)),
      flowers: tally(P.chickYellow) / vertices(new THREE.IcosahedronGeometry(0.04, 0)),
    }
    mesh.geometry.dispose()
    return result
  }

  it('lays one plate per guest, two beans on each, and one flower per flower', () => {
    for (const guests of [2, 4, 6]) for (let flowers = 0; flowers <= guests / 2; flowers++) {
      expect(counts(guests, flowers)).toEqual({ plates: guests, beans: 2 * guests, flowers })
    }
  })

  it('draws what the real served meal holds', () => {
    for (const guests of [2, 4, 6]) {
      const meal = servedTable(lunchFor(guests))!
      expect(counts(meal.guests, meal.flowers)).toEqual({ plates: guests, beans: 2 * guests, flowers: meal.flowers })
    }
  })
})

describe('farm projects', () => {
  function setup() {
    const scene = new THREE.Scene()
    const interactables = new InteractablesSystem(() => ({}))
    return { scene, interactables, projects: new FarmProjects(scene, interactables) }
  }
  const meshes = (scene: THREE.Scene) => scene.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh)

  it('adds the table when lunch is served and removes it, with its interactable, on replanting', () => {
    const { scene, interactables, projects } = setup()
    const live = staticObstacles(fullFarm)
    expect(projects.setGarden(harvested())).toBe(true)
    expect(meshes(scene)).toHaveLength(1) // the bed alone
    expect(interactables.has('lunch')).toBe(false)

    const served = lunchFor(4)
    expect(projects.setGarden(served)).toBe(true)
    expect(meshes(scene)).toHaveLength(2)
    projects.place(fullFarm, live)
    expect(interactables.has('lunch')).toBe(true)
    expect(projects.isPlaced('lunch')).toBe(true)
    const table = meshes(scene).find(m => m.name === 'village-lunch')!
    let disposed = false
    table.geometry.addEventListener('dispose', () => { disposed = true })

    expect(projects.setGarden(newGarden(served))).toBe(true)
    expect(disposed).toBe(true)
    expect(meshes(scene).find(m => m.name === 'village-lunch')).toBeUndefined()
    expect(interactables.has('lunch')).toBe(false)
    expect(projects.isPlaced('lunch')).toBe(false)
    projects.dispose()
  })

  it('keeps the same meshes while nothing visible changes', () => {
    const { scene, projects } = setup()
    projects.setGarden(lunchFor(6))
    const before = meshes(scene)
    expect(before).toHaveLength(2)
    expect(projects.setGarden(structuredClone(lunchFor(6)))).toBe(false)
    expect(meshes(scene)).toEqual(before)
    expect(meshes(scene).every((m, i) => m === before[i])).toBe(true)
    // A different guest count is a different table.
    expect(projects.setGarden(lunchFor(2))).toBe(true)
    expect(meshes(scene).find(m => m.name === 'village-lunch')).not.toBe(before.find(m => m.name === 'village-lunch'))
    projects.dispose()
  })

  it('disposes every mesh, geometry and interactable', () => {
    const { scene, interactables, projects } = setup()
    projects.setPicnic({ round: 1, cloth: 'yellow', served: 3 })
    projects.setGarden(lunchFor(4))
    projects.place(fullFarm, staticObstacles(fullFarm))
    const geometries = meshes(scene).map(m => { let gone = false; m.geometry.addEventListener('dispose', () => { gone = true }); return () => gone })
    expect(geometries).toHaveLength(3)
    projects.dispose()
    expect(scene.children).toHaveLength(0)
    expect(geometries.every(gone => gone())).toBe(true)
    for (const id of ['picnic', 'garden', 'lunch'] as const) expect(interactables.has(id)).toBe(false)
  })

  it('leaves the picnic and bed exactly where they were when the table is added', () => {
    const where = (garden: Garden) => {
      const { interactables, projects } = setup()
      projects.setPicnic({ round: 1, cloth: 'blue', served: 0 })
      projects.setGarden(garden)
      projects.place(fullFarm, staticObstacles(fullFarm))
      const spots = (['picnic', 'garden'] as const).map(id => ({ ...interactables.positionOf(id)! }))
      projects.dispose()
      return spots
    }
    expect(where(lunchFor(6))).toEqual(where(harvested()))
  })

  it('places the picnic, bed and table apart, clear of the pens, and each can be reached', () => {
    const { interactables, projects } = setup()
    projects.setPicnic({ round: 1, cloth: 'blue', served: 0 })
    projects.setGarden(lunchFor(6))
    const live = staticObstacles(fullFarm)
    projects.place(fullFarm, live)
    const ids = ['picnic', 'garden', 'lunch'] as const
    const at = ids.map(id => interactables.positionOf(id)!)
    for (const p of at) {
      expect(p).toBeTruthy()
      for (const home of fullFarm.fenced) expect(insideHabitat(home, p, -picnicRadius)).toBe(false)
    }
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
      // Neither footprint (two circles each) reaches into the other's clear grass.
      for (const o of picnicObstacles(at[j]!)) {
        expect(Math.hypot(at[i]!.x - o.x, at[i]!.z - o.z)).toBeGreaterThanOrEqual(picnicRadius + o.r)
      }
      // And the widest model, the 2.24 m table, never overlaps another.
      expect(Math.hypot(at[i]!.x - at[j]!.x, at[i]!.z - at[j]!.z)).toBeGreaterThanOrEqual(2.24)
    }
    // The keeper can find a spot to stand within range of each, from the gate.
    const start = { x: 0, z: -2 }
    ids.forEach((id, i) => {
      const range = interactables.rangeOf(id)
      const stand = standingSpotNear(start, at[i]!, Math.min(1.2, range * 0.85), live, range, 0.3, fullFarm.fenced)
      expect(isStandable(stand, live, 0.3)).toBe(true)
      expect(Math.hypot(stand.x - at[i]!.x, stand.z - at[i]!.z)).toBeLessThanOrEqual(range)
    })
    projects.dispose()
  })
})
