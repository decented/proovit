/**
 * Handling — how pieces move in the hand and settle when set down.
 *
 * The contract these tests hold:
 *   - the carried piece's POSITION is exactly under the pointer; everything new
 *     is rotation, squash or the water's surface;
 *   - everything comes to rest, and rests in EXACTLY the pose reduced motion
 *     reaches at once (countability depends on it);
 *   - reduced motion creates none of it;
 *   - identical pieces move identically (no randomness);
 *   - a landing makes one sound of its material, never doubled, never a
 *     judgement.
 */

import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { feel } from '@tuning/index'
import { PATCHES } from '../../app/audio/cues'
import { catalogue } from '../../content/strings'
import { createChoreRoom } from './roomScene'
import { createGridStage } from './gridStage'
import { createChoreStage } from './index'
import { handlingClassFor, landingCueFor, LANDING_CUES } from './handling'
import { buildPieceMesh, WATER_CHILD } from './pieceArt'
import { StageRenderer } from './stageRenderer'
import type { StageSnapshot } from './types'

const H = feel.handling
const FRAME = 1 / 60
const W = 1024
const HT = 768

const CLASSES: [string, string][] = [
  ['carrot-piece', 'stage.place.root'],
  ['egg', 'stage.place.shell'],
  ['scoop', 'stage.place.metal'],
  ['grain-handful', 'stage.place.soft'],
  ['water-scoop', 'stage.place.water'],
  ['jug', 'stage.place.water'],
  ['straw-bundle', 'stage.place.soft'],
  ['bedding-bale', 'stage.place.soft'],
]

const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: HT }) } as unknown as HTMLCanvasElement

interface Rig {
  stage: StageRenderer
  room: ReturnType<typeof createChoreRoom>
  cues: string[]
  ids: string[]
  layout: Parameters<StageRenderer['setLayout']>[0]
  units: Map<string, THREE.Mesh>
  containers: Map<string, THREE.Group>
}

function rig(kind: string, reduced = false, count = 6): Rig {
  const room = createChoreRoom('barn')
  room.resize(W, HT)
  const cues: string[] = []
  const stage = new StageRenderer({ room, canvas, reducedMotion: reduced, soundHook: (id) => cues.push(id) })
  const ids = Array.from({ length: count }, (_, i) => 'u' + i)
  const layout = {
    units: ids.map((id) => ({ id, kind })),
    containers: [{ id: 'c0', capacity: count }],
    propStyle: 'bowls' as const,
    sourceId: 's',
    leverId: 'l',
  }
  stage.setLayout(layout)
  const r = stage as unknown as { units: Map<string, THREE.Mesh>; containers: Map<string, THREE.Group> }
  const out: Rig = { stage, room, cues, ids, layout, units: r.units, containers: r.containers }
  stage.sync(snap(out, [], null), false)
  return out
}

/** A snapshot with `inBowl` in the container, `held` in hand, the rest in the heap. */
function snap(r: Rig, inBowl: string[], held: string | null): StageSnapshot {
  return {
    contents: { c0: inBowl },
    source: r.ids.filter((id) => !inBowl.includes(id) && id !== held),
    latched: [],
    grabbed: held,
  }
}

function ticks(r: Rig, ms: number): void {
  const n = Math.ceil(ms / (FRAME * 1000))
  for (let i = 0; i < n; i++) r.stage.tick(FRAME)
}

/** Pick one up, take it for a sideways drag with some stops and starts, set it down. */
function carryAndDrop(r: Rig, id = 'u5', onFrame?: (i: number) => void): void {
  r.stage.onGrabbed(id)
  r.stage.sync(snap(r, [], id), true)
  ticks(r, 150)
  const xs = [300, 340, 395, 460, 530, 590, 640, 670, 680, 680, 680, 690, 700, 700, 700, 700, 700, 700]
  xs.forEach((x, i) => {
    r.stage.dragTo(x, 400 - i * 3)
    r.stage.tick(FRAME)
    onFrame?.(i)
  })
  r.stage.onPlaced(id)
  r.stage.sync(snap(r, [id], null), true)
}

interface Pose {
  p: number[]
  q: number[]
  s: number[]
  w: number[] | null
}

function poses(r: Rig): Map<string, Pose> {
  const out = new Map<string, Pose>()
  for (const [id, m] of r.units) {
    const wq = m.getObjectByName(WATER_CHILD)?.quaternion
    out.set(id, {
      p: m.position.toArray(),
      q: m.quaternion.toArray(),
      s: m.scale.toArray(),
      w: wq ? wq.toArray() : null,
    })
  }
  return out
}

function expectSamePoses(a: Map<string, Pose>, b: Map<string, Pose>, tol: number): void {
  for (const [id, pa] of a) {
    const pb = b.get(id)!
    for (let i = 0; i < 3; i++) {
      expect(Math.abs(pa.p[i]! - pb.p[i]!), `${id} position ${i}`).toBeLessThan(tol)
      expect(Math.abs(pa.s[i]! - pb.s[i]!), `${id} scale ${i}`).toBeLessThan(tol)
    }
    for (let i = 0; i < 4; i++) expect(Math.abs(pa.q[i]! - pb.q[i]!), `${id} quaternion ${i}`).toBeLessThan(tol)
    if (pa.w) for (let i = 0; i < 4; i++) expect(Math.abs(pa.w[i]! - pb.w![i]!), `${id} water ${i}`).toBeLessThan(tol)
  }
}

/** Where the ray under a pointer meets the carry plane — what the piece's position must equal. */
function pointerTarget(r: Rig, px: number, py: number): THREE.Vector3 {
  const ray = new THREE.Raycaster()
  ray.setFromCamera(new THREE.Vector2((px / W) * 2 - 1, -(py / HT) * 2 + 1), r.room.camera)
  return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.55), new THREE.Vector3())!
}

const angleDeg = (q: THREE.Quaternion): number => (2 * Math.acos(Math.min(1, Math.abs(q.w))) * 180) / Math.PI

describe('handling classes', () => {
  it('maps every dressed kind to a class, and leaves token and unknown kinds alone', () => {
    for (const [kind] of CLASSES) expect(handlingClassFor(kind), kind).not.toBeNull()
    expect(handlingClassFor('token')).toBeNull()
    expect(handlingClassFor('mystery-thing')).toBeNull()
    expect(handlingClassFor(undefined)).toBeNull()
  })
})

describe('landing at rest (pose exactness)', () => {
  it.each(CLASSES)('%s ends in exactly the reduced-motion pose, and stops animating', (kind) => {
    const live = rig(kind)
    const still = rig(kind, true)
    carryAndDrop(live)
    carryAndDrop(still)
    expect(live.stage.isAnimating()).toBe(true)
    // The snap and the settle together are over within settleMaxMs of the drop
    // (one frame of slack for the 60 Hz clock).
    ticks(live, H.settleMaxMs + 20)
    expect(live.stage.isAnimating()).toBe(false)
    expect(still.stage.isAnimating()).toBe(false)
    expectSamePoses(poses(live), poses(still), 1e-4)
    live.room.dispose()
    still.room.dispose()
  })

  it('also ends exactly at rest for a token (nothing to settle)', () => {
    const live = rig('token')
    const still = rig('token', true)
    carryAndDrop(live)
    carryAndDrop(still)
    ticks(live, 1000)
    expect(live.stage.isAnimating()).toBe(false)
    expectSamePoses(poses(live), poses(still), 1e-4)
  })

  it('is still moving just before settleMaxMs for the slow ones, and over by it for all', () => {
    for (const [kind] of CLASSES) {
      const r = rig(kind)
      carryAndDrop(r)
      ticks(r, feel.interaction.snapMs + 40)
      expect(r.stage.isAnimating(), kind + ' mid-settle').toBe(true)
      ticks(r, H.settleMaxMs - feel.interaction.snapMs - 40 + 20)
      expect(r.stage.isAnimating(), kind).toBe(false)
      expect(r.stage.handlingOf('u5'), kind).toBeUndefined()
    }
  })

  it('lets the swing and the slosh die away within settleMaxMs of the hand stopping', () => {
    for (const [kind] of CLASSES) {
      const r = rig(kind)
      r.stage.onGrabbed('u5')
      r.stage.sync(snap(r, [], 'u5'), true)
      ticks(r, 150)
      for (let i = 0; i < 14; i++) {
        r.stage.dragTo(300 + i * 40, 400)
        r.stage.tick(FRAME)
      }
      const last = pointerTarget(r, 300 + 13 * 40, 400)
      expect(r.stage.handlingOf('u5')!.swingDeg + r.stage.handlingOf('u5')!.sloshDeg, kind + ' moving').toBeGreaterThan(0)
      // The hand stops. No more pointer movement at all.
      ticks(r, H.settleMaxMs + 20)
      const h = r.stage.handlingOf('u5')!
      expect(h.swingDeg, kind + ' swing').toBe(0)
      expect(h.sloshDeg, kind + ' slosh').toBe(0)
      expect(r.stage.isAnimating(), kind + ' animating').toBe(false)
      expect(r.units.get('u5')!.position.distanceTo(last), kind + ' position').toBeLessThan(1e-9)
    }
  })
})

describe('reduced motion', () => {
  it.each(CLASSES)('%s creates no handling state, and every pose is final at once', (kind) => {
    const r = rig(kind, true)
    r.stage.onGrabbed('u5')
    expect(r.stage.handlingOf('u5')).toBeUndefined()
    r.stage.sync(snap(r, [], 'u5'), true)
    for (let i = 0; i < 6; i++) {
      r.stage.dragTo(300 + i * 60, 400)
      r.stage.tick(FRAME)
      expect(r.stage.handlingOf('u5')).toBeUndefined()
      expect(r.units.get('u5')!.quaternion.angleTo(new THREE.Quaternion())).toBe(0)
    }
    r.stage.onPlaced('u5')
    r.stage.sync(snap(r, ['u5'], null), true)
    expect(r.stage.handlingOf('u5')).toBeUndefined()
    expect(r.stage.isAnimating()).toBe(false)
    const m = r.units.get('u5')!
    expect(m.quaternion.angleTo(new THREE.Quaternion())).toBe(0)
    expect(m.scale.x).toBeCloseTo(m.userData.restScale, 9)
    expect(m.scale.y).toBeCloseTo(m.userData.restScale, 9)
  })

  it('turning reduced motion on mid-settle puts everything in its rest pose at once', () => {
    const live = rig('carrot-piece')
    const still = rig('carrot-piece', true)
    carryAndDrop(live)
    carryAndDrop(still)
    ticks(live, feel.interaction.snapMs + 100)
    live.stage.setReducedMotion(true)
    expect(live.stage.isAnimating()).toBe(false)
    expectSamePoses(poses(live), poses(still), 1e-4)
  })
})

describe('carrying', () => {
  it('swings the carrot about its pose, bounded, with its position exactly under the pointer', () => {
    const r = rig('carrot-piece')
    r.stage.onGrabbed('u5')
    r.stage.sync(snap(r, [], 'u5'), true)
    ticks(r, 150)
    const pose = new THREE.Quaternion()
    let maxSwing = 0
    const xs = [300, 340, 395, 460, 530, 590, 640, 670, 680, 680, 680, 690, 700, 700]
    xs.forEach((x, i) => {
      const y = 400 - i * 3
      r.stage.dragTo(x, y)
      const target = pointerTarget(r, x, y)
      r.stage.tick(FRAME)
      const m = r.units.get('u5')!
      expect(m.position.distanceTo(target), `position at ${i}`).toBeLessThan(1e-9)
      const h = r.stage.handlingOf('u5')!
      expect(h.swingDeg).toBeLessThanOrEqual(H.classes.root.swingMaxDeg + 1e-6)
      maxSwing = Math.max(maxSwing, h.swingDeg)
      pose.copy(m.quaternion)
    })
    expect(maxSwing).toBeGreaterThan(3)
    // The carry pose is the greens-up tilt (about 55 degrees), with the swing on top of it.
    expect(angleDeg(pose)).toBeGreaterThan(H.classes.root.poseDeg - H.classes.root.swingMaxDeg - 1)
    expect(angleDeg(pose)).toBeLessThan(H.classes.root.poseDeg + H.classes.root.swingMaxDeg + 1)
  })

  it('swings the egg less than the carrot; the token does not rotate at all', () => {
    const peak = (kind: string): number => {
      const r = rig(kind)
      let max = 0
      carryAndDrop(r, 'u5', () => {
        max = Math.max(max, r.stage.handlingOf('u5')?.swingDeg ?? 0)
      })
      return max
    }
    const carrot = peak('carrot-piece')
    const egg = peak('egg')
    expect(egg).toBeGreaterThan(0)
    expect(egg).toBeLessThan(carrot)
    for (const kind of ['scoop', 'grain-handful', 'water-scoop', 'jug', 'straw-bundle']) {
      expect(peak(kind), kind).toBeLessThanOrEqual(carrot)
    }

    const t = rig('token')
    t.stage.onGrabbed('u5')
    t.stage.sync(snap(t, [], 'u5'), true)
    for (let i = 0; i < 30; i++) {
      t.stage.dragTo(300 + i * 12, 400)
      t.stage.tick(FRAME)
      expect(t.stage.handlingOf('u5')).toBeUndefined()
      expect(t.units.get('u5')!.quaternion.angleTo(new THREE.Quaternion())).toBe(0)
    }
    t.stage.onPlaced('u5')
    t.stage.sync(snap(t, ['u5'], null), true)
    for (let i = 0; i < 40; i++) {
      t.stage.tick(FRAME)
      expect(t.units.get('u5')!.quaternion.angleTo(new THREE.Quaternion())).toBe(0)
    }
  })

  it('keeps the vessel nearly level and slosh only the water while carrying', () => {
    const r = rig('jug')
    let maxTilt = 0
    let maxSlosh = 0
    carryAndDrop(r, 'u5', () => {
      const m = r.units.get('u5')!
      maxTilt = Math.max(maxTilt, angleDeg(m.quaternion))
      const water = m.getObjectByName(WATER_CHILD)!
      maxSlosh = Math.max(maxSlosh, angleDeg(water.quaternion))
    })
    expect(maxTilt).toBeLessThanOrEqual(H.classes.water.swingMaxDeg + 1e-6)
    expect(maxSlosh).toBeGreaterThan(2)
    expect(maxSlosh).toBeLessThanOrEqual(H.classes.water.sloshMaxDeg + 1e-6)
  })

  it('keeps the water surface level and inside the rim at rest', () => {
    for (const kind of ['water-scoop', 'jug']) {
      const m = buildPieceMesh(kind)
      expect(m.children.length).toBe(1)
      const water = m.getObjectByName(WATER_CHILD) as THREE.Mesh
      expect(water.quaternion.angleTo(new THREE.Quaternion())).toBe(0)
      water.geometry.computeBoundingBox()
      const box = water.geometry.boundingBox!
      const rim = kind === 'jug' ? 0.0605 : 0.0763
      expect(Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z), kind).toBeLessThanOrEqual(rim + 1e-4)
      // Tilted as far as it ever goes, its edge still sits below the top of the piece.
      const tilt = (H.classes.water.sloshMaxDeg * Math.PI) / 180
      const edge = water.position.y + rim * Math.sin(tilt) + box.max.y
      m.geometry.computeBoundingBox()
      expect(edge, kind).toBeLessThan(m.geometry.boundingBox!.max.y)
    }
  })

  it('stays finite and inside its bounds under long frames (tick 0.1 s, repeatedly)', () => {
    for (const [kind] of CLASSES) {
      const r = rig(kind)
      r.stage.onGrabbed('u5')
      r.stage.sync(snap(r, [], 'u5'), true)
      const cls = handlingClassFor(kind)!
      const max = H.classes[cls].swingMaxDeg
      for (let i = 0; i < 120; i++) {
        r.stage.dragTo(100 + ((i * 97) % 800), 200 + ((i * 53) % 300))
        r.stage.tick(0.1)
        const h = r.stage.handlingOf('u5')
        const q = r.units.get('u5')!.quaternion
        expect([q.x, q.y, q.z, q.w].every(Number.isFinite), `${kind} quaternion at ${i}`).toBe(true)
        if (h) {
          expect(Number.isFinite(h.swingDeg)).toBe(true)
          expect(h.swingDeg, `${kind} swing at ${i}`).toBeLessThanOrEqual(max + 1e-6)
          expect(h.sloshDeg).toBeLessThanOrEqual((H.classes.water.sloshMaxDeg ?? 0) + 1e-6)
        }
      }
      r.stage.onPlaced('u5')
      r.stage.sync(snap(r, ['u5'], null), true)
      for (let i = 0; i < 20; i++) r.stage.tick(0.1)
      expect(r.stage.isAnimating(), kind).toBe(false)
    }
  })

  it('moves identical pieces identically, tick for tick', () => {
    for (const kind of ['carrot-piece', 'egg', 'jug', 'scoop', 'straw-bundle']) {
      const a: Pose[][] = []
      const b: Pose[][] = []
      for (const log of [a, b]) {
        const r = rig(kind)
        carryAndDrop(r, 'u5', () => log.push([...poses(r).values()]))
        for (let i = 0; i < 60; i++) {
          r.stage.tick(FRAME)
          log.push([...poses(r).values()])
        }
      }
      expect(JSON.stringify(a), kind).toBe(JSON.stringify(b))
    }
  })
})

describe('landing', () => {
  it('rocks the carrot and the egg, squashes the scoop and grain, and never squashes an egg', () => {
    const extremes = (kind: string): { rock: number; squash: number } => {
      const r = rig(kind)
      carryAndDrop(r)
      let rock = 0
      let squash = 0
      // The snap takes 180 ms (11 frames at 60 Hz); the pose is still fading out
      // until then. What follows is the settle.
      ticks(r, feel.interaction.snapMs + 20)
      for (let i = 0; i < 80; i++) {
        r.stage.tick(FRAME)
        const m = r.units.get('u5')!
        rock = Math.max(rock, angleDeg(m.quaternion))
        squash = Math.max(squash, 1 - m.scale.y / m.userData.restScale)
      }
      return { rock, squash }
    }
    const carrot = extremes('carrot-piece')
    expect(carrot.rock).toBeGreaterThan(3)
    expect(carrot.rock).toBeLessThanOrEqual(14.01)
    const egg = extremes('egg')
    expect(egg.rock).toBeGreaterThan(3)
    expect(egg.squash).toBeLessThan(0.0001)
    for (const kind of ['scoop', 'grain-handful']) {
      const x = extremes(kind)
      expect(x.squash, kind).toBeGreaterThan(0.05)
      expect(x.squash, kind).toBeLessThanOrEqual(0.14)
      expect(x.rock, kind).toBeLessThan(0.01)
    }
    const water = extremes('jug')
    expect(water.squash).toBeLessThanOrEqual(0.14)
  })

  it('oscillates the water a few times after the jug lands, then lies flat', () => {
    const r = rig('jug')
    carryAndDrop(r)
    const water = r.units.get('u5')!.getObjectByName(WATER_CHILD)!
    let flips = 0
    let last = 0
    let peak = 0
    for (let i = 0; i < 80; i++) {
      r.stage.tick(FRAME)
      const a = new THREE.Euler().setFromQuaternion(water.quaternion, 'XYZ').z
      if (Math.abs(a) > 1e-3 && last !== 0 && Math.sign(a) !== Math.sign(last)) flips++
      if (Math.abs(a) > 1e-3) last = a
      peak = Math.max(peak, Math.abs(a))
    }
    expect(flips).toBeGreaterThanOrEqual(2)
    expect(peak).toBeLessThanOrEqual((H.classes.water.sloshLandDeg * Math.PI) / 180 + 1e-6)
    expect(water.quaternion.angleTo(new THREE.Quaternion())).toBe(0)
  })

  it('plays the same landing whatever the container (no reaction depends on correctness)', () => {
    // A landing in a crate that happens to be "wrong" is the same code path: the
    // renderer is never told. Landing twice in different containers gives the
    // same dip and the same settle.
    const dip = (kind: string): number => {
      const r = rig(kind)
      const crate = r.containers.get('c0')!
      const rest = crate.scale.x
      carryAndDrop(r)
      let min = Infinity
      for (let i = 0; i < 60; i++) {
        r.stage.tick(FRAME)
        min = Math.min(min, crate.scale.x / rest)
      }
      return min
    }
    // A token's landing (today's behaviour) leaves the container alone.
    const token = rig('token')
    const tokenCrate = token.containers.get('c0')!
    const tokenRest = tokenCrate.scale.clone()
    carryAndDrop(token)
    ticks(token, 800)
    expect(tokenCrate.scale.distanceTo(tokenRest)).toBe(0)
    // Every class dips its container by the same amount.
    const dips = ['carrot-piece', 'egg', 'scoop', 'jug', 'straw-bundle'].map(dip)
    for (const d of dips) expect(d).toBeCloseTo(H.containerNudgeScale, 2)
    expect(Math.max(...dips) - Math.min(...dips)).toBeLessThan(0.001)
  })

  it('gives the container its dip and then exactly its own scale back', () => {
    const r = rig('carrot-piece')
    const crate = r.containers.get('c0')!
    const rest = crate.scale.clone()
    carryAndDrop(r)
    ticks(r, 1200)
    expect(crate.scale.distanceTo(rest)).toBe(0)
    expect(r.stage.isAnimating()).toBe(false)
  })
})

describe('demonstration path (grab and drop in the same frame)', () => {
  function stageWith(kind: string, reduced = false) {
    const room = createChoreRoom('barn')
    room.resize(W, HT)
    const cues: string[] = []
    const stage = createChoreStage({ room, canvas, reducedMotion: reduced, soundHook: (id) => cues.push(id) })
    const ids = ['a', 'b', 'c', 'd']
    stage.setLayout({
      units: ids.map((id) => ({ id, kind })),
      containers: [{ id: 'c0', capacity: 4 }],
      propStyle: 'bowls',
      sourceId: 's',
      leverId: 'l',
    })
    return { stage, cues, ids, room }
  }

  it.each(CLASSES)('%s lands, sounds once for a batch of drops, and ends at rest', (kind, cue) => {
    const live = stageWith(kind)
    const still = stageWith(kind, true)
    for (const s of [live, still]) {
      for (const id of s.ids.slice(0, 3)) {
        expect(s.stage.apply({ kind: 'grab', unitId: id }).accepted).toBe(true)
        expect(s.stage.apply({ kind: 'drop', unitId: id, targetId: 'c0' }).accepted).toBe(true)
      }
    }
    expect(live.cues.filter((c) => c === 'stage.pickup')).toHaveLength(3)
    expect(live.cues.filter((c) => c === cue)).toHaveLength(1)
    expect(live.cues.filter((c) => c.startsWith('stage.place'))).toHaveLength(1)
    expect(live.stage.isAnimating()).toBe(true)
    // Past the snap, the pieces are settling (a landing is playing)...
    for (let i = 0; i < 14; i++) live.stage.tick(FRAME)
    expect(live.stage.isAnimating()).toBe(true)
    // ...and it all ends, in the same pose reduced motion reached at once.
    for (let i = 0; i < 80; i++) live.stage.tick(FRAME)
    expect(live.stage.isAnimating()).toBe(false)
    const read = (s: typeof live) => {
      const units = (s.stage as unknown as { inspection: { units: Map<string, THREE.Mesh> } }).inspection.units
      return new Map([...units].map(([id, m]) => [id, { p: m.position.toArray(), q: m.quaternion.toArray(), s: m.scale.toArray(), w: m.getObjectByName(WATER_CHILD)?.quaternion.toArray() ?? null }]))
    }
    expectSamePoses(read(live), read(still), 1e-4)
  })

  it.each(CLASSES)('%s: every piece of a same-frame batch shows its landing (none is lost to the bowl re-laying)', (kind) => {
    const s = stageWith(kind)
    const units = (s.stage as unknown as { inspection: { units: Map<string, THREE.Mesh> } }).inspection.units
    for (const id of ['a', 'b', 'c']) {
      s.stage.apply({ kind: 'grab', unitId: id })
      s.stage.apply({ kind: 'drop', unitId: id, targetId: 'c0' })
    }
    const moved = new Set<string>()
    for (let i = 0; i < 40; i++) {
      s.stage.tick(FRAME)
      if (i < 11) continue // the snap
      for (const id of ['a', 'b', 'c']) {
        const m = units.get(id)!
        const water = m.getObjectByName(WATER_CHILD)
        if (
          m.quaternion.angleTo(new THREE.Quaternion()) > 0.005 ||
          Math.abs(m.scale.y / m.scale.x - 1) > 0.003 ||
          (water && water.quaternion.angleTo(new THREE.Quaternion()) > 0.005)
        ) moved.add(id)
      }
    }
    expect([...moved].sort(), kind).toEqual(['a', 'b', 'c'])
  })

  it('a piece still rocking is not snapped upright when the next drop re-lays the bowl', () => {
    const s = stageWith('carrot-piece')
    const units = (s.stage as unknown as { inspection: { units: Map<string, THREE.Mesh> } }).inspection.units
    const a = units.get('a')!
    s.stage.apply({ kind: 'grab', unitId: 'a' })
    s.stage.apply({ kind: 'drop', unitId: 'a', targetId: 'c0' })
    let before = 0
    for (let i = 0; i < 40 && before < 0.03; i++) {
      s.stage.tick(FRAME)
      before = a.quaternion.angleTo(new THREE.Quaternion())
    }
    expect(before).toBeGreaterThan(0.03)
    s.stage.apply({ kind: 'grab', unitId: 'b' })
    s.stage.apply({ kind: 'drop', unitId: 'b', targetId: 'c0' })
    expect(Math.abs(a.quaternion.angleTo(new THREE.Quaternion()) - before)).toBeLessThan(1e-9)
    for (let i = 0; i < 90; i++) s.stage.tick(FRAME)
    expect(s.stage.isAnimating()).toBe(false)
    expect(a.quaternion.angleTo(new THREE.Quaternion())).toBe(0)
  })

  it('sounds once per frame, and again on a later frame', () => {
    const s = stageWith('carrot-piece')
    s.stage.apply({ kind: 'grab', unitId: 'a' })
    s.stage.apply({ kind: 'drop', unitId: 'a', targetId: 'c0' })
    s.stage.apply({ kind: 'grab', unitId: 'b' })
    s.stage.apply({ kind: 'drop', unitId: 'b', targetId: 'c0' })
    expect(s.cues.filter((c) => c === 'stage.place.root')).toHaveLength(1)
    s.stage.tick(FRAME)
    s.stage.apply({ kind: 'grab', unitId: 'c' })
    s.stage.apply({ kind: 'drop', unitId: 'c', targetId: 'c0' })
    expect(s.cues.filter((c) => c === 'stage.place.root')).toHaveLength(2)
  })

  it('a token still sounds stage.place on every landing', () => {
    const s = stageWith('token')
    for (const id of ['a', 'b']) {
      s.stage.apply({ kind: 'grab', unitId: id })
      s.stage.apply({ kind: 'drop', unitId: id, targetId: 'c0' })
    }
    expect(s.cues.filter((c) => c === 'stage.place')).toHaveLength(2)
    expect(s.cues.some((c) => c.startsWith('stage.place.'))).toBe(false)
  })

  it('puts a piece back with the same landing (cancelGrab)', () => {
    const s = stageWith('egg')
    s.stage.apply({ kind: 'grab', unitId: 'a' })
    s.stage.apply({ kind: 'cancelGrab', unitId: 'a' })
    expect(s.cues.filter((c) => c === 'stage.place.shell')).toHaveLength(1)
    for (let i = 0; i < 90; i++) s.stage.tick(FRAME)
    expect(s.stage.isAnimating()).toBe(false)
  })

  it('a rejected drop is the existing soft bump: no landing, no landing sound', () => {
    const s = stageWith('carrot-piece')
    s.stage.apply({ kind: 'grab', unitId: 'a' })
    s.stage.apply({ kind: 'drop', unitId: 'a', targetId: 'nowhere' })
    expect(s.cues).toContain('stage.reject')
    expect(s.cues.some((c) => c.startsWith('stage.place'))).toBe(false)
  })
})

describe('rebuilding mid-motion (undo, restore)', () => {
  it.each(CLASSES)('%s: setLayout while a piece is settling leaves nothing stale', (kind) => {
    const r = rig(kind)
    carryAndDrop(r)
    ticks(r, feel.interaction.snapMs + 60)
    expect(r.stage.isAnimating()).toBe(true)
    expect(() => r.stage.setLayout(r.layout)).not.toThrow()
    expect(r.stage.isAnimating()).toBe(false)
    expect(r.stage.handlingOf('u5')).toBeUndefined()
    r.stage.sync(snap(r, [], null), false)
    expect(() => ticks(r, 600)).not.toThrow()
    expect(r.stage.isAnimating()).toBe(false)
    for (const m of r.units.values()) expect(m.quaternion.angleTo(new THREE.Quaternion())).toBe(0)
  })

  it('setLayout while a piece is being carried is just as clean', () => {
    const r = rig('jug')
    r.stage.onGrabbed('u5')
    r.stage.sync(snap(r, [], 'u5'), true)
    for (let i = 0; i < 10; i++) {
      r.stage.dragTo(300 + i * 40, 400)
      r.stage.tick(FRAME)
    }
    r.stage.setLayout(r.layout)
    r.stage.sync(snap(r, [], null), false)
    expect(r.stage.isAnimating()).toBe(false)
    expect(() => ticks(r, 300)).not.toThrow()
  })
})

describe('landing cues', () => {
  it.each(CLASSES)('%s fires its own cue once per landing', (kind, cue) => {
    const r = rig(kind)
    carryAndDrop(r)
    expect(r.cues.filter((c) => c.startsWith('stage.place'))).toEqual([cue])
    expect(landingCueFor(handlingClassFor(kind))).toBe(cue)
  })

  it('a token and an unknown kind fire the generic stage.place', () => {
    for (const kind of ['token', 'mystery-thing']) {
      const r = rig(kind)
      carryAndDrop(r)
      expect(r.cues.filter((c) => c.startsWith('stage.place')), kind).toEqual(['stage.place'])
    }
  })

  it('gives every new cue a patch (short, quiet) and a caption that says "(set down)"', () => {
    expect(LANDING_CUES.length).toBeGreaterThanOrEqual(5)
    for (const id of LANDING_CUES) {
      const patch = PATCHES[id]
      expect(patch, id).toBeDefined()
      for (const n of patch!) {
        expect(n.at + n.dur, `${id} length`).toBeLessThan(0.4)
        expect(n.type ?? 'sine', `${id} timbre`).not.toBe('sawtooth')
        expect(n.type ?? 'sine', `${id} timbre`).not.toBe('square')
        expect(n.gain ?? 1, `${id} loudness`).toBeLessThanOrEqual(0.7)
      }
      expect(catalogue[`caption.cue.${id}`]?.text, id).toBe('(set down)')
    }
  })
})

describe('the egg room (grid)', () => {
  function gridRig(kind: string, reduced: boolean) {
    const room = createChoreRoom('coop')
    room.resize(W, HT)
    const grid = createGridStage({ room, canvas, reducedMotion: reduced })
    grid.setLayout({ rows: 2, cols: 3, lidId: 'lid', showCups: false, kind })
    const cells = [[false, false, false], [false, false, false]]
    grid.setCells(cells)
    const meshes: THREE.Mesh[] = []
    room.props.traverse((o) => {
      if (o instanceof THREE.Mesh && (o.userData as { aspectY?: number }).aspectY !== undefined) meshes.push(o)
    })
    return { grid, room, meshes }
  }

  it.each(['egg', 'carrot-piece', 'jug', 'scoop', 'token'])('%s settles after the pop-in and ends exactly as reduced motion does', (kind) => {
    const live = gridRig(kind, false)
    const still = gridRig(kind, true)
    for (const g of [live, still]) g.grid.setCells([[true, false, true], [false, true, false]])
    let animating = 0
    for (let i = 0; i < 90; i++) {
      live.grid.tick(FRAME)
      if (live.grid.isAnimating()) animating++
    }
    expect(live.grid.isAnimating()).toBe(false)
    expect(animating).toBeGreaterThan(0)
    expect(live.meshes.length).toBe(still.meshes.length)
    live.meshes.forEach((m, i) => {
      const s = still.meshes[i]!
      expect(m.position.distanceTo(s.position), `position ${i}`).toBeLessThan(1e-4)
      expect(m.scale.distanceTo(s.scale), `scale ${i}`).toBeLessThan(1e-4)
      expect(m.quaternion.angleTo(s.quaternion), `rotation ${i}`).toBeLessThan(1e-4)
    })
    // Reduced motion: nothing to animate at all.
    expect(still.grid.isAnimating()).toBe(false)
  })

  it('a token set into a cell gets today\'s pop-in and no rotation', () => {
    const g = gridRig('token', false)
    g.grid.setCells([[true, false, false], [false, false, false]])
    for (let i = 0; i < 60; i++) {
      g.grid.tick(FRAME)
      for (const m of g.meshes) expect(m.quaternion.angleTo(new THREE.Quaternion())).toBe(0)
    }
    expect(g.grid.isAnimating()).toBe(false)
  })

  it('an egg wobbles after it is set down', () => {
    const g = gridRig('egg', false)
    g.grid.setCells([[true, false, false], [false, false, false]])
    let wobble = 0
    for (let i = 0; i < 60; i++) {
      g.grid.tick(FRAME)
      for (const m of g.meshes) wobble = Math.max(wobble, m.quaternion.angleTo(new THREE.Quaternion()))
    }
    expect(wobble).toBeGreaterThan(0.03)
  })
})

describe('feel.handling bounds', () => {
  it('keeps every settle short, every squash small and every rock and swing bounded', () => {
    expect(H.settleMaxMs).toBeLessThanOrEqual(450)
    for (const [name, c] of Object.entries(H.classes)) {
      // The snap and the settle together fit inside settleMaxMs (with a frame to spare).
      expect(feel.interaction.snapMs + c.settleMs + 17, `${name} settle`).toBeLessThanOrEqual(H.settleMaxMs)
      expect(c.squash, `${name} squash`).toBeLessThanOrEqual(0.14)
      expect(c.squash, `${name} squash`).toBeGreaterThanOrEqual(0)
      expect(c.rockDeg, `${name} rock`).toBeLessThanOrEqual(14)
      expect(c.swingMaxDeg, `${name} swing`).toBeLessThanOrEqual(28)
      expect(c.swingDamping, `${name} damping`).toBeGreaterThan(0)
    }
    expect(H.containerNudgeScale).toBeGreaterThanOrEqual(0.98)
    expect(H.containerNudgeScale).toBeLessThan(1)
    expect(H.containerNudgeMs).toBeLessThanOrEqual(150)
    expect(H.accelMax).toBeGreaterThan(0)
  })

  it('gives each class its personality', () => {
    const c = H.classes
    // The carrot swings most and hangs by its greens.
    for (const other of [c.shell, c.scoop, c.grain, c.straw, c.water]) expect(c.root.swingMaxDeg).toBeGreaterThan(other.swingMaxDeg)
    expect(c.root.poseDeg).toBeGreaterThanOrEqual(45)
    expect(c.root.poseDeg).toBeLessThanOrEqual(65)
    // An egg is steady, never squashes, and is the slowest to settle.
    expect(c.shell.squash).toBe(0)
    expect(c.shell.swingMaxDeg).toBeLessThan(c.straw.swingMaxDeg)
    for (const other of [c.root, c.scoop, c.grain, c.straw, c.water]) expect(c.shell.settleMs).toBeGreaterThanOrEqual(other.settleMs - 0)
    // Feed and grain: heavy, barely swing, one squash, no rock.
    for (const heavy of [c.scoop, c.grain]) {
      expect(heavy.swingMaxDeg).toBeLessThanOrEqual(8)
      expect(heavy.squash).toBeGreaterThan(0.05)
      expect(heavy.rockDeg).toBe(0)
    }
    // Water: the vessel stays nearly level; the water moves.
    expect(c.water.swingMaxDeg).toBeLessThanOrEqual(8)
    expect(c.water.sloshMaxDeg).toBeGreaterThan(c.water.swingMaxDeg)
    expect(c.water.sloshLandDeg).toBeGreaterThan(0)
  })

  it('leaves the existing interaction constants as they were', () => {
    const i = feel.interaction
    expect(i.snapMs).toBe(180)
    expect(i.snapOvershoot).toBe(0.02)
    expect(i.followSmoothing).toBe(0)
    expect(i.pickupScale).toBe(1.06)
    expect(i.pickupMs).toBe(70)
    expect(i.rejectMs).toBe(150)
    expect(i.rejectBumpPx).toBe(6)
    expect(i.cameraMoveDuringManipulation).toBe(0)
    expect(i.shakeDuringReasoningPx).toBe(0)
  })
})
