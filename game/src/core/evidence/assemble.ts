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
import { physicalAction } from './transfer';
import { learning, modelVersion } from '@tuning/index';

export interface SessionContext {
  profileId: ProfileId;
  sessionId: SessionId;
  /** Monotonic per profile — the caller owns the counter. */
  seq: number;
  gameDay: number;
  dayPhase: DayPhase | 'adventure' | 'everyday';
  appVersion: string;
  contentVersion: string;
}

export interface AssembleInput {
  instance: ValidatedTaskInstance;
  /** Formatted amount for a resumed task generated before labels were stored. */
  answerLabel?: string;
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
  // New numbers on first contact cannot demonstrate transfer from a
  // previous question. The selection label still describes what was asked.
  if (intent.purpose === 'new' || intent.selectionReasonCodes.includes('STRETCH_PROBE')) return 'none';
  switch (intent.contextNovelty) {
    case 'practised':
      return 'none';
    case 'new-values':
      return 'near';
    case 'new-surface':
      // Another story or a fresh coat of paint is insufficient (D9).
      return 'none';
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
  const answerLabel = instance.answerLabel ?? input.answerLabel;
  const ev = learning.evidence;

  const prevS = intent.previousIntervalSeconds;
  const delayedRecallOpportunity = prevS !== null && prevS >= ev.delayedRecallMinIntervalS;
  const longDelay = prevS !== null && prevS >= ev.longDelayMarkerS;
  const lowEvidentialWeight = prevS !== null && prevS <= ev.immediateRepeatWindowS;

  const errorClass = deriveErrorClass(result, diagnosis);

  const worldId = instance.worldId ?? 'little-acres';
  const mechanicId = instance.mechanicId ?? instance.minigameId;
  const source = instance.probeSource;
  const linked = source && source.seq < session.seq && source.seq >= 0 && source.worldId !== worldId
    && source.equivalenceKey === instance.equivalenceKey && instance.constructId ? source : undefined;
  // A typed answer in a second story is just practice. The child must use
  // the destination action for this to exercise a different representation.
  const actionChanged = linked && result.usedManipulative &&
    physicalAction(linked.mechanicId, instance.constructId!) !== physicalAction(mechanicId, instance.constructId!);
  const contextChange = actionChanged
    ? (linked.representation === instance.representation ? 'changed-action' : 'changed-representation')
    : source || intent.contextNovelty === 'new-surface' ? 'surface-variant' : undefined;
  // Some farm activities request scoring before their help ladder has
  // played out. Apply the same final rule to every activity: a full
  // demonstration or teaching turn cannot become a scored retrieval.
  const scored = input.scored && result.completionState === 'completed' &&
    !result.workedSolutionShown && result.assistLevel < 6 && !intent.selectionReasonCodes.includes('TEACHING_MODE');
  const unaided = scored &&
    result.mathematicallyCorrect && result.finalResponse === instance.canonicalAnswer &&
    result.firstResponse === result.finalResponse && result.firstResponse !== null &&
    !result.selfCorrected && !result.assistLevel && !result.hints.length && !result.randomSearch &&
    !result.representationRevealCount;
  const distance = source
    ? actionChanged && unaided ? 'cross-context' : 'none'
    // A scheduler request for another representation does not show that an
    // adventure actually changed the representation. Only matched probes do.
    : instance.minigameId === 'world-mission' || input.transferDistance === 'cross-context'
      ? 'none' : input.transferDistance ?? deriveTransferDistance(intent);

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
      worldId,
      mechanicId,
      ...(instance.constructId ? { constructId: instance.constructId } : {}),
      ...(instance.equivalenceKey ? { equivalenceKey: instance.equivalenceKey } : {}),
      ...(linked ? { probeSource: linked } : {}),
      ...(contextChange ? { contextChange } : {}),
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
        answer: instance.canonicalAnswer, expression: instance.canonicalExpression,
        ...(answerLabel ? { answerLabel } : {}) },
      difficultyBand: instance.difficultyBand,
      languageDemand: deriveLanguageDemand(instance),
      // The answer route can differ from the offered activity, for example
      // typing a number instead of arranging a set of pieces.
      interactionDemand: result.latency.interactionDemand,
      demands: { ...instance.demands },
      transferDistance: distance,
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
      scored,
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
