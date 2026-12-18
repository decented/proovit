/**
 * The brood (progression slice 2): the brooder's chicks, drawn as one model
 * many times over in a single call, so ten chicks cost a slow tablet about
 * what one small prop does.
 *
 * The chicks are not animals in the farm's usual sense: no one of them is
 * named, petted or tapped. They potter about the straw, huddle under the lamp
 * (more when the brooder's jobs are still to do, N-53), gather round the
 * mother hen when she settles, come to the feeder to peck once fed, and
 * scatter with a peep after a job. While a job is open they stand still, so a
 * child counting them in the farm is never counting a moving crowd. Every one
 * is the same shape; only the tone of yellow differs a little. With reduced
 * motion they take the same places without walking there.
 */

import * as THREE from 'three'
import { createRng } from '@core/rng'
import type { Rng } from '@core/types'
import { feel } from '@tuning/index'
import { brooderLayout, brooderProps, henHatch, underLamp, type ObstacleCircle, type Pt } from './layout'
import { chickModel } from './models/animals'
import { sculptInstances } from './sculpt'
import { stepToward, withoutEnclosing } from './steering'

const B = feel.brooder
/** The most a brooder holds: the instanced mesh is made this big once. */
export const BROOD_MAX = 10

/** Where a chick may stand: inside the wall, clear of the lamp stand, feeder and drinker. */
const keepOut: readonly { x: number; z: number; r: number }[] = [
  { x: brooderProps.lamp.x, z: brooderProps.lamp.z, r: 0.32 },
  { x: brooderLayout.troughPos.x - 0.2, z: brooderLayout.troughPos.z, r: 0.28 },
  { x: brooderLayout.troughPos.x + 0.2, z: brooderLayout.troughPos.z, r: 0.28 },
  { x: brooderProps.drinker.x, z: brooderProps.drinker.z, r: 0.22 },
  // The foot of the mother hen's ramp: she comes down it, and no chick sits on it.
  { x: henHatch.brooderSide.x, z: henHatch.brooderSide.z, r: 0.45 },
]
const MARGIN = 0.32
/** A chick's body against the lamp stand, feeder and drinker: its centre stays out of their circles. */
const CHICK_BODY = 0

export function chickCanStand(p: Pt): boolean {
  const h = brooderLayout
  if (Math.abs(p.x - h.center.x) > h.halfW - MARGIN || Math.abs(p.z - h.center.z) > h.halfD - MARGIN) return false
  return keepOut.every((c) => Math.hypot(p.x - c.x, p.z - c.z) >= c.r)
}

/** A spot round `centre` at about `radius`, the `i`th of `n`, nudged until a chick can stand there. */
function ringSpot(centre: Pt, radius: number, i: number, n: number, rng: Rng): Pt {
  for (let tries = 0; tries < 12; tries++) {
    const a = (i / Math.max(1, n)) * Math.PI * 2 + rng.next() * 0.5 + tries * 0.7
    const r = radius * (0.55 + rng.next() * 0.45) * (1 + tries * 0.08)
    const p = { x: centre.x + Math.sin(a) * r, z: centre.z + Math.cos(a) * r }
    if (chickCanStand(p)) return p
  }
  return { ...centre }
}

function anywhere(rng: Rng): Pt {
  const h = brooderLayout
  for (let tries = 0; tries < 20; tries++) {
    const p = {
      x: h.center.x + (rng.next() * 2 - 1) * (h.halfW - MARGIN),
      z: h.center.z + (rng.next() * 2 - 1) * (h.halfD - MARGIN),
    }
    if (chickCanStand(p)) return p
  }
  return { ...underLamp }
}

type ChickMode = 'rest' | 'walk' | 'peck'

interface Chick {
  pos: Pt
  yaw: number
  target: Pt | null
  mode: ChickMode
  timer: number
  /** Each chick's own phase, so they hop and peck out of step. */
  phase: number
  speed: number
  /** What it does on reaching its target. */
  then?: ChickMode
}

export class ChickBrood {
  readonly mesh: THREE.InstancedMesh
  private chicks: Chick[] = []
  private readonly rng = createRng('brood', 'chicks')
  private spirits = 0
  private peepTimer = 3
  private scatterFor = 0
  private time = 0
  /** Where the mother hen is settled in the brooder, if she is. */
  private mother: Pt | null = null
  /** Whoever else is in the brooder (the keeper, the mother hen on her feet): chicks make room (N-83). */
  private bodies: readonly ObstacleCircle[] = []
  soundHook: ((patchId: string) => void) | null = null
  private readonly matrix = new THREE.Matrix4()
  private readonly quat = new THREE.Quaternion()
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ')
  private readonly v = new THREE.Vector3()
  private readonly one = new THREE.Vector3(1, 1, 1)

  // The model, its furniture and the chick simulation share a local frame.
  // Convert people going in, and positions coming out, at this boundary.
  constructor(private readonly offsetZ = 0, private readonly offsetX = 0) {
    this.mesh = sculptInstances(chickModel, BROOD_MAX)
    this.mesh.name = 'brood'
    this.mesh.castShadow = true
    this.mesh.count = 0
    // Every chick the same shape; only the tone of yellow differs a little.
    const tone = createRng('brood', 'tones')
    const c = new THREE.Color()
    for (let i = 0; i < BROOD_MAX; i++) {
      const k = 1 + (tone.next() * 2 - 1) * B.chickToneSpread
      this.mesh.setColorAt(i, c.setRGB(k, k, Math.min(1, k * (0.96 + tone.next() * 0.08))))
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
    this.mesh.position.set(this.offsetX, 0, this.offsetZ)
    // Room for the whole brooder, so culling never drops a chick in a corner.
    this.mesh.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(brooderLayout.center.x, 0.2, brooderLayout.center.z),
      Math.hypot(brooderLayout.halfW, brooderLayout.halfD) + 0.3,
    )
  }

  /** How many chicks live in the brooder (0 until they arrive). */
  get count(): number {
    return this.chicks.length
  }

  setCount(n: number): void {
    const want = Math.max(0, Math.min(BROOD_MAX, Math.floor(n)))
    while (this.chicks.length < want) {
      const i = this.chicks.length
      // They arrive huddled under the lamp.
      const pos = ringSpot(underLamp, B.huddleRadiusM, i, want, this.rng)
      this.chicks.push({
        pos, yaw: this.rng.next() * Math.PI * 2, target: null, mode: 'rest',
        timer: lerp(B.chickPauseSecondsRange, this.rng.next()), phase: this.rng.next() * Math.PI * 2,
        speed: B.chickWalkSpeed * (0.85 + this.rng.next() * 0.3),
      })
    }
    this.chicks.length = want
    this.mesh.count = want
    this.pose(true)
  }

  /** The brooder's mood, -1 waiting for its jobs to 1 all done (N-53). */
  setSpirits(spirits: number): void {
    this.spirits = spirits
  }

  /** The mother hen has settled at this spot under the lamp (null: she has not). */
  setMother(at: Pt | null): void {
    this.mother = at ? { x: at.x - this.offsetX, z: at.z - this.offsetZ } : null
  }

  /** Who else is in the brooder this frame; chicks step out of their way. */
  setBodies(bodies: readonly ObstacleCircle[]): void {
    this.bodies = this.offsetX || this.offsetZ
      ? bodies.map(b => ({ x: b.x - this.offsetX, z: b.z - this.offsetZ, r: b.r }))
      : bodies
  }

  /** Fed: every chick comes to the feeder for a peck. */
  feed(reducedMotion: boolean): void {
    this.chicks.forEach((c, i) => {
      const side = i % 2 === 0 ? 1 : -1
      const along = ((Math.floor(i / 2) + 0.5) / Math.ceil(this.chicks.length / 2) - 0.5) * 0.62
      const spot = { x: brooderLayout.troughPos.x + along, z: brooderLayout.troughPos.z + side * 0.26 }
      this.send(c, spot, 'peck', reducedMotion)
      c.timer = B.eatSeconds + this.rng.next()
    })
  }

  /** After a job: a little scatter, and a chorus of peeps. */
  scatter(reducedMotion: boolean): void {
    this.scatterFor = B.scatterSeconds
    for (const c of this.chicks) this.send(c, anywhere(this.rng), 'walk', reducedMotion, B.scatterSpeed)
    this.soundHook?.('chick-peep')
  }

  private send(c: Chick, to: Pt, then: ChickMode, reducedMotion: boolean, speed?: number): void {
    if (reducedMotion) {
      c.pos = { ...to }
      c.target = null
      c.mode = then === 'walk' ? 'rest' : then
      c.timer = lerp(B.chickPauseSecondsRange, this.rng.next())
      return
    }
    c.target = to
    c.mode = 'walk'
    if (speed) c.speed = speed
    c.then = then
  }

  /**
   * @param still A job is open: everyone stands where they are.
   * @param keeperNear The keeper is close enough to hear them peep.
   */
  update(dt: number, reducedMotion: boolean, still: boolean, keeperNear = true): void {
    if (this.chicks.length === 0) return
    this.time += dt
    this.scatterFor = Math.max(0, this.scatterFor - dt)
    if (!still && !reducedMotion) {
      for (const c of this.chicks) this.step(c, dt)
      this.separate()
      this.peepTimer -= dt
      if (this.peepTimer <= 0) {
        this.peepTimer = lerp(B.chickPeepIntervalSRange, this.rng.next())
        // Heard (and captioned) only with the keeper nearby, like a pen's huff.
        if (keeperNear) this.soundHook?.('chick-peep')
      }
    } else if (reducedMotion && !still) {
      // The calm version: the same places, taken without walking there.
      for (const c of this.chicks) {
        c.timer -= dt
        if (c.timer <= 0) {
          c.timer = lerp(B.chickPauseSecondsRange, this.rng.next()) * 3
          c.pos = this.nextSpot(this.chicks.indexOf(c))
        }
      }
    }
    this.pose(still || reducedMotion)
  }

  private step(c: Chick, dt: number): void {
    if (c.mode === 'walk' && c.target) {
      const dx = c.target.x - c.pos.x, dz = c.target.z - c.pos.z
      const d = Math.hypot(dx, dz)
      const move = c.speed * dt
      if (d <= move) {
        c.pos = { ...c.target }
        c.target = null
        const then = c.then ?? 'rest'
        c.mode = then === 'walk' ? 'rest' : then
        if (c.mode === 'rest') c.timer = lerp(B.chickPauseSecondsRange, this.rng.next())
        c.speed = B.chickWalkSpeed * (0.85 + this.rng.next() * 0.3)
      } else {
        // Round the lamp stand, feeder and drinker, not through them (N-83).
        const r = stepToward(c.pos, c.target, c.speed, dt, withoutEnclosing(c.target, keepOut, CHICK_BODY), 0, CHICK_BODY)
        c.pos = r.pos
        if (r.heading !== null) c.yaw = r.heading
      }
      return
    }
    c.timer -= dt
    if (c.timer > 0) return
    // Rest or peck over: off somewhere new.
    this.send(c, this.nextSpot(this.chicks.indexOf(c)), 'rest', false)
  }

  /** Where a chick goes next: under the lamp (more often when mopey), round the mother, or anywhere. */
  private nextSpot(i: number): Pt {
    const mopey = Math.max(0, -this.spirits)
    const huddle = B.huddleShare + (B.mopeyHuddleShare - B.huddleShare) * mopey
    if (this.mother && this.rng.next() < 0.7) return ringSpot(this.mother, B.huddleRadiusM, i, this.chicks.length, this.rng)
    if (this.scatterFor === 0 && this.rng.next() < huddle) return ringSpot(underLamp, B.huddleRadiusM, i, this.chicks.length, this.rng)
    return anywhere(this.rng)
  }

  /** Chicks never stand inside one another, nor inside anyone else. */
  private separate(): void {
    // Out from under the keeper's feet, or a hen walking by: the nearest way
    // out that is still somewhere a chick may stand.
    for (const b of this.bodies) {
      for (const c of this.chicks) {
        const dx = c.pos.x - b.x, dz = c.pos.z - b.z
        const d = Math.hypot(dx, dz)
        if (d >= b.r) continue
        const base = d > 1e-6 ? Math.atan2(dx, dz) : 0
        for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
          const p = { x: b.x + Math.sin(base + turn) * b.r, z: b.z + Math.cos(base + turn) * b.r }
          if (chickCanStand(p)) {
            c.pos = p
            break
          }
        }
      }
    }
    const min = 0.13
    for (let i = 0; i < this.chicks.length; i++) {
      for (let j = i + 1; j < this.chicks.length; j++) {
        const a = this.chicks[i]!.pos, b = this.chicks[j]!.pos
        const dx = b.x - a.x, dz = b.z - a.z
        const d = Math.hypot(dx, dz)
        if (d >= min || d < 1e-6) continue
        const push = (min - d) / 2
        const nx = dx / d, nz = dz / d
        const pa = { x: a.x - nx * push, z: a.z - nz * push }
        const pb = { x: b.x + nx * push, z: b.z + nz * push }
        if (chickCanStand(pa)) this.chicks[i]!.pos = pa
        if (chickCanStand(pb)) this.chicks[j]!.pos = pb
      }
    }
  }

  private pose(still: boolean): void {
    this.chicks.forEach((c, i) => {
      const t = this.time + c.phase
      const hop = !still && c.mode === 'walk' ? Math.abs(Math.sin(t * 14)) * 0.025 : 0
      const peck = !still && c.mode === 'peck' ? Math.max(0, Math.sin(t * 6)) ** 3 * 0.55 : 0
      const look = !still && c.mode === 'rest' ? Math.sin(t * 0.9) * 0.35 : 0
      this.euler.set(peck, c.yaw + look, 0)
      this.quat.setFromEuler(this.euler)
      this.v.set(c.pos.x, B.chickFeetY + hop, c.pos.z)
      this.mesh.setMatrixAt(i, this.matrix.compose(this.v, this.quat, this.one))
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }

  /** Where each chick stands in farm coordinates. */
  positions(): Pt[] {
    return this.chicks.map(({ pos }) => ({ x: pos.x + this.offsetX, z: pos.z + this.offsetZ }))
  }

  dispose(): void {
    this.mesh.removeFromParent()
    this.mesh.dispose()
  }
}

function lerp(range: readonly [number, number], t: number): number {
  return range[0] + (range[1] - range[0]) * t
}
