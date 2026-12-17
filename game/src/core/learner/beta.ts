/**
 * Beta accumulator maths — the estimator at the heart of the lightweight
 * learner model (brief D1). Every tracked state is a Beta distribution stored
 * as `{alpha, beta}` floats, updated with FRACTIONAL (weighted) pseudo-counts.
 * Decisions read the conservative bounds mean ± zσ (brief D6), never the raw
 * mean alone.
 *
 * Headless and pure: no clock, no RNG, no I/O. All constants come from
 * `tuning.learning.learner`.
 */

import type { BetaState } from '../types';
import { learning } from '@tuning/index';

const L = learning.learner;

/** Cold-start prior — Beta(1,1), no age input, ever (brief D2). */
export function makeBeta(alphaBoost = 0): BetaState {
  return {
    alpha: L.priorAlpha + alphaBoost,
    beta: L.priorBeta,
    lastObservedDay: null,
    effectiveEvidence: 0,
  };
}

export function betaMean(s: BetaState): number {
  return s.alpha / (s.alpha + s.beta);
}

export function betaVariance(s: BetaState): number {
  const n = s.alpha + s.beta;
  return (s.alpha * s.beta) / (n * n * (n + 1));
}

export function betaSigma(s: BetaState): number {
  return Math.sqrt(betaVariance(s));
}

export interface ConservativeBounds {
  mean: number;
  lower: number;
  upper: number;
}

/** Decision statistic: mean ± `conservativeZ`·σ, clamped to [0, 1]. */
export function conservativeBounds(s: BetaState): ConservativeBounds {
  const mean = betaMean(s);
  const spread = L.conservativeZ * betaSigma(s);
  return {
    mean,
    lower: Math.max(0, mean - spread),
    upper: Math.min(1, mean + spread),
  };
}

/**
 * Fractional evidence update. `weight` is the effective evidence weight
 * (scaffold independence × interpretability × reliability), capped at 1 so a
 * single observation can never cause a large jump (brief D14).
 */
export function updateBeta(s: BetaState, success: boolean, weight: number, day: number): BetaState {
  const w = Math.max(0, Math.min(L.weightCleanIndependent, weight));
  if (w === 0) {
    return { ...s, lastObservedDay: day };
  }
  return {
    alpha: success ? s.alpha + w : s.alpha,
    beta: success ? s.beta : s.beta + w,
    lastObservedDay: day,
    effectiveEvidence: s.effectiveEvidence + w,
  };
}

/**
 * Inactivity decay (brief D14): idle days widen uncertainty back toward the
 * prior — evidence mass shrinks, the mean drifts only as a side-effect of
 * losing certainty. Forgetting of facts is the scheduler's job alone; this
 * never models forgetting.
 */
export function decayTowardPrior(s: BetaState, nowDay: number): BetaState {
  if (s.lastObservedDay === null) return s;
  const idleDays = Math.max(0, nowDay - s.lastObservedDay);
  if (idleDays <= 0) return s;
  const keep = Math.pow(1 - L.staleEvidenceDecayPerIdleDay, idleDays);
  return {
    alpha: L.priorAlpha + (s.alpha - L.priorAlpha) * keep,
    beta: L.priorBeta + (s.beta - L.priorBeta) * keep,
    lastObservedDay: s.lastObservedDay,
    effectiveEvidence: s.effectiveEvidence * keep,
  };
}
