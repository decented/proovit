/**
 * Answer variety (N-57): a short memory of the answers the child has just
 * met, and the penalty the generator's seed choice pays for repeating one.
 *
 * Pure and headless. The memory is only ever used to choose AMONG seeds the
 * generator already draws, so a task is still rebuilt exactly from its
 * (template, version, seed) triple, and an answer the maths fixes (a
 * spaced-repetition review of 5 + 5 is answered 5) is never changed: every
 * candidate then carries the same penalty and the ordinary choice stands.
 */

import { learning } from '@tuning/index'

/** Same answer as the task just before: the repetition a child notices. */
export const ANSWER_REPEAT_LAST_PENALTY = 6
/** Each earlier appearance of the answer inside the remembered window. */
export const ANSWER_REPEAT_RECENT_PENALTY = 2

/** A persisted memory read back defensively: anything malformed is empty. */
export function sanitiseRecentAnswers(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  return value.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
}

/** How much choosing `answer` would repeat what the child has just met. */
export function answerRepeatPenalty(
  answer: number,
  recent: readonly number[],
  window: number = learning.generator.recentAnswerWindow,
): number {
  if (window <= 0 || recent.length === 0) return 0
  const inWindow = recent.slice(-window)
  let penalty = 0
  if (inWindow[inWindow.length - 1] === answer) penalty += ANSWER_REPEAT_LAST_PENALTY
  for (const a of inWindow) if (a === answer) penalty += ANSWER_REPEAT_RECENT_PENALTY
  return penalty
}

/** The memory after the child meets `answer`, trimmed to the window. */
export function rememberAnswer(
  recent: unknown,
  answer: number,
  window: number = learning.generator.recentAnswerWindow,
): number[] {
  const next = [...sanitiseRecentAnswers(recent), answer]
  return window > 0 ? next.slice(-window) : []
}
