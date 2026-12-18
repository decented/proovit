/**
 * Progression slice 1 — the times-table ladder, the 1× rule, the one-animal
 * rule and the big-herd guard, unit by unit.
 */

import { describe, expect, it } from 'vitest';
import type { ItemState, LearnerState } from '@core/types';
import { DAY_MS, fixedClock } from '@core/clock';
import { createRng } from '@core/rng';
import {
  countingAtomForOneTimes, factOpen, factorsOf, isOneTimesFact, ladderFactsFirst, noteFirstTry, tableProbeFacts, tableStatus, tablesOf,
} from '@core/curriculum/tableLadder';
import { herdForcedAboveLevel, isHerdTied } from '@core/generator/herdGuard';
import { createCurriculumGraph } from '@core/curriculum/graph';
import { createScheduler } from '@core/scheduler/scheduler';
import { createEmptyLearnerState } from '@core/learner/learnerModel';
import { initItemState } from '@core/scheduler/stability';
import { atoms, clusterOrder, probeAnchorAtomIds, tableSteps } from '@content/atoms';
import { templates } from '@content/templates';
import { learning } from '@tuning/index';

const T0 = Date.UTC(2026, 0, 5, 9, 0, 0);
const cfg = { steps: tableSteps, ...learning.tables };

function state(atomId: string, successDays: number[] = [], over: Partial<ItemState> = {}): ItemState {
  return {
    ...initItemState({ profileId: 'p', cueItemId: atomId + '#story', familyId: 'f', atomId, difficultyDefault: 0.3 }),
    reviewCount: successDays.length,
    recentOutcomes: successDays.map((d) => ({ atUtc: T0 + d * DAY_MS, correct: true, hinted: false, scored: true })),
    ...over,
  };
}
const learner = (firstTryFamilies: string[] = []): Pick<LearnerState, 'firstTryFamilies'> => ({ firstTryFamilies });
/** Families T × 2.. of a table, shown on two different days. */
const shown = (table: number, how: number) =>
  Array.from({ length: how }, (_, i) => state(`mult.fact.${Math.min(table, i + 2)}x${Math.max(table, i + 2)}`, [0, 1]));

describe('fact anatomy', () => {
  it('reads factors from multiplication and division facts, and spots the 1× family', () => {
    expect(factorsOf('mult.fact.3x10')).toEqual([3, 10]);
    expect(factorsOf('div.fact.30by3')).toEqual([3, 10]);
    expect(tablesOf('mult.fact.3x10')).toEqual([3, 10]);
    expect(tablesOf('mult.fact.4x4')).toEqual([4]);
    for (const id of ['mult.fact.1x7', 'div.fact.7by1', 'div.fact.7by7', 'mult.fact.1x1']) {
      expect(isOneTimesFact(id), id).toBe(true);
      expect(tablesOf(id), id).toEqual([]);
    }
    expect(isOneTimesFact('div.fact.49by7')).toBe(false);
    expect(factorsOf('bonds.to10.3plus7')).toBeNull();
  });

  it('turns a one-animal sum into counting a set of that size', () => {
    expect(countingAtomForOneTimes('mult.fact.1x4')).toBe('counting.cardinality.to5');
    expect(countingAtomForOneTimes('div.fact.8by1')).toBe('counting.cardinality.to10');
    expect(countingAtomForOneTimes('mult.fact.1x12')).toBeNull(); // past the counting atoms: no credit
    expect(countingAtomForOneTimes('mult.fact.2x4')).toBeNull();
  });
});

describe('the ladder: 10; 5 and 2; 4; 8; 3; 6 and 9; 7; 12 and 11', () => {
  it('opens only the tens for a new keeper, and probes the tens then the next step', () => {
    const s = tableStatus(learner(), [], cfg);
    expect([...s.open]).toEqual([10]);
    expect(s.openSteps).toBe(1);
    expect(s.probeTables).toEqual([10, 5, 2]);
    expect(factOpen('mult.fact.3x10', s)).toBe(true); // 10 × 3 is a tens fact
    expect(factOpen('div.fact.30by3', s)).toBe(true);
    expect(factOpen('mult.fact.3x4', s)).toBe(false);
    expect(factOpen('mult.fact.1x10', s)).toBe(false); // never
    expect(factOpen('bonds.to10.3plus7', s)).toBe(true); // not a table fact
  });

  it('secures a table on most of its facts right without help on two different days', () => {
    const eight = tableStatus(learner(), shown(10, 8), cfg);
    expect(eight.secured.has(10)).toBe(true);
    expect([...eight.open].sort((a, b) => a - b)).toEqual([2, 5, 10]); // 5 and 2 together
    expect(tableStatus(learner(), shown(10, 7), cfg).open.has(5)).toBe(false);
    // Twice on the same day is one day, not two.
    const sameDay = Array.from({ length: 11 }, (_, i) => state(`mult.fact.${Math.min(10, i + 2)}x${Math.max(10, i + 2)}`, [0, 0]));
    expect(tableStatus(learner(), sameDay, cfg).secured.has(10)).toBe(false);
    // Hinted successes do not count.
    const hinted = shown(10, 11).map((s0) => ({ ...s0, recentOutcomes: s0.recentOutcomes.map((o) => ({ ...o, hinted: true })) }));
    expect(tableStatus(learner(), hinted, cfg).secured.has(10)).toBe(false);
  });

  it('keeps old 1× evidence in the record but never counts it towards a table', () => {
    const ones = Array.from({ length: 12 }, (_, i) => state(`mult.fact.1x${i + 1}`, [0, 1, 2]));
    const s = tableStatus(learner(['1x10', '1x7', '1x5']), [...ones, ...shown(10, 7)], cfg);
    expect(s.secured.has(10)).toBe(false);
    expect(s.known.has(10)).toBe(false);
  });

  it('marks a table known for now from a few straight-off answers, a hard one among them', () => {
    expect(tableStatus(learner(['2x10', '5x10', '7x10']), [], cfg).known.has(10)).toBe(true);
    expect(tableStatus(learner(['2x10', '5x10', '3x10']), [], cfg).known.has(10)).toBe(false); // no hard one
    expect(tableStatus(learner(['2x10', '7x10']), [], cfg).known.has(10)).toBe(false); // too few
  });

  it('opens the fours only when both the fives and the twos are shown', () => {
    const tens = shown(10, 8);
    const fives = learner(['2x10', '5x10', '7x10', '2x5', '5x7']); // 5: 5x10, 2x5, 5x7
    const s = tableStatus(fives, tens, cfg);
    expect(s.known.has(5)).toBe(true);
    expect(s.open.has(4)).toBe(false);
    const both = tableStatus(learner(['2x10', '5x10', '7x10', '2x5', '5x7', '2x7']), tens, cfg); // 2: 2x10, 2x5, 2x7
    expect(both.open.has(4)).toBe(true);
    expect(both.open.has(8)).toBe(false);
    expect(both.probeTables).toEqual([4, 8]);
  });

  it('offers "have a go?" probes as first sights only: two easy facts, then a hard one', () => {
    const fresh = tableStatus(learner(), [], cfg);
    expect(tableProbeFacts(fresh, [], cfg).slice(0, 3)).toEqual(['mult.fact.2x10', 'mult.fact.5x10', 'mult.fact.7x10']);
    const met = [state('div.fact.20by10', [0])]; // 2 × 10 already met (as a share)
    expect(tableProbeFacts(fresh, met, cfg)[0]).toBe('mult.fact.5x10');
  });

  it('samples a harder family in the existing new slot after two easy first tries, only until one is attempted', () => {
    const ordered = ['bonds.to10.3plus7', 'mult.fact.4x10', 'mult.fact.6x10', 'div.fact.70by7'].map(id => ({id}));
    const first = (firstTries: string[], items: ItemState[]) => {
      const status = tableStatus(learner(firstTries), items, cfg);
      return ladderFactsFirst(ordered, status, 1, { firstTries, items, cfg });
    };
    expect(first(['2x10'], [])[0]).toBe(ordered[1]);
    expect(first(['2x10','3x10'], [])).toEqual([ordered[2],ordered[0],ordered[1],ordered[3]]);
    // A missed hard share still counts as an attempt and its review is
    // left to spacing. The next new job returns to the usual order.
    expect(first(['2x10','3x10'], [state('div.fact.60by6', [], { reviewCount:1 })])[0]).toBe(ordered[1]);
    // A declined probe cannot be used as evidence or immediately brought
    // forward as the harder family.
    expect(first(['2x10','3x10'], [state('mult.fact.6x10')])[0]).toBe(ordered[3]);
  });

  it('notes a family answered straight off only on its very first sight, unaided', () => {
    const l = createEmptyLearnerState('p');
    expect(noteFirstTry(l, 'mult.fact.7x10', [], true).firstTryFamilies).toEqual(['7x10']);
    expect(noteFirstTry(l, 'div.fact.70by7', [], true).firstTryFamilies).toEqual(['7x10']);
    expect(noteFirstTry(l, 'mult.fact.7x10', [], false)).toBe(l);
    expect(noteFirstTry(l, 'mult.fact.7x10', [state('div.fact.70by10', [0])], true)).toBe(l);
    expect(noteFirstTry(l, 'mult.fact.1x7', [], true)).toBe(l);
    expect(noteFirstTry(l, 'bonds.to10.3plus7', [], true)).toBe(l);
  });
});

describe('the scheduler honours the ladder', () => {
  const clock = fixedClock(T0);
  const graph = createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock });
  // Every fact "ready" so only the ladder (and the 1× rule) can hold one back.
  const facts = atoms.filter((a) => a.kind === 'fact' && /^(mult|div)\.fact\./.test(a.id));
  const curriculum = Object.assign(Object.create(graph), { getReadyAtoms: () => facts });
  const plan = (states: ItemState[], l: LearnerState, withLadder = true) =>
    createScheduler({
      clock, rng: createRng('ladder'), curriculum, ...(withLadder ? { tableSteps } : {}),
      data: { itemStates: () => states, learnerState: () => l },
    }).buildSessionPlan('p', 60, T0);
  const placed = { ...createEmptyLearnerState('p'), discoveryComplete: true };

  it('introduces only facts from open tables, and never a 1× fact', () => {
    const news = plan([], placed).slots.filter((x) => x.share === 'new');
    expect(news.length).toBeGreaterThan(0);
    for (const slot of news) {
      expect(tablesOf(slot.intent.atomId), slot.intent.atomId).toContain(10);
    }
    for (const slot of plan([], placed, false).slots) expect(isOneTimesFact(slot.intent.atomId)).toBe(false);
  });

  it('keeps a table open on a day when none of its prerequisite reviews can be posed', () => {
    const tens = shown(10, 8);
    const scheduler = createScheduler({
      clock, rng:createRng('open'), curriculum, tableSteps,
      data:{ itemStates:() => tens, learnerState:() => placed },
      canPoseNew:id => id === 'mult.fact.2x5',
    });
    const slots = scheduler.buildSessionPlan('p', 12, T0).slots;
    expect(slots.map(s => s.intent.atomId)).toEqual(['mult.fact.2x5']);
    expect(slots[0]?.share).toBe('new');
  });

  it('never brings an old 1× item back as a review, and leaves its record alone', () => {
    const old = state('mult.fact.1x7', [0], { nextDueAt: T0 - DAY_MS, lastScoredReviewAt: T0 - 3 * DAY_MS, masteryState: 'learning' });
    const states = [old];
    const slots = plan(states, placed).slots.map((x) => x.intent.atomId);
    expect(slots).not.toContain('mult.fact.1x7');
    expect(states[0]).toBe(old);
  });

  it('keeps reviewing a fact the child has already met, even from a closed table', () => {
    const met = state('mult.fact.3x4', [0], { nextDueAt: T0 - DAY_MS, lastScoredReviewAt: T0 - 3 * DAY_MS, masteryState: 'learning' });
    expect(plan([met], placed).slots.map((x) => x.intent.atomId)).toContain('mult.fact.3x4');
  });
});

describe('the big-herd guard', () => {
  const feedTotal = templates.find((t) => t.templateId === 'feed-total-order')!;
  const array = templates.find((t) => t.templateId === 'feed-tray-array')!;
  const tens = tableStatus(learner(), [], cfg);
  const q = (canonicalExpression: string, canonicalAnswer: number) => ({ canonicalExpression, canonicalAnswer });

  it('knows which stories take their numbers from the herd', () => {
    expect(isHerdTied(feedTotal)).toBe(true);
    expect(isHerdTied(array)).toBe(false);
  });

  it('swaps a job when two goats would force 2 × 4 on a child still on the tens', () => {
    expect(herdForcedAboveLevel(q('2 * 4', 8), feedTotal, 'mult.concept.equal-groups', tens, [])).toBe(true);
    expect(herdForcedAboveLevel(q('2 * 4', 8), feedTotal, 'mult.fact.2x4', tens, [])).toBe(false); // asked for exactly this
    expect(herdForcedAboveLevel(q('1 * 4', 4), feedTotal, 'mult.fact.2x4', tens, [])).toBe(false); // one goat: counting
    expect(herdForcedAboveLevel(q('2 * 10', 20), feedTotal, 'mult.fact.2x4', tens, [])).toBe(false); // tens are open
    expect(herdForcedAboveLevel(q('2 * 4', 8), array, 'mult.concept.array', tens, [])).toBe(false); // not the herd's doing
    expect(herdForcedAboveLevel(q('2 * 4', 8), feedTotal, 'mult.concept.equal-groups', tens, [state('mult.fact.2x4', [0])])).toBe(false);
  });
});
