/**
 * Evidence assembly — builds THE one unified EvidenceRecord per completed
 * learning interaction (decisions.md A-1; measuring-durable-learning brief).
 *
 * Pure function: everything it needs is passed in (clock included — the
 * core never reads Date). Raw responses are kept alongside every derived
 * value (full-hybrid D4); nothing in a record may ever reach player-facing
 * UI. The record shape itself is frozen in @core/types — this module only
 * derives and copies.
 */

import type {
  ActivityResult,
  AdaptationContext,
  AtomStateSnapshot,
  Clock,
  DayPhase,
  DiagnosisResult,
  EvidenceRecord,
  ProfileId,
  ScaffoldLevel,
  ScaffoldProfile,
  SessionId,
  TaskIntent,
  TransferDistance,
  ValidatedTaskInstance,
} from '@core/types';
import { learning, modelVersion } from '@tuning/index';

export interface SessionContext {
  profileId: ProfileId;
  sessionId: SessionId;
  /** Monotonic per profile — the caller owns the counter. */
  seq: number;
  gameDay: number;
  dayPhase: DayPhase;
  appVersion: string;
  contentVersion: string;
}

export interface AssembleInput {
  instance: ValidatedTaskInstance;
  result: ActivityResult;
  intent: TaskIntent;
  /** Null when the diagnosis engine did not run (e.g. clean success). */
  diagnosis: DiagnosisResult | null;
  stateBefore: readonly AtomStateSnapshot[];
  stateAfter: readonly AtomStateSnapshot[];
  adaptation: AdaptationContext;
  session: SessionContext;
  clock: Clock;
  scaffoldLevel: ScaffoldLevel;
  scaffolds: ScaffoldProfile | null;
  /** False = teaching event; never counts as retention evidence. */
  scored: boolean;
  /** Optional override; defaults to a contextNovelty-derived mapping. */
  transferDistance?: TransferDistance;
}

/** contextNovelty → transfer distance, when the scheduler gave no override. */
function deriveTransferDistance(intent: TaskIntent): TransferDistance {
  if (intent.isBridgeItem) return 'bridge';
  switch (intent.contextNovelty) {
    case 'practised':
      return 'none';
    case 'new-values':
      return 'near';
    case 'new-surface':
      return 'cross-context';
    case 'new-representation':
      return 'spatial';
    case 'new-structure':
      return 'far';
  }
}

/** Reading/spoken demands → the record's languageDemand coding. */
function deriveLanguageDemand(
  instance: ValidatedTaskInstance,
): EvidenceRecord['task']['languageDemand'] {
  const d = instance.demands;
  if ((d.reading ?? 0) > 0) return 'written';
  if ((d.spoken ?? 0) > 0) return 'spoken';
  return 'icon-label';
}

/**
 * Access-vs-maths separation (measuring brief D13, feedback D12): an error
 * whose best explanation is the interface must never read as a maths error.
 */
export function deriveErrorClass(
  result: ActivityResult,
  diagnosis: DiagnosisResult | null,
): EvidenceRecord['response']['errorClass'] {
  if (result.mathematicallyCorrect) return 'none';

  const onlyMotor =
    result.errorCodes.length > 0 && result.errorCodes.every((c) => c === 'MOTOR_MISDROP');
  if (onlyMotor) return 'interface';

  if (diagnosis) {
    if (
      diagnosis.recommendation === 'discardEvidence' ||
      diagnosis.recommendation === 'reduceFriction'
    ) {
      return 'interface';
    }
    const top = topHypothesis(diagnosis);
    if (top === 'interface_difficulty' || top === 'language_barrier') return 'interface';
    if (top === 'guess') return 'ambiguous';
  }
  return 'mathematical';
}

function topHypothesis(diagnosis: DiagnosisResult): string | null {
  let best: string | null = null;
  let bestP = -1;
  for (const [h, p] of Object.entries(diagnosis.posterior)) {
    if (p !== undefined && p > bestP) {
      best = h;
      bestP = p;
    }
  }
  return best;
}

/**
 * Discounted evidence credit, 0..1, derived from support level (learner
 * weights) — the RAW hint/assist fields are retained beside it, always.
 * Never negative: an interface error contributes zero, not a penalty.
 */
export function deriveEvidenceCredit(
  result: ActivityResult,
  errorClass: EvidenceRecord['response']['errorClass'],
): number {
  if (!result.mathematicallyCorrect) return 0;
  if (errorClass === 'interface') return 0;
  const w = learning.learner;
  let credit: number;
  if (result.workedSolutionShown || result.assistLevel >= 6) {
    credit = w.weightAfterReveal;
  } else if (result.assistLevel >= 3) {
    credit = w.weightAfterSpecificHint;
  } else if (result.assistLevel >= 1) {
    credit = w.weightAfterGeneralPrompt;
  } else {
    credit = w.weightCleanIndependent;
    if (result.selfCorrected) credit *= learning.scheduler.qualitySelfCorrected;
  }
  return Math.min(1, Math.max(0, credit));
}

/** Compact before→after deltas for the audit trail, keyed `field.atomId`. */
export function deriveModelDeltaSummary(
  before: readonly AtomStateSnapshot[],
  after: readonly AtomStateSnapshot[],
): Record<string, number> {
  const summary: Record<string, number> = {};
  for (const b of before) {
    const a = after.find((s) => s.atomId === b.atomId);
    if (!a) continue;
    if (b.stabilityDays !== null && a.stabilityDays !== null && a.stabilityDays !== b.stabilityDays) {
      summary[`stabilityDays.${b.atomId}`] = a.stabilityDays - b.stabilityDays;
    }
    if (b.difficulty !== null && a.difficulty !== null && a.difficulty !== b.difficulty) {
      summary[`difficulty.${b.atomId}`] = a.difficulty - b.difficulty;
    }
    if (b.supportLevel !== null && a.supportLevel !== null && a.supportLevel !== b.supportLevel) {
      summary[`supportLevel.${b.atomId}`] = a.supportLevel - b.supportLevel;
    }
  }
  return summary;
}

/** Assembles exactly ONE record for one completed learning interaction. */
export function assembleEvidence(input: AssembleInput): EvidenceRecord {
  const { instance, result, intent, diagnosis, session } = input;
  const ev = learning.evidence;

  const prevS = intent.previousIntervalSeconds;
  const delayedRecallOpportunity = prevS !== null && prevS >= ev.delayedRecallMinIntervalS;
  const longDelay = prevS !== null && prevS >= ev.longDelayMarkerS;
  const lowEvidentialWeight = prevS !== null && prevS <= ev.immediateRepeatWindowS;

  const errorClass = deriveErrorClass(result, diagnosis);

  const contextTags: string[] = [instance.contextFamily];
  if (instance.scenarioBinding.animalSpecies) {
    contextTags.push(instance.scenarioBinding.animalSpecies);
  }
  if (instance.scenarioBinding.itemKind) contextTags.push(instance.scenarioBinding.itemKind);

  return {
    recordId: `${session.sessionId}:${session.seq}`,
    schemaVersion: ev.schemaVersion,
    appVersion: session.appVersion,
    modelVersion,
    contentVersion: session.contentVersion,
    profileId: session.profileId,
    sessionId: session.sessionId,
    seq: session.seq,
    timestamp: input.clock.nowUtcMs(),
    gameDay: session.gameDay,
    dayPhase: session.dayPhase,

    task: {
      instanceId: instance.instanceId,
      templateId: instance.templateId,
      templateVersion: instance.templateVersion,
      seed: instance.seed,
      contentHash: instance.contentHash,
      atomIds: [intent.atomId],
      cueItemId: intent.cueItemId,
      familyId: intent.familyId,
      promptForm: intent.promptForm,
      representation: instance.representation,
      symbolicAlongside: instance.symbolicAlongside,
      stage: intent.stage,
      contextTags,
      contextFamily: instance.contextFamily,
      numericalParams: { ...instance.variables },
      question: { key: instance.promptTextKey, slots: { ...instance.promptSlots },
        answer: instance.canonicalAnswer, expression: instance.canonicalExpression },
      difficultyBand: instance.difficultyBand,
      languageDemand: deriveLanguageDemand(instance),
      interactionDemand: instance.interactionDemand,
      demands: { ...instance.demands },
      transferDistance: input.transferDistance ?? deriveTransferDistance(intent),
      unknownSlot: instance.unknownSlot,
      ...(instance.divisionSemantics ? { divisionSemantics: instance.divisionSemantics } : {}),
      scenarioTag:
        instance.scenarioBinding.animalSpecies ??
        instance.scenarioBinding.itemKind ??
        instance.contextFamily,
    },

    selection: {
      purpose: intent.purpose,
      schedulerReason: intent.schedulerReason,
      reasonCodes: [...intent.selectionReasonCodes],
      predictedRecall: intent.predictedRecall,
      previousIntervalSeconds: intent.previousIntervalSeconds,
      contextNovelty: intent.contextNovelty,
      delayedRecallOpportunity,
      longDelay,
      lowEvidentialWeight,
      isBridgeItem: intent.isBridgeItem,
      isDelayedCheck: intent.isDelayedCheck,
    },

    response: {
      firstResponse: result.firstResponse,
      finalResponse: result.finalResponse,
      correct: result.mathematicallyCorrect,
      selfCorrected: result.selfCorrected,
      evidenceCredit: deriveEvidenceCredit(result, errorClass),
      // Minigames report the observed action. Diagnosis supplies the matched
      // rule whose evidence can accumulate across tasks.
      errorType: result.misconceptionCode ??
        (errorClass === 'mathematical' ? diagnosis?.topMisconceptionId ?? null : null),
      matchedErrorRules: diagnosis ? [...diagnosis.matchedErrorRules] : [],
      errorClass,
      strategyObservations: [...result.strategyObservations],
      // A TEACHING_MODE intent can never be scored (D10.5: "log this as
      // teaching, not scored retrieval") — enforced here at the single
      // assembly point so no call site can accidentally score copying.
      scored: input.scored && !intent.selectionReasonCodes.includes('TEACHING_MODE'),
      postErrorRetest: intent.purpose === 'postErrorRetest',
      completionState: result.completionState,
    },

    support: {
      hints: [...result.hints],
      assistLevel: result.assistLevel,
      scaffoldLevel: input.scaffoldLevel,
      scaffolds: input.scaffolds,
      workedSolutionShown: result.workedSolutionShown,
      usedManipulative: result.usedManipulative,
      representationRevealCount: result.representationRevealCount,
    },

    interaction: {
      latency: result.latency,
      misdropCount: result.misdropCount,
      undoCount: result.undoCount,
      nearMissCount: result.nearMissCount,
      dragCancellations: result.dragCancellations,
      instructionReplays: result.instructionReplays,
      randomSearch: result.randomSearch,
      adaptation: input.adaptation,
    },

    stateBefore: input.stateBefore,
    stateAfter: input.stateAfter,
    modelDeltaSummary: deriveModelDeltaSummary(input.stateBefore, input.stateAfter),
  };
}
