/**
 * Only full containers go on the cart. The child finds what stays in the
 * source vessel. These are packing capacities, independent of the herd or
 * a particular animal's ration. Ordinary grouping jobs divide exactly.
 */
import type { AuthoredTemplate } from '@core/generator/authoring'
import { ask, remainder } from '@core/generator/algebra'

const packing = [
  { chore: 'feeding', slug: 'feed', itemKind: 'scoop', containerKind: 'crate', textKey: 'tasks.feeding.groups.remainder', iconId: 'feed-bucket' },
  { chore: 'water', slug: 'water', itemKind: 'water-scoop', containerKind: 'bucket', textKey: 'tasks.water.groups.remainder', iconId: 'water-drop' },
  { chore: 'mucking-out', slug: 'muck', itemKind: 'bedding-bale', containerKind: 'crate', textKey: 'tasks.mucking.sacks.remainder', iconId: 'broom' },
  { chore: 'egg-collection', slug: 'egg', itemKind: 'egg', containerKind: 'box', textKey: 'tasks.eggs.groups.remainder', iconId: 'egg' },
] as const

export const remainderTemplates: readonly AuthoredTemplate[] = packing.map(p => ({
  templateId: `${p.slug}-remainder`,
  templateVersion: '1.0.0',
  status: 'live',
  atomSelectors: ['div.concept.remainder'],
  scenarioTags: [p.chore],
  minigameId: 'group-making',
  itemKind: p.itemKind,
  containerKind: p.containerKind,
  representationModes: ['animal-manipulative', 'pictorial'],
  ...ask(remainder, 'remainder'),
  variables: [
    { name: 'total', kind: 'integer', min: 7, max: 20 },
    { name: 'groupSize', kind: 'integer', min: 3, max: 5 },
    { name: 'quotient', kind: 'integer', min: 2, max: 5 },
    { name: 'remainder', kind: 'integer', min: 1, max: 4 },
  ],
  constraints: ['total == groupSize * quotient + remainder', 'remainder < groupSize'],
  promptPatterns: { remainder: { textKey: p.textKey, iconId: p.iconId } },
  demands: { motor: 1, load: 2 },
  divisionSemantics: 'grouping',
  interactionDemand: 'multi-drag',
  intrinsicIntegrationNote: 'The cart takes full loads only. The keeper sets aside what cannot fill another container.',
  difficultyFeatures: ['operand-magnitude', 'remainder'],
  curatedFallbacks: [
    { total: 14, groupSize: 3, quotient: 4, remainder: 2 },
    { total: 13, groupSize: 4, quotient: 3, remainder: 1 },
  ],
  familyId: `${p.slug}-remainder`,
  baseDifficultyBand: 2,
}))
