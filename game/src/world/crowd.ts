/**
 * Animals keeping apart (N-83). Pure maths, no three.js, so it is tested
 * headlessly.
 *
 * Animals are never hard obstacles to anyone. Each frame, after everyone has
 * stepped, `relaxCrowd` eases overlapping animals apart, splitting the push by
 * how readily each gives way (the one walking to the trough barely moves; the
 * one standing about steps aside), and then makes room for the keeper, who
 * never gives way at all. Scenery comes last, so no push ever leaves an animal
 * inside a fence or a prop. Steering already goes round other animals (they
 * are `soft` bodies in `stepToward`); this is what guarantees they never end
 * up inside one another, without ever stopping a walk.
 */

import type { ObstacleCircle, Pt } from './layout'
import { resolveCollisions } from './steering'

export interface CrowdMember {
  pos: Pt
  /** Its body against other bodies (metres). */
  r: number
  /** Its body against fences and props, which may be smaller. */
  sceneryR: number
  /** How readily it gives way to another animal: 0 never, 1 fully. */
  give: number
  /** Fences and props it must stay out of, already without its own goal's. */
  scenery: readonly ObstacleCircle[]
  /** False for the animal being petted, which stands where it was put. */
  yieldsToKeeper: boolean
  /** Keeps it in its pen: a push never takes it out through the gate. */
  bounds: (p: Pt) => Pt
}

export interface CrowdKeeper {
  pos: Pt
  r: number
  /** How the keeper is moving (metres a second), to step out of the way, not ahead. */
  vel: Pt
}

export interface CrowdConfig {
  yieldMarginM: number
  yieldSpeedMps: number
  yieldSideways: number
}

/** Ease a pen's animals apart and out of the keeper's way. Moves `pos` of each member. */
export function relaxCrowd(members: readonly CrowdMember[], keeper: CrowdKeeper | null, dt: number, cfg: CrowdConfig): void {
  for (let pass = 0; pass < 2; pass++) separatePairs(members)
  for (const m of members) {
    const from = { ...m.pos }
    if (keeper && m.yieldsToKeeper) makeWay(m, keeper, dt, cfg)
    m.pos = m.bounds(resolveCollisions(m.pos, m.scenery, m.sceneryR))
    // Pressed against a fence by the keeper: go round the keeper instead.
    if (keeper && m.yieldsToKeeper) {
      slideRound(m, keeper)
      notTooFar(m, from, (cfg.yieldSpeedMps + Math.hypot(keeper.vel.x, keeper.vel.z)) * dt)
    }
  }
}

function separatePairs(members: readonly CrowdMember[]): void {
  for (let i = 0; i < members.length; i++) {
    const a = members[i]!
    for (let j = i + 1; j < members.length; j++) {
      const b = members[j]!
      const give = a.give + b.give
      if (give <= 0) continue
      let dx = b.pos.x - a.pos.x
      let dz = b.pos.z - a.pos.z
      let d = Math.hypot(dx, dz)
      const overlap = a.r + b.r - d
      if (overlap <= 0) continue
      if (d < 1e-6) {
        // Exactly on top of each other: part them along a direction of their own.
        const ang = (i * 7 + j * 3) * 2.399963
        dx = Math.cos(ang)
        dz = Math.sin(ang)
        d = 1
      }
      const nx = dx / d
      const nz = dz / d
      const ka = (overlap * a.give) / give
      const kb = (overlap * b.give) / give
      a.pos = { x: a.pos.x - nx * ka, z: a.pos.z - nz * ka }
      b.pos = { x: b.pos.x + nx * kb, z: b.pos.z + nz * kb }
    }
  }
}

/**
 * The way out of the keeper's path: straight away from the keeper, or, in
 * front of a keeper who is walking, mostly to the side the animal is already
 * on, so it steps out of the path instead of being pushed along ahead of it.
 */
function awayFrom(m: CrowdMember, keeper: CrowdKeeper, cfg: CrowdConfig): Pt {
  let nx = m.pos.x - keeper.pos.x
  let nz = m.pos.z - keeper.pos.z
  const d = Math.hypot(nx, nz)
  if (d < 1e-6) {
    nx = 1
    nz = 0
  } else {
    nx /= d
    nz /= d
  }
  const speed = Math.hypot(keeper.vel.x, keeper.vel.z)
  if (speed > 0.2) {
    const vx = keeper.vel.x / speed
    const vz = keeper.vel.z / speed
    const ahead = nx * vx + nz * vz
    if (ahead > 0) {
      // The side of the keeper's path it is on (any side, if dead ahead).
      const across = nx * -vz + nz * vx
      const sx = across >= 0 ? -vz : vz
      const sz = across >= 0 ? vx : -vx
      const s = cfg.yieldSideways * ahead
      nx = nx * (1 - s) + sx * s
      nz = nz * (1 - s) + sz * s
      const n = Math.hypot(nx, nz) || 1
      nx /= n
      nz /= n
    }
  }
  return { x: nx, z: nz }
}

function makeWay(m: CrowdMember, keeper: CrowdKeeper, dt: number, cfg: CrowdConfig): void {
  const want = m.r + keeper.r
  const d = Math.hypot(m.pos.x - keeper.pos.x, m.pos.z - keeper.pos.z)
  if (d >= want + cfg.yieldMarginM) return
  const n = awayFrom(m, keeper, cfg)
  if (d < want) {
    // Touching: out at once, along the way out, until just touching.
    let p = { x: m.pos.x + n.x * (want - d), z: m.pos.z + n.z * (want - d) }
    for (let i = 0; i < 3; i++) {
      const e = Math.hypot(p.x - keeper.pos.x, p.z - keeper.pos.z)
      if (e >= want - 1e-4) break
      p = { x: p.x + n.x * (want - e), z: p.z + n.z * (want - e) }
    }
    m.pos = p
  } else {
    // Near: drift clear at an easy pace, before anyone touches.
    const step = Math.min(cfg.yieldSpeedMps * dt, want + cfg.yieldMarginM - d)
    m.pos = { x: m.pos.x + n.x * step, z: m.pos.z + n.z * step }
  }
}

/**
 * Still inside the keeper after the fences had their say: it is pinned
 * between the keeper and a fence or a prop. Try places round the keeper,
 * nearest first, for one where it fits.
 */
function slideRound(m: CrowdMember, keeper: CrowdKeeper): void {
  const want = m.r + keeper.r
  const dx = m.pos.x - keeper.pos.x
  const dz = m.pos.z - keeper.pos.z
  if (Math.hypot(dx, dz) >= want * 0.97) return
  const base = Math.atan2(dx, dz)
  for (let k = 1; k <= 6; k++) {
    for (const sign of [1, -1]) {
      const a = base + sign * k * 0.45
      const c = { x: keeper.pos.x + Math.sin(a) * want, z: keeper.pos.z + Math.cos(a) * want }
      const p = m.bounds(resolveCollisions(c, m.scenery, m.sceneryR))
      if (Math.hypot(p.x - keeper.pos.x, p.z - keeper.pos.z) >= want * 0.97) {
        m.pos = p
        return
      }
    }
  }
}

/**
 * Making way for the keeper moves an animal no further in a frame than it
 * walks aside plus the keeper's own step: one pinned against a fence slips
 * round the keeper over a few frames rather than jumping there.
 */
function notTooFar(m: CrowdMember, from: Pt, most: number): void {
  const gx = m.pos.x - from.x
  const gz = m.pos.z - from.z
  const g = Math.hypot(gx, gz)
  if (g <= most) return
  m.pos = m.bounds(resolveCollisions({ x: from.x + (gx / g) * most, z: from.z + (gz / g) * most }, m.scenery, m.sceneryR))
}
