/**
 * Petting in the world (N-52). No portrait and no modal: the keeper goes to a
 * fixed spot on the animal's side of the fence (or sits on the holding bench),
 * offers a hand, and the animal walks up, sniffs it and settles. Then the
 * keeper's hand rides a short rail over the animal's head and back, taken
 * from its bones so it follows the pose. The numbers live in pettingLogic.ts.
 */
import * as THREE from 'three'
import { feel } from '@tuning/index'
import type { AnimalActor, PetStaging } from './animals'
import type { CameraRig } from './camera'
import type { KeeperSystem } from './keeper'
import {
  benchPosition,
  clampToHabitat,
  inwardGatePoint,
  type HabitatLayout,
  type Pt,
} from './layout'
import { favouriteSpot, nearFavourite, StrokeCounter, stepHand } from './pettingLogic'
import { reach, type Side } from './reach'
import { angleLerp } from './steering'
import { skinProbe } from './sculpt'
import { worldFeel } from './worldFeel'

export type PettingPose = 'stand' | 'crouch' | 'sit'

/** What the DOM controls drive. Everything else is the world's own. */
export interface PettingView {
  /** The animal has walked up, sniffed the hand and settled: strokes count from now. */
  ready(): boolean
  /** The rail from head to back, as it lies on the screen now (CSS pixels). */
  railOnScreen(): { x: number; y: number }
  /** The pointer (or a held arrow key) is down: the hand is on the coat. */
  touch(on: boolean): void
  /** Move where the hand is heading, by a share of the rail. */
  nudge(share: number): void
  /** One gentle stroke, head to back, for anyone who cannot drag. */
  giveStroke(): void
  /** Called for each stroke given (1, 2, 3 ...). */
  onStroke: ((count: number) => void) | null
  close(): void
}

/** Pick how the keeper meets this animal. */
export function pettingPose(speciesId: string, held: boolean): PettingPose {
  if (held) return 'sit'
  return speciesId === 'goat' || speciesId === 'sheep' || speciesId === 'donkey' ? 'stand' : 'crouch'
}

interface Staging {
  pose: PettingPose
  keeper: { at: Pt; yaw: number; lift: number; face: number }
  /** How far the keeper shuffles along as the hand goes from head to back. */
  shuffle: Pt
  animal: PetStaging
  /** Where the keeper steps off to when it is over. */
  leaveTo: Pt
  /** Where a held animal is put down. */
  putDown: Pt | null
  /** The animal's side facing the keeper: +1 its left, -1 its right. */
  side: 1 | -1
  /** The middle of the pair, and how wide and tall they stand (for the camera). */
  centre: THREE.Vector3
  width: number
  height: number
}

const yawOf = (dx: number, dz: number): number => Math.atan2(dx, dz)

/**
 * Where the pair stand. The farm camera keeps a fixed bearing, so "across the
 * screen" is along the camera's right: the keeper on the left, the animal on
 * the right facing them, turned a touch away from the camera so its face and
 * the keeper's both show.
 */
export function stagePetting(
  habitat: HabitatLayout,
  speciesId: string,
  held: boolean,
  azimuth: number = worldFeel.cameraAzimuthRad,
): Staging {
  const pose = pettingPose(speciesId, held)
  const right = { x: Math.cos(azimuth), z: -Math.sin(azimuth) }
  const toCamera = { x: Math.sin(azimuth), z: Math.cos(azimuth) }
  if (pose === 'sit') {
    const bench = benchPosition(habitat)
    // The bench faces the camera; its seat is just in front of the back.
    const seat = { x: bench.x, z: bench.z + 0.16 }
    const lap = { x: bench.x - 0.05 * right.x, z: bench.z + 0.36 }
    const front = { x: bench.x + 0.15, z: bench.z + 0.62 }
    const sitYaw = yawOf(toCamera.x, toCamera.z)
    return {
      pose,
      keeper: { at: seat, yaw: sitYaw, lift: 0.33, face: 0 },
      shuffle: { x: 0, z: 0 },
      animal: { meet: { x: front.x + 0.35, z: front.z + 0.1 }, at: lap, yaw: sitYaw - 1.1, y: 0.55, hand: front },
      leaveTo: front,
      putDown: { x: front.x + 0.45, z: front.z },
      // Facing the keeper's right hand, its left side is towards the camera.
      side: 1,
      centre: new THREE.Vector3(bench.x, 0.62, bench.z + 0.15),
      width: 1.3,
      height: 1.5,
    }
  }
  const s = feel.petting.staging[speciesId] ?? { turn: 0.25, side: 0.22, along: 0.4, shuffle: 0.25 }
  // A fixed spot on the animal's side of the fence: just in from the gate.
  // The duck comes out to the cleared viewpoint on its bank. A moved
  // pond may have another pen or furniture just beyond that point.
  const inPen = habitat.speciesId !== 'duck'
  const spot = inPen
    ? clampToHabitat(habitat, inwardGatePoint(habitat, 1.9), 1.3)
    : habitat.viewPoint
  const facing = { x: -right.x * Math.cos(s.turn) - toCamera.x * Math.sin(s.turn), z: -right.z * Math.cos(s.turn) - toCamera.z * Math.sin(s.turn) }
  const animalYaw = yawOf(facing.x, facing.z)
  // The model's +x is the animal's left; with it facing left, that is towards the camera.
  const left = { x: Math.cos(animalYaw), z: -Math.sin(animalYaw) }
  const side: 1 | -1 = left.x * toCamera.x + left.z * toCamera.z >= 0 ? 1 : -1
  const at = inPen ? { x: spot.x + right.x * 0.6, z: spot.z + right.z * 0.6 } : spot
  // By its face, a little to the camera's side, so both faces show.
  const keeper = {
    x: at.x + facing.x * s.along + left.x * side * s.side,
    z: at.z + facing.z * s.along + left.z * side * s.side,
  }
  const [zFrom, zTo] = feel.petting.rails[speciesId] ?? [0.15, -0.15]
  const zMid = (zFrom + zTo) / 2
  const mid = { x: at.x + facing.x * zMid, z: at.z + facing.z * zMid }
  const keeperYaw = yawOf(mid.x - keeper.x, mid.z - keeper.z) + (s.face ?? 0.25 * side)
  const hand = { x: keeper.x + (mid.x - keeper.x) * 0.45, z: keeper.z + (mid.z - keeper.z) * 0.45 }
  // The keeper stands beyond it, facing the camera over its back.
  const keeperSide: 1 | -1 = s.side >= 0 ? side : (-side as 1 | -1)
  const big = pose === 'stand'
  const apart = Math.hypot(keeper.x - at.x, keeper.z - at.z)
  return {
    pose,
    keeper: { at: keeper, yaw: keeperYaw, lift: 0, face: s.face ?? 0.25 * side },
    shuffle: { x: -facing.x * s.shuffle, z: -facing.z * s.shuffle },
    animal: { meet: at, at, yaw: animalYaw, y: 0, hand },
    leaveTo: keeper,
    putDown: null,
    side: keeperSide,
    // The middle of the animal, a touch towards its head where the keeper is.
    centre: new THREE.Vector3(at.x + facing.x * 0.15, big ? 0.62 : 0.42, at.z + facing.z * 0.15),
    width: Math.max(apart, big ? 1.9 : 0.9),
    height: big ? 1.45 : 1.1,
  }
}

/**
 * Which hand strokes: the one on the animal's side of the keeper as staged
 * (the keeper's +x arm is side 1). The rail's middle decides it.
 */
export function handSideFor(staging: Pick<Staging, 'keeper' | 'animal'>): Side {
  const k = staging.keeper.at
  const yaw = staging.keeper.yaw
  const a = staging.animal.at
  // The keeper's own +x, in the world, is (cos yaw, -sin yaw).
  const x = (a.x - k.x) * Math.cos(yaw) - (a.z - k.z) * Math.sin(yaw)
  return x >= 0 ? 1 : -1
}

/** One point on the coat: a triangle of the light model and where in it. */
interface Anchor { a: number; b: number; c: number; wa: number; wb: number; wc: number }

/**
 * The rail: a few points over the head and back, each pinned to the coat at
 * rest and carried by the bones from then on.
 */
export class Rail {
  private readonly probe: ReturnType<typeof skinProbe>
  private readonly anchors: Anchor[] = []
  readonly points: THREE.Vector3[] = []
  private readonly lengths: number[] = []
  length = 0
  private readonly tmp = new THREE.Vector3()

  constructor(actor: Pick<AnimalActor, 'rig'> & { view: { speciesId: string } }, side: 1 | -1) {
    this.probe = skinProbe(actor.rig.sculpt)
    const [zFrom, zTo, xShare] = feel.petting.rails[actor.view.speciesId] ?? [0.15, -0.15, 0.1]
    const geometry = this.probe.geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    const rest = new THREE.Mesh(geometry)
    const ray = new THREE.Raycaster()
    const down = new THREE.Vector3(0, -1, 0)
    // Down the middle of the head, then easing over to the keeper's side of
    // the back by halfway, where the coat shows.
    const across = side * xShare * (box.max.x - box.min.x) / 2
    const n = 7
    for (let i = 0; i < n; i++) {
      const z = zFrom + ((zTo - zFrom) * i) / (n - 1)
      const x = across * Math.min(1, (2 * i) / (n - 1))
      ray.set(new THREE.Vector3(x, box.max.y + 1, z), down)
      const hit = ray.intersectObject(rest, false)[0]
      if (!hit?.face) continue
      const tri = new THREE.Triangle()
      const pos = geometry.getAttribute('position') as THREE.BufferAttribute
      tri.setFromAttributeAndIndices(pos, hit.face.a, hit.face.b, hit.face.c)
      const bary = tri.getBarycoord(hit.point, new THREE.Vector3()) ?? new THREE.Vector3(1 / 3, 1 / 3, 1 / 3)
      this.anchors.push({ a: hit.face.a, b: hit.face.b, c: hit.face.c, wa: bary.x, wb: bary.y, wc: bary.z })
      this.points.push(new THREE.Vector3())
      this.lengths.push(0)
    }
  }

  get usable(): boolean {
    return this.anchors.length >= 2
  }

  /** Follow the pose: call after the animal has moved this frame. */
  refresh(): void {
    let total = 0
    this.anchors.forEach((k, i) => {
      const p = this.points[i]!.set(0, 0, 0)
      p.addScaledVector(this.probe.at(k.a, this.tmp), k.wa)
      p.addScaledVector(this.probe.at(k.b, this.tmp), k.wb)
      p.addScaledVector(this.probe.at(k.c, this.tmp), k.wc)
      if (i > 0) total += p.distanceTo(this.points[i - 1]!)
      this.lengths[i] = total
    })
    this.length = total
  }

  /** The point a share `s` of the way along, head to back. */
  at(s: number, out: THREE.Vector3): THREE.Vector3 {
    const want = Math.min(1, Math.max(0, s)) * this.length
    for (let i = 1; i < this.points.length; i++) {
      if (this.lengths[i]! >= want || i === this.points.length - 1) {
        const span = this.lengths[i]! - this.lengths[i - 1]!
        const t = span > 1e-6 ? (want - this.lengths[i - 1]!) / span : 0
        return out.copy(this.points[i - 1]!).lerp(this.points[i]!, Math.min(1, Math.max(0, t)))
      }
    }
    return out.copy(this.points[0]!)
  }
}

export interface PettingSceneDeps {
  keeper: KeeperSystem
  actor: AnimalActor
  camera: CameraRig
  canvasSize(): { w: number; h: number }
  reducedMotion(): boolean
  /** A heart over the animal, and/or a sound by patch id. */
  sparkle(heart: boolean, sound: string | null): void
  held: boolean
  onClosed(): void
}

export class PettingScene implements PettingView {
  onStroke: ((count: number) => void) | null = null
  private readonly staging: Staging
  private phase: 'walking' | 'meeting' | 'petting' | 'closed' = 'walking'
  private rail: Rail | null = null
  private hand = 0
  private target = 0
  private contact = false
  private auto: 'toStart' | 'stroke' | null = null
  private counter: StrokeCounter | null = null
  private readonly favourite: number
  private favouriteRest = 0
  /** A small step in, when the coat is just out of reach (metres, eased). */
  private stepIn = new THREE.Vector2()
  private onFavourite = false
  private readonly palm = new THREE.Vector3()
  private readonly offered = new THREE.Vector3()
  /** The stroking hand: the one on the animal's side, chosen once (N-83). */
  private readonly handSide: Side
  /** How far the offered hand has come out, 0 to 1. */
  private offerOut = 0

  constructor(private readonly deps: PettingSceneDeps) {
    const { actor, keeper } = deps
    this.staging = stagePetting(actor.habitat, actor.view.speciesId, deps.held)
    this.favourite = favouriteSpot(actor.view.animalId, actor.view.speciesId)
    this.hand = this.target = Math.min(0.5, this.favourite)
    this.handSide = this.staging.pose === 'sit' ? 1 : handSideFor(this.staging)
    const { camera } = deps
    const size = deps.canvasSize()
    camera.setViewport(size.w, size.h)
    const distance = Math.max(feel.petting.cameraMinDistanceM,
      camera.distanceToFrame(this.staging.width, this.staging.height,
        camera.camera.aspect < 1 ? feel.petting.cameraFrameSharePortrait : feel.petting.cameraFrameShare))
    camera.focusOnGround(this.staging.centre, deps.reducedMotion(), distance)
    // It sees you coming and makes its own way over; it sniffs once you are there.
    actor.beginPetting(this.staging.animal)
    void keeper.walkToPoint(this.staging.keeper.at).then(() => {
      if (this.phase !== 'walking') return
      keeper.setStance({ pose: this.staging.pose, ...this.staging.keeper })
      actor.offerHand()
      this.phase = 'meeting'
    })
  }

  ready(): boolean {
    return this.phase === 'petting'
  }

  railOnScreen(): { x: number; y: number } {
    if (!this.rail) return { x: 0, y: 0 }
    const { w, h } = this.deps.canvasSize()
    const cam = this.deps.camera.camera
    const a = this.rail.points[0]!.clone().project(cam)
    const b = this.rail.points[this.rail.points.length - 1]!.clone().project(cam)
    return { x: ((b.x - a.x) * w) / 2, y: (-(b.y - a.y) * h) / 2 }
  }

  touch(on: boolean): void {
    if (this.auto) return
    if (!on) this.counter?.lift()
    this.contact = on && this.ready()
  }

  nudge(share: number): void {
    if (this.auto || !this.ready()) return
    this.target = Math.min(1, Math.max(0, this.target + share))
  }

  giveStroke(): void {
    if (!this.ready() || this.auto || !this.rail || !this.counter) return
    const p = feel.petting
    if (this.deps.reducedMotion()) {
      // The same end state, without the movement: the hand is along the back
      // and the stroke has been given.
      this.counter.lift()
      this.hand = this.target = p.autoTo
      this.counter.move(this.counter.strokeLength, true)
      this.stroked()
      return
    }
    this.contact = false
    this.counter.lift()
    this.target = p.autoFrom
    this.auto = 'toStart'
  }

  close(): void {
    if (this.phase === 'closed') return
    this.phase = 'closed'
    const { keeper, actor, camera } = this.deps
    keeper.cancelWalk()
    keeper.setStance(null, this.staging.pose === 'sit' ? this.staging.leaveTo : undefined)
    actor.endPetting(actor.petStage() === 'petted' ? this.staging.putDown ?? undefined : undefined)
    camera.focusOnGround(null, this.deps.reducedMotion())
    this.deps.onClosed()
  }

  /** Once a frame, after the keeper and the animals have moved. */
  update(dt: number): void {
    if (this.phase === 'walking' || this.phase === 'closed') return
    const { keeper, actor } = this.deps
    const rig = keeper.rig
    const p = feel.petting
    if (this.phase === 'meeting') {
      this.offerHand(dt)
      if (actor.petStage() === 'petted') {
        this.rail = new Rail(actor, this.staging.side)
        if (!this.rail.usable) { this.close(); return }
        actor.rig.root.updateMatrixWorld(true)
        this.rail.refresh()
        this.counter = new StrokeCounter(p.strokeShare * this.rail.length)
        this.phase = 'petting'
      }
      return
    }
    const rail = this.rail!
    actor.rig.root.updateMatrixWorld(true)
    rail.refresh()
    // The automatic stroke: lift to the head, then down along the back.
    if (this.auto === 'toStart' && Math.abs(this.hand - p.autoFrom) < 0.01) {
      this.auto = 'stroke'
      this.contact = true
      this.target = p.autoTo
    } else if (this.auto === 'stroke' && Math.abs(this.hand - p.autoTo) < 0.01) {
      this.auto = null
      this.contact = false
      this.counter?.lift()
    }
    const before = this.hand
    this.hand = stepHand(this.hand, this.target, dt, rail.length)
    if (this.counter?.move((this.hand - before) * rail.length, this.contact)) this.stroked()

    // The animal leans into the hand; on its favourite spot it shuts its eyes.
    const near = this.contact ? nearFavourite(this.hand, this.favourite) : 0
    const warm = this.contact ? nearFavourite(this.hand, this.favourite, p.favouriteRadius * 3) : 0
    const pet = actor.rig.motion.pet
    const k = 1 - Math.exp(-dt * 4)
    pet.side = this.staging.side
    pet.along = this.hand
    pet.lean += ((this.contact ? 0.6 + 0.4 * warm : 0.3) - pet.lean) * k
    pet.bliss += (near - pet.bliss) * k
    this.favouriteRest = Math.max(0, this.favouriteRest - dt)
    if (near > 0.6 && !this.onFavourite) {
      this.onFavourite = true
      if (this.favouriteRest === 0) {
        this.favouriteRest = p.favouriteSoundRestS
        this.deps.sparkle(false, 'pet.favourite')
      }
    } else if (near < 0.2) this.onFavourite = false

    // The keeper shuffles along a little as the hand goes down the back.
    // The palm on the rail: resting on the coat in contact, just above it otherwise.
    rail.at(this.hand, this.palm)
    this.palm.y += this.contact ? p.handContactM : p.handLiftM
    const home = this.staging.keeper.at, sh = this.staging.shuffle
    const stand = { x: home.x + sh.x * this.hand + this.stepIn.x, z: home.z + sh.z * this.hand + this.stepIn.y }
    const seated = this.staging.pose === 'sit'
    if (!seated) {
      // Face the hand, a touch turned so the right arm leads.
      const yaw = Math.atan2(this.palm.x - stand.x, this.palm.z - stand.z) + this.staging.keeper.face
      keeper.moveStance(stand, yaw)
      rig.root.position.set(stand.x, rig.root.position.y, stand.z)
      if (this.deps.reducedMotion()) rig.root.rotation.y = yaw
      rig.root.updateMatrixWorld(true)
    }
    const short = seated ? 0 : reach(rig, this.handSide, this.palm, p.armStretchMax)
    if (seated) reach(rig, this.handSide, this.palm, p.armStretchMax)
    // Still short of the coat: lean in with a small step, never past it, and
    // never so far that the keeper would stand in the animal (N-83).
    const dx = this.palm.x - stand.x, dz = this.palm.z - stand.z, d = Math.hypot(dx, dz) || 1
    const want = Math.min(p.stepInMaxM, Math.hypot(this.stepIn.x, this.stepIn.y) + short - 0.004)
    const goal = Math.max(0, want)
    const ke = 1 - Math.exp(-dt * 6)
    this.stepIn.x += ((dx / d) * goal - this.stepIn.x) * ke
    this.stepIn.y += ((dz / d) * goal - this.stepIn.y) * ke
    if (this.staging.pose === 'sit') {
      // The other hand cups the animal from underneath.
      const body = actor.rig.body.getWorldPosition(new THREE.Vector3())
      body.y = this.staging.animal.y + 0.06
      body.x -= 0.12
      body.z += 0.05
      reach(rig, -1, body, p.armStretchMax)
    }
  }

  /**
   * The hand offered, low and open, for a sniff (N-83). Not until the keeper
   * has turned to face where the animal is coming; then it comes out over a
   * moment from where it hung, towards the place the animal will stand, and
   * follows its nose only once it is nearly there. Reaching for an animal
   * still on its way, behind or beside the keeper, is what bent the arm
   * backwards.
   */
  private offerHand(dt: number): void {
    const { keeper, actor } = this.deps
    const rig = keeper.rig
    const r = feel.reach
    const still = this.deps.reducedMotion()
    const want = this.staging.keeper.yaw
    const turned = Math.abs(angleLerp(rig.root.rotation.y, want, 1) - rig.root.rotation.y)
    if (!still && turned > r.faceFirstRad && this.offerOut === 0) return
    this.offerOut = still ? 1 : Math.min(1, this.offerOut + dt / r.easeInSeconds)
    const head = actor.rig.head.getWorldPosition(new THREE.Vector3())
    const from = rig.root.position
    // Where the nose will be, and where it is now: the second only once it is close.
    const staged = this.staging.animal.hand
    const toSpot = Math.hypot(actor.pos.x - this.staging.animal.meet.x, actor.pos.z - this.staging.animal.meet.z)
    const close = Math.max(0, Math.min(1, 1 - toSpot / 0.6))
    const live = new THREE.Vector3().lerpVectors(new THREE.Vector3(from.x, head.y, from.z), head, 0.55)
    this.offered.set(staged.x, head.y, staged.z).lerp(live, close)
    this.offered.y = Math.max(0.25, Math.min(head.y, rig.armR.getWorldPosition(new THREE.Vector3()).y + 0.05))
    // Out from where the hand hangs, eased.
    const fore = this.handSide < 0 ? rig.foreL : rig.foreR
    rig.root.updateMatrixWorld(true)
    const hung = fore.localToWorld(new THREE.Vector3(this.handSide * rig.hand[0], rig.hand[1], rig.hand[2]))
    const k = this.offerOut * this.offerOut * (3 - 2 * this.offerOut)
    reach(rig, this.handSide, hung.lerp(this.offered, k), feel.petting.armStretchMax)
  }

  private stroked(): void {
    const n = this.counter!.strokes
    const p = feel.petting
    const heart = n === 1 || n % p.heartEveryStrokes === 0
    const sound = n === 1 || n % p.soundEveryStrokes === 0
      ? (worldFeel.soundPatchBySpecies[this.deps.actor.view.speciesId] ?? null) : null
    if (heart || sound) this.deps.sparkle(heart, sound)
    this.onStroke?.(n)
  }

  /** The animal it is, for the world to find. */
  get animalId(): string {
    return this.deps.actor.view.animalId
  }
}
