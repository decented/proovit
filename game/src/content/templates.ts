import { careSpecies } from '@content/animals';
/**
 * Task-template registry — expert-authored DATA, no engine code (brief
 * decision 1: parameterised, curriculum-linked templates with declarative
 * constraints; nothing else, no LLM anywhere).
 *
 * Shapes: the frozen contract `TaskTemplate` (src/core/types.ts) plus the
 * authoring extension `AuthoredTemplate` (src/core/generator/authoring.ts) —
 * solution model per unknown slot, family id, base difficulty band, species
 * pool, curated-fallback species.
 *
 * Conventions the constraint engine understands (src/core/generator/
 * constraints.ts): `$`-prefixed context variables; `animalCount`/`amountEach`
 * intersected with registry plausibility; variables named `denom*` sampled
 * from the active currency's denominations. Atom selectors follow the id
 * conventions in docs/decisions.md A-8 (dotted patterns, `*` suffix).
 *
 * Every template ships >= tuning.generator.curatedFallbacksPerTemplate
 * pre-verified fallback bindings (values chosen for a grown farm and the
 * REAL registries in src/content/animals.ts: 4 goats [trough 10, ration 4],
 * 5 rabbits [trough 10, ration 3], 6 chickens [trough 12, ration 2, eggs/nest
 * 1-3]). A fallback is only ever used when it validates against the live
 * herd, so on a smaller farm it simply stands aside.
 * tests/generator.test.ts validates every fallback against those registries
 * and the real starter world — keep them in lockstep. Prompt-pattern strings
 * live in src/content/strings/en-GB/tasks.ts under `tasks.*` keys.
 *
 * Scene counts: a task's ScenarioBinding.onScreenCounts is derived by the
 * generator (deriveOnScreenCounts) from these templates' variables. Species
 * counts bind to the live world through `animalCount == $speciesCount` (and
 * sibling) constraints; item counts come from the validated variables that
 * the minigame views themselves render from. There is no render-side
 * inspection — agreement is by construction, so never author a template
 * whose prompt states a quantity that its variables do not carry.
 *
 * COVERAGE INVARIANT (tests/generator.test.ts "curriculum coverage"): every
 * atom in src/content/atoms.ts must be served by at least one live template
 * that is reachable for ordinary task purposes (i.e. not an embedded
 * settlement/purchase/wholesaler minigame). Adding atoms without a serving
 * template ships silent whole-pool degradation — the test fails the build
 * instead.
 */

import type { AuthoredTemplate } from '@core/generator/authoring'
import { extensionTemplates } from './templates-ext/index'

const noDemands = {} as const

const baseTemplates: readonly AuthoredTemplate[] = [
  // -------------------------------------------------------------------------
  // Feeding — equal sharing (sharing semantics; equal-sharing minigame)
  // -------------------------------------------------------------------------
  {
    templateId: 'feed-share-equal',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['div.share.*', 'div.fact.*', 'div.concept.sharing'],
    scenarioTags: ['feeding'],
    minigameId: 'equal-sharing',
    representationModes: ['animal-manipulative', 'neutral-manipulative', 'pictorial'],
    unknownSlots: ['amountEach', 'total'],
    variables: [
      { name: 'animalCount', kind: 'integer', min: 1, max: 8 },
      { name: 'amountEach', kind: 'integer', min: 1, max: 4 },
      { name: 'total', kind: 'integer', min: 2, max: 32 },
    ],
    constraints: [
      'animalCount == $speciesCount',
      'total == animalCount * amountEach',
      // Progression slice 1: not pinned to the daily ration — sharing out a
      // day's ration always gives the ration back, the same answer every
      // morning. Sharing needs two or more animals; one is counted instead
      // (count-feed-scoops, count-grain).
      'animalCount >= 2',
    ],
    promptPatterns: {
      amountEach: { textKey: 'tasks.feeding.share.each', iconId: 'feed-bucket' },
      total: { textKey: 'tasks.feeding.share.total', iconId: 'feed-bucket' },
    },
    demands: { motor: 2, load: 1 },
    divisionSemantics: 'sharing',
    interactionDemand: 'multi-drag',
    intrinsicIntegrationNote:
      'The share the child deals out is what each animal actually eats — equal shares mean everyone is fed and happiness holds.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { animalCount: 4, amountEach: 4, total: 16 },
      { animalCount: 5, amountEach: 3, total: 15 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { amountEach: 'total / animalCount', total: 'animalCount * amountEach' },
    familyId: 'feeding-share',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
  },

  // -------------------------------------------------------------------------
  // Mucking out — fresh bedding shared equally (equal-sharing minigame)
  // -------------------------------------------------------------------------
  {
    templateId: 'muck-share-bedding',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['div.share.*', 'div.fact.*', 'div.concept.sharing'],
    scenarioTags: ['mucking-out'],
    minigameId: 'equal-sharing',
    representationModes: ['animal-manipulative', 'neutral-manipulative', 'pictorial'],
    unknownSlots: ['amountEach', 'total'],
    variables: [
      { name: 'animalCount', kind: 'integer', min: 1, max: 8 },
      { name: 'amountEach', kind: 'integer', min: 1, max: 4 },
      { name: 'total', kind: 'integer', min: 2, max: 32 },
    ],
    constraints: [
      'animalCount == $speciesCount',
      'total == animalCount * amountEach',
      // N-17: the ration is the registry's real bedding rate, not a guess.
      'amountEach >= $beddingPerAnimalMin',
      'amountEach <= $beddingPerAnimalMax',
    ],
    promptPatterns: {
      amountEach: { textKey: 'tasks.mucking.share.each', iconId: 'broom' },
      total: { textKey: 'tasks.mucking.share.total', iconId: 'broom' },
    },
    demands: { motor: 2, load: 1 },
    divisionSemantics: 'sharing',
    interactionDemand: 'multi-drag',
    intrinsicIntegrationNote:
      'The fresh straw the child deals out is the bedding each animal sleeps on — equal shares mean every stall is properly made and the pen counts as clean.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { animalCount: 4, amountEach: 2, total: 8 },
      { animalCount: 5, amountEach: 2, total: 10 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { amountEach: 'total / animalCount', total: 'animalCount * amountEach' },
    familyId: 'mucking-share',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'straw-bundle',
  },

  // -------------------------------------------------------------------------
  // Feeding — total to fetch (feed-order minigame; n×m retrieval + packs)
  // -------------------------------------------------------------------------
  {
    templateId: 'feed-total-order',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'mult.fact.*',
      'mult.total.*',
      'mult.concept.equal-groups',
      'mult.concept.repeated-addition',
      'strategy.skip-count',
    ],
    scenarioTags: ['feeding', 'packs'],
    minigameId: 'feed-order',
    representationModes: ['pictorial', 'neutral-manipulative', 'symbolic'],
    unknownSlots: ['total'],
    variables: [
      { name: 'animalCount', kind: 'integer', min: 1, max: 8 },
      { name: 'perAnimal', kind: 'integer', min: 1, max: 4 },
      { name: 'total', kind: 'integer', min: 2, max: 32 },
    ],
    // Progression slice 1: each animal eats its fixed daily ration.
    constraints: ['animalCount == $speciesCount', 'total == animalCount * perAnimal', 'perAnimal == $dailyRation', 'animalCount >= 2'],
    promptPatterns: {
      total: { textKey: 'tasks.feeding.order.total', iconId: 'basket' },
    },
    distractorModels: ['count_by_wrong_group', 'operation_confusion', 'off_by_one'],
    demands: { load: 1, distractorLoad: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'The total the child composes is the amount collected from the feed store — too little and the round trip repeats.',
    difficultyFeatures: ['operand-magnitude'],
    curatedFallbacks: [
      { animalCount: 4, perAnimal: 4, total: 16 },
      { animalCount: 6, perAnimal: 2, total: 12 },
    ],
    fallbackSpecies: ['goat', 'chicken'],
    solution: { total: 'animalCount * perAnimal' },
    familyId: 'feeding-total',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
  },

  // -------------------------------------------------------------------------
  // Feeding — group making (grouping semantics; group-making minigame)
  // -------------------------------------------------------------------------
  {
    templateId: 'feed-group-making',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['div.group.*', 'div.fact.*', 'div.concept.grouping', 'div.concept.remainder'],
    scenarioTags: ['feeding'],
    minigameId: 'group-making',
    containerKind: 'crate',
    representationModes: ['animal-manipulative', 'neutral-manipulative', 'pictorial'],
    unknownSlots: ['groupCount'],
    variables: [
      { name: 'total', kind: 'integer', min: 4, max: 24 },
      { name: 'groupSize', kind: 'integer', min: 2, max: 4 },
      { name: 'groupCount', kind: 'integer', min: 2, max: 8 },
    ],
    constraints: [
      'total == groupSize * groupCount',
      // Progression slice 1: a crate holds one animal's daily ration; how
      // many crates the delivery fills is the number that varies (tying it to
      // the herd made the answer the same every morning).
      'groupSize == $dailyRation',
    ],
    promptPatterns: {
      groupCount: { textKey: 'tasks.feeding.groups.count', iconId: 'box' },
    },
    demands: { motor: 2, load: 1 },
    divisionSemantics: 'grouping',
    interactionDemand: 'multi-drag',
    intrinsicIntegrationNote:
      'Crates packed to the right size go into the feed store — each full crate is one animal\'s food for a day.',
    difficultyFeatures: ['operand-magnitude'],
    curatedFallbacks: [
      { total: 16, groupSize: 4, groupCount: 4 },
      { total: 15, groupSize: 3, groupCount: 5 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { groupCount: 'total / groupSize' },
    familyId: 'feeding-groups',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
  },

  // -------------------------------------------------------------------------
  // Feeding — the rest of the care curriculum in a feeding fiction, so the
  // chore never has to borrow another chore's story (see the mucking block).
  // -------------------------------------------------------------------------
  {
    templateId: 'feed-bowl-bonds',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'bonds.*',
      'strategy.bonds.*',
      'addsub.missing.*',
      'counting.compose.*',
      'counting.cardinality.*',
    ],
    scenarioTags: ['feeding'],
    minigameId: 'fill-to-capacity',
    containerKind: 'bowl',
    representationModes: ['neutral-manipulative', 'diagram', 'pictorial'],
    unknownSlots: ['missing'],
    variables: [
      { name: 'capacity', kind: 'integer', min: 4, max: 20 },
      { name: 'have', kind: 'integer', min: 0, max: 19 },
      { name: 'missing', kind: 'integer', min: 1, max: 20 },
    ],
    constraints: ['missing == capacity - have', 'have < capacity', 'capacity < 20 || have >= 10'],
    promptPatterns: {
      missing: { textKey: 'tasks.feeding.bowl.missing', iconId: 'feed-bucket' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'A bowl filled to the line is a full meal; short of it and the animal goes back to the gate hungry.',
    difficultyFeatures: ['missing-addend'],
    curatedFallbacks: [
      { capacity: 10, have: 6, missing: 4 },
      { capacity: 12, have: 8, missing: 4 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { missing: 'capacity - have' },
    familyId: 'feeding-bowl',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'scoop',
    operandBinding: { a: 'have', b: 'missing', result: 'capacity' },
  },
  {
    templateId: 'feed-topup-bowl',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['sub.fact.*', 'addsub.diff.*'],
    scenarioTags: ['feeding'],
    minigameId: 'fill-to-capacity',
    containerKind: 'bin',
    representationModes: ['neutral-manipulative', 'diagram', 'pictorial'],
    unknownSlots: ['missing'],
    variables: [
      { name: 'capacity', kind: 'integer', min: 2, max: 20 },
      { name: 'start', kind: 'integer', min: 0, max: 19 },
      { name: 'missing', kind: 'integer', min: 1, max: 20 },
    ],
    constraints: ['missing == capacity - start', 'start < capacity'],
    promptPatterns: {
      missing: { textKey: 'tasks.feeding.topup.missing', iconId: 'feed-bucket' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'Counting up from what is already out to what the bin held IS the difference — and nobody is fed until the last scoop leaves it.',
    difficultyFeatures: ['take-away', 'missing-addend'],
    curatedFallbacks: [
      { capacity: 12, start: 9, missing: 3 },
      { capacity: 10, start: 6, missing: 4 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { missing: 'capacity - start' },
    familyId: 'feeding-topup',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'scoop',
    operandBinding: { a: 'capacity', b: 'start', result: 'missing' },
  },
  {
    templateId: 'feed-eaten-left',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['sub.fact.*', 'addsub.diff.*'],
    scenarioTags: ['feeding'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'symbolic', 'neutral-manipulative'],
    unknownSlots: ['left'],
    variables: [
      { name: 'start', kind: 'integer', min: 2, max: 20 },
      { name: 'taken', kind: 'integer', min: 1, max: 19 },
      { name: 'left', kind: 'integer', min: 0, max: 19 },
    ],
    constraints: ['left == start - taken', 'taken < start'],
    promptPatterns: {
      left: { textKey: 'tasks.feeding.eaten.left', iconId: 'feed-bucket' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'What is left in the bowl is what goes back to the store — knowing it is knowing whether the next meal needs a top-up.',
    difficultyFeatures: ['take-away', 'operand-magnitude'],
    curatedFallbacks: [
      { start: 9, taken: 4, left: 5 },
      { start: 12, taken: 5, left: 7 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { left: 'start - taken' },
    familyId: 'feeding-eaten',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'scoop',
    operandBinding: { a: 'start', b: 'taken', result: 'left' },
  },
  {
    templateId: 'feed-tray-array',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'mult.fact.*',
      'mult.array.*',
      'mult.total.*',
      'mult.concept.*',
      'strategy.mult.*',
      'strategy.skip-count',
    ],
    scenarioTags: ['feeding'],
    minigameId: 'array-builder',
    representationModes: ['neutral-manipulative', 'diagram', 'pictorial'],
    unknownSlots: ['total', 'rows', 'cols'],
    variables: [
      { name: 'rows', kind: 'integer', min: 2, max: 6 },
      { name: 'cols', kind: 'integer', min: 2, max: 6 },
      { name: 'total', kind: 'integer', min: 4, max: 36 },
    ],
    constraints: ['total == rows * cols'],
    promptPatterns: {
      total: { textKey: 'tasks.feeding.tray.total', iconId: 'basket' },
      rows: { textKey: 'tasks.feeding.tray.rows', iconId: 'basket' },
      cols: { textKey: 'tasks.feeding.tray.cols', iconId: 'basket' },
    },
    demands: { visualSpatial: 1, motor: 1 },
    interactionDemand: 'multi-drag',
    intrinsicIntegrationNote:
      'Blocks set out in equal rows are what the tray carries to the pens — a full tray feeds the whole row of stalls.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { rows: 4, cols: 3, total: 12 },
      { rows: 3, cols: 5, total: 15 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { total: 'rows * cols', rows: 'total / cols', cols: 'total / rows' },
    familyId: 'feeding-tray',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'scoop',
    operandBinding: { a: 'rows', b: 'cols', result: 'total' },
  },

  // -------------------------------------------------------------------------
  // Water — fill to capacity (number bonds / missing addend)
  // -------------------------------------------------------------------------
  {
    templateId: 'water-fill-bonds',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'bonds.*',
      'strategy.bonds.*',
      'addsub.missing.*',
      'counting.compose.*',
      'counting.cardinality.*',
    ],
    scenarioTags: ['water'],
    minigameId: 'fill-to-capacity',
    containerKind: 'trough',
    // N-17: water carries its own kind — the browser pass caught this fill
    // labelled and coloured as feed when the species default leaked in.
    itemKind: 'water-scoop',
    representationModes: ['neutral-manipulative', 'diagram', 'pictorial'],
    unknownSlots: ['missing'],
    variables: [
      { name: 'capacity', kind: 'integer', min: 4, max: 20 },
      { name: 'have', kind: 'integer', min: 0, max: 19 },
      { name: 'missing', kind: 'integer', min: 1, max: 20 },
    ],
    constraints: ['capacity == $troughCapacity', 'missing == capacity - have', 'have < capacity', 'capacity < 20 || have >= 10'],
    promptPatterns: {
      missing: { textKey: 'tasks.water.fill.missing', iconId: 'water-drop' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'Each scoop is exactly one unit; the trough fills to the mark only when the missing amount is right, and the animals drink.',
    difficultyFeatures: ['missing-addend'],
    curatedFallbacks: [
      { capacity: 10, have: 6, missing: 4 }, // goat trough is 10: "There are 6 in it"
      { capacity: 10, have: 7, missing: 3 }, // rabbit trough is 10
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { missing: 'capacity - have' },
    familyId: 'water-fill',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
  },

  // -------------------------------------------------------------------------
  // Water — the rest of the care curriculum in a watering fiction.
  // -------------------------------------------------------------------------
  {
    templateId: 'water-count-scoops',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['counting.*'],
    scenarioTags: ['water', 'counting'],
    minigameId: 'numeric',
    containerKind: 'trough',
    representationModes: ['pictorial', 'animal-manipulative', 'neutral-manipulative'],
    unknownSlots: ['total'],
    variables: [{ name: 'total', kind: 'integer', min: 3, max: 12 }],
    constraints: ['total >= 3', 'total <= $troughCapacity'],
    promptPatterns: {
      total: { textKey: 'tasks.counting.scoops.total', iconId: 'water-drop' },
    },
    demands: noDemands,
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'The count is what goes into the trough — count them all and nobody is left thirsty.',
    difficultyFeatures: ['counting'],
    curatedFallbacks: [{ total: 5 }, { total: 8 }],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { total: 'total' },
    familyId: 'count-collect',
    baseDifficultyBand: 0,
    speciesPool: careSpecies,
    itemKind: 'water-scoop',
    countVisible: true,
  },
  {
    templateId: 'water-add-buckets',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'add.fact.*',
      'strategy.count-on',
      'strategy.bridge-ten',
      'strategy.double',
      'strategy.near-double',
    ],
    scenarioTags: ['water'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'symbolic', 'neutral-manipulative'],
    unknownSlots: ['total'],
    variables: [
      { name: 'a', kind: 'integer', min: 1, max: 10 },
      { name: 'b', kind: 'integer', min: 1, max: 10 },
      { name: 'total', kind: 'integer', min: 2, max: 20 },
    ],
    constraints: ['total == a + b'],
    promptPatterns: {
      total: { textKey: 'tasks.water.add.total', iconId: 'water-drop' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'Both buckets empty into the same trough — the total decides whether it reaches the mark in one go.',
    difficultyFeatures: ['aggregation', 'operand-magnitude'],
    curatedFallbacks: [
      { a: 4, b: 3, total: 7 },
      { a: 6, b: 6, total: 12 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { total: 'a + b' },
    familyId: 'water-add',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'water-scoop',
    operandBinding: { a: 'a', b: 'b', result: 'total' },
  },
  {
    templateId: 'water-share-scoops',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['div.share.*', 'div.fact.*', 'div.concept.sharing'],
    scenarioTags: ['water'],
    minigameId: 'equal-sharing',
    representationModes: ['animal-manipulative', 'neutral-manipulative', 'pictorial'],
    unknownSlots: ['amountEach', 'total'],
    variables: [
      { name: 'animalCount', kind: 'integer', min: 1, max: 8 },
      { name: 'amountEach', kind: 'integer', min: 1, max: 4 },
      { name: 'total', kind: 'integer', min: 2, max: 32 },
    ],
    constraints: ['animalCount == $speciesCount', 'total == animalCount * amountEach'],
    promptPatterns: {
      amountEach: { textKey: 'tasks.water.share.each', iconId: 'water-drop' },
      total: { textKey: 'tasks.water.share.total', iconId: 'water-drop' },
    },
    demands: { motor: 2, load: 1 },
    divisionSemantics: 'sharing',
    interactionDemand: 'multi-drag',
    intrinsicIntegrationNote:
      'The share poured out is what each animal actually drinks — equal shares mean nobody goes back to a dry trough.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { animalCount: 4, amountEach: 3, total: 12 },
      { animalCount: 5, amountEach: 2, total: 10 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { amountEach: 'total / animalCount', total: 'animalCount * amountEach' },
    familyId: 'water-share',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'water-scoop',
  },
  {
    templateId: 'water-bucket-groups',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['div.group.*', 'div.fact.*', 'div.concept.grouping', 'div.concept.remainder'],
    scenarioTags: ['water'],
    minigameId: 'group-making',
    containerKind: 'bucket',
    representationModes: ['animal-manipulative', 'neutral-manipulative', 'pictorial'],
    unknownSlots: ['groupCount', 'total'],
    variables: [
      { name: 'total', kind: 'integer', min: 6, max: 24 },
      { name: 'groupSize', kind: 'integer', min: 2, max: 6 },
      { name: 'groupCount', kind: 'integer', min: 2, max: 8 },
    ],
    constraints: ['total == groupSize * groupCount'],
    promptPatterns: {
      groupCount: { textKey: 'tasks.water.groups.count', iconId: 'water-drop' },
      total: { textKey: 'tasks.water.groups.total', iconId: 'water-drop' },
    },
    demands: { motor: 1, load: 1 },
    divisionSemantics: 'grouping',
    interactionDemand: 'multi-drag',
    intrinsicIntegrationNote:
      'Full buckets are what gets carried to the pens — the round is only done when the last one is poured.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { total: 12, groupSize: 4, groupCount: 3 },
      { total: 10, groupSize: 5, groupCount: 2 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { groupCount: 'total / groupSize', total: 'groupSize * groupCount' },
    familyId: 'water-groups',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'water-scoop',
  },
  {
    templateId: 'water-round-order',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'mult.fact.*',
      'mult.total.*',
      'mult.concept.equal-groups',
      'mult.concept.repeated-addition',
      'strategy.skip-count',
    ],
    scenarioTags: ['water'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'neutral-manipulative', 'symbolic'],
    unknownSlots: ['total'],
    variables: [
      { name: 'animalCount', kind: 'integer', min: 1, max: 8 },
      { name: 'perAnimal', kind: 'integer', min: 1, max: 6 },
      { name: 'total', kind: 'integer', min: 2, max: 36 },
    ],
    constraints: ['animalCount == $speciesCount', 'total == animalCount * perAnimal'],
    promptPatterns: {
      total: { textKey: 'tasks.water.round.total', iconId: 'water-drop' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'The total is what the barrow carries out for the whole round — short of it and somebody waits.',
    difficultyFeatures: ['operand-magnitude'],
    curatedFallbacks: [
      { animalCount: 4, perAnimal: 2, total: 8 },
      { animalCount: 5, perAnimal: 3, total: 15 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { total: 'animalCount * perAnimal' },
    familyId: 'water-round',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'water-scoop',
    // No operandBinding: animalCount is pinned to the live herd by the
    // constraint above, so pinning it to a fact's operand as well would make
    // every instance unsatisfiable (feed-total-order omits it for the same
    // reason). The template still serves the domain; the scheduler's exact
    // fact is honoured by the numeric templates that can bind freely.
  },
  {
    templateId: 'water-rack-array',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'mult.fact.*',
      'mult.array.*',
      'mult.total.*',
      'mult.concept.*',
      'strategy.mult.*',
      'strategy.skip-count',
    ],
    scenarioTags: ['water'],
    minigameId: 'array-builder',
    representationModes: ['neutral-manipulative', 'diagram', 'pictorial'],
    unknownSlots: ['total', 'rows', 'cols'],
    variables: [
      { name: 'rows', kind: 'integer', min: 2, max: 6 },
      { name: 'cols', kind: 'integer', min: 2, max: 6 },
      { name: 'total', kind: 'integer', min: 4, max: 36 },
    ],
    constraints: ['total == rows * cols'],
    promptPatterns: {
      total: { textKey: 'tasks.water.rack.total', iconId: 'water-drop' },
      rows: { textKey: 'tasks.water.rack.rows', iconId: 'water-drop' },
      cols: { textKey: 'tasks.water.rack.cols', iconId: 'water-drop' },
    },
    demands: { visualSpatial: 1, motor: 1 },
    interactionDemand: 'multi-drag',
    intrinsicIntegrationNote:
      'Jugs lined in equal rows are a rack ready for the morning round — a full rack waters every pen without a second trip.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { rows: 4, cols: 3, total: 12 },
      { rows: 3, cols: 5, total: 15 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { total: 'rows * cols', rows: 'total / cols', cols: 'total / rows' },
    familyId: 'water-rack',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'jug',
    operandBinding: { a: 'rows', b: 'cols', result: 'total' },
  },
  {
    templateId: 'water-drunk-left',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['sub.fact.*', 'addsub.diff.*'],
    scenarioTags: ['water'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'symbolic'],
    unknownSlots: ['left'],
    variables: [
      { name: 'start', kind: 'integer', min: 2, max: 20 },
      { name: 'taken', kind: 'integer', min: 1, max: 19 },
      { name: 'left', kind: 'integer', min: 0, max: 19 },
    ],
    constraints: ['left == start - taken', 'taken < start'],
    promptPatterns: {
      left: { textKey: 'tasks.water.drunk.left', iconId: 'water-drop' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'What is left in the trough decides whether this pen needs topping up before the gates open.',
    difficultyFeatures: ['take-away', 'operand-magnitude'],
    curatedFallbacks: [
      { start: 9, taken: 4, left: 5 },
      { start: 12, taken: 5, left: 7 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { left: 'start - taken' },
    familyId: 'water-drunk',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'water-scoop',
    operandBinding: { a: 'start', b: 'taken', result: 'left' },
  },

  // -------------------------------------------------------------------------
  // Mucking out — bedding into sacks (grouping semantics)
  // -------------------------------------------------------------------------
  {
    templateId: 'muck-bedding-groups',
    // 1.0.1: the first mode is the truth of the scene (G-15) — the crates and
    // bundles on the stage are themed props, so the themed-manipulative rung
    // leads; neutral stays offered but never stamps by default.
    templateVersion: '1.0.1',
    status: 'live',
    atomSelectors: ['div.group.*', 'div.fact.*', 'div.concept.grouping', 'div.concept.remainder'],
    scenarioTags: ['mucking-out'],
    minigameId: 'group-making',
    containerKind: 'crate',
    representationModes: ['animal-manipulative', 'pictorial', 'neutral-manipulative'],
    unknownSlots: ['groupCount', 'total'],
    variables: [
      { name: 'total', kind: 'integer', min: 6, max: 24 },
      { name: 'groupSize', kind: 'integer', min: 2, max: 6 },
      { name: 'groupCount', kind: 'integer', min: 2, max: 8 },
    ],
    constraints: ['total == groupSize * groupCount'],
    promptPatterns: {
      groupCount: { textKey: 'tasks.mucking.sacks.count', iconId: 'broom' },
      total: { textKey: 'tasks.mucking.sacks.total', iconId: 'broom' },
    },
    demands: { motor: 1, load: 1 },
    divisionSemantics: 'grouping',
    interactionDemand: 'multi-drag',
    intrinsicIntegrationNote:
      'Full sacks are what gets carried out of the pen — the pen is only clean when the straw is all bagged.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { total: 12, groupSize: 4, groupCount: 3 },
      { total: 10, groupSize: 5, groupCount: 2 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { groupCount: 'total / groupSize', total: 'groupSize * groupCount' },
    familyId: 'muck-groups',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'bedding-bale',
  },

  // -------------------------------------------------------------------------
  // Mucking out — the rest of the care curriculum in a mucking fiction.
  //
  // The generator picks the atom first and treats the chore as a soft penalty
  // (decision I-2), so any atom with no mucking-tagged template borrows
  // another chore's story — a child who chose mucking out is asked to count
  // eggs. These five cover what the care chores teach between them; the
  // coverage rule is asserted in tests/chore-scenario.test.ts.
  // -------------------------------------------------------------------------
  {
    templateId: 'muck-count-bales',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['counting.*'],
    scenarioTags: ['mucking-out', 'counting'],
    minigameId: 'numeric',
    containerKind: 'barrow',
    representationModes: ['pictorial', 'neutral-manipulative', 'animal-manipulative'],
    unknownSlots: ['total'],
    variables: [{ name: 'total', kind: 'integer', min: 3, max: 12 }],
    constraints: ['total >= 3', 'total <= $herdBeddingMax'],
    promptPatterns: {
      total: { textKey: 'tasks.counting.straw.total', iconId: 'broom' },
    },
    demands: noDemands,
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'The count is what leaves the stall — every bundle counted is a bundle out, and the pen is only clean when none are left behind.',
    difficultyFeatures: ['counting'],
    curatedFallbacks: [{ total: 5 }, { total: 8 }],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { total: 'total' },
    familyId: 'count-collect',
    baseDifficultyBand: 0,
    speciesPool: careSpecies,
    itemKind: 'straw-bundle',
    countVisible: true,
  },
  {
    templateId: 'muck-barrow-bonds',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'bonds.*',
      'strategy.bonds.*',
      'addsub.missing.*',
      'counting.compose.*',
      'counting.cardinality.*',
    ],
    scenarioTags: ['mucking-out'],
    minigameId: 'fill-to-capacity',
    containerKind: 'barrow',
    representationModes: ['neutral-manipulative', 'diagram', 'pictorial'],
    unknownSlots: ['missing'],
    variables: [
      { name: 'capacity', kind: 'integer', min: 4, max: 20 },
      { name: 'have', kind: 'integer', min: 0, max: 19 },
      { name: 'missing', kind: 'integer', min: 1, max: 20 },
    ],
    constraints: ['missing == capacity - have', 'have < capacity', 'capacity < 20 || have >= 10'],
    promptPatterns: {
      missing: { textKey: 'tasks.mucking.barrow.missing', iconId: 'broom' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'A barrow filled to the line is one trip to the muck heap; short of it and the straw stays in the stall.',
    difficultyFeatures: ['missing-addend'],
    curatedFallbacks: [
      { capacity: 10, have: 6, missing: 4 },
      { capacity: 12, have: 8, missing: 4 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { missing: 'capacity - have' },
    familyId: 'muck-barrow',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'straw-bundle',
    operandBinding: { a: 'have', b: 'missing', result: 'capacity' },
  },
  {
    templateId: 'muck-add-stalls',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'add.fact.*',
      'strategy.count-on',
      'strategy.bridge-ten',
      'strategy.double',
      'strategy.near-double',
    ],
    scenarioTags: ['mucking-out'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'symbolic', 'neutral-manipulative'],
    unknownSlots: ['total'],
    variables: [
      { name: 'a', kind: 'integer', min: 1, max: 10 },
      { name: 'b', kind: 'integer', min: 1, max: 10 },
      { name: 'total', kind: 'integer', min: 2, max: 20 },
    ],
    constraints: ['total == a + b'],
    promptPatterns: {
      total: { textKey: 'tasks.mucking.stalls.total', iconId: 'broom' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'Both stalls empty into the same barrow — knowing the total is knowing whether it takes one trip or two.',
    difficultyFeatures: ['aggregation', 'operand-magnitude'],
    curatedFallbacks: [
      { a: 4, b: 3, total: 7 },
      { a: 6, b: 6, total: 12 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { total: 'a + b' },
    familyId: 'muck-add',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'straw-bundle',
    operandBinding: { a: 'a', b: 'b', result: 'total' },
  },
  {
    templateId: 'muck-bales-left',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['sub.fact.*', 'addsub.diff.*'],
    scenarioTags: ['mucking-out'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'symbolic'],
    unknownSlots: ['left'],
    variables: [
      { name: 'start', kind: 'integer', min: 2, max: 20 },
      { name: 'taken', kind: 'integer', min: 1, max: 19 },
      { name: 'left', kind: 'integer', min: 0, max: 19 },
    ],
    constraints: ['left == start - taken', 'taken < start'],
    promptPatterns: {
      left: { textKey: 'tasks.mucking.bales.left', iconId: 'broom' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'Fresh straw spent on the stalls is straw off the stack — what is left is what the barn still holds for tomorrow.',
    difficultyFeatures: ['take-away', 'operand-magnitude'],
    curatedFallbacks: [
      { start: 9, taken: 4, left: 5 },
      { start: 12, taken: 5, left: 7 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { left: 'start - taken' },
    familyId: 'muck-take',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'straw-bundle',
    operandBinding: { a: 'start', b: 'taken', result: 'left' },
  },
  {
    templateId: 'muck-clear-remaining',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['sub.fact.*', 'addsub.diff.*'],
    scenarioTags: ['mucking-out'],
    minigameId: 'fill-to-capacity',
    containerKind: 'pen',
    representationModes: ['neutral-manipulative', 'diagram', 'pictorial'],
    unknownSlots: ['missing'],
    variables: [
      { name: 'capacity', kind: 'integer', min: 2, max: 20 },
      { name: 'start', kind: 'integer', min: 0, max: 19 },
      { name: 'missing', kind: 'integer', min: 1, max: 20 },
    ],
    constraints: ['missing == capacity - start', 'start < capacity', 'capacity <= $herdBeddingMax'],
    promptPatterns: {
      missing: { textKey: 'tasks.mucking.clear.missing', iconId: 'broom' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'Counting up from what is already out to what the stall held IS the difference — and the pen is clean only when none are still to shift.',
    difficultyFeatures: ['take-away', 'missing-addend'],
    curatedFallbacks: [
      { capacity: 12, start: 9, missing: 3 },
      { capacity: 10, start: 6, missing: 4 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { missing: 'capacity - start' },
    familyId: 'muck-clear',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'straw-bundle',
    operandBinding: { a: 'capacity', b: 'start', result: 'missing' },
  },
  {
    templateId: 'muck-straw-order',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'mult.fact.*',
      'mult.total.*',
      'mult.concept.equal-groups',
      'mult.concept.repeated-addition',
      'strategy.skip-count',
    ],
    scenarioTags: ['mucking-out'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'neutral-manipulative', 'symbolic'],
    unknownSlots: ['total'],
    variables: [
      { name: 'stalls', kind: 'integer', min: 2, max: 8 },
      { name: 'perStall', kind: 'integer', min: 1, max: 6 },
      { name: 'total', kind: 'integer', min: 2, max: 36 },
    ],
    constraints: ['total == stalls * perStall', 'stalls == $speciesCount', 'perStall >= $beddingPerAnimalMin', 'perStall <= $beddingPerAnimalMax'],
    promptPatterns: {
      total: { textKey: 'tasks.mucking.stalls.altogether', iconId: 'broom' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'The total is what gets carried from the straw barn in one go — short of it and a stall is left bare.',
    difficultyFeatures: ['operand-magnitude'],
    curatedFallbacks: [
      { stalls: 4, perStall: 2, total: 8 },
      { stalls: 5, perStall: 2, total: 10 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { total: 'stalls * perStall' },
    familyId: 'muck-order',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'straw-bundle',
    operandBinding: { a: 'stalls', b: 'perStall', result: 'total' },
  },
  {
    templateId: 'muck-fresh-beds',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'mult.fact.*',
      'mult.array.*',
      'mult.total.*',
      'mult.concept.*',
      'strategy.mult.*',
      'strategy.skip-count',
    ],
    scenarioTags: ['mucking-out'],
    minigameId: 'array-builder',
    representationModes: ['neutral-manipulative', 'diagram', 'pictorial'],
    unknownSlots: ['total', 'rows', 'cols'],
    variables: [
      { name: 'rows', kind: 'integer', min: 2, max: 6 },
      { name: 'cols', kind: 'integer', min: 2, max: 6 },
      { name: 'total', kind: 'integer', min: 4, max: 36 },
    ],
    constraints: ['total == rows * cols'],
    promptPatterns: {
      total: { textKey: 'tasks.mucking.beds.total', iconId: 'broom' },
      rows: { textKey: 'tasks.mucking.beds.rows', iconId: 'broom' },
      cols: { textKey: 'tasks.mucking.beds.cols', iconId: 'broom' },
    },
    demands: { visualSpatial: 1, motor: 1 },
    interactionDemand: 'multi-drag',
    intrinsicIntegrationNote:
      'Fresh bedding laid in equal rows is what every stall sleeps on — a full set of beds is a pen properly made.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { rows: 4, cols: 3, total: 12 },
      { rows: 3, cols: 5, total: 15 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { total: 'rows * cols', rows: 'total / cols', cols: 'total / rows' },
    familyId: 'muck-beds',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'straw-bundle',
    operandBinding: { a: 'rows', b: 'cols', result: 'total' },
  },

  // -------------------------------------------------------------------------
  // Egg collection — array builder (rows × columns, missing row/column)
  // -------------------------------------------------------------------------
  {
    templateId: 'egg-array',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'mult.fact.*',
      'mult.array.*',
      'mult.concept.array',
      'mult.concept.notation',
      'mult.concept.commutativity',
      'mult.concept.missing-factor',
      'mult.concept.equal-groups',
      'mult.concept.repeated-addition',
      'mult.total.*',
      'strategy.mult.*',
      'strategy.skip-count',
    ],
    scenarioTags: ['egg-collection'],
    minigameId: 'array-builder',
    representationModes: ['neutral-manipulative', 'diagram', 'pictorial'],
    unknownSlots: ['total', 'rows', 'cols'],
    variables: [
      { name: 'rows', kind: 'integer', min: 2, max: 6 },
      { name: 'cols', kind: 'integer', min: 2, max: 6 },
      { name: 'total', kind: 'integer', min: 4, max: 36 },
    ],
    constraints: ['total == rows * cols', 'cols <= $eggsPerNestMax'],
    promptPatterns: {
      total: { textKey: 'tasks.eggs.array.total', iconId: 'egg' },
      rows: { textKey: 'tasks.eggs.array.rows', iconId: 'egg' },
      cols: { textKey: 'tasks.eggs.array.cols', iconId: 'egg' },
    },
    demands: { visualSpatial: 1, motor: 1 },
    interactionDemand: 'multi-drag',
    intrinsicIntegrationNote:
      'Eggs go into the tray in equal rows; a complete tray is what carries safely to the farm shop.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      // cols <= eggsPerNestMax, which is 3 for the real chicken registry.
      { rows: 4, cols: 3, total: 12 },
      { rows: 6, cols: 2, total: 12 },
    ],
    fallbackSpecies: ['chicken', 'chicken'],
    solution: { total: 'rows * cols', rows: 'total / cols', cols: 'total / rows' },
    familyId: 'egg-array',
    baseDifficultyBand: 1,
    speciesPool: ['chicken'],
    itemKind: 'egg',
  },

  // -------------------------------------------------------------------------
  // Egg collection — the rest of the care curriculum in a collecting fiction.
  // The boxes and basket are the manipulatives here, so `animalCount` reads as
  // a box count in the prompts and is not pinned to the herd.
  // -------------------------------------------------------------------------
  {
    templateId: 'egg-basket-bonds',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'bonds.*',
      'strategy.bonds.*',
      'addsub.missing.*',
      'counting.compose.*',
      'counting.cardinality.*',
    ],
    scenarioTags: ['egg-collection'],
    minigameId: 'fill-to-capacity',
    containerKind: 'basket',
    representationModes: ['neutral-manipulative', 'diagram', 'pictorial'],
    unknownSlots: ['missing'],
    variables: [
      { name: 'capacity', kind: 'integer', min: 4, max: 20 },
      { name: 'have', kind: 'integer', min: 0, max: 19 },
      { name: 'missing', kind: 'integer', min: 1, max: 20 },
    ],
    constraints: ['missing == capacity - have', 'have < capacity', 'capacity < 20 || have >= 10'],
    promptPatterns: {
      missing: { textKey: 'tasks.eggs.basket.missing', iconId: 'egg' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'A full rack is one trip to the farm shop; short of it and the round has to be walked twice.',
    difficultyFeatures: ['missing-addend'],
    curatedFallbacks: [
      { capacity: 10, have: 6, missing: 4 },
      { capacity: 12, have: 8, missing: 4 },
    ],
    fallbackSpecies: ['chicken', 'chicken'],
    solution: { missing: 'capacity - have' },
    familyId: 'egg-basket',
    baseDifficultyBand: 1,
    speciesPool: ['chicken'],
    itemKind: 'egg',
    operandBinding: { a: 'have', b: 'missing', result: 'capacity' },
  },
  {
    templateId: 'egg-collect-remaining',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['sub.fact.*', 'addsub.diff.*'],
    scenarioTags: ['egg-collection'],
    minigameId: 'fill-to-capacity',
    containerKind: 'basket',
    representationModes: ['neutral-manipulative', 'diagram', 'pictorial'],
    unknownSlots: ['missing'],
    variables: [
      { name: 'capacity', kind: 'integer', min: 2, max: 20 },
      { name: 'start', kind: 'integer', min: 0, max: 19 },
      { name: 'missing', kind: 'integer', min: 1, max: 20 },
    ],
    constraints: ['missing == capacity - start', 'start < capacity', 'capacity <= $nestYieldMax'],
    promptPatterns: {
      missing: { textKey: 'tasks.eggs.collect.missing', iconId: 'egg' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'Counting up from what is in the basket to what the nests held IS the difference — an egg left behind is an egg lost.',
    difficultyFeatures: ['take-away', 'missing-addend'],
    curatedFallbacks: [
      { capacity: 12, start: 9, missing: 3 },
      { capacity: 10, start: 6, missing: 4 },
    ],
    fallbackSpecies: ['chicken', 'chicken'],
    solution: { missing: 'capacity - start' },
    familyId: 'egg-collect',
    baseDifficultyBand: 1,
    speciesPool: ['chicken'],
    itemKind: 'egg',
    operandBinding: { a: 'capacity', b: 'start', result: 'missing' },
  },
  {
    templateId: 'egg-share-nests',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['div.share.*', 'div.fact.*', 'div.concept.sharing'],
    scenarioTags: ['egg-collection'],
    minigameId: 'equal-sharing',
    representationModes: ['animal-manipulative', 'neutral-manipulative', 'pictorial'],
    unknownSlots: ['amountEach', 'total'],
    variables: [
      { name: 'animalCount', kind: 'integer', min: 1, max: 8 },
      { name: 'amountEach', kind: 'integer', min: 1, max: 4 },
      { name: 'total', kind: 'integer', min: 2, max: 32 },
    ],
    // animalCount is the live herd (the validator's scenario-consistency
    // check re-derives it from the world), so the fiction shares between the
    // hens' nests rather than between loose boxes.
    constraints: [
      'animalCount == $speciesCount',
      'total == animalCount * amountEach',
      'amountEach <= $eggsPerNestMax',
    ],
    promptPatterns: {
      amountEach: { textKey: 'tasks.eggs.share.each', iconId: 'egg' },
      total: { textKey: 'tasks.eggs.share.total', iconId: 'egg' },
    },
    demands: { motor: 2, load: 1 },
    divisionSemantics: 'sharing',
    interactionDemand: 'multi-drag',
    intrinsicIntegrationNote:
      'Boxes with the same count in each are what the shop takes — an uneven box is one that comes back.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      // The real chicken registry: 6 hens, and plausibility caps the eggs
      // carried per hen at 2 (registry quantityPerAnimalRange, not the
      // eggs-per-nest range).
      { animalCount: 6, amountEach: 2, total: 12 },
      { animalCount: 6, amountEach: 1, total: 6 },
    ],
    fallbackSpecies: ['chicken', 'chicken'],
    solution: { amountEach: 'total / animalCount', total: 'animalCount * amountEach' },
    familyId: 'egg-share',
    baseDifficultyBand: 1,
    speciesPool: ['chicken'],
    itemKind: 'egg',
  },
  {
    templateId: 'egg-box-groups',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['div.group.*', 'div.fact.*', 'div.concept.grouping', 'div.concept.remainder'],
    scenarioTags: ['egg-collection'],
    minigameId: 'group-making',
    containerKind: 'box',
    representationModes: ['animal-manipulative', 'neutral-manipulative', 'pictorial'],
    unknownSlots: ['groupCount', 'total'],
    variables: [
      { name: 'total', kind: 'integer', min: 6, max: 24 },
      { name: 'groupSize', kind: 'integer', min: 2, max: 6 },
      { name: 'groupCount', kind: 'integer', min: 2, max: 8 },
    ],
    constraints: ['total == groupSize * groupCount'],
    promptPatterns: {
      groupCount: { textKey: 'tasks.eggs.groups.count', iconId: 'egg' },
      total: { textKey: 'tasks.eggs.groups.total', iconId: 'egg' },
    },
    demands: { motor: 1, load: 1 },
    divisionSemantics: 'grouping',
    interactionDemand: 'multi-drag',
    intrinsicIntegrationNote:
      'Full boxes are what travels safely to the farm shop — a part-filled box lets the eggs roll.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { total: 12, groupSize: 4, groupCount: 3 },
      { total: 10, groupSize: 5, groupCount: 2 },
    ],
    fallbackSpecies: ['chicken', 'chicken'],
    solution: { groupCount: 'total / groupSize', total: 'groupSize * groupCount' },
    operandBinding: { a: 'total', b: 'groupSize', result: 'groupCount' },
    familyId: 'egg-groups',
    baseDifficultyBand: 1,
    speciesPool: ['chicken'],
    itemKind: 'egg',
  },
  {
    templateId: 'egg-crate-order',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'mult.fact.*',
      'mult.total.*',
      'mult.concept.equal-groups',
      'mult.concept.repeated-addition',
      'strategy.skip-count',
    ],
    scenarioTags: ['egg-collection'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'neutral-manipulative', 'symbolic'],
    unknownSlots: ['total'],
    variables: [
      { name: 'boxes', kind: 'integer', min: 2, max: 8 },
      { name: 'perBox', kind: 'integer', min: 1, max: 6 },
      { name: 'total', kind: 'integer', min: 2, max: 36 },
    ],
    constraints: ['total == boxes * perBox'],
    promptPatterns: {
      total: { textKey: 'tasks.eggs.crate.total', iconId: 'egg' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'The total is what the crate leaves with — count it wrong and a box travels empty.',
    difficultyFeatures: ['operand-magnitude'],
    curatedFallbacks: [
      { boxes: 4, perBox: 2, total: 8 },
      { boxes: 3, perBox: 4, total: 12 },
    ],
    fallbackSpecies: ['chicken', 'chicken'],
    solution: { total: 'boxes * perBox' },
    familyId: 'egg-crate',
    baseDifficultyBand: 1,
    speciesPool: ['chicken'],
    itemKind: 'egg',
    operandBinding: { a: 'boxes', b: 'perBox', result: 'total' },
  },

  // -------------------------------------------------------------------------
  // Counting (early adapt-down) — the count IS on screen, intentionally
  // -------------------------------------------------------------------------
  {
    templateId: 'count-eggs',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['counting.*'],
    scenarioTags: ['counting', 'egg-collection'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'animal-manipulative', 'neutral-manipulative'],
    unknownSlots: ['total'],
    variables: [{ name: 'total', kind: 'integer', min: 3, max: 12 }],
    constraints: ['total >= 3'],
    promptPatterns: {
      total: { textKey: 'tasks.counting.eggs.total', iconId: 'egg' },
    },
    demands: noDemands,
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'The count decides how many eggs go in the basket — count them all and none are left behind.',
    difficultyFeatures: ['counting'],
    curatedFallbacks: [{ total: 6 }, { total: 9 }],
    fallbackSpecies: ['chicken', 'chicken'],
    solution: { total: 'total' },
    familyId: 'count-collect',
    baseDifficultyBand: 0,
    speciesPool: ['chicken'],
    itemKind: 'egg',
    countVisible: true,
  },
  {
    templateId: 'count-carrot-pieces',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['counting.*'],
    scenarioTags: ['counting', 'feeding'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'animal-manipulative', 'neutral-manipulative'],
    unknownSlots: ['total'],
    variables: [{ name: 'total', kind: 'integer', min: 3, max: 12 }],
    constraints: ['total >= 3'],
    promptPatterns: {
      total: { textKey: 'tasks.counting.carrots.total', iconId: 'rabbit' },
    },
    demands: noDemands,
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'The count decides how many carrots go in the feed bowl for the rabbits.',
    difficultyFeatures: ['counting'],
    curatedFallbacks: [{ total: 5 }, { total: 8 }],
    fallbackSpecies: ['rabbit', 'rabbit'],
    solution: { total: 'total' },
    familyId: 'count-collect',
    baseDifficultyBand: 0,
    speciesPool: ['rabbit'],
    itemKind: 'carrot-piece',
    containerKind: 'bowl',
    countVisible: true,
  },
  // A new farm opens with a goat and a hen and no rabbit (progression slice
  // 1), so the feeding chore needs its own counting story in every pen, not
  // only the rabbit run's.
  {
    templateId: 'count-feed-scoops',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['counting.*'],
    scenarioTags: ['counting', 'feeding'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'animal-manipulative', 'neutral-manipulative'],
    unknownSlots: ['total'],
    variables: [{ name: 'total', kind: 'integer', min: 3, max: 12 }],
    constraints: ['total >= 3'],
    promptPatterns: {
      total: { textKey: 'tasks.counting.feedScoops.total', iconId: 'feed-bucket' },
    },
    demands: noDemands,
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'The count decides how many scoops of feed go in the bowl — count them all and the animals are fed.',
    difficultyFeatures: ['counting'],
    curatedFallbacks: [{ total: 4 }, { total: 7 }],
    fallbackSpecies: ['goat', 'goat'],
    solution: { total: 'total' },
    familyId: 'count-collect',
    baseDifficultyBand: 0,
    speciesPool: ['goat', 'sheep', 'donkey'],
    itemKind: 'scoop',
    containerKind: 'bowl',
    countVisible: true,
  },
  {
    templateId: 'count-grain',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['counting.*'],
    scenarioTags: ['counting', 'feeding'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'animal-manipulative', 'neutral-manipulative'],
    unknownSlots: ['total'],
    variables: [{ name: 'total', kind: 'integer', min: 3, max: 12 }],
    constraints: ['total >= 3'],
    promptPatterns: {
      total: { textKey: 'tasks.counting.grain.total', iconId: 'chicken' },
    },
    demands: noDemands,
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'The count decides how many handfuls of grain go in the bowl for the hens.',
    difficultyFeatures: ['counting'],
    curatedFallbacks: [{ total: 4 }, { total: 6 }],
    fallbackSpecies: ['chicken', 'chicken'],
    solution: { total: 'total' },
    familyId: 'count-collect',
    baseDifficultyBand: 0,
    speciesPool: ['chicken', 'duck'],
    itemKind: 'grain-handful',
    containerKind: 'bowl',
    countVisible: true,
  },

  // -------------------------------------------------------------------------
  // Feeding — addition facts (feed-order; compose the total, count on from a)
  // -------------------------------------------------------------------------
  {
    templateId: 'feed-add-more',
    // 1.0.1: first mode follows the rendered scene (G-15) — the merchant's
    // counter shows real sacks, never neutral tokens. Reordered within the
    // offered set (chore parity, S-1).
    templateVersion: '1.0.1',
    status: 'live',
    atomSelectors: [
      'add.fact.*',
      'strategy.count-on',
      'strategy.bridge-ten',
      'strategy.double',
      'strategy.near-double',
    ],
    scenarioTags: ['feeding', 'packs'],
    minigameId: 'feed-order',
    representationModes: ['pictorial', 'neutral-manipulative', 'symbolic'],
    unknownSlots: ['total'],
    variables: [
      { name: 'a', kind: 'integer', min: 1, max: 10 },
      { name: 'b', kind: 'integer', min: 1, max: 10 },
      { name: 'packSize', kind: 'integer', min: 1, max: 10 },
      { name: 'total', kind: 'integer', min: 2, max: 20 },
    ],
    constraints: ['total == a + b', 'b >= a', 'packSize == b'],
    promptPatterns: {
      total: { textKey: 'tasks.adding.order.total', iconId: 'basket' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'The composed total is what gets carried from the feed store — enough for now and for later means one trip, not two.',
    difficultyFeatures: ['aggregation', 'operand-magnitude'],
    curatedFallbacks: [
      { a: 3, b: 5, packSize: 5, total: 8 },
      { a: 6, b: 6, packSize: 6, total: 12 },
    ],
    fallbackSpecies: ['goat', 'chicken'],
    solution: { total: 'a + b' },
    familyId: 'feeding-add',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    operandBinding: { a: 'a', b: 'b', result: 'total' },
  },

  // -------------------------------------------------------------------------
  // Egg collection — addition facts (numeric retrieval; a + b = ?)
  // -------------------------------------------------------------------------
  {
    templateId: 'egg-add-nests',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [
      'add.fact.*',
      'strategy.double',
      'strategy.near-double',
      'strategy.count-on',
      'strategy.bridge-ten',
    ],
    scenarioTags: ['egg-collection', 'counting'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'symbolic', 'neutral-manipulative'],
    unknownSlots: ['total'],
    variables: [
      { name: 'a', kind: 'integer', min: 1, max: 10 },
      { name: 'b', kind: 'integer', min: 1, max: 10 },
      { name: 'total', kind: 'integer', min: 2, max: 20 },
    ],
    constraints: ['total == a + b', 'b >= a', 'a <= $nestYieldMax', 'b <= $nestYieldMax'],
    promptPatterns: {
      total: { textKey: 'tasks.adding.eggs.total', iconId: 'egg' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'Both nests go into one basket — the total is how many eggs travel to the farm shop.',
    difficultyFeatures: ['aggregation', 'operand-magnitude'],
    curatedFallbacks: [
      { a: 4, b: 5, total: 9 },
      { a: 6, b: 6, total: 12 },
    ],
    fallbackSpecies: ['chicken', 'chicken'],
    solution: { total: 'a + b' },
    familyId: 'egg-add',
    baseDifficultyBand: 1,
    speciesPool: ['chicken'],
    itemKind: 'egg',
    operandBinding: { a: 'a', b: 'b', result: 'total' },
  },

  // -------------------------------------------------------------------------
  // Egg collection — subtraction facts (numeric retrieval; a - b = ?)
  // -------------------------------------------------------------------------
  {
    templateId: 'egg-take-away',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['sub.fact.*'],
    scenarioTags: ['egg-collection'],
    minigameId: 'numeric',
    // N-17: neutral mode included — this equipment-scale fiction is the
    // egg chore's honest home for the subtraction facts the nest-capped
    // collect-remaining template cannot host.
    representationModes: ['pictorial', 'symbolic', 'neutral-manipulative'],
    unknownSlots: ['left'],
    variables: [
      { name: 'start', kind: 'integer', min: 2, max: 20 },
      { name: 'taken', kind: 'integer', min: 1, max: 19 },
      { name: 'left', kind: 'integer', min: 0, max: 19 },
    ],
    constraints: ['left == start - taken', 'taken < start'],
    promptPatterns: {
      left: { textKey: 'tasks.taking.eggs.left', iconId: 'egg' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'What leaves for the farm shop leaves the basket — knowing what is left is knowing what stays on the farm.',
    difficultyFeatures: ['take-away', 'operand-magnitude'],
    curatedFallbacks: [
      { start: 9, taken: 4, left: 5 },
      { start: 12, taken: 5, left: 7 },
    ],
    fallbackSpecies: ['chicken', 'chicken'],
    solution: { left: 'start - taken' },
    familyId: 'egg-take',
    baseDifficultyBand: 1,
    speciesPool: ['chicken'],
    itemKind: 'egg',
    operandBinding: { a: 'start', b: 'taken', result: 'left' },
  },

  // -------------------------------------------------------------------------
  // Water — subtraction facts as refill (fill-to-capacity; a - b by counting up)
  // -------------------------------------------------------------------------
  {
    templateId: 'water-refill-missing',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['sub.fact.*'],
    scenarioTags: ['water'],
    minigameId: 'fill-to-capacity',
    containerKind: 'trough',
    // N-17: water carries its own kind — the browser pass caught this fill
    // labelled and coloured as feed when the species default leaked in.
    itemKind: 'water-scoop',
    representationModes: ['neutral-manipulative', 'diagram', 'pictorial'],
    unknownSlots: ['missing'],
    variables: [
      { name: 'capacity', kind: 'integer', min: 2, max: 20 },
      { name: 'start', kind: 'integer', min: 0, max: 19 },
      { name: 'missing', kind: 'integer', min: 1, max: 20 },
    ],
    constraints: ['missing == capacity - start', 'start < capacity'],
    promptPatterns: {
      missing: { textKey: 'tasks.water.refill.missing', iconId: 'water-drop' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'Counting up from what is in the barrel to the mark IS the difference — and a full barrel waters the whole round.',
    difficultyFeatures: ['take-away', 'missing-addend'],
    curatedFallbacks: [
      { capacity: 12, start: 9, missing: 3 },
      { capacity: 10, start: 6, missing: 4 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { missing: 'capacity - start' },
    familyId: 'water-refill',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    operandBinding: { a: 'capacity', b: 'start', result: 'missing' },
  },

  // -------------------------------------------------------------------------
  // Money — coin-tray totalling (numeric; serves coin values / mixed counting)
  // -------------------------------------------------------------------------
  {
    templateId: 'money-tray-total',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['money.concept.*', 'money.count.*', 'money.total.*'],
    scenarioTags: ['settlement', 'counting'],
    minigameId: 'numeric',
    representationModes: ['pictorial', 'neutral-manipulative', 'symbolic'],
    unknownSlots: ['total'],
    variables: [
      { name: 'denomValue', kind: 'minor', min: 1, max: 200 },
      { name: 'coinCount', kind: 'integer', min: 2, max: 10 },
      { name: 'total', kind: 'minor', min: 2, max: 2000 },
    ],
    constraints: ['total == denomValue * coinCount', 'total <= $settlementCapMinor'],
    promptPatterns: {
      total: { textKey: 'tasks.money.tray.total', iconId: 'coin' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'The tray total is real takings — what the child counts is what reaches the wallet.',
    difficultyFeatures: ['money', 'operand-magnitude'],
    curatedFallbacks: [
      { denomValue: 10, coinCount: 5, total: 50 },
      { denomValue: 20, coinCount: 4, total: 80 },
    ],
    solution: { total: 'denomValue * coinCount' },
    familyId: 'money-tray',
    baseDifficultyBand: 1,
    itemKind: 'coin',
    moneySlots: ['denomValue'],
    faceSlots: ['denomValue'],
  },

  // -------------------------------------------------------------------------
  // Money — make an amount with one coin kind (numeric; making amounts)
  // -------------------------------------------------------------------------
  {
    templateId: 'money-make-price',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['money.make.*', 'money.pay.*'],
    scenarioTags: ['shop', 'settlement'],
    minigameId: 'numeric',
    representationModes: ['neutral-manipulative', 'pictorial', 'symbolic'],
    unknownSlots: ['coinsNeeded'],
    variables: [
      { name: 'denomA', kind: 'minor', min: 10, max: 200 },
      { name: 'coinsNeeded', kind: 'integer', min: 2, max: 10 },
      { name: 'price', kind: 'minor', min: 20, max: 2000 },
    ],
    constraints: ['price == coinsNeeded * denomA', 'price <= $settlementCapMinor'],
    promptPatterns: {
      coinsNeeded: { textKey: 'tasks.money.make.count', iconId: 'coin' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'Making the amount exactly is what the stall takes — the right handful of coins settles the trade.',
    difficultyFeatures: ['money', 'grouping'],
    curatedFallbacks: [
      { denomA: 50, coinsNeeded: 4, price: 200 },
      { denomA: 20, coinsNeeded: 5, price: 100 },
    ],
    solution: { coinsNeeded: 'price / denomA' },
    familyId: 'money-make',
    baseDifficultyBand: 2,
    itemKind: 'coin',
    moneySlots: ['denomA', 'price'],
    faceSlots: ['denomA'],
  },

  // -------------------------------------------------------------------------
  // Money — what comes back (numeric; giving change, count-up strategy)
  // -------------------------------------------------------------------------
  {
    templateId: 'money-change-back',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['money.change.*', 'strategy.change.*'],
    scenarioTags: ['shop', 'settlement'],
    minigameId: 'numeric',
    representationModes: ['symbolic', 'neutral-manipulative'],
    unknownSlots: ['change'],
    variables: [
      { name: 'price', kind: 'minor', min: 5, max: 1995, step: 5 },
      { name: 'denomPaid', kind: 'minor', min: 50, max: 1000 },
      { name: 'change', kind: 'minor', min: 5, max: 1995, step: 5 },
    ],
    constraints: ['denomPaid > price', 'change == denomPaid - price'],
    promptPatterns: {
      change: { textKey: 'tasks.money.change.back', iconId: 'coin' },
    },
    demands: { load: 2 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'What comes back joins the wallet — counting up from the price protects tomorrow’s spending money.',
    difficultyFeatures: ['money', 'multi-step'],
    curatedFallbacks: [
      { price: 150, denomPaid: 200, change: 50 },
      { price: 80, denomPaid: 100, change: 20 },
    ],
    solution: { change: 'denomPaid - price' },
    familyId: 'money-change',
    baseDifficultyBand: 3,
    itemKind: 'coin',
    moneySlots: ['price', 'denomPaid'],
  },

  // -------------------------------------------------------------------------
  // Money — swap big coins for small (numeric; unitising and notation)
  // -------------------------------------------------------------------------
  {
    templateId: 'money-swap-units',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['money.unitise.*', 'money.notation.*'],
    scenarioTags: ['settlement', 'shop'],
    minigameId: 'numeric',
    representationModes: ['neutral-manipulative', 'symbolic'],
    unknownSlots: ['countSwap'],
    variables: [
      { name: 'denomA', kind: 'minor', min: 10, max: 200 },
      { name: 'denomB', kind: 'minor', min: 1, max: 100 },
      { name: 'countSwap', kind: 'integer', min: 2, max: 20 },
    ],
    constraints: ['countSwap == denomA / denomB', 'denomA != denomB'],
    promptPatterns: {
      countSwap: { textKey: 'tasks.money.swap.count', iconId: 'coin' },
    },
    demands: { load: 2 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'Swapping a big coin into small ones keeps the till able to give change — same money, different pieces.',
    difficultyFeatures: ['money', 'unitising'],
    curatedFallbacks: [
      { denomA: 100, denomB: 10, countSwap: 10 },
      { denomA: 20, denomB: 5, countSwap: 4 },
    ],
    solution: { countSwap: 'denomA / denomB' },
    familyId: 'money-swap',
    baseDifficultyBand: 2,
    itemKind: 'coin',
    moneySlots: ['denomA', 'denomB'],
    faceSlots: ['denomA', 'denomB'],
  },

  // -------------------------------------------------------------------------
  // Settlement — counting tier (count the coins in the value box)
  // -------------------------------------------------------------------------
  {
    templateId: 'settle-count-coins',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['money.count.*', 'counting.*'],
    scenarioTags: ['settlement'],
    minigameId: 'settlement',
    representationModes: ['neutral-manipulative', 'pictorial'],
    unknownSlots: ['total'],
    variables: [
      { name: 'denomValue', kind: 'minor', min: 1, max: 200 },
      { name: 'coinCount', kind: 'integer', min: 2, max: 10 },
      { name: 'total', kind: 'minor', min: 2, max: 2000 },
    ],
    constraints: ['total == denomValue * coinCount', 'total <= $settlementCapMinor'],
    promptPatterns: {
      total: { textKey: 'tasks.settlement.count.total', iconId: 'coin' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      "Totalling the value box is how the day's takings reach the wallet — the amount counted is the amount banked.",
    difficultyFeatures: ['money', 'operand-magnitude'],
    curatedFallbacks: [
      { denomValue: 10, coinCount: 5, total: 50 },
      { denomValue: 20, coinCount: 4, total: 80 },
    ],
    solution: { total: 'denomValue * coinCount' },
    familyId: 'settlement-counting',
    baseDifficultyBand: 1,
    itemKind: 'coin',
    moneySlots: ['denomValue'],
    faceSlots: ['denomValue'],
  },

  // -------------------------------------------------------------------------
  // Settlement — grouped tier ("n visitors left a and m left b — altogether?")
  // -------------------------------------------------------------------------
  {
    templateId: 'settle-grouped',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['money.total.grouped', 'money.total.*'],
    scenarioTags: ['settlement'],
    minigameId: 'settlement',
    representationModes: ['diagram', 'symbolic', 'neutral-manipulative'],
    unknownSlots: ['total'],
    variables: [
      { name: 'n', kind: 'integer', min: 2, max: 4 },
      { name: 'denomA', kind: 'minor', min: 20, max: 200 },
      { name: 'm', kind: 'integer', min: 2, max: 4 },
      { name: 'denomB', kind: 'minor', min: 10, max: 200 },
      { name: 'total', kind: 'minor', min: 50, max: 2000 },
    ],
    constraints: [
      'total == n * denomA + m * denomB',
      'denomA != denomB',
      'total <= $settlementCapMinor',
    ],
    promptPatterns: {
      total: { textKey: 'tasks.settlement.grouped.total', iconId: 'coin' },
    },
    distractorModels: ['count_by_wrong_group', 'operation_confusion', 'off_by_one'],
    demands: { load: 2, distractorLoad: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'The grouped totalling IS the till: the child banks what the visitor groups actually left.',
    difficultyFeatures: ['money', 'multi-step'],
    curatedFallbacks: [
      { n: 2, denomA: 200, m: 3, denomB: 100, total: 700 },
      { n: 3, denomA: 100, m: 2, denomB: 50, total: 400 },
    ],
    solution: { total: 'n * denomA + m * denomB' },
    familyId: 'settlement-grouped',
    baseDifficultyBand: 2,
    itemKind: 'coin',
    moneySlots: ['denomA', 'denomB'],
    faceSlots: ['denomA', 'denomB'],
  },

  // -------------------------------------------------------------------------
  // Settlement — stretch tier (compare with yesterday)
  // -------------------------------------------------------------------------
  {
    templateId: 'settle-compare',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['money.compare.*', 'addsub.diff.*'],
    scenarioTags: ['settlement'],
    minigameId: 'settlement',
    representationModes: ['symbolic', 'diagram'],
    unknownSlots: ['difference'],
    variables: [
      { name: 'today', kind: 'minor', min: 100, max: 2000, step: 50 },
      { name: 'yesterday', kind: 'minor', min: 100, max: 2000, step: 50 },
      { name: 'difference', kind: 'minor', min: 50, max: 1900, step: 50 },
    ],
    constraints: ['difference == today - yesterday', 'today > yesterday'],
    promptPatterns: {
      difference: { textKey: 'tasks.settlement.compare.more', iconId: 'coin' },
    },
    demands: { load: 2 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      "Comparing today's box with yesterday's is how the farm notices a good day — the difference is real takings.",
    difficultyFeatures: ['money', 'multi-step', 'comparison'],
    curatedFallbacks: [
      { today: 900, yesterday: 600, difference: 300 },
      { today: 1200, yesterday: 750, difference: 450 },
    ],
    solution: { difference: 'today - yesterday' },
    familyId: 'settlement-compare',
    baseDifficultyBand: 3,
    itemKind: 'coin',
    moneySlots: ['today', 'yesterday'],
  },

  // -------------------------------------------------------------------------
  // Wholesaler — rate over days ("2 bags a day — how many for the week?")
  // -------------------------------------------------------------------------
  {
    templateId: 'wholesale-rate-days',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['mult.fact.*', 'rate.*'],
    scenarioTags: ['wholesaler', 'rate'],
    minigameId: 'wholesaler',
    representationModes: ['diagram', 'symbolic'],
    unknownSlots: ['totalBags'],
    variables: [
      { name: 'bagsPerDay', kind: 'integer', min: 1, max: 3 },
      { name: 'days', kind: 'integer', min: 2, max: 7 },
      { name: 'totalBags', kind: 'integer', min: 2, max: 21 },
    ],
    constraints: ['totalBags == bagsPerDay * days', 'bagsPerDay == $herdBagsPerDay'],
    promptPatterns: {
      totalBags: { textKey: 'tasks.wholesaler.rate.total', iconId: 'bag' },
    },
    demands: { load: 2 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'The order the child places is what the van delivers — order enough and the feed store stays stocked all week.',
    difficultyFeatures: ['rate', 'multi-step'],
    curatedFallbacks: [
      { bagsPerDay: 2, days: 7, totalBags: 14 },
      { bagsPerDay: 1, days: 5, totalBags: 5 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { totalBags: 'bagsPerDay * days' },
    familyId: 'wholesale-rate',
    baseDifficultyBand: 2,
    speciesPool: careSpecies,
    itemKind: 'bag',
  },

  // -------------------------------------------------------------------------
  // Wholesaler — capacity in jugfuls ("trough holds 12, jug holds 3")
  // -------------------------------------------------------------------------
  {
    templateId: 'wholesale-jugs',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['div.group.*', 'div.fact.*'],
    scenarioTags: ['wholesaler', 'water'],
    minigameId: 'wholesaler',
    representationModes: ['diagram', 'neutral-manipulative'],
    unknownSlots: ['jugCount'],
    variables: [
      { name: 'capacity', kind: 'integer', min: 4, max: 20 },
      { name: 'jugSize', kind: 'integer', min: 2, max: 4 },
      { name: 'jugCount', kind: 'integer', min: 2, max: 10 },
    ],
    constraints: ['capacity == $troughCapacity', 'jugCount == capacity / jugSize'],
    promptPatterns: {
      jugCount: { textKey: 'tasks.wholesaler.jugs.count', iconId: 'water-drop' },
    },
    demands: { load: 1 },
    divisionSemantics: 'grouping',
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'Knowing how many jugfuls fill the trough is what makes the water round one trip instead of three.',
    difficultyFeatures: ['capacity', 'grouping'],
    curatedFallbacks: [
      { capacity: 10, jugSize: 2, jugCount: 5 }, // goat trough is 10 (only 2s divide it within 2-4)
      { capacity: 10, jugSize: 2, jugCount: 5 }, // rabbit trough is 10
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { jugCount: 'capacity / jugSize' },
    familyId: 'wholesale-capacity',
    baseDifficultyBand: 2,
    speciesPool: careSpecies,
    itemKind: 'jug',
  },

  // -------------------------------------------------------------------------
  // Wholesaler — supply duration ("5 bags left, use 2 a day")
  // -------------------------------------------------------------------------
  {
    templateId: 'wholesale-days-left',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['div.group.*', 'div.fact.*', 'rate.*'],
    scenarioTags: ['wholesaler', 'rate'],
    minigameId: 'wholesaler',
    representationModes: ['diagram', 'symbolic'],
    unknownSlots: ['daysLeft'],
    variables: [
      { name: 'bagsLeft', kind: 'integer', min: 2, max: 12 },
      { name: 'perDay', kind: 'integer', min: 1, max: 3 },
      { name: 'daysLeft', kind: 'integer', min: 1, max: 12 },
    ],
    constraints: ['daysLeft == bagsLeft / perDay', 'perDay == $herdBagsPerDay'],
    promptPatterns: {
      daysLeft: { textKey: 'tasks.wholesaler.days.count', iconId: 'bag' },
    },
    demands: { load: 2 },
    divisionSemantics: 'grouping',
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'Working out how long the bags last decides when to order — run the sums right and the animals never wait on a delivery.',
    difficultyFeatures: ['rate', 'multi-step'],
    curatedFallbacks: [
      { bagsLeft: 6, perDay: 2, daysLeft: 3 },
      { bagsLeft: 5, perDay: 1, daysLeft: 5 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { daysLeft: 'bagsLeft / perDay' },
    familyId: 'wholesale-supply',
    baseDifficultyBand: 2,
    speciesPool: careSpecies,
    itemKind: 'bag',
  },

  // -------------------------------------------------------------------------
  // Purchase — pay with coins ("costs {price}; paying with {denomA} coins")
  // -------------------------------------------------------------------------
  {
    templateId: 'purchase-pay-coins',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['money.pay.*', 'money.make.*', 'money.total.*', 'div.fact.*'],
    scenarioTags: ['purchase', 'shop'],
    minigameId: 'purchase',
    representationModes: ['neutral-manipulative', 'pictorial'],
    unknownSlots: ['coinsNeeded'],
    variables: [
      { name: 'denomA', kind: 'minor', min: 10, max: 200 },
      { name: 'coinsNeeded', kind: 'integer', min: 2, max: 5 },
      { name: 'price', kind: 'minor', min: 20, max: 2000 },
    ],
    constraints: ['price == coinsNeeded * denomA', 'price <= $settlementCapMinor'],
    promptPatterns: {
      coinsNeeded: { textKey: 'tasks.purchase.pay.count', iconId: 'coin' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'Counting out the coins is the purchase itself — the right handful buys the decoration the child chose.',
    difficultyFeatures: ['money', 'grouping'],
    curatedFallbacks: [
      { denomA: 50, coinsNeeded: 4, price: 200 },
      { denomA: 20, coinsNeeded: 5, price: 100 },
    ],
    solution: { coinsNeeded: 'price / denomA' },
    familyId: 'purchase-pay',
    baseDifficultyBand: 2,
    itemKind: 'coin',
    moneySlots: ['denomA', 'price'],
    faceSlots: ['denomA'],
  },

  // -------------------------------------------------------------------------
  // Purchase — check the change
  // -------------------------------------------------------------------------
  {
    templateId: 'purchase-check-change',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['money.change.*', 'addsub.diff.*'],
    scenarioTags: ['purchase', 'shop'],
    minigameId: 'purchase',
    representationModes: ['symbolic', 'neutral-manipulative'],
    unknownSlots: ['change'],
    variables: [
      { name: 'price', kind: 'minor', min: 5, max: 195, step: 5 },
      { name: 'denomPaid', kind: 'minor', min: 50, max: 100000 },
      { name: 'change', kind: 'minor', min: 5, max: 1995, step: 5 },
    ],
    constraints: ['denomPaid > price', 'change == denomPaid - price'],
    promptPatterns: {
      change: { textKey: 'tasks.purchase.change.amount', iconId: 'coin' },
    },
    demands: { load: 2 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'Checking the change protects the wallet — what comes back joins tomorrow’s spending money.',
    difficultyFeatures: ['money', 'multi-step'],
    curatedFallbacks: [
      { price: 150, denomPaid: 200, change: 50 },
      { price: 80, denomPaid: 100, change: 20 },
    ],
    solution: { change: 'denomPaid - price' },
    familyId: 'purchase-change',
    baseDifficultyBand: 3,
    itemKind: 'coin',
    moneySlots: ['price', 'denomPaid'],
  },
] as const

/** The live registry: hand-authored base set plus the per-minigame extension files. */
export const templates: readonly AuthoredTemplate[] = [...baseTemplates, ...extensionTemplates]
