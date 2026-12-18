import type { ObstacleCircle, Pt } from './layout'

/** Fences and walls are boxes. A bank, tree trunk or small prop is round. */
export type Footprint = ObstacleCircle | (Pt & { halfW: number; halfD: number })

export function distance(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

export function overlaps(a: Footprint, b: Footprint, margin = 0): boolean {
  const dx = Math.abs(a.x - b.x) - ('r' in a ? 0 : a.halfW) - ('r' in b ? 0 : b.halfW)
  const dz = Math.abs(a.z - b.z) - ('r' in a ? 0 : a.halfD) - ('r' in b ? 0 : b.halfD)
  const r = margin + ('r' in a ? a.r : 0) + ('r' in b ? b.r : 0)
  return (dx <= 0 && dz <= 0) || Math.max(0, dx) ** 2 + Math.max(0, dz) ** 2 < r * r
}

/**
 * Test the whole line, including the end caps of the path. Sampling along
 * a path can miss a fence corner (or a thin post) between two samples.
 */
export function crosses(a: Pt, b: Pt, o: Footprint, margin: number): boolean {
  const dx = b.x - a.x, dz = b.z - a.z
  const x = o.x - a.x, z = o.z - a.z
  if ('r' in o) {
    const t = Math.max(0, Math.min(1, (dx * x + dz * z) / (dx * dx + dz * dz || 1)))
    return (x - t * dx) ** 2 + (z - t * dz) ** 2 < (o.r + margin) ** 2
  }

  // Intersect the parameter intervals inside each pair of parallel rails.
  const w = o.halfW + margin, d = o.halfD + margin
  if ((!dx && Math.abs(x) > w) || (!dz && Math.abs(z) > d)) return false
  const xNear = dx ? (x - Math.sign(dx) * w) / dx : 0
  const xFar = dx ? (x + Math.sign(dx) * w) / dx : 1
  const zNear = dz ? (z - Math.sign(dz) * d) / dz : 0
  const zFar = dz ? (z + Math.sign(dz) * d) / dz : 1
  return Math.max(0, xNear, zNear) <= Math.min(1, xFar, zFar)
}

export function lineHits(line: readonly Pt[], shape: Footprint, margin: number): boolean {
  for (let i = 1; i < line.length; i++) {
    if (crosses(line[i - 1]!, line[i]!, shape, margin)) return true
  }
  return false
}

/**
 * Route from the nearest reachable junction to each gate. Most gates have
 * a clear direct approach. When a pen blocks that approach, find a shortest
 * walk via visible corners, shared between all gates on the same plan.
 */
export function accessPaths(junctions: readonly Pt[], obstacles: readonly Footprint[], clearance: number) {
  const clear = (a: Pt, b: Pt) => !obstacles.some(o => crosses(a, b, o, clearance))
  const corners: Pt[] = []
  function add(p: Pt) {
    if (Math.abs(p.x) <= 26 && p.z >= -26 && p.z <= 25 && clear(p, p)) corners.push(p)
  }

  function findCorners() {
    for (const o of obstacles) {
      if ('r' in o) {
        // A circumscribed octagon gives clear tangent legs around the bank.
        const radius = (o.r + clearance + .05) / Math.cos(Math.PI / 8)
        for (let i = 0; i < 8; i++) {
          const angle = Math.PI * i / 4
          add({ x: o.x + radius * Math.cos(angle), z: o.z + radius * Math.sin(angle) })
        }
      } else {
        for (const x of [-1, 1]) for (const z of [-1, 1]) {
          add({ x: o.x + x * (o.halfW + clearance + .1), z: o.z + z * (o.halfD + clearance + .1) })
        }
      }
    }
  }

  return function route(target: Pt): Pt[] | undefined {
    if (!junctions.length || !clear(target, target)) return undefined
    const starts = [...junctions].sort((a, b) => distance(a, target) - distance(b, target))
    if (clear(starts[0]!, target)) {
      // A gate exactly on the junction needs no zero-length mesh segment.
      return distance(starts[0]!, target) < .01 ? [target] : [starts[0]!, target]
    }
    if (!corners.length) findCorners()
    // A* from the viewpoint. Only test visibility of edges worth relaxing.
    const pending = new Set([...starts, ...corners])
    const best = new Map<Pt, number>([[target, 0]])
    const estimate = new Map<Pt, number>()
    const next = new Map<Pt, Pt>()
    let here: Pt | undefined = target
    while (here) {
      if (junctions.includes(here)) {
        const line = [here]
        while (here !== target) {
          here = next.get(here)!
          line.push(here)
        }
        return line
      }
      const cost = best.get(here)!
      let lowest = Infinity
      let pick: Pt | undefined
      for (const p of pending) {
        const length = cost + distance(p, here)
        if (length < (best.get(p) ?? Infinity) && clear(here, p)) {
          best.set(p, length)
          next.set(p, here)
          estimate.set(p, length + Math.min(...starts.map(j => distance(j, p))))
        }
        const score = estimate.get(p) ?? Infinity
        if (score < lowest) {
          pick = p
          lowest = score
        }
      }
      if (pick) pending.delete(pick)
      here = pick
    }
    return undefined
  }
}

/** The closest point on the finite stretch of path between a and b. */
export function projectToSegment(p: Pt, a: Pt, b: Pt): Pt {
  const dx = b.x - a.x, dz = b.z - a.z
  const t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)
  if (t <= 0) return a
  if (t >= 1) return b
  return { x: a.x + t * dx, z: a.z + t * dz }
}
