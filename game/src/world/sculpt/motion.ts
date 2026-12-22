/**
 * How sculpted animals move. A motion is a set of modes, each a pose as a
 * function of time; changing mode cross-fades, so nothing snaps. A pose is a
 * bag of named numbers that `apply` puts onto the bones.
 *
 * Each species subclasses `AnimalMotion` (or tunes `QuadMotion`). `still` is
 * reduced motion: the same poses, held, with no cycles running.
 */
import * as THREE from 'three'
import { feel } from '@tuning/index'
import type { SculptData, SculptRig } from './index'

export type AnimalMode = 'idle' | 'walk' | 'eat' | 'greet' | 'happy' | 'petted'

/**
 * Being petted (N-52): how far the animal leans into the hand (0..1), how
 * blissful it is (1 on its favourite spot: eyes fully shut), which side of it
 * the keeper is on (+1 its left, -1 its right) and where along the rail the
 * hand is (0 the head, 1 along the back).
 */
export interface PetPose { lean: number; bliss: number; side: number; along: number }

export type BonePose = Record<string, number>
/** What a payoff scene asks of an animal. Each species answers with its own whole body. */
export interface Drive {
  /** 0 looks ahead; the payoff's full dip puts the mouth in the bowl. */
  headPitch: number
  legSwing: number
  earFlick: number
  tailFlick: number
  tailLift: number
  roll: number
  /** 1 is at rest; less is sat down. */
  squash: number
  dy: number
}
export const TAU = Math.PI * 2
const { sin, cos, max, min, abs, PI } = Math
export const ease = (t: number) => t * t * (3 - 2 * t)
export const bump = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : sin(((t - a) / (b - a)) * PI))
/** Pseudo-random but steady: the same beat always gives the same twitch. */
export const hash = (n: number) => { const x = sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }

/** On the bench the child looks down from above, so an animal that is not eating looks up at them. */
const lookUp = (headPitch: number) => -.42 * max(0, 1 - max(0, headPitch) / .4)

const LEGS = ['FL', 'FR', 'BL', 'BR'] as const

export abstract class AnimalMotion {
  private readonly w: Record<AnimalMode, number> = { idle: 1, walk: 0, eat: 0, greet: 0, happy: 0, petted: 0 }
  /**
   * The pen's mood (N-53), -1 mopey to 1 cheerful, laid over every mode. A
   * pose like any other, so reduced motion keeps it and only drops the cycles.
   */
  spirits = 0
  /** Set while the animal is petted; read by the `petted` mode. */
  readonly pet: PetPose = { lean: 0, bliss: 0, side: 1, along: 0.5 }
  /** Seconds this animal has been alive, plus its own phase. */
  protected t = 0
  /** Seconds since the present mode began. */
  protected since = 0
  /** Distance-like clock for the walk cycle. */
  protected stride = 0
  protected mode: AnimalMode = 'idle'
  protected readonly root: THREE.Group
  protected readonly bone: Record<string, THREE.Bone>
  private readonly lids: { bone: THREE.Bone; axis: THREE.Vector3; shut: number }[]

  /** @param phase Seconds of head start, so a pen of animals never moves in step. */
  constructor(rig: SculptRig, data: SculptData, protected readonly phase = 0) {
    this.root = rig.root
    this.bone = rig.bone
    const lids = (data.extra.lids ?? []) as [string, [number, number, number], number?][]
    this.lids = lids.map(([name, axis, shut = 1.5]) => ({ bone: rig.bone[name]!, axis: new THREE.Vector3(...axis), shut }))
  }

  update(dt: number, mode: AnimalMode, still = false, speed = 1): void {
    if (mode !== this.mode) {
      this.mode = mode
      this.since = 0
    }
    this.t += dt
    this.since += dt
    this.stride += dt * speed
    const modes = Object.keys(this.w) as AnimalMode[]
    let sum = 0
    for (const k of modes) {
      const rate = k === 'happy' || mode === 'happy' ? 14 : 8
      this.w[k] += ((k === mode ? 1 : 0) - this.w[k]) * (1 - Math.exp(-dt * rate))
      sum += this.w[k]
    }
    const out: BonePose = {}
    for (const k of modes) {
      const w = this.w[k] / sum
      if (w < 0.002) continue
      const p = this.pose(k, still)
      for (const key in p) out[key] = (out[key] ?? 0) + p[key]! * w
    }
    // A petted animal has its own settled face: the pen's mood steps back.
    const s = this.spirits * (1 - this.w.petted / sum)
    if (Math.abs(s) > 0.002) this.mood(out, s, still)
    this.apply(out)
  }

  /** Lay the pen's mood over a finished pose: `s` is -1 mopey to 1 cheerful. */
  protected mood(_p: BonePose, _s: number, _still: boolean): void {}

  /** A slow burst now and then, for a cheerful tail or a shake of the feathers. */
  protected now(still: boolean): number {
    return still ? 0 : this.t + this.phase
  }

  /** 0 is open, 1 is shut. */
  protected blink(amount: number): void {
    for (const l of this.lids) l.bone.quaternion.setFromAxisAngle(l.axis, amount * l.shut)
  }

  /** Take up a pose given as numbers by a scene, instead of moving by itself. */
  drive(d: Drive): void {
    // Eyes shut to savour a mouthful: from above, eyes cast down would look cross instead.
    this.apply({ ...this.driven(d), blink: min(1, max(0, d.headPitch - .25) * 4) })
  }

  protected abstract driven(d: Drive): BonePose
  protected abstract pose(mode: AnimalMode, still: boolean): BonePose
  protected abstract apply(p: BonePose): void
}

/**
 * Four legs with knees, a neck and a chewing jaw: the goat as it stands.
 * Bones: body, neck, head, jaw, earL/R, tail, leg+shin FL FR BL BR.
 */
export class QuadMotion extends AnimalMotion {
  private readonly bodyY = this.bone.body!.position.y
  /** The goat's body bone stands at 0; the sheep's and the donkey's a little behind it. */
  private readonly bodyZ = this.bone.body!.position.z

  protected pose(mode: AnimalMode, still: boolean): BonePose {
    const t = still ? 0 : this.t + this.phase
    const beat = Math.floor(t / 2.6), u = (t / 2.6) % 1, r = hash(beat + this.phase), r2 = hash(beat + 9.7)
    const blink = still ? 0 : max(bump(u, .40, .47), r > .75 ? bump(u, .50, .57) : 0)
    const flickL = r2 < .55 ? sin(bump(u, .1, .3) * PI * 2) * .35 * bump(u, .1, .3) : 0
    const flickR = r2 > .35 ? sin(bump(u, .6, .78) * PI * 2) * .35 * bump(u, .6, .78) : 0
    const breath = sin(t * TAU * .32)
    const base: BonePose = { blink, earLz: flickL, earRz: -flickR, tailZ: sin(t * 9) * .28 * ease(max(0, sin(t * .9))), y: breath * .004, sq: breath * .008 }
    if (mode === 'idle') {
      // A slow look about; the head leads and the neck follows.
      const look = still ? 0 : sin(t * .55) * .24 + sin(t * .23 + 1) * .16
      return { ...base, headY: look, neckY: look * .5, headX: sin(t * .8) * .04, headZ: sin(t * .43) * .05, hip: sin(t * .5) * .012 }
    }
    if (mode === 'walk') {
      const c = still ? 0 : this.stride * TAU * 1.45, a = still ? 0 : 1
      const p: BonePose = { ...base, y: -abs(sin(c)) * .012 * a + .008, hip: sin(c) * .016 * a, bodyZ: sin(c) * .028 * a, bodyY: cos(c) * .035 * a,
        neckX: sin(c * 2 + .6) * .045 * a + .04, headX: -sin(c * 2 + .3) * .05 * a, headZ: -sin(c) * .03 * a,
        earLz: flickL + sin(c * 2) * .12 * a, earRz: -flickR - sin(c * 2) * .12 * a, tailZ: sin(c) * .3 * a }
      // Opposite fore and hind legs nearly share a beat; the hind one is a touch early.
      const at = [0, PI, PI - .45, -.45]
      LEGS.forEach((l, i) => {
        const q = c + at[i]!
        p['leg' + l] = -sin(q) * .46 * a
        p['shin' + l] = max(0, cos(q)) ** 1.3 * (i < 2 ? .85 : .7) * a // the knee folds only while the foot is travelling forward
      })
      return p
    }
    if (mode === 'eat') {
      const ch = t * TAU * 1.7, dip = still ? 0 : ease(max(0, sin(t * 1.15))) // up a little to chew, down for the next mouthful
      return { ...base, neckX: 1.06 + dip * .16, headX: -.34 + dip * .10 + sin(ch) * .02, headZ: sin(t * .7) * .06, jawX: (.5 + .5 * sin(ch)) * .17 * (still ? 0 : 1),
        jawZ: cos(ch) * .10 * (still ? 0 : 1), y: -.018, bodyX: .035, tailZ: sin(t * 13) * .42 * (still ? 0 : 1),
        earLz: .12 + sin(ch) * .03, earRz: -.12 - sin(ch) * .03, legFL: -.10, legFR: .06, legBL: -.035, legBR: -.035 }
    }
    if (mode === 'petted') return this.pettedQuad(base, still)
    if (mode === 'greet') {
      const n = still ? 0 : sin(min(1, this.since / .5) * PI * .5)
      return { ...base, neckX: -.10 * n, headX: -.14 * n + sin(t * 5) * .03, headZ: .20 * n * (r > .5 ? 1 : -1), earLz: -.30 * n, earRz: .30 * n, tailZ: sin(t * 15) * .5, jawX: still ? 0 : bump(this.since % 1.8, .15, .55) * .24 }
    }
    // Happy: crouch, spring off all four feet with a kick to one side, land soft. Then again.
    if (still) return { ...base, neckX: -.08, headX: -.10, earLz: -.25, earRz: .25 }
    const len = .92, n = Math.floor(this.since / len), h = (this.since / len) % 1, side = n % 2 ? -1 : 1
    const crouch = bump(h, 0, .26) + bump(h, .74, 1) * .85, air = h > .2 && h < .8 ? (h - .2) / .6 : 0, up = 4 * air * (1 - air)
    const kick = bump(h, .3, .74)
    const p: BonePose = { ...base, y: up * .40 - crouch * .07, sq: -crouch * .09 + up * .05, bodyZ: kick * .13 * side, bodyY: kick * .24 * side, bodyX: -bump(h, .16, .5) * .20 + bump(h, .46, .84) * .20,
      neckX: -kick * .16 + crouch * .14, headX: -kick * .15, headZ: kick * .22 * side, headY: kick * .2 * side, blink: min(1, up * 1.6) * .9,
      earLz: -up * .75 + crouch * .25, earRz: up * .75 - crouch * .25, tailZ: sin(t * 18) * .5, jawX: up * .15 }
    LEGS.forEach((l, i) => {
      const fore = i < 2, f = up * (fore ? -.55 : .55)
      p['leg' + l] = f - crouch * (fore ? .34 : .30)
      p['shin' + l] = up * (fore ? 1.0 : .25) + crouch * (fore ? .66 : .60)
    })
    return p
  }

  /**
   * Petted: four feet planted, the weight leaning over to the keeper, the head
   * turning into the hand, eyes half shut and the ears gone soft.
   */
  protected pettedQuad(base: BonePose, still: boolean): BonePose {
    const { lean, bliss, side, along } = this.pet, t = this.now(still), head = 1 - along
    return { ...base, blink: .55 + .45 * bliss,
      bodyZ: -side * .07 * lean, hip: side * .018 * lean,
      // The head comes down to a child's height, and pushes into the hand.
      neckX: .58 + .08 * lean * head, neckY: side * .14 * lean, headX: -.40 - .06 * lean * head + .06 * bliss, headY: side * .20 * lean, headZ: side * (.10 + .08 * bliss) * lean,
      earLz: .22 + .12 * bliss, earRz: -.22 - .12 * bliss, earLx: .08, earRx: .08,
      tailZ: still ? 0 : sin(t * 2.4) * .14, jawX: 0 }
  }

  /** Mopey: the head hangs, the ears droop, the tail stops. Cheerful: ears up, a waggier tail, a bounce in the step. */
  protected override mood(p: BonePose, s: number, still: boolean): void {
    const m = max(0, -s), c = max(0, s), t = this.now(still)
    p.neckX = (p.neckX ?? 0) + .55 * m - .10 * c
    p.headX = (p.headX ?? 0) + .16 * m - .06 * c
    p.earLz = (p.earLz ?? 0) + .60 * m - .16 * c
    p.earRz = (p.earRz ?? 0) - .60 * m + .16 * c
    // Heavy-lidded when mopey; never shut.
    p.blink = max(p.blink ?? 0, .35 * m)
    p.tailZ = (p.tailZ ?? 0) * (1 - .85 * m) + (still ? 0 : sin(t * 13) * .30 * c * ease(max(0, sin(t * .7))))
    p.sq = (p.sq ?? 0) - .02 * m
    if (this.mode === 'walk' && !still) p.y = (p.y ?? 0) + abs(sin(this.stride * TAU * 2.9)) * .022 * c
  }

  /** Opposite fore and hind legs nearly share a beat; a knee folds only while its foot travels forward. */
  protected trot(base: BonePose, c: number, swing: number, fold: number): BonePose {
    const p: BonePose = { ...base }
    ;[0, PI, PI - .45, -.45].forEach((at, i) => {
      p['leg' + LEGS[i]] = -sin(c + at) * swing
      p['shin' + LEGS[i]] = max(0, cos(c + at)) ** 1.3 * fold
    })
    return p
  }

  protected driven(d: Drive): BonePose {
    const { headPitch: h, legSwing: a } = d
    const p: BonePose = { neckX: h * 1.28, headX: -h * .30 + lookUp(h), bodyX: max(0, h) * .05, y: d.dy, sq: d.squash - 1, bodyZ: d.roll,
      earLz: d.earFlick, earRz: -d.earFlick, tailZ: d.tailFlick, tailX: d.tailLift }
    LEGS.forEach((l, i) => {
      const s = i === 0 || i === 3 ? a : -a
      p['leg' + l] = s
      p['shin' + l] = max(0, -s) * 1.1 + abs(s) * .25
    })
    return p
  }

  protected apply(p: BonePose): void {
    const b = this.bone, v = (k: string) => p[k] ?? 0
    b.body!.position.set(v('hip'), this.bodyY + v('y'), this.bodyZ + v('fwd'))
    b.body!.rotation.set(v('bodyX'), v('bodyY'), v('bodyZ'))
    b.body!.scale.set(1 - v('sq') * .5, 1 + v('sq'), 1 - v('sq') * .3)
    b.neck!.rotation.set(v('neckX'), v('neckY'), 0)
    b.head!.rotation.set(v('headX'), v('headY'), v('headZ'))
    b.jaw!.rotation.set(v('jawX'), v('jawZ') * .6, v('jawZ'))
    b.earL!.rotation.set(v('earLx'), 0, v('earLz')); b.earR!.rotation.set(v('earRx'), 0, v('earRz'))
    b.tail!.rotation.set(v('tailX'), v('tailZ') * .5, v('tailZ'))
    for (const l of LEGS) { b['leg' + l]!.rotation.set(v('leg' + l) - v('bodyX'), 0, -v('bodyZ')); b['shin' + l]!.rotation.x = v('shin' + l) }
    this.blink(v('blink'))
  }
}

/** The small twitches every little animal shares. */
function fidget(t: number, phase: number, still: boolean) {
  const beat = Math.floor(t / 2.7), u = (t / 2.7) % 1, r = hash(beat + phase), r2 = hash(beat + phase + 9.7)
  return { beat, u, r, r2, blink: still ? 0 : max(bump(u, .42, .48), r > .72 ? bump(u, .51, .57) : 0) }
}

/** Slow in, held, slow out: 0 to 1 to 0 between `a` and `b`. */
const held = (t: number, a: number, b: number, edge = .25) => t <= a || t >= b ? 0 : ease(min(1, (t - a) / ((b - a) * edge), (b - t) / ((b - a) * edge)))
/** How fast a small chest rises and falls. */
const BREATH_HZ = feel.animation.animalIdleBobHz

/**
 * The rabbit: hops rather than walks, its ears always a beat behind its body,
 * its nose never quite still.
 * Bones: body, chest, head, nose, ear+tip L R, tail, leg+shin FL FR BL BR.
 */
export class RabbitMotion extends AnimalMotion {
  private readonly bodyY = this.bone.body!.position.y
  private readonly bodyZ = this.bone.body!.position.z

  protected pose(mode: AnimalMode, still: boolean): BonePose {
    const t = still ? 0 : this.t + this.phase
    const { u, r, r2, blink } = fidget(t, this.phase, still)
    // The nose works in bursts: a flurry, a pause, a flurry.
    const sniff = still ? 0 : sin(t * 34) * (.35 + .65 * ease(max(0, sin(t * 1.7))))
    const flickL = still || r2 > .6 ? 0 : sin(bump(u, .12, .26) * PI * 2) * .4, flickR = still || r2 < .4 ? 0 : sin(bump(u, .62, .76) * PI * 2) * .4
    const breath = still ? 0 : sin(t * TAU * BREATH_HZ)
    const base: BonePose = { blink, nose: sniff, sq: breath * .014, earLz: flickL, earRz: -flickR, tipLz: flickL * .6, tipRz: -flickR * .6 }

    if (mode === 'idle') {
      if (still) return base
      // Every few beats it sits up tall to see over the grass; otherwise it looks about.
      const cycle = 8.1, n = Math.floor(t / cycle), q = (t % cycle) / cycle, tall = hash(n + this.phase * 3) > .35 ? held(q, .45, .85, .18) : 0
      const look = sin(t * .62) * .26 + sin(t * .27 + 1) * .18
      return { ...base, headY: look * (1 + tall * .6), headZ: sin(t * .41) * .06, headX: sin(t * .9) * .03 + tall * .55,
        bodyX: -tall * .46, chestX: -tall * .40, y: tall * .020, earLx: -.05 + tall * .18, earRx: tall * .18, earLz: flickL - look * .12, earRz: -flickR - look * .12,
        legFL: -tall * .25, legFR: -tall * .40, shinFL: tall * .95, shinFR: tall * 1.05 }
    }

    if (mode === 'walk') {
      if (still) return base
      const h = (this.stride * 1.75) % 1
      return this.hop(base, h, .115, 1)
    }

    if (mode === 'eat') {
      const nib = still ? 0 : sin(t * TAU * 4.2), lift = still ? 0 : ease(max(0, sin(t * 1.3 - 1)))
      return { ...base, nose: nib, fwd: .06, bodyX: .08, chestX: .24 - lift * .10, headX: .72 - lift * .38 + nib * .018, headY: still ? 0 : sin(t * .8) * .10, y: .012,
        earLx: -.34 + lift * .16, earRx: -.28 + lift * .16, earLz: flickL + .06, earRz: -flickR - .06, legFL: -.22, legFR: -.16, legBL: -.10, legBR: -.10,
        tailX: still ? 0 : sin(t * 11) * .16 }
    }

    if (mode === 'petted') {
      // A loaf: tucked in, head low, ears laid back along the body.
      const { lean, bliss, side } = this.pet
      return { ...base, nose: still ? 0 : base.nose! * .25, blink: .55 + .45 * bliss, bodyX: .04, chestX: .10, headX: .22 + .06 * bliss, headY: side * .14 * lean, headZ: side * .08 * lean,
        bodyZ: -side * .05 * lean, earLx: -.38 - .10 * bliss, earRx: -.32 - .10 * bliss, earLz: .06, earRz: -.06, legFL: -.10, legFR: -.10, y: -.006 }
    }

    if (mode === 'greet') {
      // Up on its haunches, ears forward, front paws tucked: "what have you got?"
      const n = still ? 0 : ease(min(1, this.since / .35)), tilt = r > .5 ? 1 : -1
      return { ...base, nose: still ? 0 : sin(t * 38), bodyX: -.48 * n, chestX: -.40 * n, headX: .50 * n, headZ: .17 * n * tilt, y: .020 * n,
        earLx: .20 * n, earRx: .26 * n, tipLx: .12 * n, tipRx: .16 * n, legFL: -.25 * n, legFR: -.42 * n, shinFL: .95 * n, shinFR: 1.1 * n,
        tailZ: still ? 0 : sin(t * 17) * .3 }
    }

    // Happy: a binky. Straight up, a twist in the middle of it, heels kicked out to one side.
    if (still) return { ...base, headX: -.12, earLx: .15, earRx: .15 }
    const len = .92, n = Math.floor(this.since / len), h = (this.since / len) % 1, side = n % 2 ? -1 : 1
    const p = this.hop(base, h, .40, .55), twist = bump(h, .24, .78), flick = sin(bump(h, .30, .72) * PI) * side
    return { ...p, bodyY: twist * .75 * side, bodyZ: twist * .30 * side, chestY: -twist * .70 * side, chestZ: -twist * .22 * side, headY: -twist * .35 * side, headZ: flick * .22,
      legBL: p.legBL! + twist * .35, legBR: p.legBR! + twist * .35, kick: twist * .5 * side, blink: twist * .8, tailZ: sin(this.t * 24) * .3 }
  }

  /** Mopey: hunched, ears laid flat back. Cheerful: ears up and a busier nose. */
  protected override mood(p: BonePose, s: number): void {
    const m = max(0, -s), c = max(0, s)
    p.earLx = (p.earLx ?? 0) - .55 * m + .12 * c
    p.earRx = (p.earRx ?? 0) - .50 * m + .12 * c
    p.headX = (p.headX ?? 0) + .14 * m
    p.chestX = (p.chestX ?? 0) + .06 * m
    p.sq = (p.sq ?? 0) - .03 * m
    p.nose = (p.nose ?? 0) * (1 - .6 * m + .4 * c)
  }

  /** One hop, h from 0 to 1: gather, spring, stretch, reach, land. */
  private hop(base: BonePose, h: number, height: number, reach: number): BonePose {
    const gather = bump(h, -.16, .24) + bump(h, .80, 1.2), a = h > .18 && h < .82 ? (h - .18) / .64 : 0, up = 4 * a * (1 - a)
    const arc = a > 0 ? cos(a * PI) : 0 // 1 leaving the ground, -1 coming back to it
    const lag = h > .24 && h < .92 ? cos(((h - .24) / .68) * PI) * sin(((h - .24) / .68) * PI) ** .5 : 0
    return { ...base, y: up * height - gather * .022, bodyX: -arc * .34 * reach + up * .02, sq: -gather * .13 + up * .03, sz: up * .13 - gather * .05,
      chestX: arc * .10 * reach + gather * .06 - up * .05, headX: arc * .20 * reach - gather * .05,
      earLx: -lag * .62 - .10 - up * .12, earRx: -lag * .55 - .06 - up * .12, tipLx: -lag * .55, tipRx: -lag * .50, earLz: gather * .10, earRz: -gather * .10,
      legFL: arc * .62 * reach - up * .50 + gather * .06, legFR: arc * .56 * reach - up * .38 + gather * .06, shinFL: up * .55 * max(0, arc + .4), shinFR: up * .5 * max(0, arc + .4),
      legBL: arc * .75 * reach + up * .38 - gather * .10, legBR: arc * .75 * reach + up * .38 - gather * .10, shinBL: up * .75 + max(0, arc) * .5, shinBR: up * .75 + max(0, arc) * .5,
      tailX: -arc * .35 }
  }

  protected driven(d: Drive): BonePose {
    const { headPitch: h, legSwing: a, earFlick: e } = d, dip = max(0, h)
    return { headX: h * .78 + lookUp(h), chestX: h * .34, bodyX: dip * .10, y: d.dy, sq: d.squash - 1, bodyZ: d.roll, tailZ: d.tailFlick, tailX: d.tailLift, nose: e * 4,
      // Fore and hind pairs swing against each other: a bound, stretched then gathered.
      legFL: -a, legFR: -a * .85, legBL: a, legBR: a * .9, shinBL: abs(a) * .9, shinBR: abs(a) * .9, shinFL: max(0, a) * .9, shinFR: max(0, a) * .9,
      earLx: -abs(a) * .6 - dip * .28, earRx: -abs(a) * .5 - dip * .24, earLz: e, earRz: -e, tipLz: e * .7, tipRz: -e * .7 }
  }

  protected apply(p: BonePose): void {
    const b = this.bone, v = (k: string) => p[k] ?? 0, sq = v('sq')
    b.body!.position.set(0, this.bodyY + v('y'), this.bodyZ + v('fwd'))
    b.body!.rotation.set(v('bodyX'), v('bodyY'), v('bodyZ'))
    b.body!.scale.set(1 - sq * .45 - v('sz') * .3, 1 + sq, 1 - sq * .2 + v('sz'))
    b.chest!.rotation.set(v('chestX'), v('chestY'), v('chestZ'))
    b.head!.rotation.set(v('headX'), v('headY'), v('headZ'))
    b.nose!.rotation.x = v('nose') * .10
    b.nose!.scale.setScalar(1 + v('nose') * .035)
    for (const s of ['L', 'R']) {
      b['ear' + s]!.rotation.set(v(`ear${s}x`), 0, v(`ear${s}z`))
      b['tip' + s]!.rotation.set(v(`tip${s}x`), 0, v(`tip${s}z`))
    }
    b.tail!.rotation.set(v('tailX'), 0, v('tailZ'))
    // Paws stay planted: the legs give back whatever lean the body takes.
    const fore = v('bodyX') + v('chestX'), up = max(0, -fore)
    for (const l of LEGS) {
      const front = l[0] === 'F'
      b['leg' + l]!.rotation.set(v('leg' + l) - (front ? fore + up * .55 : v('bodyX')), 0, (front ? 0 : v('kick')) - v('bodyZ') * .6)
      b['shin' + l]!.rotation.x = v('shin' + l)
    }
    this.blink(v('blink'))
  }
}

/**
 * Two legs, a bending neck and a pair of wings.
 * Bones: body, neck, head, jaw, wattle (hens), wing L R, tail, leg+shin+foot L R.
 */
abstract class BirdMotion extends AnimalMotion {
  private readonly bodyY = this.bone.body!.position.y
  private readonly bodyZ = this.bone.body!.position.z
  private readonly neckZ = this.bone.neck!.position.z

  /** Two feet, half a cycle apart: each swings forward folded and toes down, then stands flat. */
  protected step(p: BonePose, c: number, swing: number, fold: number): BonePose {
    for (const [s, at] of [['L', 0], ['R', PI]] as const) {
      const lift = max(0, cos(c + at)) ** 1.2
      p['leg' + s] = -sin(c + at) * swing - lift * fold * .35
      p['shin' + s] = lift * fold
      p['curl' + s] = lift * .75
    }
    return p
  }

  /** The same two feet, posed by a scene: `a` swings the left one back and the right one forward. */
  protected strut(p: BonePose, a: number): BonePose {
    for (const [s, v] of [['L', a], ['R', -a]] as const) {
      p['leg' + s] = v
      p['shin' + s] = max(0, -v) * 1.5
      p['curl' + s] = abs(v) * .5
    }
    return p
  }

  /** Bird eyes cannot roll, so a bird looks in quick steps and holds each one. */
  protected glance(t: number, every: number): { y: number; z: number } {
    const n = Math.floor(t / every), k = ease(min(1, ((t / every) % 1) * every / .13))
    const at = (i: number, salt: number) => hash(i * 1.7 + this.phase + salt) - .5
    return { y: (at(n - 1, 0) + (at(n, 0) - at(n - 1, 0)) * k) * 1.1, z: (at(n - 1, 5) + (at(n, 5) - at(n - 1, 5)) * k) * .36 }
  }

  /**
   * Birds have no ears to droop. Mopey: feathers puffed and the head tucked
   * down into the shoulders. Cheerful: head up, and now and then a tail shake.
   */
  protected override mood(p: BonePose, s: number, still: boolean): void {
    const m = max(0, -s), c = max(0, s), t = this.now(still)
    p.puff = (p.puff ?? 0) + .07 * m
    p.neckX = (p.neckX ?? 0) + .42 * m - .10 * c
    p.headX = (p.headX ?? 0) - .22 * m + .04 * c
    p.reach = (p.reach ?? 0) - .02 * m
    p.tailX = (p.tailX ?? 0) - .22 * m + .08 * c
    p.tailZ = (p.tailZ ?? 0) * (1 - .7 * m) + (still ? 0 : sin(t * 31) * .30 * c * ease(max(0, sin(t * .9))) ** 3)
  }

  /** Petted: settled down a little, fluffed up contentedly, eyes half shut, leaning into the hand. */
  protected pettedBird(base: BonePose, still: boolean): BonePose {
    const { lean, bliss, side } = this.pet, t = this.now(still)
    return { ...base, blink: .55 + .45 * bliss, puff: (base.puff ?? 0) + .05, y: -.02, bodyX: .06, bodyZ: -side * .08 * lean,
      neckX: .22, headX: -.12 + .06 * bliss, headZ: side * .14 * lean, headY: side * .18 * lean, neckY: side * .08 * lean,
      tailZ: still ? 0 : sin(t * 2.2) * .08, spread: .06, legL: -.08, legR: -.08, shinL: .32, shinR: .32 }
  }

  protected apply(p: BonePose): void {
    const b = this.bone, v = (k: string) => p[k] ?? 0, sq = v('sq'), puff = v('puff')
    b.body!.position.set(v('hip'), this.bodyY + v('y'), this.bodyZ + v('fwd'))
    b.body!.rotation.set(v('bodyX'), v('bodyY'), v('bodyZ'))
    b.body!.scale.set(1 - sq * .45 + puff, 1 + sq + puff * .5, 1 - sq * .25 + puff)
    b.neck!.position.z = this.neckZ + v('reach')
    b.neck!.rotation.set(v('neckX'), v('neckY'), v('neckZ'))
    b.head!.rotation.set(v('headX'), v('headY'), v('headZ'))
    b.jaw!.rotation.x = v('jawX')
    if (b.wattle) b.wattle.rotation.set(v('wattle') - v('headX') * .4, 0, -v('headZ') * .5)
    // Spread first, then beat up and down.
    for (const [s, o] of [['L', -1], ['R', 1]] as const) b['wing' + s]!.rotation.set(0, -v('spread') * o, v('flap') * o, 'ZYX')
    b.tail!.rotation.set(v('tailX'), v('tailZ') * .8, v('tailZ') * .6)
    for (const s of ['L', 'R']) {
      const leg = v('leg' + s), shin = v('shin' + s)
      b['leg' + s]!.rotation.set(leg - v('bodyX'), 0, -v('bodyZ'))
      b['shin' + s]!.rotation.x = shin
      b['foot' + s]!.rotation.x = v('curl' + s) - leg - shin // flat on the ground unless it is in the air
    }
    this.blink(v('blink'))
  }
}

/** The hen: a head that holds still while her body catches up, and an eye for crumbs. */
export class ChickenMotion extends BirdMotion {
  private readonly lastRoot = this.root.position.clone()
  private readonly lastFacing = this.root.quaternion.clone()
  private readonly feet = (['L', 'R'] as const).map(side => {
    const leg = this.bone['leg' + side]!, shin = this.bone['shin' + side]!, foot = this.bone['foot' + side]!
    const rest = this.bone.body!.position.clone().add(leg.position).add(shin.position).add(foot.position)
    return { leg, shin, foot, rest, at: rest.clone(), facing: new THREE.Quaternion() }
  })
  private readonly span = this.feet[0]!.shin.position.length() + this.feet[0]!.foot.position.length()
  private readonly stepLength = this.span * .59
  private active = false
  private settling = 0
  private swing = 0
  private progress = 0
  private readonly from = new THREE.Vector3()
  private readonly turnFrom = new THREE.Quaternion()
  private readonly landing = new THREE.Vector3()
  private readonly landFacing = new THREE.Quaternion()
  private landingCommitted = false
  private crouch = 0
  private cycle = 0
  private readonly scratch = [0, 0]

  override update(dt: number, mode: AnimalMode, still = false, speed = 1): void {
    // The actor moves the root before posing. Use that actual displacement:
    // strolling, running to food, squeezing past a neighbour, and turning
    // all move less than or differently from the animation's nominal speed.
    const travel = this.root.position.clone().sub(this.lastRoot)
    travel.y = 0
    const distance = travel.length()
    const turn = this.root.quaternion.angleTo(this.lastFacing)
    const moving = mode === 'walk' && (distance > .00005 || turn > .001)
    const live = !!this.root.parent || distance > .00005 || this.active
    if (still || mode === 'happy' || !live || distance > this.span * 2 || dt > .25) {
      this.active = false
      this.settling = 0
      this.crouch = 0
      super.update(dt, mode, still, speed)
    } else {
      if (moving) {
        if (!this.active) this.beginWalk()
        else if (this.settling) this.beginSwing()
        this.settling = 0
        const advance = (distance + turn * this.span * .2) / this.stepLength
        this.progress = min(1, this.progress + advance)
        this.cycle = (this.swing + this.progress) * PI
        const ahead = distance > .00005 ? travel.multiplyScalar(1 / distance) : new THREE.Vector3()
        this.moveFoot(ahead, (1.5 - this.progress) * this.stepLength)
      } else if (this.active) {
        if (!this.settling) {
          this.settling = 2
          this.beginSwing()
        }
        this.progress = min(1, this.progress + dt / .16)
        this.moveFoot(new THREE.Vector3(), 0)
      }

      super.update(dt, mode === 'walk' && !moving ? 'idle' : mode, still, speed)
      if (this.active) {
        const wanted = this.settling === 1 ? 1 - ease(this.progress) : 1
        this.crouch += (wanted - this.crouch) * min(1, dt * 20)
        // A small knee bend leaves enough reach on either side of the body
        // for the flat, planted ankle; the body still sways over the legs.
        this.bone.body!.position.y -= this.span * .17 * this.crouch
        this.poseFeet()
        if (this.progress >= 1) {
          if (this.settling) this.settling--
          this.active = moving || this.settling > 0
          if (!this.active) this.crouch = 0
          this.swing = 1 - this.swing
          this.beginSwing()
        }
      } else if (mode !== 'petted') {
        // Eating and pecking lean the body towards the food. The feet stay
        // where the bird stopped, while her knees accommodate that lean.
        for (const f of this.feet) {
          f.at.copy(f.rest).multiply(this.root.scale).applyQuaternion(this.root.quaternion).add(this.root.position)
          f.facing.copy(this.root.quaternion)
        }
        this.poseFeet()
      }
    }
    this.lastRoot.copy(this.root.position)
    this.lastFacing.copy(this.root.quaternion)
  }

  private beginWalk(): void {
    // The preceding frame's feet are the first footprints. The root is
    // already farther along the path, so reconstruct its preceding matrix.
    const before = new THREE.Matrix4().compose(this.lastRoot, this.lastFacing, this.root.scale)
    const body = this.bone.body!
    body.updateMatrix()
    before.multiply(body.matrix)
    for (const f of this.feet) {
      f.leg.updateMatrix(); f.shin.updateMatrix(); f.foot.updateMatrix()
      const at = before.clone().multiply(f.leg.matrix).multiply(f.shin.matrix).multiply(f.foot.matrix)
      f.at.setFromMatrixPosition(at)
      f.facing.copy(this.lastFacing)
    }
    const left = this.feet[0]!, right = this.feet[1]!
    if (abs(left.at.y - right.at.y) > .008) this.swing = left.at.y > right.at.y ? 0 : 1
    this.active = true
    this.settling = 0
    this.cycle = this.swing * PI
    this.beginSwing()
  }

  private beginSwing(): void {
    const foot = this.feet[this.swing]!
    this.from.copy(foot.at)
    this.turnFrom.copy(foot.facing)
    this.progress = 0
    this.landingCommitted = false
  }

  private moveFoot(ahead: THREE.Vector3, reach: number): void {
    const foot = this.feet[this.swing]!, other = this.feet[1 - this.swing]!
    const ground = (f: typeof foot) => this.root.position.y + f.rest.y * this.root.scale.y
    if (!this.landingCommitted) {
      // Aim ahead while the foot is airborne, then commit to the footprint
      // before landing. A changing heading must not drag the arriving toes.
      this.landing.copy(foot.rest).multiply(this.root.scale).applyQuaternion(this.root.quaternion)
        .add(this.root.position).addScaledVector(ahead, reach)
      this.landFacing.copy(this.root.quaternion)
      this.landingCommitted = this.progress >= .72
    }
    this.landing.y = ground(foot)
    const across = ease(max(0, min(1, (this.progress - .12) / .72)))
    foot.at.copy(this.from).lerp(this.landing, across)
    const lift = max(0, this.span * .20 - max(0, this.from.y - this.landing.y))
    foot.at.y = this.from.y + (this.landing.y - this.from.y) * ease(this.progress) + sin(this.progress * PI) * lift
    foot.facing.copy(this.turnFrom).slerp(this.landFacing, across)
    // Keep the weight-bearing foot in the same horizontal footprint until
    // it is its turn to lift. The root height follows the ramp into a pen.
    other.at.y = ground(other)
  }

  private poseFeet(): void {
    const body = this.bone.body!
    this.root.updateMatrix()
    body.updateMatrix()
    const toBody = this.root.matrix.clone().multiply(body.matrix).invert()
    const bodyFacing = this.root.quaternion.clone().multiply(body.quaternion)
    // Lower the hips just enough to reach all the footprints, including
    // while leaning into a meal. Preserve the original pelvis height where
    // it is already reachable.
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(body.quaternion.clone().invert()).divide(body.scale)
    let lowerBy = 0
    for (const foot of this.feet) {
      const hipToFoot = foot.at.clone().applyMatrix4(toBody).sub(foot.leg.position)
      const limit = foot.shin.position.length() + foot.foot.position.length() - .001
      const excess = hipToFoot.lengthSq() - limit * limit
      const a = up.lengthSq(), b = hipToFoot.dot(up), discriminant = b * b - a * excess
      if (excess > 0 && b < 0 && discriminant >= 0) lowerBy = max(lowerBy, (-b - Math.sqrt(discriminant)) / a)
    }
    if (lowerBy > 0) {
      body.position.y -= min(this.span * .3, lowerBy)
      body.updateMatrix()
      toBody.copy(this.root.matrix).multiply(body.matrix).invert()
    }
    for (const [index, foot] of this.feet.entries()) {
      const curl = this.active && index === this.swing ? sin(this.progress * PI) * .35 : 0
      const scratch = this.active ? 0 : this.scratch[index]!
      // A scratching hen deliberately draws one foot back through the dirt.
      // That foot blends into the original scratch while the other bears
      // her weight in its fixed footprint.
      const leg = foot.leg.quaternion.clone(), shin = foot.shin.quaternion.clone(), toes = foot.foot.quaternion.clone()
      this.plantFoot(foot, toBody, bodyFacing, curl)
      if (scratch > 0) {
        foot.leg.quaternion.slerp(leg, scratch)
        foot.shin.quaternion.slerp(shin, scratch)
        foot.foot.quaternion.slerp(toes, scratch)
      }
    }
  }

  /** Two-link IK from the hip to the ankle, with the hock bent back. */
  private plantFoot(f: typeof this.feet[number], toBody: THREE.Matrix4, bodyFacing: THREE.Quaternion, curl: number): void {
    const goal = f.at.clone().applyMatrix4(toBody).sub(f.leg.position)
    const upper = f.shin.position.length(), lower = f.foot.position.length()
    const length = max(.001, goal.length())
    const direction = goal.multiplyScalar(1 / length)
    const distance = min(upper + lower - .0001, max(abs(upper - lower) + .0001, length))
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance)
    const pole = new THREE.Vector3(0, 0, -1)
    pole.addScaledVector(direction, -pole.dot(direction)).normalize()
    const knee = direction.clone().multiplyScalar(along).addScaledVector(pole, Math.sqrt(max(0, upper * upper - along * along)))
    const ankle = direction.clone().multiplyScalar(distance).sub(knee)
    f.leg.quaternion.setFromUnitVectors(f.shin.position.clone().normalize(), knee.clone().normalize())
    ankle.applyQuaternion(f.leg.quaternion.clone().invert()).normalize()
    f.shin.quaternion.setFromUnitVectors(f.foot.position.clone().normalize(), ankle)
    // Toes have their own orientation: level when bearing weight, curled
    // a little when lifted. Do not inherit the hock's rotation.
    f.foot.quaternion.copy(bodyFacing).multiply(f.leg.quaternion).multiply(f.shin.quaternion).invert()
      .multiply(f.facing).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), curl))
  }

  protected override apply(p: BonePose): void {
    super.apply(p)
    this.scratch[0] = p.scratchL ?? 0
    this.scratch[1] = p.scratchR ?? 0
  }

  protected pose(mode: AnimalMode, still: boolean): BonePose {
    const t = still ? 0 : this.t + this.phase
    const { blink } = fidget(t, this.phase, still)
    const breath = still ? 0 : sin(t * TAU * BREATH_HZ)
    const base: BonePose = { blink, puff: breath * .008, tailX: breath * .03 }

    if (mode === 'idle') {
      if (still) return base
      // A peck at the ground every few seconds, and something else in between.
      const [lo, hi] = feel.world.animalIdle.peckIntervalSRange
      const every = (lo + hi) / 2, n = Math.floor(t / every), at = t % every - hash(n + this.phase) * (hi - lo) / 2
      const look = this.glance(t, .85), down = held(at, 0, 1.25, .2), tap = down * max(0, sin(at * TAU * 2.4)) ** .7
      const next = at - 1.5, which = hash(n + this.phase + 4.4)
      const fluff = which < .4 ? held(next, 0, 1.0, .25) : 0, scratch = which > .55 ? held(next, 0, 1.3, .18) : 0, side = which > .78 ? 'L' : 'R'
      const busy = 1 - max(down, scratch)
      const p: BonePose = { ...base, headY: look.y * busy, headZ: look.z * busy, neckY: look.y * .25 * busy,
        bodyX: down * .46 + tap * .06 + scratch * .20, neckX: down * .78 + tap * .22 + scratch * .34, headX: down * .10 + tap * .12 - fluff * .12,
        tailX: base.tailX! + down * .25, tailZ: fluff * sin(t * 34) * .22, puff: base.puff! + fluff * .07,
        bodyZ: fluff * sin(t * 30) * .06, spread: fluff * (.40 + sin(t * 32) * .12), flap: fluff * .10, wattle: tap * .3 }
      const kick = scratch * (.5 + .5 * sin(next * TAU * 2.6 - 1.2))
      p['leg' + side] = kick * .75 - scratch * .25; p['shin' + side] = kick * .35; p['curl' + side] = kick * .6
      p['scratch' + side] = scratch
      p.hip = scratch * (side === 'L' ? .014 : -.014)
      return p
    }

    if (mode === 'walk') {
      if (still) return base
      const c = this.active ? this.cycle : this.stride * TAU * 1.75, u = (c / PI + .35) % 1
      // Thrust, then hold: the head stays where it is in the world while the body walks up to it.
      const head = u < .28 ? -1 + 2 * ease(u / .28) : 1 - 2 * (u - .28) / .72
      return this.step({ ...base, y: abs(cos(c)) * .010 - .004, bodyX: .05 + sin(c * 2) * .02, bodyZ: sin(c) * .05, bodyY: cos(c) * .05, hip: sin(c) * .010,
        reach: head * .018, neckX: head * .24 + .06, headX: -head * .25 - .08, headZ: -sin(c) * .04, tailX: sin(c * 2) * .08, tailZ: sin(c) * .10, wattle: -head * .35 }, c, .50, .95)
    }

    if (mode === 'eat') {
      const rate = 2.7, n = Math.floor(t * rate / 5), k = (t * rate) % 5
      const up = still ? 0 : held(k, 3.9, 5, .35) // four quick pecks, then head up to swallow
      const tap = still ? .5 : (1 - up) * (.5 - .5 * cos(k * TAU))
      return { ...base, fwd: .10, bodyX: .56 - up * .26, neckX: .62 + tap * .26 - up * .55, headX: -.02 + tap * .16 - up * .35, headZ: up * .22 * (n % 2 ? 1 : -1), jawX: up * .12,
        tailX: -.18 + tap * .08, tailZ: still ? 0 : sin(t * 8) * .06, wattle: tap * .35, legL: -.06, legR: .06, spread: .05 }
    }

    if (mode === 'petted') return this.pettedBird(base, still)
    if (mode === 'greet') {
      // One eye, then the other: that is how a hen takes a good look at you.
      const n = still ? 0 : ease(min(1, this.since / .25)), side = this.since % 1.2 < .6 ? 1 : -1, cluck = still ? 0 : bump(this.since % .6, .05, .22)
      return { ...base, bodyX: -.12 * n, neckX: -.16 * n, headX: .08 * n - cluck * .12, headZ: .26 * n * side, headY: .30 * n * side, jawX: cluck * .42, wattle: cluck * .5,
        puff: .02 * n, spread: .16 * n + cluck * .10, tailX: .14 * n, tailZ: still ? 0 : sin(t * 18) * .10 }
    }

    // Happy: a flutter, all wings, with a bounce at each end of it.
    if (still) return { ...base, bodyX: -.10, neckX: -.10, spread: .2, tailX: .15 }
    const h = (this.since / .92) % 1, n = Math.floor(this.since / .92), side = n % 2 ? -1 : 1
    const crouch = bump(h, -.14, .20) + bump(h, .80, 1.14), a = h > .16 && h < .84 ? (h - .16) / .68 : 0, up = 4 * a * (1 - a), beat = sin(this.since * TAU * 6.5)
    return { ...base, y: up * .24 - crouch * .030, sq: -crouch * .10 + up * .04, bodyX: -up * .22 + crouch * .12, bodyY: sin(h * PI * 2) * .32 * side * min(1, up * 2), neckX: -up * .10 + crouch * .14, headX: up * .14, headZ: up * .12 * side,
      spread: up * 1.15 + crouch * .10, flap: up * (.25 + beat * .85), tailX: up * .35 + beat * up * .12, jawX: up * .30, wattle: beat * up * .4,
      legL: up * .35, legR: up * .15, shinL: up * .55, shinR: up * .75, curlL: up * .7, curlR: up * .7, blink: 0 }
  }

  protected driven(d: Drive): BonePose {
    const { headPitch: h, legSwing: a } = d, dip = max(0, h)
    const p: BonePose = { bodyX: dip * .56, neckX: dip * 1.02 + min(0, h), headX: dip * .22 + lookUp(h), y: d.dy, sq: d.squash - 1, bodyZ: d.roll,
      tailX: -d.tailLift - dip * .2, tailZ: d.tailFlick + d.roll, spread: abs(d.roll) * 3.2 + abs(a) * .12, flap: d.roll * 1.6, wattle: h * .4, reach: a * .02 }
    return this.strut(p, a)
  }
}

/** The duck: everything from side to side. A waddle, a sweeping bill, a tail that cannot keep a secret. */
export class DuckMotion extends BirdMotion {
  protected pose(mode: AnimalMode, still: boolean): BonePose {
    const t = still ? 0 : this.t + this.phase
    const { blink } = fidget(t, this.phase, still)
    const breath = still ? 0 : sin(t * TAU * BREATH_HZ)
    const base: BonePose = { blink, puff: breath * .007, sq: breath * .006 }

    if (mode === 'idle') {
      if (still) return base
      // A slow look round; now and then a tail wiggle that travels forward, or a tidy of the wing feathers.
      const every = 6.2, n = Math.floor(t / every), at = t % every, which = hash(n + this.phase), side = hash(n + 2.2) > .5 ? 1 : -1
      const wiggle = held(at, 1, 2.1, .2), preen = which > .45 ? held(at, 3, 5.6, .18) : 0, look = this.glance(t, 1.5)
      const nib = preen * sin(t * 21)
      return { ...base, headY: look.y * .75 * (1 - preen) + preen * .95 * side, headZ: look.z * (1 - preen) - preen * .30 * side, headX: preen * .42 + nib * .05, neckY: look.y * .25 * (1 - preen) + preen * .75 * side,
        neckX: preen * .16 + sin(t * .7) * .03, neckZ: -preen * .12 * side, jawX: preen * (.10 + nib * .08), spread: preen * .20,
        tailZ: wiggle * sin(t * 31) * .55, bodyY: wiggle * sin(t * 31 + .8) * .05, hip: wiggle * sin(t * 31 + .8) * .006, tailX: breath * .03 + wiggle * .12 }
    }

    if (mode === 'walk') {
      if (still) return base
      const c = this.stride * TAU * 1.55, roll = sin(c + .25)
      return this.step({ ...base, y: abs(cos(c)) * .008 - .004, bodyZ: roll * .17, bodyY: cos(c) * .16, hip: roll * .020, bodyX: -.04,
        neckZ: -roll * .12, headZ: -roll * .06, headY: -cos(c) * .13, reach: sin(c * 2) * .010, headX: -sin(c * 2 + .4) * .05, tailZ: -cos(c) * .40, spread: .05 + abs(roll) * .06 }, c, .42, .75)
    }

    if (mode === 'eat') {
      // Dabbling: the bill goes flat into the food and sweeps from side to side, very fast and very happy.
      const n = still ? 0 : t * .62, up = still ? 0 : held(n % 1, .80, 1, .4), gob = still ? 0 : sin(t * TAU * 5.2)
      return { ...base, fwd: .03, y: .010, bodyX: .34 - up * .12, neckX: 1.02 - up * .85 + gob * .03, headX: -.10 - up * .40 + gob * .04, headY: still ? 0 : sin(t * 4.3) * .26 * (1 - up), neckY: still ? 0 : sin(t * 4.3) * .10 * (1 - up),
        jawX: .12 + gob * .10, tailZ: still ? 0 : sin(t * 22) * .30, tailX: .12, legL: -.05, legR: .05 }
    }

    if (mode === 'petted') return this.pettedBird(base, still)
    if (mode === 'greet') {
      // Up tall, two quacks, tail going.
      const n = still ? 0 : ease(min(1, this.since / .3)), quack = still ? 0 : bump(this.since % .55, .04, .30)
      return { ...base, bodyX: -.20 * n, neckX: -.06 * n + quack * .14, headX: .14 * n - quack * .26, headZ: .14 * n * (hash(this.phase + 1) > .5 ? 1 : -1), jawX: quack * .52,
        tailZ: still ? 0 : sin(t * 27) * .55 * n, bodyY: still ? 0 : sin(t * 27 + .8) * .035, spread: quack * .14 + .06 * n }
    }

    // Happy: stands tall and flaps, rocking from foot to foot, tail a blur.
    if (still) return { ...base, bodyX: -.20, headX: .10, spread: .25 }
    const s = this.since, k = ease(min(1, s / .18)), rock = sin(s * TAU * 1.63), beat = sin(s * TAU * 5), stamp = abs(cos(s * TAU * 1.63))
    const p: BonePose = { ...base, y: k * stamp * .055, sq: k * (stamp - .6) * .07, bodyX: -.42 * k + beat * .03, bodyZ: rock * .16 * k, bodyY: rock * .12 * k, hip: rock * .02 * k,
      neckX: -.04 * k, headX: .36 * k, headZ: -rock * .22 * k, jawX: max(0, beat) * .3 * k, spread: 1.15 * k, flap: (.30 + beat * .75) * k, tailZ: sin(s * 30) * .6 * k, tailX: .22 * k, blink: 0 }
    p.legL = max(0, rock) * -.25 * k; p.shinL = max(0, rock) * .7 * k; p.curlL = max(0, rock) * .5 * k
    p.legR = max(0, -rock) * -.25 * k; p.shinR = max(0, -rock) * .7 * k; p.curlR = max(0, -rock) * .5 * k
    return p
  }

  protected driven(d: Drive): BonePose {
    const { headPitch: h, legSwing: a } = d, dip = max(0, h)
    return this.strut({ bodyX: dip * .46, neckX: dip * 1.10 + min(0, h), headX: -dip * .08 + lookUp(h), jawX: dip * .14, y: d.dy, sq: d.squash - 1, bodyZ: d.roll + a * .22, neckZ: -d.roll * .6 - a * .14,
      tailX: -d.tailLift, tailZ: d.tailFlick * 1.6 + d.roll * 1.4 + a * .5, spread: abs(d.roll) * 3 + abs(a) * .1, flap: d.roll * 1.6 }, a)
  }
}

/**
 * The sheep: short legs under a great deal of wool, and the wool always
 * arrives a moment after the sheep does. Same bones as the goat.
 */
export class SheepMotion extends QuadMotion {
  protected override pose(mode: AnimalMode, still: boolean): BonePose {
    const t = still ? 0 : this.t + this.phase
    const { u, r, blink } = fidget(t, this.phase, still)
    const breath = still ? 0 : sin(t * TAU * BREATH_HZ * .6)
    const flick = still || r > .5 ? 0 : sin(bump(u, .15, .40) * PI * 2) * .34
    // Chewing the cud: round and round, with a stop to swallow.
    const chew = still ? 0 : ease(max(0, min(1, sin(t * .7) * 3 + .8))), ch = t * TAU * 1.15
    const base: BonePose = { blink, y: breath * .004, sq: breath * .010, earLz: flick + breath * .03, earRz: -flick - breath * .03, tailZ: still ? 0 : sin(t * 13) * .34 * ease(max(0, sin(t * .8))) }

    if (mode === 'idle') {
      if (still) return base
      return { ...base, headY: sin(t * .42) * .24 + sin(t * .19 + 2) * .14, neckY: sin(t * .42) * .12, headX: sin(t * .6) * .03, headZ: sin(t * .31) * .07,
        jawX: (.5 + .5 * sin(ch)) * .13 * chew, jawZ: cos(ch) * .16 * chew, hip: sin(t * .45) * .010 }
    }
    if (mode === 'walk') {
      if (still) return base
      // Quick short steps; the fleece bobs twice to every stride, just behind the feet.
      const c = this.stride * TAU * 1.85
      return { ...this.trot(base, c, .42, .80), y: -abs(sin(c)) * .014 + .010, sq: sin(c * 2 - 1.1) * .030, bodyZ: sin(c) * .045, hip: sin(c) * .014,
        neckX: sin(c * 2 + .9) * .05, headX: -sin(c * 2 + .4) * .06, headZ: -sin(c) * .05, earLz: sin(c * 2 - .6) * .22, earRz: -sin(c * 2 - .6) * .22, tailZ: sin(c * 2) * .25 }
    }
    if (mode === 'eat') {
      const rip = still ? 0 : sin(t * TAU * 2.1), tug = still ? 0 : ease(max(0, sin(t * 2.6)))
      return { ...base, fwd: .14, bodyX: .13, neckX: .98 + tug * .05, headX: -.10 - tug * .16, headY: still ? 0 : sin(t * .9) * .14, headZ: tug * .08 * (r > .5 ? 1 : -1), jawX: (.5 + .5 * rip) * (still ? 0 : .17), jawZ: still ? 0 : cos(t * TAU * 2.1) * .08, y: .012,
        legFL: -.08, legFR: .05, shinFL: .05, earLz: .14, earRz: -.14, tailZ: still ? 0 : sin(t * 19) * .45 }
    }
    if (mode === 'petted') return this.pettedQuad(base, still)
    if (mode === 'greet') {
      // Chin up and a good long baa that shakes the ears.
      const n = still ? 0 : ease(min(1, this.since / .3)), baa = still ? 0 : held(this.since % 1.2, .12, .85, .3), shake = baa * sin(t * 46)
      return { ...base, neckX: -.14 * n - baa * .08, headX: -.10 * n - baa * .16 + shake * .025, headZ: .10 * n * (hash(this.phase) > .5 ? 1 : -1), jawX: baa * .42 + shake * .04,
        earLz: -.10 * n + shake * .12, earRz: .10 * n + shake * .12, tailZ: still ? 0 : sin(t * 21) * .55, sq: base.sq! + baa * .02 }
    }
    // Happy: boing, boing, boing, on four straight legs, as lambs do.
    if (still) return { ...base, neckX: -.08, headX: -.10 }
    const len = .46, n = Math.floor(this.since / len), h = (this.since / len) % 1, side = n % 2 ? -1 : 1, a = max(0, (h - .16) / .84), up = h > .16 ? 4 * a * (1 - a) : 0, land = bump(h, -.16, .22) + bump(h, .9, 1.1) * .5
    const p: BonePose = { ...base, y: up * .24 - land * .045, sq: up * .07 - land * .13, bodyX: cos(h * TAU) * .07, bodyZ: up * .09 * side, bodyY: up * .20 * side, neckX: land * .12 - up * .08, headX: -up * .14, headZ: -up * .16 * side,
      earLz: -up * .55 + land * .4, earRz: up * .55 - land * .4, tailZ: sin(this.t * 26) * .5, jawX: up * .12, blink: up * .7 }
    for (const l of LEGS) { p['leg' + l] = up * (l[0] === 'F' ? -.16 : .16) - land * .22; p['shin' + l] = land * .44 }
    return p
  }

  protected override driven(d: Drive): BonePose {
    const h = d.headPitch, p = super.driven(d)
    return { ...p, neckX: h * 1.06, headX: -h * .06 + lookUp(h), bodyX: max(0, h) * .12, bodyZ: d.roll + d.legSwing * .12, sq: d.squash - 1 + abs(d.legSwing) * .05, jawX: max(0, h) * .10 }
  }
}

/**
 * The donkey: in no hurry, with ears that hold a conversation of their own
 * and a hind hoof that likes a rest. Same bones as the goat.
 */
export class DonkeyMotion extends QuadMotion {
  protected override pose(mode: AnimalMode, still: boolean): BonePose {
    const t = still ? 0 : this.t + this.phase
    const { u, r, r2, blink } = fidget(t * .85, this.phase, still)
    const breath = still ? 0 : sin(t * TAU * BREATH_HZ * .5)
    // Each ear turns and settles on its own, slowly, like two people nodding.
    const earL = still ? 0 : sin(t * .53 + 1) * .16 + (r < .45 ? bump(u, .1, .5) * .34 : 0), earR = still ? 0 : sin(t * .41) * .16 + (r2 < .45 ? bump(u, .45, .9) * .34 : 0)
    const swish = still ? 0 : sin(t * 4.6) * .55 * ease(max(0, sin(t * .62)))
    const base: BonePose = { blink, y: breath * .004, sq: breath * .007, earLz: earL, earRz: -earR, earLx: still ? 0 : sin(t * .37) * .16, earRx: still ? 0 : -sin(t * .37) * .16, tailZ: swish }

    if (mode === 'idle') {
      if (still) return base
      const cycle = 11, n = Math.floor(t / cycle), rest = held((t % cycle) / cycle, .25, .85, .12), left = hash(n + this.phase) > .5, leg = left ? 'BL' : 'BR'
      const nod = r > .7 ? sin(bump(u, .2, .8) * PI * 2) * .07 : 0
      return { ...base, neckX: .05 + sin(t * .5) * .03 + nod, headX: sin(t * .5 + .5) * .05 + nod, headY: sin(t * .34) * .24, neckY: sin(t * .34) * .14, headZ: sin(t * .27) * .06,
        hip: rest * (left ? .030 : -.030), bodyZ: rest * (left ? -.030 : .030), ['leg' + leg]: -rest * .22, ['shin' + leg]: rest * .52 }
    }
    if (mode === 'walk') {
      if (still) return base
      // A plod: long slow steps, and the whole head nods each one.
      const c = this.stride * TAU * 1.15
      return { ...this.trot(base, c, .44, .85), y: -abs(sin(c)) * .016 + .010, bodyZ: sin(c) * .034, bodyY: cos(c) * .030, hip: sin(c) * .020, neckX: .08 + sin(c * 2 + .5) * .085, headX: -sin(c * 2 + .1) * .05, headZ: -sin(c) * .04,
        earLx: -.10 - sin(c * 2 - .5) * .20, earRx: -.10 - sin(c * 2 - .5) * .20, earLz: earL * .5 + .08, earRz: -earR * .5 - .08, tailZ: sin(c) * .34 }
    }
    if (mode === 'eat') {
      const ch = t * TAU * 1.25, lift = still ? 0 : ease(max(0, sin(t * .95 - .6)))
      return { ...base, fwd: .04, bodyX: .07, neckX: 1.20 - lift * .16, headX: -.30 + lift * .10, headZ: still ? 0 : sin(t * .7) * .05, jawX: (.5 + .5 * sin(ch)) * (still ? 0 : .17), jawZ: still ? 0 : cos(ch) * .15, y: .002,
        earLx: -.28 + sin(ch) * .03, earRx: -.22 - sin(ch) * .03, earLz: earL + .12, earRz: -earR - .12, legFL: -.14, legFR: .07, shinFL: .08, legBL: -.05, legBR: -.05 }
    }
    if (mode === 'petted') return this.pettedQuad(base, still)
    if (mode === 'greet') {
      // Ears forward, nose out... then "hee", and "haw".
      const n = still ? 0 : ease(min(1, this.since / .4)), v = this.since % 1.2, hee = still ? 0 : bump(v, .30, .62), haw = still ? 0 : bump(v, .64, 1.08)
      return { ...base, neckX: -.06 * n - hee * .20 + haw * .10, headX: -.06 * n - hee * .34 + haw * .04, headZ: .12 * n * (r > .5 ? 1 : -1), jawX: hee * .42 + haw * .30, sq: base.sq! + hee * .03 - haw * .02,
        earLx: .22 * n - hee * .40, earRx: .26 * n - hee * .40, earLz: -.08 * n, earRz: .08 * n, tailZ: still ? 0 : sin(t * 10) * .5 }
    }
    // Happy: a toss of the head, then a great happy bray, a front hoof lifting with it.
    if (still) return { ...base, neckX: -.24, headX: -.16, jawX: .24, earLx: .18, earRx: .18 }
    const h = (this.since / .92) % 1, n = Math.floor(this.since / .92), side = n % 2 ? -1 : 1
    const toss = bump(h, .02, .40), hee = bump(h, .30, .62), haw = bump(h, .58, .98)
    return { ...base, y: toss * .03, bodyX: -toss * .10, neckX: -toss * .42 - hee * .16 + haw * .06, headX: -toss * .30 - hee * .26 + haw * .02, headZ: toss * .20 * side, headY: toss * .16 * side,
      jawX: toss * .10 + hee * .44 + haw * .32, sq: hee * .03 - haw * .02, earLx: -toss * .25 - hee * .35 + haw * .20, earRx: -toss * .25 - hee * .35 + haw * .20, earLz: toss * .2, earRz: -toss * .2,
      tailZ: sin(this.t * 14) * .45, tailX: hee * .4, blink: hee * .6, legFL: -toss * .55 - hee * .2, shinFL: toss * 1.1 + hee * .5 }
  }

  protected override driven(d: Drive): BonePose {
    const h = d.headPitch, a = d.legSwing, p = super.driven(d)
    return { ...p, neckX: h * 1.34 + abs(a) * .12, headX: -h * .26 + lookUp(h), bodyX: max(0, h) * .07, earLx: -max(0, h) * .30 - abs(a) * .25, earRx: -max(0, h) * .26 - abs(a) * .25, tailZ: d.tailFlick + a * .4, jawX: max(0, h) * .08 }
  }
}

/**
 * The guinea pig: a potato in a hurry. Its legs are a blur, its back half
 * follows its front half, and when it is pleased it goes off like popcorn.
 * Bones: body, rump, head, nose, ear L R, leg FL FR BL BR.
 */
export class GuineaPigMotion extends AnimalMotion {
  private readonly bodyY = this.bone.body!.position.y

  protected pose(mode: AnimalMode, still: boolean): BonePose {
    const t = still ? 0 : this.t + this.phase
    const { u, r, blink } = fidget(t * 1.15, this.phase, still)
    const sniff = still ? 0 : sin(t * 29) * ease(max(0, sin(t * 1.3))), breath = still ? 0 : sin(t * TAU * BREATH_HZ * 1.4)
    const base: BonePose = { blink, nose: sniff, sq: breath * .020, earLz: still || r > .5 ? 0 : sin(bump(u, .1, .3) * PI * 2) * .4, earRz: still || r < .5 ? 0 : sin(bump(u, .6, .8) * PI * 2) * .4 }

    if (mode === 'idle') {
      if (still) return base
      // Sits like a loaf, then shuffles round a little and settles again with a wriggle.
      const cycle = 5.4, n = Math.floor(t / cycle), q = (t % cycle) / cycle, wriggle = hash(n + this.phase) > .4 ? held(q, .55, .85, .2) : 0
      return { ...base, headY: sin(t * .8) * .24 + sin(t * .33) * .14, headX: sin(t * 1.1) * .05 - bump(u, .55, .9) * .12, headZ: sin(t * .5) * .08, rumpY: wriggle * sin(t * 19) * .16, rumpZ: wriggle * sin(t * 19 + 1) * .12, y: -wriggle * .006 }
    }
    if (mode === 'walk') {
      if (still) return base
      const c = this.stride * TAU * 3.1
      const p: BonePose = { ...base, y: abs(sin(c)) * .012, bodyY: sin(c) * .06, rumpY: -sin(c - .7) * .17, rumpZ: cos(c) * .06, bodyX: sin(c * 2) * .025, headY: -sin(c) * .08, headX: -.04 + sin(c * 2 + .5) * .05, earLz: abs(sin(c)) * .25, earRz: -abs(sin(c)) * .25, sz: sin(c * 2) * .025 }
      ;[0, PI, PI, 0].forEach((at, i) => { p['leg' + LEGS[i]] = -sin(c + at) * .75; p['up' + LEGS[i]] = max(0, cos(c + at)) })
      return p
    }
    if (mode === 'eat') {
      const nib = still ? 0 : sin(t * TAU * 5), pull = still ? 0 : ease(max(0, sin(t * 1.9)))
      return { ...base, fwd: .10, nose: nib * 1.3, bodyX: .10, headX: .26 - pull * .26 + nib * .035, headZ: pull * .10 * (r > .5 ? 1 : -1), y: -.004, rumpY: still ? 0 : sin(t * 7) * .05, earLz: nib * .06, earRz: -nib * .06 }
    }
    if (mode === 'petted') {
      // Flat and contented, eyes half shut, nose still at last.
      const { lean, bliss, side } = this.pet
      return { ...base, nose: 0, blink: .55 + .45 * bliss, sq: (base.sq ?? 0) - .03, y: -.004, headX: .10 + .05 * bliss, headY: side * .16 * lean, headZ: side * .08 * lean,
        bodyZ: -side * .05 * lean, earLz: .22, earRz: -.22, rumpY: 0 }
    }
    if (mode === 'greet') {
      // Front paws off the ground and a wheek with the whole body in it.
      const n = still ? 0 : ease(min(1, this.since / .25)), wheek = still ? 0 : bump(this.since % .6, .08, .42)
      return { ...base, nose: wheek * 2, bodyX: -.34 * n - wheek * .08, headX: -.10 * n - wheek * .16, headZ: .10 * n * (r > .5 ? 1 : -1), y: .034 * n, sz: wheek * .05, rumpX: .36 * n,
        legFL: -.5 * n, legFR: -.2 * n, legBL: .14 * n, legBR: .14 * n, rumpY: still ? 0 : sin(t * 22) * .10, earLz: wheek * .4, earRz: -wheek * .4 }
    }
    // Happy: popcorning. Little leaps with no warning, each with a twist in a different direction.
    if (still) return { ...base, headX: -.14, earLz: .2, earRz: -.2 }
    const len = .46, n = Math.floor(this.since / len), h = (this.since / len) % 1, k = .65 + hash(n + this.phase) * .5, turn = (hash(n * 3 + this.phase) > .5 ? 1 : -1)
    const a = max(0, (h - .18) / .82), up = h > .18 ? 4 * a * (1 - a) * k : 0, land = bump(h, -.18, .24)
    const p: BonePose = { ...base, y: up * .20 - land * .016, sq: up * .08 - land * .17, sz: up * .06, bodyX: -cos(a * PI) * .30 * min(1, up * 3), bodyZ: up * .30 * turn, bodyY: up * .38 * turn, rumpY: -up * .55 * turn, rumpX: up * .18, headX: -up * .24, headZ: -up * .25 * turn, headY: up * .3 * turn,
      earLz: -up * .7 + land * .3, earRz: up * .7 - land * .3, blink: up * .5 }
    for (const l of LEGS) p['leg' + l] = up * (l[0] === 'F' ? -.8 : .9)
    return p
  }

  /** Mopey: hunched low, head down, the wriggles gone. Cheerful: ears up. */
  protected override mood(p: BonePose, s: number): void {
    const m = max(0, -s), c = max(0, s)
    p.headX = (p.headX ?? 0) + .14 * m
    p.sq = (p.sq ?? 0) - .04 * m
    p.y = (p.y ?? 0) - .004 * m
    p.rumpY = (p.rumpY ?? 0) * (1 - .8 * m)
    p.earLz = (p.earLz ?? 0) + .20 * m - .10 * c
    p.earRz = (p.earRz ?? 0) - .20 * m + .10 * c
  }

  protected driven(d: Drive): BonePose {
    const { headPitch: h, legSwing: a } = d, dip = max(0, h)
    const p: BonePose = { bodyX: dip * .36, headX: dip * .62 + min(0, h) + lookUp(h) * .8, rumpX: -dip * .14, y: d.dy, sq: d.squash - 1, bodyZ: d.roll, bodyY: a * .12, rumpY: d.tailFlick * .8 - a * .26, rumpZ: d.tailFlick * .4, nose: d.earFlick * 5, earLz: d.earFlick + abs(a) * .3, earRz: -d.earFlick - abs(a) * .3 }
    LEGS.forEach((l, i) => { const s = i === 0 || i === 3 ? a : -a; p['leg' + l] = s * 1.3; p['up' + l] = max(0, -s) * 1.6 })
    return p
  }

  protected apply(p: BonePose): void {
    const b = this.bone, v = (k: string) => p[k] ?? 0, sq = v('sq')
    b.body!.position.y = this.bodyY + v('y')
    b.body!.position.z = v('fwd')
    b.body!.rotation.set(v('bodyX'), v('bodyY'), v('bodyZ'))
    b.body!.scale.set(1 - sq * .5 - v('sz') * .4, 1 + sq, 1 - sq * .3 + v('sz'))
    b.rump!.rotation.set(v('rumpX'), v('rumpY'), v('rumpZ'))
    b.head!.rotation.set(v('headX'), v('headY'), v('headZ'))
    b.nose!.rotation.x = v('nose') * .09
    b.nose!.scale.setScalar(1 + v('nose') * .03)
    b.earL!.rotation.z = v('earLz'); b.earR!.rotation.z = v('earRz')
    for (const l of LEGS) {
      const leg = b['leg' + l]!
      leg.rotation.x = v('leg' + l) - v('bodyX')
      leg.scale.y = 1 - v('up' + l) * .3 // no knee to bend, so a lifted foot tucks up into the fur
    }
    this.blink(v('blink'))
  }
}
