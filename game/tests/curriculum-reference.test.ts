// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { atoms } from '@content/atoms'
import { t } from '@content/strings'
import { curriculum } from '@content/strings/en-GB/curriculum'
import { isRetiredAtom } from '@core/curriculum/tableLadder'
import { lintCatalogue } from '@core/session/stringLint'
import { curriculumStatements } from '@app/shell/parent/curriculumMapping'
import { referencesForAtom, renderCurriculumReference, renderPracticeReference } from '@app/shell/parent/curriculumReference'

const years = (id: string) => referencesForAtom(id).map(r => r.year)
const sections = (id: string) => referencesForAtom(id).map(r => r.anchor)

describe('DfE curriculum references for grown-ups', () => {
  it('maps each registered, active item to a statement and ignores unsupported ids', () => {
    expect(lintCatalogue(curriculum)).toEqual([])
    const included = new Set<string>()
    for (const atom of atoms) {
      const refs = referencesForAtom(atom.id)
      if (isRetiredAtom(atom.id)) expect(refs).toEqual([])
      else expect(refs.length, atom.id).toBeGreaterThan(0)
      for (const ref of refs) {
        included.add(ref.objective)
        expect(t(ref.objective)).not.toMatch(/⟦|\{/)
        expect(t(ref.topic)).not.toMatch(/⟦|\{/)
        expect(new URL(ref.url).hostname).toBe('www.gov.uk')
        expect(new URL(ref.url).hash).toBe('#' + ref.anchor)
      }
    }
    expect(included).toEqual(new Set(curriculumStatements.map(ref => ref.objective)))
    for (const id of ['unknown', '__proto__', 'mult.fact.2x13', 'mult.fact.1x6', 'div.fact.6by6', 'fractions.of.third']) {
      expect(referencesForAtom(id)).toEqual([])
    }
  })

  it('distinguishes source years from introduction years and preserves division direction', () => {
    expect(years('mult.fact.2x3')).toEqual([2, 3, 4])
    expect(years('mult.fact.6x9')).toEqual([4])
    expect(years('div.fact.18by3')).toEqual([3, 4])
    expect(years('div.fact.18by6')).toEqual([4])
    expect(years('div.fact.40by5')).toEqual([2, 4])
    expect(years('sub.fact.100minus20')).toEqual([2])
    expect(years('bonds.to100.20plus80')).toEqual([2])
    expect(sections('place.partition.2digit')).toEqual(['number---number-and-place-value-1'])
    expect(sections('counting.compare.to10')).toEqual(['number---number-and-place-value'])
    expect(sections('money.change.give')).toEqual(['measurement-1', 'measurement-2'])
    expect(sections('money.notation.decimal')).toEqual(['number---fractions-including-decimals'])
    expect(sections('fractions.of.half')).toEqual(['number---fractions'])
    expect(sections('fractions.of.quarter')).toEqual(['number---fractions', 'number---fractions-1'])
    expect(sections('fractions.of.three-quarters')).toEqual(['number---fractions-1'])
  })

  it('marks indirect links such as remainders, decimal prices and methods as related practice', () => {
    for (const id of ['div.concept.remainder', 'money.notation.decimal', 'mult.concept.commutativity', 'strategy.mult.distribute']) {
      expect(referencesForAtom(id)[0]?.related).toBe(true)
    }
    expect(referencesForAtom('fractions.of.half')[0]?.related).toBe(false)
  })

  it('retains the selected-practice links and lists each objective once under its source year', () => {
    const focused = renderPracticeReference('bonds-20')
    expect([...focused.querySelectorAll('a')].map(a => a.hash)).toEqual([
      '#number---addition-and-subtraction', '#number---addition-and-subtraction-1',
    ])
    const index = renderCurriculumReference()
    expect(index.querySelectorAll('button')).toHaveLength(4)
    expect(index.querySelectorAll('li')).toHaveLength(curriculumStatements.length)
    expect(index.querySelectorAll('a[target=_blank][rel="noopener noreferrer"]')).toHaveLength(index.querySelectorAll('a').length)
    expect(index.textContent).toContain(t('parent.curriculum.mtc'))
    expect(index.textContent).toContain(t('parent.curriculum.guide'))
    expect(index.textContent).not.toContain('⟦')
  })

  it('exposes labelled disclosures and retains printed content when a year is closed', () => {
    const index = renderCurriculumReference('2')
    document.body.append(index)
    try {
      const toggle = index.querySelector('button')!
      expect(toggle.type).toBe('button')
      expect(toggle.textContent).toContain('Year 2')
      const group = document.getElementById(toggle.getAttribute('aria-controls')!)!
      expect(group.textContent).toContain(t('parent.curriculum.objective.quarters'))
      expect(group.textContent).not.toContain(t('parent.curriculum.objective.half'))
      expect(toggle.getAttribute('aria-expanded')).toBe('true')
      toggle.click()
      expect(toggle.getAttribute('aria-expanded')).toBe('false')
      expect(getComputedStyle(group).display).toBe('none')
      const copy = index.cloneNode(true) as HTMLElement
      expect(copy.querySelectorAll('li').length).toBeGreaterThan(0)
      expect(copy.querySelector('style')!.textContent).toContain('@media print')
      toggle.click()
      expect(getComputedStyle(group).display).not.toBe('none')
    } finally {
      index.remove()
    }
  })
})
