/**
 * Pen fences and pen gates. A fence is made of posts, rails, pickets and wire
 * stood along the pen's edge and merged, so a whole pen is one draw call.
 */

import * as THREE from 'three'
import { createRng } from '@core/rng'
import type { FenceStyle, HabitatLayout, Pt } from '../layout'
import { mergeSculpts, sculptMesh, type Placed, type SculptData, type SculptDetail } from '../sculpt'
import fencePost from '../sculpt/data/fencePost.json'
import fenceRail from '../sculpt/data/fenceRail.json'
import penGate from '../sculpt/data/penGate.json'
import picket from '../sculpt/data/picket.json'
import picketPost from '../sculpt/data/picketPost.json'
import picketRail from '../sculpt/data/picketRail.json'
import wirePanel from '../sculpt/data/wirePanel.json'
import wirePost from '../sculpt/data/wirePost.json'
import wireRail from '../sculpt/data/wireRail.json'
import brooderBoard from '../sculpt/data/brooderBoard.json'
import brooderPost from '../sculpt/data/brooderPost.json'
import { grp } from './parts'

// ---------------------------------------------------------------------------
// Fences — three visibly distinct styles, merged per habitat
// ---------------------------------------------------------------------------

interface Style {
  post: unknown
  /** Distance between posts, as near as the side's length allows. */
  spacing: number
  rail: unknown
  railHeights: readonly number[]
}

const styles: Record<FenceStyle, Style> = {
  'post-rail': { post: fencePost, spacing: 2, rail: fenceRail, railHeights: [0.44, 0.8] },
  picket: { post: picketPost, spacing: 1.6, rail: picketRail, railHeights: [0.22, 0.54] },
  wire: { post: wirePost, spacing: 1.6, rail: wireRail, railHeights: [0.62] },
  // The brooder's low wall: two boards, edge to edge, too high for a chick.
  brooder: { post: brooderPost, spacing: 1.2, rail: brooderBoard, railHeights: [0.13, 0.32] },
}

/** Centre to centre of the pickets, and how tall they stand by a post and mid-bay. */
const PICKET = { spacing: 0.27, atPost: 0.76, midBay: 0.64, outwards: 0.034 }

/**
 * The line of the fence: from one side of the gate, round the pen, to the
 * other side of the gate. Each corner appears once, so it gets one post.
 */
function fenceLine(h: HabitatLayout): Pt[] {
  const { x, z } = h.center
  const corners: Pt[] = [
    { x: x - h.halfW, z: z - h.halfD },
    { x: x + h.halfW, z: z - h.halfD },
    { x: x + h.halfW, z: z + h.halfD },
    { x: x - h.halfW, z: z + h.halfD },
  ]
  for (let i = 0; i < 4; i++) {
    const a = corners[i]!
    const b = corners[(i + 1) % 4]!
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    const ux = (b.x - a.x) / length
    const uz = (b.z - a.z) / length
    const along = (h.gate.x - a.x) * ux + (h.gate.z - a.z) * uz
    const off = Math.abs((h.gate.x - a.x) * uz - (h.gate.z - a.z) * ux)
    if (off > 0.05 || along < 0 || along > length) continue
    const half = h.gateWidth / 2
    const rest = [1, 2, 3, 4].map((k) => corners[(i + k) % 4]!)
    return [
      { x: h.gate.x + ux * half, z: h.gate.z + uz * half },
      ...rest,
      { x: h.gate.x - ux * half, z: h.gate.z - uz * half },
    ]
  }
  return [...corners, corners[0]!] // no gate on this edge: fence it all round
}

const UP = new THREE.Vector3(0, 1, 0)

/** Lay a one-metre part from `a` to `b`, stretched to reach exactly. */
function spanning(a: THREE.Vector3, b: THREE.Vector3): THREE.Matrix4 {
  const along = b.clone().sub(a)
  const across = along.clone().cross(UP).normalize()
  const up = across.clone().cross(along).normalize()
  return new THREE.Matrix4().makeBasis(along, up, across).setPosition(a)
}

/** A gap left in a fence, its middle on the fence line (the mother hen's hatch). */
export interface FenceGap {
  at: Pt
  width: number
}

/** The whole fence for a habitat, as one mesh. */
export function buildHabitatFence(h: HabitatLayout, detail?: SculptDetail, gaps: readonly FenceGap[] = []): THREE.Group {
  const g = fenceAlong([fenceLine(h)], h, detail, gaps)
  g.name = `fence-${h.habitatId}`
  return g
}

/** The brooder's low wall, on every side but the one the hen house's fence walls. */
export function buildBrooderWall(h: HabitatLayout, lines: readonly Pt[][], detail?: SculptDetail): THREE.Group {
  const g = fenceAlong(lines, h, detail, [])
  g.name = `fence-${h.habitatId}`
  return g
}

/** Posts, rails and pickets along runs of fence, merged into one mesh. */
function fenceAlong(lines: readonly Pt[][], h: HabitatLayout, detail: SculptDetail | undefined, gaps: readonly FenceGap[]): THREE.Group {
  const style = styles[h.fenceStyle]
  const rng = createRng(h.habitatId, 'fence')
  const vary = (by: number): number => (rng.next() * 2 - 1) * by
  const parts: Placed[] = []
  const place = (data: unknown, at: THREE.Matrix4): void => {
    const coat = Math.floor(rng.next() * 4)
    parts.push({ data: data as SculptData, at, options: { coat, ...(detail && { detail }) } })
  }

  for (const line of lines) fenceRun(line, h, style, place, vary, gaps)
  const mesh = mergeSculpts(parts)
  return grp(0, 0, 0, mesh)
}

/** One run of fence: posts at even spacing, rails between, and any gap left open between two posts. */
function fenceRun(
  line: readonly Pt[],
  h: HabitatLayout,
  style: Style,
  place: (data: unknown, at: THREE.Matrix4) => void,
  vary: (by: number) => number,
  gaps: readonly FenceGap[],
): void {
  // Where every post stands, and how high each of its rails is pegged: the
  // rails on either side share that height, so they always meet at the post.
  const posts: { x: number; z: number; pegs: number[]; open?: boolean }[] = []
  const addPost = (x: number, z: number, open = false): void => {
    posts.push({ x, z, pegs: style.railHeights.map((y) => y + vary(0.018)), ...(open ? { open } : {}) })
  }
  addPost(line[0]!.x, line[0]!.z)
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!
    const b = line[i]!
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    if (length < 0.2) continue
    const ux = (b.x - a.x) / length
    const uz = (b.z - a.z) / length
    // A gap on this side: posts either side of it, and no rails across it.
    const gap = gaps.find((g) => {
      const along = (g.at.x - a.x) * ux + (g.at.z - a.z) * uz
      return Math.abs((g.at.x - a.x) * uz - (g.at.z - a.z) * ux) < 0.05 && along > 0 && along < length
    })
    const stops: { t: number; open?: boolean }[] = []
    const bays = Math.max(1, Math.round(length / style.spacing))
    for (let k = 1; k <= bays; k++) stops.push({ t: (length * k) / bays })
    if (gap) {
      const mid = (gap.at.x - a.x) * ux + (gap.at.z - a.z) * uz
      const lo = mid - gap.width / 2
      const hi = mid + gap.width / 2
      // Posts too close to the gap's own posts make way for them.
      const kept = stops.filter((s) => s.t < lo - 0.3 || s.t > hi + 0.3)
      kept.push({ t: lo }, { t: hi, open: true })
      kept.sort((p, q) => p.t - q.t)
      stops.splice(0, stops.length, ...kept)
    }
    for (const s of stops) addPost(a.x + ux * s.t, a.z + uz * s.t, s.open)
  }

  const turn = new THREE.Euler()
  const closed = line[0]!.x === line[line.length - 1]!.x && line[0]!.z === line[line.length - 1]!.z
  posts.forEach((p, i) => {
    if (closed && i === posts.length - 1) return
    // Gateposts are stouter and bolt upright: a gate hangs from one.
    const gatepost = !closed && (i === 0 || i === posts.length - 1)
    const wide = gatepost ? 1.12 : 1
    turn.set(gatepost ? 0 : vary(0.02), gatepost ? 0 : vary(0.09), gatepost ? 0 : vary(0.02))
    place(
      style.post,
      new THREE.Matrix4().compose(
        new THREE.Vector3(p.x, 0, p.z),
        new THREE.Quaternion().setFromEuler(turn),
        new THREE.Vector3(wide, gatepost ? 1.1 : 1 + vary(0.03), wide),
      ),
    )
  })

  for (let i = 1; i < posts.length; i++) {
    const a = posts[i - 1]!
    const b = posts[i]!
    if (b.open) continue // the gap: nothing across it
    const at = (p: typeof a, y: number): THREE.Vector3 => new THREE.Vector3(p.x, y, p.z)
    style.railHeights.forEach((_, r) => place(style.rail, spanning(at(a, a.pegs[r]!), at(b, b.pegs[r]!))))
    if (h.fenceStyle === 'wire') place(wirePanel, spanning(at(a, 0), at(b, 0)))
    if (h.fenceStyle === 'picket') addPickets(a, b, h, place, vary)
  }
}

/** One bay of pickets, dipping in the middle like washing on a line. */
function addPickets(
  a: Pt,
  b: Pt,
  h: HabitatLayout,
  place: (data: unknown, at: THREE.Matrix4) => void,
  vary: (by: number) => number,
): void {
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const count = Math.max(1, Math.round(length / PICKET.spacing) - 1)
  // Nailed to the side that faces the visitors.
  const nx = (b.z - a.z) / length
  const nz = -(b.x - a.x) / length
  const out = Math.sign(nx * (a.x - h.center.x) + nz * (a.z - h.center.z)) || 1
  const yaw = Math.atan2(nx, nz)
  for (let i = 0; i < count; i++) {
    const t = (i + 1) / (count + 1)
    const height = PICKET.atPost - (PICKET.atPost - PICKET.midBay) * Math.sin(t * Math.PI) + vary(0.012)
    place(
      picket,
      new THREE.Matrix4().compose(
        new THREE.Vector3(
          a.x + (b.x - a.x) * t + nx * out * PICKET.outwards,
          0.03,
          a.z + (b.z - a.z) * t + nz * out * PICKET.outwards,
        ),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, vary(0.025))),
        new THREE.Vector3(1, height, 1),
      ),
    )
  }
}

// ---------------------------------------------------------------------------
// Pen gates — the opening in the fence, made to look like a gate
// ---------------------------------------------------------------------------

/** The size the gate was modelled at; each pen's gate is stretched to fit its gap. */
const GATE = { width: 1.8, height: 1.05 }

/**
 * A braced farm gate, hinged at its origin and reaching out along local +X.
 * Rotating the returned group about Y swings it.
 *
 * Every pen has always had an opening in its fence, but nothing stood in it —
 * so the way in read as a hole where the builders ran out of rails. This is
 * deliberately unlike all three fence styles in both shape and colour: no
 * fence has a diagonal brace, and painted red against post-rail, wire and
 * picket alike it says "this is the way in, and it opens" at a glance. The
 * horseshoe is the same warm brass as the stage lever and the feed bell — on
 * this farm, that colour means a thing you work.
 *
 * Visual only. It is never a steering obstacle: `fenceObstacles` already
 * leaves the gate span clear so the keeper can walk through, and the leaf
 * always finishes opening before they reach it.
 */
export function buildPenGate(width: number, height: number): THREE.Group {
  const leaf = sculptMesh(penGate as unknown as SculptData)
  leaf.scale.set(width / GATE.width, height / GATE.height, 1)
  const g = grp(0, 0, 0, leaf)
  g.name = 'pen-gate'
  return g
}
