/** Shared stall calculation. The normal generator and validator check
 * the exact quantity the keeper packed and the price on the board. */
import type {
  CurrencyDef,
  Minor,
  TaskIntent,
  ValidatedTaskInstance,
} from '@core/types';
import type { Goods } from './produce';
import type { WorldSnapshot } from '@core/ports';
import type { AuthoredTemplate } from '../generator/authoring';
import { DeterministicTaskGenerator } from '../generator/generator';
import { mintValidated } from '../generator/validator';

const TEMPLATE_VERSION = '1.0.0';

/**
 * The stall template for one real basket. Null when there is nothing to sell
 * or the arithmetic would be trivial (a single egg is not a multiplication).
 */
export function buildProduceSaleTemplate(
  quantity: number,
  priceMinor: Minor,
  dayNumber: number,
  kind: Goods | 'eggs' = 'eggs',
): AuthoredTemplate | null {
  if (quantity < 2 || priceMinor <= 0) return null;
  const total = quantity * priceMinor;
  const unit = kind === 'eggs' ? 'eggs' : 'count';
  const icon = { eggs: 'egg', milk: 'goat', wool: 'sheep' }[kind];
  return {
    templateId: `stall-${kind}-day${dayNumber}`,
    templateVersion: TEMPLATE_VERSION,
    status: 'live',
    // Rate first, then the times-table fact it rests on, then the money
    // total it lands in — whichever of those the child is due, this serves.
    atomSelectors: ['rate.*', 'mult.fact.*', 'money.total.*'],
    scenarioTags: [kind, 'wholesaler'],
    minigameId: 'numeric',
    intrinsicIntegrationNote:
      "The stall pays for what is really in the basket: the count is the produce the keeper packed and the price is today's board, so the product is the money that lands in the wallet.",
    demands: { load: 2 },
    interactionDemand: 'number-entry',
    baseDifficultyBand: 2,
    itemKind: kind === 'eggs' ? 'egg' : kind,
    representationModes: ['symbolic', 'diagram'],
    unknownSlots: ['total'],
    variables: [
      { name: unit, kind: 'integer', min: quantity, max: quantity },
      { name: 'price', kind: 'minor', min: priceMinor, max: priceMinor },
      { name: 'total', kind: 'minor', min: total, max: total },
    ],
    constraints: [`total == ${unit} * price`],
    promptPatterns: {
      total: { textKey: `tasks.stall.${kind}.total`, iconId: icon },
    },
    difficultyFeatures: ['money', 'rate'],
    curatedFallbacks: [{ [unit]: quantity, price: priceMinor, total }],
    solution: { total: unit + ' * price' },
    familyId: 'stall-' + kind,
    moneySlots: ['price', 'total'],
  };
}

export interface ProduceSaleTaskDeps {
  kind?: Goods | 'eggs';
  quantity: number;
  priceMinor: Minor;
  dayNumber: number;
  intent: TaskIntent;
  world: WorldSnapshot;
  currencies: Record<string, CurrencyDef>;
  resolveString: (key: string) => string;
  generatorBuild: string;
}

/**
 * Builds the stall's embedded task from the real basket. Null means the
 * caller should just sell the basket without a task — a child is never held
 * at a locked door because a template would not validate.
 */
export function buildProduceSaleTask(deps: ProduceSaleTaskDeps): ValidatedTaskInstance | null {
  const template = buildProduceSaleTemplate(deps.quantity, deps.priceMinor, deps.dayNumber, deps.kind);
  if (!template) return null;

  const generator = new DeterministicTaskGenerator(
    {
      templates: [template],
      animals: [],
      currencies: deps.currencies,
      resolveString: deps.resolveString,
    },
    deps.generatorBuild,
  );
  const instance = generator.buildFromFallback(template, 0, deps.intent, deps.world);
  if (!instance) return null;
  const result = generator.validate(instance, deps.world);
  if (!result.ok) return null;
  return mintValidated(instance, result);
}
