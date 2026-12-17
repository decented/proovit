/**
 * Play history — elapsed time recorded honestly, retrospectively, for the
 * grown-ups' area. Pure functions, no clock: every timestamp is passed in by
 * the caller (core has no Date.now()). No timer is ever shown to a child and
 * nothing here is a target — this is a record, not a countdown.
 *
 * An open session is one whose `endedUtc` still equals its `startedUtc`.
 * Closing sets the real end time, clamped to a cap: a tab left open
 * overnight is not five hours of play, and reporting it as such would
 * mislead a parent about their own child.
 *
 * `PlaySession` has no dependency on anything else in core/types.ts, so it
 * lives here (the module that owns its behaviour) and is imported back into
 * types.ts for the `WorldSave.playHistory` field — unlike `OnboardingState`,
 * there is no import cycle to avoid.
 */

import { feel } from '@tuning/index';

export interface PlaySession {
  startedUtc: number;
  endedUtc: number;
  dayNumber: number;
}

function isOpen(session: PlaySession): boolean {
  return session.endedUtc === session.startedUtc;
}

/**
 * Opens a new session starting at `startedUtc` on `dayNumber`. If the most
 * recent session in `history` was left dangling open (a crashed tab, a hard
 * refresh with no clean close), it is closed first — capped, so a stray
 * open session can never poison the running total.
 */
export function openPlaySession(
  history: readonly PlaySession[],
  startedUtc: number,
  dayNumber: number,
): readonly PlaySession[] {
  const last = history.length > 0 ? history[history.length - 1]! : null;
  const closed =
    last && isOpen(last) ? closePlaySession(history, startedUtc, feel.parentDetail.sessionCapMs) : history;
  return [...closed, { startedUtc, endedUtc: startedUtc, dayNumber }];
}

/**
 * Closes the most recent session with the real end time `endedUtc`, clamped
 * so it never runs longer than `cap` past its own start. A no-op if there is
 * no open session to close.
 */
export function closePlaySession(
  history: readonly PlaySession[],
  endedUtc: number,
  cap: number,
): readonly PlaySession[] {
  if (history.length === 0) return history;
  const last = history[history.length - 1]!;
  if (!isOpen(last)) return history;
  const elapsedMs = endedUtc - last.startedUtc;
  // Clamped both ways: a cap against an overnight tab (above) and a floor
  // against a clock that ran backwards or a caller passing a stale
  // `endedUtc` before `startedUtc` — never a negative session length.
  const clampedEndedUtc = last.startedUtc + Math.max(0, Math.min(elapsedMs, cap));
  return [...history.slice(0, -1), { ...last, endedUtc: clampedEndedUtc }];
}

/** Total recorded play, in whole minutes. Never overstates a partial minute. */
export function totalMinutes(history: readonly PlaySession[]): number {
  const totalMs = history.reduce((sum, s) => sum + (s.endedUtc - s.startedUtc), 0);
  return Math.floor(totalMs / 60_000);
}

/** Distinct game-days with at least one session — not a count of sessions. */
export function daysPlayed(history: readonly PlaySession[]): number {
  return new Set(history.map((s) => s.dayNumber)).size;
}

const DAY_MS = 24 * 60 * 60_000;

/** Minutes played in sessions that started within the last `days` days of `nowUtc`. */
export function minutesInLastDays(
  history: readonly PlaySession[],
  days: number,
  nowUtc: number,
): number {
  const windowStartUtc = nowUtc - days * DAY_MS;
  const totalMs = history.reduce(
    (sum, s) => (s.startedUtc >= windowStartUtc ? sum + (s.endedUtc - s.startedUtc) : sum),
    0,
  );
  return Math.floor(totalMs / 60_000);
}

/** Visits (sessions) that started within the last `days` days of `nowUtc`. */
export function sessionsInLastDays(
  history: readonly PlaySession[],
  days: number,
  nowUtc: number,
): number {
  const windowStartUtc = nowUtc - days * DAY_MS;
  return history.filter((s) => s.startedUtc >= windowStartUtc).length;
}

// ---------------------------------------------------------------------------
// Bounded history (gap G-12): the array is a trimmable WINDOW; what a parent
// is told comes from banked aggregates + the window, and never changes when
// old sessions are trimmed.
// ---------------------------------------------------------------------------

/** What trimming banks so the parent's figures survive it. */
export interface PlayAggregates {
  /** Play milliseconds banked from sessions that have been trimmed away. */
  bankedPlayMs: number;
  /** Distinct game-days banked from trimmed sessions. */
  bankedDaysPlayed: number;
  /** Highest dayNumber among banked sessions — retained sessions on this or
   *  an earlier day are already counted (day numbers only ever advance). */
  lastBankedDayNumber: number;
}

export function emptyPlayAggregates(): PlayAggregates {
  return { bankedPlayMs: 0, bankedDaysPlayed: 0, lastBankedDayNumber: 0 };
}

/**
 * Trim sessions older than `keepDays` (by start time) once the array exceeds
 * `keepMax`, banking their totals first. The open tail session is never
 * trimmed. Pure; idempotent when nothing qualifies.
 */
export function trimPlayHistory(
  history: readonly PlaySession[],
  aggregates: PlayAggregates,
  nowUtc: number,
  keepDays: number,
  keepMax: number,
): { history: readonly PlaySession[]; aggregates: PlayAggregates } {
  if (history.length <= keepMax) return { history, aggregates };
  const cutoffUtc = nowUtc - keepDays * DAY_MS;
  // Sessions are appended in time order: find the first one to keep.
  let firstKept = 0;
  while (
    firstKept < history.length - 1 && // never trim the tail (it may be open)
    history[firstKept]!.startedUtc < cutoffUtc &&
    history.length - firstKept > keepMax
  ) {
    firstKept++;
  }
  if (firstKept === 0) return { history, aggregates };
  const trimmed = history.slice(0, firstKept);
  const kept = history.slice(firstKept);
  const bankedPlayMs =
    aggregates.bankedPlayMs + trimmed.reduce((sum, s) => sum + (s.endedUtc - s.startedUtc), 0);
  const newDays = new Set(
    trimmed.map((s) => s.dayNumber).filter((d) => d > aggregates.lastBankedDayNumber),
  );
  const lastBankedDayNumber = Math.max(
    aggregates.lastBankedDayNumber,
    ...trimmed.map((s) => s.dayNumber),
  );
  return {
    history: kept,
    aggregates: {
      bankedPlayMs,
      bankedDaysPlayed: aggregates.bankedDaysPlayed + newDays.size,
      lastBankedDayNumber,
    },
  };
}

/** Distinct game-days across the banked past and the retained window. */
export function daysPlayedTotal(
  history: readonly PlaySession[],
  aggregates: PlayAggregates | undefined,
): number {
  const agg = aggregates ?? emptyPlayAggregates();
  const retainedNew = new Set(
    history.map((s) => s.dayNumber).filter((d) => d > agg.lastBankedDayNumber),
  );
  return agg.bankedDaysPlayed + retainedNew.size;
}

/** Total recorded play including banked sessions, in whole minutes. */
export function totalMinutesWithBanked(
  history: readonly PlaySession[],
  aggregates: PlayAggregates | undefined,
): number {
  const bankedMs = aggregates?.bankedPlayMs ?? 0;
  const retainedMs = history.reduce((sum, s) => sum + (s.endedUtc - s.startedUtc), 0);
  return Math.floor((bankedMs + retainedMs) / 60_000);
}
