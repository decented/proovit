/**
 * The arm reaches like an arm (N-83). Targets all round the keeper, behind,
 * to the far side, very close and very low, standing and crouched: the elbow
 * always bends out and down, never up and never in towards the body, and the
 * hand and forearm stay out of the chest and the head.
 *
 * Everything is read back from the bones in the world, and the chest and head
 * are measured from the keeper's own model, not from the solver's shapes.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { feel } from '@tuning/index'
import { buildKeeper, type KeeperRig } from './models/characters'
import { reach, reachToward, type Side } from './reach'

/**
 * The chest: the box round the model's own vertices that move with the body
 * bone, between hips and neck, in the body bone's frame. A body is round, so
 * what is solid is the oval column inside that box (`inChest`).
 */
function chestBox(rig: KeeperRig): THREE.Box3 {
  const geometry = rig.sculpts.body.mesh.geometry
  const pos = geometry.getAttribute('position')
  const idx = geometry.getAttribute('skinIndex')
  const wt = geometry.getAttribute('skinWeight')
  const bodyBone = rig.sculpts.body.mesh.skeleton.bones.findIndex((b) => b.name === 'body')
  const pivotY = rig.body.position.y
  const neck = rig.head.position.y
  const box = new THREE.Box3()
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    let best = 0
    for (let k = 1; k < 4; k++) if (wt.getComponent(i, k) > wt.getComponent(i, best)) best = k
    if (idx.getComponent(i, best) !== bodyBone) continue
    v.fromBufferAttribute(pos, i)
    v.y -= pivotY
    if (v.y < 0.05 || v.y > neck) continue
    box.expandByPoint(v)
  }
  // Clothes flare at the hem and the collar: the solid middle is a little smaller.
  return box.expandByVector(new THREE.Vector3(-0.02, 0, -0.02))
}

function inChest(box: THREE.Box3, q: THREE.Vector3): boolean {
  if (q.y < box.min.y || q.y > box.max.y) return false
  const c = box.getCenter(new THREE.Vector3())
  const size = box.getSize(new THREE.Vector3())
  const x = (q.x - c.x) / (size.x / 2)
  const z = (q.z - c.z) / (size.z / 2)
  return x * x + z * z < 1
}

/** The head's solid middle: its model's box, shrunk to what an oval head fills. */
function headBox(rig: KeeperRig): THREE.Box3 {
  const geometry = rig.sculpts.face.mesh.geometry
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const box = geometry.boundingBox!.clone().translate(rig.head.position)
  const size = box.getSize(new THREE.Vector3())
  return box.expandByVector(size.multiplyScalar(-0.2))
}

function posed(mode: 'idle' | 'crouch'): KeeperRig {
  const rig = buildKeeper()
  for (let i = 0; i < 12; i++) rig.motion.update(1, mode, true)
  rig.root.position.set(0, 0.02, 0)
  rig.root.rotation.y = 0.4
  rig.root.updateMatrixWorld(true)
  return rig
}

/** Shoulder, elbow and palm in the body bone's frame, read from the bones. */
function joints(rig: KeeperRig, side: Side): { s: THREE.Vector3; e: THREE.Vector3; p: THREE.Vector3 } {
  rig.root.updateMatrixWorld(true)
  const arm = side < 0 ? rig.armL : rig.armR
  const fore = side < 0 ? rig.foreL : rig.foreR
  const toBody = (w: THREE.Vector3): THREE.Vector3 => rig.body.worldToLocal(w)
  return {
    s: toBody(arm.getWorldPosition(new THREE.Vector3())),
    e: toBody(fore.getWorldPosition(new THREE.Vector3())),
    p: toBody(fore.localToWorld(new THREE.Vector3(side * rig.hand[0], rig.hand[1], rig.hand[2]))),
  }
}

/** Targets all round the keeper (world): every 30 degrees, near to far, ground to head height. */
function targets(rig: KeeperRig): THREE.Vector3[] {
  const out: THREE.Vector3[] = []
  const c = rig.root.position
  for (let deg = 0; deg < 360; deg += 30) {
    for (const r of [0.08, 0.2, 0.35, 0.55, 0.9]) {
      for (const y of [0.03, 0.2, 0.45, 0.7, 0.95, 1.3]) {
        const a = (deg * Math.PI) / 180
        out.push(new THREE.Vector3(c.x + Math.sin(a) * r, y, c.z + Math.cos(a) * r))
      }
    }
  }
  return out
}

function check(rig: KeeperRig, side: Side, at: THREE.Vector3, chest: THREE.Box3, head: THREE.Box3, label: string): void {
  const { s, e, p } = joints(rig, side)
  // Out and down: the elbow never rises above the shoulder (nor, for a hand
  // raised high, above the middle of the arm) and never comes in past the
  // shoulder towards the body's middle.
  expect(e.y - Math.max(s.y, (s.y + p.y) / 2), `${label}: elbow raised`).toBeLessThan(0.03)
  expect((e.x - s.x) * side, `${label}: elbow in towards the body`).toBeGreaterThan(-0.03)
  // Never inverted: where the elbow's set direction (out and down) is not
  // along the reach itself, the elbow is on that side of the shoulder-palm line.
  const line = p.clone().sub(s)
  const u = line.clone().normalize()
  const pole = new THREE.Vector3(side * feel.reach.elbowPole[0], feel.reach.elbowPole[1], feel.reach.elbowPole[2]).normalize()
  const across = pole.addScaledVector(u, -pole.dot(u))
  const off = e.clone().sub(s)
  off.addScaledVector(u, -off.dot(u))
  if (across.length() > 0.5 && off.length() > 0.01) {
    expect(off.normalize().dot(across.normalize()), `${label}: elbow inverted`).toBeGreaterThan(0)
  }
  // Hand and forearm clear of the chest and the head.
  const q = new THREE.Vector3()
  for (let i = 0; i <= 8; i++) {
    q.lerpVectors(e, p, i / 8)
    expect(inChest(chest, q), `${label}: forearm through the chest at ${i}/8 (palm ${p.toArray().map((v) => v.toFixed(2))})`).toBe(false)
    expect(head.containsPoint(q), `${label}: forearm through the head at ${i}/8`).toBe(false)
  }
  void at
}

describe('the arm reaches like an arm', () => {
  for (const mode of ['idle', 'crouch'] as const) {
    it(`${mode}: with the hand on the target's side, all round`, () => {
      const rig = posed(mode)
      const chest = chestBox(rig)
      const head = headBox(rig)
      expect(chest.isEmpty()).toBe(false)
      for (const at of targets(rig)) {
        const { side } = reachToward(rig, at, feel.petting.armStretchMax)
        check(rig, side, at, chest, head, `${mode} ${side} → ${at.toArray().map((v) => v.toFixed(2))}`)
      }
    })

    it(`${mode}: with one hand held to, even for a target on the far side or behind`, () => {
      const rig = posed(mode)
      const chest = chestBox(rig)
      const head = headBox(rig)
      for (const side of [1, -1] as const) {
        for (const at of targets(rig)) {
          reach(rig, side, at, feel.petting.armStretchMax)
          check(rig, side, at, chest, head, `${mode} fixed ${side} → ${at.toArray().map((v) => v.toFixed(2))}`)
        }
      }
    })
  }

  it('never flips: a target moved a little moves the elbow a little', () => {
    const rig = posed('crouch')
    const c = rig.root.position
    let last: THREE.Vector3 | null = null
    let worst = 0
    // Round the keeper at hand height and down to the ground, in small steps.
    for (let i = 0; i <= 720; i++) {
      const a = (i / 720) * Math.PI * 4
      const y = 0.05 + 0.5 * (0.5 + 0.5 * Math.cos(a * 0.5))
      const at = new THREE.Vector3(c.x + Math.sin(a) * 0.35, y, c.z + Math.cos(a) * 0.35)
      reach(rig, 1, at, feel.petting.armStretchMax)
      const { e } = joints(rig, 1)
      if (last) worst = Math.max(worst, e.distanceTo(last))
      last = e
    }
    // A step round is about 3cm at the target; an elbow that flips jumps a whole forearm.
    expect(worst).toBeLessThan(0.05)
  })

  it('reaches a target in easy reach exactly', () => {
    const rig = posed('idle')
    // Ahead and a little out on the +x side, at waist height.
    const at = rig.root.localToWorld(new THREE.Vector3(0.16, 0.55, 0.18))
    expect(reach(rig, 1, at, 1)).toBeLessThan(0.01)
  })
})
