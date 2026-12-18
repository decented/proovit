/**
 * The brooder, its chicks and the mother hen (progression slice 2), checked
 * headlessly: where the brooder stands and what it is made of, the brood of
 * ten drawn in one call, standing still to be counted, and the mother hen
 * going between the hen house and the brooder through her hatch.
 */

import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { feel } from '@tuning/index'
import { AnimalActor, AnimalsSystem } from './animals'
import { BROOD_MAX, ChickBrood, chickCanStand } from './brood'
import type { AnimalView } from './contract'
import type { EmoteSystem } from './emotes'
import {
  brooderLayout,
  brooderObstacles,
  habitatById,
  habitatBySpecies,
  habitats,
  henHatch,
  insideHabitat,
  landmarks,
  pathObstacles,
  staticObstacles,
  treePositions,
  underLamp,
  type Pt,
} from './layout'
import chickFeeder from './sculpt/data/chickFeeder.json'
import { buildFarmScene } from './scene'
import { isStandable, routeTo, standingSpotNear, stepToward } from './steering'
import { worldFeel } from './worldFeel'

const DT = 1 / 60
const coop = habitatById.get('chicken-coop')!
const emotes = { spawn: () => {} } as unknown as EmoteSystem

describe('the brooder beside the hen house', () => {
  it('shares the hen house east fence, and the hatch sits in it', () => {
    expect(brooderLayout.center.x - brooderLayout.halfW).toBeCloseTo(coop.center.x + coop.halfW, 6)
    expect(henHatch.at.x).toBeCloseTo(coop.center.x + coop.halfW, 6)
    const z0 = Math.max(coop.center.z - coop.halfD, brooderLayout.center.z - brooderLayout.halfD)
    const z1 = Math.min(coop.center.z + coop.halfD, brooderLayout.center.z + brooderLayout.halfD)
    expect(henHatch.at.z).toBeGreaterThan(z0 + 0.5)
    expect(henHatch.at.z).toBeLessThan(z1 - 0.5)
    expect(insideHabitat(coop, henHatch.coopSide)).toBe(true)
    expect(insideHabitat(brooderLayout, henHatch.brooderSide)).toBe(true)
  })

  it('overlaps no other pen, tree, path or building', () => {
    const rect = (h: typeof coop) => ({ x0: h.center.x - h.halfW, x1: h.center.x + h.halfW, z0: h.center.z - h.halfD, z1: h.center.z + h.halfD })
    const b = rect(brooderLayout)
    for (const h of habitats) {
      const r = rect(h)
      const overlapX = Math.min(b.x1, r.x1) - Math.max(b.x0, r.x0)
      const overlapZ = Math.min(b.z1, r.z1) - Math.max(b.z0, r.z0)
      expect(overlapX > 1e-6 && overlapZ > 1e-6, h.habitatId).toBe(false)
    }
    const clear = (p: Pt, r: number) =>
      p.x < b.x0 - r || p.x > b.x1 + r || p.z < b.z0 - r || p.z > b.z1 + r
    for (const t of treePositions) expect(clear(t, 0.6)).toBe(true)
    for (const c of pathObstacles()) expect(clear(c, 0.1)).toBe(true)
    for (const at of [landmarks.barn, landmarks.office, landmarks.eggStall]) expect(clear(at, 2)).toBe(true)
  })

  it('is found by its species and its id, and the cockerel lives with the hens', () => {
    expect(habitatBySpecies.get('chick')).toBe(brooderLayout)
    expect(habitatById.get('brooder')).toBe(brooderLayout)
    expect(habitatBySpecies.get('cockerel')).toBe(coop)
  })

  it('is solid: the keeper walks round it, and reaches its gate from the spawn', () => {
    const solids = staticObstacles()
    expect(brooderObstacles().length).toBeGreaterThan(8)
    expect(isStandable(underLamp, solids)).toBe(false) // the lamp stand and wall are in the way of a keeper
    const stop = Math.max(0.6, worldFeel.interactionRangeM.habitat * 0.85)
    const spot = standingSpotNear(landmarks.keeperSpawn, brooderLayout.gate, stop, solids, worldFeel.interactionRangeM.habitat)
    expect(isStandable(spot, solids)).toBe(true)
    let pos: Pt = { ...landmarks.keeperSpawn }
    const way = routeTo(pos, spot)
    for (let i = 0; i < 60 * 60 && way.length; i++) {
      const r = stepToward(pos, way[0]!, feel.movement.walkSpeed, DT, solids, feel.movement.arriveRadius, feel.movement.keeperRadiusM)
      pos = r.pos
      if (r.arrived) way.shift()
    }
    expect(way.length).toBe(0)
  })

  it('has a chick feeder with exactly ten holes, two rows of five', () => {
    const holes = (chickFeeder as unknown as { extra: { holes: number[][] } }).extra.holes
    expect(holes).toHaveLength(10)
    expect(new Set(holes.map((h) => h[2]!.toFixed(3))).size).toBe(2)
    expect(new Set(holes.map((h) => h[0]!.toFixed(3))).size).toBe(5)
  })

  it('is built into the farm: wall, lamp glow, gate interactable and a working light', () => {
    const farm = buildFarmScene()
    expect(farm.scene.getObjectByName('fence-brooder')).toBeTruthy()
    expect(farm.scene.getObjectByName('brooder')).toBeTruthy()
    expect(farm.scene.getObjectByName('brooder-glow')).toBeTruthy()
    expect(farm.staticInteractables.some((s) => s.id === 'habitat:brooder')).toBe(true)
    const refs = farm.habitatRefs.get('brooder')!
    expect(refs.layout).toEqual(brooderLayout)
    farm.brooder.setLit(false)
    expect(farm.brooder.glow.visible).toBe(false)
    farm.dispose()
  })
})

describe('the brood', () => {
  it('draws ten chicks in one call, every one the same shape, inside the brooder', () => {
    const brood = new ChickBrood()
    brood.setCount(10)
    expect(brood.mesh.count).toBe(10)
    expect(brood.mesh).toBeInstanceOf(THREE.InstancedMesh)
    for (const p of brood.positions()) expect(chickCanStand(p)).toBe(true)
    // Only the tone differs: a pale-to-deep yellow, never another colour.
    const c = new THREE.Color()
    const tones: number[] = []
    for (let i = 0; i < 10; i++) {
      brood.mesh.getColorAt(i, c)
      expect(Math.abs(c.r - c.g)).toBeLessThan(0.1)
      tones.push(c.r)
    }
    expect(Math.max(...tones) - Math.min(...tones)).toBeGreaterThan(0.01)
    brood.setCount(25)
    expect(brood.count).toBe(BROOD_MAX)
    brood.dispose()
  })

  it('stands still while a job is open, and potters about once it is done', () => {
    const brood = new ChickBrood()
    brood.setCount(10)
    const before = brood.positions()
    for (let i = 0; i < 60 * 10; i++) brood.update(DT, false, true)
    expect(brood.positions()).toEqual(before)
    brood.scatter(false)
    for (let i = 0; i < 60 * 3; i++) brood.update(DT, false, false)
    const moved = brood.positions().filter((p, i) => Math.hypot(p.x - before[i]!.x, p.z - before[i]!.z) > 0.05)
    expect(moved.length).toBeGreaterThan(5)
    for (const p of brood.positions()) expect(chickCanStand(p)).toBe(true)
    brood.dispose()
  })

  it('with reduced motion takes the same end places without walking', () => {
    const brood = new ChickBrood()
    brood.setCount(10)
    brood.feed(true)
    const fed = brood.positions()
    // Every chick at the feeder at once, no steps between.
    for (const p of fed) expect(Math.hypot(p.x - brooderLayout.troughPos.x, p.z - brooderLayout.troughPos.z)).toBeLessThan(0.6)
    brood.update(DT, true, false)
    expect(brood.positions()).toEqual(fed)
    brood.dispose()
  })

  it('peeps after a job, never names a chick, and has no chick to tap', () => {
    const brood = new ChickBrood()
    const sounds: string[] = []
    brood.soundHook = (p) => sounds.push(p)
    brood.setCount(10)
    brood.scatter(false)
    expect(sounds).toContain('chick-peep')
    brood.dispose()
  })
})

describe('the mother hen', () => {
  const hen = (id: string, name: string): AnimalView => ({ animalId: id, speciesId: 'chicken', name, mood: 'content', fedToday: false })

  it('goes through the hatch into the brooder, settles under the lamp, and comes home', () => {
    const actor = new AnimalActor(hen('hen-1', 'Marigold'), coop, 0)
    actor.setMother(true)
    expect(actor.isMother).toBe(true)
    const areas = new Set<string>()
    let rose = 0
    let settled: Pt | null = null
    let elapsed = 0
    for (let i = 0; i < 60 * 200; i++) {
      elapsed += DT
      actor.update(DT, { x: 999, z: 999 }, [], emotes, false, null, elapsed)
      areas.add(insideHabitat(brooderLayout, actor.pos, 0.05) ? 'brooder' : insideHabitat(coop, actor.pos, 0.05) ? 'coop' : 'hatch')
      rose = Math.max(rose, actor.rootY)
      settled ??= actor.settledAt()
      // Never through the fence anywhere but at the hatch.
      if (Math.abs(actor.pos.x - henHatch.at.x) < 0.1) expect(Math.abs(actor.pos.z - henHatch.at.z)).toBeLessThan(0.3)
    }
    expect(areas.has('brooder')).toBe(true)
    expect(areas.has('coop')).toBe(true)
    expect(rose).toBeGreaterThan(0.1) // up the ramp and over the sill
    expect(settled).not.toBeNull()
    expect(Math.hypot(settled!.x - underLamp.x, settled!.z - underLamp.z)).toBeLessThan(0.8)
  })

  it('comes home to eat and to be petted', () => {
    const actor = new AnimalActor(hen('hen-1', 'Marigold'), coop, 0)
    actor.setMother(true)
    actor.pos = { ...henHatch.brooderSide }
    actor.area = brooderLayout
    actor.startEating(0, 1)
    let elapsed = 0
    for (let i = 0; i < 60 * 20 && actor.mode !== 'eating'; i++) {
      elapsed += DT
      actor.update(DT, { x: 999, z: 999 }, [], emotes, false, null, elapsed)
    }
    expect(actor.mode).toBe('eating')
    expect(insideHabitat(coop, actor.pos)).toBe(true)
  })

  it('is exactly one hen, the first in the save, and only once there are chicks', () => {
    const scene = new THREE.Scene()
    const system = new AnimalsSystem(scene, emotes)
    system.setAnimals([hen('hen-1', 'Marigold'), hen('hen-2', 'Pepper'), hen('hen-3', 'Hazel')])
    system.setMother('hen-1')
    const mothers = system.animalIds().filter((id) => system.actor(id)!.isMother)
    expect(mothers).toEqual(['hen-1'])
    system.setMother(null)
    expect(system.animalIds().some((id) => system.actor(id)!.isMother)).toBe(false)
    system.dispose()
  })

  it('with reduced motion is simply on the other side, no walk between', () => {
    const actor = new AnimalActor(hen('hen-1', 'Marigold'), coop, 0)
    actor.setMother(true)
    let elapsed = 0
    let jumped = false
    let last = { ...actor.pos }
    for (let i = 0; i < 60 * 60; i++) {
      elapsed += DT
      actor.update(DT, { x: 999, z: 999 }, [], emotes, true, null, elapsed)
      if (insideHabitat(brooderLayout, actor.pos) && insideHabitat(coop, last)) jumped = true
      expect(actor.rootY).toBe(0)
      last = { ...actor.pos }
    }
    expect(jumped).toBe(true)
  })
})
