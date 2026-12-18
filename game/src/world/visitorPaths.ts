/** Optional links between the walks to the animal homes. Entrance, payment
 * and egg collection stay on their own paths. A dead end is still a walk
 * for the keeper, but can never be a shortcut between two visitors' stops. */
import { feel } from '@tuning/index'
import {
  barnPath, decorationObstacles, eggStallObstacles, staticObstacles, type FarmPlan, type Pt,
} from './layout'
import { crosses, distance, projectToSegment } from './layoutGeometry'

interface Vertex {
  point: Pt
  links: Map<Vertex, boolean>
}

interface Stretch {
  a: Pt
  b: Pt
  custom: boolean
  vertices: Set<Vertex>
}

type Shortcut = (from: Pt, to: Pt) => Pt[] | undefined
const networks = new WeakMap<FarmPlan, Shortcut>()

/** Build the intersections once per edited plan, shared by all parties. */
export function visitorShortcuts(plan: FarmPlan): Shortcut | undefined {
  if (!plan.layout?.paths.length) return
  const saved = networks.get(plan)
  if (saved) return saved
  const vertices = new Map<string, Vertex>()
  const vertex = (point: Pt) => {
    const key = Math.round(point.x * 1000) + ',' + Math.round(point.z * 1000)
    const known = vertices.get(key)
    if (known) return known
    const node: Vertex = { point, links: new Map() }
    vertices.set(key, node)
    return node
  }
  const lines: Stretch[] = []
  const add = (a: Pt, b: Pt, custom: boolean) => {
    if (distance(a, b) < .01) return
    const next: Stretch = { a, b, custom, vertices: new Set([vertex(a), vertex(b)]) }
    if (custom) for (const line of lines) intersect(line, next, vertex)
    lines.push(next)
  }
  for (const path of [plan.paths[0]!.slice(2), barnPath, ...plan.homePaths.values()]) {
    for (let i = 1; i < path.length; i++) add(path[i - 1]!, path[i]!, false)
  }
  // The keeper may draw a path right against a rail. A party walking
  // two abreast needs enough room there for both lanes plus shoulders.
  const obstacles = [
    ...staticObstacles(plan), ...eggStallObstacles(),
    { ...feel.radio.at, r: feel.radio.obstacleRadiusM },
    ...plan.items.flatMap(item => decorationObstacles(item.itemId, item, item.rot)),
  ]
  const clearance = feel.visitors.pathOffsetM + feel.movement.visitorRadiusM
  for (const { from, to } of plan.layout.paths) {
    if (!obstacles.some(o => crosses(from, to, o, clearance))) add(from, to, true)
  }

  for (const line of lines) {
    const ordered = [...line.vertices].sort((u, v) => distance(line.a, u.point) - distance(line.a, v.point))
    for (let i = 1; i < ordered.length; i++) {
      const a = ordered[i - 1]!, b = ordered[i]!
      if (a.links.has(b)) continue
      a.links.set(b, line.custom)
      b.links.set(a, line.custom)
    }
  }
  const shortcut: Shortcut = (a, b) => shortestWalk(vertex(a), vertex(b))
  networks.set(plan, shortcut)
  return shortcut
}

/** Split both walks where they meet, including a T junction or a stretch
 * laid along the same line. A centimetre accommodates rounded save data. */
function intersect(first: Stretch, second: Stretch, vertex: (p: Pt) => Vertex): void {
  const join = (p: Pt) => {
    const node = vertex(p)
    first.vertices.add(node)
    second.vertices.add(node)
  }
  const { a, b } = first
  const { a: c, b: d } = second
  let end = false
  for (const [point, line] of [[a, second], [b, second], [c, first], [d, first]] as const) {
    if (distance(point, projectToSegment(point, line.a, line.b)) < .01) {
      join(point)
      end = true
    }
  }
  if (end) return
  const x = b.x - a.x, z = b.z - a.z, dx = d.x - c.x, dz = d.z - c.z
  const det = x * dz - z * dx
  if (Math.abs(det) < 1e-8) return
  const t = ((c.x - a.x) * dz - (c.z - a.z) * dx) / det
  const u = ((c.x - a.x) * z - (c.z - a.z) * x) / det
  if (t > 0 && t < 1 && u > 0 && u < 1) join({ x: a.x + x * t, z: a.z + z * t })
}

/** A* along the gravel edges. Return only walks using a player section,
 * leaving the normal route and its original stop order intact otherwise. */
function shortestWalk(start: Vertex, goal: Vertex): Pt[] | undefined {
  const cost = new Map([[start, 0]])
  const pending = new Map([[start, 0]])
  const previous = new Map<Vertex, Vertex>()
  while (pending.size) {
    let score = Infinity
    let next: Vertex | undefined
    for (const [node, estimate] of pending) {
      if (estimate >= score) continue
      score = estimate
      next = node
    }
    if (!next) break
    if (next === goal) {
      const walk = [goal.point]
      let custom = false
      for (let here = goal; here !== start;) {
        const last = previous.get(here)!
        if (here.links.get(last)) custom = true
        walk.push(last.point)
        here = last
      }
      return custom ? walk.reverse() : undefined
    }
    pending.delete(next)
    for (const node of next.links.keys()) {
      const length = cost.get(next)! + distance(next.point, node.point)
      if (length >= (cost.get(node) ?? Infinity)) continue
      cost.set(node, length)
      pending.set(node, length + distance(node.point, goal.point))
      previous.set(node, next)
    }
  }
  return undefined
}
