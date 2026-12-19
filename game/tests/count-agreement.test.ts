/**
 * A count of one or none must read like English.
 *
 * "1 full trays", "1 holes have", "the 1 sheep" and "0 are already in" are
 * what a plain `{count} {noun}` string says when the count lands on 1 or 0.
 * The first block tests `agree()` on its own; the second renders every live
 * template's prompt (text and spoken) with each count slot forced to 1, and
 * to 0 where its range and constraints allow, in a new farm (one animal of a
 * kind) and a grown one, and rejects the broken forms.
 */

import { describe, expect, it } from 'vitest'
import type { TaskIntent } from '@core/types'
import type { WorldSnapshot } from '@core/ports'
import { DeterministicTaskGenerator } from '@core/generator/generator'
import type { AuthoredTemplate } from '@core/generator/authoring'
import { templates } from '@content/templates'
import { animalRegistry } from '@content/animals'
import { currencies } from '@content/currencies'
import { wholesalerItems } from '@content/wholesaler'
import { agree, audioTextFor, catalogue, t } from '@content/strings/index'

describe('agree()', () => {
  it.each([
    ['Here are 1 scoops of feed.', 'Here is 1 scoop of feed.'],
    ['There are 1 block, with 1 in each row.', 'There is 1 block, with 1 in each row.'],
    ['Give one piece to each of the 1 groups.', 'Give one piece to the group.'],
    ['Put them in 1 equal rows.', 'Put them in 1 equal row.'],
    ['1 full trays and 4 loose eggs', '1 full tray and 4 loose eggs'],
    ['3 full trays and 1 loose eggs are boxed up', '3 full trays and 1 loose egg are boxed up'],
    ['The feeder has 10 holes. 1 holes have feed.', 'The feeder has 10 holes. 1 hole has feed.'],
    ['The nest box takes 12 eggs. 1 are already in.', 'The nest box takes 12 eggs. 1 is already in.'],
    ['1 have gone into the bowls.', '1 has gone into the bowls.'],
    ['1 groups of 3 makes 3', '1 group of 3 makes 3'],
    ['How many jugs on 1 crates?', 'How many jugs on 1 crate?'],
    ['1 boxes and 1 bunches', '1 box and 1 bunch'],
    ['1 rolls and 1 halves', '1 roll and 1 half'],
    ['11 rolls and 21 halves', '11 rolls and 21 halves'],
    ['after 1 goes', 'after 1 go'],
    ['Share them between the 1 sheep.', 'Share them between the sheep.'],
    ['The 1 goats need 3 scoops each.', 'The goat needs 3 scoops each.'],
    ['Each of the 1 nests has 2 eggs.', 'The nest has 2 eggs.'],
    ['Fill 21 crates with 11 eggs.', 'Fill 21 crates with 11 eggs.'],
    ['A £1 coins pile and £0.01 coins', 'A £1 coins pile and £0.01 coins'],
    ['1.5 scoops', '1.5 scoops'],
  ])('%s', (before, after) => expect(agree(before)).toBe(after))

  it.each([
    ['The nest box takes 10 eggs. 0 are already in. How many more?', "The nest box takes 10 eggs. It's empty. How many more?"],
    ['The rack takes 12 bundles. 0 are already up. How many more?', "The rack takes 12 bundles. It's empty. How many more?"],
    ['4 full trays and 0 loose eggs are boxed up', '4 full trays and no loose eggs are boxed up'],
    ['0 full trays and 4 loose eggs', 'No full trays and 4 loose eggs'],
    ['The bin held 20 scoops. 0 have gone into the bowls.', 'The bin held 20 scoops. None have gone into the bowls.'],
    ['The feeder has 10 holes. 0 holes have feed.', 'The feeder has 10 holes. No holes have feed.'],
    ['The floor had 12 poos. 0 are already scooped up.', 'The floor had 12 poos. None are already scooped up.'],
    ['10 eggs and 20 trays', '10 eggs and 20 trays'],
  ])('zero: %s', (before, after) => expect(agree(before)).toBe(after))

  it.each<[string, Record<string, string | number>, string]>([
    ['minigame.measure.inVessel', { n: 1, pieces: 'scoops of feed', container: 'bucket' }, '1 scoop of feed in the bucket'],
    ['minigame.measure.inVessel', { n: 1, pieces: 'jugs of water', container: 'pail' }, '1 jug of water in the pail'],
    ['minigame.measure.inVessel', { n: 1, pieces: 'handfuls of grain', container: 'bowl' }, '1 handful of grain in the bowl'],
    ['minigame.measure.inSource', { n: 1, pieces: 'scoops of feed' }, '1 scoop of feed still to tip in'],
    ['minigame.basketPlanner.basketCount', { n: 1, containers: 'buckets' }, '1 bucket'],
    ['minigame.order.requirement', { total: 1, pieces: 'bundles of straw' }, '1 bundle of straw needed'],
    ['minigame.working.tally', { groups: 1, total: 3 }, '1 group · 3 altogether'],
    ['minigame.grouping.done', { groups: 1, size: 3 }, '1 full crate of 3.'],
    ['minigame.array.done', { rows: 1, cols: 4, total: 4 }, '1 row of 4 — 4 altogether.'],
    ['minigame.trayTens.given.pack', { trays: 1, loose: 1 }, '1 full tray and 1 loose'],
    ['minigame.trayTens.given.pack', { trays: 3, loose: 0 }, '3 full trays and 0 loose'],
    ['minigame.muckClearing.trips.value', { n: 1 }, '1 trip'],
    ['shell.lobby.stars', { stars: 1 }, '1 star'],
    ['shell.lobby.animals', { count: 1 }, '1 animal'],
    ['feedback.mc.nearly-there-fact.prompt', { a: 1, b: 5 }, 'What is 1 lot of 5?'],
    ['parent.evening.minutes', { minutes: 1 }, '1 minute'],
    ['tasks.tensFrame.eggBox.missing', { capacity: 10, have: 1 }, 'The nest box takes 10 eggs. 1 egg is already in. How many more will fill it?'],
    ['tasks.tensFrame.strawRack.missing', { capacity: 10, have: 0 }, "The straw rack takes 10 bundles. It's empty. How many more will fill it?"],
    ['tasks.brooder.feeder.missing', { capacity: 10, have: 1 }, 'The chick feeder has 10 holes. 1 hole has feed. How many more to fill all 10?'],
    ['tasks.mucking.poos.left', { total: 12, scooped: 1 }, 'The floor had 12 poos on it. 1 poo is scooped up so far. How many are still on the floor?'],
    ['tasks.mucking.poos.left', { total: 12, scooped: 0 }, 'The floor had 12 poos on it. No poos are scooped up so far. How many are still on the floor?'],
    ['tasks.feeding.topup.missing', { capacity: 12, start: 1 }, 'The bin held 12 scoops this morning. 1 scoop has gone into the bowls. How many are still to scoop out?'],
    ['tasks.feeding.topup.missing', { capacity: 12, start: 0 }, 'The bin held 12 scoops this morning. No scoops have gone into the bowls. How many are still to scoop out?'],
    ['tasks.eggs.basket.missing', { capacity: 10, have: 0 }, "The egg rack holds 10 eggs. It's empty. Add what it needs to fill it."],
  ])('%s %j', (key, slots, said) => expect(t(key, slots)).toContain(said))

  it('keeps "0 minutes" and other plain zeros as they are', () => {
    expect(agree('About 0 minutes this week')).toBe('About 0 minutes this week')
    expect(agree('You have 0 coins in the wallet')).toBe('You have 0 coins in the wallet')
  })

  it('is applied by t() and by the spoken text', () => {
    expect(t('minigame.trayTens.trays', { n: 1 })).toBe('1 full tray')
    expect(audioTextFor('minigame.bridge.groupsOf', { groups: 1, size: 3 })).toBe('1 group of 3')
  })
})

// ---------------------------------------------------------------------------
// Every template, every count forced to 1 or 0
// ---------------------------------------------------------------------------

function worldWith(counts: Record<string, number>): WorldSnapshot {
  const animals = animalRegistry.flatMap((def) =>
    Array.from({ length: counts[def.speciesId] ?? 0 }, (_, i) => ({
      speciesId: def.speciesId,
      name: def.defaultNames[i] ?? `${def.speciesId}${i}`,
    })),
  )
  return {
    animals,
    unlockedSpecies: animalRegistry.map((d) => d.speciesId),
    supplies: {},
    currencyCode: 'GBP',
    locationId: null,
  }
}

const farms: Record<string, WorldSnapshot> = {
  'a new farm': worldWith({ goat: 1, chicken: 1, rabbit: 1, 'guinea-pig': 1, sheep: 1, donkey: 1, duck: 1 }),
  'a grown farm': worldWith(Object.fromEntries(animalRegistry.map((d) => [d.speciesId, d.count]))),
}

const generator = new DeterministicTaskGenerator(
  {
    templates,
    animals: animalRegistry,
    currencies: Object.fromEntries(currencies.map((c) => [c.code, c])),
    wholesaler: wholesalerItems,
    resolveString: (k: string): string => catalogue[k]?.text ?? k,
  },
  'count-agreement',
)

function intentFor(template: AuthoredTemplate): TaskIntent {
  const sel = template.atomSelectors[0]!
  const atomId = sel.endsWith('*') ? `${sel.slice(0, -1)}t1` : sel
  return {
    cueItemId: `${atomId}#story`, atomId, familyId: `fam.${atomId}`, promptForm: 'story',
    targetRepresentation: template.representationModes[0] ?? 'pictorial', stage: 'M1',
    purpose: 'new', schedulerReason: 'count-agreement', selectionReasonCodes: [], predictedRecall: null,
    previousIntervalSeconds: null, contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
  } as TaskIntent
}

/** Words that really do end in s when there is one of them. */
const SINGULAR_S = /^(?:\w*(?:ss|us|is)|has|was|its|this|glass|grass|bus|cross|dress)$/
const BROKEN: readonly [string, RegExp][] = [
  ['"1 nouns"', /(?<![£\d.,:])\b1 (?:(?:full|loose|more|farm|other|extra|new|left) )?([a-z]+s)\b/g],
  ['"1 are/have/were"', /(?<![£\d.,:])\b1 (?:are|have|were)\b/g],
  ['"the 1 ..."', /\bthe 1 /gi],
  ['"0 nouns"', /(?<![£\d.,:])\b0 (?:(?:full|loose|more|farm|other|extra|new) )?[a-z]+s\b/g],
  ['"0 are/have"', /(?<![£\d.,:])\b0 (?:are|have|were)\b/g],
  ['a raw slot', /\{[a-zA-Z0-9]+\}|⟦/g],
]

function broken(text: string): string[] {
  const found: string[] = []
  for (const [label, re] of BROKEN) {
    for (const m of text.matchAll(re)) {
      if (label === '"1 nouns"' && SINGULAR_S.test(m[1]!)) continue
      found.push(`${label}: ${m[0]}`)
    }
  }
  return found
}

interface Sample { id: string; farm: string; forced: string; text: string }

function renderings(template: AuthoredTemplate, world: WorldSnapshot, farm: string): Sample[] {
  const out: Sample[] = []
  const intent = intentFor(template)
  const variants: { forced: string; template: AuthoredTemplate }[] = [{ forced: 'free', template }]
  for (const v of template.variables) {
    if (v.kind !== 'integer') continue
    for (const value of [1, 0]) {
      if (value < v.min || value > v.max) continue
      variants.push({
        forced: `${v.name}=${value}`,
        template: { ...template, variables: template.variables.map((x) => (x.name === v.name ? { ...x, min: value, max: value } : x)) },
      })
    }
  }
  for (const variant of variants) {
    for (let seed = 1; seed <= 24; seed++) {
      const inst = generator.buildFromSeed(variant.template, seed, intent, world)
      if (!inst) continue
      const key = inst.promptTextKey
      const text = [t(key, inst.promptSlots), audioTextFor(key, inst.promptSlots)].join(' | ')
      out.push({ id: template.templateId, farm, forced: variant.forced, text })
    }
  }
  return out
}

describe('every template prompt, with each count forced to 1 or 0', () => {
  const live = templates.filter((x) => x.status === 'live')

  it('covers the whole registry', () => expect(live.length).toBeGreaterThan(100))

  for (const [farm, world] of Object.entries(farms)) {
    it(`reads like English in ${farm}`, () => {
      const problems: string[] = []
      let checked = 0
      let ones = 0
      for (const template of live) {
        for (const sample of renderings(template, world, farm)) {
          checked++
          if (/\b[01]\b/.test(sample.forced.slice(-2)) && /=1$/.test(sample.forced)) ones++
          for (const p of broken(sample.text)) problems.push(`${sample.id} [${sample.forced}] ${p} -- ${sample.text.split(' | ')[0]}`)
        }
      }
      expect(checked).toBeGreaterThan(1000)
      expect(ones).toBeGreaterThan(20)
      expect([...new Set(problems)].slice(0, 60)).toEqual([])
    })
  }
})

describe('the evidence fixes are covered (N-81)', () => {
  const live = templates.filter((x) => x.status === 'live')

  it('renders every split basket job, sharing and grouping, in both farms and with each count forced to 1 or 0 where its range allows', () => {
    const share = live.filter((x) => /^basket-.*-share$/.test(x.templateId))
    const group = live.filter((x) => /^basket-.*-group$/.test(x.templateId))
    expect(share.length).toBeGreaterThan(0)
    expect(group.length).toBe(share.length)
    const problems: string[] = []
    for (const template of [...share, ...group]) {
      const samples = Object.entries(farms).flatMap(([farm, world]) => renderings(template, world, farm))
      expect(samples.length, template.templateId).toBeGreaterThan(0)
      for (const sample of samples) for (const p of broken(sample.text)) problems.push(`${sample.id} [${sample.farm}, ${sample.forced}] ${p}`)
    }
    expect([...new Set(problems)]).toEqual([])
  })

  it('reads the new till and order-counter lines cleanly, in text and spoken', () => {
    for (const key of ['tasks.settlement.takings.all', 'minigame.order.yourOrder']) {
      expect(catalogue[key], key).toBeDefined()
      for (const said of [t(key, {}), audioTextFor(key, {})]) {
        expect(said.length, key).toBeGreaterThan(0)
        expect(broken(said), key).toEqual([])
      }
    }
  })
})

// ---------------------------------------------------------------------------
// Every string, every count at 1 (a direct render, whatever the generator allows)
// ---------------------------------------------------------------------------

const PLAIN_S = /^(?:\w*(?:ss|us|is)|as|has|was|its|this|plus|less|yes)$/
const LEFTOVER: readonly [string, RegExp][] = [
  ['"1 nouns"', /(?<![£\d.,:])\b1 (?:(?:full|loose|more|equal|farm) )?([a-z]+s)\b/g],
  ['"1 are/have/were"', /(?<![£\d.,:])\b1 (?:are|have|were)\b/g],
  ['"the 1 ..."', /\bthe 1 /gi],
  ['"each of the <one>"', /\beach of the (?:goat|rabbit|chicken|hen|stall|nest|pair|group|crate|basket)\b/gi],
  ['"There are 1"', /\b(?:There|Here) are 1 /g],
  ['"the <one> need/get/use/lay"', /(?<!does )\bthe (?:goat|rabbit|chicken|hen) (?:need|get|use|lay|have|are)\b/gi],
  ['a raw slot', /\{[a-zA-Z0-9]+\}|⟦/g],
]

/** Slots that hold a name, a thing or an amount of money, not a count. */
function fillerFor(slot: string, one: boolean): string | undefined {
  if (/^(animals|pieces|containers|items)$/.test(slot)) return one ? 'goat' : 'goats'
  if (/^(animal|piece|container|item|Container)$/.test(slot)) return 'goat'
  if (slot === 'habitat') return 'pen'
  if (/^(name|mother)$/.test(slot)) return 'Bramble'
  if (/^(job|unit|coin|rest|value|price|amount|today|yesterday|paid|due|balance|left|taken)$/.test(slot) || /^denom/.test(slot)) return '£2.00'
  return undefined
}

describe('every string with its counts at 1', () => {
  const keys = Object.keys(catalogue).filter((k) => !/^(parent|ai|onboarding|appServices)\./.test(k))

  it('reads like English, in text and spoken, in a farm of one and in a bigger one', () => {
    const problems: string[] = []
    let checked = 0
    for (const key of keys) {
      const text = catalogue[key]!.text
      const alsoOne = catalogue[`${key}.one`]?.text ?? ''
      const slotNames = [...new Set([...(text + ' ' + alsoOne).matchAll(/\{([a-zA-Z0-9]+)\}/g)].map((m) => m[1]!))]
      const counted = slotNames.filter((n) => fillerFor(n, true) === undefined && new RegExp(`\\{${n}\\}(?= [a-zA-Z{])`).test(text + ' ' + alsoOne))
      if (counted.length === 0) continue
      for (const one of [true, false]) {
        const slots: Record<string, string | number> = {}
        for (const n of slotNames) slots[n] = fillerFor(n, one) ?? (counted.includes(n) ? 1 : 5)
        if (one) slots.herd = 'one'
        checked++
        for (const said of [t(key, slots), audioTextFor(key, slots)]) {
          for (const [label, re] of LEFTOVER) {
            for (const m of said.matchAll(re)) {
              if (label === '"1 nouns"' && PLAIN_S.test(m[1]!)) continue
              problems.push(`${key} ${label}: ${said}`)
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(200)
    expect([...new Set(problems)]).toEqual([])
  })
})
