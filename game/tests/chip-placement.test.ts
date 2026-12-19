import { describe, expect, it } from 'vitest'
import { placeChip, type Box } from '../src/ui/chipPlacement'

const none = { top: 0, right: 0, bottom: 0, left: 0 }
const phone = { width: 320, height: 844 }
const chip = { width: 180, height: 48 }
const inside = (p: { left: number; top: number }, vp = phone, i = none, m = 8): boolean =>
  p.left >= i.left + m && p.top >= i.top + m
  && p.left + chip.width <= vp.width - i.right - m && p.top + chip.height <= vp.height - i.bottom - m
const hits = (p: { left: number; top: number }, b: Box): boolean =>
  p.left < b.right && p.left + chip.width > b.left && p.top < b.bottom && p.top + chip.height > b.top

describe('placeChip', () => {
  it('centres on the anchor when there is room', () => {
    expect(placeChip({ x: 160, y: 300 }, chip, phone, none, [])).toEqual({ left: 70, top: 252 })
  })
  it('clamps an anchor off the right and left edges', () => {
    expect(placeChip({ x: 330, y: 300 }, chip, phone, none, []).left).toBe(320 - 8 - 180)
    expect(placeChip({ x: -40, y: 300 }, chip, phone, none, []).left).toBe(8)
  })
  it('clamps an anchor above or below the screen', () => {
    expect(placeChip({ x: 160, y: 10 }, chip, phone, none, []).top).toBe(8)
    expect(placeChip({ x: 160, y: 2000 }, chip, phone, none, []).top).toBe(844 - 8 - 48)
  })
  it('respects safe-area insets', () => {
    const insets = { top: 47, right: 20, bottom: 34, left: 20 }
    const p = placeChip({ x: 400, y: 0 }, chip, phone, insets, [])
    expect(p).toEqual({ left: 320 - 20 - 8 - 180, top: 55 })
    expect(inside(placeChip({ x: 0, y: 900 }, chip, phone, insets, []), phone, insets)).toBe(true)
  })
  it('keeps clear of a fixed control it would land on', () => {
    const sounds: Box = { left: 252, top: 380, right: 308, bottom: 500 }
    const p = placeChip({ x: 310, y: 440 }, chip, phone, none, [sounds])
    expect(hits(p, sounds)).toBe(false)
    expect(inside(p)).toBe(true)
  })
  it('steps around several controls and stays on screen', () => {
    const avoid: Box[] = [
      { left: 252, top: 380, right: 308, bottom: 500 },
      { left: 12, top: 12, right: 110, bottom: 60 },
      { left: 24, top: 700, right: 152, bottom: 828 },
    ]
    for (const a of [{ x: 330, y: 400 }, { x: 40, y: 40 }, { x: 60, y: 740 }, { x: 160, y: 460 }]) {
      const p = placeChip(a, chip, phone, none, avoid)
      expect(inside(p)).toBe(true)
      for (const b of avoid) expect(hits(p, b)).toBe(false)
    }
  })
  it('holds its side near a crossover instead of flipping each frame, but still follows a real move', () => {
    const sounds: Box = { left: 252, top: 380, right: 308, bottom: 500 }
    // Slide the anchor down past the control until the free spot changes side.
    let flip = -1
    for (let y = 380; y < 560 && flip < 0; y++) {
      const a = placeChip({ x: 280, y }, chip, phone, none, [sounds])
      const b = placeChip({ x: 280, y: y + 1 }, chip, phone, none, [sounds])
      if (Math.abs(a.left - b.left) + Math.abs(a.top - b.top) > 20) flip = y
    }
    expect(flip).toBeGreaterThan(0)
    const before = placeChip({ x: 280, y: flip }, chip, phone, none, [sounds])
    const held = placeChip({ x: 280, y: flip + 1 }, chip, phone, none, [sounds], undefined, undefined, before)
    expect(held).toEqual(before)
    expect(hits(held, sounds)).toBe(false)
    const far = placeChip({ x: 160, y: 200 }, chip, phone, none, [sounds], undefined, undefined, before)
    expect(far).toEqual(placeChip({ x: 160, y: 200 }, chip, phone, none, [sounds]))
  })
  it('falls back to the clamped spot when nothing is free', () => {
    const everything: Box = { left: 0, top: 0, right: 320, bottom: 844 }
    expect(inside(placeChip({ x: 330, y: 300 }, chip, phone, none, [everything]))).toBe(true)
  })
  it('stays put on a viewport narrower than the chip', () => {
    const p = placeChip({ x: 100, y: 300 }, { width: 400, height: 48 }, { width: 300, height: 600 }, none, [])
    expect(p.left).toBe(8)
  })
})
