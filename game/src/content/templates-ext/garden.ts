import type { AuthoredTemplate } from '@core/generator/authoring';
import { ask, equalGroups } from '@core/generator/algebra';

export const gardenTemplate: AuthoredTemplate = {
  templateId: 'garden-baskets', templateVersion: '1.0.0', status: 'live',
  atomSelectors: ['mult.fact.2x4', 'mult.fact.3x4', 'mult.fact.4x4'],
  scenarioTags: ['garden'], onlyAt: ['garden'], minigameId: 'numeric', mechanicId: 'farm-garden',
  representationModes: ['pictorial'], interactionDemand: 'number-entry',
  ...ask(equalGroups('baskets', 'each'), 'total'),
  variables: [
    { name: 'baskets', kind: 'integer', min: 2, max: 4 },
    { name: 'each', kind: 'integer', min: 4, max: 4 },
    { name: 'total', kind: 'integer', min: 8, max: 16, step: 4 },
  ],
  constraints: ['total == baskets * each'],
  promptPatterns: { total: { textKey: 'garden.order', iconId: 'basket' } },
  demands: { motor: 1, load: 1 }, difficultyFeatures: ['operand-magnitude'],
  intrinsicIntegrationNote: 'Each market basket takes four beans from this harvest.',
  curatedFallbacks: [2, 3, 4].map(baskets => ({ baskets, each: 4, total: baskets * 4 })),
  familyId: 'garden-baskets', baseDifficultyBand: 1,
  operandBinding: { a: 'baskets', b: 'each', result: 'total' },
};

const bunches = Array.from({ length: 8 }, (_, i) => i + 2);
export const bouquetTemplate: AuthoredTemplate = {
  ...gardenTemplate,
  templateId: 'garden-bouquets', familyId: 'garden-bouquets',
  atomSelectors: bunches.map(n => 'div.fact.' + n * 2 + 'by2'),
  ...ask(equalGroups('bunches', 'each'), 'bunches'),
  divisionSemantics: 'grouping',
  variables: [
    { name: 'bunches', kind: 'integer', min: 2, max: 9 },
    { name: 'each', kind: 'integer', min: 2, max: 2 },
    { name: 'total', kind: 'integer', min: 4, max: 18, step: 2 },
  ],
  constraints: ['total == bunches * each'],
  promptPatterns: { bunches: { textKey: 'bouquet.order', iconId: 'flower' } },
  intrinsicIntegrationNote: 'Tie the flowers from this harvest in pairs for market.',
  curatedFallbacks: bunches.map(n => ({ bunches: n, each: 2, total: n * 2 })),
  operandBinding: { a: 'total', b: 'each', result: 'bunches' },
};
