import { careSpecies } from '@content/animals';
/**
 * Task templates for the `muck-clearing` minigame — conventions per
 * src/content/templates.ts header.
 *
 * Fiction: the pen floor has poos; scoop them into the wheelbarrow. Three
 * families, one per interaction mode:
 *  - muck-clear-count — count family (cardinality/subitise); tap each poo.
 *  - muck-clear-left — subtraction family; T shown, some already gone,
 *    "how many still to scoop?" (tap-remaining or keypad).
 *  - muck-clear-trips — division (grouping/quotative); the barrow holds a
 *    fixed load per trip, the child states the trip count.
 *
 * `minigameId: 'muck-clearing'` is not yet a member of the frozen
 * `TaskTemplate['minigameId']` union (src/core/types.ts) — the cast below
 * covers that until the union is extended.
 */

import type { AuthoredTemplate } from '@core/generator/authoring'
import { ask, counting, equalGroups, parts } from '@core/generator/algebra'
import type { TaskTemplate } from '@core/types'
import { countSelectors } from './counting'

const muckClearingId = 'muck-clearing'

export const muckClearingTemplates: readonly AuthoredTemplate[] = [
  // -------------------------------------------------------------------------
  // count — tap each poo to scoop it; tally is the answer.
  // -------------------------------------------------------------------------
  {
    templateId: 'muck-clear-count',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: countSelectors,
    scenarioTags: ['mucking-out', 'counting'],
    minigameId: muckClearingId,
    representationModes: ['pictorial', 'neutral-manipulative', 'animal-manipulative'],
    ...ask(counting, 'total'),
    variables: [{ name: 'total', kind: 'integer', min: 3, max: 12 }],
    constraints: ['total >= 3'],
    promptPatterns: {
      total: { textKey: 'tasks.mucking.poos.count', iconId: 'broom' },
    },
    demands: {},
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'Every poo scooped into the barrow is one that will not sour the straw — the pen only counts as clean once the floor is bare.',
    difficultyFeatures: ['counting'],
    curatedFallbacks: [{ total: 5 }, { total: 8 }],
    fallbackSpecies: ['goat', 'rabbit'],
    familyId: 'muck-clear-count',
    baseDifficultyBand: 0,
    speciesPool: careSpecies,
    itemKind: 'dropping',
    countVisible: true,
  },

  // -------------------------------------------------------------------------
  // left — T poos shown, some already scooped (faded/gone); how many are
  // still to scoop? Tap the remaining ones or state the count on a keypad.
  // -------------------------------------------------------------------------
  {
    templateId: 'muck-clear-left',
    // 1.0.1: the first mode is the truth of the scene (G-15) — this view is
    // the real pen with real poos, so it must never stamp the neutral rung.
    // Reordered within the offered set (chore parity, S-1): pictorial is the
    // nearest truth already on offer.
    templateVersion: '1.0.1',
    status: 'live',
    atomSelectors: ['sub.fact.*', 'addsub.diff.*'],
    scenarioTags: ['mucking-out'],
    minigameId: muckClearingId,
    representationModes: ['pictorial', 'diagram', 'neutral-manipulative'],
    ...ask(parts('scooped', 'left'), 'left'),
    variables: [
      { name: 'total', kind: 'integer', min: 4, max: 20 },
      { name: 'scooped', kind: 'integer', min: 0, max: 19 },
      { name: 'left', kind: 'integer', min: 1, max: 20 },
    ],
    constraints: ['left == total - scooped', 'scooped < total'],
    promptPatterns: {
      left: { textKey: 'tasks.mucking.poos.left', iconId: 'broom' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'What is still on the floor is what the barrow has not taken yet — the pen is not clean until none are left to scoop.',
    difficultyFeatures: ['take-away', 'missing-addend'],
    curatedFallbacks: [
      { total: 10, scooped: 6, left: 4 },
      { total: 12, scooped: 8, left: 4 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    familyId: 'muck-clear-left',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'dropping',
    operandBinding: { a: 'total', b: 'scooped', result: 'left' },
  },

  // -------------------------------------------------------------------------
  // trips — the barrow holds a fixed load per trip; how many trips clears
  // the lot? Direct-answer: the child states the trip count, then watches
  // the barrow do that many trips (exact multiples only — no remainder).
  // -------------------------------------------------------------------------
  {
    templateId: 'muck-clear-trips',
    // 1.0.1: first mode follows the rendered scene (G-15) — see muck-clear-left.
    templateVersion: '1.0.1',
    status: 'live',
    atomSelectors: ['div.group.*', 'div.fact.*', 'div.concept.grouping'],
    scenarioTags: ['mucking-out'],
    minigameId: muckClearingId,
    representationModes: ['pictorial', 'neutral-manipulative'],
    ...ask(equalGroups('trips', 'perTrip'), 'trips'),
    variables: [
      { name: 'total', kind: 'integer', min: 6, max: 24 },
      { name: 'perTrip', kind: 'integer', min: 2, max: 6 },
      { name: 'trips', kind: 'integer', min: 2, max: 8 },
    ],
    constraints: ['total == perTrip * trips'],
    promptPatterns: {
      trips: { textKey: 'tasks.mucking.poos.trips', iconId: 'broom' },
    },
    demands: { load: 1 },
    divisionSemantics: 'grouping',
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'Each trip the barrow carries the same load out to the muck heap — the pen is only clear once every trip has gone.',
    difficultyFeatures: ['operand-magnitude'],
    curatedFallbacks: [
      { total: 12, perTrip: 4, trips: 3 },
      { total: 10, perTrip: 5, trips: 2 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    familyId: 'muck-clear-trips',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'dropping',
  },
]
