/**
 * Widened tuning types for the scheduler + curriculum subsystems.
 *
 * `src/tuning/index.ts` exports deeply-literal `as const` objects. Engine code
 * must accept *any* value of the right shape (acceptance check: changing a
 * tuning value changes behaviour with no engine edit, and tests inject
 * spread-modified configs). `Widen<T>` maps literal numbers to `number` while
 * preserving tuple/record structure, so `{ ...schedulerTuning, targetRecall: 0.7 }`
 * type-checks. Every constant still FLOWS from the registry: the exported
 * `schedulerTuning` etc. are the registry objects themselves, used as the
 * default config argument throughout this subsystem.
 */

import { learning } from '@tuning/index';

export type Widen<T> = T extends number
  ? number
  : T extends string
    ? T
    : T extends boolean
      ? boolean
      : T extends readonly [infer A, infer B]
        ? readonly [Widen<A>, Widen<B>]
        : T extends readonly (infer U)[]
          ? readonly Widen<U>[]
          : T extends object
            ? { readonly [K in keyof T]: Widen<T[K]> }
            : T;

export type SchedulerTuning = Widen<typeof learning.scheduler>;
export type EvidenceTuning = Widen<typeof learning.evidence>;
export type SessionTuning = Widen<typeof learning.session>;
export type CurriculumTuning = Widen<typeof learning.curriculum>;
export type ManipulativesTuning = Widen<typeof learning.manipulatives>;

/** The live registry values — the single default source for every constant. */
export const schedulerTuning: SchedulerTuning = learning.scheduler;
export const evidenceTuning: EvidenceTuning = learning.evidence;
export const sessionTuning: SessionTuning = learning.session;
export const curriculumTuning: CurriculumTuning = learning.curriculum;
export const manipulativesTuning: ManipulativesTuning = learning.manipulatives;
