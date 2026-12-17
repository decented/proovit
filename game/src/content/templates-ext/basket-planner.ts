import { careSpecies } from '@content/animals';
/**
 * Task templates for the `basket-planner` minigame — conventions per src/content/templates.ts header.
 *
 * The direct-answer group game: "P {items}, k to a basket — how many
 * baskets?" (unknown `groups`), and its reverse "N baskets, P {items} — how
 * many in each?" (unknown `perGroup`). The child never moves an item by
 * hand: they set the unknown side on a stepper, then press "Share them out"
 * and the items deal themselves in. One template family, one per chore
 * fiction, so every chore hosts it in its own
 * story: eggs -> baskets, feed scoops -> buckets, water scoops -> pails,
 * straw bundles -> barrow loads.
 *
 * `minigameId: 'basket-planner'` is not yet a member of the frozen
 * `TaskTemplate['minigameId']` union (src/core/types.ts) — the cast below
 * covers that until the union is extended.
 *
 * N-81: each chore's basket job is two templates. `-share` asks how many go
 * in each basket (`perGroup`) and credits sharing; `-group` asks how many
 * baskets (`groups`) and credits grouping. One template used to carry both
 * unknowns and both concept selectors, so a "how many buckets?" job could be
 * recorded as sharing. Splitting lets each declare its `divisionSemantics`.
 * Both halves keep the original prompt keys, so the words are unchanged.
 */

import type { AuthoredTemplate } from '@core/generator/authoring'
import type { TaskTemplate } from '@core/types'

const basketPlannerId = 'basket-planner'

const SHARE_SELECTORS = ['div.share.*', 'div.fact.*', 'div.concept.sharing']
const GROUP_SELECTORS = ['div.group.*', 'div.fact.*', 'div.concept.grouping']

/** One authored basket job → its sharing half and its grouping half. */
function splitBasket(t: AuthoredTemplate): AuthoredTemplate[] {
  const half = (kind: 'share' | 'group'): AuthoredTemplate => {
    const slot = kind === 'share' ? 'perGroup' : 'groups'
    return {
      ...t,
      templateId: `${t.templateId}-${kind}`,
      atomSelectors: kind === 'share' ? SHARE_SELECTORS : GROUP_SELECTORS,
      divisionSemantics: kind === 'share' ? 'sharing' : 'grouping',
      unknownSlots: [slot],
      promptPatterns: { [slot]: t.promptPatterns[slot]! },
      solution: { [slot]: t.solution[slot]! },
    }
  }
  return [half('share'), half('group')]
}

const authoredBaskets: readonly AuthoredTemplate[] = [
  // -------------------------------------------------------------------------
  // Egg collection — eggs into baskets.
  // -------------------------------------------------------------------------
  {
    templateId: 'basket-eggs',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [],
    scenarioTags: ['egg-collection'],
    minigameId: basketPlannerId,
    containerKind: 'basket',
    representationModes: ['neutral-manipulative', 'pictorial'],
    unknownSlots: ['groups', 'perGroup'],
    variables: [
      { name: 'total', kind: 'integer', min: 6, max: 24 },
      { name: 'perGroup', kind: 'integer', min: 2, max: 6 },
      { name: 'groups', kind: 'integer', min: 2, max: 8 },
    ],
    constraints: ['total == groups * perGroup'],
    promptPatterns: {
      groups: { textKey: 'tasks.eggs.baskets.groups', iconId: 'egg' },
      perGroup: { textKey: 'tasks.eggs.baskets.perGroup', iconId: 'egg' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'A basket set out right is one the shop can take — too few and eggs are left on the bench, too many and a basket goes out empty.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { total: 12, groups: 4, perGroup: 3 },
      { total: 18, groups: 6, perGroup: 3 },
    ],
    fallbackSpecies: ['chicken', 'chicken'],
    solution: { groups: 'total / perGroup', perGroup: 'total / groups' },
    familyId: 'basket-eggs',
    baseDifficultyBand: 1,
    speciesPool: ['chicken'],
    itemKind: 'egg',
  },

  // -------------------------------------------------------------------------
  // Feeding — feed scoops into buckets.
  // -------------------------------------------------------------------------
  {
    templateId: 'basket-feed-scoops',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [],
    scenarioTags: ['feeding'],
    minigameId: basketPlannerId,
    containerKind: 'bucket',
    representationModes: ['neutral-manipulative', 'pictorial'],
    unknownSlots: ['groups', 'perGroup'],
    variables: [
      { name: 'total', kind: 'integer', min: 6, max: 24 },
      { name: 'perGroup', kind: 'integer', min: 2, max: 6 },
      { name: 'groups', kind: 'integer', min: 2, max: 8 },
    ],
    constraints: ['total == groups * perGroup'],
    promptPatterns: {
      groups: { textKey: 'tasks.feeding.baskets.groups', iconId: 'feed-bucket' },
      perGroup: { textKey: 'tasks.feeding.baskets.perGroup', iconId: 'feed-bucket' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'A bucket filled right carries straight to a pen — too few buckets and feed is left on the bench, too many and one goes out empty.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { total: 12, groups: 4, perGroup: 3 },
      { total: 10, groups: 5, perGroup: 2 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { groups: 'total / perGroup', perGroup: 'total / groups' },
    familyId: 'basket-feed',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'scoop',
  },

  // -------------------------------------------------------------------------
  // Water — scoops of water into pails.
  // -------------------------------------------------------------------------
  {
    templateId: 'basket-water-scoops',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [],
    scenarioTags: ['water'],
    minigameId: basketPlannerId,
    containerKind: 'pail',
    representationModes: ['neutral-manipulative', 'pictorial'],
    unknownSlots: ['groups', 'perGroup'],
    variables: [
      { name: 'total', kind: 'integer', min: 6, max: 24 },
      { name: 'perGroup', kind: 'integer', min: 2, max: 6 },
      { name: 'groups', kind: 'integer', min: 2, max: 8 },
    ],
    constraints: ['total == groups * perGroup'],
    promptPatterns: {
      groups: { textKey: 'tasks.water.baskets.groups', iconId: 'water-drop' },
      perGroup: { textKey: 'tasks.water.baskets.perGroup', iconId: 'water-drop' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'A pail filled right is one trip to a trough — too few pails and water is left on the bench, too many and one goes out empty.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { total: 12, groups: 4, perGroup: 3 },
      { total: 10, groups: 5, perGroup: 2 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { groups: 'total / perGroup', perGroup: 'total / groups' },
    familyId: 'basket-water',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'water-scoop',
  },

  // -------------------------------------------------------------------------
  // Mucking out — straw bundles into barrow loads.
  // -------------------------------------------------------------------------
  {
    templateId: 'basket-straw-bundles',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [],
    scenarioTags: ['mucking-out'],
    minigameId: basketPlannerId,
    containerKind: 'barrow',
    representationModes: ['neutral-manipulative', 'pictorial'],
    unknownSlots: ['groups', 'perGroup'],
    variables: [
      { name: 'total', kind: 'integer', min: 6, max: 24 },
      { name: 'perGroup', kind: 'integer', min: 2, max: 6 },
      { name: 'groups', kind: 'integer', min: 2, max: 8 },
    ],
    constraints: ['total == groups * perGroup'],
    promptPatterns: {
      groups: { textKey: 'tasks.mucking.baskets.groups', iconId: 'broom' },
      perGroup: { textKey: 'tasks.mucking.baskets.perGroup', iconId: 'broom' },
    },
    demands: { load: 1 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote:
      'A barrow load planned right clears in one run — too few loads and straw is left on the bench, too many and one goes out empty.',
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [
      { total: 12, groups: 4, perGroup: 3 },
      { total: 10, groups: 5, perGroup: 2 },
    ],
    fallbackSpecies: ['goat', 'rabbit'],
    solution: { groups: 'total / perGroup', perGroup: 'total / groups' },
    familyId: 'basket-straw',
    baseDifficultyBand: 1,
    speciesPool: careSpecies,
    itemKind: 'straw-bundle',
  },
]

export const basketPlannerTemplates: readonly AuthoredTemplate[] = authoredBaskets.flatMap(splitBasket)
