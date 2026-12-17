/**
 * Egg-stall task builder — the sale IS the multiplication.
 *
 * Built exactly like the settlement's embedded task (see settlementTask.ts):
 * a one-day template whose variables are pinned to the REAL basket and the
 * REAL price, run through the ordinary generator and runtime validator, so
 * the `ValidatedTaskInstance` brand is still minted only by the validator —
 * there is no bypass and no second code path.
 *
 * Why this task and not another: "13 eggs at 10p each" is a rate/repeated-
 * addition moment with the answer sitting in the child's own basket. It is
 * the same shape as the wholesaler's rate question but pointing the other
 * way — what the farm SELLS rather than what it buys — which is why the
 * office skips its own rate question on a visit that sold eggs.
 *
 * Pure/headless: registries injected, no content imports, no DOM.
 */

import type {
  CurrencyDef,
  Minor,
  TaskIntent,
  ValidatedTaskInstance,
} from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import type { AuthoredTemplate } from '../generator/authoring';
import { DeterministicTaskGenerator } from '../generator/generator';
import { mintValidated } from '../generator/validator';

const TEMPLATE_VERSION = '1.0.0';

/**
 * The stall template for one real basket. Null when there is nothing to sell
 * or the arithmetic would be trivial (a single egg is not a multiplication).
 */
export function buildEggSaleTemplate(
  eggs: number,
  priceMinor: Minor,
  dayNumber: number,
): AuthoredTemplate | null {
  if (eggs < 2 || priceMinor <= 0) return null;
  const total = eggs * priceMinor;
  return {
    templateId: `stall-eggs-day${dayNumber}`,
    templateVersion: TEMPLATE_VERSION,
    status: 'live',
    // Rate first, then the times-table fact it rests on, then the money
    // total it lands in — whichever of those the child is due, this serves.
    atomSelectors: ['rate.*', 'mult.fact.*', 'money.total.*'],
    scenarioTags: ['eggs', 'wholesaler'],
    minigameId: 'numeric',
    intrinsicIntegrationNote:
      "The stall pays for what is really in the basket: the count is the eggs the child collected this morning and the price is today's board, so the product is the money that lands in the wallet.",
    demands: { load: 2 },
    interactionDemand: 'number-entry',
    baseDifficultyBand: 2,
    itemKind: 'egg',
    representationModes: ['symbolic', 'diagram'],
    unknownSlots: ['total'],
    variables: [
      { name: 'eggs', kind: 'integer', min: eggs, max: eggs },
      { name: 'price', kind: 'minor', min: priceMinor, max: priceMinor },
      { name: 'total', kind: 'minor', min: total, max: total },
    ],
    constraints: ['total == eggs * price'],
    promptPatterns: {
      total: { textKey: 'tasks.stall.eggs.total', iconId: 'egg' },
    },
    difficultyFeatures: ['money', 'rate'],
    curatedFallbacks: [{ eggs, price: priceMinor, total }],
    solution: { total: 'eggs * price' },
    familyId: 'stall-eggs',
    moneySlots: ['price', 'total'],
  };
}

export interface EggSaleTaskDeps {
  eggs: number;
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
export function buildEggSaleTask(deps: EggSaleTaskDeps): ValidatedTaskInstance | null {
  const template = buildEggSaleTemplate(deps.eggs, deps.priceMinor, deps.dayNumber);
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
