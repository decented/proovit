/**
 * Settlement embedded-task tests — the grouped/stretch task is built FROM
 * the day's real payment groups: its numbers are the group cards' numbers
 * and its answer is exactly the total that confirm banks. The instance goes
 * through the ordinary runtime validator (no brand bypass).
 */

import { describe, expect, it } from 'vitest';

import type { TaskIntent } from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import { buildSettlement } from '@core/economy/settlement';
import {
  buildCompareTemplate,
  buildSettlementSlotTask,
  buildTakingsTemplate,
} from '@core/economy/settlementTask';
import { currencies } from '@content/currencies';
import { catalogue } from '@content/strings';

const currencyRegistry = Object.fromEntries(currencies.map((c) => [c.code, c]));

const world: WorldSnapshot = {
  animals: [],
  unlockedSpecies: ['goat', 'rabbit', 'chicken'],
  supplies: {},
  currencyCode: 'GBP',
  locationId: null,
};

function intentFor(atomId: string): TaskIntent {
  return {
    cueItemId: `${atomId}#story`,
    atomId,
    familyId: `fam.${atomId}`,
    promptForm: 'story',
    targetRepresentation: 'pictorial',
    stage: 'M1',
    purpose: 'settlement',
    schedulerReason: 'embedded settlement moment',
    selectionReasonCodes: ['settlement'],
    predictedRecall: null,
    previousIntervalSeconds: null,
    contextNovelty: 'practised',
    isBridgeItem: false,
    isDelayedCheck: false,
  };
}

function build(amounts: readonly number[], tier: 'grouped' | 'stretch', yesterday: number | null) {
  const settlement = buildSettlement(amounts, tier, yesterday);
  return buildSettlementSlotTask({
    settlement,
    yesterdayTotalMinor: yesterday,
    dayNumber: 3,
    intent: intentFor('money.total.grouped'),
    world,
    currencies: currencyRegistry,
    // The real catalogue (N-81): an identity resolver hid the validator's
    // rejection of the old "{count1} visitors…" sentences.
    resolveString: (key) => catalogue[key]?.text ?? key,
    generatorBuild: 'test',
  });
}

describe('grouped tier: the task IS the day’s takings', () => {
  it('two real groups → validated instance whose answer is the banked total', () => {
    const amounts = [250, 250, 250, 300]; // 3 × 250 + 1 × 300 = 1050
    const task = build(amounts, 'grouped', null);
    expect(task).not.toBeNull();
    expect(task!.canonicalAnswer).toBe(1050);
    expect(task!.minigameId).toBe('settlement');
    expect(task!.promptTextKey).toBe('tasks.settlement.takings.all');
    // The variables ARE the real groups (count-major order from groupPayments).
    expect(task!.variables.count1).toBe(3);
    expect(task!.variables.amount1).toBe(250);
    expect(task!.variables.count2).toBe(1);
    expect(task!.variables.amount2).toBe(300);
  });

  it('one, three or more groups ask the same one question, and every group counts (N-81)', () => {
    const one = build([120, 120, 120], 'grouped', null);
    expect(one!.promptTextKey).toBe('tasks.settlement.takings.all');
    expect(one!.canonicalAnswer).toBe(360);

    const three = build([100, 100, 150, 200], 'grouped', null);
    expect(three!.promptTextKey).toBe('tasks.settlement.takings.all');
    expect(three!.canonicalAnswer).toBe(550);

    const five = build([10, 20, 20, 50, 100, 200, 200], 'grouped', null);
    expect(five!.canonicalAnswer).toBe(600);
    expect(five!.variables.count5).toBe(1);
  });

  it('money slots are currency-formatted in the prompt (2-dp display)', () => {
    const task = build([250, 250, 300], 'grouped', null);
    expect(String(task!.promptSlots.amount1)).toBe('£2.50');
  });

  it('builds deterministically: same settlement, same instance', () => {
    const a = build([250, 250, 300], 'grouped', null);
    const b = build([250, 250, 300], 'grouped', null);
    expect(a!.instanceId).toBe(b!.instanceId);
    expect(a!.contentHash).toBe(b!.contentHash);
  });
});

describe('stretch tier: the real yesterday comparison', () => {
  it('a better day asks how much MORE, over the true totals', () => {
    const task = build([300, 300, 300], 'stretch', 600); // today 900, yesterday 600
    expect(task).not.toBeNull();
    expect(task!.promptTextKey).toBe('tasks.settlement.compare.more');
    expect(task!.canonicalAnswer).toBe(300);
    expect(task!.variables.today).toBe(900);
    expect(task!.variables.yesterday).toBe(600);
  });

  it('a quieter day asks how much LESS — never framed as failure', () => {
    const task = build([200, 200], 'stretch', 700); // today 400, yesterday 700
    expect(task!.promptTextKey).toBe('tasks.settlement.compare.less');
    expect(task!.canonicalAnswer).toBe(300);
  });

  it('no yesterday (or an equal day) falls back to the grouped totalling', () => {
    expect(buildCompareTemplate(900, null, 3)).toBeNull();
    expect(buildCompareTemplate(900, 900, 3)).toBeNull();
    const task = build([300, 300, 300], 'stretch', null);
    expect(task!.promptTextKey).toBe('tasks.settlement.takings.all');
    expect(task!.canonicalAnswer).toBe(900);
  });
});

describe('template construction edges', () => {
  it('returns null with no groups (caller falls back, never blocks the day)', () => {
    const settlement = buildSettlement([], 'grouped', null);
    expect(buildTakingsTemplate(settlement, 1)).toBeNull();
  });
});
