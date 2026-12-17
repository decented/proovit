/**
 * A crowded pen, run headlessly (N-83): the animals keep apart, never stand
 * in a prop, still get to the trough, and the keeper walks through them
 * without being stopped.
 */

import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { feel } from '@tuning/index'
import { AnimalsSystem } from './animals'
import type { AnimalView } from './contract'
import type { EmoteSystem } from './emotes'
import { habitatById, propsInside, staticObstacles, type ObstacleCircle, type Pt } from './layout'
import { KeeperSystem } from './keeper'
import { relaxCrowd, type CrowdMember } from './crowd'

const DT = 1 / 30
const emotes = { spawn: () => {} } as unknown as EmoteSystem
const scenery = staticObstacles()

function herd(speciesId: string, n: number): AnimalView[] {
  return Array.from({ length: n }, (_, i) => ({
    animalId: `${speciesId}-${i}`,
    speciesId,
    name: `${speciesId} ${i}`,
    mood: 'content' as const,
    fedToday: false,
  }))
}

function penOf(speciesId: string, n: number) {
  const animals = new AnimalsSystem(new THREE.Scene(), emotes)
  animals.setScenery(scenery)
  animals.setAnimals(herd(speciesId, n))
  return animals
}

/** The closest any two animals come, as a share of how close they may touch. */
function tightestPair(animals: AnimalsSystem): { share: number; who: string } {
  const ids = animals.animalIds()
  let share = Infinity, who = ''
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = animals.actor(ids[i]!)!, b = animals.actor(ids[j]!)!
      if (!a.inCrowd || !b.inCrowd) continue
      const s = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) / (a.bodyRadius + b.bodyRadius)
      if (s < share) [share, who] = [s, `${ids[i]}/${ids[j]}`]
    }
  }
  return { share, who }
}

/** How far any animal's middle is inside a prop of its pen (0 when none is). */
function deepestInProp(animals: AnimalsSystem, props: readonly ObstacleCircle[]): number {
  let deep = 0
  for (const id of animals.animalIds()) {
    const a = animals.actor(id)!
    for (const o of props) deep = Math.max(deep, o.r - Math.hypot(a.pos.x - o.x, a.pos.z - o.z))
  }
  return deep
}

// Crowded: more of each than a pen ever holds in play.
const pens = [
  { habitat: 'goat-pen', species: 'goat', n: 8 },
  { habitat: 'chicken-coop', species: 'chicken', n: 10 },
  { habitat: 'rabbit-run', species: 'rabbit', n: 8 },
  { habitat: 'donkey-paddock', species: 'donkey', n: 4 },
] as const

/**
 * Feed the pen and run until all are eating (or `limit` seconds pass). Each
 * one must have walked to its own place at the trough: the time-out that
 * eats where it stands is for a pen gone wrong, never the way it works.
 */
function feedAndWatch(animals: AnimalsSystem, habitatId: string, keeper: Pt, limit: number) {
  animals.showFed(habitatId)
  const ids = animals.animalIds()
  const ate = new Map<string, number>()
  const missedBy = new Map<string, number>()
  let worst = { share: Infinity, who: '' }
  for (let t = 0; t < limit && ate.size < ids.length; t += DT) {
    animals.update(DT, keeper, true)
    for (const id of ids) {
      const a = animals.actor(id)!
      if (ate.has(id) || a.mode !== 'eating') continue
      ate.set(id, t)
      const stand = a.goal()!
      missedBy.set(id, Math.hypot(a.pos.x - stand.x, a.pos.z - stand.z))
    }
    const pair = tightestPair(animals)
    if (pair.share < worst.share) worst = pair
  }
  return { ids, ate, missedBy, worst }
}

describe('a crowded pen', () => {
  for (const pen of pens) {
    it(`${pen.species}: apart, out of the props, and all at the trough in time`, () => {
      const animals = penOf(pen.species, pen.n)
      const props = propsInside(habitatById.get(pen.habitat)!, scenery)
      const keeper: Pt = { x: 0, z: -30 } // away across the farm
      let worst = { share: Infinity, who: '' }
      let deepest = 0
      // Two minutes of pottering about, settled first for a few seconds
      // (they all start on their spawn spots).
      for (let t = 0; t < 120; t += DT) {
        animals.update(DT, keeper, true)
        if (t < 3) continue
        const pair = tightestPair(animals)
        if (pair.share < worst.share) worst = pair
        deepest = Math.max(deepest, deepestInProp(animals, props))
      }
      expect(worst.share, `closest pair ${worst.who}`).toBeGreaterThan(0.8)
      expect(deepest, 'an animal stood in a prop').toBeLessThan(0.02)

      // Feeding time: every one of them gets there, by walking.
      const fed = feedAndWatch(animals, pen.habitat, keeper, 12)
      expect(fed.ate.size, 'everyone eating').toBe(fed.ids.length)
      expect(Math.max(...fed.ate.values()), 'slowest to the trough (s)').toBeLessThan(feel.movement.animalTroughMaxSeconds)
      for (const [id, d] of fed.missedBy) expect(d, `${id} ate this far from its place`).toBeLessThan(0.3)
      expect(Math.min(worst.share, fed.worst.share), `closest pair at the trough ${fed.worst.who}`).toBeGreaterThan(0.8)
    })
  }

  // The paddock's trough is two touching circles: a donkey that settled
  // behind it must go round the pair, not stall against the join between them.
  for (const n of [2, 3, 4]) {
    it(`${n} donkeys settled anywhere all walk round the trough to their places`, () => {
      const animals = penOf('donkey', n)
      const keeper: Pt = { x: 0, z: -30 }
      for (let t = 0; t < 20; t += DT) animals.update(DT, keeper, true)
      const fed = feedAndWatch(animals, 'donkey-paddock', keeper, 12)
      expect(fed.ate.size, 'everyone eating').toBe(n)
      for (const [id, d] of fed.missedBy) expect(d, `${id} ate this far from its place`).toBeLessThan(0.3)
      expect(Math.max(...fed.ate.values()), 'slowest to the trough (s)').toBeLessThan(feel.movement.animalTroughMaxSeconds)
    })
  }
})

describe('the keeper among the animals', () => {
  const pen = habitatById.get('goat-pen')!
  const from = { x: pen.center.x - 2.4, z: pen.center.z }
  const to = { x: pen.center.x + 2.4, z: pen.center.z }

  /** A keeper at `from` with a wall of goats across the way to `to`. */
  function setUp() {
    const animals = penOf('goat', 6)
    const keeper = new KeeperSystem(new THREE.Scene(), scenery)
    keeper.setStance({ pose: 'stand', at: from, yaw: Math.PI / 2, lift: 0 })
    keeper.setStance(null, from)
    animals.animalIds().forEach((id, i) => {
      const a = animals.actor(id)!
      a.pos = { x: pen.center.x, z: pen.center.z - 1.25 + i * 0.5 }
      a.place()
    })
    const frame = () => {
      keeper.setSoftBodies(animals.bodyCircles())
      keeper.update(DT, true)
      animals.update(DT, keeper.position, true)
    }
    return { animals, keeper, frame }
  }

  it('a tap-walk through a crowd arrives, and is never stopped', async () => {
    const { keeper, frame } = setUp()
    let arrived: boolean | null = null
    void keeper.walkToPoint(to).then((ok) => (arrived = ok))
    const straight = Math.hypot(to.x - from.x, to.z - from.z) / feel.movement.walkSpeed
    let t = 0
    for (; t < straight * 3 && arrived === null; t += DT) {
      frame()
      await Promise.resolve()
    }
    expect(arrived).toBe(true)
    const p = keeper.position
    expect(Math.hypot(p.x - to.x, p.z - to.z), 'where it ended').toBeLessThan(feel.movement.arriveRadius + 0.05)
    expect(t, 'time taken (s)').toBeLessThan(straight * 1.6 + 0.5)
  })

  it('steering straight through a crowd keeps full pace', () => {
    const { keeper, frame } = setUp()
    keeper.setSteerVector(1, 0)
    const steps = Math.round(1.2 / DT)
    for (let i = 0; i < steps; i++) frame()
    keeper.setSteerVector(0, 0)
    const went = keeper.position.x - from.x
    expect(went).toBeGreaterThan(feel.movement.walkSpeed * steps * DT * 0.95)
  })

  it('the animals make way: none is left under the keeper', () => {
    const { animals, keeper, frame } = setUp()
    keeper.setSteerVector(1, 0)
    let worst = Infinity
    for (let t = 0; t < 1.5; t += DT) {
      frame()
      for (const c of animals.bodyCircles()) {
        const d = Math.hypot(c.x - keeper.position.x, c.z - keeper.position.z) - (c.r + feel.movement.keeperRadiusM)
        worst = Math.min(worst, d)
      }
    }
    // Touching, perhaps, for a frame as it is shouldered aside; never inside.
    expect(worst).toBeGreaterThan(-0.08)
  })
})

describe('an animal pinned between the keeper and a fence', () => {
  it('slips round the keeper a little each frame, never in one jump', () => {
    // A fence of posts along x = 0, the keeper walking straight at it.
    const fence: ObstacleCircle[] = Array.from({ length: 13 }, (_, i) => ({ x: 0, z: -3 + i * 0.5, r: 0.4 }))
    const cfg = { yieldMarginM: 0.2, yieldSpeedMps: 1.4, yieldSideways: 0.75 }
    const speed = feel.movement.walkSpeed
    const m: CrowdMember = {
      pos: { x: -0.72, z: 0.01 },
      r: 0.42,
      sceneryR: 0.3,
      give: 1,
      scenery: fence,
      yieldsToKeeper: true,
      bounds: (p) => p,
    }
    const keeper = { pos: { x: -2, z: 0 }, r: 0.3, vel: { x: speed, z: 0 } }
    const dt = 1 / 60
    let biggest = 0
    for (let i = 0; i < 30; i++) {
      keeper.pos = { x: Math.min(-0.72 - 0.42, keeper.pos.x + speed * dt), z: 0 }
      const before = { ...m.pos }
      relaxCrowd([m], keeper, dt, cfg)
      biggest = Math.max(biggest, Math.hypot(m.pos.x - before.x, m.pos.z - before.z))
    }
    expect(Math.hypot(m.pos.x - keeper.pos.x, m.pos.z - keeper.pos.z), 'got out from under the keeper').toBeGreaterThan((m.r + keeper.r) * 0.9)
    for (const post of fence) expect(Math.hypot(m.pos.x - post.x, m.pos.z - post.z), 'and out of the fence').toBeGreaterThan(post.r + m.sceneryR - 0.01)
    // Never further in a frame than it makes way plus the keeper's step.
    expect(biggest).toBeLessThan((cfg.yieldSpeedMps + speed) * dt * 1.5)
  })
})
