/**
 * Solid things (N-55): the keeper cannot walk through rocks, hutches, benches
 * and the rest, and visitors steer round the keeper and each other. Steering is
 * pure, so this is all checked headlessly.
 */

import { describe, expect, it } from 'vitest'
import { feel } from '@tuning/index'
import {
  benchPosition,
  decorationObstacles,
  entranceObstacles,
  fenceObstacles,
  furniturePlace,
  habitatById,
  habitats,
  hutchObstacles,
  landmarks,
  penPropObstacles,
  staticObstacles,
  type ObstacleCircle,
  type Pt,
} from './layout'
import {
  dist,
  isStandable,
  newGiveWayState,
  routeTo,
  standingSpotNear,
  stepBy,
  stepGivingWay,
  stepToward,
  withoutEnclosing,
} from './steering'
import { worldFeel } from './worldFeel'

const mv = feel.movement
const DT = 1 / 60
const CFG = {
  stuckS: mv.giveWayStuckSeconds,
  sidestepS: mv.giveWaySidestepSeconds,
  ghostAfterS: mv.giveWayGhostSeconds,
  ghostHoldS: mv.giveWayGhostHoldSeconds,
}

/** How far inside a circle a body of radius `body` at `p` is (negative = clear). */
function overlap(p: Pt, o: ObstacleCircle, body: number): number {
  return o.r + body - Math.hypot(p.x - o.x, p.z - o.z)
}

describe('pen props are solid', () => {
  const props = penPropObstacles()

  it('puts circles on the goat rock, rabbit hutch, coop house and nest boxes, benches and troughs', () => {
    const near = (p: Pt, within: number): number => props.filter((o) => dist(o, p) < within).length
    expect(near(furniturePlace(habitatById.get('goat-pen')!).at, 2.5)).toBeGreaterThanOrEqual(3)
    expect(near(furniturePlace(habitatById.get('rabbit-run')!).at, 1.2)).toBeGreaterThanOrEqual(1)
    expect(near(furniturePlace(habitatById.get('chicken-coop')!).at, 1.5)).toBeGreaterThanOrEqual(2)
    for (const id of ['rabbit-run', 'guinea-garden']) {
      expect(near(benchPosition(habitatById.get(id)!), 0.7)).toBeGreaterThanOrEqual(3)
    }
    for (const h of habitats) expect(near(h.troughPos, 0.6)).toBeGreaterThanOrEqual(2)
  })

  it('leaves the guinea hutch out until there are guinea pigs, then it is solid', () => {
    const g = habitatById.get('guinea-garden')!
    const at = furniturePlace(g).at
    expect(staticObstacles().some((o) => dist(o, at) < 1)).toBe(false)
    expect(hutchObstacles(g).length).toBeGreaterThan(0)
  })

  it('holding the arrow key into the goat rock never gets inside it, and slides on past', () => {
    const goat = habitatById.get('goat-pen')!
    const solids = [...fenceObstacles(goat), ...props]
    const rock = furniturePlace(goat).at
    let pos: Pt = { x: rock.x - 4, z: rock.z + 0.1 }
    let worst = -Infinity
    for (let i = 0; i < 60 * 5; i++) {
      pos = stepBy(pos, 1, 0, mv.walkSpeed, DT, solids, mv.keeperRadiusM).pos
      for (const o of solids) worst = Math.max(worst, overlap(pos, o, mv.keeperRadiusM))
    }
    expect(worst).toBeLessThan(0.02)
    expect(pos.x).toBeGreaterThan(rock.x + 1) // slid round it rather than stopping dead
  })

  it('a tap-walk to a spot beside a prop still arrives', () => {
    const obstacles = staticObstacles()
    const goat = habitatById.get('goat-pen')!
    const rock = furniturePlace(goat).at
    const anchor = { x: rock.x - 1.8, z: rock.z - 0.5 }
    const spot = standingSpotNear({ x: 0, z: 14 }, anchor, 0.9, obstacles)
    expect(isStandable(spot, obstacles)).toBe(true)
    let pos: Pt = { x: 0, z: 14 }
    const way = routeTo(pos, spot)
    for (let i = 0; i < 60 * 40 && way.length; i++) {
      const r = stepToward(pos, way[0]!, mv.walkSpeed, DT, obstacles, mv.arriveRadius, mv.keeperRadiusM)
      pos = r.pos
      if (r.arrived) way.shift()
    }
    expect(way.length).toBe(0)
    expect(dist(pos, spot)).toBeLessThanOrEqual(mv.arriveRadius + 0.01)
  })

  it('every pen gate stays reachable from the spawn with the props in', () => {
    const obstacles = staticObstacles()
    for (const h of habitats) {
      const stop = Math.max(0.6, worldFeel.interactionRangeM.habitat * 0.85)
      const spot = standingSpotNear(landmarks.keeperSpawn, h.gate, stop, obstacles, worldFeel.interactionRangeM.habitat)
      expect(isStandable(spot, obstacles)).toBe(true)
      let pos: Pt = { ...landmarks.keeperSpawn }
      const way = routeTo(pos, spot)
      for (let i = 0; i < 60 * 40 && way.length; i++) {
        const r = stepToward(pos, way[0]!, mv.walkSpeed, DT, obstacles, mv.arriveRadius, mv.keeperRadiusM)
        pos = r.pos
        if (r.arrived) way.shift()
      }
      expect(way.length, h.habitatId).toBe(0)
    }
  })

  it('walking to a bench seat, which sits inside the bench circles, still arrives', () => {
    const rabbit = habitatById.get('rabbit-run')!
    const bench = benchPosition(rabbit)
    const seat = { x: bench.x, z: bench.z + 0.16 }
    const obstacles = [...fenceObstacles(rabbit), ...penPropObstacles()]
    expect(isStandable(seat, obstacles)).toBe(false)
    let pos: Pt = { x: bench.x + 0.2, z: bench.z + 2.5 }
    for (let i = 0; i < 60 * 10; i++) {
      const solid = withoutEnclosing(seat, obstacles, mv.keeperRadiusM)
      const r = stepToward(pos, seat, mv.walkSpeed, DT, solid, mv.arriveRadius, mv.keeperRadiusM)
      pos = r.pos
      if (r.arrived) break
    }
    expect(dist(pos, seat)).toBeLessThanOrEqual(mv.arriveRadius + 0.01)
  })

  it('the entrance fence is solid either side of the gap but the gap is open', () => {
    const wings = entranceObstacles()
    expect(isStandable({ x: 3.5, z: landmarks.gate.z }, wings, mv.keeperRadiusM)).toBe(false)
    expect(isStandable({ x: -3.5, z: landmarks.gate.z }, wings, mv.keeperRadiusM)).toBe(false)
    expect(isStandable({ x: 0, z: landmarks.gate.z }, wings, mv.keeperRadiusM)).toBe(true)
    expect(isStandable({ x: 1.0, z: landmarks.gate.z }, wings, mv.keeperRadiusM)).toBe(true)
  })

  it('placed decorations get a footprint, unknown ones the old 0.7m circle', () => {
    expect(decorationObstacles('dec-bench', { x: 0, z: 0 }, 0).length).toBe(3)
    expect(decorationObstacles('something-new', { x: 2, z: 3 }, 1)).toEqual([{ x: 2, z: 3, r: 0.7 }])
  })
})

describe('people are solid to each other', () => {
  it('stepBy halts against a body and puts people before scenery', () => {
    const keeper: Pt = { x: 0, z: 0 }
    const visitor: ObstacleCircle = { x: 1, z: 0, r: mv.visitorRadiusM }
    let pos = keeper
    for (let i = 0; i < 120; i++) pos = stepBy(pos, 1, 0, mv.walkSpeed, DT, [], mv.keeperRadiusM, [visitor]).pos
    expect(Math.hypot(pos.x - visitor.x, pos.z - visitor.z)).toBeGreaterThanOrEqual(mv.visitorRadiusM + mv.keeperRadiusM - 0.01)

    // A visitor squeezed against a rail: the rail wins, the keeper is not pushed through it.
    const rail: ObstacleCircle[] = [{ x: 0, z: 0.5, r: 0.55 }]
    const standing: ObstacleCircle = { x: 0, z: 0.2, r: mv.visitorRadiusM }
    const out = stepBy({ x: 0, z: 1.5 }, 0, -1, mv.walkSpeed, 1, rail, mv.keeperRadiusM, [standing])
    expect(Math.hypot(out.pos.x - rail[0]!.x, out.pos.z - rail[0]!.z)).toBeGreaterThanOrEqual(0.55 + mv.keeperRadiusM - 0.01)
  })

  it('a visitor walking at a standing keeper goes round and still arrives', () => {
    const keeper: ObstacleCircle = { x: 5, z: 0, r: mv.keeperRadiusM }
    const goal = { x: 10, z: 0 }
    const st = newGiveWayState()
    let pos: Pt = { x: 0, z: 0 }
    let minD = Infinity
    let arrived = false
    for (let i = 0; i < 60 * 20 && !arrived; i++) {
      const r = stepGivingWay(pos, goal, 1.6, DT, [keeper], 0.001, mv.visitorRadiusM, st, CFG)
      pos = r.pos
      arrived = r.arrived
      minD = Math.min(minD, dist(pos, keeper))
    }
    expect(arrived).toBe(true)
    expect(minD).toBeGreaterThanOrEqual(mv.keeperRadiusM + mv.visitorRadiusM - 0.01)
  })

  it('two visitors walking head on pass each other', () => {
    const a = { pos: { x: 0, z: 0 } as Pt, goal: { x: 10, z: 0 }, st: newGiveWayState(), body: { x: 0, z: 0, r: mv.visitorRadiusM } }
    const b = { pos: { x: 10, z: 0 } as Pt, goal: { x: 0, z: 0 }, st: newGiveWayState(), body: { x: 10, z: 0, r: mv.visitorRadiusM } }
    let minD = Infinity
    let doneA = false
    let doneB = false
    for (let i = 0; i < 60 * 30 && !(doneA && doneB); i++) {
      const ra = stepGivingWay(a.pos, a.goal, 1.6, DT, [b.body], 0.001, mv.visitorRadiusM, a.st, CFG)
      const rb = stepGivingWay(b.pos, b.goal, 1.6, DT, [a.body], 0.001, mv.visitorRadiusM, b.st, CFG)
      a.pos = ra.pos
      b.pos = rb.pos
      a.body.x = a.pos.x
      a.body.z = a.pos.z
      b.body.x = b.pos.x
      b.body.z = b.pos.z
      doneA = ra.arrived
      doneB = rb.arrived
      minD = Math.min(minD, dist(a.pos, b.pos))
    }
    expect(doneA && doneB).toBe(true)
    expect(minD).toBeGreaterThanOrEqual(2 * mv.visitorRadiusM - 0.01)
  })

  it('a visitor boxed in by people is out again within a few seconds, never frozen', () => {
    // Ring of bodies round the walker with the goal beyond them.
    const ring: ObstacleCircle[] = []
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2
      ring.push({ x: Math.cos(ang) * 0.58, z: Math.sin(ang) * 0.58, r: mv.visitorRadiusM })
    }
    const goal = { x: 6, z: 0 }
    const st = newGiveWayState()
    let pos: Pt = { x: 0, z: 0 }
    let t = 0
    let arrived = false
    while (t < 20 && !arrived) {
      const r = stepGivingWay(pos, goal, 1.6, DT, ring, 0.001, mv.visitorRadiusM, st, CFG)
      pos = r.pos
      arrived = r.arrived
      t += DT
    }
    expect(arrived).toBe(true)
    expect(t).toBeLessThan(CFG.ghostAfterS + CFG.ghostHoldS + 6)
  })

  it('a visitor whose stop is taken waits beside the person on it, not inside them', () => {
    const goal = { x: 3, z: 0 }
    const there: ObstacleCircle = { x: 3, z: 0, r: mv.visitorRadiusM }
    const st = newGiveWayState()
    let pos: Pt = { x: 0, z: 0 }
    let arrived = false
    for (let i = 0; i < 60 * 10 && !arrived; i++) {
      const r = stepGivingWay(pos, goal, 1.6, DT, [there], 0.001, mv.visitorRadiusM, st, CFG, null, true)
      pos = r.pos
      arrived = r.arrived
    }
    expect(arrived).toBe(true)
    expect(dist(pos, there)).toBeGreaterThanOrEqual(2 * mv.visitorRadiusM - 0.01)
  })

  it('the keeper standing on a visitor\'s goal does not hold them up either', () => {
    const goal = { x: 3, z: 0 }
    const keeper = { x: 3, z: 0, r: mv.keeperRadiusM, offPathOk: true }
    const st = newGiveWayState()
    let pos: Pt = { x: 0, z: 0 }
    let arrived = false
    for (let i = 0; i < 60 * 10 && !arrived; i++) {
      const r = stepGivingWay(pos, goal, 1.6, DT, [keeper], 0.001, mv.visitorRadiusM, st, CFG)
      pos = r.pos
      arrived = r.arrived
    }
    expect(arrived).toBe(true)
    expect(dist(pos, keeper)).toBeGreaterThanOrEqual(mv.keeperRadiusM + mv.visitorRadiusM - 0.01)
  })

  it('making room for another visitor keeps a walker inside the path corridor', () => {
    const corridor = { a: { x: 0, z: 0 }, b: { x: 12, z: 0 }, half: 0.45 }
    const standing: ObstacleCircle = { x: 6, z: 0, r: mv.visitorRadiusM }
    const st = newGiveWayState()
    let pos: Pt = { x: 0, z: 0.1 }
    let widest = 0
    for (let i = 0; i < 60 * 15; i++) {
      const r = stepGivingWay(pos, { x: 12, z: 0.1 }, 1.6, DT, [standing], 0.001, mv.visitorRadiusM, st, CFG, corridor)
      pos = r.pos
      widest = Math.max(widest, Math.abs(pos.z))
      if (r.arrived) break
    }
    expect(widest).toBeLessThanOrEqual(0.45 + 0.01)
  })

  it('but goes right out of it to get round the keeper', () => {
    const corridor = { a: { x: 0, z: 0 }, b: { x: 12, z: 0 }, half: 0.45 }
    const keeper = { x: 6, z: 0, r: mv.keeperRadiusM, offPathOk: true }
    const st = newGiveWayState()
    let pos: Pt = { x: 0, z: 0 }
    let widest = 0
    let arrived = false
    for (let i = 0; i < 60 * 15 && !arrived; i++) {
      const r = stepGivingWay(pos, { x: 12, z: 0 }, 1.6, DT, [keeper], 0.001, mv.visitorRadiusM, st, CFG, corridor)
      pos = r.pos
      arrived = r.arrived
      widest = Math.max(widest, Math.abs(pos.z))
    }
    expect(arrived).toBe(true)
    expect(widest).toBeGreaterThan(0.5)
  })

  it('withoutEnclosing leaves the list alone when nothing covers the target', () => {
    const list: ObstacleCircle[] = [{ x: 5, z: 5, r: 0.5 }]
    expect(withoutEnclosing({ x: 0, z: 0 }, list)).toBe(list)
    expect(withoutEnclosing({ x: 5, z: 5.1 }, list)).toEqual([])
  })
})
