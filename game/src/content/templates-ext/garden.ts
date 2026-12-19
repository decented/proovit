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
