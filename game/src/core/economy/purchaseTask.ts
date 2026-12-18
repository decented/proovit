/** The coin tray uses the shelf price and, for change, the actual tender. */
import type { CurrencyDef, Minor, TaskIntent, ValidatedTaskInstance } from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import type { AuthoredTemplate } from '../generator/authoring';
import { DeterministicTaskGenerator } from '../generator/generator';
import { mintValidated } from '../generator/validator';

export type PurchaseQuestion =
  | { kind: 'shop' | 'pond'; priceMinor: Minor }
  | { kind: 'change'; priceMinor: Minor; paidMinor: Minor };

export function purchaseAtom(question: PurchaseQuestion): string {
  return question.kind === 'change' ? 'money.change.give' : 'money.make.amounts';
}

export const purchasePrompts = {
  shop: 'shop.pay.prompt',
  pond: 'shell.world.pondOffer.invite',
  change: 'shop.change.prompt',
} as const;

/**
 * In an exact payment the target is visible. Making it with coins is the
 * task. Typing the displayed price lets the game show the coins instead,
 * and that demonstration stays unscored. Change always has its own prompt.
 */
export function buildPurchaseTask(deps: {
  question: PurchaseQuestion;
  intent: TaskIntent;
  world: WorldSnapshot;
  currencies: Record<string, CurrencyDef>;
  resolveString: (key: string) => string;
  generatorBuild: string;
}): ValidatedTaskInstance | null {
  const { question, intent, world } = deps;
  const price = question.priceMinor;
  if (!Number.isSafeInteger(price) || price <= 0 || intent.atomId !== purchaseAtom(question)) return null;
  const change = question.kind === 'change';
  const slot = change ? 'change' : 'amount';
  const binding: Record<string, number> = { price };
  if (change) {
    const paid = question.paidMinor;
    if (!Number.isSafeInteger(paid) || paid <= price) return null;
    binding.paid = paid;
    binding.change = paid - price;
  } else {
    binding.amount = price;
  }
  const template: AuthoredTemplate = {
    templateId: `purchase-${question.kind}-${price}${change ? '-' + question.paidMinor : ''}`,
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [intent.atomId],
    scenarioTags: ['purchase', 'shop'],
    minigameId: 'purchase',
    representationModes: ['neutral-manipulative'],
    unknownSlots: [slot],
    variables: Object.entries(binding).map(([name, value]) => ({ name, kind: 'minor', min: value, max: value })),
    constraints: change ? ['paid > price', 'change == paid - price'] : ['amount == price'],
    promptPatterns: { [slot]: { textKey: purchasePrompts[question.kind], iconId: 'coin' } },
    demands: { load: change ? 2 : 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote: 'The keeper chooses which coins to give or which change to take for a real purchase.',
    difficultyFeatures: change ? ['money', 'multi-step'] : ['money'],
    curatedFallbacks: [binding],
    solution: { [slot]: change ? 'paid - price' : 'price' },
    familyId: change ? 'purchase-change' : 'purchase-pay',
    baseDifficultyBand: change ? 3 : 2,
    itemKind: 'coin',
    moneySlots: change ? ['price', 'paid'] : ['price'],
    countVisible: !change,
  };
  const generator = new DeterministicTaskGenerator({
    templates: [template], animals: [], currencies: deps.currencies, resolveString: deps.resolveString,
  }, deps.generatorBuild);
  const instance = generator.buildFromFallback(template, 0, intent, world);
  if (!instance) return null;
  const result = generator.validate(instance, world);
  return result.ok ? mintValidated(instance, result) : null;
}
