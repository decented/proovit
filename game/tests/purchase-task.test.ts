import { describe, expect, it } from 'vitest';
import type { TaskIntent } from '@core/types';
import { buildPurchaseTask, purchaseAtom, type PurchaseQuestion } from '@core/economy/purchaseTask';
import { currencies } from '@content/currencies';
import { catalogue, t } from '@content/strings';
import { shopItems } from '@content/shop';
import { duckDef } from '@content/animals';

const registry = Object.fromEntries(currencies.map(c => [c.code, c]));

function build(question: PurchaseQuestion, currencyCode: string, atomId = purchaseAtom(question)) {
  const intent: TaskIntent = {
    atomId, cueItemId: atomId + '#story', familyId: 'fam.' + atomId, promptForm: 'story',
    targetRepresentation: 'pictorial', stage: 'M1', purpose: 'purchase',
    schedulerReason: 'purchase', selectionReasonCodes: ['purchase'], predictedRecall: null,
    previousIntervalSeconds: null, contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
  };
  return buildPurchaseTask({
    question, intent, currencies: registry, generatorBuild: 'test',
    world: { animals: [], unlockedSpecies: [], supplies: {}, currencyCode, locationId: null },
    resolveString: key => catalogue[key]?.text ?? key,
  });
}

describe.each(currencies)('real $code purchases', currency => {
  it('uses the exact shelf price for each item and the actual amount handed over for change', () => {
    for (const { priceMinor } of shopItems) {
      const task = build({ kind: 'shop', priceMinor }, currency.code)!;
      expect(task.intent.atomId).toBe('money.make.amounts');
      expect(task.canonicalAnswer).toBe(priceMinor);
      expect(t(task.promptTextKey, task.promptSlots)).toBe(t('shop.pay.prompt', { price: currency.format(priceMinor) }));
      const paidMinor = priceMinor + 37;
      const change = build({ kind: 'change', priceMinor, paidMinor }, currency.code)!;
      expect(change.intent.atomId).toBe('money.change.give');
      expect(change.canonicalExpression).toBe(paidMinor + ' - ' + priceMinor);
      expect(change.canonicalAnswer).toBe(37);
      expect(t(change.promptTextKey, change.promptSlots)).toBe(t('shop.change.prompt', {
        price: currency.format(priceMinor), paid: currency.format(paidMinor),
      }));
      expect(change.promptSlots).not.toHaveProperty('change');
    }
  });

  it('binds the pond to its own price and invitation', () => {
    const priceMinor = duckDef.unlockRequirements!.priceMinor;
    const pond = build({ kind: 'pond', priceMinor }, currency.code)!;
    expect(pond.intent.atomId).toBe('money.make.amounts');
    expect(pond.canonicalAnswer).toBe(priceMinor);
    expect(pond.promptTextKey).toBe('shell.world.pondOffer.invite');
    expect(pond.promptSlots.price).toBe(currency.format(priceMinor));
  });
});

it('does not substitute an unrelated question or credit the other money skill', () => {
  expect(build({ kind: 'shop', priceMinor: 500 }, 'GBP', 'money.change.give')).toBeNull();
  expect(build({ kind: 'change', priceMinor: 500, paidMinor: 500 }, 'GBP')).toBeNull();
  expect(build({ kind: 'change', priceMinor: 500, paidMinor: 450 }, 'GBP')).toBeNull();
  expect(build({ kind: 'pond', priceMinor: 2500 }, 'missing')).toBeNull();
  expect(build({ kind: 'shop', priceMinor: 2.5 }, 'GBP')).toBeNull();
});
