/**
 * Count-response classification helper (headless).
 *
 * When a task asks the child to state an emergent count (how many crates,
 * how many altogether), an under-count is classified as COUNT_SKIP and an
 * over-count as COUNT_DOUBLE — interaction-level codes the feedback
 * subsystem interprets (it owns wording and the hint ladder).
 */

import type { ManipulativeErrorCode } from '@core/types';

export function countErrorCode(
  stated: number,
  actual: number,
): Extract<ManipulativeErrorCode, 'COUNT_SKIP' | 'COUNT_DOUBLE'> | null {
  if (stated === actual) return null;
  return stated < actual ? 'COUNT_SKIP' : 'COUNT_DOUBLE';
}
