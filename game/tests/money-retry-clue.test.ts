/**
 * N-82: the clue after two misses follows what the job does, not the fact
 * that its answer is in pounds. A change job gets the take-away clue, a
 * coins-times-face or basket job the group-and-add clue, and only the
 * till's own settlement job keeps the visitors line.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it, vi } from 'vitest';
import type { TaskIntent, TaskInstance, ValidatedTaskInstance } from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import type { MinigameHost } from '@ui/minigames/contract';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import type { AuthoredTemplate } from '@core/generator/authoring';
import { buildProduceSaleTask } from '@core/economy/produceTask';
import { buildSettlement } from '@core/economy/settlement';
import { buildSettlementSlotTask } from '@core/economy/settlementTask';
import { animalRegistry } from '@content/animals';
import { templates } from '@content/templates';
import { currencies, gbp } from '@content/currencies';
import { wholesalerItems } from '@content/wholesaler';
import { catalogue, t } from '@content/strings';
import { moneyAnswerCurrency } from '@app/game';
import { minigameRegistry } from '@ui/minigames';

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

function build(templateId: string, values: Record<string, number>): TaskInstance {
  const found = templates.find((x) => x.templateId === templateId)!;
  const tpl: AuthoredTemplate = { ...found, curatedFallbacks: [{ ...found.curatedFallbacks[0], ...values }] };
  const inst = gen().buildFromFallback(tpl, 0, intent('money.count.mixed'), world)!;
  expect(inst).not.toBeNull();
  return inst;
}

/** Mount the job with two misses already on the slate; read the clue shown. */
function clueShown(inst: TaskInstance): string {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const noop = () => undefined;
  const answerCurrency = moneyAnswerCurrency(inst, gbp);
  expect(answerCurrency, inst.templateId).toBe(gbp);
  const host = {
    root, answerCurrency,
    answerProgress: { draft: '', misses: 2, firstResponse: null, directUsed: true, hints: [], errors: [] },
    audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop },
    cues: new Proxy({}, { get: () => noop }),
    t: (key: string, slots?: Record<string, string | number>) => t(key as never, slots as never),
    reducedMotion: true, tapToPlace: false,
  } as unknown as MinigameHost;
  const handle = minigameRegistry.get('numeric')!.mount(inst as ValidatedTaskInstance, host, {
    onCommit: vi.fn(), onErrorClassified: vi.fn(), onHintRequested: vi.fn(), onRetryHelp: vi.fn(),
    onExit: vi.fn(), onDecline: vi.fn(),
  });
  try {
    const clue = root.querySelector<HTMLElement>('.mg-retry-clue')!;
    expect(clue.hidden, inst.templateId).toBe(false);
    return clue.textContent ?? '';
  } finally {
    handle.destroy();
    root.remove();
  }
}

const VISITORS = t('coins.answer.groupHelp');
const TAKE_AWAY = t('coins.answer.compareHelp');
const GROUP_AND_ADD = t('coins.answer.multiplyHelp');

describe('the clue after two misses on a job answered in pounds', () => {
  it('change jobs get the count-up clue, never the visitors line', () => {
    for (const [id, vars] of [
      ['money-change-back', { price: 150, denomPaid: 200, change: 50 }],
      ['purchase-check-change', { price: 85, denomPaid: 100, change: 15 }],
    ] as const) {
      const text = clueShown(build(id, vars));
      expect(text, id).toContain(TAKE_AWAY);
      expect(text, id).not.toContain('visitors');
    }
  });

  it('a tray of pound coins and the egg basket get the group-and-add clue', () => {
    const tray = build('money-tray-total', { denomValue: 200, coinCount: 3, total: 600 });
    expect(clueShown(tray)).toContain(GROUP_AND_ADD);
    const basket = buildProduceSaleTask({
      quantity: 6, priceMinor: 30, dayNumber: 4, intent: { ...intent('mult.fact.6x3'), purpose: 'wholesaler' }, world,
      currencies: currencyRegistry, resolveString, generatorBuild: 'test',
    })!;
    const text = clueShown(basket);
    expect(text).toContain(GROUP_AND_ADD);
    expect(text).not.toContain('visitors');
  });

  it('only the till keeps the visitors line; its comparison counts up', () => {
    const takings = buildSettlementSlotTask({
      settlement: buildSettlement([50, 50, 100], 'grouped', null),
      yesterdayTotalMinor: null, dayNumber: 4, intent: { ...intent('money.total.grouped'), purpose: 'settlement' }, world,
      currencies: currencyRegistry, resolveString, generatorBuild: 'test',
    })!;
    expect(clueShown(takings)).toContain(VISITORS);
    const compare = buildSettlementSlotTask({
      settlement: buildSettlement([50, 50, 100], 'stretch', 150),
      yesterdayTotalMinor: 150, dayNumber: 5, intent: { ...intent('money.total.grouped'), purpose: 'settlement' }, world,
      currencies: currencyRegistry, resolveString, generatorBuild: 'test',
    })!;
    expect(clueShown(compare)).toContain(TAKE_AWAY);
  });
});
