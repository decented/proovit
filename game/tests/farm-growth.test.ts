import { describe, expect, it } from 'vitest'
import type { ProfileId } from '@core/types'
import { createSessionDirector } from '@core/session/director'
import { carryLitter, dropScrap, pickUpScrap, offerScrap, sweepScraps, unswept } from '@core/session/paths'
import {
  habitatBySpecies, insideHabitat, planFarm, siteChoices, staticObstacles, treePositions,
} from '@world/layout'
import { buildFarmScene } from '@world/scene'

const starter = ['goat', 'chicken']

describe('planning a home', () => {
  it('opens with only the two occupied pens and no invisible fences', () => {
    const farm = planFarm(starter, { chick: 'near', rabbit: 'green' })
    const scene = buildFarmScene(farm)
    expect([...scene.habitatRefs.keys()]).toEqual(['goat-pen', 'chicken-coop'])
    expect(scene.brooder.root.parent).toBeNull()
    expect(farm.branches).toHaveLength(0)
    const rabbit = habitatBySpecies.get('rabbit')!
    expect(staticObstacles(farm).some(o => insideHabitat(rabbit, o, -0.1))).toBe(false)
  })

  it('retains occupied homes in the original positions for older saves', () => {
    const farm = planFarm([...habitatBySpecies.keys()])
    for (const [key, h] of habitatBySpecies) expect(farm.bySpecies.get(key)?.center).toEqual(h.center)
  })

  it.each(['near', 'far'])('connects the %s brooder to the hen house', chick => {
    const farm = planFarm([...starter, 'chick'], { chick })
    expect(insideHabitat(farm.brooder, farm.hatch.brooderSide)).toBe(true)
    expect(insideHabitat(farm.bySpecies.get('chicken')!, farm.hatch.coopSide)).toBe(true)
    expect(insideHabitat(farm.brooder, farm.lamp)).toBe(true)
  })

  it('keeps earlier choices, paths and room for arrivals with the pond bought first or last', () => {
    let layouts = 0
    function visit(sites: Record<string, string>, order: string[]) {
      const [key, ...next] = order
      if (key) {
        const options = siteChoices(key, sites)
        if (options.length < 2) throw Error('Too few choices for ' + key + JSON.stringify(sites))
        for (const site of options) visit({ ...sites, [key]: site }, next)
        return
      }
      const farm = planFarm([...starter, 'chick', ...Object.keys(sites)], sites)
      for (const [key, site] of Object.entries(sites)) {
        if (farm.sites[key] !== site) throw Error('Lost ' + key + JSON.stringify(sites))
      }
      const homes = [...farm.byId.values()]
      for (const home of homes) {
        if (treePositions.some(p => insideHabitat(home, p, -.5))) throw Error('Tree inside ' + home.speciesId + JSON.stringify(sites))
        for (const other of homes) {
          if (home === other) continue
          const dx = Math.abs(home.center.x - other.center.x)
          const dz = Math.abs(home.center.z - other.center.z)
          if (dx + .01 < home.halfW + other.halfW && dz + .01 < home.halfD + other.halfD) throw Error('Overlap ' + JSON.stringify(sites))
        }
        if (sites[home.speciesId] && !farm.branches.some(line => line.at(-1) === home.viewPoint)) throw Error('Missing path')
      }
      layouts++
    }
    const pending = ['rabbit', 'sheep', 'donkey', 'guinea-pig']
    visit({}, ['duck', ...pending])
    visit({}, [...pending, 'duck'])
    expect(layouts).toBeGreaterThan(1000)
  })
})

describe('the entrance path', () => {
  const director = createSessionDirector()
  const first = director.startDay('test' as ProfileId)
  const done = { ...first, chores: first.chores.map(c => ({ ...c, status: 'done' as const })) }
  const open = { ...director.advancePhase(done), gateOpen: true, pathDrops: [] }

  it('starts clean, drops once per guest, and accepts further litter after an early sweep', () => {
    expect(unswept(open)).toEqual([])
    expect(dropScrap(done, 'cup')).toBe(done)
    const swept = sweepScraps(dropScrap(open, 'cup'), ['cup'])
    expect(dropScrap(swept, 'cup')).toBe(swept)
    expect(unswept(dropScrap(swept, 'paper'))).toEqual(['paper'])
    expect(unswept(dropScrap({ ...swept, gateOpen: false }, 'wrapper'))).toEqual([])
  })

  it('remembers the owner and location and only lets that visitor take the piece back', () => {
    const site = { visitorId: 'v1', x: -3, z: 8 }
    const dropped = dropScrap(open, 'wrapper', site)
    const picked = pickUpScrap(dropped, 'wrapper')
    expect(unswept(picked)).toEqual([])
    expect(picked.heldScrap).toBe('wrapper')
    const restored = JSON.parse(JSON.stringify(picked))
    expect(restored.pathSites.wrapper).toEqual(site)
    expect(offerScrap(restored, 'v0')).toBe(restored)
    expect(pickUpScrap(restored, 'wrapper')).toBe(restored)
    const returned = offerScrap(restored, 'v1')
    expect(returned.heldScrap).toBeUndefined()
    expect(offerScrap(returned, 'v1')).toBe(returned)
    expect(dropScrap(returned, 'wrapper', site)).toBe(returned)
    expect(carryLitter(first, picked).heldScrap).toBeUndefined()
    const morning = carryLitter(first, dropped)
    expect(morning.pathSites?.wrapper).toEqual(site)
    expect(pickUpScrap(morning, 'wrapper').heldScrap).toBeUndefined()
  })

  it('keeps just the missed pieces through closing, a reload and several mornings', () => {
    const untidy = dropScrap(dropScrap(dropScrap(open, 'cup'), 'wrapper'), 'paper')
    const partial = sweepScraps(untidy, ['wrapper'])
    const closed = JSON.parse(JSON.stringify({ ...partial, phase: 'dayComplete' }))
    const morning = carryLitter(done, carryLitter(first, closed))
    expect(unswept(morning)).toEqual(['cup', 'paper'])
    const oneLeft = sweepScraps(morning, ['cup'])
    expect(director.advancePhase(oneLeft).phase).toBe('morning')
    const clean = sweepScraps(oneLeft, ['paper'])
    expect(director.advancePhase(clean).phase).toBe('gatesOpen')
    expect(unswept(carryLitter(first, clean))).toEqual([])
  })
})
