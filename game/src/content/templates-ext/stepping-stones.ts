/**
 * Task templates for the `stepping-stones` minigame — conventions per
 * src/content/templates.ts header.
 *
 * Two families, both tagged for all four chores (design brief: fictions
 * differ per chore, 'water' naturally gets the pond skin via itemKind
 * 'stone' — the view picks the skin from that, never from the chore id):
 *
 *   stepping-land-*  — a fixed number of same-size jumps from the start;
 *                      the child produces the landing stone. mult.fact /
 *                      skip-count.
 *   stepping-jumps-* — a fixed target stone, same-size jumps; the child
 *                      produces the jump COUNT. div.fact measurement
 *                      (quotative) division.
 */

import type { AuthoredTemplate } from '@core/generator/authoring'

const STEPPING_STONES_ID = 'stepping-stones' satisfies AuthoredTemplate['minigameId']

interface LandChoreFiction {
  chore: 'water' | 'feeding' | 'mucking-out' | 'egg-collection'
  slug: string
  itemKind: string
  landTextKey: string
  jumpsTextKey: string
  iconId: string
}

const CHORE_FICTIONS: readonly LandChoreFiction[] = [
  {
    chore: 'water',
    slug: 'water',
    itemKind: 'stone', // pond skin (view: itemKind === 'stone')
    landTextKey: 'tasks.steppingStones.land.water',
    jumpsTextKey: 'tasks.steppingStones.jumps.water',
    iconId: 'water-drop',
  },
  {
    chore: 'feeding',
    slug: 'feeding',
    itemKind: 'post',
    landTextKey: 'tasks.steppingStones.land.feeding',
    jumpsTextKey: 'tasks.steppingStones.jumps.feeding',
    iconId: 'feed-bucket',
  },
  {
    chore: 'mucking-out',
    slug: 'mucking',
    itemKind: 'post',
    landTextKey: 'tasks.steppingStones.land.mucking',
    jumpsTextKey: 'tasks.steppingStones.jumps.mucking',
    iconId: 'box',
  },
  {
    chore: 'egg-collection',
    slug: 'eggs',
    itemKind: 'post',
    landTextKey: 'tasks.steppingStones.land.eggs',
    jumpsTextKey: 'tasks.steppingStones.jumps.eggs',
    iconId: 'egg',
  },
]

const landTemplates: AuthoredTemplate[] = CHORE_FICTIONS.map((f) => ({
  templateId: `stepping-land-${f.slug}`,
  templateVersion: '1.0.0',
  status: 'live',
  atomSelectors: [
    'mult.fact.*',
    'mult.concept.equal-groups',
    'mult.concept.repeated-addition',
    'strategy.skip-count',
  ],
  scenarioTags: [f.chore],
  minigameId: STEPPING_STONES_ID,
  representationModes: ['pictorial', 'diagram', 'symbolic'],
  unknownSlots: ['landing'],
  variables: [
    { name: 'step', kind: 'integer', min: 2, max: 6 },
    { name: 'jumps', kind: 'integer', min: 2, max: 6 },
    { name: 'landing', kind: 'integer', min: 4, max: 36 },
  ],
  constraints: ['landing == step * jumps'],
  promptPatterns: {
    landing: { textKey: f.landTextKey, iconId: f.iconId },
  },
  demands: { load: 1 },
  interactionDemand: 'tap',
  intrinsicIntegrationNote:
    'The landing stone the child names is where the count actually lands — skip-counting in equal jumps is the whole chore route, said out loud.',
  difficultyFeatures: ['skip-count', 'operand-magnitude'],
  curatedFallbacks: [
    { step: 2, jumps: 6, landing: 12 },
    { step: 5, jumps: 4, landing: 20 },
  ],
  solution: { landing: 'step * jumps' },
  familyId: `stepping-land-${f.slug}`,
  baseDifficultyBand: 1,
  itemKind: f.itemKind,
}))

const jumpsTemplates: AuthoredTemplate[] = CHORE_FICTIONS.map((f) => ({
  templateId: `stepping-jumps-${f.slug}`,
  templateVersion: '1.0.0',
  status: 'live',
  atomSelectors: ['div.fact.*', 'div.concept.grouping', 'strategy.skip-count'],
  scenarioTags: [f.chore],
  minigameId: STEPPING_STONES_ID,
  representationModes: ['pictorial', 'diagram', 'symbolic'],
  unknownSlots: ['jumps'],
  variables: [
    { name: 'step', kind: 'integer', min: 2, max: 6 },
    { name: 'jumps', kind: 'integer', min: 2, max: 6 },
    { name: 'target', kind: 'integer', min: 4, max: 36 },
  ],
  constraints: ['target == step * jumps'],
  promptPatterns: {
    jumps: { textKey: f.jumpsTextKey, iconId: f.iconId },
  },
  demands: { load: 2 },
  divisionSemantics: 'grouping',
  interactionDemand: 'number-entry',
  intrinsicIntegrationNote:
    'The hop count the child states is literally how many trips the route takes at that stride — measurement division, walked out.',
  difficultyFeatures: ['operand-magnitude', 'measurement-division'],
  curatedFallbacks: [
    { step: 3, jumps: 5, target: 15 },
    { step: 2, jumps: 6, target: 12 },
  ],
  solution: { jumps: 'target / step' },
  familyId: `stepping-jumps-${f.slug}`,
  baseDifficultyBand: 2,
  itemKind: f.itemKind,
}))

export const steppingStonesTemplates: readonly AuthoredTemplate[] = [
  ...landTemplates,
  ...jumpsTemplates,
]
