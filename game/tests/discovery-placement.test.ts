/**
 * D10 new-profile placement: probe through play, no age question.
 *
 * The probe frontier was built and unit-tested against the graph but nothing
 * ever called it, so every new profile was introduced at the floor of the
 * curriculum — `counting.subitise.to5` and `counting.cardinality.to5`, the
 * only two atoms whose prerequisite gate an empty learner passes. A fluent
 * nine-year-old had to climb six prerequisite layers of material they already
 * knew before meeting anything at their level.
 *
 * Placement stays inference-through-play: no age is asked here or anywhere.
 */

import { describe, expect, it } from 'vitest';
import type { EvidenceRecord, ItemState, LearnerState, ProfileId } from '@core/types';
import { DAY_MS, fixedClock } from '@core/clock';
import { createRng } from '@core/rng';
import { createScheduler } from '@core/scheduler/scheduler';
import { createCurriculumGraph } from '@core/curriculum/graph';
import { applyOutcome, initItemState } from '@core/scheduler/stability';
import { schedulerTuning } from '@core/scheduler/config';
import { atoms, clusterOrder, probeAnchorAtomIds } from '@content/atoms';

const T0 = Date.UTC(2026, 0, 5, 9, 0, 0);
const P: ProfileId = 'p-test';

/** The two atoms an empty learner's prerequisite gate lets through. */
const FLOOR = ['counting.subitise.to5', 'counting.cardinality.to5'];

function learner(over: Partial<LearnerState> = {}): LearnerState {
  return {
    schemaVersion: 1,
    profileId: P,
    atoms: {},
    strategies: {},
    access: {},
    latencyBaselines: {},
    discoveryComplete: false,
    ...over,
  };
}

function plannedAtoms(state: LearnerState, states: ItemState[] = []): string[] {
  const clock = fixedClock(T0);
  const curriculum = createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock });
  const scheduler = createScheduler({
    clock,
    rng: createRng('discovery'),
    curriculum,
    data: { itemStates: () => states, learnerState: () => state },
  });
  return scheduler.buildSessionPlan(P, 12, T0).slots.map((s) => s.intent.atomId);
}

describe('new-profile placement', () => {
  it('offers the probe frontier, not just the floor of the graph', () => {
    const offered = plannedAtoms(learner());
    const anchorsOffered = offered.filter((id) =>
      (probeAnchorAtomIds as readonly string[]).includes(id),
    );
    expect(anchorsOffered.length).toBeGreaterThan(0);
    expect(offered.every((id) => FLOOR.includes(id))).toBe(false);
  });

  it('starts at the shallowest anchor so the first task is not the deepest one', () => {
    const offered = plannedAtoms(learner()).filter((id) =>
      (probeAnchorAtomIds as readonly string[]).includes(id),
    );
    // counting.compare.to10 sits 2 prerequisite layers up; mult.fact.2x5 sits 6.
    expect(offered[0]).toBe('counting.compare.to10');
    const deepest = offered.indexOf('mult.fact.2x5');
    if (deepest >= 0) expect(deepest).toBeGreaterThan(0);
  });

  it('hands back to the ordinary readiness gate once discovery is complete', () => {
    const offered = plannedAtoms(learner({ discoveryComplete: true }));
    expect(offered.length).toBeGreaterThan(0);
    for (const id of offered) {
      expect((probeAnchorAtomIds as readonly string[]).includes(id) && !FLOOR.includes(id)).toBe(
        false,
      );
    }
  });

  it('asks no age question — the anchors are structural entry points', () => {
    expect(JSON.stringify(probeAnchorAtomIds)).not.toMatch(/age|year|born/i);
  });
});

// ---------------------------------------------------------------------------
// D10 second half: an atom shown to be already known must not re-enter the
// scheduler from zero, or the child is taught what they just demonstrated.
// ---------------------------------------------------------------------------

interface OutcomeOpts {
  correct: boolean;
  hinted?: boolean;
  rtZ?: number | null;
  discovering: boolean;
}

function firstAttempt(o: OutcomeOpts): ItemState {
  const state = initItemState({
    profileId: P,
    cueItemId: 'counting.compare.to10#story',
    atomId: 'counting.compare.to10',
    familyId: 'fam.counting.compare',
    difficultyDefault: 0.3,
  });
  const record = {
    profileId: P,
    timestamp: T0,
    task: {
      cueItemId: state.cueItemId,
      atomIds: [state.atomId],
      familyId: state.familyId,
      interactionDemand: 'tap',
    },
    selection: { purpose: 'new', schedulerReason: 'probe', reasonCodes: ['PROBE'] },
    response: {
      firstResponse: o.correct ? 1 : 2,
      finalResponse: o.correct ? 1 : 2,
      correct: o.correct,
      scored: true,
      selfCorrected: false,
      postErrorRetest: false,
      strategyObservations: [],
      completionState: 'completed',
    },
    support: {
      hints: o.hinted ? [{ stage: 2, atMs: 100, requested: true, kind: 'structural' }] : [],
      assistLevel: o.hinted ? 2 : 0,
      workedSolutionShown: false,
      representationRevealCount: 0,
    },
    interaction: {
      latency: {
        decisionMs: 1200,
        executionMs: 300,
        excludedMs: 0,
        interactionDemand: 'tap',
        interrupted: false,
        backgroundMs: 0,
      },
    },
  } as unknown as EvidenceRecord;
  return applyOutcome(state, record, {
    rtZ: o.rtZ ?? null,
    cfg: schedulerTuning,
    discovering: o.discovering,
  });
}

describe('placement evidence seeds stability', () => {
  it('credits a fluent first success during discovery above the encoding floor', () => {
    const seeded = firstAttempt({ correct: true, rtZ: -0.4, discovering: true });
    expect(seeded.stabilityDays).toBeGreaterThan(schedulerTuning.initialStabilityEncodedDays);
    expect(seeded.nextDueAt).toBeGreaterThan(T0 + DAY_MS);
  });

  it('leaves the ordinary encoding ladder alone outside discovery', () => {
    const normal = firstAttempt({ correct: true, rtZ: -0.4, discovering: false });
    expect(normal.stabilityDays).toBeCloseTo(schedulerTuning.initialStabilityFirstSuccessDays, 6);
  });

  it('does not credit a hinted success — that is not a demonstration', () => {
    const hinted = firstAttempt({ correct: true, hinted: true, rtZ: -0.4, discovering: true });
    expect(hinted.stabilityDays).toBeLessThanOrEqual(
      schedulerTuning.initialStabilityFirstSuccessDays,
    );
  });

  it('does not credit a slow success — hesitation is not fluency', () => {
    const slow = firstAttempt({ correct: true, rtZ: 2.5, discovering: true });
    expect(slow.stabilityDays).toBeLessThanOrEqual(schedulerTuning.initialStabilityEncodedDays);
  });

  it('never credits a wrong answer', () => {
    const wrong = firstAttempt({ correct: false, rtZ: -1, discovering: true });
    expect(wrong.stabilityDays).toBeLessThanOrEqual(
      schedulerTuning.initialStabilityFirstSuccessDays,
    );
  });
});
