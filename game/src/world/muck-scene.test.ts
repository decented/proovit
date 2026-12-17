/**
 * Physical mucking — headless tests for the pure halves: the seeded pile scatter (deterministic, obstacle-aware,
 * pond-apron-aware) and the scene logic (shovel first, scoop events,
 * restore, quiet sync). The Three.js wrapper renders this state and is
 * verified in the browser, as with the rest of the world layer.
 */

import { describe, expect, it, vi } from 'vitest'
import { feel } from '@tuning/index'
import { habitatById, insideHabitat, staticObstacles, duckPondLayout, landmarks } from './layout'
import { scatterMuckPiles } from './muckScatter'
import { MuckSceneLogic } from './muckSceneLogic'

const goatPen = habitatById.get('goat-pen')!
const muck = feel.world.muck

function scatter(count: number, seed: string, habitat = goatPen) {
  return scatterMuckPiles({ habitat, count, seed, obstacles: staticObstacles() })
}

describe('scatterMuckPiles', () => {
  it('is deterministic for the same seed and differs across seeds', () => {
    const a = scatter(8, 'day3:goat-pen')
    const b = scatter(8, 'day3:goat-pen')
    const c = scatter(8, 'day4:goat-pen')
    expect(a).toEqual(b)
    expect(a).not.toEqual(c)
  })

  it('always yields the requested count', () => {
    for (const count of [1, 6, 12, 20]) {
      expect(scatter(count, `n${count}`)).toHaveLength(count)
    }
  })

  it('keeps every pile inside the pen with the fence margin', () => {
    for (const p of scatter(12, 'margins')) {
      expect(insideHabitat(goatPen, p, muck.penMarginM * 0.99)).toBe(true)
    }
  })

  it('keeps piles clear of obstacle circles (troughs, posts)', () => {
    const obstacles = staticObstacles()
    for (const p of scatter(12, 'clearance')) {
      for (const o of obstacles) {
        expect(Math.hypot(p.x - o.x, p.z - o.z)).toBeGreaterThan(o.r)
      }
    }
  })

  it('spreads piles apart', () => {
    const pts = scatter(8, 'spacing')
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        expect(
          Math.hypot(pts[i]!.x - pts[j]!.x, pts[i]!.z - pts[j]!.z),
        ).toBeGreaterThan(muck.pileMinSpacingM * 0.5)
      }
    }
  })

  it('scatters the duck pond on the apron ring outside the water', () => {
    const pts = scatter(6, 'pond', duckPondLayout)
    const c = landmarks.expansionPlot
    for (const p of pts) {
      const d = Math.hypot(p.x - c.x, p.z - c.z)
      expect(d).toBeGreaterThanOrEqual(muck.apronInnerM - 1e-9)
      expect(d).toBeLessThanOrEqual(muck.apronOuterM + 1e-9)
    }
  })
})

describe('MuckSceneLogic', () => {
  it('offers only the shovel until it is taken', () => {
    const onPileScooped = vi.fn()
    const logic = new MuckSceneLogic(4, { onPileScooped })
    expect(logic.shovelHeld()).toBe(false)
    expect(logic.interactPile(0)).toBe(false)
    expect(onPileScooped).not.toHaveBeenCalled()
    expect(logic.interactShovel()).toBe(true)
    expect(logic.shovelHeld()).toBe(true)
    expect(logic.interactShovel()).toBe(false) // already held
  })

  it('fires onShovelTaken once', () => {
    const onShovelTaken = vi.fn()
    const logic = new MuckSceneLogic(2, { onShovelTaken })
    logic.interactShovel()
    logic.interactShovel()
    expect(onShovelTaken).toHaveBeenCalledOnce()
  })

  it('scoops a pile once, fires the event, and counts down', () => {
    const onPileScooped = vi.fn()
    const logic = new MuckSceneLogic(3, { onPileScooped })
    logic.interactShovel()
    expect(logic.interactPile(1)).toBe(true)
    expect(logic.interactPile(1)).toBe(false) // already gone
    expect(onPileScooped).toHaveBeenCalledExactlyOnceWith(1)
    expect(logic.gone()).toEqual([1])
    expect(logic.remaining()).toBe(2)
  })

  it('marks piles gone quietly (view-driven) without firing events', () => {
    const onPileScooped = vi.fn()
    const logic = new MuckSceneLogic(3, { onPileScooped })
    expect(logic.markGone(2)).toBe(true)
    expect(logic.markGone(2)).toBe(false)
    expect(onPileScooped).not.toHaveBeenCalled()
    expect(logic.remaining()).toBe(2)
  })

  it('restores a gone pile', () => {
    const logic = new MuckSceneLogic(2, {})
    logic.markGone(0)
    expect(logic.restore(0)).toBe(true)
    expect(logic.restore(0)).toBe(false)
    expect(logic.remaining()).toBe(2)
  })

  it('goes inert after end()', () => {
    const onPileScooped = vi.fn()
    const logic = new MuckSceneLogic(2, { onPileScooped })
    logic.interactShovel()
    logic.end()
    expect(logic.ended).toBe(true)
    expect(logic.interactPile(0)).toBe(false)
    expect(onPileScooped).not.toHaveBeenCalled()
  })
})
