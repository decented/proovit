/**
 * Seeded pile scatter for physical mucking. Pure —
 * same (habitat, seed) always lays the same pen, so a reload mid-chore shows
 * the child the exact floor they left. Piles keep clear of the fence line,
 * troughs and posts so the keeper can always stand beside each one.
 *
 * The duck pond is the one pen whose interior is not ground: its rect is
 * inscribed in the water's obstacle circle (layout.ts), so its piles take
 * the apron ring around the water instead.
 */

import { createRng } from '@core/rng'
import { feel } from '@tuning/index'
import { clampKeeper, insideHabitat, type HabitatLayout, type ObstacleCircle, type Pt } from './layout'

export interface MuckScatterOpts {
  habitat: HabitatLayout
  count: number
  seed: string | number
  obstacles: readonly ObstacleCircle[]
  homes?: readonly HabitatLayout[]
}

function clearOfObstacles(p: Pt, obstacles: readonly ObstacleCircle[], clearance: number): boolean {
  for (const o of obstacles) {
    if (Math.hypot(p.x - o.x, p.z - o.z) < o.r + clearance) return false
  }
  return true
}

function farEnough(p: Pt, placed: readonly Pt[], spacing: number): boolean {
  for (const q of placed) {
    if (Math.hypot(p.x - q.x, p.z - q.z) < spacing) return false
  }
  return true
}

export function scatterMuckPiles(opts: MuckScatterOpts): Pt[] {
  const m = feel.world.muck
  const rng = createRng(opts.seed, 'muck-scatter')
  const h = opts.habitat
  // The pond pen's interior is water (its rect sits inside the water circle):
  // detect it structurally rather than by name, so any future water pen
  // scatters the same way.
  const apron = !clearOfObstacles(h.center, opts.obstacles, 0)

  const candidate = (): Pt => {
    if (apron) {
      const angle = rng.next() * Math.PI * 2
      const radius = m.apronInnerM + rng.next() * (m.apronOuterM - m.apronInnerM)
      return { x: h.center.x + Math.cos(angle) * radius, z: h.center.z + Math.sin(angle) * radius }
    }
    return {
      x: h.center.x + (rng.next() * 2 - 1) * (h.halfW - m.penMarginM),
      z: h.center.z + (rng.next() * 2 - 1) * (h.halfD - m.penMarginM),
    }
  }

  const placed: Pt[] = []
  let spacing = m.pileMinSpacingM
  let attempts = 0
  // Relax spacing when a crowded count won't fit, halving until it does —
  // the requested count is a promise (the maths depends on it), the spread
  // is only a nicety.
  while (placed.length < opts.count) {
    attempts++
    if (attempts > opts.count * 40) {
      spacing /= 2
      attempts = 0
      if (spacing < 0.01) {
        // Degenerate pens still honour the count: stack at the last good spot.
        placed.push(placed[placed.length - 1] ?? { ...h.center })
        continue
      }
    }
    const p = candidate()
    const reachable = clampKeeper(p)
    if (p.x !== reachable.x || p.z !== reachable.z) continue
    if (apron && opts.homes?.some(other => other !== h && insideHabitat(other, p))) continue
    if (!clearOfObstacles(p, opts.obstacles, m.obstacleClearanceM)) continue
    if (!farEnough(p, placed, spacing)) continue
    placed.push(p)
  }
  return placed
}
