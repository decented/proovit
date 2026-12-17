import { describe, expect, it } from 'vitest'
import { layoutTags, tagScale, type TagBox } from '@world/nameTagLayout'

const box = (x: number, y: number, dist: number, w = 60, h = 24): TagBox => ({ x, y, w, h, dist })

describe('tagScale', () => {
  it('is 1 near, the minimum far, and moves in steps in between', () => {
    expect(tagScale(3, 9, 40, 0.75)).toBe(1)
    expect(tagScale(80, 9, 40, 0.75)).toBeCloseTo(0.75)
    const mid = tagScale(24, 9, 40, 0.75)
    expect(mid).toBeGreaterThan(0.75)
    expect(mid).toBeLessThan(1)
    expect(Math.abs(mid * 20 - Math.round(mid * 20))).toBeLessThan(1e-9)
  })
})

describe('layoutTags', () => {
  it('leaves separate tags where they are, at whole pixels', () => {
    const [a, b] = layoutTags([box(100.4, 100.4, 5), box(400, 100, 6)])
    expect(a).toEqual({ left: 70, top: 76, hidden: false })
    expect(b!.hidden).toBe(false)
  })
  it('lifts the farther of two overlapping tags by its height plus the gap', () => {
    const [near, far] = layoutTags([box(100, 100, 5), box(110, 100, 20)])
    expect(near!.top).toBe(76)
    expect(far!.hidden).toBe(false)
    expect(far!.top).toBe(76 - 24 - 2)
  })
  it('places nearest first whatever the input order', () => {
    const [far, near] = layoutTags([box(110, 100, 20), box(100, 100, 5)])
    expect(near!.top).toBe(76)
    expect(far!.top).toBeLessThan(76)
  })
  it('lifts at most twice, then hides the tag', () => {
    const boxes = [box(100, 100, 1), box(100, 100, 2), box(100, 100, 3), box(100, 100, 4)]
    const p = layoutTags(boxes)
    expect(p.map(x => x.hidden)).toEqual([false, false, false, true])
    expect(p[2]!.top).toBe(76 - 2 * 26)
  })
  it('does not let a hidden tag block others', () => {
    const p = layoutTags([box(100, 100, 1), box(100, 100, 2), box(100, 100, 3), box(100, 100, 4), box(300, 100, 5)])
    expect(p[4]!.hidden).toBe(false)
  })
})
