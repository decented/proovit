/**
 * N-60: the unit facts are retired. An old save can still hold an item for
 * one (1 × n, n ÷ 1, n ÷ n) that is already due. It keeps its record, but
 * the scheduler never serves it: not in the plan, not from any review pool,
 * and not on any live route, session after session.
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

const T0 = Date.UTC(2026, 0, 5, 9, 0, 0);
const P: ProfileId = 'p-retired';

const day = (): GameDayState => ({
  dayNumber: 3, phase: 'morning', chores: [], visitorSeed: 1, deferredCues: [], mathsDecisionsMade: 0,
  momentsEnjoyed: 0, cleanliness: 1, optionalTasksDone: 0, closureOffersMade: 0, pendingConsequences: [],
} as unknown as GameDayState);

function item(atomId: string, over: Partial<ItemState> = {}): ItemState {
  return {
    profileId: P, cueItemId: `${atomId}#story`, atomId, familyId: `fam.${atomId}`,
    stabilityDays: 2, difficulty: 0.3, masteryState: 'learning',
    lastScoredReviewAt: T0 - 4 * DAY_MS, nextDueAt: T0 - DAY_MS, reviewCount: 3,
    unhintedSuccessDates: [], recentOutcomes: [{ atUtc: T0 - 4 * DAY_MS, correct: true, hinted: false, scored: true }],
    teachingMode: false, ...over,
  };
}

const retired = atoms.map((a) => a.id).filter((id) => isRetiredAtom(id));
const timesOne = retired.find((id) => id.startsWith('mult.fact.'))!;
const byOne = retired.find((id) => /^div\.fact\.([2-9]|\d\d)by1$/.test(id))!;
const byItself = retired.find((id) => /^div\.fact\.([2-9]|\d\d)by\1$/.test(id))!;
const RETIRED = [timesOne, byOne, byItself];

/** An old save: retired unit-fact items already due (one long overdue, one in
 *  teaching mode, one secure), beside ordinary due items. No `canPose` is wired. */
function oldSave(): ItemState[] {
  return [
    item(timesOne, { nextDueAt: T0 - 9 * DAY_MS }),
    item(byOne, { teachingMode: true }),
    item(byItself, { masteryState: 'secure', stabilityDays: 40, reviewCount: 9 }),
    item('counting.cardinality.to10'),
    item('bonds.to10.3plus7'),
  ];
}

function scheduler(states: ItemState[], learner: LearnerState) {
  const clock = fixedClock(T0);
  return createScheduler({
    clock, rng: createRng('retired'), tableSteps,
    curriculum: createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock }),
    data: { itemStates: () => states, learnerState: () => learner },
  });
}

const placed: LearnerState = { ...createEmptyLearnerState(P), discoveryComplete: true };

describe('a retired unit fact already due on an old save is never served (N-60)', () => {
  it('the save holds three different unit facts', () => {
    expect(retired.length).toBe(35);
    expect(RETIRED.every(Boolean)).toBe(true);
    expect(new Set(RETIRED).size).toBe(3);
    for (const id of RETIRED) expect(isRetiredAtom(id), id).toBe(true);
  });

  it('is left out of the plan and never asked, session after session, and its record is untouched', () => {
    const states = oldSave();
    const before = structuredClone(states);
    for (let session = 0; session < 3; session++) {
      const s = scheduler(states, placed);
      const plan = s.buildSessionPlan(P, 12, T0 + session * DAY_MS);
      for (const id of RETIRED) expect(plan.slots.map((x) => x.intent.atomId)).not.toContain(id);
      // The ordinary due items still come.
      expect(plan.slots.some((x) => x.intent.atomId === 'bonds.to10.3plus7')).toBe(true);
      const asked: string[] = [];
      for (let i = 0; i < 30; i++) {
        const intent = s.nextTaskIntent(plan, day());
        if (!intent) break;
        asked.push(intent.atomId);
      }
      expect(asked.length).toBeGreaterThan(0);
      for (const id of RETIRED) expect(asked).not.toContain(id);
    }
    expect(states).toEqual(before);
  });
});
