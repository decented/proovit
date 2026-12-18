/**
 * Headless behaviour tests for the three.js side of the world layer —
 * runnable in node because the procedural models never touch the DOM.
 * Covers: animal walk-cycle phase stability, the morning trough reset,
 * visitor departure with/without value-box payment, and the full scene
 * dispose pass (tracked allocations, since node has no WebGL context).
 */

import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { PathSweep } from './pathSweep'
import { AnimalActor } from './animals'
import type { AnimalView } from './contract'
import type { EmoteSystem } from './emotes'
import { feedingPlace, fenceObstacles, habitatById, landmarks, pathPolylines } from './layout'
import { buildPath } from './models/nature'
import { disposePartGeometries } from './models/parts'
import { disposeMaterials } from './palette'
import { buildFarmScene } from './scene'
import { VisitorsSystem } from './visitors'
import { feel } from '@tuning/index'

const DT = 1 / 60

/** Minimal emote sink — real EmoteSystem draws canvas textures (DOM-only). */
function stubEmotes(spawned?: string[]): EmoteSystem {
  return {
    spawn: (_pos: THREE.Vector3, kind: string) => {
      spawned?.push(kind)
    },
  } as unknown as EmoteSystem
}

describe('animal walk cycle', () => {
  it('legs swing smoothly on a stable per-instance phase — no per-frame jumps', () => {
    const habitat = habitatById.get('goat-pen')!
    const view: AnimalView = {
      animalId: 'goat-1',
      speciesId: 'goat',
      name: 'Clover',
      mood: 'content',
      fedToday: false,
    }
    const actor = new AnimalActor(view, habitat, 0)
    // Start in the far corner so the trough walk lasts several seconds.
    actor.pos = {
      x: habitat.center.x + habitat.halfW - 1.5,
      z: habitat.center.z + habitat.halfD - 1.5,
    }
    actor.startEating() // 'toTrough' — the walk-cycle branch
    const emotes = stubEmotes()
    const keeperFar = { x: 999, z: 999 }
    let elapsed = 0
    let prevSwing: number | null = null
    let maxDelta = 0
    let maxSwing = 0
    for (let i = 0; i < 60 * 20 && actor.mode === 'toTrough'; i++) {
      elapsed += DT
      actor.update(DT, keeperFar, [], emotes, false, null, elapsed)
      if (actor.mode !== 'toTrough') break
      const swing = actor.rig.legs[0]!.rotation.x
      if (prevSwing !== null) maxDelta = Math.max(maxDelta, Math.abs(swing - prevSwing))
      maxSwing = Math.max(maxSwing, Math.abs(swing))
      prevSwing = swing
    }
    // swing = sin(9·t + phase)·0.4 → per-frame delta ≤ 9·0.4/60 = 0.06.
    // A per-frame random phase (the old defect) produced deltas up to ~0.8.
    expect(maxSwing).toBeGreaterThan(0.2) // the legs really swing
    expect(maxDelta).toBeLessThan(0.1) // and they swing smoothly
  })
})

describe('feeding with reduced motion', () => {
  it.each([['goat-pen', 4], ['rabbit-run', 5], ['chicken-coop', 6], ['duck-pond', 3], ['guinea-garden', 6], ['sheep-meadow', 3], ['donkey-paddock', 2]] as const)(
    'gives every resident of %s a reachable place at the feeder', (id, count) => {
      const habitat = habitatById.get(id)!
      const obstacles = fenceObstacles(habitat, 1.1, 0.4)
      const places: THREE.Vector2[] = []
      for (let index = 0; index < count; index++) {
        const actor = new AnimalActor({
          animalId: id + index, speciesId: habitat.speciesId, name: id, mood: 'content', fedToday: true,
        }, habitat, index)
        const restY = actor.rig.body.position.y
        actor.pos = { ...habitat.center }
        actor.startEating(index, count)
        const emotes = stubEmotes()
        for (let i = 0; i < 1200 && actor.mode === 'toTrough'; i++) {
          actor.update(DT, { x: 999, z: 999 }, obstacles, emotes, true, null, i * DT)
        }
        expect(actor.mode, id + ' feeding place ' + index).toBe('eating')
        const { stand, food } = feedingPlace(habitat, index, count)
        expect(Math.hypot(actor.pos.x - stand.x, actor.pos.z - stand.z)).toBeLessThanOrEqual(0.05)
        expect(actor.yaw).toBeCloseTo(Math.atan2(food.x - actor.pos.x, food.z - actor.pos.z))
        expect(Math.abs(actor.rig.body.position.y - restY)).toBeLessThanOrEqual(0.025)
        const pos = new THREE.Vector2(actor.pos.x, actor.pos.z)
        for (const previous of places) expect(pos.distanceTo(previous)).toBeGreaterThan(habitat.speciesId === 'goat' ? 1.05 : 0.65)
        places.push(pos)
      }
    },
  )
})

describe('day-phase scene reset', () => {
  it('empties the feed and water compartments in every pen for a new morning', () => {
    const farm = buildFarmScene()
    farm.setExpansionBuilt(true)
    for (const { trough } of farm.habitatRefs.values()) {
      expect(trough.water.visible).toBe(false)
      trough.feed.visible = true
      trough.water.visible = true
    }
    farm.setDayPhase('morning')
    for (const { trough } of farm.habitatRefs.values()) {
      expect(trough.feed.visible).toBe(false)
      expect(trough.water.visible).toBe(false)
    }
    farm.dispose()
  })
})

describe('the evening over the day (N-78)', () => {
  it('lays night over any phase, and a re-sent day phase never lifts it', () => {
    const farm = buildFarmScene()
    farm.setDayPhase('gatesOpen')
    // The fill's brightness is its intensity times its tint's lightness: the
    // night fill is a deep blue pushed hard, so compare what actually reaches the pens.
    const lit = (): number => farm.hemi.intensity * (farm.hemi.color.r + farm.hemi.color.g + farm.hemi.color.b) / 3
    const dayHemi = farm.hemi.intensity
    const dayLit = lit()
    const daySky = farm.scene.fog!.color.getHexString()
    farm.setEvening(1)
    const nightHaze = new THREE.Color(feel.lighting.night.haze).getHexString()
    expect(farm.scene.fog!.color.getHexString()).toBe(nightHaze)
    expect(farm.hemi.intensity).toBeCloseTo(feel.lighting.hemiIntensity * feel.lighting.night.fill)
    expect(lit()).toBeLessThan(dayLit)
    // The shell re-sends the day phase on every sync: night must hold.
    farm.setDayPhase('gatesOpen')
    expect(farm.scene.fog!.color.getHexString()).toBe(nightHaze)
    // At the glow share the light is the evening's sunset grade.
    farm.setEvening(feel.evening.sunsetGlowShare)
    expect(farm.scene.fog!.color.getHexString()).toBe(new THREE.Color(feel.lighting.sunset.haze).getHexString())
    // And the day comes back whole when the evening lifts.
    farm.setEvening(0)
    expect(farm.scene.fog!.color.getHexString()).toBe(daySky)
    expect(farm.hemi.intensity).toBeCloseTo(dayHemi)
    farm.dispose()
  })
})

/**
 * Visitors arrive as a trickle of parties through an open gate, so a test that
 * wants a full park has to open the gate and let them walk in. The longest
 * arrival gap is 9s per party, so allow generous sim time.
 */
function admitAll(vs: VisitorsSystem, count: number): void {
  vs.setArrivalsOpen(true)
  for (let i = 0; i < 60 * 120 && vs.presentCount < count; i++) vs.update(DT, false)
}

/** Party make-up and leave timing are internal; a behaviour test may look. */
interface ActorPeek {
  carryingCarton?: number
  visitorId: string
  stopsVisited: number
  mode: string
  partyId: number
  pos: {x:number; z:number}
  leaveDelay: number
}
function visitorActors(vs: VisitorsSystem): ActorPeek[] {
  return (vs as unknown as { actors: ActorPeek[] }).actors
}

describe('visitor departure', () => {
  it.each(['settlement', 'spendSave', 'closedGate'] as const)('keeps walking feet over drawn gravel through %s', phase => {
    // Use the actual top faces of the rendered paths, including the square
    // ends. A waypoint-only check misses the steps between them.
    const faces: THREE.Triangle[] = []
    for (const poly of pathPolylines) {
      const geometry = buildPath(poly).geometry
      const vertices = geometry.getAttribute('position')
      const normals = geometry.getAttribute('normal')
      const index = geometry.getIndex()!
      for (let i = 0; i < index.count; i += 3) {
        if (normals.getY(index.getX(i)) < .99) continue
        const vertex = (n: number) => new THREE.Vector3().fromBufferAttribute(vertices, index.getX(i + n))
        faces.push(new THREE.Triangle(vertex(0), vertex(1), vertex(2)))
      }
      geometry.dispose()
    }
    const vs = new VisitorsSystem(new THREE.Scene(), stubEmotes())
    let pickups = 0
    vs.collectOrder = () => { pickups++; vs.collectOrder = null }
    vs.setPastures(['guinea-pig','sheep','donkey'])
    vs.setVisitors(10, .5, phase === 'settlement' ? 99 : 21)
    vs.setDayPhase('gatesOpen')
    vs.setArrivalsOpen(true)
    const point = new THREE.Vector3()
    let largestParty = 0
    for (let tick = 0; tick < 3300; tick++) {
      if (tick === 415) {
        if (phase === 'closedGate') vs.setArrivalsOpen(false)
        else vs.setDayPhase(phase)
      }
      vs.update(.1, false)
      const parties = new Map<number, number>()
      for (const actor of visitorActors(vs)) {
        parties.set(actor.partyId, 1 + (parties.get(actor.partyId) ?? 0))
        // Sample the visitor's footprint all around the body as they turn.
        for (const dx of [-.22, .22]) for (const dz of [-.22, .22]) {
          point.set(actor.pos.x + dx, .12, actor.pos.z + dz)
          if (!faces.some(face => face.containsPoint(point))) {
            throw new Error(`Visitor stepped off the gravel at ${point.x}, ${point.z} during tick ${tick}`)
          }
        }
      }
      largestParty = Math.max(largestParty, ...parties.values())
    }
    expect(largestParty).toBeGreaterThan(2)
    expect(pickups).toBe(1)
    expect(vs.presentCount).toBe(0)
    vs.dispose()
  })

  it('visitors ejected when the park closes leave without a value-box payment', () => {
    const scene = new THREE.Scene()
    const spawned: string[] = []
    const vs = new VisitorsSystem(scene, stubEmotes(spawned))
    vs.setVisitors(3, 0.5, 42)
    vs.setDayPhase('gatesOpen')
    admitAll(vs, 3)
    expect(vs.presentCount).toBe(3)
    for (let i = 0; i < 60 * 5; i++) vs.update(DT, false) // potter mid-phase
    vs.setDayPhase('spendSave') // the phase ends with visitors still inside
    spawned.length = 0
    let t = 0
    while (vs.presentCount > 0 && t < 180) {
      vs.update(DT, false)
      t += DT
    }
    expect(vs.presentCount).toBe(0) // everyone left promptly
    expect(spawned.filter((k) => k === 'coin')).toHaveLength(0) // no stray payment
    vs.dispose()
  })

  it('the settlement trickle still pays at the value box', () => {
    const scene = new THREE.Scene()
    const spawned: string[] = []
    const vs = new VisitorsSystem(scene, stubEmotes(spawned))
    vs.setVisitors(2, 0.5, 7)
    vs.setDayPhase('gatesOpen')
    admitAll(vs, 2)
    for (let i = 0; i < 60 * 5; i++) vs.update(DT, false)
    vs.setDayPhase('settlement')
    let t = 0
    while (vs.presentCount > 0 && t < 300) {
      vs.update(DT, false)
      t += DT
    }
    expect(vs.presentCount).toBe(0)
    expect(spawned.filter((k) => k === 'coin')).toHaveLength(2) // one coin each
    vs.dispose()
  })
})

describe('visitor arrivals', () => {
  it.each([false, true])('serves late orders while the last party is still visiting, reduced motion %s', reduced => {
    const emotes: string[] = []
    const vs = new VisitorsSystem(new THREE.Scene(), stubEmotes(emotes))
    const dropped: string[] = []
    vs.onDrop = id => dropped.push(id)
    vs.setVisitors(1, 0.5, 17)
    vs.setDayPhase('gatesOpen')
    admitAll(vs, 1)
    const sightseer = visitorActors(vs)[0]!
    let pickups = 0
    for (let order = 1; order <= 2; order++) {
      vs.collectOrder = () => { pickups++; vs.collectOrder = null }
      for (let tick = 0; tick < 10 * 30 && pickups < order; tick++) vs.update(.1, reduced)
      expect(pickups).toBe(order)
      expect(visitorActors(vs)).toContain(sightseer)
    }
    // Only the original visitor is a paying guest.
    vs.setDayPhase('settlement')
    for (let tick = 0; tick < 10 * 120; tick++) vs.update(.1, reduced)
    expect(vs.presentCount).toBe(0)
    expect(emotes.filter(k => k === 'coin')).toHaveLength(1)
    expect(dropped.length).toBeLessThanOrEqual(1)
    vs.dispose()
  })

  it('sends only one customer for a stocked order and respects a shut gate', () => {
    const vs = new VisitorsSystem(new THREE.Scene(), stubEmotes())
    vs.setVisitors(0, .5, 31)
    vs.setDayPhase('gatesOpen')
    let pickups = 0
    vs.collectOrder = () => { pickups++; vs.collectOrder = null }
    for (let i = 0; i < 100; i++) vs.update(.1, false)
    expect(vs.presentCount).toBe(0)
    vs.setArrivalsOpen(true)
    let max = 0
    for (let i = 0; i < 400; i++) {
      vs.update(.1, false)
      max = Math.max(max, vs.presentCount)
    }
    expect(max).toBe(1)
    expect(pickups).toBe(1)
    expect(vs.presentCount).toBe(0)
    vs.dispose()
  })

  it.each([false, true])('collects one packed order at the office counter, reduced motion %s', reduced => {
    const vs = new VisitorsSystem(new THREE.Scene(), stubEmotes())
    const farm = buildFarmScene()
    const boxSize = reduced ? 6 : 12
    farm.setEggStall({sign:'clover', stage:'stocked', boxSize})
    let pickups = 0
    vs.collectOrder = () => {
      const counter = farm.eggCounter.position
      expect(visitorActors(vs).some(a => Math.hypot(a.pos.x - counter.x, a.pos.z - counter.z) < 2)).toBe(true)
      pickups++
      vs.collectOrder = null
      return boxSize
    }
    vs.setVisitors(3, 0.5, 17)
    vs.setDayPhase('gatesOpen')
    for (let t = 0; t < 120; t++) vs.update(DT, reduced)
    expect(pickups).toBe(0)
    vs.setArrivalsOpen(true)
    const carried = new Set<number>()
    for (let t = 0; t < 60 * 100; t++) {
      vs.update(DT, reduced)
      for (const visitor of visitorActors(vs)) if (visitor.carryingCarton) carried.add(visitor.carryingCarton)
    }
    expect(carried).toEqual(new Set([boxSize]))
    expect(pickups).toBe(1)
    vs.dispose()
    farm.dispose()
  })

  it('admits nobody while the gate is shut, and the party trickle once it is open', () => {
    const scene = new THREE.Scene()
    const vs = new VisitorsSystem(scene, stubEmotes())
    vs.setVisitors(6, 0.5, 11)
    vs.setDayPhase('gatesOpen')
    // Gate shut: a full trading day passes and nobody comes in.
    for (let i = 0; i < 60 * 120; i++) vs.update(DT, false)
    expect(vs.presentCount).toBe(0)

    vs.setArrivalsOpen(true)
    // One party arrives, not the whole crowd at once — that was the bug. The
    // shortest gap between parties is 2.5s, so a second cannot have come yet.
    for (let i = 0; i < 60; i++) vs.update(DT, false)
    const early = vs.presentCount
    expect(early).toBeGreaterThan(0)
    expect(early).toBeLessThanOrEqual(4) // largest single party

    admitAll(vs, 6)
    expect(vs.presentCount).toBe(6)
    vs.dispose()
  })

  it('closing the gate sends everyone out and reopening admits the remaining visitors', () => {
    const scene = new THREE.Scene()
    const vs = new VisitorsSystem(scene, stubEmotes())
    vs.setVisitors(8, 0.5, 3)
    vs.setDayPhase('gatesOpen')
    vs.setArrivalsOpen(true)
    for (let i = 0; i < 60 * 12; i++) vs.update(DT, false)
    const admitted = vs.presentCount
    expect(admitted).toBeGreaterThan(0)
    expect(admitted).toBeLessThan(8)

    vs.setArrivalsOpen(false)
    for (let i = 0; i < 60 * 120; i++) vs.update(DT, false)
    expect(vs.presentCount).toBe(0)
    vs.setArrivalsOpen(true)
    for (let i = 0; i < 60 * 12; i++) vs.update(DT, false)
    expect(vs.presentCount).toBeGreaterThan(0)
    // Even with the gate held open, each visit ends.
    for (let i = 0; i < 60 * 240; i++) vs.update(DT, false)
    expect(vs.presentCount).toBe(0)
    vs.dispose()
  })

  it('builds the same parties, in the same order, for the same day seed', () => {
    const run = (): number[] => {
      const vs = new VisitorsSystem(new THREE.Scene(), stubEmotes())
      vs.setVisitors(10, 0.5, 99)
      vs.setDayPhase('gatesOpen')
      vs.setArrivalsOpen(true)
      const counts: number[] = []
      for (let i = 0; i < 60 * 60; i++) {
        vs.update(DT, false)
        counts.push(vs.presentCount)
      }
      vs.dispose()
      return counts
    }
    // Determinism is load-bearing: payments must be reproducible (D7).
    expect(run()).toEqual(run())
  })

  it('sends everyone who arrived together home together', () => {
    const scene = new THREE.Scene()
    const vs = new VisitorsSystem(scene, stubEmotes())
    vs.setVisitors(6, 0.5, 21)
    vs.setDayPhase('gatesOpen')
    admitAll(vs, 6)
    // Parties are formed at the gate, so a party bigger than one must exist
    // across a run of six — otherwise this test proves nothing.
    const parties = new Map<number, number>()
    for (const a of visitorActors(vs)) parties.set(a.partyId, (parties.get(a.partyId) ?? 0) + 1)
    expect([...parties.values()].some((n) => n > 1)).toBe(true)

    vs.setDayPhase('settlement')
    const delays = new Map<number, Set<number>>()
    for (const a of visitorActors(vs)) {
      const set = delays.get(a.partyId) ?? new Set<number>()
      set.add(Math.round(a.leaveDelay * 1000))
      delays.set(a.partyId, set)
    }
    // One delay per party: a family goes home together instead of the adults
    // wandering off twenty seconds before the children.
    for (const set of delays.values()) expect(set.size).toBe(1)
    vs.dispose()
  })
})

describe('gates', () => {
  it('swings a pen gate open for the keeper and shut again behind them', () => {
    const farm = buildFarmScene()
    const pen = habitatById.get('goat-pen')!
    const leaf = farm.habitatRefs.get(pen.habitatId)!.root.children.find(
      (o) =>
        o.name === 'pen-gate' &&
        Math.hypot(o.position.x - pen.gate.x, o.position.z - pen.gate.z) < pen.gateWidth,
    )
    if (!leaf) throw new Error('no pen gate stands in the goat pen fence')
    const shutYaw = leaf.rotation.y

    // Far away: stays shut.
    for (let i = 0; i < 120; i++) farm.updatePenGates(DT, { x: 0, z: 20 })
    expect(leaf.rotation.y).toBeCloseTo(shutYaw, 5)

    // Keeper walks up: it opens.
    for (let i = 0; i < 240; i++) farm.updatePenGates(DT, pen.gate)
    const openYaw = leaf.rotation.y
    expect(Math.abs(openYaw - shutYaw)).toBeGreaterThan(1)

    // Keeper goes on into the pen and away from the gate: it shuts behind them.
    for (let i = 0; i < 240; i++) farm.updatePenGates(DT, pen.center)
    expect(leaf.rotation.y).toBeCloseTo(shutYaw, 5)
    farm.dispose()
  })

  it('swings the entrance gate open only for a visitor passing through it', () => {
    const farm = buildFarmScene()
    farm.setGateLatched(false)
    const shut = farm.gate.doorL.rotation.y

    // Nobody about: the gate stays shut.
    for (let i = 0; i < 240; i++) farm.updateGate(DT, [])
    expect(farm.gate.doorL.rotation.y).toBeCloseTo(shut, 5)

    // Someone on their way out reaches the gateway: it opens for them...
    for (let i = 0; i < 240; i++) farm.updateGate(DT, [landmarks.gate])
    const open = farm.gate.doorL.rotation.y
    expect(Math.abs(open - shut)).toBeGreaterThan(1)

    // ...and closes again behind them.
    for (let i = 0; i < 240; i++) farm.updateGate(DT, [])
    expect(farm.gate.doorL.rotation.y).toBeCloseTo(shut, 5)
    farm.dispose()
  })

  it('stands open while the keeper has it latched open', () => {
    const farm = buildFarmScene()
    farm.setGateLatched(true)
    for (let i = 0; i < 240; i++) farm.updateGate(DT, [])
    expect(Math.abs(farm.gate.doorL.rotation.y)).toBeGreaterThan(1)
    farm.dispose()
  })
})

describe('scene dispose', () => {
  it('disposes every geometry and material allocated for the farm scene', () => {
    const farm = buildFarmScene()
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    farm.scene.traverse((obj) => {
      const mesh = obj as Partial<THREE.Mesh> & THREE.Object3D
      if (mesh.geometry instanceof THREE.BufferGeometry) geometries.add(mesh.geometry)
      const m = mesh.material
      if (Array.isArray(m)) for (const mm of m) materials.add(mm)
      else if (m instanceof THREE.Material) materials.add(m)
    })
    // Sanity: the scene really allocates plenty outside the shared caches.
    expect(geometries.size).toBeGreaterThan(10)
    expect(materials.size).toBeGreaterThan(5)
    const disposedGeo = new Set<THREE.BufferGeometry>()
    const disposedMat = new Set<THREE.Material>()
    for (const g of geometries) g.addEventListener('dispose', () => disposedGeo.add(g))
    for (const m of materials) m.addEventListener('dispose', () => disposedMat.add(m))
    // Mirror World.destroy(): scene teardown, then the shared caches.
    farm.dispose()
    disposeMaterials()
    disposePartGeometries()
    expect(disposedGeo.size).toBe(geometries.size)
    expect(disposedMat.size).toBe(materials.size)
  })
})

it('drops litter on the walk after a pen visit, never on arrival', () => {
  const visitors = new VisitorsSystem(new THREE.Scene(), stubEmotes())
  const drops: string[] = []
  const sites: { x: number, z: number }[] = []
  visitors.onDrop = (id, site) => {
    const actor = visitorActors(visitors).find(a => a.visitorId === site.visitorId)!
    expect(actor.stopsVisited).toBeGreaterThan(0)
    expect(actor.mode).toBe('pottering')
    expect(Math.hypot(site.x - actor.pos.x, site.z - actor.pos.z)).toBeLessThan(.4)
    expect(visitors.hasGuest(site.visitorId)).toBe(true)
    for (const other of sites) expect(Math.hypot(site.x - other.x, site.z - other.z)).toBeGreaterThanOrEqual(1.2)
    sites.push(site)
    drops.push(id)
  }
  visitors.setVisitors(10, .5, 21)
  visitors.setArrivalsOpen(false)
  visitors.setDayPhase('gatesOpen')
  for (let i = 0; i < 200; i++) visitors.update(.1, false)
  expect(drops).toEqual([])
  visitors.setArrivalsOpen(true)
  visitors.update(.1, false)
  expect(drops).toEqual([])
  for (let i = 0; i < 1000; i++) visitors.update(.1, false)
  expect(drops.sort()).toEqual(['cup', 'paper', 'wrapper'])
  visitors.dispose()
})

it('shows a dropped piece where it fell and brings it into reach for the sweep', () => {
  const path = new PathSweep(new THREE.Scene())
  path.scatter(['wrapper'], { wrapper: { x: 3.2, z: -4.5, visitorId: 'v0' } })
  const piece = path.pieces.get('wrapper')!
  const at = piece.getWorldPosition(new THREE.Vector3())
  expect(at.x).toBeCloseTo(3.2)
  expect(at.z).toBeCloseTo(-4.5)
  path.drop('wrapper')
  path.update(.1)
  expect(piece.position.y).toBeGreaterThan(0)
  path.update(.5)
  expect(piece.position.y).toBe(0)
  path.restore([], true)
  expect(Math.abs(piece.position.x)).toBeLessThan(1)
  expect(Math.abs(piece.position.z)).toBeLessThan(1)
})

describe('litter on busier days', () => {
  function visit(count: number, binX?: number, blocked = false, resume = false) {
    const vs = new VisitorsSystem(new THREE.Scene(), stubEmotes())
    const drops: string[] = [], binned: string[] = []
    vs.onDrop = id => drops.push(id)
    vs.onBin = id => binned.push(id)
    if (binX !== undefined) {
      const bin = { x: binX, z: 15, r: .44 }
      vs.setBins([bin], blocked ? [bin, { x: 1, z: 15, r: 1.4 }] : [bin])
    }
    vs.setVisitors(count, .5, 21, resume ? ['cup'] : [])
    vs.setDayPhase('gatesOpen')
    vs.setArrivalsOpen(true)
    for (let tick = 0; tick < 1600; tick++) vs.update(.1, true)
    vs.dispose()
    return { drops, binned }
  }

  it.each([[3, 0], [4, 0], [6, 1], [8, 2], [10, 3]] as const)(
    'allows %i visitors to leave at most their allocated %i scraps', (count, expected) => {
      expect(visit(count).drops).toHaveLength(expected)
    })
  it('uses a passing bin once and remembers handled scraps on resume', () => {
    expect(visit(6, 1.9)).toEqual({ drops: [], binned: ['cup'] })
    expect(visit(6, 1.9, false, true)).toEqual({ drops: [], binned: [] })
  })
  it('ignores distant bins and bins behind obstacles', () => {
    expect(visit(6, 28).drops).toEqual(['cup'])
    expect(visit(6, 1.9, true).drops).toEqual(['cup'])
  })
})
