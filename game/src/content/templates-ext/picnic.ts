import type { AuthoredTemplate } from '@core/generator/authoring'
import { fractionOfQuantity } from '@core/generator/algebra'
import { picnicDishes } from '@core/session/picnic'

/** The displayed plates, prompt and saved example all refer to this same collection. */
export const picnicTemplates: readonly AuthoredTemplate[] = picnicDishes.map((dish, index) => {
  const { denominator, numerator, quantities } = dish
  const curatedFallbacks = quantities.map(quantity => ({
    quantity, denominator, numerator, portion: (quantity / denominator) * numerator,
  }))
  return {
    templateId: 'picnic-' + dish.fraction,
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['fractions.of.' + dish.fraction],
    scenarioTags: ['picnic'],
    onlyAt: ['picnic'],
    minigameId: 'numeric',
    mechanicId: 'farm-picnic',
    itemKind: dish.item,
    containerKind: 'plate',
    representationModes: ['pictorial', 'neutral-manipulative'],
    unknownSlots: ['portion'],
    variables: [
      { name: 'quantity', kind: 'integer', min: Math.min(...quantities), max: Math.max(...quantities), step: denominator },
      { name: 'denominator', kind: 'integer', min: denominator, max: denominator },
      { name: 'numerator', kind: 'integer', min: numerator, max: numerator },
      { name: 'portion', kind: 'integer', min: 1, max: Math.max(...curatedFallbacks.map(f => f.portion)) },
    ],
    constraints: ['quantity % denominator == 0', `portion == ${fractionOfQuantity.portion}`],
    promptPatterns: { portion: { textKey: 'picnic.' + dish.fraction, iconId: 'basket' } },
    demands: { motor: 1, load: index < 2 ? 1 : 2 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote: 'Oak receives the requested share of each basket. Willow receives the rest.',
    difficultyFeatures: ['operand-magnitude', 'fraction-of-quantity'],
    curatedFallbacks,
    solution: fractionOfQuantity,
    familyId: 'picnic-' + dish.fraction,
    baseDifficultyBand: index < 2 ? 1 : 2,
  }
})
