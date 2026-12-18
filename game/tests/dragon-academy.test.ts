// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { defaultPreferences } from '@app/shell/defaults'
import { dragonAcademy as strings } from '@content/strings/en-GB/dragon-academy'
import { t } from '@content/strings'
import { constructForAtom } from '@core/generator/constructs'
import { lintCatalogue } from '@core/session/stringLint'
import { dragonAcademy } from '../src/worlds/dragon-academy'
import type { BenchContext, Relation } from '../src/worlds/contract'
import { missions } from '../src/worlds/dragon-academy/missions'
import { onRing, restore, spell, thread } from '../src/worlds/dragon-academy/spell'

const audio = { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() }
const progress = { completed: 6, visits: { hatchery: 0, alchemy: 1, roost: 2, grove: 3 } }
const prefs = { ...defaultPreferences(), reducedMotion: true, highContrast: true, muteAll: true }
const examples: Record<Relation, string> = {
  count: 'counting.cardinality.to10', 'missing-part': 'bonds.to20.6plus14',
  addition: 'add.fact.9plus10', subtraction: 'sub.fact.17minus9', 'equal-groups': 'mult.fact.12x12',
  grouping: 'div.concept.grouping', 'equal-sharing': 'div.concept.sharing',
}

describe('Dragon Academy', () => {
  it('makes every hatch and transformation visible in its own part of the sanctuary', () => {
    const open = vi.fn()
    const scene = dragonAcademy.scene({ audio, progress, prefs, open })
    expect(scene.querySelector('.da-living')).toBeNull()
    expect(scene.querySelectorAll('.da-member span')).toHaveLength(4)
    expect([...scene.querySelectorAll('.da-member span')].map(p => p.textContent))
      .toEqual(['In the egg', 'Hatched', 'New wings', 'Flying'])
    for (const spot of scene.querySelectorAll('button')) spot.click()
    expect(open.mock.calls.map(a => a[0])).toEqual(missions.map(m => m.id))
    expect(lintCatalogue(strings)).toEqual([])
    expect(dragonAcademy.postcard(6, true, progress.visits)).toContain('da-living')
  })

  for (const mission of missions) {
    for (const relation of Object.keys(mission.prompts) as Relation[]) {
      it(`${mission.id} plays ${relation}, saves the choices and accepts only actual measured values`, () => {
        const multiples = relation === 'grouping' || relation === 'equal-sharing'
        const maths = constructForAtom(examples[relation], 7, multiples
          ? { variables: { groups: 12, perGroup: 12, total: 144 } } : {})!
        expect(maths.constructId).toBe(relation)
        const values = maths.variables
        const movement = spell(mission.id, relation, values)
        expect(movement.measure(movement.solution)).toBe(maths.canonicalAnswer)
        expect(restore(movement, [-2, 123, 99]).actions).toEqual([])
        const change = vi.fn(), answer = vi.fn()
        const ctx: BenchContext = { audio, prefs, mission, relation, progress, change, answer, values, saved: undefined }
        const first = dragonAcademy.bench(ctx)
        const tap = (el: HTMLElement, index: number) => {
          const control = el.querySelector<HTMLButtonElement>(movement.ring
            ? `[data-thread="${movement.solution[index]}"]`
            : '.da-vial[aria-disabled=false],.da-tools .da-action:not(:first-child):not(.da-commit)')
          expect(control).toBeTruthy()
          expect(control!.getAttribute('aria-disabled')).toBe('false')
          control!.click()
        }
        tap(first.el, 0)
        expect(change.mock.calls[0]![1]).toBe('keyboard')
        const saved = change.mock.calls[0]![0]
        first.el.querySelector<HTMLButtonElement>('.da-tools button')!.click()
        expect(change.mock.calls[1]).toEqual([[], 'undo'])
        first.destroy()
        const resumed = dragonAcademy.bench({ ...ctx, saved })
        const prompt = ctx.mission.prompts[relation]!
        expect(t(prompt, values)).not.toMatch(/⟦|\{/)
        expect(strings[prompt]?.text).not.toContain('{' + maths.unknownSlot + '}')
        for (let i = 1; i < movement.solution.length; i++) tap(resumed.el, i)
        resumed.el.querySelector<HTMLButtonElement>('.da-commit')!.click()
        expect(answer).toHaveBeenCalledWith(maths.canonicalAnswer)
        resumed.solve()
        expect(resumed.el.querySelector('.da-reveal')?.textContent).toContain(t('dragon.' + mission.id + '.friend'))
        expect(resumed.el.textContent).not.toMatch(/⟦|\{\w+\}/)
        resumed.destroy()
      })
    }
  }

  it('seals only complete rings, keeps a half-made ring on resume, and replays legacy flowers', () => {
    const values = { perGroup: 5, total: 10, groups: 2 }
    const rule = spell('grove', 'grouping', values)
    const saved = restore(rule, [0, thread.three, thread.three, thread.seal])
    expect(rule.measure(saved.actions)).toBe(1)
    expect(onRing(saved.actions)).toBe(3)
    const answer = vi.fn(), change = vi.fn()
    const b = dragonAcademy.bench({ audio, prefs, mission: missions[3], relation: 'grouping',
      progress, values, saved: saved.actions, change, answer })
    const press = (n: number) => b.el.querySelector<HTMLButtonElement>(`[data-thread="${n}"]`)!.click()
    press(thread.three)
    press(thread.seal)
    b.el.querySelector<HTMLButtonElement>('.da-commit')!.click()
    expect(change).not.toHaveBeenCalled()
    expect(answer).not.toHaveBeenCalled()
    press(thread.one)
    press(thread.one)
    press(thread.seal)
    b.el.querySelector<HTMLButtonElement>('.da-commit')!.click()
    expect(answer).toHaveBeenCalledWith(2)
    b.solve()
    expect(b.el.textContent).toContain('wreath of 2 flowers')
    b.destroy()
    for (let size = 2; size <= 12; size++) {
      const ring = spell('grove', 'grouping', { total: size * 5, perGroup: size })
      expect(restore(ring, ring.solution)).toEqual({ actions: ring.solution, left: [] })
      expect(restore(ring, [0, 0, 0, 0, 0]).actions).toEqual(ring.solution)
    }
  })

  it('keeps a separate illustrated journal for each companion, including new places after flight', () => {
    const scene = dragonAcademy.scene({ audio, prefs, open: vi.fn(),
      progress: { completed: 7, visits: { roost: 7 }, lastMission: 'roost' } })
    const pages = new Set<string>()
    const art = new Set<string>()
    expect(scene.textContent).toContain('Northern lights')
    for (let i = 0; i < 8; i++) {
      pages.add(scene.querySelector('.da-page-text p')!.textContent!)
      art.add(scene.querySelector('.da-page-art')!.innerHTML)
      scene.querySelector<HTMLButtonElement>('.da-page-turn button')!.click()
    }
    expect(pages.size).toBe(8)
    expect(art.size).toBe(8)
    scene.querySelector<HTMLButtonElement>('.da-member')!.click()
    expect(scene.querySelector('.da-page-text')!.textContent).toContain('Cinder')
    expect(scene.querySelector<HTMLElement>('.da-page-turn')!.hidden).toBe(true)
    expect(scene.textContent).not.toContain('Northern lights')
  })

  it('saves actual flowers on the matching page and leaves typed or unfinished work out of the journal', () => {
    const previous = { completed: 1, visits: { grove: 1 }, network: { version: 1, wreath1: 3 } }
    const job = { mission: missions[3], progress: previous, relation: 'grouping' as const,
      values: { total: 20, perGroup: 4, groups: 5 }, saved: [0, 0, 0, 0, 0], physical: true }
    const network = dragonAcademy.advance!(job)
    expect(network).toEqual({ version: 1, wreath1: 3, wreath2: 5 })
    expect(dragonAcademy.advance!({ ...job, physical: false })).toEqual(previous.network)
    expect(dragonAcademy.advance!({ ...job, saved: [0, 1, 1] })).toEqual(previous.network)
    expect(dragonAcademy.advance!({ ...job, relation: 'equal-groups', saved: [4, 1, 0, 3, 2] })).toEqual(network)
    const scene = dragonAcademy.scene({ audio, prefs, open: vi.fn(), progress: {
      completed: 2, visits: { grove: 2 }, lastMission: 'grove', network: structuredClone(network),
    } })
    expect(scene.textContent).toContain('wreath of 5 flowers')
    scene.querySelector<HTMLButtonElement>('.da-page-turn button')!.click()
    expect(scene.textContent).toContain('wreath of 3 flowers')
    scene.querySelector<HTMLButtonElement>('.da-member')!.click()
    expect(scene.textContent).not.toContain('wreath of')
  })

  it('allows choosing embers out of order without counting any twice', () => {
    const change = vi.fn(), answer = vi.fn()
    const b = dragonAcademy.bench({
      audio, prefs, mission: missions[0], relation: 'missing-part', progress, change, answer,
      values: { capacity: 10, have: 7, missing: 3 }, saved: [9, 9, 100],
    })
    const buttons = b.el.querySelectorAll<HTMLButtonElement>('.da-unit')
    buttons[8]!.click()
    buttons[8]!.click()
    buttons[2]!.click()
    b.el.querySelector<HTMLButtonElement>('.da-commit')!.click()
    expect(change.mock.calls).toEqual([[[9, 8], 'keyboard']])
    expect(answer).toHaveBeenCalledWith(2)
    b.solve()
    expect(b.el.querySelectorAll('.da-unit.da-selected')).toHaveLength(3)
    b.destroy()
  })
})
