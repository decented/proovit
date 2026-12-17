/**
 * Task templates for the `tens-frame` minigame — conventions per
 * src/content/templates.ts header.
 *
 * Nest-box bonds: a frame (10 or 20 cells) part-filled; the unknown is
 * always the missing addend (capacity - have) — number bonds / missing
 * addend to 10 or to 20, exactly the shape src/content/templates.ts already
 * serves with fill-to-capacity (feed-bowl-bonds, water-fill-bonds,
 * muck-barrow-bonds, egg-basket-bonds). These four add a second, tens-frame
 * presentation of the SAME atoms in every chore's own fiction — variable names, constraint shape and representation
 * set are kept identical to those templates so chore/representation parity
 * (tests/chore-scenario.test.ts) holds by construction.
 */

import type { AuthoredTemplate } from '@core/generator/authoring'

const atomSelectors = [
  'bonds.*',
  'strategy.bonds.*',
  'addsub.missing.*',
  'counting.compose.*',
  'counting.cardinality.*',
]

const representationModes: AuthoredTemplate['representationModes'] = [
  'neutral-manipulative',
  'diagram',
  'pictorial',
]

const variables: AuthoredTemplate['variables'] = [
  { name: 'capacity', kind: 'integer', min: 4, max: 20 },
  { name: 'have', kind: 'integer', min: 0, max: 19 },
  { name: 'missing', kind: 'integer', min: 1, max: 20 },
]

// Frames of 5, 10 and 20 are the ones a child can see as a unit; an odd-sized
// frame (4, 9, 12) is only posed when ten of it is already in (the derive-ten
// shape: "takes 16, 10 already in").
const constraints = [
  'missing == capacity - have',
  'have < capacity',
  'capacity == 5 || capacity == 10 || capacity == 20 || have == 10',
]
const solution = { missing: 'capacity - have' }

export const tensFrameTemplates: readonly AuthoredTemplate[] = [
  // -------------------------------------------------------------------------
  // Egg collection — the nest box
  // -------------------------------------------------------------------------
  {
    templateId: 'tens-frame-egg-box',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors,
    scenarioTags: ['egg-collection'],
    minigameId: 'tens-frame',
    representationModes,
    unknownSlots: ['missing'],
    variables,
    constraints,
    promptPatterns: {
      missing: { textKey: 'tasks.tensFrame.eggBox.missing', iconId: 'egg' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'Filling the nest box to the line is what makes it ready to collect — short of it and the box waits another round.',
    difficultyFeatures: ['missing-addend'],
    curatedFallbacks: [
      { capacity: 10, have: 6, missing: 4 },
      { capacity: 16, have: 10, missing: 6 },
      { capacity: 20, have: 13, missing: 7 },
    ],
    operandBinding: { a: 'missing', b: 'have', result: 'capacity' },
    solution,
    familyId: 'tens-frame-egg-box',
    baseDifficultyBand: 1,
    itemKind: 'egg',
  },

  // -------------------------------------------------------------------------
  // Feeding — the feed tray
  // -------------------------------------------------------------------------
  {
    templateId: 'tens-frame-feed-tray',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors,
    scenarioTags: ['feeding'],
    minigameId: 'tens-frame',
    representationModes,
    unknownSlots: ['missing'],
    variables,
    constraints,
    promptPatterns: {
      missing: { textKey: 'tasks.tensFrame.feedTray.missing', iconId: 'feed-bucket' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'A tray filled to the line is a full round of feed — short of it and an animal waits.',
    difficultyFeatures: ['missing-addend'],
    curatedFallbacks: [
      { capacity: 10, have: 7, missing: 3 },
      { capacity: 14, have: 10, missing: 4 },
      { capacity: 20, have: 11, missing: 9 },
    ],
    operandBinding: { a: 'missing', b: 'have', result: 'capacity' },
    solution,
    familyId: 'tens-frame-feed-tray',
    baseDifficultyBand: 1,
    itemKind: 'scoop',
  },

  // -------------------------------------------------------------------------
  // Water — the bottle crate
  // -------------------------------------------------------------------------
  {
    templateId: 'tens-frame-bottle-crate',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors,
    scenarioTags: ['water'],
    minigameId: 'tens-frame',
    representationModes,
    unknownSlots: ['missing'],
    variables,
    constraints,
    promptPatterns: {
      missing: { textKey: 'tasks.tensFrame.bottleCrate.missing', iconId: 'water-drop' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'A crate filled to the line is what the round carries out — short of it and a trough goes without.',
    difficultyFeatures: ['missing-addend'],
    curatedFallbacks: [
      { capacity: 10, have: 4, missing: 6 },
      { capacity: 13, have: 10, missing: 3 },
      { capacity: 20, have: 16, missing: 4 },
    ],
    operandBinding: { a: 'missing', b: 'have', result: 'capacity' },
    solution,
    familyId: 'tens-frame-bottle-crate',
    baseDifficultyBand: 1,
    itemKind: 'jug',
  },

  // -------------------------------------------------------------------------
  // Mucking out — the straw rack
  // -------------------------------------------------------------------------
  {
    templateId: 'tens-frame-straw-rack',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors,
    scenarioTags: ['mucking-out'],
    minigameId: 'tens-frame',
    representationModes,
    unknownSlots: ['missing'],
    variables,
    constraints,
    promptPatterns: {
      missing: { textKey: 'tasks.tensFrame.strawRack.missing', iconId: 'broom' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'A rack filled to the line is fresh bedding for the whole stall — short of it and part of it stays bare.',
    difficultyFeatures: ['missing-addend'],
    curatedFallbacks: [
      { capacity: 10, have: 2, missing: 8 },
      { capacity: 12, have: 10, missing: 2 },
      { capacity: 20, have: 9, missing: 11 },
    ],
    operandBinding: { a: 'missing', b: 'have', result: 'capacity' },
    solution,
    familyId: 'tens-frame-straw-rack',
    baseDifficultyBand: 1,
    itemKind: 'straw-bundle',
  },
]
