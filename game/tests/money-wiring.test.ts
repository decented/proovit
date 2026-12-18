/**
 * N-82: the money wiring.
 *
 * - A coin in a generated money prompt is named by its face, as a child
 *   names the coin in their hand: "50p coins", "one £1 coin", never "£0.50
 *   coins". Amounts (prices, totals, change) keep the decimal form.
 * - A job whose unknown is an amount, under a prompt that shows £, is
 *   answered in pounds, as the shop and the till already are. A job whose
 *   unknown is a number of coins keeps a plain count, and a prompt that only
 *   shows pence keeps "How many pence?".
 * - The coin tray calls a £5 or £10 piece a note.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it, vi } from 'vitest';
import type { TaskIntent, TaskInstance } from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import type { AuthoredTemplate } from '@core/generator/authoring';
import { buildProduceSaleTask } from '@core/economy/produceTask';
import { buildSettlement } from '@core/economy/settlement';
import { buildSettlementSlotTask } from '@core/economy/settlementTask';
import { animalRegistry } from '@content/animals';
import { templates } from '@content/templates';
import { currencies, denominationLabel, gbp } from '@content/currencies';
import { wholesalerItems } from '@content/wholesaler';
import { catalogue, t } from '@content/strings';
import { moneyAnswerCurrency, prepareProduceSale } from '@app/game';
import { createCoinTray } from '@ui/overlays/coinTray';

const currencyRegistry = Object.fromEntries(currencies.map((c) => [c.code, c]));
const resolveString = (k: string): string => catalogue[k as keyof typeof catalogue]?.text ?? k;
const gen = () => new DeterministicTaskGenerator({
  templates, animals: animalRegistry, currencies: currencyRegistry, wholesaler: wholesalerItems, resolveString,
}, 'test');
const world: WorldSnapshot = { animals: [{ speciesId: 'goat', name: 'Bramble' }], unlockedSpecies: ['goat'], supplies: {}, currencyCode: 'GBP', locationId: null };

const intent = (atomId: string): TaskIntent => ({
  cueItemId: `${atomId}#story`, atomId, familyId: `fam.${atomId}`, promptForm: 'story',
  targetRepresentation: 'symbolic', stage: 'S1', purpose: 'due', schedulerReason: 'test',
  selectionReasonCodes: [], predictedRecall: null, previousIntervalSeconds: null, contextNovelty: 'practised',
  isBridgeItem: false, isDelayedCheck: false,
});

function build(templateId: string, values?: Record<string, number>): TaskInstance {
  const found = templates.find((x) => x.templateId === templateId)!;
  const tpl: AuthoredTemplate = values ? { ...found, curatedFallbacks: [{ ...found.curatedFallbacks[0], ...values }] } : found;
  const g = gen();
  const inst = g.buildFromFallback(tpl, 0, intent('money.count.mixed'), world)!;
  expect(inst).not.toBeNull();
  const check = g.validate(inst, world);
  expect(check.checks.filter((c) => !c.pass)).toEqual([]);
  return inst;
}

describe('coin faces in money prompts (N-82)', () => {
  it('names each coin by its face and keeps amounts in pounds and pence', () => {
    const make = build('money-make-price', { denomA: 50, coinsNeeded: 4, price: 200 });
    expect(make.promptSlots).toMatchObject({ denomA: '50p', price: '£2.00' });
    const swap = build('money-swap-units', { denomA: 100, denomB: 10, countSwap: 10 });
    expect(swap.promptSlots).toMatchObject({ denomA: '£1', denomB: '10p' });
    const change = build('money-change-back', { price: 150, denomPaid: 200, change: 50 });
    // What was paid is an amount, as the shop says it ("You paid £2.00").
    expect(change.promptSlots).toMatchObject({ price: '£1.50', denomPaid: '£2.00' });
    const tray = build('money-tray-total', { denomValue: 20, coinCount: 4, total: 80 });
    expect(tray.promptSlots).toMatchObject({ denomValue: '20p' });
    for (const inst of [make, swap, change, tray]) {
      for (const v of Object.values(inst.promptSlots)) expect(String(v)).not.toMatch(/£0\./);
    }
  });

  it('every live money template still builds and validates from every fallback', () => {
    const g = gen();
    for (const tpl of templates.filter((x) => x.status === 'live' && (x.moneySlots ?? []).length > 0)) {
      tpl.curatedFallbacks.forEach((_, i) => {
        const inst = g.buildFromFallback(tpl, i, intent('money.count.mixed'), world);
        expect(inst, `${tpl.templateId}#${i}`).not.toBeNull();
        expect(g.validate(inst!, world).ok, `${tpl.templateId}#${i}`).toBe(true);
      });
    }
  });

  it('the face label is the one the hand-over and the value box already use', () => {
    expect(denominationLabel(gbp, 2)).toBe('2p');
    expect(gbp.faceLabel?.(500)).toBe('£5');
    expect(gbp.faceLabel?.(50)).toBe(denominationLabel(gbp, 50));
  });
});

describe('the answer currency follows the prompt (N-82)', () => {
  it('an amount under a £ prompt is answered in pounds; a number of coins stays a count', () => {
    const change = build('money-change-back', { price: 150, denomPaid: 200, change: 50 });
    expect(change.unknownSlot).toBe('change');
    expect(change.answerInCurrency).toBe(true);
    expect(moneyAnswerCurrency(change, gbp)).toBe(gbp);

    const make = build('money-make-price', { denomA: 50, coinsNeeded: 4, price: 200 });
    expect(make.unknownSlot).toBe('coinsNeeded');
    expect(make.answerInCurrency).toBeUndefined();
    expect(moneyAnswerCurrency(make, gbp)).toBeUndefined();
    expect(make.answerLabel).toBeUndefined();

    const swap = build('money-swap-units', { denomA: 100, denomB: 10, countSwap: 10 });
    expect(moneyAnswerCurrency(swap, gbp)).toBeUndefined();
  });

  it('a total of pence coins under a prompt with no £ keeps "How many pence?"; with a £ coin it is pounds', () => {
    const pence = build('money-tray-total', { denomValue: 20, coinCount: 4, total: 80 });
    expect(moneyAnswerCurrency(pence, gbp)).toBeUndefined();
    expect(pence.answerLabel).toBe('£0.80');
    expect(t('minigame.direct.money')).toBe('How many pence?');
    const pounds = build('money-tray-total', { denomValue: 200, coinCount: 3, total: 600 });
    expect(pounds.promptSlots.denomValue).toBe('£2');
    expect(moneyAnswerCurrency(pounds, gbp)).toBe(gbp);
  });

  it('the egg stall and the till are answered in pounds, as the shop is', () => {
    const sale = buildProduceSaleTask({
      quantity: 6, priceMinor: 30, dayNumber: 4, intent: { ...intent('mult.fact.6x3'), purpose: 'wholesaler' }, world,
      currencies: currencyRegistry, resolveString, generatorBuild: 'test',
    });
    expect(sale).not.toBeNull();
    expect(sale!.promptSlots.price).toBe('£0.30');
    expect(moneyAnswerCurrency(sale!, gbp)).toBe(gbp);
    const till = buildSettlementSlotTask({
      settlement: buildSettlement([50, 50, 100], 'grouped', null),
      yesterdayTotalMinor: null, dayNumber: 4, intent: { ...intent('money.total.grouped'), purpose: 'settlement' }, world,
      currencies: currencyRegistry, resolveString, generatorBuild: 'test',
    });
    expect(till).not.toBeNull();
    expect(moneyAnswerCurrency(till!, gbp)).toBe(gbp);
    // The stretch day compares with yesterday: also an amount under £ prompts.
    const compare = buildSettlementSlotTask({
      settlement: buildSettlement([50, 50, 100], 'stretch', 150),
      yesterdayTotalMinor: 150, dayNumber: 5, intent: { ...intent('money.total.grouped'), purpose: 'settlement' }, world,
      currencies: currencyRegistry, resolveString, generatorBuild: 'test',
    });
    expect(compare?.unknownSlot).toBe('difference');
    expect(moneyAnswerCurrency(compare!, gbp)).toBe(gbp);
  });
});

describe('fixed produce sales', () => {
  const settings = { dayNumber: 4, world, currencies: currencyRegistry, resolveString, generatorBuild: 'test' };
  const rate = (atom: string): TaskIntent => ({ ...intent(atom), purpose: 'wholesaler' });

  it.each([
    ['eggs', 3, 10, 'mult.fact.3x10'],
    ['eggs', 12, 5, 'mult.fact.5x12'],
    ['milk', 2, 10, 'mult.fact.2x10'],
    ['wool', 2, 20, 'mult.concept.repeated-addition'],
    ['eggs', 13, 10, 'mult.concept.repeated-addition'],
  ] as const)('only spends a matching review once when %s at %i × %i is completed', (kind, quantity, priceMinor, expected) => {
    const pending = ['mult.fact.2x3', 'div.fact.12by4', 'mult.fact.3x10', 'mult.fact.2x10', 'mult.fact.5x12'];
    const take = vi.fn((match: (id: string) => boolean, fallback: string) => {
      const i = pending.findIndex(match);
      return i < 0 ? rate(fallback) : { ...rate(pending.splice(i, 1)[0]!), selectionReasonCodes: ['MONEY_SCOPED'] };
    });
    const sale = prepareProduceSale({ ...settings, kind, quantity, priceMinor }, rate, take)!;
    expect(sale.task.intent.atomId).toBe(expected);
    expect(sale.task.answerLabel).toBe(gbp.format(quantity * priceMinor));
    expect(take).not.toHaveBeenCalled();
    const before = [...pending];
    const actual = sale.complete();
    expect(actual.atomId).toBe(expected);
    expect(actual.selectionReasonCodes.includes('MONEY_SCOPED')).toBe(before.includes(expected));
    expect(sale.complete()).toBe(actual);
    expect(take).toHaveBeenCalledOnce();
    expect(pending).toEqual(before.filter(atom => atom !== expected));
  });

  it('uses no review for a single egg, failed validation or an abandoned offer', () => {
    const take = vi.fn(() => rate('mult.fact.2x3'));
    const deps = { ...settings, quantity: 3, priceMinor: 10 };
    expect(prepareProduceSale({ ...deps, quantity: 1 }, rate, take)).toBeNull();
    expect(prepareProduceSale({ ...deps, currencies: {} }, rate, take)).toBeNull();
    expect(prepareProduceSale(deps, rate, take)).not.toBeNull();
    expect(take).not.toHaveBeenCalled();
  });

  it.each(currencies)('labels sales, real takings and both comparisons in $code without changing minor units', currency => {
    const deps = { ...settings, world: { ...world, currencyCode: currency.code } };
    for (const kind of ['eggs', 'milk', 'wool'] as const) {
      const sale = prepareProduceSale({ ...deps, kind, quantity: 3, priceMinor: 20 }, rate, vi.fn())!;
      expect(sale.task).toMatchObject({ canonicalAnswer: 60, answerLabel: currency.format(60) });
    }
    for (const yesterday of [null, 150, 250]) {
      const settlement = buildSettlement([50, 50, 100], yesterday ? 'stretch' : 'grouped', yesterday);
      const till = buildSettlementSlotTask({ ...deps, settlement, yesterdayTotalMinor: yesterday,
        intent: { ...intent('money.total.grouped'), purpose: 'settlement' } });
      const amount = yesterday ? 50 : 200;
      expect(till).toMatchObject({ canonicalAnswer: amount, answerLabel: currency.format(amount) });
    }
  });
});

describe('the coin tray names a note a note (N-82)', () => {
  it('£5 and £10 are notes; £2 and 50p are coins', () => {
    const noop = () => undefined;
    const tray = createCoinTray({
      mode: 'build', denominationsMinor: gbp.denominationsMinor, format: (m) => gbp.format(m),
      audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop } as never,
      tapToPlace: false, nowMs: () => 0,
    });
    const labels = [...tray.el.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'));
    expect(labels).toContain(t('coins.tray.note', { value: '£5.00' }));
    expect(labels).toContain(t('coins.tray.note', { value: '£10.00' }));
    expect(labels).toContain(t('coins.tray.coin', { value: '£2.00' }));
    expect(labels).toContain(t('coins.tray.coin', { value: '£0.50' }));
    expect(labels).not.toContain(t('coins.tray.coin', { value: '£5.00' }));
    tray.destroy();
  });
});
