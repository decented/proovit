/**
 * Task templates for the `balance-scale` minigame — conventions per
 * src/content/templates.ts header.
 *
 * Two families, both tagged for all four chores:
 *
 *   balance-compare-*    — both pans fixed; the child names which holds
 *                          more (or 'equal'). counting.compare.
 *   balance-makeEqual-*  — the left pan starts lighter; the child adds bags
 *                          until it balances the fixed right pan. addsub
 *                          difference (sub.fact.*), the missing addend that
 *                          closes the gap.
 *
 * `moreSide` (compare) is a genuine derived quantity — the signed difference
 * leftCount - rightCount — never shown in the prompt; the view only reads its
 * SIGN (which pan is heavier), the model computes that directly from
 * leftCount/rightCount rather than from canonicalAnswer, exactly like the
 * other manipulative models read their config rather than re-deriving from
 * the task's raw answer.
 */

import type { AuthoredTemplate } from '@core/generator/authoring'

const BALANCE_SCALE_ID = 'balance-scale' satisfies AuthoredTemplate['minigameId']

interface ChoreFiction {
  chore: 'water' | 'feeding' | 'mucking-out' | 'egg-collection'
  slug: string
  itemKind: string
  iconId: string
}

const CHORE_FICTIONS: readonly ChoreFiction[] = [
  { chore: 'egg-collection', slug: 'eggs', itemKind: 'egg', iconId: 'egg' },
  { chore: 'feeding', slug: 'feeding', itemKind: 'scoop', iconId: 'feed-bucket' },
  { chore: 'water', slug: 'water', itemKind: 'jug', iconId: 'water-drop' },
  { chore: 'mucking-out', slug: 'mucking', itemKind: 'straw-bundle', iconId: 'box' },
]

const compareTemplates: AuthoredTemplate[] = CHORE_FICTIONS.map((f) => ({
  templateId: `balance-compare-${f.slug}`,
  templateVersion: '1.0.0',
  status: 'live',
  atomSelectors: ['counting.compare.*'],
  scenarioTags: [f.chore],
  minigameId: BALANCE_SCALE_ID,
  representationModes: ['pictorial', 'diagram'],
  unknownSlots: ['moreSide'],
  variables: [
    { name: 'leftCount', kind: 'integer', min: 2, max: 12 },
    { name: 'rightCount', kind: 'integer', min: 2, max: 12 },
    { name: 'moreSide', kind: 'integer', min: -10, max: 10 },
  ],
  constraints: ['moreSide == leftCount - rightCount'],
  promptPatterns: {
    moreSide: { textKey: `tasks.balanceScale.compare.${f.slug}`, iconId: f.iconId },
  },
  demands: { load: 1 },
  interactionDemand: 'tap',
  intrinsicIntegrationNote:
    'Tapping the heavier pan is a real weighing judgement — the beam only settles level when the child has actually got it right.',
  difficultyFeatures: ['comparison'],
  curatedFallbacks: [
    { leftCount: 9, rightCount: 5, moreSide: 4 },
    { leftCount: 6, rightCount: 6, moreSide: 0 },
  ],
  solution: { moreSide: 'leftCount - rightCount' },
  familyId: `balance-compare-${f.slug}`,
  baseDifficultyBand: 1,
  itemKind: f.itemKind,
}))

const makeEqualTemplates: AuthoredTemplate[] = CHORE_FICTIONS.map((f) => ({
  templateId: `balance-makeEqual-${f.slug}`,
  templateVersion: '1.0.0',
  status: 'live',
  atomSelectors: ['sub.fact.*'],
  scenarioTags: [f.chore],
  minigameId: BALANCE_SCALE_ID,
  representationModes: ['pictorial', 'diagram'],
  unknownSlots: ['needed'],
  variables: [
    { name: 'startAmount', kind: 'integer', min: 2, max: 10 },
    { name: 'needed', kind: 'integer', min: 1, max: 8 },
    { name: 'heavierAmount', kind: 'integer', min: 3, max: 18 },
  ],
  constraints: ['heavierAmount == startAmount + needed'],
  promptPatterns: {
    needed: { textKey: `tasks.balanceScale.makeEqual.${f.slug}`, iconId: f.iconId },
  },
  demands: { load: 1, motor: 1 },
  interactionDemand: 'tap',
  intrinsicIntegrationNote:
    'Adding bags until the beam levels is the missing addend made physical — the balance only stops tilting when the count is actually right.',
  difficultyFeatures: ['operand-magnitude'],
  curatedFallbacks: [
    { startAmount: 5, needed: 4, heavierAmount: 9 },
    { startAmount: 3, needed: 5, heavierAmount: 8 },
  ],
  solution: { needed: 'heavierAmount - startAmount' },
  familyId: `balance-makeEqual-${f.slug}`,
  baseDifficultyBand: 2,
  itemKind: f.itemKind,
  operandBinding: { a: 'heavierAmount', b: 'startAmount', result: 'needed' },
}))

export const balanceScaleTemplates: readonly AuthoredTemplate[] = [
  ...compareTemplates,
  ...makeEqualTemplates,
]
