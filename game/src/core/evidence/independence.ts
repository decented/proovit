import type { EvidenceRecord, OutcomeSummary } from '@core/types';

/**
 * An unassisted first try, including a first try with the pieces. A repaired
 * answer can still be a success, but it cannot show straight-off recall.
 * Check the flag as well as the values: two arrangements can have the same
 * total, and unequal shares can have no single first value at all.
 */
export function isIndependentSuccess(record: EvidenceRecord): boolean {
  const { response, support, interaction } = record;
  return response.scored && response.completionState === 'completed' && response.correct &&
    !response.selfCorrected && response.firstResponse !== null &&
    response.firstResponse === response.finalResponse &&
    !support.workedSolutionShown && support.representationRevealCount === 0 &&
    support.hints.length === 0 && support.assistLevel === 0 && !interaction.randomSearch;
}

/** Older saves kept only the hint flag. Leave their existing credit intact. */
export function isIndependentOutcome(outcome: OutcomeSummary): boolean {
  return outcome.independent ?? (outcome.scored && outcome.correct && !outcome.hinted);
}
