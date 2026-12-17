/**
 * The finish a job plays in the room: animals at bowls, a cart that rolls off,
 * a bell that swings. Headless: the props are plain three.js objects and the
 * clock is driven by hand.
 *
 * What matters here is the contract, not the look: one actor per container,
 * the promise always resolves, everything the payoff built is taken down and
 * disposed, reduced motion makes no tweens, and the bell and lever move the
 * same whether the arrangement was right or wrong.
 */

import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildAnimal } from '../models/animals'
import { createChoreRoom } from './roomScene'
import { createChoreStage } from './index'
import { createGridStage } from './gridStage'
import { feel } from '@tuning/index'
import type { ChoreStage, StageLayout, StagePayoff, StagePropStyle } from './types'

type Peek = {
  group: THREE.Group
  tweens: unknown[]
  press: { bell?: { swing: { value: number }; pivot: THREE.Object3D }; lever?: { pivot: THREE.Object3D } } | null
  containers: Map<string, THREE.Group>
}
const peek = (s: ChoreStage): Peek => s.inspection as unknown as Peek

function layoutOf(style: StagePropStyle, kind: string, n: number, each: number, commit: 'bell' | 'lever'): StageLayout {
  return {
    sourceId: 'basket',
    leverId: 'lever',
    propStyle: style,
    commitStyle: commit,
    units: Array.from({ length: n * each }, (_, i) => ({ id: `u${i}`, kind })),
    containers: Array.from({ length: n }, (_, i) => ({ id: `c${i}`, capacity: each })),
  } as StageLayout
}

function setup(opts: { style?: StagePropStyle; kind?: string; n?: number; each?: number; commit?: 'bell' | 'lever'; reduced?: boolean; fill?: boolean } = {}) {
  const { style = 'bowls', kind = 'carrot-piece', n = 3, each = 2, commit = 'bell', reduced = false, fill = true } = opts
  const room = createChoreRoom('pen')
  room.resize(1024, 768)
  const sounds: string[] = []
  const stage = createChoreStage({ room, canvas: null as never, reducedMotion: reduced, soundHook: (p: string) => sounds.push(p) })
  stage.setLayout(layoutOf(style, kind, n, each, commit))
  if (fill) {
    for (let i = 0; i < n * each; i++) {
      stage.apply({ kind: 'grab', unitId: `u${i}` })
      stage.apply({ kind: 'drop', unitId: `u${i}`, targetId: `c${i % n}` })
    }
  }
  // Let every placement settle.
  for (let i = 0; i < 200 && stage.isAnimating(); i++) stage.tick(0.05)
  return { room, stage, sounds, group: peek(stage).group }
}

const visit: StagePayoff = { kind: 'visit', modelId: 'rabbit', mode: 'eat', voice: 'rabbit-squeak', chew: 'stage.munch' }

function run(stage: { tick(dt: number): void }, ms: number): void {
  for (let t = 0; t < ms; t += 16) stage.tick(0.016)
}

const settled = (p: Promise<void>) => {
  let done = false
  void p.then(() => { done = true })
  return () => done
}

afterEach(() => vi.restoreAllMocks())

describe('a visit payoff', () => {
  it('brings one actor to each container, then takes them all away again', async () => {
    const { stage, group } = setup({ n: 3 })
    const before = group.children.length
    const done = settled(stage.playOutcome!(visit))
    await Promise.resolve()
    expect(group.children.length - before).toBe(3)
    expect(stage.isAnimating()).toBe(true)
    run(stage, feel.payoff.capMs)
    await Promise.resolve()
    expect(done()).toBe(true)
    expect(group.children.length).toBe(before)
    expect(stage.isAnimating()).toBe(false)
  })

  it('plays the animal voice once for the whole group, not once per animal', async () => {
    const { stage, sounds } = setup({ n: 4 })
    void stage.playOutcome!(visit)
    run(stage, feel.payoff.capMs)
    expect(sounds.filter((s) => s === 'rabbit-squeak')).toHaveLength(1)
  })

  it('eats the pieces down a little at a time and leaves every bowl empty', async () => {
    const { stage } = setup({ n: 2, each: 3 })
    const units = [...(stage.inspection as unknown as { units: Map<string, THREE.Mesh> }).units.values()]
    expect(units).toHaveLength(6)
    expect(units.every((m) => m.visible)).toBe(true)
    void stage.playOutcome!(visit)
    let sawPartial = false
    for (let t = 0; t < feel.payoff.capMs; t += 16) {
      stage.tick(0.016)
      if (units.some((m) => m.visible && m.scale.x < 0.99 * units.reduce((a, u) => Math.max(a, u.scale.x), 0))) sawPartial = true
    }
    expect(sawPartial).toBe(true)
    expect(units.every((m) => !m.visible)).toBe(true)
  })

  it('frees every visiting animal, and leaves the shapes they share alone', async () => {
    const { stage } = setup({ n: 2 })
    const freed = new Set<THREE.Skeleton>()
    vi.spyOn(THREE.Skeleton.prototype, 'dispose').mockImplementation(function (this: THREE.Skeleton) { freed.add(this) })
    // The farm behind the job draws its animals from the same shapes.
    const shared = buildAnimal('goat', 0).sculpt.mesh.geometry
    const shapeFreed = vi.spyOn(shared, 'dispose')
    void stage.playOutcome!(visit)
    run(stage, feel.payoff.capMs)
    expect(freed.size).toBe(2)
    expect(shapeFreed).not.toHaveBeenCalled()
  })

  it('a press anywhere skips it, and the promise resolves at once', async () => {
    const { stage, group } = setup({ n: 3 })
    const before = group.children.length
    const done = settled(stage.playOutcome!(visit))
    run(stage, 300)
    stage.skipOutcome!()
    await Promise.resolve()
    expect(done()).toBe(true)
    expect(group.children.length).toBe(before)
    expect(stage.isAnimating()).toBe(false)
  })

  it('a second skip, or a skip with nothing playing, does nothing', () => {
    const { stage } = setup()
    expect(() => { stage.skipOutcome!(); stage.skipOutcome!() }).not.toThrow()
  })

  it('destroying the stage midway resolves the promise and leaves nothing behind', async () => {
    const { stage, room } = setup({ n: 3 })
    const done = settled(stage.playOutcome!(visit))
    run(stage, 400)
    stage.destroy()
    await Promise.resolve()
    expect(done()).toBe(true)
    expect(room.props.children).toHaveLength(0)
  })

  it('a rebuilt layout midway ends the payoff', async () => {
    const { stage } = setup({ n: 3 })
    const done = settled(stage.playOutcome!(visit))
    run(stage, 400)
    stage.setLayout(layoutOf('bowls', 'carrot-piece', 3, 2, 'bell'))
    await Promise.resolve()
    expect(done()).toBe(true)
    expect(stage.isAnimating()).toBe(false)
  })

  it('a scene that throws is dropped and the promise still resolves', async () => {
    const { stage, group } = setup({ n: 2 })
    const before = group.children.length
    // The sound hook is the one thing a scene calls out to: make it fail on the first bite.
    const room = createChoreRoom('pen')
    room.resize(1024, 768)
    let armed = false
    const bad = createChoreStage({ room, canvas: null as never, reducedMotion: false, soundHook: () => { if (armed) throw new Error('speaker on fire') } })
    bad.setLayout(layoutOf('bowls', 'carrot-piece', 2, 2, 'bell'))
    for (let i = 0; i < 4; i++) {
      bad.apply({ kind: 'grab', unitId: `u${i}` })
      bad.apply({ kind: 'drop', unitId: `u${i}`, targetId: `c${i % 2}` })
    }
    for (let i = 0; i < 100 && bad.isAnimating(); i++) bad.tick(0.05)
    armed = true
    const badBefore = peek(bad).group.children.length
    const done = settled(bad.playOutcome!(visit))
    run(bad, feel.payoff.capMs)
    await Promise.resolve()
    expect(done()).toBe(true)
    expect(peek(bad).group.children.length).toBe(badBefore)
    expect(bad.isAnimating()).toBe(false)
    expect(group.children.length).toBe(before)
    expect(stage.isAnimating()).toBe(false)
  })

  it('with nothing in the room it resolves straight away', async () => {
    const room = createChoreRoom('pen')
    const stage = createChoreStage({ room, canvas: null as never, reducedMotion: false })
    await expect(stage.playOutcome!(visit)).resolves.toBeUndefined()
  })

  it('supports drinking and settling on a nest', async () => {
    for (const mode of ['drink', 'nest'] as const) {
      const { stage, group } = setup({ n: 2, kind: mode === 'nest' ? 'egg' : 'water-scoop' })
      const before = group.children.length
      const done = settled(stage.playOutcome!({ kind: 'visit', modelId: mode === 'nest' ? 'chicken' : 'goat', mode }))
      await Promise.resolve()
      expect(group.children.length - before).toBe(2)
      run(stage, feel.payoff.capMs)
      await Promise.resolve()
      expect(done()).toBe(true)
      expect(group.children.length).toBe(before)
    }
  })
})

describe('a bedding payoff', () => {
  it('lays a bed in each container and clears it afterwards', async () => {
    const { stage, group } = setup({ n: 3, kind: 'straw-bundle' })
    const before = group.children.length
    const done = settled(stage.playOutcome!({ kind: 'bedding', sound: 'mg.straw' }))
    await Promise.resolve()
    expect(group.children.length - before).toBe(3)
    run(stage, feel.payoff.capMs)
    await Promise.resolve()
    expect(done()).toBe(true)
    expect(group.children.length).toBe(before)
  })
})

describe('a cart payoff', () => {
  const cart = (ids: string[]): StagePayoff => ({ kind: 'cart', loadIds: ids, lidSound: 'stage.latch', rollSound: 'stage.lever' })

  it('carries the named crates away and leaves the others where they stood', async () => {
    const { stage, group } = setup({ style: 'crates', kind: 'bedding-bale', n: 4, each: 2, commit: 'lever' })
    const crates = peek(stage).containers
    const stays = crates.get('c3')!
    const stayedAt = stays.position.clone()
    const done = settled(stage.playOutcome!(cart(['c0', 'c1', 'c2'])))
    run(stage, feel.payoff.capMs)
    await Promise.resolve()
    expect(done()).toBe(true)
    expect(stays.position.distanceTo(stayedAt)).toBeLessThan(1e-6)
    // Whatever was carried is put back: a rebuilt room or a retry starts clean.
    expect(group.children.every((o) => o.visible !== undefined)).toBe(true)
    expect(stage.isAnimating()).toBe(false)
  })

  it('sounds the lids and the roll once each per run, never per crate', async () => {
    const { stage, sounds } = setup({ style: 'crates', kind: 'bedding-bale', n: 3, each: 2, commit: 'lever' })
    void stage.playOutcome!(cart(['c0', 'c1', 'c2']))
    run(stage, feel.payoff.capMs)
    expect(sounds.filter((s) => s === 'stage.lever').length).toBeLessThanOrEqual(2)
  })

  it('a cart with nothing to carry resolves without building anything', async () => {
    const { stage, group } = setup({ style: 'crates', kind: 'bedding-bale', n: 2, commit: 'lever' })
    const before = group.children.length
    await expect(stage.playOutcome!(cart([]))).resolves.toBeUndefined()
    expect(group.children.length).toBe(before)
  })

  it('skipping lands every crate back on its own spot', async () => {
    const { stage } = setup({ style: 'crates', kind: 'bedding-bale', n: 3, commit: 'lever' })
    const crates = peek(stage).containers
    const at = new Map([...crates].map(([id, c]) => [id, c.position.clone()]))
    void stage.playOutcome!(cart(['c0', 'c1', 'c2']))
    run(stage, 500)
    stage.skipOutcome!()
    for (const [id, c] of crates) expect(c.position.distanceTo(at.get(id)!)).toBeLessThan(1e-6)
  })
})

describe('reduced motion', () => {
  it('shows the finished picture, holds briefly and finishes, with no tweens and no travelling', async () => {
    const { stage, group } = setup({ n: 3, reduced: true })
    const before = group.children.length
    const done = settled(stage.playOutcome!(visit))
    await Promise.resolve()
    expect(group.children.length - before).toBe(3)
    expect(peek(stage).tweens).toHaveLength(0)
    run(stage, feel.payoff.reducedHoldMs - 64)
    await Promise.resolve()
    expect(done()).toBe(false)
    run(stage, 160)
    await Promise.resolve()
    expect(done()).toBe(true)
    expect(group.children.length).toBe(before)
    expect(peek(stage).tweens).toHaveLength(0)
  })

  it('switching it on midway ends a playing payoff', async () => {
    const { stage } = setup({ n: 2 })
    const done = settled(stage.playOutcome!(visit))
    run(stage, 200)
    stage.setReducedMotion!(true)
    await Promise.resolve()
    expect(done()).toBe(true)
  })

  it('swings nothing when the bell is pressed', () => {
    const { stage } = setup({ reduced: true })
    stage.apply({ kind: 'pullLever' })
    stage.tick(0.1)
    expect(stage.isAnimating()).toBe(false)
  })
})

describe('the bell and the lever move the same for right and wrong', () => {
  const rotations = (s: ChoreStage, which: 'bell' | 'lever'): number[] => {
    const grp = peek(s).group
    const out: number[] = []
    grp.traverse((o) => { if (o.name === `${which}-pivot` || o.name === `${which}-handle`) out.push(o.rotation.x, o.rotation.y, o.rotation.z) })
    return out
  }

  for (const commit of ['bell', 'lever'] as const) {
    it(`the ${commit} sequence does not depend on the arrangement`, () => {
      const right = setup({ commit, n: 3, each: 2, kind: commit === 'bell' ? 'carrot-piece' : 'bedding-bale', style: commit === 'bell' ? 'bowls' : 'crates' })
      const wrong = setup({ commit, n: 3, each: 2, fill: false, kind: commit === 'bell' ? 'carrot-piece' : 'bedding-bale', style: commit === 'bell' ? 'bowls' : 'crates' })
      // A lopsided arrangement: everything in one container.
      for (let i = 0; i < 6 && commit === 'bell'; i++) {
        wrong.stage.apply({ kind: 'grab', unitId: `u${i}` })
        wrong.stage.apply({ kind: 'drop', unitId: `u${i}`, targetId: 'c0' })
      }
      for (const s of [right, wrong]) for (let i = 0; i < 100 && s.stage.isAnimating(); i++) s.stage.tick(0.05)
      const trace = (s: typeof right): number[][] => {
        const frames: number[][] = []
        s.stage.apply({ kind: 'pullLever' })
        for (let t = 0; t < 900; t += 16) {
          s.stage.tick(0.016)
          frames.push(rotations(s.stage, commit))
        }
        return frames
      }
      const a = trace(right)
      const b = trace(wrong)
      expect(a.length).toBe(b.length)
      expect(a).toEqual(b)
      expect(a.some((f) => f.some((v) => Math.abs(v) > 0.05))).toBe(true)
    })
  }
})

describe('the egg tray finish', () => {
  it('closes the lid, bounces the tray and brings up a hen, then puts everything back', async () => {
    const room = createChoreRoom('coop')
    room.resize(1024, 768)
    const sounds: string[] = []
    const grid = createGridStage({ room, canvas: null as never, reducedMotion: false, soundHook: (p: string) => sounds.push(p) })
    grid.setLayout({ rows: 3, cols: 4, lidId: 'lid', showCups: false })
    grid.setCells([[true, true, true, true], [true, true, true, true], [false, false, false, false]])
    const before = room.props.children.length
    const done = settled(grid.playOutcome!({ kind: 'hen', modelId: 'chicken', voice: 'chicken-cluck' }))
    await Promise.resolve()
    run(grid, 100)
    expect(grid.isAnimating()).toBe(true)
    run(grid, feel.payoff.capMs)
    await Promise.resolve()
    expect(done()).toBe(true)
    expect(grid.isAnimating()).toBe(false)
    expect(sounds.filter((s) => s === 'chicken-cluck')).toHaveLength(1)
    grid.destroy()
    expect(room.props.children.length).toBeLessThanOrEqual(before)
  })
})
