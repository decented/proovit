/**
 * The scenes a room can play once its job is finished.
 *
 *   VisitScene   an animal of one species comes to each container, dips its head,
 *                eats (or drinks, or settles on a nest) and finishes happy
 *   BeddingScene each container's pieces shrink away and a fluffed bed takes
 *                their place
 *   CartScene    full containers get their lids, gather on a cart and roll off
 *   HenScene     the egg tray bounces once and a hen pops up behind it
 *
 * Every scene is a pure function of time (see `Scene`), built from containers,
 * units and actors. None of them knows what the job was about, or whether the
 * child got it right: the view only asks for one when it wants one.
 */

import * as THREE from 'three'
import { mergeSculpts, sculptMesh, type SculptData } from '../sculpt'
import cartBar from '../sculpt/data/cartBar.json'
import cartBed from '../sculpt/data/cartBed.json'
import cartWheel from '../sculpt/data/cartWheel.json'
import strawBed from '../sculpt/data/strawBed.json'
import {
  AnimalActor,
  Owned,
  PF,
  clamp01,
  easeInOut,
  easeOut,
  easeOutBack,
  lerp,
  seg,
  smooth,
} from './payoff'
import type { Scene, SceneContext } from './payoff'

// ---------------------------------------------------------------------------
// Pieces, stations and lids as scenes see them
// ---------------------------------------------------------------------------

/** A unit standing in a container, with where it was put. */
export interface PieceRef {
  m: THREE.Mesh
  base: THREE.Vector3
  scale: number
  /** Distance from the piece's origin down to what it stands on, at scale 1. */
  bh: number
}

export function pieceRef(m: THREE.Mesh): PieceRef {
  return {
    m,
    base: m.position.clone(),
    scale: (m.userData.restScale as number | undefined) ?? m.scale.x,
    bh: (m.userData.baseHeight as number | undefined) ?? 0,
  }
}

/** Shrink pieces in place, standing on what they stood on: `mass` of them are left. */
function eatPieces(pieces: readonly PieceRef[], mass: number): void {
  pieces.forEach((p, i) => {
    const s = clamp01(mass - i)
    p.m.visible = s > 0.001
    p.m.scale.setScalar(Math.max(0.0001, p.scale * s))
    p.m.position.set(p.base.x, p.base.y - p.bh * p.scale * (1 - s), p.base.z)
  })
}

/** Put pieces back as they were, then hide them: the room closes on an empty container. */
function clearPieces(pieces: readonly PieceRef[]): void {
  for (const p of pieces) {
    p.m.position.copy(p.base)
    p.m.scale.setScalar(p.scale)
    p.m.visible = false
  }
}

/** A container (bowl, nest, pail, crate) as a scene needs to see it. */
export interface Station {
  id: string
  /** Centre on the bench, in group coordinates. */
  x: number
  z: number
  /** Half its footprint. */
  rx: number
  rz: number
  /** How high its rim stands above the bench. */
  rimY: number
  pieces: readonly PieceRef[]
}

/** A lid the renderer owns; the scene says how far shut it is, 0 (up) to 1 (shut). */
export interface LidHandle {
  set(closed: number): void
}

export interface CartLoad extends Station {
  obj: THREE.Object3D
  /** The container's base position, so the scene can move it and put the rest of it back. */
  base: THREE.Vector3
  lid: LidHandle
}

const once = (fired: Set<string>, key: string, on: boolean, fn: () => void): void => {
  if (on && !fired.has(key)) {
    fired.add(key)
    fn()
  }
}

// ---------------------------------------------------------------------------
// Visit: animals come to their bowls
// ---------------------------------------------------------------------------

export interface VisitSpec {
  modelId: string
  mode: 'eat' | 'drink' | 'nest'
  /** Sound ids, chosen by the view: the animal's own voice, and a munch or sip. */
  voice?: string
  chew?: string
}

export class VisitScene implements Scene {
  readonly durationMs: number
  private readonly actors: AnimalActor[] = []
  private readonly fired = new Set<string>()
  private readonly delay: number[]
  private readonly from: { x: number; yaw: number }[] = []
  private readonly at: { x: number; z: number }[] = []
  private readonly enterMs: number
  private readonly bodyMs: number
  private readonly endMs: number
  private readonly bites: number
  private readonly biteMs: number

  constructor(
    private readonly ctx: SceneContext,
    private readonly stations: readonly Station[],
    private readonly spec: VisitSpec,
  ) {
    const V = PF.visit
    const nest = spec.mode === 'nest'
    this.enterMs = nest ? PF.nest.enterMs : V.enterMs
    this.bites = spec.mode === 'drink' ? V.sips : V.bites
    this.biteMs = spec.mode === 'drink' ? V.sipMs : V.biteMs
    this.bodyMs = nest ? PF.nest.settleMs : this.bites * this.biteMs
    this.endMs = nest ? PF.nest.flutterMs + PF.nest.holdMs : V.finishMs
    const stagger = Math.min(V.staggerMs, 260 / Math.max(1, stations.length - 1))
    this.delay = stations.map((_, i) => i * stagger)
    this.durationMs = Math.max(...this.delay, 0) + this.enterMs + this.bodyMs + this.endMs

    const midX = stations.reduce((a, s) => a + s.x, 0) / Math.max(1, stations.length)
    stations.forEach((st, i) => {
      const actor = new AnimalActor(spec.modelId, i, st.rx * 2)
      this.actors.push(actor)
      ctx.group.add(actor.root)
      // Standing behind the bowl with its head over the far rim; or, on a nest,
      // sitting in it. The head pivot sits a little way past the bowl's back edge.
      const z = nest ? st.z : st.z - st.rz * 0.3 - actor.headOffset.z * actor.scale
      this.at.push({ x: st.x, z })
      // Each comes in from the side it is nearer to; the middle ones alternate.
      const side = Math.abs(st.x - midX) < 0.05 ? (i % 2 === 0 ? -1 : 1) : st.x < midX ? -1 : 1
      const span = ctx.span(z)
      const reach = actor.height * 0.6 + V.sidePad
      const x0 = side < 0 ? span.min - reach : span.max + reach
      this.from.push({ x: x0, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2 })
    })
  }

  update(ms: number): void {
    const V = PF.visit
    const fired = this.fired
    const first = this.enterMs
    // The group's own sounds, once: a munch at each bite, the voice as it finishes.
    if (this.spec.chew && this.spec.mode !== 'nest') {
      for (let b = 0; b < this.bites; b++) {
        once(fired, 'chew' + b, ms >= first + b * this.biteMs + this.biteMs * 0.4, () => this.ctx.sound(this.spec.chew!))
      }
    }
    once(fired, 'voice', ms >= first + this.bodyMs, () => this.spec.voice && this.ctx.sound(this.spec.voice))

    this.stations.forEach((st, i) => {
      const actor = this.actors[i]!
      const to = this.at[i]!
      const from = this.from[i]!
      const t = ms - this.delay[i]!
      const nest = this.spec.mode === 'nest'
      const s = actor.scale
      if (t < 0) {
        actor.root.visible = false
        return
      }
      actor.root.visible = true

      // ---- coming in -------------------------------------------------------
      const u = seg(t, 0, this.enterMs)
      if (u < 1) {
        const e = 1 - Math.pow(1 - u, 1.7)
        const phase = (t / 1000) * Math.PI * 2 * V.trotHz
        const stride = Math.max(0.2, Math.pow(1 - u, 0.5))
        const hop = actor.kind === 'rabbit' ? Math.abs(Math.sin(phase * 0.5)) * 0.1 * s * 2.4 : Math.abs(Math.sin(phase)) * V.bobM * s * 2.2
        const arc = nest ? Math.sin(Math.PI * easeOut(u)) * actor.height * 0.55 : 0
        actor.pose({
          x: lerp(from.x, to.x, e),
          y: hop * (0.3 + 0.7 * stride) + arc,
          z: to.z,
          yaw: lerp(from.yaw, 0, smooth(seg(u, 1 - V.turnFrac, 1))),
          legSwing: Math.sin(phase) * 0.55 * stride,
          bodyDy: 0,
          tailFlick: Math.sin(phase * 1.3) * 0.1,
        })
        if (!nest) eatPieces(st.pieces, st.pieces.length)
        return
      }

      // ---- eating, drinking or settling ------------------------------------
      const body = t - this.enterMs
      const N = st.pieces.length
      if (body < this.bodyMs) {
        const ramp = smooth(seg(body, 0, 140))
        if (nest) {
          const k = easeOut(seg(body, 0, this.bodyMs))
          actor.pose({
            x: to.x,
            y: lerp(actor.height * 0.0, -st.rimY * 0.35 * 0 - 0.02, k) - k * st.rimY * 0.0,
            z: to.z,
            yaw: 0,
            bodySquash: 1 - 0.14 * k,
            bodyRoll: Math.sin(k * Math.PI * 3) * 0.1 * (1 - k),
          })
          eatPieces(st.pieces, N * (1 - smooth(seg(body, 0, this.bodyMs * 0.8))))
        } else {
          const k = Math.min(this.bites - 1, Math.floor(body / this.biteMs))
          const p = (body - k * this.biteMs) / this.biteMs
          const sip = this.spec.mode === 'drink'
          const dip = V.dipRad * (sip ? 1.04 : 0.62 + 0.38 * Math.sin(Math.PI * p))
          const chew = sip ? 0 : Math.sin(p * Math.PI * 6) * V.chewRad * 0.4
          actor.pose({
            x: to.x,
            y: 0,
            z: to.z,
            yaw: 0,
            headPitch: (dip + chew) * ramp,
            bodyDy: -0.012 * s * ramp,
            earFlick: Math.sin(body / 70) * 0.04,
          })
          const mass = N * (1 - (k + smooth(seg(p, 0.3, 0.85))) / this.bites)
          eatPieces(st.pieces, Math.max(0, mass))
        }
        return
      }

      // ---- the happy finish ------------------------------------------------
      const f = seg(t - this.enterMs - this.bodyMs, 0, this.endMs)
      if (!nest) eatPieces(st.pieces, 0)
      else eatPieces(st.pieces, 0)
      const settle = 1 - smooth(seg(f, 0, 0.3))
      const ring = 1 - f
      const base = {
        x: to.x,
        y: nest ? -0.02 : 0,
        z: to.z,
        yaw: 0,
      }
      const pitch = (V.dipRad * 0.62 * settle - Math.sin(Math.PI * Math.min(1, f * 1.6)) * 0.16) * (nest ? 0 : 1)
      if (actor.kind === 'rabbit') {
        actor.pose({
          ...base,
          y: base.y + Math.abs(Math.sin(f * Math.PI * 2)) * V.hopM * s * ring,
          headPitch: pitch,
          earFlick: Math.sin(f * Math.PI * 7) * 0.45 * ring,
          tailFlick: Math.sin(f * Math.PI * 9) * 0.3 * ring,
          bodySquash: nest ? 0.86 : 1,
        })
      } else if (actor.kind === 'bird') {
        actor.pose({
          ...base,
          y: base.y + Math.abs(Math.sin(f * Math.PI * 3)) * V.hopM * 0.5 * s * ring,
          headPitch: pitch,
          bodyRoll: Math.sin(f * Math.PI * 10) * 0.24 * ring,
          tailLift: Math.sin(f * Math.PI * 4) * 0.4 * ring,
          tailFlick: Math.sin(f * Math.PI * 9) * 0.2 * ring,
          bodySquash: nest ? 0.86 : 1,
        })
      } else {
        actor.pose({
          ...base,
          headPitch: pitch,
          earFlick: Math.sin(f * Math.PI * 6) * 0.5 * ring,
          tailFlick: Math.sin(f * Math.PI * 8) * 0.5 * ring,
          tailLift: -0.2 * Math.sin(Math.PI * f),
        })
      }
    })

    // The end state is the bowls empty; the actors go with the scene.
    if (ms >= this.durationMs) for (const st of this.stations) clearPieces(st.pieces)
  }

  dispose(): void {
    for (const a of this.actors) a.dispose()
    this.actors.length = 0
    for (const st of this.stations) clearPieces(st.pieces)
  }
}

// ---------------------------------------------------------------------------
// Bedding: straw fluffs out into a bed where each bundle stood
// ---------------------------------------------------------------------------

export interface BeddingSpec {
  /** Sound id for the fluff, played once for the group. */
  sound?: string
}

export class BeddingScene implements Scene {
  readonly durationMs: number
  private readonly beds: THREE.Mesh[] = []
  private readonly fired = new Set<string>()
  private readonly stagger: number

  constructor(
    private readonly ctx: SceneContext,
    private readonly stations: readonly Station[],
    private readonly spec: BeddingSpec,
  ) {
    const B = PF.bedding
    this.stagger = Math.min(B.staggerMs, 240 / Math.max(1, stations.length - 1))
    this.durationMs = (stations.length - 1) * this.stagger + B.shrinkMs * 0.4 + B.fluffMs + B.holdMs
    for (const st of stations) {
      const bed = sculptMesh(strawBed as unknown as SculptData) // a metre to its edge
      bed.position.set(st.x, st.rimY * 0.45, st.z)
      bed.scale.setScalar(0.0001)
      bed.visible = false
      ctx.group.add(bed)
      this.beds.push(bed)
    }
  }

  update(ms: number): void {
    const B = PF.bedding
    once(this.fired, 'fluff', ms >= B.shrinkMs * 0.4, () => this.spec.sound && this.ctx.sound(this.spec.sound))
    this.stations.forEach((st, i) => {
      const t = ms - i * this.stagger
      const bed = this.beds[i]!
      // The bundles shrink away first, then the bed fluffs out in their place.
      eatPieces(st.pieces, st.pieces.length * (1 - smooth(seg(t, 0, B.shrinkMs))))
      const u = seg(t, B.shrinkMs * 0.4, B.shrinkMs * 0.4 + B.fluffMs)
      bed.visible = u > 0
      const g = easeOutBack(u, 1.9) * B.overshoot
      const k = Math.min(g, B.overshoot)
      bed.scale.set(st.rx * 0.84 * k, st.rx * 0.9 * (0.4 + 0.6 * k), st.rz * 0.84 * k)
      bed.rotation.y = (1 - easeOut(u)) * 0.5
    })
    if (ms >= this.durationMs) for (const st of this.stations) clearPieces(st.pieces)
  }

  dispose(): void {
    for (const bed of this.beds) bed.removeFromParent()
    this.beds.length = 0
    for (const st of this.stations) clearPieces(st.pieces)
  }
}

// ---------------------------------------------------------------------------
// The cart
// ---------------------------------------------------------------------------

const WHEEL_R = 0.12

/** The bed at the size of its load, with the draw-bar out in front: one mesh. */
function cartBody(width: number, depth: number): THREE.Mesh {
  return mergeSculpts([
    { data: cartBed as unknown as SculptData, at: new THREE.Matrix4().makeScale(width, 1, depth) },
    { data: cartBar as unknown as SculptData, at: new THREE.Matrix4().makeTranslation(width / 2, 0, 0) },
  ])
}

export interface CartSpec {
  /** Sounds, chosen by the view: a lid shutting, and the cart rolling away. */
  lidSound?: string
  rollSound?: string
}

interface Run {
  loads: CartLoad[]
  /** Where each load's x ends up once they have gathered. */
  gathered: number[]
  cx: number
  z: number
  width: number
  depth: number
  group: THREE.Group
  wheels: THREE.Mesh[]
  startX: number
  endX: number
}

export class CartScene implements Scene {
  readonly durationMs: number
  private readonly owned = new Owned()
  private readonly runs: Run[] = []
  private readonly fired = new Set<string>()
  private readonly all: CartLoad[]
  private readonly lidsEnd: number
  private readonly t = {
    hop: 0,
    rollIn: 0,
    settle: 0,
    out: 0,
  }

  constructor(
    private readonly ctx: SceneContext,
    loads: readonly CartLoad[],
    private readonly spec: CartSpec,
    /** How high the cart carries what it carries, so lifted crates clear it. */
    private readonly bedTop = WHEEL_R * 2,
  ) {
    const C = PF.cart
    this.all = [...loads]
    this.lidsEnd = C.lidMs + Math.max(0, loads.length - 1) * C.lidStaggerMs
    this.t.hop = this.lidsEnd
    this.t.rollIn = this.lidsEnd + 60
    this.t.settle = this.t.rollIn + C.rollInMs
    this.t.out = this.t.settle + 120 + C.holdMs
    this.durationMs = this.t.out + C.rollOutMs

    // Loads in rows; a run is a row's neighbours, and each run gets its own cart.
    const rows = new Map<string, CartLoad[]>()
    for (const l of loads) {
      const key = l.z.toFixed(2)
      rows.set(key, [...(rows.get(key) ?? []), l])
    }
    for (const row of rows.values()) {
      row.sort((a, b) => a.x - b.x)
      let run: CartLoad[] = []
      const flush = (): void => {
        if (run.length === 0) return
        this.runs.push(this.makeRun(run))
        run = []
      }
      for (const l of row) {
        const prev = run[run.length - 1]
        if (prev && l.x - prev.x > (prev.rx + l.rx) * 1.35) flush()
        run.push(l)
      }
      flush()
    }
  }

  private makeRun(run: CartLoad[]): Run {
    const first = run[0]!
    const last = run[run.length - 1]!
    const x0 = first.x - first.rx
    const x1 = last.x + last.rx
    // Gathering closes the gaps between them to a hand's width.
    const total = run.reduce((a, l) => a + l.rx * 2, 0) + (run.length - 1) * 0.04
    const cx = (x0 + x1) / 2
    let cursor = cx - total / 2
    const gathered = run.map((l) => {
      const x = cursor + l.rx
      cursor += l.rx * 2 + 0.04
      return x
    })
    const width = total + 0.3
    const depth = Math.max(...run.map((l) => l.rz * 2)) + 0.14
    const group = new THREE.Group()
    const body = cartBody(width, depth)
    this.owned.track(body.geometry)
    group.add(body)
    const wheels: THREE.Mesh[] = []
    for (const wx of [-width / 2 + 0.3, width / 2 - 0.3]) {
      const wheel = sculptMesh(cartWheel as unknown as SculptData)
      wheel.position.set(wx, WHEEL_R, depth / 2 + 0.02)
      group.add(wheel)
      wheels.push(wheel)
    }
    const span = this.ctx.span(first.z)
    const startX = span.min - width / 2 - 0.4
    const endX = span.max + width / 2 + 0.9
    group.position.set(startX, 0, first.z)
    group.visible = false
    this.ctx.group.add(group)
    return { loads: run, gathered, cx, z: first.z, width, depth, group, wheels, startX, endX }
  }

  update(ms: number): void {
    const C = PF.cart
    const fired = this.fired
    const lift = this.bedTop + 0.02
    // Lids drop first, one after another.
    this.all.forEach((l, i) => {
      const u = seg(ms, i * C.lidStaggerMs, i * C.lidStaggerMs + C.lidMs)
      l.lid.set(u >= 1 ? 1 : easeOut(u))
      once(fired, 'lid' + i, u >= 1, () => this.spec.lidSound && this.ctx.sound(this.spec.lidSound))
    })
    once(fired, 'roll', ms >= this.t.out, () => this.spec.rollSound && this.ctx.sound(this.spec.rollSound))

    for (const run of this.runs) {
      // The cart rolls in, waits, and rolls off the other way with its load.
      const inU = seg(ms, this.t.rollIn, this.t.rollIn + C.rollInMs)
      const outU = seg(ms, this.t.out, this.durationMs)
      const x = outU > 0 ? lerp(run.cx, run.endX, outU * outU) : lerp(run.startX, run.cx, easeOut(inU))
      run.group.visible = ms >= this.t.rollIn - 1 && x < run.endX - 0.01
      run.group.position.x = x
      const rolled = outU > 0 ? run.cx - run.startX + (x - run.cx) : x - run.startX
      for (const w of run.wheels) w.rotation.z = -rolled / WHEEL_R
      // A trundle: the whole cart bumps a little as it rolls.
      const bump = (inU > 0 && inU < 1) || outU > 0 ? Math.sin(ms / 38) * 0.009 * (outU > 0 ? Math.min(1, outU * 4) : 1) : 0
      run.group.position.y = Math.abs(bump)

      // The crates hop up, shuffle together, and come down on the bed.
      const hopU = seg(ms, this.t.hop, this.t.rollIn + 140)
      const downU = seg(ms, this.t.settle, this.t.settle + 120)
      const gatherU = smooth(seg(ms, this.t.hop, this.t.settle + 60))
      run.loads.forEach((l, i) => {
        const up = easeOut(hopU) * (lift + 0.16) - easeInOut(downU) * 0.16
        const dx = lerp(l.base.x, run.gathered[i]!, gatherU) - l.base.x + (x - run.cx) * (outU > 0 ? 1 : 0)
        const dy = up + (outU > 0 ? run.group.position.y : 0)
        const dz = 0
        l.obj.position.set(l.base.x + dx, l.base.y + dy, l.base.z + dz)
        for (const p of l.pieces) p.m.position.set(p.base.x + dx, p.base.y + dy, p.base.z + dz)
      })
    }
    if (ms >= this.durationMs) {
      for (const l of this.all) {
        l.obj.visible = false
        clearPieces(l.pieces)
      }
    }
  }

  dispose(): void {
    for (const run of this.runs) run.group.removeFromParent()
    this.runs.length = 0
    this.owned.dispose()
    for (const l of this.all) {
      l.obj.position.copy(l.base)
      l.obj.visible = false
      clearPieces(l.pieces)
    }
  }
}

// ---------------------------------------------------------------------------
// The egg room: a bounce and a hen
// ---------------------------------------------------------------------------

export interface HenSpec {
  modelId: string
  voice?: string
}

export interface HenRoom {
  /** Everything the tray's bounce lifts: the carton and the eggs in it. */
  bounce: readonly THREE.Object3D[]
  /** The carton, which stretches a touch at the top of the bounce. */
  carton: THREE.Object3D
  /** Where the tray stands: its width, and the z of its back edge. */
  width: number
  backZ: number
  /** The lid: shut it now (it takes `closeMs` on its own clock). */
  closeLid(): number
}

export class HenScene implements Scene {
  readonly durationMs: number
  private readonly hen: AnimalActor
  private readonly fired = new Set<string>()
  private readonly base: THREE.Vector3[]
  private readonly cartonScale: THREE.Vector3
  private readonly lidMs: number
  private readonly henZ: number

  constructor(
    private readonly ctx: SceneContext,
    private readonly room: HenRoom,
    private readonly spec: HenSpec,
  ) {
    const E = PF.egg
    this.lidMs = room.closeLid()
    this.durationMs = this.lidMs + E.bounceMs + E.henPopMs * 0.5 + E.henHoldMs
    this.hen = new AnimalActor(spec.modelId, 0, Math.min(room.width * 0.6, 1.6) * E.henFit / PF.visit.fit)
    ctx.group.add(this.hen.root)
    this.hen.root.visible = false
    this.base = room.bounce.map((o) => o.position.clone())
    this.cartonScale = room.carton.scale.clone()
    this.henZ = room.backZ - 0.12 - this.hen.height * 0.12
  }

  update(ms: number): void {
    const E = PF.egg
    const bounceStart = this.lidMs
    const u = seg(ms, bounceStart, bounceStart + E.bounceMs)
    const lift = u > 0 && u < 1 ? 4 * u * (1 - u) * E.bounceM : 0
    this.room.bounce.forEach((o, i) => o.position.set(this.base[i]!.x, this.base[i]!.y + lift, this.base[i]!.z))
    const stretch = u > 0 && u < 1 ? Math.sin(Math.PI * u) * E.bounceStretch : 0
    this.room.carton.scale.set(this.cartonScale.x * (1 - stretch * 0.4), this.cartonScale.y * (1 + stretch), this.cartonScale.z * (1 - stretch * 0.4))

    const popStart = bounceStart + E.bounceMs * 0.55
    const p = seg(ms, popStart, popStart + E.henPopMs)
    once(this.fired, 'cluck', p > 0, () => this.spec.voice && this.ctx.sound(this.spec.voice))
    this.hen.root.visible = p > 0
    const k = easeOutBack(p, 2.1)
    const wob = Math.sin(Math.max(0, ms - popStart - E.henPopMs) / 90) * 0.07 * Math.max(0, 1 - (ms - popStart - E.henPopMs) / 520)
    this.hen.pose({
      x: 0,
      y: -(1 - Math.min(1, k)) * this.hen.height * 0.55,
      z: this.henZ,
      yaw: 0,
      headPitch: wob * 3,
      bodyRoll: wob,
      bodySquash: 0.7 + 0.3 * Math.min(1.08, k),
    })
    if (p > 0) this.hen.root.scale.setScalar(this.hen.scale * (0.55 + 0.45 * Math.min(1.1, k)))
  }

  dispose(): void {
    this.room.bounce.forEach((o, i) => o.position.copy(this.base[i]!))
    this.room.carton.scale.copy(this.cartonScale)
    this.hen.dispose()
  }
}
