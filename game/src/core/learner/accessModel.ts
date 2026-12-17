/**
 * Access model — functional access observations per modality (learner brief
 * D8, accessibility brief D3/D14). Access difficulties are COMPETING
 * EXPLANATIONS for errors, never maths failure and never a diagnosis:
 * observations are keyed by modality enum only, carry uncertainty, decay with
 * time, and are gated on minimum evidence before anything acts on them.
 *
 * Structural guarantees enforced here:
 * - interface-classified errors produce ZERO mathematical update (the learner
 *   model asks this module only for access updates and discounts);
 * - the discount applied to negative maths evidence is capped at
 *   `accessibility.accessDiscountMax`;
 * - no observation is credible below the evidence gate
 *   (`accessEvidenceMinTasks` distinct tasks over `accessEvidenceMinOccasions`
 *   occasions), so single events never trigger anything;
 * - stale evidence decays with `accessEvidenceDecayHalfLifeDays`.
 */

import type {
  AccessDemandProfile,
  AccessModality,
  AccessObservation,
  EvidenceRecord,
  InteractionDemand,
} from '../types';
import { learning } from '@tuning/index';

const ACC = learning.accessibility;

/**
 * Local structural constants. Not in the tuning registry yet — a candidate to
 * move into the registry. // TODO(feel): review values.
 */
const LOCAL = learning.accessibility.accessModel;

export type AccessMap = Partial<Record<AccessModality, AccessObservation>>;

function freshObservation(day: number): AccessObservation {
  return {
    probability: LOCAL.priorDifficultyProbability,
    confidence: 0,
    evidenceCount: 0,
    distinctTasks: 0,
    distinctOccasions: 0,
    lastUpdatedDay: day,
  };
}

/** The motor modality a record's interaction demand exercises. */
export function motorModality(demand: InteractionDemand): AccessModality {
  if (demand === 'drag') return 'drag';
  if (demand === 'multi-drag') return 'multiDrag';
  return 'tap';
}

/** Modalities a record's instruction/representation demands exercise. */
export function instructionModalities(record: EvidenceRecord): AccessModality[] {
  const out: AccessModality[] = [];
  if (record.task.languageDemand === 'written') out.push('textInstruction');
  if (record.task.languageDemand === 'spoken') out.push('spokenInstruction');
  if (record.task.representation === 'symbolic') out.push('symbolReading');
  return out;
}

export function meetsEvidenceGate(obs: AccessObservation | undefined): boolean {
  if (!obs) return false;
  return (
    obs.distinctTasks >= ACC.accessEvidenceMinTasks &&
    obs.distinctOccasions >= ACC.accessEvidenceMinOccasions
  );
}

/** Half-life decay of confidence for observations that stopped reappearing. */
export function decayObservation(obs: AccessObservation, nowDay: number): AccessObservation {
  const idleDays = Math.max(0, nowDay - obs.lastUpdatedDay);
  if (idleDays <= 0) return obs;
  const keep = Math.pow(0.5, idleDays / ACC.accessEvidenceDecayHalfLifeDays);
  return { ...obs, confidence: obs.confidence * keep };
}

function bump(
  obs: AccessObservation,
  towardDifficulty: boolean,
  day: number,
): AccessObservation {
  const decayed = decayObservation(obs, day);
  const step = towardDifficulty ? LOCAL.difficultyStep : LOCAL.easeStep;
  const target = towardDifficulty ? 1 : 0;
  const probability = decayed.probability + step * (target - decayed.probability);
  const evidenceCount = decayed.evidenceCount + 1;
  // NOTE: AccessObservation stores counts only (no task ids by design — no raw
  // traces persist). distinctTasks therefore counts evidence events; the
  // evidence gate still prevents any single event from acting. A
  // task-hash field would be needed for true task dedupe.
  const distinctTasks = decayed.distinctTasks + 1;
  const distinctOccasions =
    decayed.lastUpdatedDay === day && decayed.evidenceCount > 0
      ? decayed.distinctOccasions
      : decayed.distinctOccasions + 1;
  const gated = !(
    distinctTasks >= ACC.accessEvidenceMinTasks &&
    distinctOccasions >= ACC.accessEvidenceMinOccasions
  );
  const rawConfidence = Math.min(1, decayed.confidence + LOCAL.confidencePerEvent);
  return {
    probability,
    confidence: gated ? Math.min(rawConfidence, LOCAL.ungatedConfidenceCap) : rawConfidence,
    evidenceCount,
    distinctTasks,
    distinctOccasions,
    lastUpdatedDay: day,
  };
}

/**
 * Routes one evidence record into access observation updates. Returns a new
 * map; never mutates. Mathematical channels are untouched by design — the
 * caller (learner model) applies zero maths update for interface errors.
 */
export function applyAccessEvidence(access: AccessMap, record: EvidenceRecord): AccessMap {
  const day = record.gameDay;
  const next: AccessMap = { ...access };
  const touch = (modality: AccessModality, towardDifficulty: boolean) => {
    const current = next[modality] ?? freshObservation(day);
    next[modality] = bump(current, towardDifficulty, day);
  };

  const interfaceError = record.response.errorClass === 'interface';
  const motor = motorModality(record.task.interactionDemand);
  const motorTrouble =
    record.interaction.misdropCount > 0 || record.interaction.dragCancellations > 0;

  if (interfaceError || motorTrouble) {
    // Triangulation (brief D8): mis-drops / cancellations on an otherwise
    // coherent construction are evidence about the input route, not the maths.
    if (motorTrouble || record.task.demands.motor !== undefined) {
      touch(motor, true);
    }
    if (interfaceError) {
      for (const m of instructionModalities(record)) touch(m, true);
    }
  } else if (record.response.correct && record.response.completionState === 'completed') {
    // Clean successful use is gentle counter-evidence for every modality used.
    touch(motor, false);
    for (const m of instructionModalities(record)) touch(m, false);
  }

  // Repeated instruction replays are (weak) evidence about the instruction
  // channel even on success — the child needed several listens/reads.
  if (record.interaction.instructionReplays >= ACC.replayOfferThreshold) {
    for (const m of instructionModalities(record)) touch(m, true);
  }

  return next;
}

/**
 * Discount applied to NEGATIVE maths evidence when a credible access
 * hypothesis competes with the mathematical explanation (accessibility brief
 * D14.2). 0 when nothing is credible; never exceeds `accessDiscountMax`.
 */
export function credibleAccessDiscount(
  access: AccessMap,
  demands: AccessDemandProfile,
  interactionDemand: InteractionDemand,
  nowDay: number,
): number {
  let discount = 0;
  const consider = (modality: AccessModality, demandLevel: number | undefined) => {
    if (demandLevel === undefined || demandLevel < 2) return;
    const raw = access[modality];
    if (!raw || !meetsEvidenceGate(raw)) return;
    const obs = decayObservation(raw, nowDay);
    if (obs.confidence < ACC.accessConfidenceCredible) return;
    discount = Math.max(discount, obs.probability * ACC.accessDiscountMax);
  };
  consider(motorModality(interactionDemand), demands.motor);
  consider('textInstruction', demands.reading);
  consider('spokenInstruction', demands.spoken);
  consider('symbolReading', demands.reading);
  return Math.min(ACC.accessDiscountMax, discount);
}

/**
 * Selector-facing risk that a task's non-mathematical demands will impede
 * this child (learner brief D11 `accessRisk`). Route/variant choice only —
 * NEVER a maths difficulty input (ceiling preservation, D14.3).
 */
export function accessRisk(
  access: AccessMap,
  demands: AccessDemandProfile,
  interactionDemand: InteractionDemand,
  nowDay: number,
): number {
  let risk = 0;
  const consider = (modality: AccessModality, demandLevel: number | undefined) => {
    if (demandLevel === undefined || demandLevel < 1) return;
    const raw = access[modality];
    if (!raw || !meetsEvidenceGate(raw)) return;
    const obs = decayObservation(raw, nowDay);
    if (obs.confidence < ACC.accessConfidenceCredible) return;
    risk = Math.max(risk, obs.probability * (demandLevel / 3));
  };
  consider(motorModality(interactionDemand), demands.motor);
  consider('textInstruction', demands.reading);
  consider('spokenInstruction', demands.spoken);
  consider('symbolReading', demands.reading);
  return Math.min(1, risk);
}
