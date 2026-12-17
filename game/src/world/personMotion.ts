/**
 * How the people move. The same idea as the animals' motion (`sculpt/motion`):
 * each mode is a pose as a function of time, modes cross-fade, and `still`
 * (reduced motion) holds the same poses with no cycles running.
 *
 * Every bone rests unrotated. Arms are modelled a little away from the body,
 * so a relaxed pose brings them in (`HANG`). Negative x swings a limb forward.
 */
import * as THREE from 'three'
import { TAU, bump, ease, hash, type BonePose } from './sculpt/motion'

export type PersonMode = 'idle' | 'walk' | 'wave' | 'cheer' | 'point' | 'crouch' | 'sit'

export interface PersonBones {
  body: THREE.Object3D
  head: THREE.Object3D
  armL: THREE.Object3D
  armR: THREE.Object3D
  foreL: THREE.Object3D
  foreR: THREE.Object3D
  legL: THREE.Object3D
  legR: THREE.Object3D
  shinL: THREE.Object3D
  shinR: THREE.Object3D
}
export interface Lid { bone: THREE.Object3D; axis: THREE.Vector3 }

/** Arms are modelled halfway out; this brings them down to hang at ease. */
const HANG = 0.5

const { sin, cos, max, min, abs, PI } = Math

export class PersonMotion {
  /** Something is in the right hand: that arm stays bent and steady. */
  carrying = false
  private readonly w = new Map<PersonMode, number>([['idle', 1]])
  private mode: PersonMode = 'idle'
  private t = 0
  private since = 0
  private stride = 0
  private pace = 1
  private readonly rest: THREE.Vector3

  /**
   * @param strideM Ground covered by one full stride (both feet).
   * @param phase Seconds of head start, so a crowd never moves in step.
   */
  constructor(
    private readonly b: PersonBones,
    private readonly lids: readonly Lid[],
    private readonly strideM = 1,
    private readonly phase = 0,
  ) {
    this.rest = b.body.position.clone()
    this.update(0, 'idle', true)
  }

  /** @param speed Metres a second over the ground, while walking. */
  update(dt: number, mode: PersonMode, still = false, speed = 1.2): void {
    if (mode !== this.mode) {
      this.mode = mode
      this.since = 0
    }
    this.t += dt
    this.since += dt
    // Short legs take more steps, up to a point: a scurry, never a blur.
    const steps = speed / this.strideM
    this.pace = steps / (1 + steps * 0.2)
    this.stride += dt * this.pace
    if (!this.w.has(mode)) this.w.set(mode, 0)
    let sum = 0
    for (const [k, w] of this.w) {
      const next = w + ((k === mode ? 1 : 0) - w) * (1 - Math.exp(-dt * 9))
      this.w.set(k, next)
      sum += next
    }
    const out: BonePose = {}
    for (const [k, w] of this.w) {
      if (w / sum < 0.002) continue
      const p = this.pose(k, still)
      for (const key in p) out[key] = (out[key] ?? 0) + (p[key]! * w) / sum
    }
    this.apply(out)
  }

  private pose(mode: PersonMode, still: boolean): BonePose {
    const t = still ? 0 : this.t + this.phase
    const beat = Math.floor(t / 2.9)
    const u = (t / 2.9) % 1
    const r = hash(beat + this.phase)
    const breath = sin(t * TAU * 0.28)
    const base: BonePose = {
      blink: still ? 0 : max(bump(u, 0.4, 0.46), r > 0.75 ? bump(u, 0.5, 0.56) : 0),
      sq: breath * 0.008,
      armLx: 0.02, armRx: 0.02, armLz: HANG + breath * 0.012, armRz: -HANG - breath * 0.012,
      foreLx: -0.2, foreRx: -0.2,
    }
    if (mode === 'walk') return this.walk(base, still)

    // A slow look about, and the weight moving from one foot to the other.
    const look = still ? 0 : sin(t * 0.5) * 0.28 + sin(t * 0.21 + 1) * 0.2
    const sway = still ? 0 : sin(t * 0.62)
    const stand: BonePose = {
      ...base,
      headY: look, headX: sin(t * 0.7) * 0.04, headZ: sin(t * 0.37) * 0.06, bodyY: look * 0.14,
      hip: sway * 0.012, bodyZ: -sway * 0.022,
      armLx: 0.02 + sin(t * 0.9) * 0.03, armRx: 0.02 + sin(t * 0.9 + 1.3) * 0.03,
    }
    if (mode === 'wave') {
      const wag = still ? 0 : sin(t * 9)
      return { ...stand, headZ: 0.12, headY: 0.06, bodyZ: 0.03, armRx: -0.25, armRz: 1.35, foreRx: -0.1, foreRz: 0.5 + wag * 0.36 }
    }
    if (mode === 'point') {
      // One arm out towards whatever is so interesting, leaning in to see.
      const n = still ? 0.6 : 0.6 + 0.4 * sin(t * 3.2)
      return { ...stand, headY: 0.08, headX: 0.06, bodyX: 0.09, armRx: -1.4 - n * 0.06, armRz: -0.42, foreRx: -0.06 }
    }
    if (mode === 'crouch') {
      // Down on the heels beside a small animal: thighs forward, knees folded,
      // feet still under the hips, a lean forward to keep the balance (N-52).
      return { ...base, y: -0.17, bodyX: 0.32, headX: 0.22, headY: look * 0.3, headZ: 0,
        legLx: -1.3, legRx: -1.18, shinLx: 1.99, shinRx: 1.86, hip: 0 }
    }
    if (mode === 'sit') {
      // Sat on a bench: thighs along the seat, shins hanging, looking down at the lap.
      return { ...base, bodyX: 0, bodyZ: 0, hip: 0, headX: 0.24, headY: look * 0.3 - 0.06, headZ: -0.06,
        legLx: -1.5, legRx: -1.5, shinLx: 1.42, shinRx: 1.42 }
    }
    if (mode === 'cheer') {
      const c = still ? PI / 2 : this.since * TAU * 1.35
      const up = abs(sin(c))
      return {
        ...base, y: still ? 0 : up * 0.1, headX: -0.14, headZ: still ? 0 : sin(c) * 0.08,
        armLx: -0.25, armRx: -0.25, armLz: -1.2 - up * 0.3, armRz: 1.2 + up * 0.3, foreLz: -0.25, foreRz: 0.25, foreLx: -0.15, foreRx: -0.15,
        legLx: -(1 - up) * 0.16, legRx: -(1 - up) * 0.16, shinLx: (1 - up) * 0.32, shinRx: (1 - up) * 0.32,
      }
    }
    return stand
  }

  private walk(base: BonePose, still: boolean): BonePose {
    if (still) return base
    const c = this.stride * TAU
    const s = sin(c)
    const a = min(1.2, 0.7 + this.pace * 0.22) // a hurry swings wider and leans further
    // The knee folds only while that foot is travelling forward.
    const fold = (q: number): number => max(0, cos(q)) ** 1.2 * 0.95
    return {
      ...base,
      y: abs(s) * -0.012 + ease(abs(cos(c))) * 0.026,
      hip: cos(c) * 0.012, bodyZ: -cos(c) * 0.035, bodyY: s * 0.07, bodyX: 0.05 * a * a,
      headY: -s * 0.05, headX: -0.03 + cos(c * 2) * 0.03, headZ: cos(c) * 0.045,
      legLx: -s * 0.6 * a, legRx: s * 0.6 * a, shinLx: fold(c) * a + 0.06, shinRx: fold(c + PI) * a + 0.06,
      armLx: s * 0.6 * a, armRx: -s * 0.6 * a,
      foreLx: -0.5 * a + min(0, s) * 0.4, foreRx: -0.5 * a - max(0, s) * 0.4,
    }
  }

  private apply(p: BonePose): void {
    const b = this.b
    const v = (k: string): number => p[k] ?? 0
    const held = this.carrying
    b.body.position.set(this.rest.x + v('hip'), this.rest.y + v('y'), this.rest.z)
    b.body.rotation.set(v('bodyX'), v('bodyY'), v('bodyZ'))
    b.body.scale.set(1 - v('sq') * 0.4, 1 + v('sq'), 1 + v('sq') * 0.8)
    b.head.rotation.set(v('headX') - v('bodyX') * 0.6, v('headY'), v('headZ'))
    b.armL.rotation.set(v('armLx'), 0, v('armLz'))
    b.foreL.rotation.set(v('foreLx'), 0, v('foreLz'))
    b.armR.rotation.set(held ? v('armRx') * 0.25 - 0.1 : v('armRx'), 0, v('armRz'))
    b.foreR.rotation.set(held ? -0.95 + v('foreRx') * 0.1 : v('foreRx'), 0, held ? 0 : v('foreRz'))
    // The feet stay where they are when the body leans or turns above them.
    b.legL.rotation.set(v('legLx') - v('bodyX'), -v('bodyY') * 0.8, -v('bodyZ'))
    b.legR.rotation.set(v('legRx') - v('bodyX'), -v('bodyY') * 0.8, -v('bodyZ'))
    b.shinL.rotation.x = v('shinLx')
    b.shinR.rotation.x = v('shinRx')
    for (const l of this.lids) l.bone.quaternion.setFromAxisAngle(l.axis, v('blink') * 1.5)
  }
}
