import { Group } from 'three'
import { expect, it } from 'vitest'
import { Sweepers } from './sweepers'

function setup(x = 3, blocked = false) {
  const robots = new Sweepers()
  const home = { itemId: 'dec-sweeper', instanceId: 'one', x: 0, z: 0, rot: 0 } as const
  const homes = [home, { ...home, instanceId: 'two', z: 2 }]
  const first = new Group()
  const refs = new Map([['one', first], ['two', new Group()]])
  const collected: string[] = []
  robots.scatter(['cup'], { cup: { visitorId: 'v5', x, z: 0 } })
  const tick = (frames: number) => {
    for (let i = 0; i < frames; i++) {
      robots.update(.1, homes, refs, blocked ? [{ x: 2, z: 0, r: 1.3 }] : [], false, id => collected.push(id))
    }
  }
  return { robots, tick, collected, first }
}

it('gives the player time, sends one robot and parks it again', () => {
  const { tick, collected, first } = setup()
  tick(110)
  expect(first.position.x).toBe(0)
  tick(20)
  expect(first.position.x).toBeGreaterThan(0)
  tick(60)
  expect(collected).toEqual(['cup'])
  expect(first.position.x).toBe(0)
})

it('turns back if the keeper picked it up first', () => {
  const { robots, tick, first, collected } = setup()
  tick(130)
  robots.scatter([], {})
  tick(60)
  expect(collected).toEqual([])
  expect(first.position.x).toBe(0)
})

it('leaves distant and obstructed scraps alone', () => {
  for (const trial of [setup(7), setup(3, true)]) {
    trial.tick(200)
    expect(trial.collected).toEqual([])
  }
})
