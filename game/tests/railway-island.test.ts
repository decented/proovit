// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultPreferences } from '@app/accessibility/prefs'
import { t } from '@content/strings'
import { railwayIsland as strings } from '@content/strings/en-GB/railway-island'
import { lintCatalogue } from '@core/session/stringLint'
import type { BenchContext, Relation, Workbench } from '../src/worlds/contract'
import { railwayIsland } from '../src/worlds/railway-island'
import { amount, complete, controls, operate, prepare } from '../src/worlds/railway-island/operations'
import { stations, type Station } from '../src/worlds/railway-island/missions'

const audio = { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() }
const prefs = { ...defaultPreferences(), muteAll: true, reducedMotion: true }
const progress = { completed: 0, visits: {} }

const mounted: Workbench[] = []
afterEach(() => { for (const bench of mounted.splice(0)) bench.destroy() })

function cab(station: Station, relation: Relation, values: Record<string, number>, saved?: readonly number[]) {
  const mission = railwayIsland.missions.find(m => m.id === station)!
  const ctx = { mission, relation, values, prefs, audio, progress, saved, answer: vi.fn(), change: vi.fn() } satisfies BenchContext
  const view = railwayIsland.bench(ctx)
  mounted.push(view)
  document.body.append(view.el)
  const get = (id: string) => view.el.querySelector<HTMLButtonElement>('[data-control="' + id + '"]')!
  const press = (...ids: string[]) => ids.forEach(id => get(id).click())
  return { ...view, ...ctx, press, get }
}

describe('Railway Island', () => {
  it('makes station choices and earlier deliveries visible without requiring motion', () => {
    expect(lintCatalogue(strings)).toEqual([])
    const open = vi.fn()
    const initial = railwayIsland.postcard(0, false, {})
    for (const id of stations) {
      expect(railwayIsland.postcard(1, false, { [id]: 1 })).not.toEqual(initial)
    }
    const scene = railwayIsland.scene({ progress: { completed: 1, visits: { cliff: 1 } }, prefs, audio, open })
    expect(scene.querySelector('animateMotion')).toBeNull()
    for (const id of stations) {
      const stop = scene.querySelector<HTMLButtonElement>('[data-station="' + id + '"]')!
      expect(stop.getAttribute('aria-label')).toContain(t('railway.' + id + '.name'))
      stop.click()
      expect(open).toHaveBeenLastCalledWith(id)
    }
    const live = { completed: 2, visits: { harbour: 1, signal: 1 } }
    const route = (lastMission: string) => railwayIsland.scene({
      progress: { ...live, lastMission }, audio, prefs: { ...prefs, reducedMotion: false }, open,
    }).querySelector('animateMotion')!.getAttribute('path')
    expect(route('harbour')).not.toEqual(route('signal'))
  })

  it('lets a new keeper mark actual objects at every stop and use keyboard, tap and undo', () => {
    for (const id of stations) {
      const board = cab(id, 'count', { total: 5 })
      expect(board.el.querySelectorAll('.ri-slot')).toHaveLength(5)
      expect(board.el.querySelector('.ri-readout')?.textContent).toBe('Checked 0')
      board.get('rack-3').dispatchEvent(new MouseEvent('click', { detail: 1 }))
      expect(board.change).toHaveBeenLastCalledWith([3], 'tapToPlace')
      board.press('rack-3')
      expect(board.change).toHaveBeenCalledOnce()
      board.press('next', 'undo')
      expect(board.change).toHaveBeenLastCalledWith([3], 'undo')
      board.press('next', 'next', 'next', 'next', 'send')
      expect(board.answer).not.toHaveBeenCalled()
      board.press(id, 'send')
      expect(board.change.mock.calls.at(-1)![1]).toBe('keyboard')
      expect(board.answer).toHaveBeenCalledWith(5)
    }
  })

  it('keeps existing mail separate from parcels the player added, even out of order', () => {
    const board = cab('harbour', 'missing-part', { capacity: 10, have: 7, missing: 3 })
    expect(board.el.querySelectorAll('.ri-empty')).toHaveLength(3)
    board.press('rack-1', 'rack-9', 'rack-7', 'cliff', 'send')
    expect(board.answer).not.toHaveBeenCalled()
    board.press('harbour', 'send')
    expect(board.answer).toHaveBeenCalledWith(2)
    board.press('next', 'send')
    expect(board.answer).toHaveBeenLastCalledWith(3)
  })

  it('counts both deliveries in addition and reports what stays behind for subtraction, down to zero', () => {
    for (const id of ['harbour', 'viaduct'] as const) {
      const board = cab(id, 'addition', { a: 18, b: 2, total: 20 })
      board.press(id, 'next', 'next', 'send')
      expect(board.answer).toHaveBeenCalledWith(20)
    }
    for (const id of ['cliff', 'signal'] as const) {
      const board = cab(id, 'subtraction', { start: 3, taken: 3, left: 0 })
      board.press(id, 'rack-1', 'send', 'next', 'next', 'send')
      expect(board.answer.mock.calls).toEqual([[2], [0]])
    }
  })

  it('distinguishes equal shares from merely clearing the platform', () => {
    const board = cab('cliff', 'equal-sharing', { total: 6, groups: 3, perGroup: 2 })
    board.press('cliff', 'each', 'car-0', 'car-1', 'car-0', 'send')
    expect(board.answer).toHaveBeenCalledWith(null)
    board.press('undo', 'car-2', 'send')
    expect(board.answer).toHaveBeenLastCalledWith(2)
    expect(board.get('car-2').textContent).toContain('C · 2')
  })

  it('requires a full wagon on the right track and restores prior trips, cargo and undo', () => {
    const values = { total: 12, perGroup: 4, groups: 3 }
    const first = cab('viaduct', 'grouping', values)
    first.press('signal', 'fill', 'trip')
    expect(first.change).toHaveBeenCalledTimes(2)
    first.press('viaduct', 'trip', 'load', 'trip')
    expect(first.el.querySelector('.ri-readout')!.textContent).toBe('At the yard 7 · Loaded 1 of 4 · Trips 1')
    const moves = structuredClone(first.change.mock.calls.at(-1)![0])
    first.destroy()
    const resumed = cab('viaduct', 'grouping', values, moves)
    expect(resumed.change).not.toHaveBeenCalled()
    expect(resumed.get('viaduct').getAttribute('aria-pressed')).toBe('true')
    resumed.press('undo')
    expect(resumed.el.querySelector('.ri-readout')!.textContent).toBe('At the yard 8 · Loaded 0 of 4 · Trips 1')
    resumed.press('fill', 'trip', 'fill', 'trip', 'send')
    expect(resumed.answer).toHaveBeenCalledWith(3)
  })

  it('completes typed or demonstrated runs without manufacturing any manual moves', () => {
    const board = cab('signal', 'equal-groups', { groups: 12, perGroup: 12, total: 144 })
    expect(board.el.querySelectorAll('.ri-bank circle')).toHaveLength(144)
    board.solve()
    board.solve()
    board.press('row-0', 'viaduct')
    expect(board.el.querySelectorAll('.ri-bank[aria-pressed=true]')).toHaveLength(12)
    expect(board.get('signal').getAttribute('aria-pressed')).toBe('true')
    expect(board.el.querySelector('.ri-readout')!.textContent).toBe('Lamps on 144')
    expect(board.el.querySelector('animateMotion')).toBeNull()
    expect(board.answer).not.toHaveBeenCalled()
    expect(board.change).not.toHaveBeenCalled()
  })

  it('keeps grouping, sharing and equal groups distinct for every pair through the twelve times table', () => {
    for (let groups = 2; groups <= 12; groups++) for (let perGroup = 2; perGroup <= 12; perGroup++) {
      const total = groups * perGroup
      const values = { total, perGroup, groups }
      const start = prepare('viaduct', 'grouping', values)
      let trips = operate(start, controls.upper)
      let lighting = prepare('signal', 'equal-groups', values)
      let passengers = prepare('cliff', 'equal-sharing', values)
      for (let i = 0; i < groups; i++) {
        trips = operate(operate(trips, controls.fill), controls.trip)
        lighting = operate(lighting, i)
      }
      for (let i = 0; i < perGroup; i++) passengers = operate(passengers, controls.each)
      expect(amount(trips.load)).toBe(groups)
      expect(trips.load).toEqual(complete(start, values).load)
      expect(amount(lighting.load)).toBe(total)
      expect(amount(passengers.load)).toBe(perGroup)
    }
  })
})
