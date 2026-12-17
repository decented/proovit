/**
 * Headless tests for the world layer's pure logic: layout integrity,
 * steering/obstacle avoidance, routing through pen gates, and the camera's
 * distance→pitch mapping. Rendering itself is verified via the dev harness
 * (src/world/devHarness.ts).
 *
 * Run: npx vitest run --config <config including src/world/*.test.ts>
 * (the project vitest config only includes tests/**).
 */

import { describe, expect, it } from 'vitest'
import { feel } from '@tuning/index'
import {
  clampToHabitat,
  decorationSlots,
  fenceObstacles,
  GROUND_HALF,
  habitatById,
  habitats,
  insideHabitat,
  landmarks,
  pathObstacles,
  pathPolylines,
  PATH_WIDTH,
  routeTo,
  staticObstacles,
  treePositions,
  visitorDwellIndices,
  visitorLoop,
} from './layout'
import {
  angleLerp,
  dist,
  isStandable,
  resolveCollisions,
  routeTo as keeperRouteTo,
  smoothingK,
  standingSpotNear,
  stepToward,
} from './steering'
import { worldFeel } from './worldFeel'
import type { Pt } from './layout'
import { pitchForDistance } from './camera'
import type { InteractableId } from './contract'

/** Perpendicular distance from a point to the nearest path centreline. */
function distanceToNearestPath(p: Pt): number {
  let best = Infinity
  for (const poly of pathPolylines) {
    for (let i = 0; i < poly.length - 1; i++) {
      const a = poly[i]!
      const b = poly[i + 1]!
      const dx = b.x - a.x
      const dz = b.z - a.z
      const len2 = dx * dx + dz * dz
      const t =
        len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2))
      best = Math.min(best, Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t)))
    }
  }
  return best
}

describe('layout', () => {
  it('defines the fenced pens and paddocks with distinct fence styles', () => {
    expect(habitats.map((h) => h.habitatId).sort()).toEqual([
      'chicken-coop', 'donkey-paddock', 'goat-pen', 'guinea-garden', 'rabbit-run', 'sheep-meadow',
    ])
    expect(new Set(habitats.map((h) => h.fenceStyle)).size).toBe(3)
  })

  it('defines the five fixed decoration slots', () => {
    expect(Object.keys(decorationSlots).sort()).toEqual([
      'slot-barn',
      'slot-gate',
      'slot-green',
      'slot-path-1',
      'slot-path-2',
    ])
  })

  it('places 6-10 trees, all within the ground', () => {
    expect(treePositions.length).toBeGreaterThanOrEqual(6)
    expect(treePositions.length).toBeLessThanOrEqual(10)
    for (const t of treePositions) {
      expect(Math.abs(t.x)).toBeLessThan(GROUND_HALF)
      expect(Math.abs(t.z)).toBeLessThan(GROUND_HALF)
    }
  })

  it('keeps the visitor loop and landmarks on the ground plane', () => {
    for (const p of visitorLoop) {
      expect(Math.abs(p.x)).toBeLessThan(GROUND_HALF)
      expect(Math.abs(p.z)).toBeLessThan(GROUND_HALF)
    }
    expect(Math.abs(landmarks.expansionPlot.x)).toBeLessThan(GROUND_HALF)
  })

  it('keeps every visitor-loop waypoint on a path ribbon', () => {
    // The old loop cut across the meadow: four of its waypoints sat on no path
    // at all, and the whole return leg from the rabbit run was walked over
    // grass. Every point must now lie within the ribbon it walks on.
    const half = PATH_WIDTH / 2
    for (const p of visitorLoop) {
      expect(distanceToNearestPath(p)).toBeLessThanOrEqual(half)
    }
  })

  it('dwells only where the paths actually reach a pen', () => {
    for (const i of visitorDwellIndices) {
      const p = visitorLoop[i]!
      expect(distanceToNearestPath(p)).toBeLessThanOrEqual(PATH_WIDTH / 2)
      // Close enough to a pen that nearestHabitat (4m) still resolves, and
      // outside the fence so nobody is dwelling among the animals.
      const near = habitats.some((h) => Math.hypot(p.x - h.viewPoint.x, p.z - h.viewPoint.z) < 4)
      const inside = habitats.some((h) => insideHabitat(h, p))
      expect(near || Math.hypot(p.x - landmarks.barn.x, p.z - landmarks.barn.z) < 6).toBe(true)
      expect(inside).toBe(false)
    }
  })

  it('covers every path with avoidance circles so grass cannot grow on it', () => {
    const circles = pathObstacles()
    for (const poly of pathPolylines) {
      for (let i = 0; i < poly.length - 1; i++) {
        // Sample along each segment: the midpoint of every span must be
        // covered, or tufts sprout through the gravel there.
        const a = poly[i]!
        const b = poly[i + 1]!
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
          expect(circles.some((c) => Math.hypot(p.x - c.x, p.z - c.z) <= c.r)).toBe(true)
        }
      }
    }
  })

  it('runs the spine all the way to the entrance gate', () => {
    // It used to stop 1.5m short, so every arriving and departing visitor
    // crossed a strip of grass before reaching a path at all.
    expect(distanceToNearestPath(landmarks.gate)).toBeLessThanOrEqual(PATH_WIDTH)
  })

  it('leaves a passable gap in fence obstacles at each pen gate', () => {
    for (const h of habitats) {
      const obstacles = fenceObstacles(h)
      // No obstacle circle covers the gate point itself
      for (const o of obstacles) {
        expect(Math.hypot(o.x - h.gate.x, o.z - h.gate.z)).toBeGreaterThan(o.r)
      }
      // But the fence corners are covered
      const corner = { x: h.center.x - h.halfW, z: h.center.z - h.halfD }
      expect(obstacles.some((o) => Math.hypot(o.x - corner.x, o.z - corner.z) <= o.r + 0.01)).toBe(
        true,
      )
    }
  })

  it('gate/trough/viewpoint are placed consistently with the pen rect', () => {
    for (const h of habitats) {
      expect(insideHabitat(h, h.troughPos, 0)).toBe(true)
      expect(insideHabitat(h, h.viewPoint, 0)).toBe(false)
    }
  })
})

describe('routing', () => {
  it('routes through the gate when crossing a fence line', () => {
    const goatPen = habitatById.get('goat-pen')!
    const outside = { x: 0, z: 6 }
    const inside = { x: goatPen.center.x, z: goatPen.center.z }
    const route = routeTo(outside, inside)
    expect(route.length).toBe(3)
    // First two waypoints straddle the gate
    const [a, b] = route
    expect(dist(a!, goatPen.gate)).toBeLessThan(1.5)
    expect(dist(b!, goatPen.gate)).toBeLessThan(1.5)
    expect(insideHabitat(goatPen, b!, 0)).toBe(true)
  })

  it('routes directly when no fence is crossed', () => {
    expect(routeTo({ x: 0, z: 20 }, { x: 0, z: 8 }).length).toBe(1)
  })
})

describe('keeper routing (steering.routeTo)', () => {
  const goatPen = habitatById.get('goat-pen')!
  // Slightly inside the planner's 0.8m body clearance so legs riding the
  // clearance band still count as "outside".
  const clearance = 0.7

  /** Dense samples along the whole polyline from `from` through `route`. */
  function sampleRoute(from: Pt, route: readonly Pt[]): Pt[] {
    const pts = [from, ...route]
    const out: Pt[] = []
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!
      const b = pts[i + 1]!
      const steps = Math.max(1, Math.ceil(dist(a, b) / 0.1))
      for (let s = 0; s <= steps; s++) {
        out.push({ x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps })
      }
    }
    return out
  }

  it('detours around the goat pen on a cross-farm walk', () => {
    const from = { x: -22, z: 4 }
    const target = { x: 0, z: 4 } // the straight line cuts right through the pen
    const route = keeperRouteTo(from, target)
    expect(route.length).toBeGreaterThan(1) // actually detoured
    expect(route[route.length - 1]).toEqual(target)
    for (const p of sampleRoute(from, route)) {
      expect(insideHabitat(goatPen, p, -clearance)).toBe(false)
    }
  })

  it('routes into a pen through its gate gap', () => {
    const from = { x: 0, z: 6 }
    const route = keeperRouteTo(from, { x: goatPen.center.x, z: goatPen.center.z })
    const nearGate = route.filter((p) => dist(p, goatPen.gate) < 1.5)
    expect(nearGate.length).toBeGreaterThanOrEqual(2)
    // The crossing straddles the fence line at the gate: one point just
    // outside the pen, one just inside.
    expect(nearGate.some((p) => insideHabitat(goatPen, p, 0))).toBe(true)
    expect(nearGate.some((p) => !insideHabitat(goatPen, p, 0))).toBe(true)
  })

  it('walks around the pen to reach its gate when approaching from behind', () => {
    const from = { x: -19, z: 11 } // north-west of the pen; the gate is on the east side
    const route = keeperRouteTo(from, goatPen.troughPos)
    expect(route.some((p) => dist(p, goatPen.gate) < 1.5)).toBe(true)
    // The approach up to the outward gate point never cuts the fenced rect.
    const approach = route.slice(0, route.length - 2)
    for (const p of sampleRoute(from, approach)) {
      expect(insideHabitat(goatPen, p, -clearance)).toBe(false)
    }
  })

  it('routes directly across open ground', () => {
    expect(keeperRouteTo({ x: 0, z: 20 }, { x: 0, z: 8 }).length).toBe(1)
  })

  it('still detours when the tap target sits inside the fence clearance band', () => {
    const from = { x: 0, z: 6 }
    // 0.5m outside the goat-pen north fence — inside the 0.8m clearance band.
    const target = { x: -13, z: 9.5 }
    const route = keeperRouteTo(from, target)
    expect(route.length).toBeGreaterThan(1) // detoured, not a straight cut
    expect(route[route.length - 1]).toEqual(target)
    for (const p of sampleRoute(from, route)) {
      expect(insideHabitat(goatPen, p, 0.05)).toBe(false) // never crosses the pen interior
    }
  })

  it('a tap just outside a pen fence no longer pins the keeper against it', () => {
    // Full walk simulation with the real static obstacles (fence circles are
    // a solid wall): before the band fix this pinned the keeper on the fence.
    const obstacles = staticObstacles()
    const mv = feel.movement
    let pos: Pt = { x: 0, z: 6 }
    const target = { x: -13, z: 9.5 }
    const waypoints = keeperRouteTo(pos, target)
    let t = 0
    while (waypoints.length > 0 && t < 30) {
      const r = stepToward(pos, waypoints[0]!, mv.walkSpeed, 1 / 60, obstacles, mv.arriveRadius)
      pos = r.pos
      if (r.arrived) waypoints.shift()
      t += 1 / 60
    }
    expect(waypoints.length).toBe(0) // arrived at every waypoint well before the cap
    expect(dist(pos, target)).toBeLessThanOrEqual(mv.arriveRadius + 0.01)
  })
})

describe('walking up to a thing (WorldApi.walkTo geometry)', () => {
  const obstacles = staticObstacles()
  const mv = feel.movement

  /** Exactly what `WorldApi.walkTo` computes, so the test binds the real rule. */
  function approach(from: Pt, anchor: Pt, rangeM: number): Pt {
    const stop = Math.min(dist(from, anchor), Math.max(0.6, rangeM * 0.85))
    return standingSpotNear(from, anchor, stop, obstacles, rangeM)
  }

  /** Full walk simulation; returns how far short the keeper finished. */
  function walk(from: Pt, target: Pt): { shortBy: number; unreached: number } {
    let pos: Pt = { ...from }
    const waypoints = keeperRouteTo(pos, target)
    let t = 0
    while (waypoints.length > 0 && t < 40) {
      const r = stepToward(pos, waypoints[0]!, mv.walkSpeed, 1 / 60, obstacles, mv.arriveRadius)
      pos = r.pos
      if (r.arrived) waypoints.shift()
      t += 1 / 60
    }
    return { shortBy: dist(pos, target), unreached: waypoints.length }
  }

  /**
   * Every pen's anchor IS its gate, and a gate sits on the fence line. Picking
   * the stop point by straight-line interpolation therefore dropped it inside a
   * fence circle whenever the keeper approached along the fence — the keeper
   * shoved at the rails for the whole 2.5s watchdog and then gave up short.
   */
  it('never sends the keeper to a spot inside an obstacle', () => {
    const froms: Pt[] = [
      landmarks.keeperSpawn,
      { x: 6.3, z: 2.3 }, // beside the rabbit run — approaches the coop along its fence
      { x: 5.5, z: -10 },
      { x: 0, z: 6 },
      { x: -19, z: 11 },
    ]
    for (const from of froms) {
      for (const h of habitats) {
        const spot = approach(from, h.gate, worldFeel.interactionRangeM.habitat)
        expect(isStandable(spot, obstacles)).toBe(true)
      }
      const plot = approach(from, landmarks.expansionPlot, worldFeel.interactionRangeM['expansion-plot'])
      expect(isStandable(plot, obstacles)).toBe(true)
    }
  })

  it('actually arrives at every pen from every other pen', () => {
    const starts: Pt[] = [
      landmarks.keeperSpawn,
      { x: -5.9, z: 5.5 }, // just outside the goat gate
      { x: 6.3, z: 2.3 }, // just outside the rabbit gate
      { x: 3.6, z: -12 }, // just outside the coop gate
    ]
    for (const from of starts) {
      for (const h of habitats) {
        const spot = approach(from, h.gate, worldFeel.interactionRangeM.habitat)
        const { shortBy, unreached } = walk(from, spot)
        expect(unreached).toBe(0)
        expect(shortBy).toBeLessThanOrEqual(mv.arriveRadius + 0.01)
        // …and close enough that the interaction actually fires on arrival.
        expect(dist(spot, h.gate)).toBeLessThanOrEqual(worldFeel.interactionRangeM.habitat)
      }
    }
  })

  it('plans around the barn instead of crabbing along its wall', () => {
    const from = { x: 12, z: -17 }
    const target = { x: -11, z: -21 } // straight line goes through the barn
    const route = keeperRouteTo(from, target)
    expect(route.length).toBeGreaterThan(1)
    for (const p of route) {
      // Every planned waypoint clears the barn's 3.4m footprint.
      expect(dist(p, landmarks.barn)).toBeGreaterThan(3.4)
    }
    expect(walk(from, target).unreached).toBe(0)
  })

  it('reaches the expansion plot without being stopped by its own basin', () => {
    const from = { x: 0, z: 22 }
    const spot = approach(from, landmarks.expansionPlot, worldFeel.interactionRangeM['expansion-plot'])
    const { shortBy, unreached } = walk(from, spot)
    expect(unreached).toBe(0)
    expect(shortBy).toBeLessThanOrEqual(mv.arriveRadius + 0.01)
    expect(dist(spot, landmarks.expansionPlot)).toBeLessThanOrEqual(
      worldFeel.interactionRangeM['expansion-plot'],
    )
  })
})

describe('steering', () => {
  it('arrives at an unobstructed target', () => {
    let pos = { x: 0, z: 0 }
    const target = { x: 5, z: 0 }
    for (let i = 0; i < 400; i++) {
      const r = stepToward(pos, target, 3, 1 / 60, [], 0.35)
      pos = r.pos
      if (r.arrived) break
    }
    expect(dist(pos, target)).toBeLessThanOrEqual(0.36)
  })

  it('never penetrates an obstacle while walking past it', () => {
    const obstacle = { x: 2.5, z: 0.05, r: 0.8 }
    let pos = { x: 0, z: 0 }
    const target = { x: 6, z: 0 }
    let minClearance = Infinity
    for (let i = 0; i < 900; i++) {
      const r = stepToward(pos, target, 3, 1 / 60, [obstacle], 0.35)
      pos = r.pos
      minClearance = Math.min(minClearance, Math.hypot(pos.x - obstacle.x, pos.z - obstacle.z))
      if (r.arrived) break
    }
    expect(dist(pos, target)).toBeLessThanOrEqual(0.36)
    expect(minClearance).toBeGreaterThanOrEqual(obstacle.r + 0.29) // body radius honoured
  })

  it('resolveCollisions pushes a point out of a circle', () => {
    const p = resolveCollisions({ x: 0.1, z: 0 }, [{ x: 0, z: 0, r: 1 }], 0.3)
    expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(1.29)
  })

  it('angleLerp takes the short way round', () => {
    const a = angleLerp(Math.PI * 0.9, -Math.PI * 0.9, 0.5)
    expect(Math.abs(Math.abs(a) - Math.PI)).toBeLessThan(0.01)
  })

  it('smoothingK is frame-rate compensated', () => {
    const oneBig = smoothingK(0.1, 1 / 30)
    const twoSmall = 1 - (1 - smoothingK(0.1, 1 / 60)) ** 2
    expect(oneBig).toBeCloseTo(twoSmall, 5)
  })

  it('clampToHabitat keeps wander targets inside the pen', () => {
    for (const h of habitats) {
      const p = clampToHabitat(h, { x: 999, z: -999 }, 1)
      expect(insideHabitat(h, p, 0.9)).toBe(true)
    }
  })

  it('static obstacles exist for every building and tree', () => {
    const obstacles = staticObstacles()
    expect(obstacles.length).toBeGreaterThan(50)
    expect(
      obstacles.some((o) => o.x === landmarks.barn.x && o.z === landmarks.barn.z),
    ).toBe(true)
  })
})

describe('camera', () => {
  it('maps dolly distance to the tuned pitch range', () => {
    const c = feel.camera
    const rad = Math.PI / 180
    expect(pitchForDistance(c.minDistance)).toBeCloseTo(c.minPitchDeg * rad, 5)
    expect(pitchForDistance(c.maxDistance)).toBeCloseTo(c.maxPitchDeg * rad, 5)
    const mid = pitchForDistance((c.minDistance + c.maxDistance) / 2)
    expect(mid).toBeGreaterThan(c.minPitchDeg * rad)
    expect(mid).toBeLessThan(c.maxPitchDeg * rad)
  })

  it('clamps outside the dolly range', () => {
    const c = feel.camera
    const rad = Math.PI / 180
    expect(pitchForDistance(0)).toBeCloseTo(c.minPitchDeg * rad, 5)
    expect(pitchForDistance(999)).toBeCloseTo(c.maxPitchDeg * rad, 5)
  })
})

describe('guide interactable', () => {
  it("includes 'guide' in the interactable union without breaking prefix scans", () => {
    // unregisterByPrefix must not sweep the guide away with the animals.
    const ids: InteractableId[] = ['guide', 'animal:goat-1', 'habitat:goat-pen']
    const swept = ids.filter((id) => id.startsWith('animal:'))
    expect(swept).toEqual(['animal:goat-1'])
    expect(ids).toContain('guide')
  })
})
