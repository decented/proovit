import { describe, expect, it } from 'vitest'
import { MAX_FARM_PATHS } from '@core/farmLayout'
import type { FarmLayout, PlacedItem } from '@core/types'
import { feel } from '@tuning/index'
import {
  barnPath, brooderLayout, brooderObstacles, decorationObstacles, groupPens, habitatBySpecies, henHatch,
  insideHabitat, itemProblem, landmarks, meadows, moveHomeProblem, movedHome, pathProblem,
  planFarm, siteChoices, starterLayout, staticObstacles, underLamp, type FarmPlan,
} from './layout'
import { accessPaths, crosses, distance, lineHits } from './layoutGeometry'

const starter = ['goat', 'chicken']
const all = [...habitatBySpecies.keys()]
const sign: PlacedItem = { itemId: 'farm-sign', instanceId: 'my-sign', x: -18, z: 4, rot: 0 }
const path = { from: { x: -10, z: 11 }, to: { x: 5, z: 11 } }

/** Every entrance gets a walkable approach, including the entire width
 * needed by a pair of visitors. Use the real steering circles to check it. */
function expectClearWalks(farm: FarmPlan) {
  const start = [...farm.paths[0]!, ...barnPath]
  const avoid = [...staticObstacles(farm), ...farm.items.flatMap(it => decorationObstacles(it.itemId, it, it.rot))]
  const margin = feel.visitors.pathOffsetM + feel.movement.visitorRadiusM
  for (const home of farm.byId.values()) {
    if (home === farm.brooder) continue
    const line = farm.homePaths.get(home.speciesId)!
    expect(line).toBeDefined()
    expect(farm.paths).toContain(line)
    expect(start).toContain(line[0])
    expect(line.at(-1)).toBe(home.viewPoint)
    expect(avoid.find(o => lineHits(line, o, margin)), home.speciesId).toBeUndefined()
  }
}

describe('editable farm ground plan', () => {
  it('starts together on the green, keeping the old sites and approaches for earlier keepers', () => {
    const farm = planFarm(starter, {}, starterLayout())
    const goat = farm.bySpecies.get('goat')!, coop = farm.bySpecies.get('chicken')!
    expect(distance(goat.gate, coop.gate)).toBeLessThan(7)
    expect(distance(goat.gate, landmarks.green)).toBeLessThan(5)
    expect(distance(coop.gate, landmarks.green)).toBeLessThan(5)
    expectClearWalks(farm)
    const old = planFarm(all, {}, undefined, [{ ...sign, x: 20 }])
    const added = { from: { x: 18, z: 8 }, to: { x: 19, z: 13 } }
    expect(pathProblem(old, added.from, added.to)).toBeNull()
    const extended = planFarm(all, old.sites, { version: 1, homes: {}, paths: [added] }, old.items)
    expect(extended.byId).toEqual(old.byId)
    expect(extended.paths.slice(0, -1)).toEqual(old.paths)
    for (const plan of [old, extended]) expect(moveHomeProblem(plan, 'goat', { x: -12, z: 5 })).toBeNull()
  })

  it.each(['goat', 'chicken', 'rabbit', 'duck', 'sheep', 'donkey', 'guinea-pig'])(
    'moves the %s home across the farm without losing its gate or its neighbours', key => {
      const residents = [...starter, 'chick', key]
      const layout = starterLayout()
      const before = planFarm(residents, {}, layout)
      const at = { x: -18, z: -14 }
      expect(moveHomeProblem(before, key, at)).toBeNull()
      const edited = { ...layout, homes: { ...layout.homes, [key]: at } }
      const after = planFarm(residents, before.sites, JSON.parse(JSON.stringify(edited)))
      const home = after.bySpecies.get(key)!
      expect(home.center).toEqual(at)
      expect(home).toEqual(movedHome(before.bySpecies.get(key)!, at))
      expect(before.bySpecies.get(key)?.center).not.toEqual(at)
      expect(insideHabitat(home, home.troughPos)).toBe(true)
      expectClearWalks(after)
      for (const other of before.byId.values()) {
        if (other.speciesId !== key && other !== before.brooder) {
          expect(after.bySpecies.get(other.speciesId)?.center).toEqual(other.center)
        }
      }
    },
  )

  it.each(['near', 'far'])('translates the %s brooder, hatch, lamp and obstacles with the hen house', chick => {
    const layout = starterLayout()
    layout.homes.chicken = { x: -18, z: -14 }
    const farm = planFarm([...starter, 'chick'], { chick }, layout)
    const shift = (p: { x: number; z: number }) => ({ x: p.x + farm.dx, z: p.z + farm.dz })
    expect(farm.dx).toBe(-28)
    expect(farm.dz).toBe(chick === 'near' ? -2 : -4.5)
    expect(farm.brooder.center).toEqual(shift(brooderLayout.center))
    expect(farm.hatch.at).toEqual(shift(henHatch.at))
    expect(farm.lamp).toEqual(shift(underLamp))
    expect(insideHabitat(farm.brooder, farm.hatch.brooderSide)).toBe(true)
    expect(insideHabitat(farm.bySpecies.get('chicken')!, farm.hatch.coopSide)).toBe(true)
    const solids = staticObstacles(farm)
    expect(brooderObstacles().every(o => solids.some(s => s.r === o.r && distance(s, shift(o)) < 1e-6))).toBe(true)
  })

  it.each(['near', 'far'])('groups every resident and keeps the %s brooder attached, only on request', chick => {
    const old = planFarm(all, { chick, duck: 'sunrise', rabbit: 'hill', sheep: 'sunset' })
    const grouped = groupPens(old)!
    expect(old.layout).toBeUndefined()
    expect(old.pond!.center).toEqual({ x: 24, z: 21 })
    const farm = planFarm(all, old.sites, grouped)
    expect(farm.byId.size).toBe(8)
    expect(grouped.homes).toMatchObject(starterLayout().homes)
    expect(grouped.homes.chick).toBeUndefined()
    expect(grouped.homes.cockerel).toBeUndefined()
    expect(farm.sites.chick).toBe(chick)
    expect(insideHabitat(farm.brooder, farm.hatch.brooderSide)).toBe(true)
    for (const home of farm.byId.values()) expect(distance(home.center, landmarks.green)).toBeLessThan(17)
    expectClearWalks(farm)
    expect(groupPens(farm)).toBe(grouped)
    expect(groupPens(planFarm(all, { chick }))).toEqual(grouped)
  })

  it('uses nearby alternatives around existing furniture and paths without disturbing either', () => {
    const items = [{ ...sign, x: 7.5, z: -6.5 }]
    const old = planFarm(all, { donkey: 'sunrise' }, { version: 1, homes: {}, paths: [path] }, items)
    const before = structuredClone(old.layout)
    const layout = groupPens(old)!
    const grouped = planFarm(all, old.sites, layout, old.items)
    expect(old.layout).toEqual(before)
    expect(grouped.layout?.paths).toEqual([path])
    expect(grouped.items).toEqual(items)
    expect(itemProblem(grouped, items[0]!)).toBeNull()
    const withoutPath = planFarm(all, old.sites, { ...layout, paths: [] }, old.items)
    expect(pathProblem(withoutPath, path.from, path.to)).toBeNull()
    expectClearWalks(grouped)
    expect(groupPens(grouped)).toBe(layout)
  })

  it('keeps the starter positions and room for later homes, or declines the whole move', () => {
    expect(groupPens(planFarm(starter))).toEqual(starterLayout())
    const old = planFarm([...starter, 'guinea-pig'])
    const grouped = groupPens(old)!
    const sites = { ...old.sites }
    for (const key of ['rabbit', 'sheep', 'duck', 'donkey', 'chick']) {
      const next = siteChoices(key, sites, grouped)[0]
      expect(next).toBeDefined()
      sites[key] = next!
    }
    const expanded = planFarm(all, sites, grouped)
    expect(expanded.byId.size).toBe(8)
    expectClearWalks(expanded)
    const crossing = { from: { x: -5, z: 1 }, to: { x: -5, z: 7 } }
    expect(pathProblem(old, crossing.from, crossing.to)).toBeNull()
    const blocked = planFarm(starter, {}, { version: 1, homes: {}, paths: [crossing] })
    expect(groupPens(blocked)).toBeNull()
    expect(blocked.layout!.homes).toEqual({})
    expect(groupPens(planFarm(starter, {}, undefined, [{ ...sign, ...crossing.from }]))).toBeNull()
  })

  it('rejects blocked moves and keeps the whole future brooder footprint free', () => {
    const farm = planFarm(starter, {}, starterLayout())
    expect(moveHomeProblem(farm, 'goat', { x: -24, z: 0 })).toBe('layout.blocked.edge')
    expect(moveHomeProblem(farm, 'goat', landmarks.barn)).toBe('layout.blocked.building')
    expect(moveHomeProblem(farm, 'goat', { x: -18, z: -4 })).toBe('layout.blocked.tree')
    expect(moveHomeProblem(farm, 'goat', farm.bySpecies.get('chicken')!.center)).toBe('layout.blocked.pen')
    expect(moveHomeProblem(farm, 'goat', { x: -15, z: 4 })).toBeNull()
    expect(moveHomeProblem(planFarm(starter, {}, starterLayout(), [sign]), 'goat', { x: -15, z: 4 })).toBe('layout.blocked.item')
    expect(itemProblem(farm, { ...sign, x: 16, z: 2 })).toBe('layout.blocked.chick')
    expect(pathProblem(farm, { x: 16, z: 0 })).toBe('layout.blocked.chick')
    expect(farm.byId.has('brooder')).toBe(false)
  })

  it('checks both ends and the whole ribbon, including the bank beyond the swimming area', () => {
    const layout = starterLayout()
    const farm = planFarm([...starter, 'duck'], {}, layout)
    expect(pathProblem(farm, path.from)).toBeNull()
    expect(pathProblem(farm, path.from, path.to)).toBeNull()
    expect(pathProblem(farm, path.from, path.from)).toBe('layout.blocked.short')
    expect(pathProblem(farm, path.from, { x: Infinity, z: 0 })).toBe('layout.blocked.edge')
    expect(pathProblem(farm, { x: -19, z: 4 }, { x: 0, z: 4 })).toBe('layout.blocked.pen')
    expect(pathProblem(farm, { x: -23, z: -19.4 }, { x: -11, z: -19.4 })).toBe('layout.blocked.pen')
    const extended = planFarm(starter, {}, { ...layout, paths: [path] })
    expect(extended.paths.at(-1)).toEqual([path.from, path.to])
    expect(pathProblem(extended, path.to, path.from)).toBe('layout.blocked.same')
    expect(pathProblem(extended, { x: 0, z: 8 }, { x: 0, z: 19 })).toBe('layout.blocked.same')
    expect(itemProblem(extended, { ...sign, x: -5, z: 11 })).toBe('layout.blocked.path')
    expect(moveHomeProblem(extended, 'goat', { x: -9, z: 7 })).toBe('layout.blocked.path')
    const full = planFarm(starter, {}, { ...layout, paths: Array(MAX_FARM_PATHS).fill(path) })
    expect(pathProblem(full, path.from)).toBe('layout.blocked.limit')
  })

  it('checks turned decorations at their posts and ignores only the item being moved', () => {
    const farm = planFarm(starter, {}, starterLayout(), [sign])
    expect(itemProblem(farm, sign)).toBeNull()
    expect(itemProblem(farm, { ...sign, instanceId: 'other' })).toBe('layout.blocked.item')
    expect(pathProblem(farm, { x: -18, z: 1 }, { x: -18, z: 7 })).toBe('layout.blocked.item')
    const bunting = { ...sign, itemId: 'dec-bunting', x: -16.5 }
    expect(itemProblem(farm, bunting)).toBe('layout.blocked.pen')
    expect(itemProblem(farm, { ...bunting, rot: Math.PI / 2 })).toBeNull()
  })

  it('offers nearby free plots and routes a new rabbit approach round an existing item', () => {
    const layout = starterLayout()
    const items = [{ ...sign, x: 1, z: -6 }]
    expect(itemProblem(planFarm(starter, {}, layout), items[0]!)).toBeNull()
    const options = siteChoices('rabbit', {}, layout, items)
    expect(options).not.toContain('green')
    expect(options[0]).toBe('orchard')
    const stale = planFarm([...starter, 'rabbit'], { rabbit: 'green' }, layout, items)
    expect(stale.sites.rabbit).toBe('orchard')
    const farm = planFarm([...starter, 'rabbit'], { rabbit: options[0]! }, layout, items)
    expect(farm.homePaths.get('rabbit')!.length).toBeGreaterThan(2)
    expectClearWalks(farm)
    layout.homes.rabbit = { x: -18, z: -14 }
    expect(siteChoices('duck', farm.sites, layout)).toContain('orchard')
    expect(siteChoices('duck', farm.sites, layout)).not.toContain('brook')
  })

  it.each([false, true])('keeps all homes when older decorations fill the meadows (added path %s)', addedPath => {
    const decor = ['dec-bench', 'dec-scarecrow', 'dec-flowerbed', 'dec-windmill', 'act-picnic-table']
    const items = meadows.filter(m => m.fits.includes('duck') && m.id !== 'orchard' && !(addedPath && m.id === 'green'))
      .map(({ x, z, id }, i) => ({ x, z, rot: 0, itemId: decor[i]!, instanceId: id }))
    const layout: FarmLayout | undefined = addedPath
      ? { version: 1, homes: {}, paths: [{ from: { x: 7, z: 1 }, to: { x: 16, z: 2 } }] } : undefined
    const options = siteChoices('duck', {}, layout, items)
    expect(options).toContain('brook')
    expect(options.includes('green')).toBe(!addedPath)
    const farm = planFarm(all, {}, layout, items)
    expect(farm.byId.size).toBe(8)
    expect(new Set(Object.values(farm.sites)).size).toBe(6)
    const pond = planFarm([...starter, 'duck'], { duck: 'green' }, layout, items)
    expect(pond.sites.duck).toBe(addedPath ? 'brook' : 'green')
    // syncWorld relocates the decoration in the new home one item at a time.
    const displaced = items.find(it => it.instanceId === pond.sites.duck)!
    expect(itemProblem(pond, { ...displaced, x: -23, z: 5 })).toBeNull()
    expect(itemProblem(pond, { ...displaced, ...landmarks.barn })).toBe('layout.blocked.building')
  })

  it('prefers a clear legacy plot even when later arrivals will need to move a decoration', () => {
    const items = ['green', 'brook', 'office', 'oak'].map(id => {
      const { x, z } = meadows.find(m => m.id === id)!
      return { ...sign, x, z, instanceId: id }
    })
    const options = siteChoices('duck', {}, undefined, items)
    expect(options).toContain('hill')
    expect(options).not.toContain('green')
    expect(options).not.toContain('brook')
  })

  it.each([['duck', 'rabbit', 'guinea-pig', 'donkey', 'sheep'], ['guinea-pig', 'sheep', 'donkey', 'rabbit', 'duck']])(
    'keeps every arrival possible with %s first, including on a farm with extra paths', (...order) => {
      const layout: FarmLayout = { ...starterLayout(), paths: [path] }
      const sites: Record<string, string> = {}
      for (const species of order) {
        const options = siteChoices(species, sites, layout, [sign])
        expect(options.length).toBeGreaterThan(0)
        sites[species] = options.at(-1)!
      }
      const farm = planFarm(all, sites, layout, [sign])
      expect(farm.byId.size).toBe(8)
      expect(farm.sites).toMatchObject(sites)
      for (const key of order) expect(moveHomeProblem(farm, key, farm.bySpecies.get(key)!.center)).toBeNull()
      expectClearWalks(farm)
    },
  )

  it('detours around solid corners and reports a fully enclosed destination', () => {
    const pen = { x: 0, z: 0, halfW: 2, halfD: 1 }
    const start = { x: -6, z: 0 }, end = { x: 6, z: 0 }
    const route = accessPaths([start], [pen], .9)
    expect(crosses(start, end, pen, .9)).toBe(true)
    const detour = route(end)!
    expect(detour[0]).toBe(start)
    expect(detour.at(-1)).toBe(end)
    expect(lineHits(detour, pen, .9)).toBe(false)
    expect(route({ x: 2.1, z: 1.1 })).toBeUndefined()
  })
})
