/**
 * Payoff plumbing — the small pieces every room's finish is made from.
 *
 *   motion    closed-form damped swing (bell, clapper) and the lever's throw,
 *             both restartable from wherever they are, so a rapid second press
 *             carries on from the current pose instead of jumping
 *   actors    an animal visiting the bench, posed by plain numbers
 *   director  plays ONE scene at a time from `tick(dt)`, can be skipped at once
 *             or cancelled, and always resolves its promise exactly once
 *
 * Nothing here knows about the maths, or about right and wrong. A scene is
 * handed actors, containers and units; the view decides whether to ask.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import { vertexMat } from '../palette'
import { buildAnimal } from '../models/animals'
import type { AnimalRig } from '../models/animals'

export const PF = feel.payoff

// ---------------------------------------------------------------------------
// Easing
// ---------------------------------------------------------------------------

export const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t)
/** 0 until `from`, 1 from `to`, linear between. */
export const seg = (t: number, from: number, to: number): number => clamp01((t - from) / (to - from))
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const smooth = (t: number): number => t * t * (3 - 2 * t)
export const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3)
export const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOutBack = (t: number, s = 1.4): number => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2)

// ---------------------------------------------------------------------------
// Press motion: the bell and the lever
// ---------------------------------------------------------------------------

/**
 * A damped oscillation about zero, in closed form: exact at any frame time and
 * exactly zero at the end. `kick` adds an impulse to wherever it currently is.
 */
export class DampedSwing {
  value = 0
  velocity = 0
  /** Milliseconds since the last kick; Infinity once at rest. */
  private age = Infinity
  private x0 = 0
  private v0 = 0
  private readonly decay: number
  private readonly omega: number

  constructor(
    hz: number,
    private readonly settleMs: number,
  ) {
    this.omega = 2 * Math.PI * hz
    // Amplitude is down to 2% when it is declared at rest.
    this.decay = Math.log(50) / (settleMs / 1000)
  }

  get live(): boolean {
    return this.age < this.settleMs
  }

  /** `amplitude` is the peak swing (radians) the impulse gives from rest. */
  kick(amplitude: number): void {
    this.x0 = this.value
    this.v0 = this.velocity + amplitude * this.omega
    this.age = 0
  }

  step(ms: number): void {
    if (this.age >= this.settleMs) return
    this.age += ms
    if (this.age >= this.settleMs) {
      this.value = 0
      this.velocity = 0
      return
    }
    const t = this.age / 1000
    const e = Math.exp(-this.decay * t)
    const k = (this.v0 + this.decay * this.x0) / this.omega
    const c = Math.cos(this.omega * t)
    const s = Math.sin(this.omega * t)
    this.value = e * (this.x0 * c + k * s)
    this.velocity = e * (-this.decay * (this.x0 * c + k * s) + (-this.x0 * this.omega * s + k * this.omega * c))
  }

  reset(): void {
    this.value = 0
    this.velocity = 0
    this.age = Infinity
  }
}

/** The lever handle: thrown over, held a beat, back up with a small settle. */
export class LeverThrow {
  /** Radians away from the resting angle. */
  value = 0
  private age = Infinity
  private from = 0

  get live(): boolean {
    return this.age < PF.lever.throwMs + PF.lever.holdMs + PF.lever.backMs
  }

  kick(): void {
    this.from = this.value
    this.age = 0
  }

  step(ms: number): void {
    const { throwMs, holdMs, backMs, throwRad } = PF.lever
    if (this.age >= throwMs + holdMs + backMs) return
    this.age += ms
    if (this.age >= throwMs + holdMs + backMs) {
      this.value = 0
      return
    }
    if (this.age < throwMs) this.value = lerp(this.from, throwRad, easeOut(this.age / throwMs))
    else if (this.age < throwMs + holdMs) this.value = throwRad
    else this.value = throwRad * (1 - easeOutBack(seg(this.age, throwMs + holdMs, throwMs + holdMs + backMs), 1.1))
  }

  reset(): void {
    this.value = 0
    this.age = Infinity
  }
}

// ---------------------------------------------------------------------------
// Shared materials and geometry for payoff props
// ---------------------------------------------------------------------------

/** Geometry made for a payoff, owned by the scene that made it. */
export class Owned {
  private readonly list: THREE.BufferGeometry[] = []
  track(g: THREE.BufferGeometry): THREE.BufferGeometry {
    this.list.push(g)
    return g
  }
  dispose(): void {
    for (const g of this.list) g.dispose()
    this.list.length = 0
  }
}

// ---------------------------------------------------------------------------
// Animals
// ---------------------------------------------------------------------------

/**
 * How tall an animal stands against the width of the bowl it visits, by body
 * shape. Heights come from the rig as built; a goat is a head taller than a hen.
 */
const HEIGHT_VS_BOWL: Record<string, number> = {
  goat: 0.7,
  sheep: 0.75,
  donkey: 1.0,
  rabbit: 0.72,
  'guinea-pig': 0.5,
  chicken: 0.68,
  duck: 0.62,
}

export type AnimalKind = 'quad' | 'rabbit' | 'bird'
export function animalKind(modelId: string): AnimalKind {
  if (modelId === 'rabbit') return 'rabbit'
  if (modelId === 'chicken' || modelId === 'duck') return 'bird'
  if (modelId === 'goat' || modelId === 'sheep' || modelId === 'donkey' || modelId === 'guinea-pig') return 'quad'
  return 'bird' // unknown models fall back to the hen in `buildAnimal`
}

/** The pose an actor is given each frame; anything left out is at rest. */
export interface Pose {
  x: number
  y: number
  z: number
  yaw: number
  headPitch?: number
  bodyDy?: number
  bodyRoll?: number
  bodySquash?: number
  legSwing?: number
  earFlick?: number
  tailFlick?: number
  tailLift?: number
}

export class AnimalActor {
  readonly rig: AnimalRig
  readonly kind: AnimalKind
  readonly scale: number
  /** The head pivot's offset from the root at scale 1, facing +z. */
  readonly headOffset: THREE.Vector3
  readonly height: number

  constructor(
    readonly modelId: string,
    variant: number,
    /** Width of the thing this animal stands at; its height follows from the species. */
    againstWidth: number,
  ) {
    this.rig = buildAnimal(modelId, variant)
    this.kind = animalKind(modelId)
    this.rig.root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(this.rig.root)
    const natural = Math.max(0.2, box.max.y - box.min.y)
    const factor = HEIGHT_VS_BOWL[modelId] ?? 0.7
    this.scale = (againstWidth * PF.visit.fit * factor) / natural
    this.height = natural * this.scale
    this.headOffset = this.rig.head.getWorldPosition(new THREE.Vector3())
    this.rig.root.scale.setScalar(this.scale)
  }

  get root(): THREE.Group {
    return this.rig.root
  }

  /** The scene says what, in plain numbers; the animal answers with its whole body. */
  pose(p: Pose): void {
    const { root, motion } = this.rig
    root.position.set(p.x, p.y, p.z)
    root.rotation.y = p.yaw
    motion.drive({
      headPitch: p.headPitch ?? 0,
      legSwing: p.legSwing ?? 0,
      earFlick: p.earFlick ?? 0,
      tailFlick: p.tailFlick ?? 0,
      tailLift: p.tailLift ?? 0,
      roll: p.bodyRoll ?? 0,
      squash: p.bodySquash ?? 1,
      dy: p.bodyDy ?? 0,
    })
  }

  dispose(): void {
    this.rig.root.removeFromParent()
    // Geometry and material are shared; only the skeleton belongs to this animal.
    this.rig.sculpt.mesh.skeleton.dispose()
  }
}

// ---------------------------------------------------------------------------
// Scenes and the director
// ---------------------------------------------------------------------------

/**
 * A scene is a pure function of time: `update(ms)` puts the world exactly as it
 * is `ms` into the scene. Playing is ticking time forward; skipping is jumping
 * to the end; reduced motion is jumping to the end and holding. Sounds fire when
 * time first passes their moment, once.
 */
export interface Scene {
  readonly durationMs: number
  update(ms: number): void
  dispose(): void
}

export interface SceneContext {
  group: THREE.Group
  sound(patchId: string): void
  /** True while a close-up is open: actors then need camera layer 1 too. */
  closeUp(): boolean
  /** The span of bench-level x the camera can see at depth z (group coordinates). */
  span(z: number): { min: number; max: number }
}

export class Director {
  private scene: Scene | null = null
  private age = 0
  private holdMs = 0
  private reduced: boolean
  private done: (() => void) | null = null
  private promise: Promise<void> | null = null

  constructor(
    private readonly ctx: SceneContext,
    reduced: boolean,
  ) {
    this.reduced = reduced
  }

  get active(): boolean {
    return this.scene !== null
  }

  setReduced(on: boolean): void {
    this.reduced = on
    if (on && this.scene) this.finishNow()
  }

  /** Start a scene. Anything still playing is ended first. */
  play(make: () => Scene): Promise<void> {
    this.finishNow()
    let scene: Scene
    try {
      scene = make()
    } catch (e) {
      // A scene that cannot be built never holds the job up.
      return Promise.resolve()
    }
    this.scene = scene
    this.age = 0
    this.promise = new Promise<void>((resolve) => {
      this.done = resolve
    })
    if (this.ctx.closeUp()) this.ctx.group.traverse((o) => o.layers.enable(1))
    if (this.reduced) {
      this.safe(() => scene.update(scene.durationMs))
      this.holdMs = PF.reducedHoldMs
    } else {
      this.safe(() => scene.update(0))
      this.holdMs = 0
    }
    return this.promise
  }

  tick(dtSeconds: number): void {
    const scene = this.scene
    if (!scene) return
    const ms = dtSeconds * 1000
    if (this.reduced) {
      this.holdMs -= ms
      if (this.holdMs <= 0) this.end()
      return
    }
    this.age += ms
    if (this.age >= scene.durationMs) {
      this.safe(() => scene.update(scene.durationMs))
      this.end()
      return
    }
    this.safe(() => scene.update(this.age))
  }

  /** Jump to the end state and finish, at once. */
  finishNow(): void {
    const scene = this.scene
    if (!scene) return
    this.safe(() => scene.update(scene.durationMs))
    this.end()
  }

  /** Stop without ceremony (undo, relayout, teardown): dispose and resolve. */
  cancel(): void {
    this.end()
  }

  private safe(fn: () => void): void {
    try {
      fn()
    } catch (e) {
      // A faulty scene is dropped on the spot; the job carries on regardless.
      const scene = this.scene
      this.scene = null
      try {
        scene?.dispose()
      } catch {
        /* nothing left to do */
      }
      this.resolve()
    }
  }

  private end(): void {
    const scene = this.scene
    this.scene = null
    try {
      scene?.dispose()
    } catch {
      /* disposal must never stop the job */
    }
    this.resolve()
  }

  private resolve(): void {
    const done = this.done
    this.done = null
    this.promise = null
    done?.()
  }
}

// ---------------------------------------------------------------------------
// Where the camera can see
// ---------------------------------------------------------------------------

const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const ray = new THREE.Raycaster()
const hit = new THREE.Vector3()

/**
 * The span of x, at bench level and depth `z`, that the camera can see (with the
 * stage group sitting `benchY` above the room's floor). Used to start things
 * just beyond the edge of the picture, wherever that is on this screen.
 */
export function visibleSpan(camera: THREE.Camera, benchY: number, z: number): { min: number; max: number } {
  const probe = new THREE.Vector3(0, benchY, z).project(camera)
  plane.constant = -benchY
  const edge = (ndcX: number): number => {
    ray.setFromCamera(new THREE.Vector2(ndcX, probe.y), camera)
    return ray.ray.intersectPlane(plane, hit) ? hit.x : ndcX * 4
  }
  return { min: edge(-1.0), max: edge(1.0) }
}
