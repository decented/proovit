// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { defaultPreferences } from '@app/accessibility/prefs'
import { t } from '@content/strings/index'
import { dinosaurExpedition as labels } from '@content/strings/en-GB/dinosaur-expedition'
import { lintCatalogue } from '@core/session/stringLint'
import type { BenchContext, Relation } from '../src/worlds/contract'
import { dinosaurExpedition as world } from '../src/worlds/dinosaur-expedition'
import { accepts, complete, plan, position, read } from '../src/worlds/dinosaur-expedition/fieldwork'

const examples: Record<Relation, [Record<string, number>, string]> = {
  count: [{ total: 7 }, 'total'],
  addition: [{ a: 1, b: 4, total: 5 }, 'total'],
  subtraction: [{ start: 8, taken: 3, left: 5 }, 'left'],
  'missing-part': [{ have: 5, capacity: 10, missing: 5 }, 'missing'],
  'equal-groups': [{ groups: 3, perGroup: 4, total: 12 }, 'total'],
  'equal-sharing': [{ groups: 3, perGroup: 4, total: 12 }, 'perGroup'],
  grouping: [{ groups: 3, perGroup: 4, total: 12 }, 'groups'],
}

const mission = (id: string) => world.missions.find(m => m.id === id)!

function context(id: string, relation: Relation, saved?: number[]) {
  return {
    mission: mission(id), relation, values: examples[relation][0], saved,
    progress: { completed: 0, visits: {} },
    prefs: { ...defaultPreferences(), reducedMotion: true, muteAll: true },
    audio: { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() },
    change: vi.fn(), answer: vi.fn(),
  } satisfies BenchContext
}

function board(ctx: BenchContext) {
  const view = world.bench(ctx)
  function press(selector: string, i = 0) { view.el.querySelectorAll<HTMLButtonElement>(selector)[i]!.click() }
  return { ...view, press }
}

describe('Fern Valley', () => {
  it('uses only given quantities for prompts and hints, including the singular', () => {
    expect(lintCatalogue(labels)).toEqual([])
    for (const { prompts, hints, actions } of world.missions) {
      for (const relation of Object.keys(prompts) as Relation[]) {
        const [values, unknown] = examples[relation]
        expect(actions?.[relation]).toBeTruthy()
        for (const key of [prompts[relation]!, hints![relation]!]) {
          expect(t(key)).not.toMatch(/\d|⟦/)
          expect(t(key)).not.toContain('{' + unknown + '}')
          for (const role of Object.keys(values)) {
            if (role !== unknown) expect(t(key)).toContain('{' + role + '}')
          }
          expect(t(key, values)).not.toMatch(/{|1 (fossils|tiles|bones|sets)\b/)
        }
      }
    }
  })

  it('keeps the finds for the sites actually visited and opens their field notes', () => {
    const open = vi.fn()
    const old = context('dig', 'count')
    const visits = { dig: 2, trail: 1, skeleton: 0, gallery: 0 }
    const map = world.scene({ ...old, open, progress: { completed: 3, visits } })
    const finds = map.querySelectorAll<HTMLButtonElement>('.dx-find')
    expect(finds).toHaveLength(3)
    finds[1]!.click()
    expect(map.querySelector('.dx-note')!.textContent).toContain(t('dino.note.skin'))
    finds[2]!.click()
    expect(map.querySelector('.dx-note')!.textContent).toContain(t('dino.note.print'))
    expect(map.querySelectorAll('[aria-expanded=true]')).toHaveLength(1)
    expect(map.querySelector('animateTransform')).toBeNull()
    map.querySelectorAll<HTMLButtonElement>('.dx-pin')[2]!.click()
    expect(open).toHaveBeenCalledWith('skeleton')
    const full = world.scene({ ...old, open, progress: { completed: 15, visits: { dig: 8, trail: 3, skeleton: 2, gallery: 2 } } })
    expect(full.querySelectorAll('.dx-find')).toHaveLength(8)
  })

  it('accounts for every bone and tray in all table facts', () => {
    for (let groups = 2; groups <= 12; groups++) {
      for (let perGroup = 2; perGroup <= 12; perGroup++) {
        const total = groups * perGroup
        const values = { groups, perGroup, total }
        for (const [id, relation, target] of [
          ['skeleton', 'equal-groups', total], ['skeleton', 'grouping', groups],
          ['gallery', 'equal-sharing', perGroup], ['gallery', 'grouping', groups],
        ] as const) {
          const work = plan({ mission: mission(id), relation, values })
          const choices: number[] = []
          for (const step of complete(work, [])) {
            expect(accepts(work, choices, step)).toBe(true)
            choices.push(step)
          }
          expect(read(work, choices)).toBe(target)
          expect(accepts(work, choices, 0)).toBe(false)
        }
      }
    }
  })

  it('preserves the exact dig locations and can unpack on a fresh mount', () => {
    const ctx = context('dig', 'subtraction', [6, 6, -1, 12, 1])
    const site = board(ctx)
    expect(site.el.querySelectorAll('.dx-packed')).toHaveLength(2)
    site.press('.dx-tools:last-child > button')
    expect(ctx.change).toHaveBeenLastCalledWith([6], 'undo')
    site.press('.dx-stone', 5)
    site.press('.dx-stone', 2)
    site.press('.dx-commit')
    expect(ctx.change).toHaveBeenLastCalledWith([6, 5, 2], 'keyboard')
    expect(ctx.answer).toHaveBeenCalledWith(5)
    site.destroy()
    site.press('.dx-stone', 3)
    expect(ctx.change).toHaveBeenCalledTimes(3)
  })

  it('shows each print, previews the tape and checkpoints a sweep as one move', () => {
    const ctx = context('trail', 'missing-part')
    const path = board(ctx)
    expect(path.el.querySelectorAll('.dx-tile .dx-piece')).toHaveLength(10)
    const input = path.el.querySelector('input')!
    for (const length of [6, 8, 10]) {
      input.value = String(length)
      input.dispatchEvent(new Event('input'))
      expect(path.el.querySelectorAll('.dx-measured')).toHaveLength(length)
    }
    expect(ctx.change).not.toHaveBeenCalled()
    input.dispatchEvent(new Event('change'))
    expect(ctx.change).toHaveBeenCalledWith([10], 'drag')
    path.press('.dx-commit')
    expect(ctx.answer).toHaveBeenCalledWith(5)
    path.destroy()
  })

  it('fits only matching bones and restores the unfinished skeleton', () => {
    const ctx = context('skeleton', 'equal-groups')
    const mount = board(ctx)
    mount.press('.dx-shape', 0)
    expect(ctx.change).not.toHaveBeenCalled()
    expect(mount.el.querySelector('.dx-hint')!.textContent).toContain(t('dino.skeleton.other'))
    mount.press('.dx-shape', 1)
    mount.press('.dx-shape', 2)
    expect(ctx.change).toHaveBeenLastCalledWith([1, 2], 'keyboard')
    mount.destroy()
    const resume = board({ ...ctx, saved: [1, 2] })
    expect(resume.el.querySelectorAll('.dx-fitted')).toHaveLength(2)
    resume.press('.dx-shape', 0)
    resume.press('.dx-commit')
    expect(ctx.answer).toHaveBeenCalledWith(12)
    resume.destroy()
  })

  it('moves real casts from stock to displays without giving away the number of trays', () => {
    for (const relation of ['grouping', 'equal-sharing'] as const) {
      const ctx = context('gallery', relation)
      const hall = board(ctx)
      const sharing = relation === 'equal-sharing'
      expect(hall.el.querySelectorAll('.dx-display')).toHaveLength(sharing ? 3 : 0)
      for (let i = 1; i <= (sharing ? 4 : 3); i++) {
        hall.press('.dx-tool')
        const displayed = hall.el.querySelectorAll('.dx-display svg').length
        expect(displayed).toBe(i * (sharing ? 3 : 4))
        expect(displayed + hall.el.querySelectorAll('.dx-stock svg').length).toBe(12)
      }
      hall.press('.dx-commit')
      expect(ctx.answer).toHaveBeenCalledWith(sharing ? 4 : 3)
      hall.destroy()
    }
  })

  it('sorts preserved parts and traces of activity with a factual clue and no duplicate drawings', () => {
    const ctx = context('lab', 'addition')
    const tent = board(ctx)
    expect(tent.el.querySelectorAll('.dx-piece')).toHaveLength(5)
    expect(tent.el.querySelectorAll('.dx-case-shelf .dx-piece')).toHaveLength(1)
    tent.press('.dx-case', 1)
    expect(tent.el.querySelector('.dx-lab-clue')!.textContent).toBe(t('dino.lab.note.tooth'))
    expect(ctx.change).not.toHaveBeenCalled()
    expect(ctx.answer).not.toHaveBeenCalled()
    tent.press('.dx-case', 0)
    tent.press('.dx-case', 1)
    tent.press('.dx-tools:last-child > button')
    expect(ctx.change).toHaveBeenLastCalledWith([0], 'undo')
    tent.destroy()
    const resumed = board({ ...ctx, saved: [0] })
    expect(resumed.el.querySelector('.dx-under-lens')!.getAttribute('aria-label')).toBe(t('dino.find.print'))
    for (const choice of [1, 1, 0]) resumed.press('.dx-case', choice)
    expect(resumed.el.querySelectorAll('.dx-case-shelf .dx-piece')).toHaveLength(5)
    expect(resumed.el.querySelectorAll('.dx-samples .dx-piece')).toHaveLength(0)
    resumed.press('.dx-commit')
    expect(ctx.answer).toHaveBeenCalledWith(5)
    resumed.destroy()
  })

  it('keeps earned plates across visits and leaves pre-labelled, partial and typed work out of the guide', () => {
    const ctx = context('lab', 'addition')
    const saved = [0, 1, 1, 0]
    const advance = world.advance!
    expect(advance({ ...ctx, saved })).toEqual({})
    for (const partial of [[], [0, 1], [1, 1, 0, 0], [0, 1, 1, 0, 1]]) {
      expect(advance({ ...ctx, saved: partial, physical: true })).toEqual({})
    }
    const first = advance({ ...ctx, saved, physical: true })
    expect(first).toEqual({ identified: 15 })
    const progress = { completed: 1, visits: { lab: 1 }, network: first }
    const next = { ...context('lab', 'count'), progress, values: { total: 2 } }
    const tent = board(next)
    expect(tent.el.querySelector('.dx-under-lens')!.getAttribute('aria-label')).toBe(t('dino.find.burrow'))
    tent.destroy()
    const network = advance({ ...next, saved: [1, 0], physical: true })
    const guide = world.scene({ ...next, progress: { ...progress, network }, open: vi.fn() })
    expect(guide.querySelectorAll('.dx-entry')).toHaveLength(6)
    expect(guide.querySelector('.dx-leaf')!.textContent).toContain(t('dino.lab.note.leaf'))
    expect(guide.querySelector('.dx-leaf')!.textContent).not.toContain(t('dino.lab.note.burrow'))
    expect(advance({ ...context('dig', 'count'), progress: { ...progress, network }, physical: true })).toEqual(network)
  })

  it('measures from the actual start, handles a sweep as one move and restores both sliding marks', () => {
    const ctx = context('survey', 'missing-part')
    const work = plan(ctx)
    if (work.kind !== 'survey') throw new Error('Expected a drawing')
    const shifted = [position(work.start - 1, work.length), position(work.start - 1, work.end - 1)]
    const ruler = board({ ...ctx, saved: shifted })
    expect(ruler.el.querySelectorAll('.dx-unit')).toHaveLength(10)
    expect(ruler.el.querySelectorAll('.dx-striped')).toHaveLength(5)
    expect(ruler.el.querySelector('.dx-amount')!.textContent).toBe('5')
    ruler.press('.dx-commit')
    expect(ctx.answer).not.toHaveBeenCalled()
    expect(ruler.el.querySelector('.dx-lab-clue')!.textContent).toBe(t('dino.survey.squareRight'))
    expect(world.advance!({ ...ctx, physical: true, saved: shifted })).toEqual({})
    const square = ruler.el.querySelector('input')!
    for (let n = 2; n <= work.start; n++) {
      square.value = String(n)
      square.dispatchEvent(new Event('input'))
    }
    expect(ctx.change).not.toHaveBeenCalled()
    square.dispatchEvent(new Event('change'))
    const next = [...shifted, position(work.start, work.end - 1)]
    expect(ctx.change).toHaveBeenLastCalledWith(next, 'drag')
    ruler.destroy()
    const restored = board({ ...ctx, saved: next })
    restored.press('.dx-shift', 3)
    const saved = [...next, position(work.start, work.end)]
    expect(ctx.change).toHaveBeenLastCalledWith(saved, 'keyboard')
    restored.press('.dx-commit')
    expect(ctx.answer).toHaveBeenCalledWith(5)
    const network = world.advance!({ ...ctx, physical: true, saved })
    expect(network).toEqual({ span: 10, shaded: 5 })
    const page = world.scene({ ...ctx, open: vi.fn(), progress: { ...ctx.progress, network } })
    expect(page.querySelector('.dx-study')!.textContent).toContain(t('dino.survey.section', { amount: 5 }))
    expect(page.querySelectorAll('.dx-study .dx-unit')).toHaveLength(10)
    restored.destroy()
  })

  it('can label and measure every small collection and every missing part up to twenty', () => {
    for (let total = 1; total <= 20; total++) {
      for (let known = 0; known <= total; known++) {
        const configurations = [
          { id: 'lab', relation: 'addition', values: { a: known, b: total - known, total }, target: total },
          { id: 'survey', relation: 'missing-part', values: { have: known, capacity: total, missing: total - known }, target: total - known },
        ] as const
        for (const { id, relation, values, target } of configurations) {
          const progress = { completed: known, visits: { [id]: known } }
          const work = plan({ mission: mission(id), relation, values, progress })
          const saved: number[] = []
          for (const choice of complete(work, [])) {
            expect(accepts(work, saved, choice)).toBe(true)
            saved.push(choice)
          }
          expect(read(work, saved)).toBe(target)
          for (const corrupt of [NaN, -1, 1.5, 1000]) expect(accepts(work, saved, corrupt)).toBe(false)
        }
      }
    }
  })

  it('shows the outcome after any typed answer without recording physical work', () => {
    for (const { id, prompts } of world.missions) {
      for (const relation of Object.keys(prompts) as Relation[]) {
        const ctx = context(id, relation, [0, 2, 1, 4])
        const site = board(ctx)
        site.solve()
        expect(site.el.querySelector('.dx-amount')!.textContent).toBe(String(ctx.values[examples[relation][1]]))
        site.press('.dx-commit')
        expect(ctx.answer).not.toHaveBeenCalled()
        expect(ctx.change).not.toHaveBeenCalled()
        site.destroy()
      }
    }
  })
})
