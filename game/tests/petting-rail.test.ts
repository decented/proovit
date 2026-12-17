import { describe, expect, it } from 'vitest'
import { dragAlongRail, favouriteSpot, FAVOURITE_RANGES, nearFavourite, StrokeCounter, stepHand } from '@world/pettingLogic'

describe('the hand on the rail', () => {
  it('trails the pointer at a capped speed, so a scribble is still a slow stroke', () => {
    const length = 0.5, speed = 0.4, dt = 1 / 60
    let hand = 0
    // The pointer flies to the far end at once: the hand still takes its time.
    for (let i = 0; i < 30; i++) hand = stepHand(hand, 1, dt, length, speed)
    expect(hand).toBeCloseTo((30 * dt * speed) / length, 5)
    // A frantic scribble back and forth every frame barely moves the hand at all.
    let scribbled = 0.5
    for (let i = 0; i < 120; i++) scribbled = stepHand(scribbled, i % 2 ? 0 : 1, dt, length, speed)
    expect(Math.abs(scribbled - 0.5)).toBeLessThan((speed * dt) / length + 1e-9)
    // Never past the ends of the rail.
    let end = 0.99, start = 0.01
    for (let i = 0; i < 10; i++) { end = stepHand(end, 4, 1, length, speed); start = stepHand(start, -4, 1, length, speed) }
    expect(end).toBeLessThanOrEqual(1)
    expect(end).toBeCloseTo(1, 4)
    expect(start).toBeGreaterThanOrEqual(0)
    expect(start).toBeCloseTo(0, 4)
  })

  it('maps a drag anywhere on the canvas onto the rail as it runs on screen', () => {
    const rail = { x: 200, y: -50 }
    expect(dragAlongRail(200, -50, rail)).toBeCloseTo(1)
    expect(dragAlongRail(-100, 25, rail)).toBeCloseTo(-0.5)
    // Across the rail does nothing.
    expect(dragAlongRail(50, 200, rail)).toBeCloseTo(0)
    expect(dragAlongRail(10, 0, { x: 0, y: 0 })).toBe(0)
  })
})

describe('counting strokes by contact distance', () => {
  it('counts a stroke once the hand has travelled far enough on the coat, whatever the speed or direction', () => {
    const slow = new StrokeCounter(0.3), fast = new StrokeCounter(0.3)
    const slowMoves = Array.from({ length: 30 }, () => slow.move(0.01, true))
    expect(slowMoves.filter(Boolean)).toHaveLength(1)
    expect(slowMoves.indexOf(true)).toBe(29)
    expect(fast.move(0.31, true)).toBe(true)
    // Back and forth counts the same as one way.
    const wiggle = new StrokeCounter(0.3)
    const moves = [0.1, -0.1, 0.1].map((d) => wiggle.move(d, true))
    expect(moves).toEqual([false, false, true])
  })

  it('counts nothing out of contact, and a lifted part-stroke does not carry over', () => {
    const c = new StrokeCounter(0.3)
    expect(c.move(5, false)).toBe(false)
    c.move(0.2, true)
    c.lift()
    expect(c.move(0.2, true)).toBe(false)
    expect(c.move(0.1, true)).toBe(true)
    expect(c.strokes).toBe(1)
    // A completed stroke starts the next from nothing.
    expect(c.move(0.25, true)).toBe(false)
  })
})

describe('a favourite spot, as a bonus only', () => {
  it('is steady per animal and stays where that species likes it', () => {
    for (const [species, ranges] of Object.entries(FAVOURITE_RANGES)) {
      for (const id of ['a', 'b', 'c', 'goat-0', 'rabbit-3']) {
        const spot = favouriteSpot(id, species)
        expect(favouriteSpot(id, species)).toBe(spot)
        expect(ranges.some(([lo, hi]) => spot >= lo && spot <= hi)).toBe(true)
      }
    }
    expect(nearFavourite(0.5, 0.5, 0.1)).toBe(1)
    expect(nearFavourite(0.55, 0.5, 0.1)).toBeCloseTo(0.5)
    expect(nearFavourite(0.7, 0.5, 0.1)).toBe(0)
  })
})
