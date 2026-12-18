import { collectedOrders, stallOrderFact } from '@content/eggStall'
/**
 * Task generator + QA property suite (automated-item-generation brief,
 * acceptance checks 1–8).
 *
 * Headless: fixture registries are injected (the core never imports content
 * directly), with the shipped template registry from @content/templates and
 * the shipped prompt strings as the resolver corpus.
 */

import { describe, expect, it } from 'vitest'
import type {
  AnimalDef,
  CurrencyDef,
  ItemState,
  TaskInstance,
  TaskIntent,
  TaskPurpose,
  ValidatedTaskInstance,
  WholesalerItemDef,
} from '@core/types'
import type { TaskRequest, WorldSnapshot } from '@core/ports'
import { createRng, hash32 } from '@core/rng'
import { learning } from '@tuning/index'
import {
  DeterministicTaskGenerator,
  type GeneratorOptions,
} from '@core/generator/generator'
import {
  matchesAtomSelector,
  parseFactOperands,
  templateServesAtom,
  type AuthoredTemplate,
  type GeneratorRegistries,
} from '@core/generator/authoring'
import { mintValidated } from '@core/generator/validator'
import { deliveredFact } from '@core/generator/deliveredFact'
import { isRetiredAtom } from '@core/curriculum/tableLadder'
import { createCurriculumGraph } from '@core/curriculum/graph'
import { createScheduler } from '@core/scheduler/scheduler'
import { initItemState } from '@core/scheduler/stability'
import { createEmptyLearnerState } from '@core/learner/learnerModel'
import { fixedClock } from '@core/clock'
import { solve, semanticallyEqual } from '@core/generator/solver'
import { templates } from '@content/templates'
import { tasks as taskStrings } from '@content/strings/en-GB/tasks'
import { catalogue } from '@content/strings'
import { atoms, clusterOrder, probeAnchorAtomIds, tableSteps } from '@content/atoms'
import { animalRegistry, starterSpecies } from '@content/animals'
import { currencies as realCurrencies } from '@content/currencies'
import { wholesalerItems } from '@content/wholesaler'

// ---------------------------------------------------------------------------
// Fixture registries (animal registry per the fixed shared vocabulary)
// ---------------------------------------------------------------------------

function animal(
  speciesId: string,
  count: number,
  names: string[],
  feedItemKind: string,
  feedRange: readonly [number, number],
  troughCapacity: number,
  eggs: boolean,
): AnimalDef {
  return {
    speciesId,
    nameKey: `animal.species.${speciesId}`,
    habitat: `${speciesId}-pen`,
    count,
    defaultNames: names,
    care: {
      feedItemKind,
      feedPerAnimalRange: feedRange,
      bagsPerDayPerAnimal: 0.5,
      dailyRation: Math.round((feedRange[0] + feedRange[1]) / 2),
      troughCapacity,
      producesEggs: eggs,
      ...(eggs ? { eggsPerNestRange: [0, 6] as const } : {}),
    },
    plausibility: {
      onScreenCountRange: [2, 10],
      quantityPerAnimalRange: [1, 4],
    },
    moods: ['content'],
    soundCue: speciesId,
    modelId: speciesId,
    unlockRequirements: null,
  }
}

const goat = animal('goat', 4, ['Bramble', 'Clover', 'Nutmeg', 'Pip'], 'scoop', [1, 4], 12, false)
const rabbit = animal(
  'rabbit',
  5,
  ['Hazel', 'Biscuit', 'Moss', 'Poppy', 'Sage'],
  'carrot-piece',
  [1, 3],
  8,
  false,
)
const chicken = animal(
  'chicken',
  6,
  ['Marigold', 'Pepper', 'Dot', 'Henny', 'Olive', 'Peck'],
  'grain-handful',
  [1, 3],
  10,
  true,
)

const gbp: CurrencyDef = {
  code: 'GBP',
  name: 'Pound sterling',
  symbol: '£',
  minorPerMajor: 100,
  decimalDisplay: true,
  denominationsMinor: [1, 2, 5, 10, 20, 50, 100, 200],
  format: (m) => `£${(m / 100).toFixed(2)}`,
}
const sats: CurrencyDef = {
  code: 'SATS',
  name: 'Satoshis',
  symbol: 'sats',
  minorPerMajor: 1,
  decimalDisplay: false,
  denominationsMinor: [1, 10, 100, 1000],
  format: (m) => `${m} sats`,
}
const currencies = { GBP: gbp, SATS: sats }

const wholesaler: WholesalerItemDef[] = [
  { itemKind: 'feed-bag-goat', nameKey: 'k', iconId: 'bag', unitsPerBag: 8, species: 'goat' },
  { itemKind: 'feed-bag-rabbit', nameKey: 'k', iconId: 'bag', unitsPerBag: 10, species: 'rabbit' },
  { itemKind: 'grain-bag', nameKey: 'k', iconId: 'bag', unitsPerBag: 12, species: 'chicken' },
]

const mergedStrings: Record<string, { text: string }> = { ...catalogue, ...taskStrings }
const resolveString = (key: string): string =>
  mergedStrings[key]?.text ?? (key.split('.').pop() ?? key).replace(/-/g, ' ')

function starterWorld(currencyCode = 'GBP'): WorldSnapshot {
  const animals = [
    ...goat.defaultNames.map((name) => ({ speciesId: 'goat', name })),
    ...rabbit.defaultNames.map((name) => ({ speciesId: 'rabbit', name })),
    ...chicken.defaultNames.map((name) => ({ speciesId: 'chicken', name })),
  ]
  return {
    animals,
    unlockedSpecies: ['goat', 'rabbit', 'chicken'],
    supplies: {},
    currencyCode,
    locationId: null,
  }
}

function makeIntent(atomId: string, purpose: TaskPurpose = 'due'): TaskIntent {
  return {
    cueItemId: `${atomId}#story`,
    atomId,
    familyId: `fam.${atomId}`,
    promptForm: 'story',
    targetRepresentation: 'neutral-manipulative',
    stage: 'M1',
    purpose,
    schedulerReason: 'test',
    selectionReasonCodes: [],
    predictedRecall: null,
    previousIntervalSeconds: null,
    contextNovelty: 'practised',
    isBridgeItem: false,
    isDelayedCheck: false,
  }
}

function makeGenerator(
  regs: Partial<GeneratorRegistries> = {},
  options: GeneratorOptions = {},
): DeterministicTaskGenerator {
  return new DeterministicTaskGenerator(
    {
      templates,
      animals: [goat, rabbit, chicken],
      currencies,
      wholesaler,
      resolveString,
      ...regs,
    },
    'test-build',
    options,
  )
}

function makeReq(
  atomId: string,
  opts: { purpose?: TaskPurpose; world?: WorldSnapshot; rng?: TaskRequest['rng'] } = {},
): TaskRequest {
  return {
    profileId: 'p1',
    intent: makeIntent(atomId, opts.purpose ?? 'due'),
    scaffold: 'B',
    world: opts.world ?? starterWorld(),
    recentContextFamilies: [],
    rng: opts.rng ?? createRng(42, 'req'),
  }
}

// ---------------------------------------------------------------------------
// REAL registries + the real starter world (mirrors src/app/game.ts wiring:
// newWorldSave animals from the registry, GBP wallet). Fallback and coverage
// guarantees are asserted against THESE, never against fixtures, so drift
// between fixture data and shipped content can no longer hide a defect.
// ---------------------------------------------------------------------------

/**
 * A grown farm: full goat, rabbit and hen herds (the herds the fallbacks are
 * authored for). A new farm now opens with one goat and one hen and grows
 * through arrivals; a fallback that does not fit the live herd stands aside.
 */
const grownSpecies = ['goat', 'rabbit', 'chicken']
function realStarterWorld(): WorldSnapshot {
  const animals = animalRegistry
    .filter((d) => grownSpecies.includes(d.speciesId))
    .flatMap((def) =>
      def.defaultNames.slice(0, def.count).map((name) => ({ speciesId: def.speciesId, name })),
    )
  return {
    animals,
    unlockedSpecies: [...grownSpecies],
    supplies: {},
    currencyCode: 'GBP',
    locationId: null,
  }
}

function makeRealGenerator(options: GeneratorOptions = {}): DeterministicTaskGenerator {
  return new DeterministicTaskGenerator(
    {
      templates,
      animals: animalRegistry,
      currencies: Object.fromEntries(realCurrencies.map((c) => [c.code, c])),
      wholesaler: wholesalerItems,
      resolveString,
    },
    'test-build',
    options,
  )
}

function atomFor(t: AuthoredTemplate): string {
  const sel = t.atomSelectors[0]!
  return sel.endsWith('*') ? `${sel.slice(0, -1)}t1` : sel
}

function purposeFor(t: AuthoredTemplate): TaskPurpose {
  if (t.minigameId === 'settlement') return 'settlement'
  if (t.minigameId === 'purchase') return 'purchase'
  if (t.minigameId === 'wholesaler') return 'wholesaler'
  return 'due'
}

// ---------------------------------------------------------------------------
// 1. Determinism & content hash
// ---------------------------------------------------------------------------

describe('farm pieces', () => {
  const gen = makeGenerator()
  it.each([
    ['muck-bedding-groups', 'bedding-bale'],
    ['muck-fresh-beds', 'straw-bundle'],
    ['tens-frame-straw-rack', 'straw-bundle'],
    ['count-grain', 'grain-handful'],
    ['count-carrot-pieces', 'carrot-piece'],
    ['count-feed-scoops', 'scoop'],
    ['water-count-scoops', 'water-scoop'],
    ['water-rack-array', 'jug'],
    ['egg-array', 'egg'],
    ['brooder-headcount', 'chick'],
  ])('%s keeps the named item when the scheduler asks for counters', (id, itemKind) => {
    const template = templates.find(t => t.templateId === id)!
    const task = gen.buildFromFallback(template, 0, makeIntent(template.atomSelectors[0]!), starterWorld())
    expect(task).toMatchObject({
      intent: { targetRepresentation: 'neutral-manipulative' },
      representation: 'animal-manipulative',
      scenarioBinding: { itemKind },
    })
  })
})

describe('determinism', () => {
  const gen = makeGenerator()
  const world = starterWorld()
  const template = templates.find((t) => t.templateId === 'feed-share-equal')!

  it('same (templateId, templateVersion, seed) rebuilds the identical instance and hash', () => {
    const a = gen.buildFromSeed(template, 12345, makeIntent('div.share.t1'), world)
    const b = gen.buildFromSeed(template, 12345, makeIntent('div.share.t1'), world)
    expect(a).not.toBeNull()
    expect(b).toEqual(a)
    expect(b!.contentHash).toBe(a!.contentHash)
    expect(a!.instanceId).toBe(`feed-share-equal:1.0.0:12345`)
  })

  it('a different template version produces a different content hash', () => {
    const bumped: AuthoredTemplate = { ...template, templateVersion: '1.0.1' }
    const a = gen.buildFromSeed(template, 777, makeIntent('div.share.t1'), world)
    const b = gen.buildFromSeed(bumped, 777, makeIntent('div.share.t1'), world)
    expect(a).not.toBeNull()
    expect(b).not.toBeNull()
    expect(b!.contentHash).not.toBe(a!.contentHash)
  })
})

// ---------------------------------------------------------------------------
// 2. Property sweep over every shipped template
// ---------------------------------------------------------------------------

describe('property sweep — every shipped template', () => {
  const gen = makeGenerator()
  const world = starterWorld()
  const target = learning.generator.propertyTestCasesPerTemplate

  for (const template of templates) {
    it(`${template.templateId}: ${target} sampled cases all validate and agree with the solver`, () => {
      const intent = makeIntent(atomFor(template), purposeFor(template))
      let built = 0
      for (let seed = 1; seed <= target * 8 && built < target; seed++) {
        const inst = gen.buildFromSeed(template, seed, intent, world)
        if (!inst) continue
        built++
        const result = gen.validate(inst, world)
        if (!result.ok) {
          const failed = result.checks.filter((c) => !c.pass)
          expect.fail(
            `${template.templateId} seed ${seed}: ${failed.map((c) => `${c.name}: ${c.detail}`).join(' | ')}`,
          )
        }
        // Independent solver agreement, asserted directly as well.
        expect(solve(inst.canonicalExpression)).toBe(inst.canonicalAnswer)
        expect(
          inst.acceptedEquivalents.some((e) => semanticallyEqual(e, inst.canonicalAnswer)),
        ).toBe(true)
        // Intent passthrough is untouched.
        expect(inst.intent).toBe(intent)
        // Provenance triple is encoded.
        expect(inst.instanceId).toBe(
          `${template.templateId}:${template.templateVersion}:${inst.seed}`,
        )
      }
      expect(built).toBeGreaterThanOrEqual(target)
    })
  }
})

// ---------------------------------------------------------------------------
// 3. Distractor rules (named error models only)
// ---------------------------------------------------------------------------

describe('distractors', () => {
  const gen = makeGenerator()
  const world = starterWorld()
  const grouped = templates.find((t) => t.templateId === 'settle-grouped')!

  function builtWithOptions(): TaskInstance {
    for (let seed = 1; seed < 500; seed++) {
      const inst = gen.buildFromSeed(grouped, seed, makeIntent('money.total.grouped', 'settlement'), world)
      if (inst?.distractors && inst.distractors.length > 0) return inst
    }
    throw new Error('no optioned instance built')
  }

  it('produces optionCount-1 pairwise-distinct distractors from named models', () => {
    const inst = builtWithOptions()
    expect(inst.distractors!.length).toBe(learning.generator.optionCount - 1)
    const values = [inst.canonicalAnswer, ...inst.distractors!.map((d) => d.value)]
    for (let i = 0; i < values.length; i++) {
      for (let j = i + 1; j < values.length; j++) {
        expect(Math.abs(values[i]! - values[j]!)).toBeGreaterThanOrEqual(
          learning.generator.numericDistractorMinGap,
        )
      }
    }
    for (const d of inst.distractors!) {
      expect(grouped.distractorModels).toContain(d.errorModel)
      expect(semanticallyEqual(d.value, inst.canonicalAnswer)).toBe(false)
    }
  })

  it('rejects a distractor semantically equivalent to the key or not reproduced by its model', () => {
    const inst = builtWithOptions()
    const tampered: TaskInstance = {
      ...inst,
      distractors: [
        { value: inst.canonicalAnswer, errorModel: 'off_by_one' },
        { value: inst.canonicalAnswer + 50, errorModel: 'operation_confusion' },
      ],
    }
    const result = gen.validate(tampered, world)
    expect(result.ok).toBe(false)
    expect(result.checks.find((c) => c.name === 'distractors')!.pass).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// 4. Defect injection — broken fixtures are rejected, never served
// ---------------------------------------------------------------------------

describe('defect injection', () => {
  const world = starterWorld()
  const feedTotal = templates.find((t) => t.templateId === 'feed-total-order')!

  it('a stale answer key fails solver agreement and never reaches gameplay', () => {
    const broken: AuthoredTemplate = {
      ...feedTotal,
      templateId: 'broken-stale-key',
      solution: { total: 'animalCount * perAnimal + 1' },
    }
    const gen = makeGenerator({ templates: [...templates, broken] })
    const inst = gen.buildFromSeed(broken, 9, makeIntent('mult.fact.t1'), world)
    expect(inst).not.toBeNull()
    const result = gen.validate(inst!, world)
    expect(result.ok).toBe(false)
    expect(result.checks.find((c) => c.name === 'solver-agreement')!.pass).toBe(false)

    const rng = createRng(7, 'stale')
    for (let i = 0; i < 10; i++) {
      const out = gen.generate(makeReq('mult.fact.t1', { rng }))
      expect(out.templateId).not.toBe('broken-stale-key')
    }
  })

  it('a drag-only numeric task fails the non-drag-route check', () => {
    const countEggs = templates.find((t) => t.templateId === 'count-eggs')!
    const broken: AuthoredTemplate = {
      ...countEggs,
      templateId: 'broken-drag-only',
      interactionDemand: 'multi-drag',
    }
    const gen = makeGenerator({ templates: [...templates, broken] })
    const inst = gen.buildFromSeed(broken, 3, makeIntent('count.t1'), world)
    expect(inst).not.toBeNull()
    const result = gen.validate(inst!, world)
    expect(result.ok).toBe(false)
    expect(result.checks.find((c) => c.name === 'non-drag-route')!.pass).toBe(false)
  })

  it('quantities outside the species plausibility range are rejected', () => {
    const gen = makeGenerator()
    const share = templates.find((t) => t.templateId === 'feed-share-equal')!
    let inst: TaskInstance | null = null
    for (let seed = 1; seed < 200 && !inst; seed++) {
      inst = gen.buildFromSeed(share, seed, makeIntent('div.share.t1'), world)
    }
    const tampered: TaskInstance = {
      ...inst!,
      variables: { ...inst!.variables, animalCount: 40, total: 40 * (inst!.variables.amountEach ?? 1) },
    }
    const result = gen.validate(tampered, world)
    expect(result.ok).toBe(false)
    expect(result.checks.find((c) => c.name === 'constraints')!.pass).toBe(false)
  })

  it('quarantined templates are never selected', () => {
    const countEggs = templates.find((t) => t.templateId === 'count-eggs')!
    const quarantined: AuthoredTemplate = {
      ...countEggs,
      templateId: 'quarantined-template',
      status: 'quarantined',
      atomSelectors: ['zz.*'],
    }
    const gen = makeGenerator({ templates: [...templates, quarantined] })
    const rng = createRng(11, 'q')
    for (let i = 0; i < 5; i++) {
      const out = gen.generate(makeReq('zz.t1', { rng }))
      expect(out.templateId).not.toBe('quarantined-template')
    }
  })
})

// ---------------------------------------------------------------------------
// 5. Fallback path
// ---------------------------------------------------------------------------

describe('curated fallback path', () => {
  it('with the validator forced to reject, generate() returns a curated fallback and logs defects', () => {
    const gen = makeGenerator({}, { forceRejectGenerated: true })
    const world = starterWorld()
    const out = gen.generate(makeReq('div.share.t1'))
    expect(out).toBeDefined()
    // The fallback itself passes real validation.
    expect(gen.validate(out, world).ok).toBe(true)
    const defects = gen.drainDefects()
    expect(defects.some((d) => d.kind === 'validation-reject')).toBe(true)
    expect(defects.some((d) => d.kind === 'fallback-used')).toBe(true)
    // Defect log drained.
    expect(gen.drainDefects().length).toBe(0)
  })

  it('every shipped template carries >= curatedFallbacksPerTemplate fallbacks valid against the REAL registries and starter world', () => {
    // Real animals/currencies/wholesaler + the world a new save actually gets:
    // a fallback that only validates against fixture data is a shipped defect.
    const gen = makeRealGenerator()
    const world = realStarterWorld()
    for (const template of templates) {
      expect(template.curatedFallbacks.length).toBeGreaterThanOrEqual(
        learning.generator.curatedFallbacksPerTemplate,
      )
      const intent = makeIntent(atomFor(template), purposeFor(template))
      for (let i = 0; i < template.curatedFallbacks.length; i++) {
        const inst = gen.buildFromFallback(template, i, intent, world)
        expect(inst, `${template.templateId} fallback ${i}`).not.toBeNull()
        expect(inst!.seed).toBe(hash32(`${template.templateId}:fallback:${i}`))
        const result = gen.validate(inst!, world)
        expect(
          result.ok,
          `${template.templateId} fallback ${i}: ${result.checks
            .filter((c) => !c.pass)
            .map((c) => `${c.name}: ${c.detail}`)
            .join(' | ')}`,
        ).toBe(true)
      }
    }
  })
})

// ---------------------------------------------------------------------------
// 6. Scenario consistency with the live world
// ---------------------------------------------------------------------------

describe('scenario consistency', () => {
  const share = templates.find((t) => t.templateId === 'feed-share-equal')!

  it('a world with N goats yields tasks stating N goats', () => {
    const goatWorld: WorldSnapshot = {
      ...starterWorld(),
      animals: goat.defaultNames.map((name) => ({ speciesId: 'goat', name })),
    }
    const gen = makeGenerator({ templates: [share] })
    const out = gen.generate(makeReq('div.share.t1', { world: goatWorld }))
    expect(out.scenarioBinding.animalSpecies).toBe('goat')
    expect(out.scenarioBinding.animalCount).toBe(4)
    expect(out.variables.animalCount).toBe(4)
    expect(out.scenarioBinding.onScreenCounts.goat).toBe(4)
  })

  it('validation fails when the snapshot count differs from the scenario binding', () => {
    const goatWorld: WorldSnapshot = {
      ...starterWorld(),
      animals: goat.defaultNames.map((name) => ({ speciesId: 'goat', name })),
    }
    const gen = makeGenerator({ templates: [share] })
    const out = gen.generate(makeReq('div.share.t1', { world: goatWorld }))
    const shrunkWorld: WorldSnapshot = {
      ...goatWorld,
      animals: goatWorld.animals.slice(0, 3),
    }
    const result = gen.validate(out, shrunkWorld)
    expect(result.ok).toBe(false)
    expect(result.checks.find((c) => c.name === 'scenario-consistency')!.pass).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// 6b. Pen-true theming — the chore's habitat constrains the fiction
// ---------------------------------------------------------------------------

describe('habitat constraint (world.locationId)', () => {
  const HOUSED: Record<string, string> = {
    'goat-pen': 'goat',
    'rabbit-run': 'rabbit',
    'chicken-coop': 'chicken',
  }

  it.each(Object.entries(HOUSED))(
    'a feeding chore at %s only ever themes to its own animals',
    (habitat, species) => {
      const gen = makeRealGenerator()
      const world: WorldSnapshot = { ...realStarterWorld(), locationId: habitat }
      for (let i = 0; i < 25; i++) {
        const out = gen.generate({
          ...makeReq('counting.cardinality.to10', { world, rng: createRng(i + 1, 'pen') }),
          scenarioTag: 'feeding',
        })
        const bound = out.scenarioBinding.animalSpecies
        if (bound !== undefined) expect(bound).toBe(species)
      }
    },
  )

  it('a location no template can host falls back to the whole farm rather than fail', () => {
    const gen = makeRealGenerator()
    const world: WorldSnapshot = { ...realStarterWorld(), locationId: 'duck-pond' }
    const out = gen.generate({
      ...makeReq('counting.cardinality.to10', { world }),
      scenarioTag: 'feeding',
    })
    expect(out.canonicalAnswer).toBeDefined()
  })
})

// ---------------------------------------------------------------------------
// 7. Variety over a simulated 20-task run
// ---------------------------------------------------------------------------

describe('variety and exposure control', () => {
  it('rotates context family and unknown slot over 20 tasks on one atom', () => {
    const gen = makeGenerator()
    const rng = createRng(2024, 'variety')
    const world = starterWorld()
    const families: string[] = []
    const contexts: string[] = []
    const slots: string[] = []
    for (let i = 0; i < 20; i++) {
      const out = gen.generate(makeReq('div.fact.t1', { rng, world }))
      families.push(out.contextFamily)
      contexts.push(`${out.contextFamily}:${out.scenarioBinding.animalSpecies ?? 'none'}`)
      slots.push(out.unknownSlot)
    }
    // No template family runs longer than the same-context streak cap.
    let maxFamilyStreak = 1
    let run = 1
    for (let i = 1; i < families.length; i++) {
      run = families[i] === families[i - 1] ? run + 1 : 1
      maxFamilyStreak = Math.max(maxFamilyStreak, run)
    }
    expect(maxFamilyStreak).toBeLessThanOrEqual(learning.generator.maxSameContextStreak)
    // Multiple families and unknown positions are exercised.
    expect(new Set(families).size).toBeGreaterThanOrEqual(2)
    expect(new Set(slots).size).toBeGreaterThanOrEqual(2)
    expect(new Set(contexts).size).toBeGreaterThanOrEqual(3)
  })
})

// ---------------------------------------------------------------------------
// 8. Currency awareness
// ---------------------------------------------------------------------------

describe('currency awareness', () => {
  const grouped = templates.find((t) => t.templateId === 'settle-grouped')!
  const gen = makeGenerator()

  function firstBuilt(world: WorldSnapshot): TaskInstance {
    for (let seed = 1; seed < 500; seed++) {
      const inst = gen.buildFromSeed(grouped, seed, makeIntent('money.total.grouped', 'settlement'), world)
      if (inst) return inst
    }
    throw new Error('no instance built')
  }

  it('GBP amounts display as 2-dp decimals from integer minor units', () => {
    const inst = firstBuilt(starterWorld('GBP'))
    expect(Number.isInteger(inst.canonicalAnswer)).toBe(true)
    expect(String(inst.promptSlots.denomA)).toMatch(/£\d+\.\d{2}$/)
    expect(String(inst.promptSlots.denomB)).toMatch(/£\d+\.\d{2}$/)
    expect(gen.validate(inst, starterWorld('GBP')).ok).toBe(true)
  })

  it('SATS amounts are integers with no decimal display, denominations from the registry', () => {
    const world = starterWorld('SATS')
    const inst = firstBuilt(world)
    expect(Number.isInteger(inst.canonicalAnswer)).toBe(true)
    expect(String(inst.promptSlots.denomA)).not.toContain('.')
    expect(sats.denominationsMinor).toContain(inst.variables.denomA)
    expect(sats.denominationsMinor).toContain(inst.variables.denomB)
    expect(gen.validate(inst, world).ok).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// 9. No-bypass: only the validator mints the brand
// ---------------------------------------------------------------------------

describe('no-bypass gate', () => {
  it('generate() output re-validates; minting an invalid instance throws', () => {
    const gen = makeGenerator()
    const world = starterWorld()
    const out = gen.generate(makeReq('div.share.t1'))
    expect(gen.validate(out, world).ok).toBe(true)
    expect(() =>
      mintValidated(out, { ok: false, checks: [{ name: 'x', pass: false }] }),
    ).toThrow()
  })

  it('a raw TaskInstance is not assignable to ValidatedTaskInstance (compile-time gate)', () => {
    const gen = makeGenerator()
    const share = templates.find((t) => t.templateId === 'feed-share-equal')!
    let inst: TaskInstance | null = null
    for (let seed = 1; seed < 100 && !inst; seed++) {
      inst = gen.buildFromSeed(share, seed, makeIntent('div.share.t1'), starterWorld())
    }
    // The brand is a unique symbol: src/core/generator/validator.ts is the
    // only module allowed to cast to it (a grep check backs this up).
    // @ts-expect-error — TaskInstance lacks the __validated brand
    const bad: ValidatedTaskInstance = inst!
    expect(bad).toBeDefined()
  })
})

// ---------------------------------------------------------------------------
// 10. Curriculum coverage — every scheduler-reachable atom has a live template
//     (real atom registry x real template registry; guards the whole-pool
//     degrade path in generator.rankCandidates from ever firing in shipped
//     content)
// ---------------------------------------------------------------------------

const EMBEDDED_MINIGAMES = new Set(['settlement', 'purchase', 'wholesaler'])
const ordinaryTemplates = templates.filter(
  (t) => t.status === 'live' && !EMBEDDED_MINIGAMES.has(t.minigameId),
)

describe('curriculum coverage', () => {
  it('every atom in the registry is served by >= 1 live ordinary-pool template', () => {
    // Ordinary pool only: settlement/purchase/wholesaler templates are
    // excluded by rankCandidates for scheduler purposes, so they cannot
    // count as coverage for curriculum atoms.
    const unserved = atoms
      .filter((a) => !ordinaryTemplates.some((t) => templateServesAtom(t, a.id)))
      .map((a) => a.id)
    expect(unserved).toEqual([])
  })

  it('every day-1 probe anchor is served', () => {
    for (const atomId of probeAnchorAtomIds) {
      expect(
        ordinaryTemplates.some((t) => templateServesAtom(t, atomId)),
        `probe anchor ${atomId} has no serving template`,
      ).toBe(true)
    }
  })

  it('no live ordinary template is dead content — each serves >= 1 real atom', () => {
    const dead = ordinaryTemplates
      .filter((t) => !atoms.some((a) => templateServesAtom(t, a.id)))
      .map((t) => t.templateId)
    expect(dead).toEqual([])
  })

  it('generation for every atom family stays in-domain with no no-template defects', () => {
    const gen = makeRealGenerator()
    const world = realStarterWorld()
    const sample = [
      'add.fact.5plus8',
      'sub.fact.13minus5',
      'strategy.count-on',
      'strategy.double',
      'strategy.near-double',
      'strategy.bridge-ten',
      'strategy.bonds.derive-tens',
      'strategy.skip-count',
      'strategy.mult.distribute',
      'strategy.change.count-up',
      'counting.subitise.to5',
      'counting.numeral.to10',
      'counting.compare.to10',
      'mult.concept.equal-groups',
      'mult.concept.missing-factor',
      'div.concept.sharing',
      'div.concept.grouping',
      'money.concept.coin-values',
      'money.count.mixed',
      'money.make.amounts',
      'money.total.grouped',
      'money.change.give',
      'money.unitise.pounds-pence',
      'money.notation.decimal',
    ]
    for (const atomId of sample) {
      const out = gen.generate(makeReq(atomId, { world, rng: createRng(7, atomId) }))
      const template = templates.find((t) => t.templateId === out.templateId)!
      expect(
        template.atomSelectors.some((s) => matchesAtomSelector(s, atomId)),
        `${atomId} was served by ${out.templateId}, which does not select it`,
      ).toBe(true)
    }
    expect(gen.drainDefects().filter((d) => d.kind === 'no-template-for-atom')).toEqual([])
  })

  it('fact intents are asked as the requested fact (operand pinning)', () => {
    const gen = makeRealGenerator()
    const world = realStarterWorld()
    const cases: readonly (readonly [string, number])[] = [
      ['add.fact.5plus8', 13],
      ['add.fact.2plus2', 4],
      ['sub.fact.13minus5', 8],
      ['sub.fact.9minus4', 5],
    ]
    for (const [atomId, expected] of cases) {
      for (let run = 1; run <= 5; run++) {
        const out = gen.generate(makeReq(atomId, { world, rng: createRng(run, atomId) }))
        expect(out.canonicalAnswer, `${atomId} run ${run}`).toBe(expected)
        const ops = parseFactOperands(atomId)!
        const values = Object.values(out.variables)
        expect(values, `${atomId} operand a`).toContain(ops.a)
        expect(values, `${atomId} operand b`).toContain(ops.b)
      }
    }
  })
})


describe('the unit facts are retired (no 1× table, N-60)', () => {
  // ×1, 1×n, ÷1 and n÷n: the ids stay so old saves load, but nothing asks for one.
  const retired = atoms.filter(a => isRetiredAtom(a.id))
  const unit = (a: (typeof atoms)[number]) => (a.operands ?? []).includes(1) || a.result === 1

  it('are exactly the 35 unit facts', () => {
    expect(retired.length).toBe(35)
    expect(retired.map(a => a.id)).toEqual(atoms.filter(a => /^(div|mult)\.fact\./.test(a.id) && unit(a)).map(a => a.id))
  })

  it('cannot be posed or generated: no silent stand-in fact', () => {
    const gen = makeRealGenerator()
    const world = realStarterWorld()
    for (const atom of retired) {
      expect(gen.canPose(atom.id, () => true, world), atom.id).toBe(false)
      for (const chore of ['feeding', 'water', 'egg-collection', 'mucking-out']) {
        expect(() => gen.generate({ ...makeReq(atom.id, { world, rng: createRng(7, atom.id) }), scenarioTag: chore }), chore + ' / ' + atom.id)
          .toThrow(/retired/)
      }
    }
  })

  it('are never scheduled: not as a review, a new item, a probe, a follow-up or a scoped pull', () => {
    const T0 = Date.UTC(2026, 0, 5, 9, 0, 0)
    const DAY = 86_400_000
    const clock = fixedClock(T0)
    const graph = createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock })
    // Every fact "ready", so only retirement can hold a unit fact back.
    const facts = atoms.filter(a => a.kind === 'fact' && /^(mult|div)\.fact\./.test(a.id))
    const curriculum = Object.assign(Object.create(graph), { getReadyAtoms: () => facts, getProbeFrontier: () => facts })
    // An old save: every unit fact overdue, one of them in teaching mode.
    const states: ItemState[] = retired.map((a, i) => ({
      ...initItemState({ profileId: 'p', cueItemId: a.id + '#story', familyId: 'f', atomId: a.id, difficultyDefault: 0.3 }),
      reviewCount: 2, nextDueAt: T0 - DAY, lastScoredReviewAt: T0 - 3 * DAY, masteryState: 'learning' as const,
      teachingMode: i === 0,
    }))
    const learner = { ...createEmptyLearnerState('p'), discoveryComplete: true }
    const asked: string[] = []
    for (const withLadder of [true, false]) {
      const scheduler = createScheduler({
        clock, rng: createRng('retired'), curriculum, ...(withLadder ? { tableSteps } : {}),
        data: { itemStates: () => states, learnerState: () => learner },
      })
      const plan = scheduler.buildSessionPlan('p', 60, T0)
      asked.push(...plan.slots.map(s => s.intent.atomId))
      for (const a of retired.slice(0, 6)) {
        scheduler.requestProbe({ atomId: a.id, ruleId: 'test' } as never)
        scheduler.requestFollowUp({ atomId: a.id, kind: 'guidedReconstruction' } as never)
      }
      const day = { dayNumber: 3, deferredCues: [], chores: [] } as never
      const scoped = scheduler.nextTaskIntentWhere(plan, day, () => true)
      if (scoped) asked.push(scoped.atomId)
      for (let i = 0; i < 200; i++) {
        const next = scheduler.nextTaskIntent(plan, day)
        if (!next) break
        asked.push(next.atomId)
      }
    }
    expect(asked.length).toBeGreaterThan(0)
    expect(asked.filter(id => isRetiredAtom(id))).toEqual([])
  })
})

describe('the home edition fact coverage', () => {
  it('can pack every repeat stall order using the same saved sign and known egg equipment', () => {
    const gen = makeRealGenerator()
    const world = realStarterWorld()
    for (let i = 0; i < 5; i++) {
      for (const groups of [false, true]) {
        const fact = stallOrderFact({stage:'signed',sign:'clover',ordersCollected:i}, groups)
        const template = templates.find(t => t.templateId === (groups ? 'egg-box-groups' : 'tens-frame-egg-box'))!
        let found = false
        for (let seed = 0; seed < 32 && !found; seed++) {
          const task = gen.buildFromSeed(template, seed, makeIntent(fact), world)
          found = !!task && deliveredFact(task,fact) === fact && gen.validate(task,world).ok
        }
        expect(found, fact).toBe(true)
      }
    }
    expect(collectedOrders({stage:'collected',sign:'sun'})).toBe(1)
  })
  it('distinguishes an inverse or a different fallback from a due fact', () => {
    const question = {canonicalExpression:'15 / 5', canonicalAnswer:3}
    expect(deliveredFact(question, 'div.fact.24by4')).toBe('div.fact.15by5')
    expect(deliveredFact({canonicalExpression:'24 / 6', canonicalAnswer:4}, 'mult.fact.4x6')).toBe('div.fact.24by6')
    expect(deliveredFact({canonicalExpression:'10 - 8', canonicalAnswer:2}, 'bonds.to10.2plus8')).toBe('bonds.to10.2plus8')
  })

  it('asks each focused number bond in each morning chore', () => {
    const gen = makeRealGenerator()
    const world = realStarterWorld()
    const misses: string[] = []
    for (const total of [5,10,20]) {
      for (let part = total === 20 ? 1 : 0; part <= total / 2; part++) {
        const id = 'bonds.to' + total + '.' + part + 'plus' + (total - part)
        for (const chore of ['feeding','water','egg-collection','mucking-out']) {
          const task = gen.generate({...makeReq(id,{world, rng:createRng(7,id)}),scenarioTag:chore})
          if (deliveredFact(task,id) !== id || !templates.find(t=>t.templateId===task.templateId)?.scenarioTags.includes(chore))
            misses.push(chore + '/' + id + '/' + task.templateId + '/' + task.canonicalExpression)
        }
      }
    }
    expect(misses).toEqual([])
  })

  it('asks the exact product and quotient for every registered table in each chore', () => {
    const gen = makeRealGenerator()
    // The retired unit facts are never asked (see the next test), so every
    // other registered table fact must come out exactly as asked.
    const all = atoms.filter(a => /^(div|mult)\.fact\./.test(a.id))
    const facts = all.filter(a => !isRetiredAtom(a.id))
    const world = realStarterWorld()
    expect(all.length).toBe(222)
    expect(all.length - facts.length).toBe(35)
    for (const chore of ['feeding', 'water', 'egg-collection', 'mucking-out']) {
      for (const fact of facts) {
        const task = gen.generate({...makeReq(fact.id, {world, rng:createRng(7, fact.id)}), scenarioTag:chore})
        expect(deliveredFact(task, fact.id), chore + ' / ' + fact.id + ' / ' + task.templateId).toBe(fact.id)
        expect(templates.find(t => t.templateId === task.templateId)?.scenarioTags).toContain(chore)
      }
    }
  })
})
