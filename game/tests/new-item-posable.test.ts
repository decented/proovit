/**
 * N-63: a new item no job of the day can pose never takes a new-item place,
 * and a fact met only as a declined "have a go?" is not lost.
 *
 * `money.concept.coin-values` was planned as a new item on most days and
 * never arrived, because no care chore can pose it: it held one of the day's
 * new-item places for nothing. New-item selection (placement and after) now
 * passes over any atom the app says no chore of the day can pose; the next
 * candidate takes the place. An item already met still comes back when due
 * as soon as there is an activity that can pose it.
 */

import { describe, expect, it } from 'vitest';
import type { GameDayState, ItemState, LearnerState, ProfileId } from '@core/types';
import { DAY_MS, fixedClock } from '@core/clock';
import { createRng } from '@core/rng';
import { createScheduler } from '@core/scheduler/scheduler';
import { createCurriculumGraph } from '@core/curriculum/graph';
import { isRetiredAtom } from '@core/curriculum/tableLadder';
import { createEmptyLearnerState } from '@core/learner/learnerModel';
import { atoms, clusterOrder, probeAnchorAtomIds, tableSteps } from '@content/atoms';
import { ALL_CHORES, choreCanPose, placeCanPose } from '@app/game';
import { templates } from '@content/templates';
import { matchesAtomSelector } from '@core/generator/authoring';

const T0 = Date.UTC(2026, 0, 5, 9, 0, 0);
const P: ProfileId = 'p-pose';

function newSlots(learner: LearnerState, states: ItemState[], canPoseNew?: (id: string) => boolean): string[] {
  const clock = fixedClock(T0);
  const scheduler = createScheduler({
    clock, rng: createRng('pose'), tableSteps,
    curriculum: createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock }),
    data: { itemStates: () => states, learnerState: () => learner },
    ...(canPoseNew ? { canPoseNew } : {}),
  });
  return scheduler.buildSessionPlan(P, 12, T0).slots.filter((s) => s.share === 'new').map((s) => s.intent.atomId);
}

const placing = createEmptyLearnerState(P);
const emptyDay = (): GameDayState => ({
  dayNumber: 1, phase: 'morning', chores: [], visitorSeed: 1, deferredCues: [], mathsDecisionsMade: 0,
  momentsEnjoyed: 0, cleanliness: 1, optionalTasksDone: 0, closureOffersMade: 0, pendingConsequences: [],
} as unknown as GameDayState);
const placed: LearnerState = { ...createEmptyLearnerState(P), discoveryComplete: true };

/** A child who has met and secured every atom except `open` (placed, nothing due). */
function securedExcept(open: readonly string[]): { learner: LearnerState; states: ItemState[] } {
  const done = atoms.map((a) => a.id).filter((id) => !open.includes(id));
  const atomsState: Record<string, unknown> = {};
  for (const id of done) {
    atomsState[id] = {
      channels: {
        conceptInteractive: { alpha: 6, beta: 1, lastObservedDay: 1, effectiveEvidence: 6 },
        conceptVisual: { alpha: 5, beta: 1, lastObservedDay: 1, effectiveEvidence: 5 },
      },
      support: { minimumHelpfulHint: null, independentSuccesses: 5, scaffoldedSuccesses: 1 },
      misconceptions: {}, stage: 'R0', recentContextFamilies: [],
    };
  }
  const learner = { ...createEmptyLearnerState(P), discoveryComplete: true, atoms: atomsState } as unknown as LearnerState;
  const states: ItemState[] = done.map((atomId) => ({
    profileId: P, cueItemId: `${atomId}#default`, atomId, familyId: `fam.${atomId}`,
    stabilityDays: 20, difficulty: 0.3, masteryState: 'secure', lastScoredReviewAt: T0 - DAY_MS, nextDueAt: T0 + 30 * DAY_MS,
    reviewCount: 8, unhintedSuccessDates: [], recentOutcomes: [], teachingMode: false,
  }));
  return { learner, states };
}

describe('new items only from what a job today can pose (N-63)', () => {
  it('bonds to 100 cannot be posed by any job, though their tags and selectors pass; ones that can be posed still can', () => {
    const to100 = atoms.map((a) => a.id).filter((id) => id.startsWith('bonds.to100.'));
    expect(to100.length).toBeGreaterThan(0);
    // The old check (tags and selectors) said yes to these: that was the trap.
    const byTags = templates.filter((t) => t.status === 'live' && t.atomSelectors.some((sel) => to100.some((id) => matchesAtomSelector(sel, id))));
    expect(byTags.length).toBeGreaterThan(0);
    for (const id of to100) expect(choreCanPose(id, ALL_CHORES), id).toBe(false);
    for (const id of ['bonds.to10.3plus7', 'bonds.to20.8plus12', 'mult.fact.2x10', 'mult.concept.equal-groups']) {
      expect(choreCanPose(id, ALL_CHORES), id).toBe(true);
    }
  });

  it('no job, the shop or the till can pose a retired unit fact', () => {
    const retired = atoms.map((a) => a.id).filter((id) => isRetiredAtom(id));
    expect(retired.length).toBe(35);
    for (const id of retired) expect(choreCanPose(id, ALL_CHORES), id).toBe(false);
  });

  it('a child ready for bonds to 100 is never given one as a new item, and the next atom that can be posed still is', () => {
    const to100 = atoms.map((a) => a.id).filter((id) => id.startsWith('bonds.to100.'));
    const open = [...to100, 'bonds.to20.8plus12'];
    const { learner, states } = securedExcept(open);
    const clock = fixedClock(T0);
    const slots = (canPoseNew?: (id: string) => boolean) => createScheduler({
      clock, rng: createRng('to100'), tableSteps,
      curriculum: createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock }),
      data: { itemStates: () => states, learnerState: () => learner },
      ...(canPoseNew ? { canPoseNew } : {}),
    }).buildSessionPlan(P, 12, T0).slots.filter((s) => s.share === 'new').map((s) => s.intent.atomId);
    // Without the guard they take the new-item places (this is what the child met).
    expect(slots().some((id) => to100.includes(id))).toBe(true);
    const guarded = slots((id) => choreCanPose(id, ALL_CHORES));
    expect(guarded.some((id) => to100.includes(id))).toBe(false);
    expect(guarded).toContain('bonds.to20.8plus12');
  });

  it('the app knows what its chores, the shop and the till can pose', () => {
    expect(choreCanPose('mult.concept.equal-groups', ALL_CHORES)).toBe(true);
    expect(choreCanPose('bonds.to10.3plus7', ALL_CHORES)).toBe(true);
    expect(choreCanPose('mult.fact.2x10', ['feeding'])).toBe(true);
    // Money is posed at the till and the shop, open every day.
    for (const id of ['money.concept.coin-values', 'money.count.mixed', 'money.make.amounts', 'money.change.give']) {
      expect(choreCanPose(id, ['feeding']), id).toBe(true);
    }
  });

  for (const [label, learner] of [['while placing', placing], ['once placed', placed]] as const) {
    it(`${label}, an atom nothing can pose gives its place to the next candidate`, () => {
      const free = newSlots(learner, []);
      expect(free.length).toBeGreaterThan(0);
      const blocked = free[0]!;
      const posed = newSlots(learner, [], (id) => id !== blocked);
      expect(posed).not.toContain(blocked);
      for (const id of free.slice(1)) expect(posed).toContain(id);
      // While placing there are always more anchors: the place is taken by
      // the next one. Once placed with nothing met, only the floor atoms are
      // ready, so the place may simply stay empty.
      if (learner === placing) expect(posed.length).toBe(free.length);
    });
  }

  it('a child who shops moves past coin values: the shop’s pull finds the next money step', () => {
    // Coin values met and secure (two representations, a fresh scored review),
    // as are the counting atoms it rests on.
    const secure = ['counting.numeral.to10', 'counting.compare.to10', 'money.concept.coin-values', 'strategy.skip-count'];
    const learner: LearnerState = { ...createEmptyLearnerState(P), discoveryComplete: true };
    const atomsState: Record<string, unknown> = {};
    for (const id of secure) {
      atomsState[id] = {
        channels: {
          conceptInteractive: { alpha: 6, beta: 1, lastObservedDay: 1, effectiveEvidence: 6 },
          conceptVisual: { alpha: 5, beta: 1, lastObservedDay: 1, effectiveEvidence: 5 },
        },
        support: { minimumHelpfulHint: null, independentSuccesses: 5, scaffoldedSuccesses: 1 },
        misconceptions: {}, stage: 'R0', recentContextFamilies: [],
      };
    }
    const placedSecure = { ...learner, atoms: atomsState } as unknown as LearnerState;
    const states: ItemState[] = secure.map((atomId) => ({
      profileId: P, cueItemId: `${atomId}#default`, atomId, familyId: `fam.${atomId}`,
      stabilityDays: 20, difficulty: 0.3, masteryState: 'secure', lastScoredReviewAt: T0 - DAY_MS, nextDueAt: T0 + 10 * DAY_MS,
      reviewCount: 8, unhintedSuccessDates: [], recentOutcomes: [], teachingMode: false,
    }));
    const clock = fixedClock(T0);
    const scheduler = createScheduler({
      clock, rng: createRng('shop'), tableSteps,
      curriculum: createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock }),
      data: { itemStates: () => states, learnerState: () => placedSecure },
      canPoseNew: (id) => choreCanPose(id, ALL_CHORES),
    });
    const plan = scheduler.buildSessionPlan(P, 12, T0);
    // Walk right past the shop slot on the feeding round. The shop must
    // still be able to draw it afterwards, and only once.
    for (let i = 0; i <= plan.slots.length; i++) {
      const intent = scheduler.nextTaskIntent(plan, emptyDay(), id => placeCanPose(id, 'feeding'));
      if (!intent) break;
      expect(intent.atomId).not.toMatch(/^money\./);
    }
    // The shop's moment (game.ts scopedMoneyIntent) pulls a money slot from the plan.
    const pulled = scheduler.nextTaskIntentWhere(plan, emptyDay(), (id) => id.startsWith('money.'));
    expect(pulled?.atomId).toBe('money.count.mixed');
    expect(pulled?.purpose).toBe('new');
    expect(scheduler.nextTaskIntentWhere(plan, emptyDay(), id => id === pulled?.atomId)).toBeNull();
  });

  it.each(atoms.filter(a => a.kind === 'strategy').map(a => a.id))(
    'reaches the new %s task using the farm’s actual placement filters',
    atom => {
      const clock = fixedClock(T0);
      const { learner, states } = securedExcept([atom]);
      const scheduler = createScheduler({
        clock, rng: createRng('strategy'), tableSteps,
        curriculum: createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock }),
        data: { itemStates: () => states, learnerState: () => learner },
        canPoseNew: id => choreCanPose(id, ALL_CHORES),
      });
      const plan = scheduler.buildSessionPlan(P, 12, T0);
      const till = atom === 'strategy.change.count-up';
      let feed;
      for (let i = 0; i <= plan.slots.length; i++) {
        feed = scheduler.nextTaskIntent(plan, emptyDay(), id => placeCanPose(id, 'feeding'));
        if (!feed || feed.atomId === atom) break;
      }
      if (till) expect(feed?.atomId).not.toBe(atom);
      const turn = till ? scheduler.nextTaskIntentWhere(plan, emptyDay(), id => id === atom) : feed;
      expect(turn?.atomId).toBe(atom);
      expect(turn?.purpose).toBe('new');
      expect(placeCanPose(atom, 'shop')).toBe(till);
      for (const chore of ['feeding', 'water', 'mucking-out', 'egg-collection']) {
        expect(placeCanPose(atom, chore), chore).toBe(!till);
      }
    },
  );

  it('an item already met still comes back when it is due', () => {
    const due: ItemState = {
      profileId: P, cueItemId: 'money.concept.coin-values#match', atomId: 'money.concept.coin-values', familyId: 'fam.money.coins',
      stabilityDays: 2, difficulty: 0.3, masteryState: 'learning', lastScoredReviewAt: T0 - 3 * DAY_MS, nextDueAt: T0 - DAY_MS,
      reviewCount: 2, unhintedSuccessDates: [], recentOutcomes: [], teachingMode: false,
    };
    const clock = fixedClock(T0);
    const scheduler = createScheduler({
      clock, rng: createRng('pose'), tableSteps,
      curriculum: createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock }),
      data: { itemStates: () => [due], learnerState: () => placed },
      canPoseNew: (id) => choreCanPose(id, ALL_CHORES),
    });
    const slots = scheduler.buildSessionPlan(P, 12, T0).slots;
    expect(slots.some((s) => s.intent.atomId === 'money.concept.coin-values' && s.share !== 'new')).toBe(true);
  });

  it.each([
    { reason: 'due behind other reviews', due: true, elapsed: [3, 4, 5] },
    { reason: 'due with high recall', due: true, elapsed: [2.3, 2.6, 2] },
    { reason: 'still acquiring with high recall', due: false, elapsed: [2.3, 2.6, 2] },
  ])('keeps a table prerequisite in reach on short mornings when $reason', ({ due, elapsed }) => {
    const clock = fixedClock(T0);
    const prerequisite = 'mult.concept.equal-groups';
    const ids = ['bonds.to10.3plus7', 'bonds.to10.4plus6', prerequisite];
    const states: ItemState[] = ids.map((atomId, i) => ({
      profileId: P, cueItemId: `${atomId}#story`, atomId, familyId: `fam.${atomId}`,
      stabilityDays: 2, difficulty: 0.3, masteryState: 'learning', lastScoredReviewAt: T0 - elapsed[i]! * DAY_MS,
      nextDueAt: atomId === prerequisite && !due ? T0 + DAY_MS : T0 - DAY_MS,
      reviewCount: 2, unhintedSuccessDates: [], recentOutcomes: [], teachingMode: false,
    }));
    const scheduler = createScheduler({
      clock, rng: createRng('short'), tableSteps,
      curriculum: createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock }),
      data: { itemStates: () => states, learnerState: () => placed },
      canPoseNew: id => ids.includes(id),
    });
    const plan = scheduler.buildSessionPlan(P, 12, T0);
    expect(plan.slots.map(s => s.intent.atomId).sort()).toEqual([...ids].sort());
    expect(plan.slots.every(s => s.share === 'due')).toBe(true);
    // The stronger of the two other reviews still closes the plan.
    expect(plan.slots.at(-1)?.intent.atomId).toBe('bonds.to10.3plus7');
    // A separate acquisition slot interleaves after the first due review.
    if (!due) expect(scheduler.nextTaskIntent(plan, emptyDay())?.atomId).toBe('bonds.to10.4plus6');
    expect(scheduler.nextTaskIntent(plan, emptyDay())?.atomId).toBe(prerequisite);
  });

  it('rests unavailable reviews, support and probes, without losing the record or consuming the new-item budget', () => {
    const clock = fixedClock(T0);
    const due = (atomId: string, teachingMode = false): ItemState => ({
      profileId: P, cueItemId: `${atomId}#story`, atomId, familyId: `fam.${atomId}`,
      stabilityDays: 2, difficulty: 0.3, masteryState: 'learning', lastScoredReviewAt: T0 - 3 * DAY_MS,
      nextDueAt: T0 - DAY_MS, reviewCount: 2, unhintedSuccessDates: [], recentOutcomes: [], teachingMode,
    });
    const blocked = atoms.filter(a => a.id.startsWith('bonds.to100.')).map(a => a.id);
    const available = 'bonds.to10.3plus7';
    const states = [due(available), ...blocked.map((id, i) => due(id, i === 0))];
    const before = structuredClone(states);
    const makeScheduler = (items: ItemState[]) => createScheduler({
      clock, rng: createRng('review'), tableSteps,
      curriculum: createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock }),
      data: { itemStates: () => items, learnerState: () => placed },
      canPoseNew: id => choreCanPose(id, ALL_CHORES),
    });
    const s = makeScheduler(states);
    const ordinary = makeScheduler([due(available)]).buildSessionPlan(P, 12, T0);
    for (const id of blocked) {
      s.requestProbe({ atomId: id, ruleId: 'test', taskFamilies: [] });
      s.requestFollowUp({ atomId: id, kind: 'guidedReconstruction' });
      s.requestFollowUp({ atomId: id, kind: 'delayedTransfer' });
    }
    const plan = s.buildSessionPlan(P, 12, T0);
    expect(plan.newCueBudget).toBe(ordinary.newCueBudget);
    expect(plan.overloadedSessions).toBe(ordinary.overloadedSessions);
    expect(plan.slots.map(x => x.intent.atomId)).toContain(available);
    for (const slot of plan.slots) expect(blocked).not.toContain(slot.intent.atomId);
    expect(s.nextTaskIntentWhere(plan, emptyDay(), id => blocked.includes(id))).toBeNull();
    for (let i = 0; i < plan.slots.length; i++) {
      const intent = s.nextTaskIntent(plan, emptyDay());
      if (!intent) break;
      expect(blocked).not.toContain(intent.atomId);
    }
    expect(states).toEqual(before);
  });

  it('skips an unavailable slot in an old plan, then reviews it on a day when it can be posed', () => {
    const clock = fixedClock(T0);
    const atomId = 'mult.fact.3x10';
    const due: ItemState = {
      profileId: P, cueItemId: atomId + '#story', atomId, familyId: 'fam.mult.3x10x30',
      stabilityDays: 2, difficulty: 0.3, masteryState: 'learning', lastScoredReviewAt: T0 - 3 * DAY_MS,
      nextDueAt: T0 - DAY_MS, reviewCount: 2, unhintedSuccessDates: [], recentOutcomes: [], teachingMode: false,
    };
    let available = true;
    const s = createScheduler({
      clock, rng: createRng('old'), tableSteps,
      curriculum: createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock }),
      data: { itemStates: () => [due], learnerState: () => placed },
      canPoseNew: id => available && id === atomId,
    });
    const oldPlan = s.buildSessionPlan(P, 12, T0);
    expect(oldPlan.slots).toHaveLength(1);
    available = false;
    expect(s.nextTaskIntentWhere(oldPlan, emptyDay(), () => true)).toBeNull();
    expect(s.nextTaskIntent(oldPlan, emptyDay())).toBeNull();
    available = true;
    const next = s.buildSessionPlan(P, 12, T0 + DAY_MS);
    expect(s.nextTaskIntent(next, emptyDay())?.atomId).toBe(atomId);
  });

  it('a fact met only as a declined "have a go?" can still come as a new item', () => {
    const free = newSlots(placing, []);
    const atomId = free[0]!;
    const declined: ItemState = {
      profileId: P, cueItemId: `${atomId}#probe`, atomId, familyId: `fam.${atomId}`,
      stabilityDays: 0, difficulty: 0.3, masteryState: 'encoding', lastScoredReviewAt: null, nextDueAt: null,
      reviewCount: 0, unhintedSuccessDates: [], recentOutcomes: [{ atUtc: T0 - DAY_MS, correct: false, hinted: false, scored: false }],
      teachingMode: false,
    };
    expect(newSlots(placing, [declined])).toContain(atomId);
    // Met and scored: it is a review now, not a new item.
    const scored: ItemState = { ...declined, lastScoredReviewAt: T0 - DAY_MS, nextDueAt: T0 + DAY_MS, reviewCount: 1, masteryState: 'learning' };
    expect(newSlots(placing, [scored])).not.toContain(atomId);
  });
});
