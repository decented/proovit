/**
 * A pen's jobs today, and what they mean for its animals (N-52, N-53).
 *
 * In the morning an animal waits for its own pen's jobs before it wants a
 * fuss, and its mood follows how many of those jobs are done. Once the
 * gates open, everyone is cheerful and every animal can be petted, whatever
 * was left: the game never insists on a job.
 *
 * Pure and headless: chores in, answers out.
 */
import type { ChoreState, DayPhase } from '@core/types';

/** None of the pen's jobs done, some, or all of them. */
export type PenMood = 'mopey' | 'perking' | 'cheerful';

export interface PenJobs {
  done: number;
  total: number;
  /** The first job still to do for this pen, if any. */
  next: ChoreState | null;
}

export function penJobs(chores: readonly ChoreState[], habitat: string): PenJobs {
  const mine = chores.filter((c) => c.habitat === habitat);
  return {
    done: mine.filter((c) => c.status === 'done').length,
    total: mine.length,
    next: mine.find((c) => c.status !== 'done') ?? null,
  };
}

/**
 * Whether an animal of this pen can be petted now. In the morning, only once
 * every job for its pen is done; then, the job to offer instead. Any other
 * phase, always. A pen with no jobs today counts as done.
 */
export function petGate(
  phase: DayPhase,
  chores: readonly ChoreState[],
  habitat: string,
): { ok: true } | { ok: false; next: ChoreState } {
  if (phase !== 'morning') return { ok: true };
  const { next } = penJobs(chores, habitat);
  return next ? { ok: false, next } : { ok: true };
}

/**
 * The pen's mood and how far it has lifted: `lift` runs from 0 (no job done)
 * to 1 (all done), one even step per finished job.
 */
export function penMood(
  phase: DayPhase,
  chores: readonly ChoreState[],
  habitat: string,
): { mood: PenMood; lift: number } {
  if (phase !== 'morning') return { mood: 'cheerful', lift: 1 };
  const { done, total } = penJobs(chores, habitat);
  if (total === 0 || done >= total) return { mood: 'cheerful', lift: 1 };
  return { mood: done === 0 ? 'mopey' : 'perking', lift: done / total };
}

/**
 * Write each animal's pen mood into the save's existing `mood` field. Returns
 * the same array when nothing changed, so callers can skip a write.
 */
export function withPenMoods<A extends { speciesId: string; mood: string }>(
  animals: readonly A[],
  phase: DayPhase,
  chores: readonly ChoreState[],
  habitatOf: (speciesId: string) => string | undefined,
): readonly A[] {
  let changed = false;
  const next = animals.map((a) => {
    const habitat = habitatOf(a.speciesId);
    if (!habitat) return a;
    const { mood } = penMood(phase, chores, habitat);
    if (mood === a.mood) return a;
    changed = true;
    return { ...a, mood };
  });
  return changed ? next : animals;
}
