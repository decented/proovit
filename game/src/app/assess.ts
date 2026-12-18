/**
 * A shared learning step for every world. Work on a new learner snapshot.
 * The caller publishes it, the item state and any follow-up only once the
 * evidence and local progress have been committed together.
 */
import type {
  ActivityResult, AtomDef, AtomId, Clock, EvidenceRecord, ItemState, LearnerState, StageTrialSnapshot,
  TaskIntent, ValidatedTaskInstance,
} from '@core/types';
import type { DiagnosisEngine, LearnerModel } from '@core/ports';
import type { SpacedScheduler } from '@core/scheduler/scheduler';
import { countingAtomForOneTimes, familyStates, isOneTimesFact, noteFirstTry } from '@core/curriculum/tableLadder';
import { decideStage, previousStage } from '@core/curriculum/stageEngine';
import { notePracticeTurn } from '@core/scheduler/practiceDay';
import { initItemState, recallIntervalSeconds } from '@core/scheduler/stability';
import { rememberAnswer } from '@core/generator/answerVariety';
import { deliveredFact, matchesRequestedFact } from '@core/generator/deliveredFact';
import { assembleEvidence, deriveModelDeltaSummary, type SessionContext } from '@core/evidence/assemble';
import { isIndependentSuccess } from '@core/evidence/independence';
import { atoms as defaultAtoms } from '@content/atoms';
import { learning } from '@tuning/index';

interface Assessment {
  atoms?: readonly AtomDef[];
  instance: ValidatedTaskInstance;
  result: ActivityResult;
  intent: TaskIntent;
  scored: boolean;
  clock: Clock;
  session: SessionContext;
  learner: LearnerState;
  learnerModel: LearnerModel;
  diagnosis: DiagnosisEngine;
  scheduler: SpacedScheduler;
  itemStates: ReadonlyMap<string, ItemState>;
  adaptationReasonsActive: readonly string[];
  answerLabel?: string;
  adhocIntent(atomId: AtomId, purpose: TaskIntent['purpose']): TaskIntent;
}

export function assessActivity({
  instance, result, intent, scored, clock, session, learner, learnerModel, diagnosis,
  scheduler, itemStates, adaptationReasonsActive, answerLabel, adhocIntent, atoms = defaultAtoms,
}: Assessment) {
  // Diagnosis runs on every outcome: wrong answers feed the hypothesis
  // posterior; correct ones carry counterexample markers (learner model
  // misconception recovery) and the repaired flag for D9 follow-ups.
  let noFactCredit = false;
  // N-57: the answer the child just met joins the variety memory (saved
  // with the learner state below, on both paths).
  learner = { ...learner, recentAnswers: rememberAnswer(learner.recentAnswers, instance.canonicalAnswer) };
  // A one-animal job (1 × n, n ÷ 1) is counting, not multiplying or
  // dividing (progression slice 1): its evidence goes to counting a set
  // of that size, and 1× facts never gain a record of their own.
  const delivered = deliveredFact(instance, intent.atomId);
  if (delivered && isOneTimesFact(delivered) && /^(mult|div)\./.test(intent.atomId)) {
    const counting = countingAtomForOneTimes(delivered);
    if (counting) {
      const teaching = intent.selectionReasonCodes.includes('TEACHING_MODE');
      intent = adhocIntent(counting, 'choreRequired');
      intent.selectionReasonCodes = ['ONE_ANIMAL_COUNTING', ...(teaching ? ['TEACHING_MODE'] : [])];
      instance = { ...instance, intent };
    } else {
      noFactCredit = true;
    }
  } else if (!matchesRequestedFact(instance, intent.atomId)) {
    const actual = deliveredFact(instance, intent.atomId);
    if (actual && atoms.some(a => a.id === actual)) {
      const teaching = intent.selectionReasonCodes.includes('TEACHING_MODE');
      intent = adhocIntent(actual, 'choreRequired');
      intent.selectionReasonCodes = ['DELIVERED_FACT', ...(teaching ? ['TEACHING_MODE'] : [])];
      instance = { ...instance, intent };
    } else {
      noFactCredit = true;
    }
  }
  const dx = diagnosis.diagnose(result, instance, learner);
  const atomState = learner.atoms[intent.atomId];
  const stageBefore = atomState?.stage ?? intent.stage;
  const prevItem =
    itemStates.get(intent.cueItemId) ??
    initItemState({
      profileId: session.profileId,
      cueItemId: intent.cueItemId,
      familyId: intent.familyId,
      atomId: intent.atomId,
      difficultyDefault: atoms.find((a) => a.id === intent.atomId)?.difficultyDefault ?? 0.3,
    });

  // A child can leave a question open, review the same cue elsewhere, and
  // return. A long pause on screen cannot extend the original recall gap.
  const elapsed = recallIntervalSeconds(prevItem, clock.nowUtcMs());
  if (elapsed != null) {
    const planned = intent.previousIntervalSeconds ?? (result.latency.interrupted ? 0 : elapsed);
    intent = { ...intent, previousIntervalSeconds: Math.min(planned, elapsed) };
  }
  if (prevItem.teachingMode && !intent.selectionReasonCodes.includes('TEACHING_MODE')) {
    intent = { ...intent, purpose: 'relearn', selectionReasonCodes: [...intent.selectionReasonCodes, 'TEACHING_MODE'] };
  }
  if (intent !== instance.intent) instance = { ...instance, intent };

  const snapshot = (item: ItemState | null, stage: TaskIntent['stage']) => [
    {
      atomId: intent.atomId,
      cueItemId: intent.cueItemId,
      stabilityDays: item?.stabilityDays ?? null,
      difficulty: item?.difficulty ?? null,
      masteryState: item?.masteryState ?? null,
      channelMeans: {},
      stage,
      supportLevel: result.assistLevel,
    },
  ];

  const record = assembleEvidence({
    instance,
    answerLabel,
    result,
    intent,
    diagnosis: dx,
    stateBefore: snapshot(prevItem, stageBefore),
    stateAfter: snapshot(prevItem, stageBefore), // updated below once applyOutcome runs
    adaptation: {
      presentationModesOffered: ['text', 'speech', 'icon'],
      presentationModesUsed: result.inputModesUsed,
      inputMode: result.inputModesUsed.length > 1 ? 'mixed' : (result.inputModesUsed[0] ?? 'drag'),
      // Closed-set reasons from the resolved access route (D16), never
      // re-derived ad hoc from a single preference.
      adaptationReasonsActive,
      accessDiscountApplied: 0,
      childRelativeLatencyZ: null,
    },
    session,
    clock,
    scaffoldLevel: learnerModel.scaffoldFor(intent.atomId, learner),
    scaffolds: null,
    scored,
  });

  if (noFactCredit) {
    record.task.atomIds = [];
    record.response.scored = false;
    record.response.evidenceCredit = 0;
    record.selection.reasonCodes = [...record.selection.reasonCodes, 'UNVERIFIED_FACT'];
    record.stateBefore = [];
    record.stateAfter = [];
    record.modelDeltaSummary = {};
    return { record, learner, intent, instance, nextItem: null, dx: null, delayedFollowUp: false };
  }
  let delayedFollowUp = false;
  const familyBefore = familyStates(intent.atomId, [...itemStates.values()]);
  const nextItem = scheduler.applyOutcome(prevItem, record);

  // ---- StageEngine: concreteness fading advances/regresses per trial ----
  let stageAfter = stageBefore;
  let stageTrials = atomState?.stageTrials ?? [];
  if (record.response.scored && result.completionState === 'completed') {
    const trial: StageTrialSnapshot = {
      stage: stageBefore,
      correct: result.mathematicallyCorrect,
      selfCorrected: result.selfCorrected,
      assistLevel: result.assistLevel,
      workedSolutionShown: result.workedSolutionShown,
      randomSearch: result.randomSearch,
      misconceptionCode: record.response.errorType ?? dx.topMisconceptionId ?? null,
      activeResponseMs: result.latency.interrupted
        ? null
        : result.latency.decisionMs + result.latency.executionMs,
      // The equation bridge runs on every correct manipulative commit at
      // M0–R0 (commit-flow contract): those trials ARE bridge items.
      isBridgeItem:
        intent.isBridgeItem ||
        (result.usedManipulative &&
          (stageBefore === 'M0' || stageBefore === 'M1' || stageBefore === 'R0')),
      contextFamily: instance.contextFamily,
      transferDistance: record.task.transferDistance,
      sessionId: session.sessionId,
    };
    stageTrials = [...stageTrials, trial].slice(-learning.manipulatives.stageTrialHistoryCap);
    const ownMedianMs = learner.latencyBaselines[result.latency.interactionDemand]?.ewmaMs ?? null;
    const decision = decideStage(stageBefore, stageTrials, ownMedianMs);
    if (decision.kind === 'advance') {
      stageAfter = decision.to;
      stageTrials = []; // a fresh window at the new stage
      // pendingDelayedCheck: the advancement is confirmed by a delayed
      // transfer task (manipulatives D7) via the scheduler's queue.
      delayedFollowUp = true;
    } else if (
      decision.kind === 'restore' &&
      decision.supports.includes('stageRegression')
    ) {
      const prev = previousStage(stageBefore);
      if (prev) {
        stageAfter = prev;
        stageTrials = [];
      }
    }
  }

  const finished: EvidenceRecord = {
    ...record,
    stateAfter: snapshot(nextItem, stageAfter),
  };
  finished.modelDeltaSummary = deriveModelDeltaSummary(finished.stateBefore, finished.stateAfter);
  learner = learnerModel.processEvidence(finished, learner);
  {
    // The learner model adopts the snapshot stage; the trial window is
    // orchestrator-owned and persisted alongside it.
    const la = learner.atoms[intent.atomId];
    if (la) {
      learner = {
        ...learner,
        atoms: {
          ...learner.atoms,
          [intent.atomId]: { ...la, stage: stageAfter, stageTrials },
        },
      };
    }
  }
  // "Answered straight off": a times-table family right, without help,
  // the first time it was met — evidence a table is known for now.
  learner = noteFirstTry(learner, intent.atomId, familyBefore, isIndependentSuccess(finished));
  learner = notePracticeTurn(learner, intent, finished, clock.localDate());
  return { record: finished, learner, intent, instance, nextItem, dx, delayedFollowUp };
}
