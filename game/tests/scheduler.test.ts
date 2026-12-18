/**
 * Scheduler acceptance tests (adaptive-retrieval brief §Acceptance checks).
 * Headless, deterministic: fixed clocks, seeded rng, fixture data only.
 */

import { describe, expect, it } from 'vitest';
import type {
  EvidenceRecord,
  GameDayState,
  InteractionDemand,
  ItemState,
  LearnerState,
  ProfileId,
  TaskIntent,
} from '@core/types';
import { DAY_MS, fixedClock } from '@core/clock';
import { createRng } from '@core/rng';
import {
  applyOutcome,
  computeMasteryState,
  createRtBaselines,
  initItemState,
  nextIntervalDays,
  predictRecall,
  rawIntervalDays,
  recallIntervalSeconds,
  rtFactorFor,
  rtZ,
  observeRt,
} from '@core/scheduler/stability';
import { schedulerTuning, evidenceTuning } from '@core/scheduler/config';
import { createScheduler, type SchedulerDataSource } from '@core/scheduler/scheduler';
import { createCurriculumGraph } from '@core/curriculum/graph';
import { atoms, clusterOrder, probeAnchorAtomIds } from '@content/atoms';

const T0 = Date.UTC(2026, 0, 5, 9, 0, 0); // fixed reference instant
const P: ProfileId = 'p-test';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeState(over: Partial<ItemState> & { cueItemId: string }): ItemState {
  return {
    profileId: P,
    familyId: 'fam.mult.3x4x12',
    atomId: 'mult.fact.3x4',
    stabilityDays: 10,
    difficulty: 0.3,
    masteryState: 'learning',
    lastScoredReviewAt: T0,
    nextDueAt: T0 + 10 * DAY_MS,
    reviewCount: 5,
    unhintedSuccessDates: [],
    recentOutcomes: [],
    teachingMode: false,
    ...over,
  };
}

interface RecordOpts {
  timestamp: number;
  cueItemId: string;
  atomId?: string;
  familyId?: string;
  correct?: boolean;
  hinted?: boolean;
  selfCorrected?: boolean;
  scored?: boolean;
  purpose?: EvidenceRecord['selection']['purpose'];
  postErrorRetest?: boolean;
  workedSolution?: boolean;
  decisionMs?: number;
  executionMs?: number;
  inputMode?: 'drag' | 'tapToPlace' | 'keyboard' | 'mixed';
  interactionDemand?: InteractionDemand;
  interrupted?: boolean;
}

let seq = 0;
function makeRecord(o: RecordOpts): EvidenceRecord {
  const correct = o.correct ?? true;
  seq += 1;
  return {
    recordId: `r${seq}`,
    schemaVersion: 1,
    appVersion: 'test',
    modelVersion: 'lm-test',
    contentVersion: 'test',
    profileId: P,
    sessionId: 's1',
    seq,
    timestamp: o.timestamp,
    gameDay: 1,
    dayPhase: 'morning',
    task: {
      instanceId: `i${seq}`,
      templateId: 'tpl',
      templateVersion: '1',
      seed: 1,
      contentHash: 'h',
      atomIds: [o.atomId ?? 'mult.fact.3x4'],
      cueItemId: o.cueItemId,
      familyId: o.familyId ?? 'fam.mult.3x4x12',
      promptForm: 'symbolic',
      representation: 'symbolic',
      symbolicAlongside: false,
      stage: 'S0',
      contextTags: [],
      contextFamily: 'ctx-a',
      numericalParams: {},
      difficultyBand: 1,
      languageDemand: 'none',
      interactionDemand: o.interactionDemand ?? 'tap',
      demands: {},
      transferDistance: 'none',
      unknownSlot: 'total',
      scenarioTag: 'feeding',
    },
    selection: {
      purpose: o.purpose ?? 'due',
      schedulerReason: 'test',
      reasonCodes: [],
      predictedRecall: null,
      previousIntervalSeconds: null,
      contextNovelty: 'practised',
      delayedRecallOpportunity: false,
      longDelay: false,
      lowEvidentialWeight: false,
      isBridgeItem: false,
      isDelayedCheck: false,
    },
    response: {
      firstResponse: 12,
      finalResponse: 12,
      correct,
      selfCorrected: o.selfCorrected ?? false,
      evidenceCredit: correct ? 1 : 0,
      errorType: null,
      matchedErrorRules: [],
      errorClass: correct ? 'none' : 'mathematical',
      strategyObservations: [],
      scored: o.scored ?? true,
      postErrorRetest: o.postErrorRetest ?? false,
      completionState: 'completed',
    },
    support: {
      hints: o.hinted
        ? [{ stage: 2, atMs: 100, requested: true, kind: 'structural' }]
        : [],
      assistLevel: o.hinted ? 2 : 0,
      scaffoldLevel: 'C',
      scaffolds: null,
      workedSolutionShown: o.workedSolution ?? false,
      usedManipulative: false,
      representationRevealCount: 0,
    },
    interaction: {
      latency: {
        decisionMs: o.decisionMs ?? 1500,
        executionMs: o.executionMs ?? 900,
        excludedMs: 0,
        interactionDemand: o.interactionDemand ?? 'tap',
        renderReadyAt: 0,
        firstActionAt: 1500,
        submittedAt: 2400,
        interrupted: o.interrupted ?? false,
        backgroundMs: 0,
      },
      misdropCount: 0,
      undoCount: 0,
      nearMissCount: 0,
      dragCancellations: 0,
      instructionReplays: 0,
      randomSearch: false,
      adaptation: {
        presentationModesOffered: [],
        presentationModesUsed: [],
        inputMode: o.inputMode ?? 'tapToPlace',
        adaptationReasonsActive: [],
        accessDiscountApplied: 0,
        childRelativeLatencyZ: null,
      },
    },
    stateBefore: [],
    stateAfter: [],
    modelDeltaSummary: {},
  };
}

function emptyLearner(): LearnerState {
  return {
    schemaVersion: 1,
    profileId: P,
    atoms: {},
    strategies: {},
    access: {},
    latencyBaselines: {},
    discoveryComplete: false,
  };
}

function emptyDay(): GameDayState {
  return {
    dayNumber: 1,
    phase: 'morning',
    chores: [],
    visitorSeed: 1,
    deferredCues: [],
    mathsDecisionsMade: 0,
    momentsEnjoyed: 0,
    cleanliness: 1,
    optionalTasksDone: 0,
    closureOffersMade: 0,
    pendingConsequences: [],
    settlement: null,
    resumePoint: null,
  };
}

/** Elapsed time (from T0) that yields predicted recall r for stability s. */
function elapsedForRecall(r: number, s: number): number {
  return ((s * Math.log(r)) / Math.log(0.9)) * DAY_MS;
}

function buildTestBench(states: ItemState[], seed = 'seed-1', learner?: LearnerState, canPoseNew?: (id: string) => boolean) {
  const store = new Map(states.map((s) => [s.cueItemId, s]));
  const data: SchedulerDataSource = {
    itemStates: () => [...store.values()],
    learnerState: () => learner ?? emptyLearner(),
  };
  const clock = fixedClock(T0);
  const curriculum = createCurriculumGraph({
    atoms,
    clusterOrder,
    probeAnchorAtomIds,
    clock,
  });
  const scheduler = createScheduler({
    clock,
    rng: createRng(seed),
    curriculum,
    data,
    ...(canPoseNew ? { canPoseNew } : {}),
  });
  const commit = (record: EvidenceRecord) => {
    const state = store.get(record.task.cueItemId);
    if (!state) throw new Error(`no state for ${record.task.cueItemId}`);
    const next = scheduler.applyOutcome(state, record);
    store.set(next.cueItemId, next);
    return next;
  };
  return { scheduler, store, clock, commit };
}

// ---------------------------------------------------------------------------
// 1–2. Forgetting-curve identities and interval inversion
// ---------------------------------------------------------------------------

describe('stability model identities', () => {
  it('R(0, S) ≈ 1 and R(S, S) ≈ 0.9 across a range of S', () => {
    for (const s of [0.5, 2, 10, 60, 300]) {
      const state = makeState({ cueItemId: `c#${s}`, stabilityDays: s });
      expect(predictRecall(state, T0)).toBeGreaterThan(0.99);
      expect(predictRecall(state, T0 + s * DAY_MS)).toBeCloseTo(0.9, 6);
    }
  });

  it('predicted recall after the raw interval equals the target (inverse identity, pre-jitter)', () => {
    const state = makeState({ cueItemId: 'c#inv', stabilityDays: 10 });
    const interval = rawIntervalDays(state, false);
    const r = predictRecall(state, T0 + interval * DAY_MS);
    expect(r).toBeCloseTo(schedulerTuning.targetRecall, 6);
  });

  it('intervals stay within [min, maxIntervalDays]; post-error ≤ 1 day', () => {
    const big = makeState({ cueItemId: 'c#big', stabilityDays: 365 });
    expect(nextIntervalDays(big, false, T0)).toBeLessThanOrEqual(
      schedulerTuning.maxIntervalDays,
    );
    const errored = makeState({
      cueItemId: 'c#err',
      recentOutcomes: [{ atUtc: T0, correct: false, hinted: false, scored: true }],
    });
    expect(nextIntervalDays(errored, false, T0)).toBeLessThanOrEqual(
      schedulerTuning.postErrorMaxIntervalDays * schedulerTuning.intervalJitterRange[1],
    );
  });
});

// ---------------------------------------------------------------------------
// 3–5. Update ordering properties
// ---------------------------------------------------------------------------

describe('stability update ordering', () => {
  it('success at R≈0.86 grows S more than success at R≈0.98 (desirable difficulty)', () => {
    const s0 = makeState({ cueItemId: 'c#dd', stabilityDays: 10 });
    const atTarget = applyOutcome(
      s0,
      makeRecord({ cueItemId: 'c#dd', timestamp: T0 + elapsedForRecall(0.86, 10) }),
    );
    const easy = applyOutcome(
      s0,
      makeRecord({ cueItemId: 'c#dd', timestamp: T0 + elapsedForRecall(0.98, 10) }),
    );
    expect(atTarget.stabilityDays).toBeGreaterThan(easy.stabilityDays);
  });

  it('failure at high predicted recall cuts S more than failure at low recall', () => {
    const s0 = makeState({ cueItemId: 'c#lapse', stabilityDays: 10 });
    const highR = applyOutcome(
      s0,
      makeRecord({
        cueItemId: 'c#lapse',
        correct: false,
        timestamp: T0 + elapsedForRecall(0.9, 10),
      }),
    );
    const lowR = applyOutcome(
      s0,
      makeRecord({
        cueItemId: 'c#lapse',
        correct: false,
        timestamp: T0 + elapsedForRecall(0.5, 10),
      }),
    );
    expect(highR.stabilityDays).toBeLessThan(lowR.stabilityDays);
    expect(highR.stabilityDays).toBeGreaterThanOrEqual(schedulerTuning.minStabilityDays);
  });

  it('hinted success grows S less than unhinted; post-error retest is damped', () => {
    const s0 = makeState({ cueItemId: 'c#hint', stabilityDays: 10 });
    const t = T0 + elapsedForRecall(0.86, 10);
    const unhinted = applyOutcome(s0, makeRecord({ cueItemId: 'c#hint', timestamp: t }));
    const hinted = applyOutcome(
      s0,
      makeRecord({ cueItemId: 'c#hint', timestamp: t, hinted: true }),
    );
    const damped = applyOutcome(
      s0,
      makeRecord({ cueItemId: 'c#hint', timestamp: t, postErrorRetest: true }),
    );
    expect(hinted.stabilityDays).toBeLessThan(unhinted.stabilityDays);
    expect(damped.stabilityDays).toBeLessThan(unhinted.stabilityDays);
    expect(damped.stabilityDays).toBeGreaterThan(s0.stabilityDays);
  });

  it('success after the worked solution was shown leaves S unchanged (copying is not retrieval)', () => {
    // Research: "Teaching versus scored-review flag — avoid counting copying
    // as retention." A partial hint still earns damped growth; the full
    // reveal earns none. It is not a failure either — S must not fall.
    const s0 = makeState({ cueItemId: 'c#reveal', stabilityDays: 10 });
    const t = T0 + elapsedForRecall(0.86, 10);
    const revealed = applyOutcome(
      s0,
      makeRecord({ cueItemId: 'c#reveal', timestamp: t, workedSolution: true }),
    );
    expect(revealed.stabilityDays).toBeCloseTo(s0.stabilityDays, 6);
    const hinted = applyOutcome(
      s0,
      makeRecord({ cueItemId: 'c#reveal', timestamp: t, hinted: true }),
    );
    expect(hinted.stabilityDays).toBeGreaterThan(revealed.stabilityDays);
  });

  it('caps an immediate retest after guided work even when the assisted answer was incorrect', () => {
    const cueItemId = 'c#guided';
    const before = makeState({ cueItemId });
    const timestamp = T0 + 4 * DAY_MS;
    const taught = applyOutcome(before, makeRecord({
      cueItemId, timestamp, scored: false, correct: false, hinted: true,
    }));
    expect(taught.lastScoredReviewAt).toBe(T0);
    expect(taught.nextDueAt).toBe(before.nextDueAt);
    expect(recallIntervalSeconds(taught, timestamp - 5000)).toBe(0);
    const retest = makeRecord({ cueItemId, timestamp: timestamp + 5000 });
    const after = applyOutcome(taught, retest);
    expect(after.unhintedSuccessDates).toEqual([]);
    expect(after.recentOutcomes.at(-1)?.recallGapMs).toBe(5000);
    expect(after.stabilityDays).toBeCloseTo(applyOutcome({ ...before, lastScoredReviewAt: timestamp }, retest).stabilityDays);
  });

  it('recognises successful teaching in older histories without inferring it from a decline', () => {
    const timestamp = T0 + 2 * DAY_MS;
    const older = makeState({ cueItemId: 'c#old', recentOutcomes: [
      { atUtc: timestamp, scored: false, correct: true, hinted: true },
      { atUtc: timestamp + 1000, scored: false, correct: false, hinted: false },
    ] });
    expect(recallIntervalSeconds(older, timestamp + 5000)).toBe(5);
  });

  it('self-corrected success sits between hinted and unhinted', () => {
    const s0 = makeState({ cueItemId: 'c#sc', stabilityDays: 10 });
    const t = T0 + elapsedForRecall(0.86, 10);
    const unhinted = applyOutcome(s0, makeRecord({ cueItemId: 'c#sc', timestamp: t }));
    const selfCorrected = applyOutcome(
      s0,
      makeRecord({ cueItemId: 'c#sc', timestamp: t, selfCorrected: true }),
    );
    const hinted = applyOutcome(
      s0,
      makeRecord({ cueItemId: 'c#sc', timestamp: t, hinted: true }),
    );
    expect(selfCorrected.stabilityDays).toBeLessThan(unhinted.stabilityDays);
    expect(selfCorrected.stabilityDays).toBeGreaterThan(hinted.stabilityDays);
  });
});

// ---------------------------------------------------------------------------
// 6–7. Response time: cold start, clamps, accuracy dominance
// ---------------------------------------------------------------------------

describe('response-time handling', () => {
  it('rtFactor is exactly 1.0 with a cold baseline (null z)', () => {
    expect(rtFactorFor(null)).toBe(1.0);
  });

  it('rtZ is null until rtMinObservations eligible samples exist', () => {
    const baselines = createRtBaselines();
    for (let i = 0; i < schedulerTuning.rtMinObservations - 1; i++) {
      observeRt(baselines, makeRecord({ cueItemId: 'c#rt', timestamp: T0 + i }));
    }
    expect(rtZ(baselines, 'tapToPlace|tap', Math.log(2400))).toBeNull();
    observeRt(
      baselines,
      makeRecord({ cueItemId: 'c#rt', timestamp: T0 + 100 }),
    );
    expect(rtZ(baselines, 'tapToPlace|tap', Math.log(2400))).not.toBeNull();
  });

  it('ineligible responses (hinted, wrong, interrupted) never join the baseline', () => {
    const baselines = createRtBaselines();
    for (let i = 0; i < 20; i++) {
      observeRt(
        baselines,
        makeRecord({ cueItemId: 'c#rt', timestamp: T0 + i, hinted: true }),
      );
      observeRt(
        baselines,
        makeRecord({ cueItemId: 'c#rt', timestamp: T0 + i, correct: false }),
      );
      observeRt(
        baselines,
        makeRecord({ cueItemId: 'c#rt', timestamp: T0 + i, interrupted: true }),
      );
    }
    expect(rtZ(baselines, 'tapToPlace|tap', Math.log(2400))).toBeNull();
  });

  it('rtFactor never leaves its clamp band', () => {
    expect(rtFactorFor(1000)).toBe(schedulerTuning.rtFactorClamp[0]);
    expect(rtFactorFor(-1000)).toBe(schedulerTuning.rtFactorClamp[1]);
  });

  it('a very slow correct answer still grows S (correctness never reversed)', () => {
    const s0 = makeState({ cueItemId: 'c#slow', stabilityDays: 10 });
    const t = T0 + elapsedForRecall(0.86, 10);
    const slow = applyOutcome(s0, makeRecord({ cueItemId: 'c#slow', timestamp: t }), {
      rtZ: 50,
    });
    expect(slow.stabilityDays).toBeGreaterThan(s0.stabilityDays);
  });
});

// ---------------------------------------------------------------------------
// 8. Clamps: no single event moves state outside bounds
// ---------------------------------------------------------------------------

describe('clamps', () => {
  it('growth and lapse keep S and D inside their clamps for extreme inputs', () => {
    for (const [s, correct, elapsed] of [
      [365, true, 400 * DAY_MS],
      [0.15, true, 0.01 * DAY_MS],
      [365, false, 0.01 * DAY_MS],
      [0.15, false, 400 * DAY_MS],
    ] as const) {
      const state = makeState({ cueItemId: 'c#clamp', stabilityDays: s, difficulty: 0.9 });
      const out = applyOutcome(
        state,
        makeRecord({ cueItemId: 'c#clamp', correct, timestamp: T0 + elapsed }),
        { rtZ: correct ? 40 : null },
      );
      expect(out.stabilityDays).toBeGreaterThanOrEqual(schedulerTuning.minStabilityDays);
      expect(out.stabilityDays).toBeLessThanOrEqual(schedulerTuning.maxStabilityDays);
      expect(out.difficulty).toBeGreaterThanOrEqual(schedulerTuning.difficultyClamp[0]);
      expect(out.difficulty).toBeLessThanOrEqual(schedulerTuning.difficultyClamp[1]);
    }
  });
});

// ---------------------------------------------------------------------------
// 9. Wrong-answer flow: no immediate identical retest; ripe retest flagged
// ---------------------------------------------------------------------------

describe('wrong-answer flow (D10)', () => {
  function bench() {
    const errCue = 'mult.fact.3x4#symbolic';
    const states = [
      makeState({ cueItemId: errCue, nextDueAt: T0 - DAY_MS }),
      makeState({
        cueItemId: 'div.fact.12by3#sharing',
        atomId: 'div.fact.12by3',
        nextDueAt: T0 - DAY_MS,
      }),
      makeState({
        cueItemId: 'mult.fact.2x5#symbolic',
        atomId: 'mult.fact.2x5',
        familyId: 'fam.mult.2x5x10',
        nextDueAt: T0 - DAY_MS,
      }),
      makeState({
        cueItemId: 'bonds.to10.3plus7#aggregation',
        atomId: 'bonds.to10.3plus7',
        familyId: 'fam.bonds.3x7x10',
        nextDueAt: T0 - DAY_MS,
      }),
      makeState({
        cueItemId: 'add.fact.2plus4#aggregation',
        atomId: 'add.fact.2plus4',
        familyId: 'fam.add.2x4x6',
        nextDueAt: T0 - DAY_MS,
      }),
    ];
    return { errCue, ...buildTestBench(states) };
  }

  it('the errored cue is never the next intent; exact retest comes after ≥3 scored items and ≥2 minutes, flagged postErrorRetest', () => {
    const { errCue, scheduler, clock, commit, store } = bench();
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    // Error on the target cue.
    commit(makeRecord({ cueItemId: errCue, correct: false, timestamp: clock.nowUtcMs() }));
    const day = emptyDay();

    const seen: string[] = [];
    let retest: ReturnType<typeof scheduler.nextTaskIntent> = null;
    for (let i = 0; i < 12; i++) {
      const intent = scheduler.nextTaskIntent(plan, day);
      if (intent == null) break;
      if (intent.purpose === 'postErrorRetest') {
        retest = intent;
        break;
      }
      expect(intent.cueItemId).not.toBe(errCue); // never the identical cue before the retest
      seen.push(intent.cueItemId);
      // Simulate completing the activity as a scored success.
      const state = store.get(intent.cueItemId);
      if (state) {
        commit(
          makeRecord({
            cueItemId: intent.cueItemId,
            atomId: state.atomId,
            familyId: state.familyId,
            timestamp: clock.nowUtcMs(),
          }),
        );
      }
      clock.advance(45_000);
    }
    expect(retest).not.toBeNull();
    expect(retest!.cueItemId).toBe(errCue);
    // At least the minimum scored gap and ≥ 2 minutes elapsed before it.
    expect(seen.length).toBeGreaterThanOrEqual(
      schedulerTuning.remediationExactGapItems[0],
    );
  });

  it('a related supported cue arrives within 1–3 activities of the error', () => {
    const { errCue, scheduler, clock, commit, store } = bench();
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    commit(makeRecord({ cueItemId: errCue, correct: false, timestamp: clock.nowUtcMs() }));
    const day = emptyDay();
    const purposes: string[] = [];
    for (let i = 0; i < 4 && !purposes.includes('relatedSupport'); i++) {
      const intent = scheduler.nextTaskIntent(plan, day);
      if (!intent) break;
      purposes.push(intent.purpose);
      const state = store.get(intent.cueItemId);
      if (state) {
        commit(
          makeRecord({
            cueItemId: intent.cueItemId,
            atomId: state.atomId,
            familyId: state.familyId,
            timestamp: clock.nowUtcMs(),
          }),
        );
      }
      clock.advance(30_000);
    }
    expect(purposes).toContain('relatedSupport');
  });
});

// ---------------------------------------------------------------------------
// 9b. Respecting a decline (G-13)
// ---------------------------------------------------------------------------

describe('respecting a decline (G-13)', () => {
  const declinedAtom = 'mult.fact.3x4';
  const otherAtom = 'mult.fact.2x5';

  /** Drain a fresh bench's plan and return the atom order it serves. */
  function servedOrder(withDecline: boolean): string[] {
    const a = makeState({
      cueItemId: `${declinedAtom}#a`,
      atomId: declinedAtom,
      nextDueAt: T0 - 3 * DAY_MS, // most overdue
    });
    const b = makeState({
      cueItemId: `${otherAtom}#b`,
      atomId: otherAtom,
      familyId: 'fam.mult.2x5x10',
      nextDueAt: T0 - 1 * DAY_MS,
    });
    const learner: LearnerState = {
      ...emptyLearner(),
      discoveryComplete: true,
      atoms: withDecline
        ? {
            [declinedAtom]: {
              channels: {},
              support: {
                minimumHelpfulHint: null,
                independentSuccesses: 0,
                scaffoldedSuccesses: 0,
              },
              misconceptions: {},
              stage: 'M1',
              recentContextFamilies: [],
              declines: { total: 1, notConfident: 0, notReady: 0, notInterested: 1, lastDay: 1 },
            },
          }
        : {},
    };
    const { scheduler, clock } = buildTestBench([a, b], 'seed-1', learner);
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    const day = emptyDay(); // dayNumber 1 — the decline happened "today"
    const order: string[] = [];
    for (let i = 0; i < 14; i++) {
      const intent = scheduler.nextTaskIntent(plan, day);
      if (!intent) break;
      order.push(intent.atomId);
    }
    return order;
  }

  it('a cue whose atom was declined today steps to the back of the queue, not out of it', () => {
    const baseline = servedOrder(false);
    const respected = servedOrder(true);
    // The declined atom is served LATER than it would have been…
    expect(respected.indexOf(declinedAtom)).toBeGreaterThan(baseline.indexOf(declinedAtom));
    // …but it is still served: respected, never dropped.
    expect(respected).toContain(declinedAtom);
    expect(respected.indexOf(otherAtom)).toBeLessThan(respected.indexOf(declinedAtom));
  });
});

// ---------------------------------------------------------------------------
// 9c. Scoped pull — money moments draw from the same plan (G-14)
// ---------------------------------------------------------------------------

describe('scoped pull (nextTaskIntentWhere)', () => {
  it('serves only matching atoms, leaves the rest queued, and never double-serves', () => {
    const money = makeState({
      cueItemId: 'money.make.amounts#coins',
      atomId: 'money.make.amounts',
      familyId: 'fam.money.make',
      nextDueAt: T0 - 1 * DAY_MS,
    });
    const fact = makeState({
      cueItemId: 'mult.fact.3x4#a',
      atomId: 'mult.fact.3x4',
      nextDueAt: T0 - 2 * DAY_MS,
    });
    const learner: LearnerState = { ...emptyLearner(), discoveryComplete: true };
    const { scheduler, clock } = buildTestBench([money, fact], 'seed-1', learner);
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    const day = emptyDay();

    const scoped = scheduler.nextTaskIntentWhere(plan, day, (id) => id.startsWith('money.'));
    expect(scoped?.atomId).toBe('money.make.amounts');

    // The ordinary chore flow still gets the fact item — nothing was eaten.
    const served: string[] = [];
    for (let i = 0; i < 12; i++) {
      const intent = scheduler.nextTaskIntent(plan, day);
      if (!intent) break;
      served.push(intent.cueItemId);
    }
    expect(served).toContain('mult.fact.3x4#a');
    // The money cue was taken by the scoped pull — never served twice.
    expect(served).not.toContain('money.make.amounts#coins');
  });

  it('returns null when nothing in the plan matches', () => {
    const fact = makeState({
      cueItemId: 'mult.fact.3x4#a',
      atomId: 'mult.fact.3x4',
      nextDueAt: T0 - 2 * DAY_MS,
    });
    const learner: LearnerState = { ...emptyLearner(), discoveryComplete: true };
    const { scheduler, clock } = buildTestBench([fact], 'seed-1', learner);
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    expect(
      scheduler.nextTaskIntentWhere(plan, emptyDay(), (id) => id.startsWith('money.')),
    ).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 9d. Stretch probes (P3 — a look past the frontier, with a get-out)
// ---------------------------------------------------------------------------

describe('guided reconstruction', () => {
  it.each([1, 2])('checks the matched misconception before stepping back (evidence %i)', (evidence) => {
    const atomId = 'mult.fact.3x4';
    const rule = 'unequal_groups_unmonitored';
    const learner: LearnerState = {
      ...emptyLearner(), discoveryComplete: true,
      atoms: { [atomId]: {
        channels: {}, misconceptions: { [rule]: { evidence, lastSeenDay: 1 } },
        support: { minimumHelpfulHint: null, independentSuccesses: 0, scaffoldedSuccesses: 0 },
        stage: 'M1', recentContextFamilies: [],
      } },
    };
    const { scheduler } = buildTestBench([], 'guided', learner);
    const plan = scheduler.buildSessionPlan(P, 10, T0);
    scheduler.requestFollowUp({ atomId, misconceptionId: rule, kind: 'guidedReconstruction' });
    scheduler.requestFollowUp({ atomId, misconceptionId: rule, kind: 'independentContrast' });
    const guided = scheduler.nextTaskIntent(plan, emptyDay())!;
    expect(guided.purpose).toBe('relearn');
    expect(guided.selectionReasonCodes).toContain('TEACHING_MODE');
    if (evidence === 2) {
      const prereqs = atoms.find((a) => a.id === atomId)!.prerequisites.map((p) => p.atomId);
      expect(prereqs).toContain(guided.atomId);
      expect(guided.selectionReasonCodes).toContain('PREREQUISITE_REPAIR');
    } else {
      expect(guided.atomId).toBe(atomId);
    }
    const contrast = scheduler.nextTaskIntent(plan, emptyDay())!;
    expect(contrast.atomId).toBe(atomId);
    expect(contrast.selectionReasonCodes).not.toContain('TEACHING_MODE');
  });
});

describe('stretch probes', () => {
  function probeBench(canPoseNew?: (id: string) => boolean) {
    const a = makeState({
      cueItemId: 'mult.fact.3x4#a',
      atomId: 'mult.fact.3x4',
      nextDueAt: T0 - 2 * DAY_MS,
    });
    const b = makeState({
      cueItemId: 'mult.fact.2x5#b',
      atomId: 'mult.fact.2x5',
      familyId: 'fam.mult.2x5x10',
      nextDueAt: T0 - 1 * DAY_MS,
    });
    const c = makeState({
      cueItemId: 'mult.fact.3x4#c',
      atomId: 'mult.fact.3x4',
      nextDueAt: T0 - 1.5 * DAY_MS,
    });
    const learner: LearnerState = { ...emptyLearner(), discoveryComplete: true };
    return { ...buildTestBench([a, b, c], 'seed-1', learner, canPoseNew), states: [a, b, c] };
  }

  /** Cruise: answer served items correctly until a stretch probe (or limit). */
  function cruise(bench: ReturnType<typeof probeBench>, limit = 14): string[][] {
    const { scheduler, clock, commit, store } = bench;
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    const day = emptyDay();
    const seen: string[][] = [];
    for (let i = 0; i < limit; i++) {
      const intent = scheduler.nextTaskIntent(plan, day);
      if (!intent) break;
      seen.push([intent.atomId, ...intent.selectionReasonCodes]);
      if (store.get(intent.cueItemId)) {
        commit(
          makeRecord({
            cueItemId: intent.cueItemId,
            atomId: intent.atomId,
            familyId: intent.familyId,
            correct: true,
            timestamp: clock.nowUtcMs(),
          }),
        );
      }
      clock.advance(30_000);
    }
    return seen;
  }

  it('after a clean run, exactly one above-frontier probe appears, flagged', () => {
    const seen = cruise(probeBench());
    const probes = seen.filter((s) => s.includes('STRETCH_PROBE'));
    expect(probes.length).toBe(1);
    // The probe asks something the child has never been served.
    expect(['mult.fact.3x4', 'mult.fact.2x5']).not.toContain(probes[0]![0]);
  });

  it('offers the deepest available stretch, keeping its place when a deeper one cannot be posed', () => {
    const offered = new Set(['mult.fact.3x4', 'mult.fact.2x5', 'counting.compare.to10']);
    const probes = cruise(probeBench(id => offered.has(id))).filter(s => s.includes('STRETCH_PROBE'));
    expect(probes.map(p => p[0])).toEqual(['counting.compare.to10']);
  });

  it('does not count supported answers towards a stretch probe', () => {
    const { scheduler, clock, commit, states } = probeBench();
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    for (const state of states) {
      commit(makeRecord({ cueItemId: state.cueItemId, timestamp: T0, hinted: true }));
    }
    expect(scheduler.nextTaskIntent(plan, emptyDay())?.selectionReasonCodes)
      .not.toContain('STRETCH_PROBE');
  });

  it('brings forward one planned transfer after another independent run, including slow answers', () => {
    const { scheduler, clock, commit, states } = probeBench();
    scheduler.requestFollowUp({ atomId: 'money.total.grouped', kind: 'nextSessionVaried' });
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    const day = emptyDay();
    function cleanRun() {
      for (const state of states) {
        commit(makeRecord({ cueItemId: state.cueItemId, timestamp: T0, decisionMs: 80000 }));
      }
    }
    cleanRun();
    expect(scheduler.nextTaskIntent(plan, day)?.selectionReasonCodes).toContain('STRETCH_PROBE');
    cleanRun();
    const transfer = scheduler.nextTaskIntent(plan, day);
    expect(transfer?.purpose).toBe('transfer');
    expect(transfer?.selectionReasonCodes).toContain('FLUENT_RUN_TRANSFER');
    const slots = plan.slots.filter((slot) => slot.intent.cueItemId === transfer?.cueItemId);
    expect(slots).toHaveLength(1);
    for (let i = 0; i <= plan.slots.length; i++) {
      expect(scheduler.nextTaskIntent(plan, day)?.cueItemId).not.toBe(transfer!.cueItemId);
    }
  });

  it('never probes while discovery placement is still running', () => {
    const bench = probeBench();
    // Discovery not complete: same cruise, no stretch probes.
    const a = makeState({
      cueItemId: 'mult.fact.3x4#a',
      atomId: 'mult.fact.3x4',
      nextDueAt: T0 - 2 * DAY_MS,
    });
    const discovering = buildTestBench([a], 'seed-1', {
      ...emptyLearner(),
      discoveryComplete: false,
    });
    const plan = discovering.scheduler.buildSessionPlan(P, 10, discovering.clock.nowUtcMs());
    const day = emptyDay();
    for (let i = 0; i < 10; i++) {
      const intent = discovering.scheduler.nextTaskIntent(plan, day);
      if (!intent) break;
      expect(intent.selectionReasonCodes).not.toContain('STRETCH_PROBE');
    }
    void bench;
  });

  it('a failed stretch probe triggers no post-error retest and no frustration inserts', () => {
    const bench = probeBench();
    const { scheduler, clock, commit } = bench;
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    const day = emptyDay();
    let probeCue: string | null = null;
    for (let i = 0; i < 14 && !probeCue; i++) {
      const intent = scheduler.nextTaskIntent(plan, day);
      if (!intent) break;
      if (intent.selectionReasonCodes.includes('STRETCH_PROBE')) {
        probeCue = intent.cueItemId;
        // The probe missed — that is information, never a debt.
        bench.store.set(
          probeCue,
          makeState({ cueItemId: probeCue, atomId: intent.atomId, reviewCount: 0 }),
        );
        commit(
          makeRecord({
            cueItemId: probeCue,
            atomId: intent.atomId,
            correct: false,
            purpose: 'discovery',
            timestamp: clock.nowUtcMs(),
          }),
        );
      } else if (bench.store.get(intent.cueItemId)) {
        commit(
          makeRecord({
            cueItemId: intent.cueItemId,
            atomId: intent.atomId,
            correct: true,
            timestamp: clock.nowUtcMs(),
          }),
        );
      }
      clock.advance(30_000);
    }
    expect(probeCue).not.toBeNull();
    for (let i = 0; i < 10; i++) {
      const intent = scheduler.nextTaskIntent(plan, day);
      if (!intent) break;
      expect(intent.purpose).not.toBe('postErrorRetest');
      expect(intent.selectionReasonCodes).not.toContain('FRUSTRATION_INSERT');
    }
  });
});

// ---------------------------------------------------------------------------
// 10. Teaching mode
// ---------------------------------------------------------------------------

describe('review-load gate (progression readiness rule 2)', () => {
  // A mature profile: many overdue cues of one known fact, plus a learner
  // whose multiplicative concepts are secure so other FACT atoms are ready
  // and new CONCEPT atoms (graph floor) are ready too.
  const kindOf = (id: string) => atoms.find((a) => a.id === id)?.kind;

  function dueStates(count: number): ItemState[] {
    return Array.from({ length: count }, (_, i) =>
      makeState({
        cueItemId: `mult.fact.3x4#due${i}`,
        nextDueAt: T0 - (i + 1) * DAY_MS,
        reviewCount: 3,
      }),
    );
  }

  function secureMultLearner(over?: Partial<LearnerState>): LearnerState {
    const base = emptyLearner();
    for (const id of ['mult.concept.equal-groups', 'mult.concept.array', 'mult.concept.notation']) {
      base.atoms[id] = {
        channels: {
          conceptInteractive: { alpha: 6, beta: 1, lastObservedDay: 1, effectiveEvidence: 6 },
          conceptVisual: { alpha: 5, beta: 1, lastObservedDay: 1, effectiveEvidence: 5 },
        },
        support: { minimumHelpfulHint: null, independentSuccesses: 5, scaffoldedSuccesses: 1 },
        misconceptions: {},
        stage: 'R0',
        recentContextFamilies: [],
      };
    }
    return { ...base, discoveryComplete: true, ...over };
  }

  it('three consecutive overloaded sessions pause new FACTS only — concepts still flow', () => {
    // The counter is seeded from the persisted learner state (two prior
    // overloaded sessions), so THIS overloaded plan is the third.
    const learner = secureMultLearner({ overloadedSessions: 2 });
    const { scheduler, clock } = buildTestBench(dueStates(30), 'seed-1', learner);
    const plan = scheduler.buildSessionPlan(P, 22, clock.nowUtcMs());
    expect(plan.overloadedSessions).toBe(3);
    expect(plan.newFactsPaused).toBe(true);
    const newAtomIds = plan.slots.filter((s) => s.share === 'new').map((s) => s.intent.atomId);
    expect(newAtomIds.length).toBeGreaterThan(0); // consolidation never silences ALL new material
    expect(newAtomIds.every((id) => kindOf(id) !== 'fact')).toBe(true);
  });

  it('an un-overloaded session resets the counter, whatever the save carried', () => {
    const learner = secureMultLearner({ overloadedSessions: 5 });
    const { scheduler, clock } = buildTestBench(dueStates(2), 'seed-1', learner);
    const plan = scheduler.buildSessionPlan(P, 22, clock.nowUtcMs());
    expect(plan.overloadedSessions).toBe(0);
    expect(plan.newFactsPaused).toBe(false);
  });

  it('below the trip threshold the counter climbs but facts still flow', () => {
    const learner = secureMultLearner({ overloadedSessions: 0 });
    const { scheduler, clock } = buildTestBench(dueStates(30), 'seed-1', learner);
    const plan = scheduler.buildSessionPlan(P, 22, clock.nowUtcMs());
    expect(plan.overloadedSessions).toBe(1);
    expect(plan.newFactsPaused).toBe(false);
  });
});

describe('teaching mode (D10.5)', () => {
  it('two failures within three exposures suspend scored testing and reduce the new-cue budget', () => {
    const cue = 'mult.fact.3x4#symbolic';
    const { scheduler, commit, store, clock } = buildTestBench([
      makeState({ cueItemId: cue, nextDueAt: T0 - DAY_MS }),
    ]);
    scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    commit(makeRecord({ cueItemId: cue, correct: false, timestamp: T0 }));
    commit(makeRecord({ cueItemId: cue, correct: false, timestamp: T0 + 60_000 }));
    expect(store.get(cue)!.teachingMode).toBe(true);
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    expect(plan.newCueBudget).toBeLessThan(schedulerTuning.maxNewCuesPerSession);
  });

  it('a correct supported teaching interaction clears teaching mode', () => {
    const cue = 'mult.fact.3x4#symbolic';
    let state = makeState({ cueItemId: cue, teachingMode: true });
    state = applyOutcome(
      state,
      makeRecord({ cueItemId: cue, correct: true, scored: false, timestamp: T0 }),
    );
    expect(state.teachingMode).toBe(false);
  });

  it('a teaching-mode item returns to the scored flow through ordinary play, and the new-item budget recovers', () => {
    const cue = 'mult.fact.3x4#symbolic';
    const { scheduler, commit, store, clock } = buildTestBench([
      makeState({ cueItemId: cue, nextDueAt: T0 - DAY_MS }),
    ]);
    scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    commit(makeRecord({ cueItemId: cue, correct: false, timestamp: clock.nowUtcMs() }));
    commit(
      makeRecord({ cueItemId: cue, correct: false, timestamp: clock.nowUtcMs() + 60_000 }),
    );
    expect(store.get(cue)!.teachingMode).toBe(true);

    // Next session: the item is re-scheduled as a relearn task, flagged
    // TEACHING_MODE — never silently orphaned.
    clock.advance(DAY_MS);
    const plan2 = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    const budgetWhileTeaching = plan2.newCueBudget;
    let teachingIntent: TaskIntent | null = null;
    for (let i = 0; i < 20; i++) {
      const intent = scheduler.nextTaskIntent(plan2, emptyDay());
      if (!intent) break;
      if (intent.cueItemId === cue) {
        teachingIntent = intent;
        break;
      }
      clock.advance(30_000);
    }
    expect(teachingIntent).not.toBeNull();
    expect(teachingIntent!.purpose).toBe('relearn');
    expect(teachingIntent!.selectionReasonCodes).toContain('TEACHING_MODE');

    // A correct relearn outcome clears teaching mode…
    commit(
      makeRecord({
        cueItemId: cue,
        correct: true,
        purpose: 'relearn',
        timestamp: clock.nowUtcMs(),
      }),
    );
    expect(store.get(cue)!.teachingMode).toBe(false);

    // …and the item re-enters the scored pools while the new-cue budget recovers.
    clock.advance(DAY_MS);
    const plan3 = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    expect(plan3.newCueBudget).toBeGreaterThan(budgetWhileTeaching);
    expect(plan3.slots.some((s) => s.intent.cueItemId === cue)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 11. Mastery: same-day successes can never reach secure
// ---------------------------------------------------------------------------

describe('mastery evidence (D11)', () => {
  it('twenty same-day successes cannot produce secure', () => {
    let state = makeState({
      cueItemId: 'c#sameday',
      stabilityDays: 20,
      masteryState: 'learning',
    });
    for (let i = 0; i < 20; i++) {
      state = applyOutcome(
        state,
        makeRecord({ cueItemId: 'c#sameday', timestamp: T0 + i * 10 * 60_000 }),
      );
    }
    expect(['secure', 'durable', 'maintenance']).not.toContain(state.masteryState);
    expect(state.unhintedSuccessDates.length).toBe(0);
  });

  it('spaced unhinted successes across days do reach secure', () => {
    let state = makeState({
      cueItemId: 'c#spaced',
      stabilityDays: 10,
      masteryState: 'learning',
    });
    for (let day = 1; day <= 10; day++) {
      state = applyOutcome(
        state,
        makeRecord({ cueItemId: 'c#spaced', timestamp: T0 + day * 2 * DAY_MS }),
      );
    }
    expect(state.stabilityDays).toBeGreaterThanOrEqual(
      schedulerTuning.masterySecureStabilityDays,
    );
    expect(['secure', 'durable', 'maintenance']).toContain(state.masteryState);
  });

  it('hinted successes never add mastery-evidence dates', () => {
    let state = makeState({ cueItemId: 'c#hintmastery', stabilityDays: 10 });
    for (let day = 1; day <= 6; day++) {
      state = applyOutcome(
        state,
        makeRecord({
          cueItemId: 'c#hintmastery',
          hinted: true,
          timestamp: T0 + day * 2 * DAY_MS,
        }),
      );
    }
    expect(state.unhintedSuccessDates.length).toBe(0);
    expect(['secure', 'durable', 'maintenance']).not.toContain(state.masteryState);
  });

  it('encoding: first independent success sets S=0.5; a second sets S=0.75 and leaves encoding', () => {
    let state = initItemState({
      profileId: P,
      cueItemId: 'mult.fact.6x7#equal-groups',
      familyId: 'fam.mult.6x7x42',
      atomId: 'mult.fact.6x7',
      difficultyDefault: 0.5,
    });
    expect(state.masteryState).toBe('unseen');
    state = applyOutcome(
      state,
      makeRecord({ cueItemId: state.cueItemId, scored: false, timestamp: T0 }),
    );
    expect(state.masteryState).toBe('encoding');
    state = applyOutcome(
      state,
      makeRecord({ cueItemId: state.cueItemId, timestamp: T0 + 5 * 60_000 }),
    );
    expect(state.stabilityDays).toBeCloseTo(
      schedulerTuning.initialStabilityFirstSuccessDays,
      6,
    );
    expect(state.masteryState).toBe('encoding');
    state = applyOutcome(
      state,
      makeRecord({ cueItemId: state.cueItemId, timestamp: T0 + 30 * 60_000 }),
    );
    expect(state.stabilityDays).toBeCloseTo(schedulerTuning.initialStabilityEncodedDays, 6);
    expect(state.masteryState).toBe('learning');
  });

  it('a sibling-secure family gives a new cue the bounded prior, never full mastery', () => {
    const state = initItemState({
      profileId: P,
      cueItemId: 'div.fact.42by6#sharing',
      familyId: 'fam.mult.6x7x42',
      atomId: 'div.fact.42by6',
      difficultyDefault: 0.5,
      siblingSecure: true,
    });
    expect(state.stabilityDays).toBe(schedulerTuning.siblingPriorStabilityDays);
    expect(state.masteryState).toBe('unseen');
  });
});

// ---------------------------------------------------------------------------
// 12. Session plan: shares, warm-ups, new-cue cap, likely-success ending
// ---------------------------------------------------------------------------

function planFixtureStates(): ItemState[] {
  const states: ItemState[] = [];
  // Warm-up pool: recently reviewed, very high recall, not due.
  for (let i = 0; i < 4; i++) {
    states.push(
      makeState({
        cueItemId: `warm#${i}`,
        stabilityDays: 60,
        lastScoredReviewAt: T0 - DAY_MS / 8,
        nextDueAt: T0 + 30 * DAY_MS,
        recentOutcomes: [
          { atUtc: T0 - DAY_MS / 8, correct: true, hinted: false, scored: true },
        ],
      }),
    );
  }
  // Due pool: near-target recall, overdue.
  for (let i = 0; i < 40; i++) {
    states.push(
      makeState({
        cueItemId: `due#${i}`,
        stabilityDays: 10,
        lastScoredReviewAt: T0 - 14 * DAY_MS,
        nextDueAt: T0 - DAY_MS,
        recentOutcomes: [
          { atUtc: T0 - 14 * DAY_MS, correct: true, hinted: false, scored: true },
        ],
      }),
    );
  }
  // Fragile pool: last outcome wrong, not due.
  for (let i = 0; i < 6; i++) {
    states.push(
      makeState({
        cueItemId: `frag#${i}`,
        stabilityDays: 2,
        lastScoredReviewAt: T0 - DAY_MS,
        nextDueAt: T0 + DAY_MS,
        recentOutcomes: [{ atUtc: T0 - DAY_MS, correct: false, hinted: false, scored: true }],
      }),
    );
  }
  // Transfer pool: secure, not due.
  for (let i = 0; i < 8; i++) {
    states.push(
      makeState({
        cueItemId: `sec#${i}`,
        stabilityDays: 30,
        masteryState: 'secure',
        lastScoredReviewAt: T0 - 2 * DAY_MS,
        nextDueAt: T0 + 20 * DAY_MS,
        recentOutcomes: [
          { atUtc: T0 - 2 * DAY_MS, correct: true, hinted: false, scored: true },
        ],
      }),
    );
  }
  return states;
}

describe('session plan (D12–D14)', () => {
  it.each([[10], [15]])('%i-minute plans stay within share budgets', (minutes) => {
    const { scheduler, clock } = buildTestBench(planFixtureStates());
    const plan = scheduler.buildSessionPlan(P, minutes, clock.nowUtcMs());
    const cfg = schedulerTuning;
    const warmups = plan.slots.filter((s) => s.share === 'warmup');
    const rest = plan.slots.filter((s) => s.share !== 'warmup');
    const n = rest.length;
    expect(n).toBeGreaterThan(0);
    const count = (share: string) => rest.filter((s) => s.share === share).length;
    const within = (c: number, [lo, hi]: readonly [number, number]) => {
      expect(c).toBeGreaterThanOrEqual(Math.floor(lo * n));
      expect(c).toBeLessThanOrEqual(Math.ceil(hi * n) + 1);
    };
    within(count('due'), cfg.sessionShareDue);
    within(count('fragile'), [0, cfg.sessionShareFragile[1]]);
    within(count('new'), [0, cfg.sessionShareNew[1]]);
    within(count('transfer'), [0, cfg.sessionShareTransfer[1]]);
    // Warm-ups: 2–3, all with predicted recall ≥ threshold.
    expect(warmups.length).toBeGreaterThanOrEqual(2);
    for (const w of warmups) {
      expect(w.intent.predictedRecall!).toBeGreaterThanOrEqual(cfg.warmupRecallThreshold);
    }
    // New-cue cap.
    expect(count('new')).toBeLessThanOrEqual(cfg.maxNewCuesPerSession);
    expect(plan.newCueBudget).toBeLessThanOrEqual(cfg.maxNewCuesPerSession);
    // Warm-ups first; session ends on a likely success.
    expect(plan.slots[0]!.share).toBe('warmup');
    const last = plan.slots[plan.slots.length - 1]!;
    expect(last.intent.predictedRecall!).toBeGreaterThanOrEqual(cfg.targetRecall);
    // Per-cue appearance stays within the scored-attempt cap.
    const perCue = new Map<string, number>();
    for (const s of plan.slots) {
      perCue.set(s.intent.cueItemId, (perCue.get(s.intent.cueItemId) ?? 0) + 1);
    }
    for (const c of perCue.values()) {
      expect(c).toBeLessThanOrEqual(cfg.maxScoredAttemptsPerCue);
    }
  });

  it('due/fragile/transfer pools are disjoint: one cue never occupies two slots', () => {
    const states: ItemState[] = [
      // Lapsed AND due: last scored outcome wrong, due since yesterday.
      makeState({
        cueItemId: 'both#0',
        stabilityDays: 2,
        lastScoredReviewAt: T0 - 2 * DAY_MS,
        nextDueAt: T0 - DAY_MS,
        recentOutcomes: [
          { atUtc: T0 - 2 * DAY_MS, correct: false, hinted: false, scored: true },
        ],
      }),
      // Due AND secure (transfer-eligible).
      makeState({
        cueItemId: 'both#1',
        stabilityDays: 30,
        masteryState: 'secure',
        lastScoredReviewAt: T0 - 40 * DAY_MS,
        nextDueAt: T0 - DAY_MS,
        recentOutcomes: [
          { atUtc: T0 - 40 * DAY_MS, correct: true, hinted: false, scored: true },
        ],
      }),
    ];
    const { scheduler, clock } = buildTestBench(states);
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    const counts = new Map<string, number>();
    for (const s of plan.slots) {
      counts.set(s.intent.cueItemId, (counts.get(s.intent.cueItemId) ?? 0) + 1);
    }
    expect(counts.get('both#0') ?? 0).toBe(1);
    expect(counts.get('both#1') ?? 0).toBe(1);
  });

  it('rounding never starves the new-content share when material is plentiful (D12)', () => {
    // Short session: n = 6 after warm-ups. The old floor-by-subtraction gave
    // due/fragile/transfer 4+1+1 and new content 0 — indefinitely.
    const { scheduler, clock } = buildTestBench(planFixtureStates());
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    const newSlots = plan.slots.filter((s) => s.share === 'new');
    expect(newSlots.length).toBeGreaterThanOrEqual(1);
    const n = plan.slots.filter((s) => s.share !== 'warmup').length;
    expect(newSlots.length).toBeLessThanOrEqual(
      Math.ceil(n * schedulerTuning.sessionShareNew[1]) + 1,
    );
  });

  it('a 4-week backlog is capped and shares still hold (no flood)', () => {
    const states: ItemState[] = [];
    for (let i = 0; i < 80; i++) {
      states.push(
        makeState({
          cueItemId: `overdue#${i}`,
          stabilityDays: 5,
          lastScoredReviewAt: T0 - 33 * DAY_MS,
          nextDueAt: T0 - 28 * DAY_MS,
          recentOutcomes: [
            { atUtc: T0 - 33 * DAY_MS, correct: true, hinted: false, scored: true },
          ],
        }),
      );
    }
    const { scheduler, clock } = buildTestBench(states);
    const plan = scheduler.buildSessionPlan(P, 15, clock.nowUtcMs());
    const dueSlots = plan.slots.filter((s) => s.share === 'due').length;
    expect(dueSlots).toBeLessThanOrEqual(schedulerTuning.backlogDueItemCap);
    const total = plan.slots.length;
    expect(total).toBeLessThanOrEqual(12); // capacity bound — the backlog never floods the day
    expect(dueSlots / Math.max(1, total)).toBeLessThanOrEqual(0.8);
  });
});

// ---------------------------------------------------------------------------
// 12b. RT baselines and pace estimate survive a relaunch (D6)
// ---------------------------------------------------------------------------

describe('persisted RT/pace baselines (D6)', () => {
  it('a persisted pace estimate shapes capacity on a freshly created scheduler', () => {
    const fastLearner: LearnerState = {
      ...emptyLearner(),
      paceSamplesMs: Array(30).fill(30_000), // 0.5 min per activity
    };
    const slowLearner: LearnerState = {
      ...emptyLearner(),
      paceSamplesMs: Array(30).fill(180_000), // 3 min per activity
    };
    const fastPlan = buildTestBench(planFixtureStates(), 'seed-1', fastLearner)
      .scheduler.buildSessionPlan(P, 10, T0);
    const slowPlan = buildTestBench(planFixtureStates(), 'seed-1', slowLearner)
      .scheduler.buildSessionPlan(P, 10, T0);
    // Same minutes, different children, different capacity — the pace is the
    // child's own history, not the process lifetime's.
    expect(fastPlan.slots.length).toBeGreaterThan(slowPlan.slots.length);
  });

  it('persisted RT baselines re-engage after a relaunch: a slow correct answer grows S less than on a cold instance', () => {
    const state = makeState({ cueItemId: 'c#rtpersist', stabilityDays: 10 });
    const slowRecord = () =>
      makeRecord({
        cueItemId: 'c#rtpersist',
        timestamp: T0 + elapsedForRecall(0.86, 10),
        decisionMs: 20_000,
        executionMs: 5_000,
      });
    const warmLearner: LearnerState = {
      ...emptyLearner(),
      rtSamples: { 'tapToPlace|tap': Array(20).fill(Math.log(2400)) },
    };
    const warmBench = buildTestBench([state], 'seed-1', warmLearner);
    warmBench.scheduler.buildSessionPlan(P, 10, T0); // rehydrates baselines
    const warm = warmBench.scheduler.applyOutcome(state, slowRecord());

    const coldBench = buildTestBench([state]);
    coldBench.scheduler.buildSessionPlan(P, 10, T0);
    const cold = coldBench.scheduler.applyOutcome(state, slowRecord());

    expect(warm.stabilityDays).toBeLessThan(cold.stabilityDays);
    expect(warm.stabilityDays).toBeGreaterThan(state.stabilityDays); // never reversed
  });
});

// ---------------------------------------------------------------------------
// 13. Deterministic replay
// ---------------------------------------------------------------------------

describe('determinism', () => {
  it('replaying the same records with the same seed reproduces identical states and due dates', () => {
    const run = () => {
      const { scheduler, commit, store, clock } = buildTestBench(
        planFixtureStates(),
        'replay-seed',
      );
      const plan = scheduler.buildSessionPlan(P, 12, clock.nowUtcMs());
      const outcomes = [true, false, true, true, false, true, true, true];
      let i = 0;
      for (const correct of outcomes) {
        const intent = scheduler.nextTaskIntent(plan, emptyDay());
        if (!intent) break;
        const state = store.get(intent.cueItemId);
        if (state) {
          commit(
            makeRecord({
              cueItemId: intent.cueItemId,
              atomId: state.atomId,
              familyId: state.familyId,
              correct,
              timestamp: clock.nowUtcMs(),
            }),
          );
        }
        clock.advance(60_000 + i * 1000);
        i++;
      }
      return {
        plan: plan.slots.map((s) => `${s.share}:${s.intent.cueItemId}`),
        states: [...store.values()].map((s) => ({
          cue: s.cueItemId,
          s: s.stabilityDays,
          d: s.difficulty,
          due: s.nextDueAt,
          mastery: s.masteryState,
        })),
      };
    };
    seq = 0;
    const a = run();
    seq = 0;
    const b = run();
    expect(a).toEqual(b);
  });

  it('interval jitter is deterministic per (profile, cue, reviewCount)', () => {
    const state = makeState({ cueItemId: 'c#jit', stabilityDays: 10 });
    expect(nextIntervalDays(state, false, T0)).toBe(nextIntervalDays(state, false, T0));
    const bumped = { ...state, reviewCount: state.reviewCount + 1 };
    // Different review count → different (but still deterministic) jitter.
    expect(nextIntervalDays(bumped, false, T0)).not.toBe(
      nextIntervalDays(state, false, T0),
    );
  });
});

// ---------------------------------------------------------------------------
// 14. Cue-state independence
// ---------------------------------------------------------------------------

describe('cue-state independence (D2)', () => {
  it('evidence on 3×4 never mutates 4×3-style siblings or 12÷3', () => {
    const a = makeState({ cueItemId: 'mult.fact.3x4#symbolic' });
    const b = makeState({ cueItemId: 'mult.fact.3x4#story' });
    const c = makeState({ cueItemId: 'div.fact.12by3#sharing', atomId: 'div.fact.12by3' });
    const before = JSON.stringify([b, c]);
    const updated = applyOutcome(
      a,
      makeRecord({ cueItemId: a.cueItemId, timestamp: T0 + 5 * DAY_MS }),
    );
    expect(updated).not.toBe(a);
    expect(updated.stabilityDays).not.toBe(a.stabilityDays);
    expect(JSON.stringify([b, c])).toBe(before); // untouched
  });
});

// ---------------------------------------------------------------------------
// 15. Constants flow from the tuning registry
// ---------------------------------------------------------------------------

describe('tuning registry flow', () => {
  it('changing targetRecall in the injected config changes intervals with no engine edit', () => {
    const state = makeState({ cueItemId: 'c#tune', stabilityDays: 10 });
    const base = rawIntervalDays(state, false, schedulerTuning);
    const tuned = rawIntervalDays(state, false, { ...schedulerTuning, targetRecall: 0.7 });
    expect(tuned).not.toBe(base);
    expect(tuned).toBeCloseTo((10 * Math.log(0.7)) / Math.log(0.9), 6);
  });

  it('changing maxNewCuesPerSession to 0 removes new slots', () => {
    const store = new Map(planFixtureStates().map((s) => [s.cueItemId, s]));
    const clock = fixedClock(T0);
    const curriculum = createCurriculumGraph({
      atoms,
      clusterOrder,
      probeAnchorAtomIds,
      clock,
    });
    const scheduler = createScheduler({
      clock,
      rng: createRng('tune'),
      curriculum,
      data: { itemStates: () => [...store.values()], learnerState: () => emptyLearner() },
      config: { ...schedulerTuning, maxNewCuesPerSession: 0 },
    });
    const plan = scheduler.buildSessionPlan(P, 15, T0);
    expect(plan.slots.filter((s) => s.share === 'new')).toHaveLength(0);
    expect(plan.newCueBudget).toBe(0);
  });

  it('mastery thresholds flow from the registry', () => {
    const state = makeState({
      cueItemId: 'c#m',
      stabilityDays: 10,
      masteryState: 'learning',
      unhintedSuccessDates: [T0, T0 + 3 * DAY_MS, T0 + 6 * DAY_MS, T0 + 9 * DAY_MS],
      recentOutcomes: [
        { atUtc: T0, correct: true, hinted: false, scored: true },
        { atUtc: T0 + 3 * DAY_MS, correct: true, hinted: false, scored: true },
        { atUtc: T0 + 6 * DAY_MS, correct: true, hinted: false, scored: true },
        { atUtc: T0 + 9 * DAY_MS, correct: true, hinted: false, scored: true },
      ],
    });
    // Default: S=10 < 14 → not secure.
    expect(computeMasteryState(state)).not.toBe('secure');
    // Lower the secure threshold via injected config → secure.
    expect(
      computeMasteryState(state, { ...schedulerTuning, masterySecureStabilityDays: 9 }),
    ).toBe('secure');
  });
});

// ---------------------------------------------------------------------------
// 16. No time pressure ever reaches the UI
// ---------------------------------------------------------------------------

describe('no visible timers', () => {
  it('task intents carry no latency or countdown fields', () => {
    const { scheduler, clock } = buildTestBench(planFixtureStates());
    const plan = scheduler.buildSessionPlan(P, 10, clock.nowUtcMs());
    const intent = scheduler.nextTaskIntent(plan, emptyDay());
    expect(intent).not.toBeNull();
    const keys = Object.keys(intent!);
    for (const k of keys) {
      expect(k.toLowerCase()).not.toContain('timer');
      expect(k.toLowerCase()).not.toContain('countdown');
      expect(k.toLowerCase()).not.toContain('deadline');
      expect(k.toLowerCase()).not.toContain('latency');
    }
  });
});
