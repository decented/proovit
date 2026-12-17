/**
 * Handling — how each kind of piece moves in the hand and settles when set down.
 *
 * A small layer ON TOP of a piece's resting pose. It only ever adds secondary
 * motion: a rotation, a squash, the water's surface. It never touches where the
 * pointer put the piece, and it always finishes in exactly the resting pose
 * (position, rotation, scale) that reduced motion reaches at once.
 *
 *   carry   a pendulum whose tilt lags the pointer's acceleration (hand-rolled
 *           spring, sub-stepped so it is stable at any frame time), plus a
 *           carry pose that comes on after the pickup (the carrot dangles).
 *   release the pose and swing fade out over the existing snap tween.
 *   settle  after the snap arrives: a squash and/or a damped rock about the
 *           contact point, as closed-form damped oscillations (stable at any
 *           dt, exactly zero at the end).
 *
 * The numbers all live in `feel.handling`. Nothing here knows about the maths
 * or about right and wrong: every landing of a class is the same landing.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import { CARROT_YAW, WATER_CHILD } from './pieceArt'

export type HandlingClass = 'root' | 'shell' | 'water' | 'scoop' | 'grain' | 'straw'

export interface ClassTuning {
  poseDeg: number
  swingMaxDeg: number
  swingHz: number
  swingDamping: number
  swingGain: number
  squash: number
  squashHz: number
  squashTauMs: number
  rockDeg: number
  rockHz: number
  rockTauMs: number
  rockAxisDeg: number
  rockPivot: number
  settleMs: number
  sloshMaxDeg?: number
  sloshHz?: number
  sloshDamping?: number
  sloshGain?: number
  sloshLandDeg?: number
  sloshLandHz?: number
  sloshLandTauMs?: number
  sloshAxisDeg?: number
}

const CLASS_OF: Record<string, HandlingClass> = {
  'carrot-piece': 'root',
  egg: 'shell',
  scoop: 'scoop',
  'grain-handful': 'grain',
  'water-scoop': 'water',
  jug: 'water',
  'straw-bundle': 'straw',
  'bedding-bale': 'straw',
  bale: 'straw',
}

/** The landing cue each class fires instead of the generic `stage.place`. */
const CUE_OF: Record<HandlingClass, string> = {
  root: 'stage.place.root',
  shell: 'stage.place.shell',
  water: 'stage.place.water',
  scoop: 'stage.place.metal',
  grain: 'stage.place.soft',
  straw: 'stage.place.soft',
}

/** Every landing cue id this module can fire (each needs a patch and a caption). */
export const LANDING_CUES: readonly string[] = [...new Set(Object.values(CUE_OF))]

/** The handling class of an item kind. Token and unknown kinds have none: they keep today's plain motion. */
export function handlingClassFor(kind: string | undefined): HandlingClass | null {
  return kind !== undefined ? (CLASS_OF[kind] ?? null) : null
}

export function landingCueFor(cls: HandlingClass | null): string {
  return cls ? CUE_OF[cls] : 'stage.place'
}

export function tuningFor(cls: HandlingClass): ClassTuning {
  return feel.handling.classes[cls] as ClassTuning
}

const RAD = Math.PI / 180
const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)
const SUBSTEP = 1 / 240
const MAX_SUBSTEPS = 24
const SPRING_EPS = 2e-4
/** A pointer that moves less than this (metres on the carry plane) in a frame is still. */
const STILL_M = 0.0005
/** A hand that has been still this long starts to let the swing die away. */
const IDLE_GRACE_MS = 80

const qa = new THREE.Quaternion()
const qb = new THREE.Quaternion()
const va = new THREE.Vector3()
const vb = new THREE.Vector3()
const vc = new THREE.Vector3()
const vs = new THREE.Vector3()

/** sin(2*pi*hz*u) * exp(-u/tau), scaled so its first peak is exactly 1. Starts at 0 (continuous with arrival). */
const normCache = new Map<string, number>()
export function dampedPulse(u: number, hz: number, tau: number): number {
  if (hz <= 0 || tau <= 0) return 0
  const key = hz + ':' + tau
  let norm = normCache.get(key)
  if (norm === undefined) {
    const w = 2 * Math.PI * hz
    const peakAt = Math.atan(w * tau) / w
    norm = 1 / (Math.sin(w * peakAt) * Math.exp(-peakAt / tau))
    normCache.set(key, norm)
  }
  return norm * Math.sin(2 * Math.PI * hz * u) * Math.exp(-u / tau)
}

/** How much of the swing is left after a hand has been still for `idleMs`: all of it, then none by `settleMaxMs`. */
function idleEnvelope(idleMs: number): number {
  const total = feel.handling.settleMaxMs
  if (idleMs <= IDLE_GRACE_MS) return 1
  if (idleMs >= total) return 0
  const k = (idleMs - IDLE_GRACE_MS) / (total - IDLE_GRACE_MS)
  return 1 - k * k * (3 - 2 * k)
}

/** 1 until the last fifth of the settle, then a smooth fall to exactly 0. */
function endWindow(t: number, total: number): number {
  const start = total * 0.8
  if (t <= start) return 1
  if (t >= total) return 0
  const k = (t - start) / (total - start)
  return 1 - k * k * (3 - 2 * k)
}

function axisQuat(deg: number, angle: number, out: THREE.Quaternion): THREE.Quaternion {
  va.set(Math.cos(deg * RAD), 0, Math.sin(deg * RAD))
  return out.setFromAxisAngle(va, angle)
}

/** The tilt of something hanging below a grip that has been pushed: its underside toward +x / +z. */
function tiltQuat(dx: number, dz: number, out: THREE.Quaternion): THREE.Quaternion {
  out.setFromAxisAngle(Z, dx)
  return out.premultiply(qb.setFromAxisAngle(X, -dz))
}

export type HandlingPhase = 'carry' | 'release' | 'settle'

export class Handling {
  readonly p: ClassTuning
  phase: HandlingPhase = 'carry'
  /** 0 to 1: how far the carry pose has come on. */
  blend = 0
  /** 1 while carried, falling to 0 over the snap. */
  fade = 1
  // Swing: displacement of the piece's underside (radians) and its rate.
  dx = 0
  dz = 0
  private wx = 0
  private wz = 0
  // Slosh: tilt of the water surface's normal toward +x / +z and its rate.
  private nx = 0
  private nz = 0
  private mx = 0
  private mz = 0
  private prev: THREE.Vector3 | null = null
  private vx = 0
  private vz = 0
  private t = 0
  /** How long the pointer has been still while carrying. */
  private idleMs = 0
  private retargeting: { from: THREE.Vector3; to: THREE.Vector3; fromScale: THREE.Vector3; toScale: THREE.Vector3; age: number; ms: number } | null = null
  private hasRest = false
  readonly rest = new THREE.Vector3()
  readonly restScale = new THREE.Vector3(1, 1, 1)
  private readonly minY: number
  private readonly water: THREE.Object3D | null
  private readonly poseAxis: THREE.Vector3 | null

  constructor(
    readonly cls: HandlingClass,
    readonly mesh: THREE.Mesh,
  ) {
    this.p = tuningFor(cls)
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    this.minY = mesh.geometry.boundingBox!.min.y
    this.water = cls === 'water' ? (mesh.getObjectByName(WATER_CHILD) ?? null) : null
    // The carrot is carried by its greens: lift the crown end, let the root hang.
    this.poseAxis =
      cls === 'root'
        ? new THREE.Vector3(-Math.sin(-CARROT_YAW), 0, Math.cos(-CARROT_YAW)).normalize()
        : null
  }

  /** True while any of it is moving (a carried piece held still and settled is a pose, not motion). */
  get live(): boolean {
    if (this.phase !== 'carry') return true
    return (
      this.blend < 1 ||
      Math.abs(this.dx) + Math.abs(this.dz) + Math.abs(this.wx) + Math.abs(this.wz) > 0 ||
      Math.abs(this.nx) + Math.abs(this.nz) + Math.abs(this.mx) + Math.abs(this.mz) > 0 ||
      Math.abs(this.vx) + Math.abs(this.vz) > 1e-3
    )
  }

  /** The swing, in degrees (beyond the carry pose). For tests and the dev gallery. */
  get swingDeg(): number {
    return Math.hypot(this.dx, this.dz) / RAD
  }

  get sloshDeg(): number {
    return Math.hypot(this.nx, this.nz) / RAD
  }

  /** One frame of carrying (and of the fade-out while the snap is under way). */
  stepCarry(dt: number, tweening: boolean): void {
    const p = this.p
    if (this.phase === 'carry') this.blend = Math.min(1, this.blend + (dt * 1000) / feel.handling.carryBlendMs)

    // The pointer's acceleration drives the swing. While a tween owns the
    // position (the lift, a bump) it says nothing about the hand, so ignore it.
    let ax = 0
    let az = 0
    let moved = tweening
    const pos = this.mesh.position
    if (this.phase === 'carry' && !tweening && dt > 0) {
      if (this.prev) {
        moved = Math.hypot(pos.x - this.prev.x, pos.z - this.prev.z) > STILL_M
        const k = 1 - Math.exp((-dt * 1000) / feel.handling.pointerSmoothMs)
        const rvx = moved ? (pos.x - this.prev.x) / dt : 0
        const rvz = moved ? (pos.z - this.prev.z) / dt : 0
        let nvx = this.vx + (rvx - this.vx) * k
        let nvz = this.vz + (rvz - this.vz) * k
        // A hand that has stopped has stopped: no endless tail on the velocity.
        if (Math.abs(nvx) + Math.abs(nvz) < 0.02) nvx = nvz = 0
        ax = (nvx - this.vx) / dt
        az = (nvz - this.vz) / dt
        this.vx = nvx
        this.vz = nvz
        const m = Math.hypot(ax, az)
        const cap = feel.handling.accelMax
        if (m > cap) {
          ax *= cap / m
          az *= cap / m
        }
      } else moved = true
      ;(this.prev ??= new THREE.Vector3()).copy(pos)
    } else {
      this.prev = null
      this.vx = 0
      this.vz = 0
    }

    const n = Math.max(1, Math.min(MAX_SUBSTEPS, Math.ceil(dt / SUBSTEP)))
    const h = dt / n
    const w = 2 * Math.PI * p.swingHz
    const z2 = 2 * p.swingDamping * w
    const max = p.swingMaxDeg * RAD
    const eqx = -p.swingGain * ax
    const eqz = -p.swingGain * az
    const slosh = this.water !== null
    const sw = 2 * Math.PI * (p.sloshHz ?? 1)
    const sz2 = 2 * (p.sloshDamping ?? 0.2) * sw
    const smax = (p.sloshMaxDeg ?? 0) * RAD
    const sgain = p.sloshGain ?? 0
    for (let i = 0; i < n; i++) {
      this.wx += (-w * w * (this.dx - eqx) - z2 * this.wx) * h
      this.wz += (-w * w * (this.dz - eqz) - z2 * this.wz) * h
      this.dx += this.wx * h
      this.dz += this.wz * h
      clampRadial(this, 'dx', 'dz', 'wx', 'wz', max)
      if (slosh) {
        this.mx += (-sw * sw * (this.nx - sgain * ax) - sz2 * this.mx) * h
        this.mz += (-sw * sw * (this.nz - sgain * az) - sz2 * this.mz) * h
        this.nx += this.mx * h
        this.nz += this.mz * h
        clampRadial(this, 'nx', 'nz', 'mx', 'mz', smax)
      }
    }
    // Nothing moves unless the hand did: once it has been still a moment, the
    // swing and the slosh ease away, and are gone within `settleMaxMs`.
    this.idleMs = moved ? 0 : this.idleMs + dt * 1000
    if (this.idleMs > IDLE_GRACE_MS) {
      const before = idleEnvelope(this.idleMs - dt * 1000)
      const k = before > 1e-6 ? idleEnvelope(this.idleMs) / before : 0
      this.dx *= k
      this.dz *= k
      this.wx *= k
      this.wz *= k
      this.nx *= k
      this.nz *= k
      this.mx *= k
      this.mz *= k
    }
    // At rest means exactly at rest: no endless tiny shimmer.
    if (ax === 0 && az === 0) {
      if (Math.abs(this.dx) + Math.abs(this.dz) < SPRING_EPS && Math.abs(this.wx) + Math.abs(this.wz) < SPRING_EPS * 10) {
        this.dx = this.dz = this.wx = this.wz = 0
      }
      if (Math.abs(this.nx) + Math.abs(this.nz) < SPRING_EPS && Math.abs(this.mx) + Math.abs(this.mz) < SPRING_EPS * 10) {
        this.nx = this.nz = this.mx = this.mz = 0
      }
    }
    this.applyCarry()
  }

  private applyCarry(): void {
    const f = this.fade
    tiltQuat(this.dx * f, this.dz * f, qa)
    if (this.poseAxis && this.p.poseDeg > 0) {
      qa.multiply(qb.setFromAxisAngle(this.poseAxis, this.p.poseDeg * RAD * this.blend * f))
    }
    this.mesh.quaternion.copy(qa)
    if (this.water) {
      // The surface tilts so it is high at the trailing side: its normal leans
      // toward the push.
      this.water.quaternion.setFromAxisAngle(Z, -this.nx * f).premultiply(qb.setFromAxisAngle(X, this.nz * f))
    }
  }

  /** The piece has been let go: the pose and swing fade over the snap (`progress` 0 to 1). */
  release(progress: number): void {
    this.phase = 'release'
    this.fade = Math.min(this.fade, 1 - Math.min(1, Math.max(0, progress)))
    this.prev = null
    this.applyCarry()
  }

  /** The snap has arrived: start the settle. Everything is relative to `rest`. */
  beginSettle(rest: THREE.Vector3, restScale: THREE.Vector3): void {
    this.rest.copy(rest)
    this.restScale.copy(restScale)
    this.hasRest = true
    this.phase = 'settle'
    this.fade = 0
    this.dx = this.dz = this.wx = this.wz = 0
    this.nx = this.nz = this.mx = this.mz = 0
    this.t = 0
    this.applySettle()
  }

  /**
   * The place it is settling in has moved on (a neighbour was added and the
   * bowl re-laid its pieces): keep settling, with the rest pose gliding there.
   */
  retarget(to: THREE.Vector3, toScale: THREE.Vector3, ms: number): void {
    this.retargeting = { from: this.rest.clone(), to: to.clone(), fromScale: this.restScale.clone(), toScale: toScale.clone(), age: 0, ms }
  }

  /** Advance the settle by `ms`. Returns true when it has finished (and left the piece exactly at rest). */
  stepSettle(ms: number): boolean {
    this.t += ms
    const r = this.retargeting
    if (r) {
      r.age += ms
      const k = Math.min(1, r.age / r.ms)
      const e = 1 - Math.pow(1 - k, 3)
      this.rest.lerpVectors(r.from, r.to, e)
      this.restScale.lerpVectors(r.fromScale, r.toScale, e)
      if (k >= 1) {
        this.rest.copy(r.to)
        this.restScale.copy(r.toScale)
        this.retargeting = null
      }
    }
    if (this.t >= this.p.settleMs && !this.retargeting) {
      this.finish()
      return true
    }
    this.applySettle()
    return false
  }

  private applySettle(): void {
    const p = this.p
    const T = p.settleMs
    const u = this.t / 1000
    const win = endWindow(this.t, T)
    const sq = p.squash > 0 ? p.squash * dampedPulse(u, p.squashHz, p.squashTauMs / 1000) * win : 0
    const sy = 1 - sq
    const sxz = 1 + sq * 0.5
    const rock = p.rockDeg > 0 ? p.rockDeg * RAD * dampedPulse(u, p.rockHz, p.rockTauMs / 1000) * win : 0
    const q = axisQuat(p.rockAxisDeg, rock, qa)
    const R = this.restScale
    // Squash about the base, rock about the contact point: both in the rest
    // scale's own units, so the base stays planted.
    const pb = va.set(0, this.minY * R.y, 0)
    const pr = vb.set(0, this.minY * R.y * p.rockPivot, 0)
    vs.set(sxz, sy, sxz)
    vc.set(pb.x - vs.x * pb.x - pr.x, pb.y - vs.y * pb.y - pr.y, pb.z - vs.z * pb.z - pr.z).applyQuaternion(q)
    this.mesh.position.set(this.rest.x + pr.x + vc.x, this.rest.y + pr.y + vc.y, this.rest.z + pr.z + vc.z)
    this.mesh.quaternion.copy(q)
    this.mesh.scale.set(R.x * vs.x, R.y * vs.y, R.z * vs.z)
    if (this.water) {
      const land = (p.sloshLandDeg ?? 0) * RAD * dampedPulse(u, p.sloshLandHz ?? 0, (p.sloshLandTauMs ?? 1) / 1000) * win
      axisQuat(p.sloshAxisDeg ?? 90, land, this.water.quaternion)
    }
  }

  /** Canonical resting pose: no rotation, no squash, no tilted water. */
  finish(): void {
    this.mesh.quaternion.identity()
    this.water?.quaternion.identity()
    if (this.hasRest) {
      this.mesh.position.copy(this.rest)
      this.mesh.scale.copy(this.restScale)
    }
  }
}

function clampRadial(
  o: Handling,
  a: 'dx' | 'nx',
  b: 'dz' | 'nz',
  va_: 'wx' | 'mx',
  vb_: 'wz' | 'mz',
  max: number,
): void {
  const s = o as unknown as Record<string, number>
  const m = Math.hypot(s[a]!, s[b]!)
  if (!(m <= max)) {
    if (!Number.isFinite(m)) {
      s[a] = s[b] = s[va_] = s[vb_] = 0
      return
    }
    const nx = s[a]! / m
    const nz = s[b]! / m
    s[a] = nx * max
    s[b] = nz * max
    const out = s[va_]! * nx + s[vb_]! * nz
    if (out > 0) {
      s[va_] = s[va_]! - out * nx
      s[vb_] = s[vb_]! - out * nz
    }
  }
}
