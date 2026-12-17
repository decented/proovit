/**
 * The maths in the words (two independent reviews of the question text).
 *
 * Each block pins one fix: the question says the relationship the picture and
 * the debrief say, a number appears only if the sum needs it, and a count of
 * one or none reads like English (that is `count-agreement.test.ts`).
 */

import { describe, expect, it } from 'vitest'
import type { TaskIntent } from '@core/types'
import type { WorldSnapshot } from '@core/ports'
import { DeterministicTaskGenerator } from '@core/generator/generator'
import type { AuthoredTemplate } from '@core/generator/authoring'
import { templates } from '@content/templates'
import { animalRegistry } from '@content/animals'
import { currencies, isNote } from '@content/currencies'
import { wholesalerItems } from '@content/wholesaler'
import { audioTextFor, catalogue, t } from '@content/strings/index'
import { triangleEquation } from '@ui/minigames/shared/equation-bridge'

const generator = new DeterministicTaskGenerator(
  {
    templates,
    animals: animalRegistry,
    currencies: Object.fromEntries(currencies.map((c) => [c.code, c])),
    wholesaler: wholesalerItems,
    resolveString: (k: string): string => catalogue[k]?.text ?? k,
  },
  'maths-words',
)

const world: WorldSnapshot = {
  animals: animalRegistry.flatMap((def) =>
    def.defaultNames.slice(0, def.count).map((name) => ({ speciesId: def.speciesId, name })),
  ),
  unlockedSpecies: animalRegistry.map((d) => d.speciesId),
  supplies: {},
  currencyCode: 'GBP',
  locationId: null,
}

function intentFor(template: AuthoredTemplate): TaskIntent {
  const sel = template.atomSelectors[0]!
  const atomId = sel.endsWith('*') ? `${sel.slice(0, -1)}t1` : sel
  return {
    cueItemId: `${atomId}#story`, atomId, familyId: `fam.${atomId}`, promptForm: 'story',
    targetRepresentation: template.representationModes[0] ?? 'pictorial', stage: 'M1',
    purpose: 'new', schedulerReason: 'maths-words', selectionReasonCodes: [], predictedRecall: null,
    previousIntervalSeconds: null, contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
  } as TaskIntent
}

/** Every instance a template builds over the first seeds, with its rendered words. */
function built(id: string, seeds = 40): { vars: Record<string, number>; unknown: string; text: string; spoken: string }[] {
  const template = templates.find((x) => x.templateId === id)
  if (!template) throw new Error(`no template ${id}`)
  const out: { vars: Record<string, number>; unknown: string; text: string; spoken: string }[] = []
  for (let seed = 1; seed <= seeds; seed++) {
    const inst = generator.buildFromSeed(template, seed, intentFor(template), world)
    if (!inst) continue
    out.push({
      vars: inst.variables,
      unknown: inst.unknownSlot,
      text: t(inst.promptTextKey, inst.promptSlots),
      spoken: audioTextFor(inst.promptTextKey, inst.promptSlots),
    })
  }
  return out
}

const live = templates.filter((x) => x.status === 'live')

describe('fact triangles', () => {
  const triangles = live.filter((x) => x.minigameId === 'fact-triangle')

  it('never pose a times-one or divide-by-one triangle', () => {
    expect(triangles.length).toBe(8)
    for (const tpl of triangles) {
      for (const name of ['a', 'b']) {
        expect(tpl.variables.find((v) => v.name === name)!.min, `${tpl.templateId} ${name}`).toBeGreaterThanOrEqual(2)
      }
      for (const row of built(tpl.templateId)) {
        expect(row.vars.a, tpl.templateId).toBeGreaterThanOrEqual(2)
        expect(row.vars.b, tpl.templateId).toBeGreaterThanOrEqual(2)
      }
    }
  })

  it('say what the slates mean: groups of, and a number to find', () => {
    const product = built('fact-triangle-mult-eggs').find((r) => r.unknown === 'product')!
    expect(product.text).toBe(`The slates say ${product.vars.a} groups of ${product.vars.b}. What number goes on the top slate?`)
    const factorA = built('fact-triangle-mult-eggs').find((r) => r.unknown === 'a')!
    expect(factorA.text).toBe(`The top slate says ${factorA.vars.product}. That is ${factorA.vars.b} groups of what number?`)
    const factorB = built('fact-triangle-mult-eggs').find((r) => r.unknown === 'b')!
    expect(factorB.text).toBe(`The top slate says ${factorB.vars.product}. That is ${factorB.vars.a} groups of what number?`)
    const quotient = built('fact-triangle-div-water')[0]!
    expect(quotient.text).toBe(`The top slate says ${quotient.vars.product}. That is ${quotient.vars.b} groups of what number?`)
  })

  it('are debriefed as the same relationship the question asked', () => {
    for (const row of built('fact-triangle-mult-water', 80)) {
      const { a, b, product } = row.vars as { a: number; b: number; product: number }
      const unknown = row.unknown as 'a' | 'b' | 'product'
      const eq = triangleEquation(unknown, a, b, product)
      const told = audioTextFor(eq.equationKey, eq.equationSlots)
      if (unknown === 'product') {
        expect(row.text).toContain(`${a} groups of ${b}`)
        expect(told).toBe(`${a} groups of ${b} makes ${product}`)
      } else {
        // "The top slate says 42. That is 7 groups of what number?" and then
        // "42 shared between 7 makes 6 each": the 7 is the number of groups both times.
        const groups = unknown === 'a' ? b : a
        const each = unknown === 'a' ? a : b
        expect(row.text).toBe(`The top slate says ${product}. That is ${groups} groups of what number?`)
        expect(told).toBe(`${product} shared between ${groups} makes ${each} each`)
      }
    }
    for (const row of built('fact-triangle-div-eggs', 80)) {
      const { a, b, product } = row.vars as { a: number; b: number; product: number }
      const eq = triangleEquation('a', a, b, product)
      expect(row.text).toContain(`That is ${b} groups of what number?`)
      expect(audioTextFor(eq.equationKey, eq.equationSlots)).toBe(`${product} shared between ${b} makes ${a} each`)
    }
  })

  it('no longer say "bundles of straw triangle", "corner" or "split into"', () => {
    for (const key of Object.keys(catalogue).filter((k) => k.startsWith('tasks.factTriangle.'))) {
      expect(catalogue[key]!.text, key).not.toMatch(/triangle|corner|split into|\{items\}/)
    }
  })
})

describe('eggs per nest', () => {
  it('never says a hen laid several eggs', () => {
    for (const key of Object.keys(catalogue).filter((k) => k.startsWith('tasks.eggs.share.'))) {
      expect(catalogue[key]!.text, key).not.toMatch(/\blaid\b/)
    }
    const row = built('egg-share-nests').find((r) => r.unknown === 'total' && /Each of/.test(r.text))!
    expect(row.text).toBe(
      `Each of the ${row.vars.animalCount} nests has ${row.vars.amountEach} egg${row.vars.amountEach === 1 ? '' : 's'} in it. How many eggs is that altogether?`,
    )
  })
})

describe('numbers the sum does not need', () => {
  it('leaves the size of the herd out of the "left" questions', () => {
    for (const key of ['tasks.feeding.eaten.left', 'tasks.water.drunk.left']) {
      expect(catalogue[key]!.text, key).not.toContain('{herdSize}')
    }
    expect(catalogue['tasks.feeding.eaten.left']!.text).toBe(
      'The feed bin had {start} scoops. {taken} went out to the {animals} today. How many scoops are left?',
    )
  })

  it('says the feed to add is for the whole herd, now and later', () => {
    const row = built('feed-add-more').find((r) => !/^There is/.test(r.text))!
    expect(row.text).toMatch(/^The [a-z ]+ get \d+ [a-z ]+ now and \d+ more later\. Pick up enough for both feeds\.$/)
    expect(row.text).not.toMatch(/need|each|for later/)
  })

  it('says a store is shared between the pen, not used by each animal', () => {
    expect(catalogue['tasks.wholesaler.rate.total']!.text).toContain('bags a day between them')
    expect(catalogue['tasks.wholesaler.days.count']!.text).toContain('bags a day between them')
  })

  it('states who bedding is shared between', () => {
    const row = built('muck-share-bedding').find((r) => r.unknown === 'amountEach' && /^Share/.test(r.text))!
    expect(row.text).toMatch(
      new RegExp(`^Share ${row.vars.total} [a-z ]+ between the ${row.vars.animalCount} stalls so every stall gets the same\\.$`),
    )
  })
})

describe('the route with numbered posts', () => {
  it('counts posts, not paces, and asks for goes', () => {
    expect(catalogue['tasks.steppingStones.land.mucking']!.text).toBe(
      'The barrow route has numbered posts. Going {step} posts at a time, which post do you reach after {jumps} goes?',
    )
    expect(catalogue['tasks.steppingStones.jumps.mucking']!.text).toBe(
      'The gate is at post {target} on the barrow route. Going {step} posts at a time, how many goes get you there?',
    )
    for (const key of Object.keys(catalogue).filter((k) => k.includes('steppingStones.') && k.includes('mucking'))) {
      expect(catalogue[key]!.text, key).not.toMatch(/pace/)
    }
  })
})

describe('packs', () => {
  it('asks how many jugs are IN the crates', () => {
    expect(catalogue['tasks.packs.waterCrate.total']!.text).toContain('How many jugs in {packs} crates?')
  })
})

describe('tray-tens questions ask for what is scored', () => {
  const chores = [
    { slug: 'egg', trays: 'full trays', left: /left over/ },
    { slug: 'feed', trays: 'full bags', left: /left over/ },
    { slug: 'water', trays: 'full crates', left: /left over/ },
    { slug: 'muck', trays: 'full stacks', left: /left over/ },
  ]

  it.each(chores)('$slug: the tens question asks for the full groups, the ones question for the rest', ({ slug, trays, left }) => {
    const family = `${slug}Pack`
    const tens = catalogue[`tasks.trayTens.${family}.trays`]!.text
    const ones = catalogue[`tasks.trayTens.${family}.loose`]!.text
    expect(tens).toContain(`How many ${trays} is that?`)
    expect(tens).not.toMatch(left)
    expect(ones).toMatch(/How many will be left over\?/)
    expect(ones).not.toMatch(/full (trays|bags|crates|stacks)/)
    expect(tens).not.toEqual(ones)
  })

  it('the compare question asks how many are in the fuller one', () => {
    for (const [slug, noun, thing] of [['egg', 'eggs', 'fuller crate'], ['feed', 'scoops', 'bigger batch'], ['water', 'cups', 'fuller trough'], ['muck', 'bundles', 'bigger heap']] as const) {
      expect(catalogue[`tasks.trayTens.${slug}Compare.bigger`]!.text).toMatch(new RegExp(`How many ${noun} are in the ${thing}\\?$`))
    }
  })
})

describe('money', () => {
  it('keeps coin faces to £2 or less, and names £5 and £10 as notes (the labels themselves wait for the view)', () => {
    for (const tpl of live.filter((x) => x.moneySlots)) {
      for (const v of tpl.variables.filter((x) => /^denom(A|B|Value)$/.test(x.name))) {
        expect(v.max, `${tpl.templateId} ${v.name}`).toBeLessThanOrEqual(200)
      }
    }
    const gbp = currencies.find((c) => c.code === 'GBP')!
    expect([100, 200, 500, 1000].map((m) => isNote(gbp, m))).toEqual([false, false, true, true])
    expect(t('coins.tray.note', { value: '£5' })).toBe('A £5 note')
  })

  it('asks for the change, whatever was paid', () => {
    expect(t('shop.change.prompt', { price: '£1.25', paid: '£2.00' })).toBe('It costs £1.25. You paid £2.00. How much change should you get?')
    for (const id of ['money-change-back', 'purchase-check-change']) {
      for (const row of built(id)) expect(row.text).toMatch(/^It costs £[\d.]+\. You paid £[\d.]+\. How much change should you get\?$/)
    }
  })
})

describe('frames and drag-to-fill jobs', () => {
  const frames = live.filter((x) => x.templateId.startsWith('tens-frame-'))
  const fills = live.filter((x) => x.templateId.endsWith('-bonds') && x.minigameId === 'fill-to-capacity')

  it('a frame is 5, 10 or 20 big, unless ten is already in it', () => {
    expect(frames.length).toBe(4)
    for (const tpl of frames) {
      const rows = built(tpl.templateId, 120)
      expect(rows.length, tpl.templateId).toBeGreaterThan(20)
      for (const { vars } of rows) {
        expect([5, 10, 20].includes(vars.capacity!) || vars.have === 10, `${tpl.templateId} ${JSON.stringify(vars)}`).toBe(true)
      }
      for (const binding of tpl.curatedFallbacks) {
        expect([5, 10, 20].includes(binding.capacity!) || binding.have === 10, `${tpl.templateId} fallback`).toBe(true)
      }
    }
  })

  it('a bowl filled to 20 starts from 10 or more', () => {
    expect(fills.length).toBe(4)
    let twenties = 0
    for (const tpl of fills) {
      for (const { vars } of built(tpl.templateId, 120)) {
        if (vars.capacity === 20) {
          twenties++
          expect(vars.have, tpl.templateId).toBeGreaterThanOrEqual(10)
        }
      }
    }
    expect(twenties).toBeGreaterThan(0)
  })
})
