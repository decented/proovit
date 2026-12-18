import { describe, expect, it } from 'vitest'
import { Scene } from 'three'
import { feel } from '@tuning/index'
import type { EmoteSystem } from '@world/emotes'
import {
  clampKeeper, eggStallObstacles, hutchObstacles, insideHabitat, inwardGatePoint,
  landmarks, outwardGatePoint, pathObstacles, planFarm, siteChoices, staticObstacles,
  type FarmPlan, type ObstacleCircle, type Pt,
} from '@world/layout'
import { scatterMuckPiles } from '@world/muckScatter'
import { dist, routeTo, standingSpotNear, stepToward } from '@world/steering'
import { VisitorsSystem } from '@world/visitors'

const moving = ['rabbit', 'sheep', 'donkey', 'guinea-pig', 'duck']
const residents = ['goat', 'chicken', 'chick', ...moving]
const plots = moving.flatMap(species => siteChoices(species, {}).map(site => ({ species, site })))
const mv = feel.movement

/** Walk every leg. Letting the keeper's stuck watchdog skip one would hide a blocked gate. */
function walk(plan: FarmPlan, obstacles: ObstacleCircle[], from: Pt, to: Pt) {
  const waypoints = routeTo(from, to, plan)
  const speed = dist(from, to) > mv.runThresholdDistance ? mv.briskSpeed : mv.walkSpeed
  let pos = from
  for (let i = 0; waypoints.length && i < 30 * 30; i++) {
    const step = stepToward(pos, waypoints[0]!, speed, 1 / 30, obstacles, mv.arriveRadius, mv.keeperRadiusM)
    pos = clampKeeper(step.pos)
    if (step.arrived) waypoints.shift()
  }
  expect(waypoints).toEqual([])
  return pos
}

describe('working entrances on a full farm', () => {
  it.each([
    { start: 'donkey', next: 'office', sites: undefined },
    { start: 'rabbit', next: 'donkey', sites: { duck: 'hill', rabbit: 'brook', sheep: 'green', donkey: 'sunset' } },
  ])('leaves the $start pen through its gate to reach the $next', ({ start, next, sites }) => {
    const plan = planFarm(residents, sites)
    const obstacles = [...staticObstacles(plan), ...hutchObstacles(plan.bySpecies.get('guinea-pig')!), ...eggStallObstacles()]
    const pen = plan.bySpecies.get(start)!
    const approach = (from: Pt, anchor: Pt, range: number) => {
      const stop = Math.min(dist(from, anchor), range * .85, range - mv.arriveRadius - .05)
      return standingSpotNear(from, anchor, stop, obstacles, range, mv.keeperRadiusM, plan.fenced)
    }
    const ranges = feel.world.interactionRangeM
    const inside = inwardGatePoint(pen, 3)
    const own = walk(plan, obstacles, inside, approach(inside, pen.gate, ranges.habitat))
    expect(insideHabitat(pen, own)).toBe(true)
    expect(dist(own, pen.gate)).toBeLessThanOrEqual(ranges.habitat)
    const from = inwardGatePoint(pen, 1.3)
    const office = next === 'office'
    const anchor = office ? landmarks.office : plan.bySpecies.get(next)!.gate
    const range = office ? ranges.office : ranges.habitat
    const target = approach(from, anchor, range)
    expect(plan.fenced.some(h => insideHabitat(h, target))).toBe(false)
    expect(dist(walk(plan, obstacles, from, target), anchor)).toBeLessThanOrEqual(range)
  })

  it.each([...plots, ...siteChoices('chick', {}).map(site => ({ species: 'chick', site }))])(
    'reaches the $species at $site for care and cleaning', ({ species, site }) => {
      const plan = planFarm(residents, { [species]: site })
      const home = plan.bySpecies.get(species)!
      const obstacles = [...staticObstacles(plan), ...hutchObstacles(plan.bySpecies.get('guinea-pig')!), ...eggStallObstacles()]
      const range = feel.world.interactionRangeM.habitat
      const stop = Math.min(range * .85, range - mv.arriveRadius - .05)
      const from = landmarks.keeperSpawn
      const target = standingSpotNear(from, home.gate, stop, obstacles, range, mv.keeperRadiusM, plan.fenced)
      const arrived = walk(plan, obstacles, from, target)
      expect(dist(arrived, home.gate)).toBeLessThanOrEqual(range)
      if (species !== 'duck') {
        const inside = walk(plan, obstacles, arrived, inwardGatePoint(home, 1.3))
        expect(insideHabitat(home, inside)).toBe(true)
      }
      if (species === 'chick') return
      const shovel = outwardGatePoint(home, feel.world.muck.shovelFromGateM)
      expect(dist(shovel, home.gate)).toBeLessThanOrEqual(feel.world.muck.shovelRangeM)
      expect(obstacles.some(o => dist(o, shovel) < o.r + mv.keeperRadiusM)).toBe(false)
      const homes = [...plan.byId.values()]
      for (const seed of [1, 2, 3]) {
        const piles = scatterMuckPiles({ habitat: home, count: 10, seed, obstacles, homes })
        expect(piles).toHaveLength(10)
        expect(piles.map(clampKeeper)).toEqual(piles)
        expect(piles.some(p => homes.some(h => h !== home && insideHabitat(h, p)))).toBe(false)
      }
    })

  it.each(['near', 'far'])('walks both ways round the %s brooder and coop to the top field', chick => {
    const plan = planFarm(residents, { chick, duck: 'hill' })
    const obstacles = staticObstacles(plan)
    const start = plan.brooder.viewPoint
    const bank = plan.pond!.viewPoint
    const reached = walk(plan, obstacles, start, bank)
    walk(plan, obstacles, reached, start)
  })

  it.each(plots)('gives the $species at $site a clear path and a visit even on a one-guest day', ({ species, site }) => {
    const plan = planFarm(residents, { [species]: site })
    const home = plan.bySpecies.get(species)!
    const turn = plan.branches.findIndex(line => line.at(-1) === home.viewPoint)
    expect(turn).toBeGreaterThanOrEqual(0)
    const obstacles = staticObstacles(plan)
    const clearance = feel.visitors.pathOffsetM + mv.visitorRadiusM
    const path = pathObstacles(.1, clearance, [plan.branches[turn]!])
    expect(path.find(p => obstacles.some(o => dist(p, o) < o.r + clearance))).toBeUndefined()

    const guests = new VisitorsSystem(new Scene(), { spawn() {} } as unknown as EmoteSystem)
    guests.setPastures(residents, plan)
    // The first party's destination varies with the day, even if there's never a second.
    guests.setVisitors(1, .5, turn)
    guests.setDayPhase('gatesOpen')
    guests.setArrivalsOpen(true)
    let near = 0
    for (let frame = 0; frame < 900 && near < 5; frame++) {
      guests.update(.1, true)
      const p = guests.bodyCircles()[0]
      if (!p) break
      near = dist(p, home.viewPoint) <= feel.visitors.pathOffsetM + .01 ? near + 1 : 0
    }
    guests.dispose()
    expect(near).toBe(5)
  })
})
