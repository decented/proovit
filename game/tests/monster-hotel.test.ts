// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { defaultPreferences } from '@app/shell/defaults'
import { t } from '@content/strings'
import { hotelStoryCount, monsterHotel as strings } from '@content/strings/en-GB/monster-hotel'
import { constructForAtom } from '@core/generator/constructs'
import { lintCatalogue } from '@core/session/stringLint'
import type { BenchContext, Relation } from '../src/worlds/contract'
import { monsterHotel } from '../src/worlds/monster-hotel'
import { tour } from '../src/worlds/monster-hotel/band'
import { missions, story, type Room } from '../src/worlds/monster-hotel/missions'
import { checkIn, cook, finish, measured, order, perform, seating } from '../src/worlds/monster-hotel/service'

const audio = { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() }
const prefs = { ...defaultPreferences(), muteAll: true, reducedMotion: true, highContrast: true }
const retreat = { completed: 0, visits: {} }
const examples: Record<Relation, string> = {
  count: 'counting.cardinality.to5', addition: 'add.fact.8plus10', subtraction: 'sub.fact.13minus4',
  'equal-groups': 'mult.fact.12x12', 'missing-part': 'bonds.to20.4plus16',
  'equal-sharing': 'div.fact.144by12', grouping: 'div.fact.144by12',
}

function context(room: Room, relation: Relation): BenchContext {
  const mission = monsterHotel.missions.find(m => m.id === room)!
  const maths = constructForAtom(examples[relation], 101, {
    division: relation === 'equal-sharing' ? 'sharing' : undefined,
  })!
  return {
    progress: retreat, audio, prefs, mission, relation, values: maths.variables,
    change: vi.fn(), answer: vi.fn(), saved: undefined,
  }
}

function press(el: HTMLElement, key: string) {
  const b = [...el.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') ?? b.textContent) === t(key))!
  expect(b, key).toBeTruthy()
  b.click()
}

describe('Monster Hotel service', () => {
  it('runs all seven mathematical relations and restores choices across the four rooms', () => {
    const served = new Set()
    for (const room of missions) {
      for (const relation of Object.keys(room.prompts) as Relation[]) {
        const ctx = context(room.id, relation)
        const { values, mission } = ctx
        const props = order(room.id, relation, values)
        const solution = finish(props)
        const maths = constructForAtom(examples[relation], 101, {
          division: relation === 'equal-sharing' ? 'sharing' : undefined,
        })!
        expect(measured(solution)).toBe(maths.canonicalAnswer)
        expect(finish(solution)).toEqual(solution)
        expect(perform(props, 1001)).toBe(props)
        const key = mission.prompts[relation]!
        expect(strings[key]!.text).not.toContain('{' + maths.unknownSlot + '}')
        expect(t(key, values)).not.toMatch(/⟦|\{/)
        expect(mission.actions?.[relation]).toBeTruthy()
        const b = monsterHotel.bench({ ...ctx, saved: [999, 1.2, Number.NaN] })
        b.solve()
        expect(b.el.textContent).toContain(t(story(room.id, 'note', 0)))
        expect(b.el.textContent).not.toMatch(/⟦|\{\w+\}/)
        expect(b.el.querySelector('.mh-motion')).toBeNull()
        expect(ctx.change).not.toHaveBeenCalled()
        expect(ctx.answer).not.toHaveBeenCalled()
        b.destroy()
        served.add(relation)
      }
    }
    expect(served.size).toBe(7)
  })

  it('lets guests choose a room, remembers that choice and acts out the matching outcome', () => {
    for (const wing of ['quiet', 'bouncy'] as const) {
      const ctx = context('reception', 'missing-part')
      const first = monsterHotel.bench(ctx)
      press(first.el, 'hotel.' + wing)
      press(first.el, 'hotel.checkIn')
      expect(ctx.change).toHaveBeenLastCalledWith([checkIn[wing], 4], 'keyboard')
      first.destroy()
      const b = monsterHotel.bench({ ...ctx, saved: [checkIn[wing], 4] })
      expect(b.el.textContent).toContain(t(`hotel.${wing}.reply`))
      press(b.el, 'hotel.checkIn')
      press(b.el, 'hotel.undo')
      expect(ctx.change).toHaveBeenLastCalledWith([checkIn[wing], 4], 'undo')
      press(b.el, 'hotel.reception.commit')
      expect(ctx.answer).toHaveBeenCalledWith(1)
      for (let i = 1; i < 16; i++) press(b.el, 'hotel.checkIn')
      press(b.el, 'hotel.reception.commit')
      expect(ctx.answer).toHaveBeenLastCalledWith(16)
      b.solve()
      expect(b.el.textContent).toContain(t(`hotel.${wing}.done`))
      expect(b.el.querySelector('.mh-hop') !== null).toBe(wing === 'bouncy')
      b.destroy()
    }
  })

  it('serves full rounds only, including after a part-filled pan is saved', () => {
    const ctx = context('breakfast', 'equal-sharing')
    const b = monsterHotel.bench({ ...ctx, saved: [cook.flip, cook.flip] })
    press(b.el, 'hotel.serve')
    press(b.el, 'hotel.breakfast.commit')
    expect(ctx.answer).not.toHaveBeenCalled()
    expect(ctx.change).not.toHaveBeenCalled()
    for (let i = 0; i < 12; i++) {
      press(b.el, 'hotel.batch')
      expect(b.el.textContent).toContain(t('hotel.panReady'))
      press(b.el, 'hotel.serve')
    }
    press(b.el, 'hotel.breakfast.commit')
    expect(ctx.answer).toHaveBeenCalledWith(12)
    expect(b.el.querySelectorAll('.mh-table svg').length).toBe(12)
    b.destroy()
  })

  it('uses the rail position to measure both a combined load and a delivery', () => {
    for (const [relation, amount, expected] of [['subtraction', 4, 9], ['addition', 18, 18]] as const) {
      const ctx = context('laundry', relation)
      const b = monsterHotel.bench(ctx)
      const rail = b.el.querySelector('input')!
      rail.value = String(amount)
      rail.dispatchEvent(new Event('input'))
      press(b.el, 'hotel.laundry.commit')
      expect(ctx.answer).toHaveBeenCalledWith(expected)
      press(b.el, 'hotel.undo')
      expect(rail.value).toBe('0')
      b.destroy()
    }
  })

  it('distinguishes adding balloons to every table from setting up another table', () => {
    for (const relation of ['grouping', 'equal-groups'] as const) {
      const ctx = context('ballroom', relation)
      const b = monsterHotel.bench(ctx)
      const adding = relation === 'grouping'
      for (let i = 0; i < 12; i++) press(b.el, adding ? 'hotel.arrange' : 'hotel.pump')
      if (adding) {
        expect(ctx.answer).not.toHaveBeenCalled()
        for (let i = 0; i < 12; i++) press(b.el, 'hotel.round')
        expect(b.el.querySelectorAll('.mh-full')).toHaveLength(12)
      }
      press(b.el, 'hotel.ballroom.commit')
      expect(ctx.answer).toHaveBeenCalledWith(adding ? 12 : 144)
      b.destroy()
    }
  })

  it('lets a keeper place tables, decorate them in any order, and resume a half-made party', () => {
    const ctx = { ...context('ballroom', 'grouping'), values: { total: 6, perGroup: 3, groups: 2 } }
    const first = monsterHotel.bench(ctx)
    press(first.el, 'hotel.arrange')
    press(first.el, 'hotel.arrange')
    first.el.querySelectorAll<HTMLButtonElement>('.mh-party button')[1]!.click()
    expect(ctx.change).toHaveBeenLastCalledWith([seating.open, seating.open, 2], 'keyboard')
    first.destroy()
    const b = monsterHotel.bench({ ...ctx, saved: [seating.open, seating.open, 2] })
    press(b.el, 'hotel.round')
    press(b.el, 'hotel.round')
    press(b.el, 'hotel.ballroom.commit')
    expect(ctx.answer).toHaveBeenCalledWith(null)
    expect(b.el.querySelectorAll('.mh-full')).toHaveLength(1)
    press(b.el, 'hotel.reset')
    expect(b.el.querySelectorAll('.mh-party button:not([hidden])')).toHaveLength(0)
    press(b.el, 'hotel.undo')
    press(b.el, 'hotel.round')
    press(b.el, 'hotel.ballroom.commit')
    expect(ctx.answer).toHaveBeenLastCalledWith(2)
    b.destroy()
    const old = monsterHotel.bench({ ...ctx, saved: [0, 0] })
    press(old.el, 'hotel.ballroom.commit')
    expect(ctx.answer).toHaveBeenCalledTimes(3)
    expect(ctx.answer).toHaveBeenLastCalledWith(2)
    old.destroy()
  })
})

describe('the hotel and the guestbook', () => {
  it('records a room choice only on a complete physical stay and retires just the oldest note', () => {
    const ctx = { ...context('reception', 'count'), values: { total: 2 } }
    const previous = { completed: 10, visits: { reception: 10 },
      network: { version: 1, room0: checkIn.bouncy, room9: checkIn.quiet } }
    const stay = { ...ctx, progress: previous, saved: [checkIn.bouncy, 1, 0], physical: true }
    const network = monsterHotel.advance!(stay)
    expect(network).toEqual({ version: 1, room9: checkIn.quiet, room10: checkIn.bouncy })
    expect(monsterHotel.advance!({ ...stay, physical: false })).toEqual({ version: 1, room9: checkIn.quiet })
    expect(monsterHotel.advance!({ ...stay, saved: [checkIn.bouncy, 1] })).toEqual({ version: 1, room9: checkIn.quiet })
    const scene = monsterHotel.scene({ prefs, audio, open: vi.fn(),
      progress: { completed: 11, visits: { reception: 11 }, lastMission: 'reception', network: structuredClone(network) } })
    expect(scene.textContent).toContain(t('hotel.book.bouncy'))
    press(scene, 'hotel.book.next')
    expect(scene.textContent).toContain(t('hotel.book.quiet'))
    press(scene, 'hotel.book.next')
    expect(scene.querySelector('.mh-room-note')).toBeNull()
  })

  it('keeps each guest’s four services connected in any order and adds performers to the roof', () => {
    const partial = { completed: 6, visits: { breakfast: 4, reception: 1, ballroom: 1 } }
    const open = vi.fn()
    const start = monsterHotel.scene({ prefs, audio, progress: partial, open })
    expect(tour(partial).ready).toBe(0)
    start.querySelector<HTMLButtonElement>('.mh-tickets button')!.click()
    expect(open).toHaveBeenCalledWith('laundry')
    const bench = monsterHotel.bench({ ...context('laundry', 'count'), progress: partial })
    expect(bench.el.querySelector('.mh-visitor')!.textContent).toContain('Bongo')
    bench.solve()
    expect(bench.el.querySelector('.mh-visitor')!.textContent).toContain('Bongo can play on the roof now!')
    bench.destroy()
    const stages = new Set<string>()
    for (let n = 1; n <= 4; n++) {
      const progress = { completed: n * 3 + 4, visits: { breakfast: 4, laundry: n, ballroom: n, reception: n } }
      const scene = monsterHotel.scene({ prefs, audio, progress, open })
      expect(tour(progress).ready).toBe(n)
      const stage = scene.querySelector('.mh-concert')!
      const quiet = stage.innerHTML
      press(scene, 'hotel.roof.show')
      expect(stage.innerHTML).not.toBe(quiet)
      expect(stage.classList.contains('mh-motion')).toBe(false)
      expect(scene.textContent).toContain(t('hotel.roof.' + n))
      stages.add(stage.innerHTML)
    }
    expect(stages.size).toBe(4)
  })

  it('retains four distinct collections of discoveries across repeated visits', () => {
    expect(lintCatalogue(strings)).toEqual([])
    const open = vi.fn()
    const visits = Object.fromEntries(missions.map(m => [m.id, hotelStoryCount + 2]))
    const scene = monsterHotel.scene({ prefs, audio, open, progress: { completed: 48, visits, lastMission: 'ballroom' } })
    expect(scene.querySelector('.mh-motion')).toBeNull()
    for (const button of scene.querySelectorAll<HTMLButtonElement>('.mh-door')) button.click()
    expect(open.mock.calls.map(a => a[0])).toEqual(missions.map(m => m.id))
    const letters = new Set<string>()
    for (let i = 0; i < 4 * hotelStoryCount; i++) {
      letters.add(scene.querySelector('.mh-letter')!.textContent!)
      press(scene, 'hotel.book.next')
    }
    expect(letters.size).toBe(40)
    for (const { id } of missions) {
      const displays = Array.from({ length: 11 }, (_, i) => monsterHotel.postcard(0, false, { [id]: i }))
      expect(new Set(displays).size).toBe(11)
    }
  })

  it('does not reveal unvisited stories or other rooms’ notes', () => {
    const scene = monsterHotel.scene({ prefs, audio, open: vi.fn(), progress: { completed: 1, visits: { laundry: 1 } } })
    expect(scene.querySelector('.mh-letter')!.textContent).toContain(t('hotel.laundry.note.0'))
    expect(scene.querySelector('.mh-nav')).toBeNull()
  })
})
