/**
 * N-81, on screen: nothing states the answer before it is committed.
 *
 * The order counter printed "8 scoops of feed needed" above a 2 × 4 order,
 * and once the tray went over it showed "Packs of {size} won't land on
 * {total}" with the placeholders unfilled. The till printed "How much is
 * that altogether?" above its own question, and on a stretch day that tied
 * yesterday it printed today's total beside the question asking for it.
 *
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it } from 'vitest';
import type { ValidatedTaskInstance } from '@core/types';
import type { MinigameHandle, MinigameHost } from '@ui/minigames/contract';
import { orderCounterMinigame } from '@ui/minigames/views/order-counter';
import { createSettlementOverlay } from '@ui/overlays/settlement';
import { buildSettlement } from '@core/economy/settlement';
import { currencies } from '@content/currencies';
import { t } from '@content/strings/index';

function orderTask(variables: Record<string, number>, unknownSlot: string, answer: number, promptTextKey?: string): ValidatedTaskInstance {
  return {
    instanceId: 'fx:1.0.0:1', templateId: 'fx', templateVersion: '1.0.0', generatorBuild: 'test', seed: 1,
    intent: {
      cueItemId: 'mult.fact.2x4#story', atomId: 'mult.fact.2x4', familyId: 'fam', promptForm: 'story',
      targetRepresentation: 'pictorial', stage: 'R0', purpose: 'due', schedulerReason: 'test',
      selectionReasonCodes: [], predictedRecall: null, previousIntervalSeconds: null,
      contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
    },
    locale: 'en-GB', variables, canonicalExpression: '2 * 4', canonicalAnswer: answer, acceptedEquivalents: [String(answer)],
    representation: 'pictorial', symbolicAlongside: false, unknownSlot, countVisible: false,
    promptTextKey, promptSlots: { animals: 'goats', items: 'scoops of feed' }, scenarioBinding: { itemKind: 'scoop', onScreenCounts: {} },
    minigameId: 'feed-order', demands: { load: 1 }, interactionDemand: 'tap', difficultyBand: 1,
    predictedDifficulty: { value: 0.3, se: 1, provisional: true }, contextFamily: 'fx', contentHash: 'x',
  } as unknown as ValidatedTaskInstance;
}

const noop = (): undefined => undefined;
const audio = { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop };

function host(): MinigameHost {
  const root = document.createElement('div');
  document.body.appendChild(root);
  return {
    root, audio, cues: { animal: noop, tap: noop, ui: noop } as unknown as MinigameHost['cues'],
    t, reducedMotion: true, tapToPlace: false,
  } as unknown as MinigameHost;
}

const cb = { onCommit: noop, onErrorClassified: noop, onHintRequested: noop, onExit: noop, onDecline: noop };
const mounted: MinigameHandle[] = [];
afterEach(() => {
  for (const h of mounted.splice(0)) h.destroy();
  document.body.innerHTML = '';
});

/** Everything the child can read in the scene, the prompt aside. */
function sceneText(root: HTMLElement): string {
  return [...root.querySelectorAll('.oc-scene, .mg-caption, [class*="caption"]')].map((e) => e.textContent ?? '').join(' ');
}

describe('2. the order counter shows the order, not the answer', () => {
  it('before any answer: "Your order" and the running count, never the 8 needed', () => {
    const h = host();
    mounted.push(orderCounterMinigame.mount(orderTask({ animalCount: 2, perAnimal: 4, total: 8 }, 'total', 8, 'tasks.feeding.order.total'), h, cb));
    const text = sceneText(h.root);
    expect(text).not.toMatch(/\b8\b/);
    expect(text).not.toMatch(/needed/);
    expect(h.root.querySelector('.oc-note')?.textContent).toBe('Your order');
    expect(h.root.querySelector('.oc-total')?.textContent).toBe('0 on the tray');
  });

  it('going over with packs shows no placeholders and no target before commit', () => {
    const h = host();
    mounted.push(orderCounterMinigame.mount(orderTask({ total: 8 }, 'total', 8), h, cb));
    const five = [...h.root.querySelectorAll<HTMLButtonElement>('.oc-shelf button')].find((b) => /5/.test(b.textContent ?? '') || /5/.test(b.getAttribute('aria-label') ?? ''))!;
    five.click();
    five.click();
    const all = h.root.textContent ?? '';
    expect(all).not.toMatch(/\{\w+\}/);
    expect(sceneText(h.root)).not.toMatch(/\b8\b/);
    expect(h.root.querySelector('.oc-total')?.textContent).toBe('10 on the tray');
  });
});

describe('5. the till asks its question once', () => {
  const gbp = currencies.find((c) => c.code === 'GBP')!;
  const open = (amounts: number[], tier: 'grouped' | 'stretch', yesterday: number | null) => {
    const api = createSettlementOverlay({
      state: buildSettlement(amounts, tier, yesterday), currency: gbp, audio: audio as never,
      tapToPlace: false, nowMs: () => 0, onConfirm: noop, onExit: noop,
    });
    document.body.appendChild(api.el);
    return api.el;
  };

  it('the cards come without an "altogether" question of their own: the task beneath asks it', () => {
    const el = open([50, 50, 100], 'grouped', null);
    expect(el.textContent).not.toContain(t('settlement.grouped.prompt'));
  });

  it('on a day that ties yesterday, today’s total is not printed beside the question that asks for it', () => {
    const el = open([100, 100], 'stretch', 200);
    expect(el.textContent).not.toContain('£2.00');
  });

  it('on a day that differs, both totals are given for the comparison', () => {
    const el = open([100, 100], 'stretch', 150);
    expect(el.textContent).toContain('£2.00');
    expect(el.textContent).toContain('£1.50');
  });
});
