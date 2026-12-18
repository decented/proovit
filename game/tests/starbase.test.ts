// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { defaultPreferences } from '@app/accessibility/prefs'
import { t } from '@content/strings/index'
import { starbase as labels } from '@content/strings/en-GB/starbase'
import { lintCatalogue } from '@core/session/stringLint'
import type { BenchContext, Relation } from '../src/worlds/contract'
import { starbase } from '../src/worlds/starbase'
import { control, createDevice, finish, measured, move, type Device } from '../src/worlds/starbase/device'

const mission = (id: string) => starbase.missions.find(m => m.id === id)!

function context(id: string, relation: Relation, values: Record<string, number>, saved?: number[]) {
  return {
    mission: mission(id), relation, values, saved,
    progress: { completed: 0, visits: {} },
    prefs: { ...defaultPreferences(), reducedMotion: true, muteAll: true },
    audio: { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() },
    change: vi.fn(), answer: vi.fn(),
  } satisfies BenchContext
}

function station(ctx: BenchContext) {
  const board = starbase.bench(ctx)
  const all = (selector: string) => [...board.el.querySelectorAll<HTMLButtonElement>(selector)]
  const press = (selector: string, index = 0) => all(selector)[index]!.click()
  return { ...board, all, press }
}

const examples: Record<Relation, [Record<string, number>, string]> = {
  'equal-groups': [{ groups: 3, perGroup: 4, total: 12 }, 'total'],
  'equal-sharing': [{ groups: 3, perGroup: 4, total: 12 }, 'perGroup'],
  grouping: [{ groups: 3, perGroup: 4, total: 12 }, 'groups'],
  count: [{ total: 8 }, 'total'],
  'missing-part': [{ have: 4, capacity: 10, missing: 6 }, 'missing'],
  addition: [{ a: 1, b: 4, total: 5 }, 'total'],
  subtraction: [{ start: 8, taken: 1, left: 7 }, 'left'],
}

describe('Dawn Valley', () => {
  it('has speakable prompts and hints with known quantities only', () => {
    expect(lintCatalogue(labels)).toEqual([])
    for (const { prompts, hints } of starbase.missions) {
      for (const relation of Object.keys(prompts) as Relation[]) {
        const [values, unknown] = examples[relation]
        for (const key of [prompts[relation]!, hints![relation]!]) {
          const text = t(key)
          expect(text).not.toMatch(/\d|⟦/)
          expect(text).not.toContain('{' + unknown + '}')
          for (const name of Object.keys(values)) {
            if (name !== unknown) expect(text).toContain('{' + name + '}')
          }
          expect(t(key, values)).not.toMatch(/{|1 (steps|panels|cells)\b/)
        }
      }
    }
  })

  it('reflects the actual jobs chosen, even with the same number of completions', () => {
    const open = vi.fn()
    const ctx = context('launch', 'count', { total: 3 })
    const pad = starbase.scene({ ...ctx, open, progress: { completed: 2, visits: { launch: 2 } } })
    const depot = starbase.scene({ ...ctx, open, progress: { completed: 2, visits: { rover: 2 } } })
    expect(pad.querySelector('[data-upgrade=satellite]')).not.toBeNull()
    expect(depot.querySelector('[data-upgrade=satellite]')).toBeNull()
    expect(depot.querySelector('[data-upgrade=route]')).not.toBeNull()
    expect(pad.querySelector('animateTransform')).toBeNull()
    const ids = [...pad.querySelectorAll('[id]'), ...depot.querySelectorAll('[id]')].map(el => el.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const button of pad.querySelectorAll('button')) button.click()
    expect(open.mock.calls.map(([id]) => id)).toEqual(starbase.missions.map(m => m.id))
  })

  it('models all table facts with switches, fair shares, or a sequence of full loads', () => {
    for (let groups = 2; groups <= 12; groups++) {
      for (let perGroup = 2; perGroup <= 12; perGroup++) {
        const total = groups * perGroup
        function start(id: string, relation: Relation): Device {
          return createDevice({ mission: mission(id), relation, values: { groups, perGroup, total } })
        }
        let field = start('array', 'equal-groups')
        let rover = start('rover', 'grouping')
        let domes = start('habitat', 'equal-sharing')
        for (let i = 0; i < groups; i++) {
          field = move(field, i)
          expect(move(field, i)).toBe(field)
          expect(move(rover, control.drive)).toBe(rover)
          rover = move(move(rover, control.fill), control.drive)
        }
        for (let i = 0; i < perGroup; i++) domes = move(domes, control.round)
        expect([measured(field), measured(domes), measured(rover)]).toEqual([total, perGroup, groups])
        for (const state of [field, rover, domes]) expect(finish(state)).toEqual(state)
      }
    }
  })

  it('counts each visible item once and keeps the exact positions and undo on reload', () => {
    for (const { id } of starbase.missions) {
      const ctx = context(id, 'count', { total: 7 })
      const rack = station(ctx)
      expect(rack.all('.sb-slot')).toHaveLength(7)
      expect(rack.all('.sb-empty')).toHaveLength(0)
      rack.press('.sb-slot', 4)
      rack.press('.sb-slot', 4)
      rack.press('.sb-slot', 1)
      expect(ctx.change.mock.calls).toEqual([[[4], 'keyboard'], [[4, 1], 'keyboard']])
      rack.destroy()
      const saved = context(id, 'count', { total: 7 }, [4, 1])
      const resume = station(saved)
      expect(resume.all('.sb-lit')).toEqual([resume.all('.sb-slot')[1], resume.all('.sb-slot')[4]])
      resume.press('.sb-undo')
      expect(saved.change).toHaveBeenCalledWith([4], 'undo')
      resume.press('.sb-commit')
      expect(saved.answer).toHaveBeenCalledWith(1)
      resume.destroy()
    }
  })

  it('returns no per-dome amount for an unequal distribution and can undo one whole round', () => {
    const ctx = context('habitat', 'equal-sharing', { groups: 3, perGroup: 2, total: 6 })
    const dome = station(ctx)
    dome.press('.sb-valve', 1)
    dome.press('.sb-commit')
    expect(ctx.answer).toHaveBeenLastCalledWith(null)
    dome.press('.sb-undo')
    dome.press('.sb-action')
    dome.press('.sb-action')
    dome.press('.sb-undo')
    expect(ctx.change).toHaveBeenLastCalledWith([control.round], 'undo')
    dome.press('.sb-action')
    dome.press('.sb-commit')
    expect(ctx.answer).toHaveBeenLastCalledWith(2)
    dome.destroy()
  })

  it('resumes a partially loaded rover and refuses to count a trip until full', () => {
    const ctx = context('rover', 'grouping', { total: 8, groups: 2, perGroup: 4 }, [1, 2, 0])
    const depot = station(ctx)
    depot.press('.sb-action', 2)
    expect(ctx.change).not.toHaveBeenCalled()
    depot.press('.sb-action', 1)
    depot.press('.sb-action', 2)
    depot.press('.sb-commit')
    expect(ctx.answer).toHaveBeenCalledWith(2)
    depot.destroy()
    depot.press('.sb-undo')
    expect(ctx.change).toHaveBeenCalledTimes(2)
  })

  it('moves the machine gauges with actual pieces and reverses them on undo', () => {
    for (const [id, relation, selector, active, before, after] of [
      ['launch', 'missing-part', '.sb-action', '.sb-tank', 4 / 10, 5 / 10],
      ['launch', 'subtraction', '.sb-action', '.sb-tank', 1, 7 / 8],
      ['array', 'addition', '.sb-bank', '.sb-light-panel', 0, 1 / 5],
      ['array', 'equal-groups', '.sb-bank', '.sb-supply', 0, 1 / 3],
      ['habitat', 'equal-sharing', '.sb-valve', '.sb-sprouts', 0, 1 / 12],
      ['rover', 'grouping', '.sb-action', '.sb-load-line', 0, 1 / 4],
    ] as const) {
      const ctx = context(id, relation, examples[relation][0])
      const panel = station(ctx)
      const art = panel.el.querySelector<HTMLElement>('.sb-machine')!
      const level = () => Number(art.style.getPropertyValue('--sb-level'))
      expect(art.querySelector(active)).not.toBeNull()
      expect(art.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true')
      expect(art.textContent!.trim()).toBe('')
      expect(level()).toBeCloseTo(before)
      panel.press(selector)
      expect(level()).toBeCloseTo(after)
      panel.press('.sb-undo')
      expect(level()).toBeCloseTo(before)
      expect(ctx.answer).not.toHaveBeenCalled()
      panel.destroy()
    }
  })

  it('carries the physical load through drive, undo and reload without exposing the number of trips', () => {
    const ctx = context('rover', 'grouping', { total: 144, groups: 12, perGroup: 12 }, [0, 0])
    const depot = station(ctx)
    const aboard = () => depot.all('.sb-machine .sb-boulder').length
    expect(aboard()).toBe(2)
    depot.press('.sb-action', 1)
    expect(aboard()).toBe(12)
    depot.press('.sb-action', 2)
    expect(aboard()).toBe(0)
    depot.press('.sb-undo')
    expect(aboard()).toBe(12)
    depot.destroy()
    const resumed = station({ ...ctx, saved: [0, 0, control.fill] })
    expect(resumed.all('.sb-machine .sb-boulder')).toHaveLength(12)
    expect(resumed.all('.sb-number').at(-1)!.textContent).toBe('0')
    expect(resumed.el.classList.contains('sb-motion')).toBe(false)
    resumed.destroy()
  })

  it('respects reduced motion from the device as well as the profile', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }))
    try {
      const ctx = context('rover', 'grouping', examples.grouping[0])
      const prefs = { ...ctx.prefs, lowStressMode: false, reducedMotion: false }
      const colony = starbase.scene({ ...ctx, prefs, open: vi.fn() })
      expect(colony.querySelector('animateTransform')).toBeNull()
      const rover = station({ ...ctx, prefs })
      expect(rover.el.classList.contains('sb-motion')).toBe(false)
      rover.press('.sb-action', 1)
      expect(rover.all('.sb-boulder')).toHaveLength(4)
      rover.destroy()
    } finally { vi.unstubAllGlobals() }
  })

  it('resolves all direct entries without generating spurious physical moves', () => {
    for (const { id, prompts } of starbase.missions) {
      for (const relation of Object.keys(prompts) as Relation[]) {
        const [values, unknown] = examples[relation]
        const ctx = context(id, relation, values, [0, 1])
        const board = station(ctx)
        board.solve()
        board.press('.sb-commit')
        board.press('.sb-undo')
        expect(ctx.change).not.toHaveBeenCalled()
        expect(ctx.answer).not.toHaveBeenCalled()
        const selector = relation === 'equal-sharing' ? '.sb-dome' : '.sb-number'
        expect(board.all(selector).at(-1)!.textContent).toBe(String(values[unknown]))
        expect(board.all('button').every(button => button.getAttribute('aria-disabled') === 'true')).toBe(true)
        board.destroy()
      }
    }
  })
})
