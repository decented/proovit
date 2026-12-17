/**
 * StageEngine — pure concreteness-fading stage machine (manipulatives brief
 * D2/D6/D7, digital-manipulatives report v0.1 thresholds).
 *
 * Stage ladder per atom: M0 → M1 → R0 → R1 → S0 → S1. Advancement needs the
 * full evidence table to hold over the recent window; regression restores
 * support in the report's order (smallest first) and never advances on
 * assisted/random-search trials (D8). All thresholds flow from
 * `tuning.learning.manipulatives` via the default config argument.
 *
 * Headless and pure: no clocks, no rng — the caller supplies trials and the
 * child's own latency baseline (never a population norm).
 */

import type { Representation, RepresentationStage, ScaffoldProfile, TransferDistance } from '@core/types';
import { manipulativesTuning, type ManipulativesTuning } from '@core/scheduler/config';

export const STAGE_ORDER: readonly RepresentationStage[] = ['M0', 'M1', 'R0', 'R1', 'S0', 'S1'];

export function nextStage(stage: RepresentationStage): RepresentationStage | null {
  const i = STAGE_ORDER.indexOf(stage);
  return i >= 0 && i < STAGE_ORDER.length - 1 ? STAGE_ORDER[i + 1]! : null;
}

export function previousStage(stage: RepresentationStage): RepresentationStage | null {
  const i = STAGE_ORDER.indexOf(stage);
  return i > 0 ? STAGE_ORDER[i - 1]! : null;
}

/** The representation a task should target at a given fading stage. */
export function representationForStage(stage: RepresentationStage): Representation {
  switch (stage) {
    case 'M0':
    case 'M1':
      return 'animal-manipulative';
    case 'R0':
      return 'pictorial';
    case 'R1':
      return 'diagram';
    case 'S0':
    case 'S1':
      return 'symbolic';
  }
}

/** One scorable trial for an atom, oldest→newest when passed in a list. */
export interface StageTrial {
  stage: RepresentationStage;
  correct: boolean;
  assistLevel: number; // 0..6 hint-ladder level used
  workedSolutionShown: boolean;
  randomSearch: boolean;
  misconceptionCode: string | null;
  activeResponseMs: number | null; // exclusions applied upstream; null = unavailable
  isBridgeItem: boolean;
  contextFamily: string;
  transferDistance: TransferDistance;
  sessionId: string;
}

export type StageDecision =
  | { kind: 'hold' }
  | { kind: 'advance'; to: RepresentationStage; pendingDelayedCheck: true }
  | { kind: 'restore'; supports: readonly (keyof ScaffoldProfile | 'stageRegression')[] };

/** D8: only independently-correct trials feed advancement. */
export function independentlyCorrect(
  trial: StageTrial,
  cfg: ManipulativesTuning = manipulativesTuning,
): boolean {
  return (
    trial.correct &&
    trial.assistLevel <= cfg.independentMaxAssistLevel &&
    !trial.randomSearch &&
    !trial.workedSolutionShown
  );
}

function medianOf(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Decide advance / hold / restore for an atom currently at `stage`, given the
 * atom's recent trials (oldest first) and the child's OWN median active
 * response time for comparable successes (null → latency check passes).
 */
export function decideStage(
  stage: RepresentationStage,
  trials: readonly StageTrial[],
  ownMedianMs: number | null,
  cfg: ManipulativesTuning = manipulativesTuning,
): StageDecision {
  // ---- Regression triggers first (D7) ----
  const recent = trials.slice(-8);

  // 2 comparable errors within the last `regressErrorsWindow` trials.
  const errorWindow = recent.slice(-cfg.regressErrorsWindow);
  const errorCount = errorWindow.filter((t) => !t.correct).length;
  if (errorCount >= cfg.regressErrorsCount) {
    // Restoration order: smallest supports first (overlay, then ghost boundaries).
    return { kind: 'restore', supports: ['overlay', 'ghostSlots'] };
  }

  // Same misconception twice within a session → stronger restoration.
  const bySession = new Map<string, Map<string, number>>();
  for (const t of recent) {
    if (!t.misconceptionCode) continue;
    const codes = bySession.get(t.sessionId) ?? new Map<string, number>();
    codes.set(t.misconceptionCode, (codes.get(t.misconceptionCode) ?? 0) + 1);
    bySession.set(t.sessionId, codes);
  }
  for (const codes of bySession.values()) {
    for (const count of codes.values()) {
      if (count >= 2) return { kind: 'restore', supports: ['stageRegression'] };
    }
  }

  // Strong assistance twice within the last `regressStrongAssistWindow` trials.
  const assistWindow = recent.slice(-cfg.regressStrongAssistWindow);
  const strongAssist = assistWindow.filter(
    (t) => t.assistLevel > cfg.independentMaxAssistLevel || t.workedSolutionShown,
  ).length;
  if (strongAssist >= cfg.regressStrongAssistCount) {
    return { kind: 'restore', supports: ['overlay', 'snapMode'] };
  }

  // A correct answer following random-search behaviour.
  const last = recent[recent.length - 1];
  if (last && last.correct && last.randomSearch) {
    return { kind: 'restore', supports: ['overlay'] };
  }

  // Familiar-context success but failure on 2 matched transfer items.
  const transferFails = recent.filter((t) => t.transferDistance !== 'none' && !t.correct).length;
  const familiarSuccess = recent.some((t) => t.transferDistance === 'none' && t.correct);
  if (transferFails >= 2 && familiarSuccess) {
    return { kind: 'restore', supports: ['stageRegression'] };
  }

  // ---- Advancement (all conditions over the recent window at this stage) ----
  const to = nextStage(stage);
  if (to == null) return { kind: 'hold' };

  const atStage = trials.filter((t) => t.stage === stage);
  if (atStage.length < cfg.stageWindowTrials) return { kind: 'hold' };

  const last6 = atStage.slice(-6);
  const correct6 = last6.filter((t) => independentlyCorrect(t, cfg)).length;
  if (correct6 < cfg.stageAdvanceCorrectOf6) return { kind: 'hold' };

  const last5 = atStage.slice(-5);
  const unassisted5 = last5.filter(
    (t) => t.assistLevel <= cfg.independentMaxAssistLevel && !t.workedSolutionShown,
  ).length;
  if (unassisted5 < cfg.stageAdvanceUnassistedOf5) return { kind: 'hold' };

  const codeCounts = new Map<string, number>();
  for (const t of last5) {
    if (t.misconceptionCode) {
      codeCounts.set(t.misconceptionCode, (codeCounts.get(t.misconceptionCode) ?? 0) + 1);
    }
  }
  for (const count of codeCounts.values()) {
    if (count > cfg.maxRepeatMisconceptionOf5) return { kind: 'hold' };
  }

  if (ownMedianMs != null) {
    const stageMedian = medianOf(
      atStage.filter((t) => t.correct && t.activeResponseMs != null).map((t) => t.activeResponseMs!),
    );
    if (stageMedian != null && stageMedian > cfg.latencyAdvanceRatio * ownMedianMs) {
      return { kind: 'hold' };
    }
  }

  const bridgePassed = atStage.filter((t) => t.isBridgeItem && t.correct).length;
  if (bridgePassed < cfg.bridgeItemsRequired) return { kind: 'hold' };

  const variants = new Set(atStage.map((t) => t.contextFamily));
  if (variants.size < cfg.surfaceVariantsRequired) return { kind: 'hold' };

  return { kind: 'advance', to, pendingDelayedCheck: true };
}

/**
 * D6: scaffold profile per fading stage. Support dimensions fade one at a
 * time down the ladder; the overlay is only ever `on_commit`, never
 * continuous.
 */
export function scaffoldProfileFor(
  stage: RepresentationStage,
  cfg: ManipulativesTuning = manipulativesTuning,
): ScaffoldProfile {
  // TODO(feel): goalPrompt voice/pacing and any per-minigame overrides are feel
  // decisions; this table ships the functional fading order only.
  switch (stage) {
    case 'M0':
      return {
        ghostSlots: 'full',
        snapMode: 'hard',
        overlay: cfg.equalityOverlayMode,
        progressiveAffordance: true,
        goalPrompt: 'text_audio',
        workedActionAvailable: true,
      };
    case 'M1':
      return {
        ghostSlots: 'boundaries',
        snapMode: 'soft',
        overlay: cfg.equalityOverlayMode,
        progressiveAffordance: true,
        goalPrompt: 'text_audio',
        workedActionAvailable: false,
      };
    case 'R0':
      return {
        ghostSlots: 'boundaries',
        snapMode: 'soft',
        overlay: cfg.equalityOverlayMode,
        progressiveAffordance: false,
        goalPrompt: 'audio',
        workedActionAvailable: false,
      };
    case 'R1':
      return {
        ghostSlots: 'off',
        snapMode: 'soft',
        overlay: 'off',
        progressiveAffordance: false,
        goalPrompt: 'audio',
        workedActionAvailable: false,
      };
    case 'S0':
      return {
        ghostSlots: 'off',
        snapMode: 'free',
        overlay: 'off',
        progressiveAffordance: false,
        goalPrompt: 'audio',
        workedActionAvailable: false,
      };
    case 'S1':
      return {
        ghostSlots: 'off',
        snapMode: 'free',
        overlay: 'off',
        progressiveAffordance: false,
        goalPrompt: 'off',
        workedActionAvailable: false,
      };
  }
}
