import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { feel } from '@tuning/index'
import { AnimalsSystem } from './animals'
import { ChickBrood } from './brood'
import type { EmoteSystem } from './emotes'
import {
  clampKeeper, habitatBySpecies, insideHabitat, inwardGatePoint, landmarks, nestBoxPlaces,
  pathObstacles, planFarm, starterLayout, staticObstacles, type FarmPlan, type Pt,
} from './layout'
import { buildFarmScene } from './scene'
import { stagePetting } from './pettingScene'
import { dist, routeTo, standingSpotNear, stepToward } from './steering'
import { visitorShortcuts } from './visitorPaths'
import { VisitorsSystem } from './visitors'

const residents = ['goat', 'chicken', 'chick', 'duck']
const starter = planFarm(residents, {}, starterLayout())
const edited = (chick = 'near') => planFarm(residents, { chick }, {
  version: 1,
  homes: { goat: { x: 9, z: -7 }, chicken: { x: -14, z: 4 }, duck: { x: 15, z: -18 } },
  paths: [{ from: { x: -18, z: 20 }, to: { x: -14, z: 20 } }],
})

describe('the edited farm', () => {
  it('moves every part of a home together and restores the current lighting after editing', () => {
    const plan = edited('far')
    const farm = buildFarmScene(plan, 'low')
    try {
      farm.setExpansionBuilt(true)
      for (const home of plan.byId.values()) {
        const refs = farm.habitatRefs.get(home.habitatId)!
        expect(refs.gateAnchor.parent).toBe(refs.root)
        expect(dist(refs.gateAnchor.getWorldPosition(new THREE.Vector3()), home.gate)).toBeLessThan(1e-5)
        expect(refs.messPatches.every(p => p.parent === refs.root)).toBe(true)
        if (home !== plan.brooder) {
          expect(dist(refs.trough.root.getWorldPosition(new THREE.Vector3()), home.troughPos)).toBeLessThan(1e-5)
        }
      }
      const coop = plan.bySpecies.get('chicken')!
      farm.setDayPhase('morning', true)
      expect(farm.nestBoxes.every(n => !n.eggs.visible)).toBe(true)
      farm.setDayPhase('gatesOpen', true)
      expect(farm.nestBoxes.every(n => !n.eggs.visible)).toBe(true)
      farm.setDayPhase('morning', false)
      expect(farm.nestBoxes.every(n => n.eggs.visible)).toBe(true)
      farm.nestBoxes.forEach((nest, i) => {
        expect(nest.root.parent).toBe(farm.habitatRefs.get(coop.habitatId)!.root)
        expect(dist(nest.root.position, nestBoxPlaces(coop)[i]!)).toBeLessThan(1e-5)
      })
      expect(dist(farm.brooder.glow.getWorldPosition(new THREE.Vector3()), plan.lamp)).toBeLessThan(1e-5)
      const pond = farm.habitatRefs.get('duck-pond')!
      const bank = pond.root.children.find(o => dist(o.position, plan.pond!.center) < .01)!
      expect(bank.scale.x).toBe(-1)
      farm.setExpansionBuilt(false)
      expect(pond.root.visible).toBe(false)
      farm.setExpansionBuilt(true)
      expect(pond.root.visible).toBe(true)

      const path = farm.scene.getObjectByName('path') as THREE.Mesh
      const vertices = path.geometry.getAttribute('position')
      expect(Array.from(vertices.array).every(Number.isFinite)).toBe(true)
      // The last four vertices span the extra walk the keeper laid.
      const last = vertices.count - 4
      expect(vertices.getX(last)).toBeLessThan(-18)
      expect(vertices.getX(last + 2)).toBeGreaterThan(-14)
      expect((vertices.getZ(last) + vertices.getZ(last + 1)) / 2).toBeCloseTo(20)

      farm.setDayPhase('gatesOpen')
      const daylight = farm.hemi.intensity
      farm.setLayoutMode(true)
      farm.setEvening(1)
      expect(farm.hemi.intensity).toBeCloseTo(daylight)
      expect(farm.scene.fog).toBeNull()
      farm.setLayoutMode(false)
      expect(farm.scene.fog).not.toBeNull()
      expect(farm.hemi.intensity).toBeCloseTo(feel.lighting.hemiIntensity * feel.lighting.night.fill)
    } finally {
      farm.dispose()
    }
  })

  it.each(['near', 'far'])('keeps chicks with their mother and feeder in the moved %s brooder', site => {
    const plan = edited(site)
    const brood = new ChickBrood(plan.dz, plan.dx)
    try {
      brood.setCount(10)
      brood.setMother(plan.lamp)
      for (let step = 0; step < 120; step++) brood.update(.1, true, false)
      expect(brood.positions().every(p => insideHabitat(plan.brooder, p))).toBe(true)
      brood.feed(true)
      expect(brood.positions().every(p => dist(p, plan.brooder.troughPos) < .6)).toBe(true)
      const at = brood.positions()[0]!
      brood.setBodies([{ ...at, r: .5 }])
      brood.update(.1, false, false)
      expect(dist(brood.positions()[0]!, at)).toBeGreaterThan(.3)
    } finally {
      brood.dispose()
    }
  })

  it.each(['west', 'east'])('lets the duck cross the %s bank for a stroke and walk back to water', bank => {
    const plan = bank === 'west' ? starter : edited()
    const animals = new AnimalsSystem(new THREE.Scene(), { spawn() {} } as unknown as EmoteSystem, plan)
    try {
      animals.setScenery(staticObstacles(plan))
      animals.setAnimals([{ animalId: 'duck-1', speciesId: 'duck', name: 'Duck', mood: 'content', fedToday: true }])
      const duck = animals.actor('duck-1')!
      const stage = stagePetting(plan.pond!, 'duck', false)
      duck.beginPetting(stage.animal)
      duck.offerHand()
      for (let t = 0; t < 300; t++) animals.update(.05, stage.keeper.at, false)
      expect(duck.petStage()).toBe('petted')
      expect(dist(duck.pos, plan.pond!.viewPoint)).toBeLessThan(.08)
      duck.endPetting()
      animals.update(.05, stage.keeper.at, false)
      expect(dist(duck.pos, stage.animal.at)).toBeLessThan(.15)
      for (let t = 0; t < 140; t++) animals.update(.05, stage.keeper.at, false)
      expect(insideHabitat(plan.pond!, duck.pos)).toBe(true)
    } finally {
      animals.dispose()
    }
  })

  it.each(['compact', 'near', 'far'])('walks to every gate and into each pen with the %s layout', layout => {
    const plan = layout === 'compact' ? planFarm([...habitatBySpecies.keys()], {}, starterLayout()) : edited(layout)
    const obstacles = staticObstacles(plan)
    const mv = feel.movement
    const range = feel.world.interactionRangeM.habitat
    const stop = Math.min(range * .85, range - mv.arriveRadius - .05)
    let pos: Pt = landmarks.keeperSpawn
    const walk = (to: Pt) => {
      const route = routeTo(pos, to, plan)
      for (let frame = 0; frame < 1200 && route.length; frame++) {
        const step = stepToward(pos, route[0]!, mv.briskSpeed, 1 / 30, obstacles, mv.arriveRadius, mv.keeperRadiusM)
        pos = clampKeeper(step.pos)
        if (step.arrived) route.shift()
      }
      expect(route).toEqual([])
    }
    // The close paddock and hen house leave no shortcut to the chicks.
    for (const home of [plan.brooder, ...plan.pens, plan.pond!]) {
      walk(standingSpotNear(pos, home.gate, stop, obstacles, range, mv.keeperRadiusM, plan.fenced))
      expect(dist(pos, home.gate)).toBeLessThanOrEqual(range)
      if (home === plan.pond) continue
      walk(inwardGatePoint(home, 1.3))
      expect(insideHabitat(home, pos)).toBe(true)
    }
  })
})

describe('visitors after editing', () => {
  it('retains an egg order, turns toward the moved pond and completes a payment already in flight', () => {
    let eggs = 0, coins = 0, landed = 0
    const emotes = { spawn(_at: unknown, kind: string) { if (kind === 'coin') coins++ } } as unknown as EmoteSystem
    let guests = new VisitorsSystem(new THREE.Scene(), emotes)
    const move = (plan: FarmPlan) => {
      const previous = guests
      previous.dispose(true)
      guests = new VisitorsSystem(new THREE.Scene(), emotes)
      guests.soundHook = () => landed++
      guests.resumeFrom(previous, plan)
    }
    guests.setPastures(residents, starter)
    guests.setVisitors(1, .5, 0)
    guests.setDayPhase('gatesOpen')
    guests.setArrivalsOpen(true)
    guests.collectOrder = () => { eggs++; guests.collectOrder = null }
    guests.update(.1, true)
    move(starter)
    const plan = edited()
    let watched = false
    for (let tick = 0; tick < 1200; tick++) {
      const before = { ...guests.bodyCircles()[0]! }
      guests.update(.1, true)
      const now = guests.bodyCircles()[0]
      if (now && dist(before, now) < .001 && dist(now, starter.pond!.viewPoint) < .5) {
        move(plan)
        const visitor = guests.bodies()[0]!
        const at = plan.pond!.center
        expect(dist(visitor.position, plan.pond!.viewPoint)).toBeLessThan(.5)
        expect(visitor.rotation.y).toBeCloseTo(Math.atan2(at.x - visitor.position.x, at.z - visitor.position.z))
        watched = true
        break
      }
    }
    expect(eggs).toBe(1)
    expect(watched).toBe(true)
    guests.setDayPhase('settlement')
    for (let tick = 0; tick < 1200 && coins === 0; tick++) guests.update(.1, true)
    expect(coins).toBe(1)
    expect(landed).toBe(0)
    move(starter)
    for (let tick = 0; tick < 400; tick++) guests.update(.1, true)
    expect(guests.presentCount).toBe(0)
    expect(coins).toBe(1)
    expect(landed).toBe(1)
    guests.dispose()
  })

  it('takes a link that crosses two walks and skips dead ends or routes too near a fence', () => {
    const homes = { ...starterLayout().homes, goat: { x: 9, z: -7 } }
    const linked = (points: Pt[]) => planFarm(['goat', 'chicken'], {}, {
      version: 1, homes, paths: points.slice(1).map((to, i) => ({ from: points[i]!, to })),
    })
    const plan = linked([{ x: 1.2, z: -8 }, { x: 1.2, z: -1 }, { x: 1.2, z: 4 }])
    const goat = plan.bySpecies.get('goat')!.viewPoint
    const coop = plan.bySpecies.get('chicken')!.viewPoint
    const walk = visitorShortcuts(plan)!(goat, coop)!
    expect(walk[0]).toEqual(goat)
    expect(walk.at(-1)).toEqual(coop)
    expect(walk).toContainEqual({ x: 1.2, z: -1 })
    expect(visitorShortcuts(linked([goat, { x: .8, z: -1 }]))!(goat, coop)).toBeUndefined()
    expect(visitorShortcuts(linked([goat, { x: 2, z: -1 }, coop]))!(goat, coop)).toBeUndefined()
    const guests = new VisitorsSystem(new THREE.Scene(), { spawn() {} } as unknown as EmoteSystem)
    guests.setPastures(['goat', 'chicken'], plan)
    guests.setVisitors(1, .5, 0)
    guests.setDayPhase('gatesOpen')
    guests.setArrivalsOpen(true)
    const seen = new Set<string>()
    for (let tick = 0; tick < 1200; tick++) {
      guests.update(.1, true)
      const p = guests.bodyCircles()[0]
      if (!p) break
      if (dist(p, goat) < .5) seen.add('goat')
      if (dist(p, { x: 1.2, z: -1 }) < .5) seen.add('link')
      if (dist(p, coop) < .5) seen.add('hen house')
    }
    expect([...seen]).toEqual(['goat', 'link', 'hen house'])
    expect(guests.presentCount).toBe(0)
    guests.dispose()
  })

  it('visits the moved homes on their new paths and preserves each admission, scrap and payment', () => {
    const emotions: string[] = []
    const drops: string[] = []
    const emotes = { spawn: (_: unknown, kind: string) => emotions.push(kind) } as unknown as EmoteSystem
    let guests: VisitorsSystem | undefined
    const apply = (plan: FarmPlan) => {
      const previous = guests
      previous?.dispose(true)
      const next = new VisitorsSystem(new THREE.Scene(), emotes)
      next.onDrop = scrap => drops.push(scrap)
      next.setDayPhase('gatesOpen')
      next.setPastures(residents, plan)
      next.setArrivalsOpen(true)
      if (previous) next.resumeFrom(previous, plan)
      next.setVisitors(6, .5, 21)
      return next
    }
    guests = apply(starter)
    for (let tick = 0; tick < 230; tick++) guests.update(.1, true)
    expect(guests.presentCount).toBeGreaterThan(0)
    const present = guests.presentCount
    const plan = edited()
    guests = apply(plan)
    expect(guests.presentCount).toBe(present)
    let gravel = pathObstacles(.15, .7, plan.paths)
    const visited = new Set<string>()
    for (let tick = 0; tick < 2600; tick++) {
      guests.update(.1, true)
      if (tick === 250 || tick === 300) {
        const next = tick === 250 ? starter : plan
        guests = apply(next)
        gravel = pathObstacles(.15, .7, next.paths)
      }
      for (const p of guests.bodyCircles()) {
        if (!gravel.some(g => dist(g, p) < g.r)) throw Error('A guest left the gravel at ' + JSON.stringify(p))
        for (const h of plan.byId.values()) {
          if (dist(h.viewPoint, p) < .9) visited.add(h.speciesId)
        }
      }
    }
    expect(visited).toEqual(new Set(['goat', 'chicken', 'duck']))
    expect(guests.presentCount).toBe(0)
    expect(drops.sort()).toEqual(['cup', 'paper', 'wrapper'])
    expect(emotions.filter(k => k === 'coin')).toHaveLength(6)
    guests.dispose()
  })
})
