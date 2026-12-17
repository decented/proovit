/**
 * Nav-free steering: point-to-point movement with obstacle-circle avoidance.
 * Pure math (no three.js) so it is headlessly unit-testable.
 */

import {
  brooderLayout,
  habitats,
  insideHabitat,
  inwardGatePoint,
  landmarks,
  outwardGatePoint,
  type HabitatLayout,
  type ObstacleCircle,
  type Pt,
} from './layout'

/** Every fenced pen a walk must go round or in by its gate, the brooder included. */
const pens: readonly HabitatLayout[] = [...habitats, brooderLayout]

export interface SteerResult {
  pos: Pt
  /** Heading actually moved along (radians, atan2(dx, dz) world yaw). */
  heading: number | null
  arrived: boolean
}

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

/** Shortest-path angle interpolation (radians). */
export function angleLerp(from: number, to: number, t: number): number {
  let d = (to - from) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return from + d * Math.min(1, Math.max(0, t))
}

/** Frame-rate-compensated smoothing factor for per-frame lerp constants. */
export function smoothingK(perFrameAt60: number, dt: number): number {
  return 1 - Math.pow(1 - perFrameAt60, dt * 60)
}

/** No moving bodies to steer round. */
const NO_BODIES: readonly ObstacleCircle[] = []

/**
 * Advance `pos` toward `target` at `speed` for `dt` seconds, deflecting
 * around obstacle circles. Deflection is a tangential slide: the avoidance
 * vector pushes perpendicular to the obstacle when the direct ray would
 * enter it within the look-ahead distance.
 */
export function stepToward(
  pos: Pt,
  target: Pt,
  speed: number,
  dt: number,
  obstacles: readonly ObstacleCircle[],
  arriveRadius: number,
  bodyRadius = 0.3,
  bodies: readonly ObstacleCircle[] = NO_BODIES,
  soft: readonly ObstacleCircle[] = NO_BODIES,
): SteerResult {
  const toTarget = { x: target.x - pos.x, z: target.z - pos.z }
  const d = Math.hypot(toTarget.x, toTarget.z)
  if (d <= arriveRadius) return { pos, heading: null, arrived: true }

  let dirX = toTarget.x / d
  let dirZ = toTarget.z / d
  const lookAhead = Math.min(d, 2.2)

  // Steer away from the most threatening obstacle ahead of us.
  let bestThreat = 0
  let avoidX = 0
  let avoidZ = 0
  let worst: ObstacleCircle | null = null
  const ahead: ObstacleCircle[] = []
  let walls = true
  const consider = (o: ObstacleCircle): void => {
    const ox = o.x - pos.x
    const oz = o.z - pos.z
    const along = ox * dirX + oz * dirZ // projection onto travel direction
    if (along <= 0 || along > lookAhead + o.r) return
    // Never avoid the obstacle we are deliberately walking up to.
    if (Math.hypot(target.x - o.x, target.z - o.z) < o.r + bodyRadius + 0.05) return
    if (walls) ahead.push(o)
    const lateral = ox * -dirZ + oz * dirX // signed perpendicular distance
    const clearance = o.r + bodyRadius + 0.2
    if (Math.abs(lateral) >= clearance) return
    const threat = (clearance - Math.abs(lateral)) / clearance / Math.max(0.5, along)
    if (threat > bestThreat) {
      bestThreat = threat
      worst = o
      const side = lateral >= 0 ? -1 : 1 // slide to whichever side we're already on
      avoidX = -dirZ * side
      avoidZ = dirX * side
    }
  }
  for (const o of obstacles) consider(o)
  for (const o of bodies) consider(o)
  // Soft bodies (animals) are steered round but never pushed against: they
  // make way themselves (see `relaxCrowd`), so they never make a wall.
  walls = false
  for (const o of soft) consider(o)
  // Circles too close together to pass between (a trough of two halves, a
  // row of animals eating) are one wall: go round the end of it nearest the
  // way ahead. Sliding off each circle in turn would pick a different side
  // for each and stall against the join.
  const round = worst ? roundTheWall(pos, dirX, dirZ, worst, ahead, bodyRadius) : null
  if (round !== null) {
    const c = Math.cos(round)
    const sn = Math.sin(round)
    const x = dirX * c - dirZ * sn
    const z = dirZ * c + dirX * sn
    dirX = x
    dirZ = z
  } else if (bestThreat > 0) {
    const w = Math.min(1.6, bestThreat * 2.4)
    dirX += avoidX * w
    dirZ += avoidZ * w
    const n = Math.hypot(dirX, dirZ) || 1
    dirX /= n
    dirZ /= n
  }

  const step = Math.min(speed * dt, d)
  let next = { x: pos.x + dirX * step, z: pos.z + dirZ * step }
  // People first, scenery last: whatever a body is pushed by, it never ends up
  // inside a fence or a wall because someone stood in the way.
  if (bodies.length) next = resolveCollisions(next, bodies, bodyRadius)
  next = resolveCollisions(next, obstacles, bodyRadius)
  return { pos: next, heading: Math.atan2(dirX, dirZ), arrived: false }
}

/** How far round the edge of a wall to aim past it (radians). */
const WALL_EDGE_MARGIN = 0.12
/** A wall whose nearer end is further round than this is a pocket: slide as usual. */
const WALL_MAX_TURN = 1.75

/**
 * The angles (from the way ahead, positive to the left) that a circle blocks
 * for a body of `bodyRadius`, seen from `pos`.
 */
function blockedArc(pos: Pt, dirX: number, dirZ: number, o: ObstacleCircle, bodyRadius: number): [number, number] {
  const ox = o.x - pos.x
  const oz = o.z - pos.z
  const along = ox * dirX + oz * dirZ
  const lateral = ox * -dirZ + oz * dirX
  const centre = Math.atan2(lateral, along)
  const d = Math.hypot(ox, oz)
  const reach = o.r + bodyRadius
  const half = d > reach ? Math.asin(reach / d) : Math.PI / 2
  return [centre - half, centre + half]
}

/**
 * When the worst circle ahead is one of several whose blocked arcs overlap,
 * the turn (radians, positive to the left) that clears the nearer end of the
 * lot; null when it stands alone, does not block the way ahead, or the way
 * round is too far round to be a way round.
 */
function roundTheWall(
  pos: Pt,
  dirX: number,
  dirZ: number,
  worst: ObstacleCircle,
  ahead: readonly ObstacleCircle[],
  bodyRadius: number,
): number | null {
  let [lo, hi] = blockedArc(pos, dirX, dirZ, worst, bodyRadius)
  const arcs = ahead.filter((o) => o !== worst).map((o) => blockedArc(pos, dirX, dirZ, o, bodyRadius))
  let joined = false
  for (let grew = true; grew; ) {
    grew = false
    for (const [a, b] of arcs) {
      if (a > hi || b < lo || (a >= lo && b <= hi)) continue
      lo = Math.min(lo, a)
      hi = Math.max(hi, b)
      grew = joined = true
    }
  }
  if (!joined || lo > 0 || hi < 0) return null
  const turn = -lo < hi ? lo - WALL_EDGE_MARGIN : hi + WALL_EDGE_MARGIN
  return Math.abs(turn) > WALL_MAX_TURN ? null : turn
}

/** Push a point out of any obstacle circle it has penetrated. */
export function resolveCollisions(
  p: Pt,
  obstacles: readonly ObstacleCircle[],
  bodyRadius = 0.3,
): Pt {
  let x = p.x
  let z = p.z
  // A corner between two circles takes a second look: pushed clear of one, a
  // body can land a hair inside the next.
  for (let pass = 0; pass < 3; pass++) {
    let moved = false
    for (const o of obstacles) {
      const dx = x - o.x
      const dz = z - o.z
      const minD = o.r + bodyRadius
      const d = Math.hypot(dx, dz)
      if (d < minD - 1e-4) {
        moved = true
        if (d < 1e-6) {
          x = o.x + minD
        } else {
          x = o.x + (dx / d) * minD
          z = o.z + (dz / d) * minD
        }
      }
    }
    if (!moved) break
  }
  return { x, z }
}

/** Move by a direct steering vector (keyboard/joystick), with collision. */
export function stepBy(
  pos: Pt,
  vx: number,
  vz: number,
  speed: number,
  dt: number,
  obstacles: readonly ObstacleCircle[],
  bodyRadius = 0.3,
  bodies: readonly ObstacleCircle[] = NO_BODIES,
): SteerResult {
  const mag = Math.hypot(vx, vz)
  if (mag < 1e-4) return { pos, heading: null, arrived: true }
  const nx = vx / Math.max(1, mag)
  const nz = vz / Math.max(1, mag)
  let next = { x: pos.x + nx * speed * dt, z: pos.z + nz * speed * dt }
  if (bodies.length) next = resolveCollisions(next, bodies, bodyRadius)
  next = resolveCollisions(next, obstacles, bodyRadius)
  return { pos: next, heading: Math.atan2(nx, nz), arrived: false }
}

/**
 * The obstacles minus any that already enclose `target`. A walk whose goal is
 * somewhere a prop's circle covers (the seat of a bench, a petting spot beside
 * a rock) would otherwise be pushed back out for ever; those circles are not
 * solid for that walk. Returns the same array, untouched, in the usual case.
 */
export function withoutEnclosing(
  target: Pt,
  obstacles: readonly ObstacleCircle[],
  bodyRadius = 0.3,
): readonly ObstacleCircle[] {
  let any = false
  for (const o of obstacles) {
    if (Math.hypot(target.x - o.x, target.z - o.z) < o.r + bodyRadius) {
      any = true
      break
    }
  }
  if (!any) return obstacles
  return obstacles.filter((o) => Math.hypot(target.x - o.x, target.z - o.z) >= o.r + bodyRadius)
}

// ---------------------------------------------------------------------------
// People giving way to people
// ---------------------------------------------------------------------------

/** Someone to go round. `offPathOk`: a walker kept to a path may leave it to do so. */
export interface Body extends ObstacleCircle {
  offPathOk?: boolean
}

/** The strip of path a visitor stays on while making room for other visitors. */
export interface Corridor {
  a: Pt
  b: Pt
  /** How far either side of the a-b line the walker may drift. */
  half: number
}

export interface GiveWayConfig {
  /** Pinned this long (seconds): step aside for a moment. */
  stuckS: number
  sidestepS: number
  /** No nearer to the goal for this long: walk through for `ghostHoldS`. */
  ghostAfterS: number
  ghostHoldS: number
}

export interface GiveWayState {
  /** The goal this state belongs to; a new goal starts it afresh. */
  goal: Pt | null
  stuckS: number
  sidestepS: number
  side: 1 | -1
  bestDist: number
  sinceBestS: number
  ghostS: number
}

export function newGiveWayState(): GiveWayState {
  return { goal: null, stuckS: 0, sidestepS: 0, side: 1, bestDist: Infinity, sinceBestS: 0, ghostS: 0 }
}

/** A step of this much nearer the goal counts as getting somewhere. */
const GIVE_WAY_PROGRESS_M = 0.3

function nearOffPathBody(pos: Pt, bodies: readonly Body[]): boolean {
  for (const b of bodies) if (b.offPathOk && Math.hypot(b.x - pos.x, b.z - pos.z) < 3) return true
  return false
}

/** Where `p` is relative to the a-b line: across it (left positive), and along it from a. */
function frameOf(p: Pt, c: Corridor): { lat: number; along: number; len: number; nx: number; nz: number; ux: number; uz: number } | null {
  const dx = c.b.x - c.a.x
  const dz = c.b.z - c.a.z
  const len = Math.hypot(dx, dz)
  if (len < 0.05) return null
  const ux = dx / len
  const uz = dz / len
  const nx = -uz
  const nz = ux
  const px = p.x - c.a.x
  const pz = p.z - c.a.z
  return { lat: px * nx + pz * nz, along: px * ux + pz * uz, len, nx, nz, ux, uz }
}

/**
 * A step may not carry the walker further out than the corridor allows, nor
 * off either end of the leg (a junction is wider than the leg, but a sidestep has
 * no business going round the corner). One already out is left to walk back.
 */
function keepInCorridor(from: Pt, to: Pt, c: Corridor): Pt {
  const now = frameOf(from, c)
  const next = frameOf(to, c)
  if (!now || !next) return to
  let x = to.x
  let z = to.z
  const limit = Math.max(c.half, Math.abs(now.lat))
  if (Math.abs(next.lat) > limit && Math.abs(next.lat) > Math.abs(now.lat)) {
    const excess = next.lat - Math.sign(next.lat) * limit
    x -= next.nx * excess
    z -= next.nz * excess
  }
  const end = Math.max(next.len, now.along)
  const start = Math.min(0, now.along)
  if (next.along > end && next.along > now.along) {
    x -= next.ux * (next.along - end)
    z -= next.uz * (next.along - end)
  } else if (next.along < start && next.along < now.along) {
    x += next.ux * (start - next.along)
    z += next.uz * (start - next.along)
  }
  return { x, z }
}

/**
 * One step of a walker who goes round other people (the keeper, other
 * visitors) and carries on to where they were going.
 *
 * The ordinary tangential slide of `stepToward` does the going-round. This adds
 * the part that keeps it from ever ending badly: a body that is pinned (boxed
 * between two people, say) for `stuckS` steps to one side for `sidestepS`, then
 * resumes; one that still gets no nearer after `ghostAfterS` simply walks
 * through for a moment. Whoever is standing ON the goal does not hold the walker
 * up either where a stop is a stop (`queueOk`) or they are the keeper: touching
 * them counts as having arrived.
 *
 * `bodies` is everyone else (never the walker itself). Nothing here moves
 * anybody but the walker.
 */
export function stepGivingWay(
  pos: Pt,
  target: Pt,
  speed: number,
  dt: number,
  bodies: readonly Body[],
  arriveRadius: number,
  bodyRadius: number,
  st: GiveWayState,
  cfg: GiveWayConfig,
  corridor: Corridor | null = null,
  queueOk = false,
): SteerResult {
  if (!st.goal || Math.hypot(st.goal.x - target.x, st.goal.z - target.z) > 0.01) {
    st.goal = { x: target.x, z: target.z }
    st.stuckS = 0
    st.sidestepS = 0
    st.bestDist = Infinity
    st.sinceBestS = 0
    st.ghostS = 0
  }
  const d = dist(pos, target)
  if (d <= arriveRadius) return { pos, heading: null, arrived: true }
  for (const b of bodies) {
    // Only where a stop is a stop (a pen's viewpoint, the value box) or the one
    // in the way is the keeper: at a corner, cutting it short would cut the path.
    if (!queueOk && !b.offPathOk) continue
    const reach = b.r + bodyRadius
    if (
      Math.hypot(b.x - target.x, b.z - target.z) < reach + 0.05 &&
      Math.hypot(b.x - pos.x, b.z - pos.z) < reach + 0.12
    ) {
      return { pos, heading: null, arrived: true }
    }
  }
  if (st.bestDist === Infinity) st.bestDist = d

  let r: SteerResult
  if (st.ghostS > 0) {
    st.ghostS -= dt
    r = stepToward(pos, target, speed, dt, [], arriveRadius, bodyRadius)
  } else if (st.sidestepS > 0) {
    st.sidestepS -= dt
    // Half toward the goal, mostly across: out of the way, not away.
    const ux = (target.x - pos.x) / d
    const uz = (target.z - pos.z) / d
    const aim = {
      x: pos.x + (ux * 0.5 - uz * 0.87 * st.side) * 2,
      z: pos.z + (uz * 0.5 + ux * 0.87 * st.side) * 2,
    }
    r = stepToward(pos, aim, speed, dt, [], 0.001, bodyRadius, bodies)
  } else {
    r = stepToward(pos, target, speed, dt, [], arriveRadius, bodyRadius, bodies)
    const moved = dist(pos, r.pos)
    const wanted = Math.min(speed * dt, d)
    if (!r.arrived && moved < wanted * 0.2) {
      st.stuckS += dt
      if (st.stuckS > cfg.stuckS) {
        st.stuckS = 0
        st.sidestepS = cfg.sidestepS
        st.side = st.side === 1 ? -1 : 1
      }
    } else st.stuckS = 0
  }

  // Making room for another visitor never takes a walker off the gravel: it
  // may not drift further from the path's centre line than `corridor.half`.
  // (Going round the keeper may: that is somebody to step onto the grass for.)
  if (corridor && st.ghostS <= 0 && r.heading !== null && !nearOffPathBody(pos, bodies)) {
    r = { ...r, pos: keepInCorridor(pos, r.pos, corridor) }
  }

  if (dist(r.pos, target) < st.bestDist - GIVE_WAY_PROGRESS_M) {
    st.bestDist = dist(r.pos, target)
    st.sinceBestS = 0
  } else if (st.ghostS <= 0) {
    st.sinceBestS += dt
    if (st.sinceBestS > cfg.ghostAfterS) {
      st.ghostS = cfg.ghostHoldS
      st.sinceBestS = 0
    }
  }
  return r
}

/** Clamp a point to the square play area. */
export function clampToGround(p: Pt, half: number, margin = 1): Pt {
  return {
    x: Math.min(half - margin, Math.max(-half + margin, p.x)),
    z: Math.min(half - margin, Math.max(-half + margin, p.z)),
  }
}

/** Is this point clear of every obstacle circle, for a body of this radius? */
export function isStandable(p: Pt, obstacles: readonly ObstacleCircle[], bodyRadius = 0.3): boolean {
  for (const o of obstacles) {
    if (Math.hypot(p.x - o.x, p.z - o.z) < o.r + bodyRadius) return false
  }
  return true
}

/** Angular sweep for `standingSpotNear`: straight back first, then either side. */
function sweepAngles(): number[] {
  const out = [0]
  for (let deg = 15; deg <= 180; deg += 15) {
    out.push((deg * Math.PI) / 180, (-deg * Math.PI) / 180)
  }
  return out
}

/**
 * Somewhere to STAND when walking up to something: `stopDist` from `anchor`,
 * on the side the keeper is coming from, and clear of every obstacle circle.
 *
 * The straight-line point that `walkTo` used to pick is tried first — but a pen
 * gate's anchor sits ON the fence line, so approaching one along the fence put
 * the destination inside a fence circle. The keeper then pushed into the rails
 * for the whole of the stuck watchdog and gave up short, which is what "it gets
 * stuck on the fence and never gets there" was. When the direct point is
 * blocked, sweep the ring around the anchor (small deviations first, then wider,
 * then further out) for the nearest place a body actually fits.
 *
 * Candidates that would put the keeper on the far side of a fence it is not
 * already inside are rejected: the near side of the gate is the point.
 *
 * `maxDist` is the thing's interaction range: the sweep widens out to it in
 * small steps so the spot it settles on is still close enough for the
 * contextual button to fire. (The pond's basin is 4.5m across and its range
 * only 5.6m, so the usable band is narrow and worth stepping through.)
 */
export function standingSpotNear(
  from: Pt,
  anchor: Pt,
  stopDist: number,
  obstacles: readonly ObstacleCircle[],
  maxDist = stopDist,
  bodyRadius = 0.3,
): Pt {
  const d = dist(from, anchor)
  const back = d > 1e-3 ? Math.atan2(from.x - anchor.x, from.z - anchor.z) : 0
  // Which pens the keeper is already inside; a candidate must agree with that.
  const insideNow = pens.map((h) => insideHabitat(h, from, 0.2))
  const sideOk = (p: Pt): boolean =>
    pens.every((h, i) => insideHabitat(h, p, 0.2) === insideNow[i])

  const top = Math.max(maxDist, stopDist)
  const radii: number[] = []
  for (let i = 0; i <= 6; i++) radii.push(stopDist + ((top - stopDist) * i) / 6)
  // Beyond the interaction range is a last resort: standing near the thing and
  // not firing beats grinding against it and never arriving at all.
  radii.push(top * 1.35, top * 1.8)
  for (const r of radii) {
    for (const a of sweepAngles()) {
      const ang = back + a
      const p = { x: anchor.x + Math.sin(ang) * r, z: anchor.z + Math.cos(ang) * r }
      if (!isStandable(p, obstacles, bodyRadius)) continue
      if (!sideOk(p)) continue
      return p
    }
  }
  // Nothing fits anywhere on the ring (should not happen on this ground): fall
  // back to the old straight-line point, pushed out of whatever it landed in.
  const t = d > 1e-3 ? Math.max(0, (d - stopDist) / d) : 0
  return resolveCollisions(
    { x: from.x + (anchor.x - from.x) * t, z: from.z + (anchor.z - from.z) * t },
    obstacles,
    bodyRadius,
  )
}

// ---------------------------------------------------------------------------
// Waypoint routing (habitat-aware)
// ---------------------------------------------------------------------------

/** Body clearance kept around habitat fence rectangles when routing. */
const ROUTE_CLEARANCE = 0.8
/** Detour corners sit a little beyond the clearance so connecting legs clear it. */
const CORNER_EXTRA = 0.2
/** Endpoints must sit at least this far outside a pen for it to get a detour. */
const CLEARANCE_SLACK = 0.05
/** Recursion bound for chained detours (three habitats → stays shallow). */
const MAX_DETOUR_DEPTH = 6

interface Rect {
  x0: number
  x1: number
  z0: number
  z1: number
}

function habitatRect(h: HabitatLayout, margin: number): Rect {
  return {
    x0: h.center.x - h.halfW - margin,
    x1: h.center.x + h.halfW + margin,
    z0: h.center.z - h.halfD - margin,
    z1: h.center.z + h.halfD + margin,
  }
}

/**
 * Things big enough that walking into them has to be PLANNED around rather than
 * left to the local avoidance slide: the fenced pens, plus the buildings and the
 * expansion plot. A tangential slide copes with a tree; it does not cope with a
 * 6.8m barn, where the keeper crabs along the wall for the whole watchdog and
 * then gives up wherever it happens to be standing.
 *
 * A circle is planned around as its bounding square — the square's corners sit
 * at r·√2 from the centre, so a detour through one always clears the circle.
 */
interface Blocker {
  /** Half-extents from the centre, before clearance. */
  rect: Rect
  /** Non-null for a pen: gate legs are routed by `routeTo`, not detoured. */
  habitat: HabitatLayout | null
}

function blockers(): Blocker[] {
  const out: Blocker[] = pens.map((h) => ({ rect: habitatRect(h, 0), habitat: h }))
  const circle = (c: Pt, r: number): Blocker => ({
    rect: { x0: c.x - r, x1: c.x + r, z0: c.z - r, z1: c.z + r },
    habitat: null,
  })
  out.push(circle(landmarks.barn, 3.4))
  out.push(circle(landmarks.office, 2.1))
  out.push(circle(landmarks.expansionPlot, landmarks.expansionPlotRadius))
  return out
}

function inflate(r: Rect, margin: number): Rect {
  return { x0: r.x0 - margin, x1: r.x1 + margin, z0: r.z0 - margin, z1: r.z1 + margin }
}

function pointInRect(p: Pt, r: Rect): boolean {
  return p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1
}

/**
 * Axis-wise (Chebyshev) distance from a point to a rectangle — the largest
 * uniform inflation of the rect that still leaves the point outside it.
 * 0 when the point is on or inside the rect.
 */
function outsideDistToRect(p: Pt, r: Rect): number {
  const dx = Math.max(r.x0 - p.x, 0, p.x - r.x1)
  const dz = Math.max(r.z0 - p.z, 0, p.z - r.z1)
  return Math.max(dx, dz)
}

/** Liang–Barsky clip test: does the segment a→b overlap the rectangle? */
function segmentIntersectsRect(a: Pt, b: Pt, r: Rect): boolean {
  const dx = b.x - a.x
  const dz = b.z - a.z
  let t0 = 0
  let t1 = 1
  const edges: readonly (readonly [number, number])[] = [
    [-dx, a.x - r.x0],
    [dx, r.x1 - a.x],
    [-dz, a.z - r.z0],
    [dz, r.z1 - a.z],
  ]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false
      continue
    }
    const t = q / p
    if (p < 0) {
      if (t > t1) return false
      if (t > t0) t0 = t
    } else {
      if (t < t0) return false
      if (t < t1) t1 = t
    }
  }
  return true
}

/**
 * Waypoints from `a` to `b` (excluding `a`, ending with `b`) that keep clear
 * of every blocker rectangle neither endpoint is inside: when the straight
 * segment would cut one (inflated by body clearance), detour via its inflated
 * corner(s) — the classic one/two-corner rectangle detour — then recurse so a
 * detour leg cannot cut a different blocker.
 */
function routeSegment(a: Pt, b: Pt, depth: number): Pt[] {
  if (depth >= MAX_DETOUR_DEPTH) return [b]
  for (const blocker of blockers()) {
    const h = blocker.habitat
    if (h && (insideHabitat(h, a, 0.2) || insideHabitat(h, b, 0.2))) continue // gate legs, not detours
    // An endpoint may sit inside the standard clearance band (e.g. a tap
    // landing just outside a fence). Shrink this blocker's clearance to fit both
    // endpoints instead of skipping the detour — a straight leg through the
    // pen interior is exactly what pins the keeper against the fence.
    const solidRect = blocker.rect
    const clearance = Math.min(
      ROUTE_CLEARANCE,
      outsideDistToRect(a, solidRect) - CLEARANCE_SLACK,
      outsideDistToRect(b, solidRect) - CLEARANCE_SLACK,
    )
    if (clearance <= 0) continue // endpoint on the fence line — local avoidance copes
    const rect = inflate(solidRect, clearance)
    if (pointInRect(a, rect) || pointInRect(b, rect)) continue // defensive: shrunk band still covers an endpoint
    if (!segmentIntersectsRect(a, b, rect)) continue
    const c = inflate(solidRect, clearance + CORNER_EXTRA)
    const corners: readonly Pt[] = [
      { x: c.x0, z: c.z0 },
      { x: c.x1, z: c.z0 },
      { x: c.x1, z: c.z1 },
      { x: c.x0, z: c.z1 },
    ]
    let best: readonly Pt[] | null = null
    let bestLen = Infinity
    // One corner…
    for (const corner of corners) {
      if (segmentIntersectsRect(a, corner, rect) || segmentIntersectsRect(corner, b, rect)) continue
      const len = dist(a, corner) + dist(corner, b)
      if (len < bestLen) {
        bestLen = len
        best = [corner]
      }
    }
    // …or two adjacent corners along one side.
    if (!best) {
      for (let i = 0; i < 4; i++) {
        const c1 = corners[i]!
        const c2 = corners[(i + 1) % 4]!
        if (
          segmentIntersectsRect(a, c1, rect) ||
          segmentIntersectsRect(c1, c2, rect) ||
          segmentIntersectsRect(c2, b, rect)
        ) {
          continue
        }
        const len = dist(a, c1) + dist(c1, c2) + dist(c2, b)
        if (len < bestLen) {
          bestLen = len
          best = [c1, c2]
        }
      }
    }
    if (!best) continue // pathological — let local avoidance cope with this blocker
    const pts = [a, ...best, b]
    const out: Pt[] = []
    for (let i = 0; i < pts.length - 1; i++) {
      out.push(...routeSegment(pts[i]!, pts[i + 1]!, depth + 1))
    }
    return out
  }
  return [b]
}

/**
 * Plan waypoints for a keeper walk. Crossing a fence line still routes via
 * that habitat's gate gap (two-leg walk, architecture §world); every
 * open-ground leg additionally detours AROUND the fenced pens, the barn, the
 * office and the expansion plot — straight-line steering into any of those is
 * what used to pin the keeper until the stuck watchdog gave up short.
 */
export function routeTo(from: Pt, target: Pt): Pt[] {
  for (const h of pens) {
    const fromIn = insideHabitat(h, from, 0.2)
    const targetIn = insideHabitat(h, target, 0.2)
    if (fromIn === targetIn) continue
    const outward = outwardGatePoint(h, 1.0)
    const inward = inwardGatePoint(h, 1.0)
    return fromIn
      ? [inward, outward, ...routeTo(outward, target)]
      : [...routeTo(from, outward), inward, target]
  }
  return routeSegment(from, target, 0)
}
