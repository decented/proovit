/**
 * Bend a person's arm so its palm rests at a place in the world: a two-bone
 * solve on the upper arm and forearm (the rig has no hand bone; the palm sits
 * at `hand`, measured from the elbow). Shared by the still petting portrait
 * and by petting in the world (N-52, N-83).
 *
 * The solve keeps the arm looking like an arm (N-83). Before it bends
 * anything it moves the target, in the body's own frame, to somewhere that
 * shoulder can reach naturally:
 *  - inside a cone in front of the shoulder, so a target behind the keeper
 *    is reached for out to the side, never by twisting the arm backwards;
 *  - no nearer the shoulder than a share of the arm's length;
 *  - no further across the body's middle than a little;
 *  - outside the chest and the head, with the forearm clear of them too.
 * The elbow then always bends towards one fixed direction (out and down), and
 * each bone is turned as a whole frame, not by the shortest rotation, so the
 * upper arm never spins about itself and the elbow never flips inside out.
 */
import * as THREE from 'three'
import { feel } from '@tuning/index'
import type { CharacterRig } from './models/characters'

export type Side = -1 | 1

/** The body's keep-out shapes, in the body bone's frame (model units). */
interface BodyShape {
  /** The chest: a box from the hips to the neck. */
  halfW: number
  halfD: number
  top: number
  /** The head: an ellipsoid. */
  headC: THREE.Vector3
  headR: THREE.Vector3
}

const shapes = new WeakMap<CharacterRig, BodyShape>()

/** Measured once per person from their own bones and head model. */
export function bodyShapeOf(person: CharacterRig): BodyShape {
  const known = shapes.get(person)
  if (known) return known
  const shoulder = Math.abs(person.armR.position.x)
  const geometry = person.sculpts.face.mesh.geometry
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  const headC = box.getCenter(new THREE.Vector3()).add(person.head.position)
  // An ellipsoid in its bounding box: the box's corners are empty air.
  const headR = box.getSize(new THREE.Vector3()).multiplyScalar(0.5 * 0.92)
  // The clothes stand out a little from the shoulder joints: the chest is
  // about as wide as the shoulders and nearly as deep, from the hips down a
  // way (an arm hangs past the hips) up to the neck.
  const shape: BodyShape = { halfW: shoulder * 1.05, halfD: shoulder, top: person.head.position.y, headC, headR }
  shapes.set(person, shape)
  return shape
}

/** How far below the hip pivot the chest box reaches: the hips and the tops of the legs. */
const HIPS = 0.12

/** The chest is an upright oval column, as wide as the shoulders, from the hips to the neck. */
function inChest(shape: BodyShape, p: THREE.Vector3, margin: number): boolean {
  if (p.y >= shape.top + margin || p.y <= -HIPS) return false
  const qx = p.x / (shape.halfW + margin)
  const qz = p.z / (shape.halfD + margin)
  return qx * qx + qz * qz < 1
}

/** Is a point (body frame) inside the chest or the head, grown by `margin`? */
export function insideBody(shape: BodyShape, p: THREE.Vector3, margin = 0): boolean {
  if (inChest(shape, p, margin)) return true
  const qx = (p.x - shape.headC.x) / (shape.headR.x + margin)
  const qy = (p.y - shape.headC.y) / (shape.headR.y + margin)
  const qz = (p.z - shape.headC.z) / (shape.headR.z + margin)
  return qx * qx + qy * qy + qz * qz < 1
}

/** Out of the chest (forward, the way a hand would go) and out of the head (straight out). */
function pushOutOfBody(shape: BodyShape, p: THREE.Vector3, margin: number): void {
  if (inChest(shape, p, margin)) {
    // Straight out from the middle of the chest, so the push changes smoothly
    // with the target (from dead centre, forward).
    const wx = shape.halfW + margin, wz = shape.halfD + margin
    const qx = p.x / wx, qz = p.z / wz
    const q = Math.hypot(qx, qz)
    if (q > 1e-4) {
      p.x = (qx / q) * wx
      p.z = (qz / q) * wz
    } else p.z = wz
  }
  const rx = shape.headR.x + margin, ry = shape.headR.y + margin, rz = shape.headR.z + margin
  const qx = (p.x - shape.headC.x) / rx
  const qy = (p.y - shape.headC.y) / ry
  const qz = (p.z - shape.headC.z) / rz
  const q = Math.hypot(qx, qy, qz)
  if (q < 1) {
    // Straight out from the middle of the head; from dead centre, forward.
    const k = q > 1e-4 ? 1 / q : 0
    p.set(shape.headC.x + qx * k * rx, shape.headC.y + qy * k * ry, shape.headC.z + (q > 1e-4 ? qz * k : 1) * rz)
  }
}

/** Which hand to reach with: the one on the side the point is on. */
export function handFor(person: CharacterRig, at: THREE.Vector3): Side {
  person.root.updateMatrixWorld(true)
  const local = person.body.worldToLocal(at.clone())
  return local.x >= 0 ? 1 : -1
}

const tmpM0 = new THREE.Matrix4()
const tmpM1 = new THREE.Matrix4()

/**
 * The elbow for a palm at `p` (shoulder frame, the shoulder at the origin):
 * upper arm `a`, forearm `b`. Returns the elbow, and the direction from it in
 * which the forearm folds.
 */
interface ArmSolve {
  /** Elbow and palm, from the shoulder (shoulder frame). */
  elbow: THREE.Vector3
  palm: THREE.Vector3
  /** The way the forearm folds from the elbow, square to the upper arm. */
  fold: THREE.Vector3
}

function elbowFor(p: THREE.Vector3, a: number, b: number, side: Side): ArmSolve {
  const r = feel.reach
  const full = p.length()
  const d = Math.min(Math.max(full, Math.abs(a - b) + 1e-4), (a + b) * 0.999)
  const toward = full > 1e-6 ? p.clone().divideScalar(full) : new THREE.Vector3(0, 0, 1)
  // The pole, with the part along the reach taken out. Where the reach runs
  // nearly along the pole (a hand reaching down and out, close in), lean
  // smoothly on a second one, back, as a hand set on the hip points its
  // elbow back: the bend plane turns steadily instead of flipping.
  const pole = new THREE.Vector3(side * r.elbowPole[0], r.elbowPole[1], r.elbowPole[2]).normalize()
  const perp = pole.clone().addScaledVector(toward, -pole.dot(toward))
  const spare = new THREE.Vector3(0, -0.1, -1).normalize()
  spare.addScaledVector(toward, -spare.dot(toward))
  const w = Math.min(1, Math.max(0, (0.7 - perp.length()) / 0.5))
  if (perp.lengthSq() > 1e-10) perp.normalize()
  if (spare.lengthSq() > 1e-10) spare.normalize()
  perp.multiplyScalar(1 - w).addScaledVector(spare, w)
  if (perp.lengthSq() < 1e-8) perp.set(side, 0, 0).addScaledVector(toward, -toward.x * side)
  perp.normalize()
  const cos = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d)))
  const sin = Math.sqrt(1 - cos * cos)
  const elbow = toward.clone().multiplyScalar(a * cos).addScaledVector(perp, a * sin)
  // The forearm folds away from the pole, towards the reach.
  const fold = toward.clone().multiplyScalar(sin).addScaledVector(perp, -cos)
  return { elbow, palm: toward.multiplyScalar(d), fold }
}

/**
 * Where the palm may go for a target `t` (body frame), from the shoulder `s`,
 * for an arm `span` long. See the file's comment for the rules.
 */
function placePalm(shape: BodyShape, s: THREE.Vector3, t: THREE.Vector3, span: number, most: number, side: Side): THREE.Vector3 {
  const r = feel.reach
  const v = t.clone().sub(s)
  // In the cone in front of the shoulder.
  const axis = new THREE.Vector3(side * r.coneAxis[0], r.coneAxis[1], r.coneAxis[2]).normalize()
  const half = (r.coneHalfDeg * Math.PI) / 180
  let len = v.length()
  const dir = len > 1e-6 ? v.clone().divideScalar(len) : axis.clone()
  // Towards the rim of the cone the angle is squeezed smoothly, never cut
  // off, so a target swinging round behind the keeper moves the hand
  // steadily along the rim instead of making it jump from side to side.
  const soft = half * 0.7
  const angle = dir.angleTo(axis)
  if (angle > soft) {
    const across = dir.clone().addScaledVector(axis, -dir.dot(axis))
    if (across.lengthSq() < 1e-8) across.set(side, 0, 0).addScaledVector(axis, -axis.x * side)
    across.normalize()
    const squeezed = soft + (half - soft) * Math.tanh((angle - soft) / (half - soft))
    dir.copy(axis).multiplyScalar(Math.cos(squeezed)).addScaledVector(across, Math.sin(squeezed))
  }
  // Not cramped against the shoulder, and no further than the arm goes: a
  // palm aimed past its reach would leave the arm hanging straight at it.
  len = Math.min(Math.max(len, span * r.minShare), most)
  const p = s.clone().addScaledVector(dir, len)
  // Only a little across the body's middle.
  const cross = -Math.abs(s.x) * r.crossShare
  if (p.x * side < cross) p.x = cross * side
  pushOutOfBody(shape, p, r.bodyMargin)
  return p
}

/**
 * Reach with one hand (side: -1 the -x arm, 1 the +x arm). A storybook arm
 * grows a little when it has an armful to get round, up to `stretchMax`;
 * beyond that the palm stops short. Returns how far the palm ended from `at`,
 * in world metres (0 when it arrived; more when the target was out of reach
 * or somewhere no arm should go).
 */
export function reach(person: CharacterRig, side: Side, at: THREE.Vector3, stretchMax = Infinity): number {
  const arm = side < 0 ? person.armL : person.armR
  const fore = side < 0 ? person.foreL : person.foreR
  arm.scale.setScalar(1)
  person.root.updateMatrixWorld(true)
  const parent = arm.parent!
  const shape = bodyShapeOf(person)
  const s = arm.position.clone()
  const t = parent.worldToLocal(at.clone())
  const upper = fore.position.clone()
  const lower = new THREE.Vector3(side * person.hand[0], person.hand[1], person.hand[2])
  const span = upper.length() + lower.length()
  const margin = feel.reach.bodyMargin

  const p = placePalm(shape, s, t, span, span * 0.97 * Math.max(1, stretchMax === Infinity ? 4 : stretchMax), side)
  const grow = Math.min(stretchMax, Math.max(1, p.distanceTo(s) / (span * 0.97)))
  const a = upper.length() * grow
  const b = lower.length() * grow
  // Should the forearm still cut through the chest or the head, bring the
  // palm further forward until it clears (a few small steps at most).
  let solved = elbowFor(p.clone().sub(s), a, b, side)
  // The push grows with how deep the arm goes in, so it changes smoothly as
  // the target moves: no sudden swing of the arm from one frame to the next.
  for (let tries = 0; tries < 24; tries++) {
    const deep = armDepth(shape, s, solved, margin * 0.5)
    if (deep <= 0) break
    p.x += (deep * 1.5 + 0.002) * side
    p.z += deep * 0.6 + 0.001
    solved = elbowFor(p.clone().sub(s), a, b, side)
  }
  arm.scale.setScalar(grow)
  setArm(arm, fore, upper, lower, solved)

  person.root.updateMatrixWorld(true)
  const palm = fore.localToWorld(lower.clone())
  return palm.distanceTo(at)
}

/** Reach with whichever hand is on the target's side; the other arm is left as posed. */
export function reachToward(person: CharacterRig, at: THREE.Vector3, stretchMax = Infinity, side?: Side): { side: Side; short: number } {
  const hand = side ?? handFor(person, at)
  return { side: hand, short: reach(person, hand, at, stretchMax) }
}

/** How deep a point is inside the chest or the head (0 outside), changing smoothly. */
function depthIn(shape: BodyShape, p: THREE.Vector3, margin: number): number {
  const wx = shape.halfW + margin, wz = shape.halfD + margin
  // Fading out over a few centimetres at the hips and the neck, not cut off.
  const fade = Math.min(1, Math.max(0, (p.y + HIPS) / 0.04), Math.max(0, (shape.top + margin - p.y) / 0.04))
  const chest = Math.max(0, 1 - Math.hypot(p.x / wx, p.z / wz)) * Math.min(wx, wz) * fade
  const rx = shape.headR.x + margin, ry = shape.headR.y + margin, rz = shape.headR.z + margin
  const q = Math.hypot((p.x - shape.headC.x) / rx, (p.y - shape.headC.y) / ry, (p.z - shape.headC.z) / rz)
  const head = Math.max(0, 1 - q) * Math.min(rx, ry, rz)
  return Math.max(chest, head)
}

/**
 * How deep the arm goes into the chest or the head: the forearm all along,
 * the upper arm from halfway out (it starts at the shoulder, on the chest's
 * edge).
 */
function armDepth(shape: BodyShape, s: THREE.Vector3, solved: ArmSolve, margin: number): number {
  const e = solved.elbow.clone().add(s)
  const end = solved.palm.clone().add(s)
  const q = new THREE.Vector3()
  let deep = 0
  for (let i = 0; i <= 8; i++) deep = Math.max(deep, depthIn(shape, q.lerpVectors(e, end, i / 8), margin))
  for (let i = 4; i < 8; i++) deep = Math.max(deep, depthIn(shape, q.lerpVectors(s, e, i / 8), margin))
  return deep
}

/**
 * Turn the upper arm so its rest frame (bone direction, and forward as the
 * way the elbow folds) lands on the solved one, then fold the forearm about
 * the elbow alone. Rotating whole frames, never by the shortest arc, keeps
 * the upper arm from twisting about itself.
 */
function setArm(
  arm: THREE.Object3D,
  fore: THREE.Object3D,
  upper: THREE.Vector3,
  lower: THREE.Vector3,
  solved: ArmSolve,
): void {
  const u0 = upper.clone().normalize()
  const f0 = new THREE.Vector3(0, 0, 1).addScaledVector(u0, -u0.z).normalize()
  const u1 = solved.elbow.clone().normalize()
  const f1 = solved.fold.clone().addScaledVector(u1, -solved.fold.dot(u1)).normalize()
  tmpM0.makeBasis(u0, f0, u0.clone().cross(f0))
  tmpM1.makeBasis(u1, f1, u1.clone().cross(f1))
  arm.quaternion.setFromRotationMatrix(tmpM1.multiply(tmpM0.transpose()))
  // The forearm, in the upper arm's own frame now.
  const rest = solved.palm.clone().sub(solved.elbow).applyQuaternion(arm.quaternion.clone().invert()).normalize()
  fore.quaternion.setFromUnitVectors(lower.clone().normalize(), rest)
}
