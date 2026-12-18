import { describe, expect, it } from 'vitest'
import { fullFarm, insideHabitat, pathObstacles, planFarm, staticObstacles } from './layout'
import { picnicModel, picnicObstacles, picnicSpot } from './picnic'
import { disposeMaterials } from './palette'
import { disposePartGeometries } from './models/parts'

describe('the picnic on the grass', () => {
  it('keeps the path and every animal home clear, moving aside for previously placed furniture', () => {
    for (const plan of [planFarm(['goat', 'chicken']), fullFarm]) {
      const obstacles = staticObstacles(plan)
      const at = picnicSpot(plan, obstacles)!
      expect(at).toBeDefined()
      for (const home of plan.fenced) expect(insideHabitat(home, at, -1.52)).toBe(false)
      for (const o of pathObstacles(0.65, undefined, plan.paths)) {
        expect(Math.hypot(o.x - at.x, o.z - at.z)).toBeGreaterThan(o.r + 1.52)
      }
      const moved = picnicSpot(plan, [...obstacles, ...picnicObstacles(at)])
      expect(moved).toBeDefined()
      expect(moved).not.toEqual(at)
    }
  })

  it('adds each tray and raises the bunting only on the complete picnic in a single mesh', () => {
    try {
      let vertices = 0
      for (let served = 0; served <= 3; served++) {
        const mesh = picnicModel({ round: 1, cloth: 'yellow', served })
        mesh.geometry.computeBoundingBox()
        expect(mesh.children).toHaveLength(0)
        expect(mesh.geometry.getAttribute('color').count).toBe(mesh.geometry.getAttribute('position').count)
        expect(mesh.geometry.getAttribute('color').count).toBeGreaterThan(vertices)
        vertices = mesh.geometry.getAttribute('color').count
        expect(mesh.geometry.boundingBox!.max.y > 1.5).toBe(served === 3)
        mesh.geometry.dispose()
      }
    } finally {
      disposePartGeometries()
      disposeMaterials()
    }
  })
})
