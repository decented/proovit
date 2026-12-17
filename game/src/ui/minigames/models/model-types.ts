/**
 * Shared types for the five minigame models.
 *
 * HEADLESS: these files import nothing but core types. No DOM, no Three.js,
 * no Math.random, no Date — models are pure state machines that the DOM views
 * render. Every quantity rule from the manipulatives brief D5 table is
 * enforced here, never in the view (animation can never change mathematical
 * state, brief D11).
 */

import type { ManipulativeErrorCode } from '@core/types';

/** Result of attempting a single move on a model. */
export interface MoveOutcome {
  accepted: boolean;
  /** Set when the move itself evidences an interaction-level error class. */
  errorCode?: ManipulativeErrorCode;
}

/** Classification of the current state at a commit attempt (brief D5/D10). */
export interface CommitClassification {
  /**
   * False while completeness rules forbid committing at all (the shell keeps
   * the commit control disabled; `requireAllAssigned` unless the task
   * explicitly teaches remainders).
   */
  commitable: boolean;
  correct: boolean;
  errorCodes: readonly ManipulativeErrorCode[];
  /** The quantity the child produced for the task's unknown slot, if derivable. */
  producedValue: number | null;
  /** Semantic snapshot (JSON-safe) for evidence records and the feedback engine. */
  snapshot: unknown;
}

/** Serialized envelope shared by all five models (mid-day quit/resume). */
export interface SerializedModel<C, S> {
  v: 1;
  game: string;
  config: C;
  state: S;
  undoCount: number;
}

/** JSON-safe deep clone — model states are plain data by construction. */
export function cloneState<S>(state: S): S {
  return JSON.parse(JSON.stringify(state)) as S;
}
