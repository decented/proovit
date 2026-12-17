/**
 * Play history tests — elapsed time recorded honestly for an adult to read
 * back. No timer is ever shown, and nothing here is a target.
 */

import { describe, expect, it } from 'vitest';

import {
  closePlaySession,
  daysPlayed,
  minutesInLastDays,
  openPlaySession,
  sessionsInLastDays,
  totalMinutes,
  type PlaySession,
} from '@core/session/playHistory';

const MIN = 60_000;
const CAP_MS = 90 * MIN;

describe('play history', () => {
  it('starts empty', () => {
    expect(totalMinutes([])).toBe(0);
    expect(daysPlayed([])).toBe(0);
  });

  it('opens and closes a session', () => {
    let history: readonly PlaySession[] = openPlaySession([], 1_000, 3);
    history = closePlaySession(history, 1_000 + 20 * MIN, CAP_MS);
    expect(totalMinutes(history)).toBe(20);
  });

  it('sums several sessions', () => {
    let history = openPlaySession([], 0, 1);
    history = closePlaySession(history, 10 * MIN, CAP_MS);
    history = openPlaySession(history, 100 * MIN, 2);
    history = closePlaySession(history, 115 * MIN, CAP_MS);
    expect(totalMinutes(history)).toBe(25);
  });

  // A tab left open overnight is not five hours of play, and reporting it as
  // such would mislead a parent about their own child.
  it('caps a session that was left open', () => {
    let history = openPlaySession([], 0, 1);
    history = closePlaySession(history, 8 * 60 * MIN, CAP_MS);
    expect(totalMinutes(history)).toBe(90);
  });

  // A clock that ran backwards (or a caller passing a stale endedUtc) must
  // never produce a negative session length.
  it('clamps a negative elapsed time to zero minutes', () => {
    let history = openPlaySession([], 10 * MIN, 1);
    history = closePlaySession(history, 5 * MIN, CAP_MS); // endedUtc before startedUtc
    expect(totalMinutes(history)).toBe(0);
    expect(history[0]!.endedUtc).toBe(history[0]!.startedUtc);
  });

  it('ignores a close with no session open', () => {
    const history = closePlaySession([], 5 * MIN, CAP_MS);
    expect(history).toEqual([]);
  });

  it('closes a dangling session when a new one opens', () => {
    let history = openPlaySession([], 0, 1);
    history = openPlaySession(history, 30 * MIN, 2);
    expect(history.length).toBe(2);
    expect(history[0]!.endedUtc).toBeGreaterThan(0);
  });

  it('counts distinct game-days played, not sessions', () => {
    let history = openPlaySession([], 0, 1);
    history = closePlaySession(history, 10 * MIN, CAP_MS);
    history = openPlaySession(history, 20 * MIN, 1);
    history = closePlaySession(history, 30 * MIN, CAP_MS);
    history = openPlaySession(history, 40 * MIN, 2);
    history = closePlaySession(history, 50 * MIN, CAP_MS);
    expect(daysPlayed(history)).toBe(2);
  });

  it('reports minutes within a recent window', () => {
    const DAY = 24 * 60 * MIN;
    let history = openPlaySession([], 0, 1);
    history = closePlaySession(history, 30 * MIN, CAP_MS);
    history = openPlaySession(history, 10 * DAY, 2);
    history = closePlaySession(history, 10 * DAY + 15 * MIN, CAP_MS);
    expect(minutesInLastDays(history, 7, 10 * DAY + 20 * MIN)).toBe(15);
  });

  it('never mutates the history it is given', () => {
    const history = openPlaySession([], 0, 1);
    const snapshot = JSON.stringify(history);
    closePlaySession(history, 10 * MIN, CAP_MS);
    expect(JSON.stringify(history)).toBe(snapshot);
  });

  it('counts visits within a recent window, excluding older sessions', () => {
    const DAY = 24 * 60 * MIN;
    let history = openPlaySession([], 0, 1);
    history = closePlaySession(history, 30 * MIN, CAP_MS);
    history = openPlaySession(history, 10 * DAY, 2);
    history = closePlaySession(history, 10 * DAY + 15 * MIN, CAP_MS);
    history = openPlaySession(history, 11 * DAY, 3);
    history = closePlaySession(history, 11 * DAY + 5 * MIN, CAP_MS);
    expect(sessionsInLastDays(history, 7, 11 * DAY + 20 * MIN)).toBe(2);
    expect(sessionsInLastDays([], 7, 11 * DAY)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Bounded history (gap G-12): trimming banks, figures never change
// ---------------------------------------------------------------------------

import {
  daysPlayedTotal,
  emptyPlayAggregates,
  totalMinutesWithBanked,
  trimPlayHistory,
} from '@core/session/playHistory';

describe('bounded history (G-12)', () => {
  const DAY = 24 * 60 * MIN;

  function longHistory(days: number): ReturnType<typeof openPlaySession> {
    let history = [] as ReturnType<typeof openPlaySession>;
    for (let d = 1; d <= days; d++) {
      history = openPlaySession(history, d * DAY, d);
      history = closePlaySession(history, d * DAY + 20 * MIN, CAP_MS);
    }
    return history;
  }

  it('leaves a short history exactly alone', () => {
    const history = longHistory(5);
    const out = trimPlayHistory(history, emptyPlayAggregates(), 6 * DAY, 60, 400);
    expect(out.history).toBe(history);
  });

  it('trims a long history and banks what it removed', () => {
    const history = longHistory(120);
    const now = 121 * DAY;
    const out = trimPlayHistory(history, emptyPlayAggregates(), now, 60, 30);
    expect(out.history.length).toBeLessThan(history.length);
    expect(out.aggregates.bankedDaysPlayed).toBeGreaterThan(0);
    // THE invariant: no figure a grown-up reads changes when old sessions go.
    expect(daysPlayedTotal(out.history, out.aggregates)).toBe(daysPlayed(history));
    expect(totalMinutesWithBanked(out.history, out.aggregates)).toBe(
      totalMinutesWithBanked(history, emptyPlayAggregates()),
    );
    // The recent window a parent actually reads is untouched.
    expect(minutesInLastDays(out.history, 7, now)).toBe(minutesInLastDays(history, 7, now));
  });

  it('is stable across repeated trims (idempotent once inside bounds)', () => {
    const history = longHistory(120);
    const now = 121 * DAY;
    const once = trimPlayHistory(history, emptyPlayAggregates(), now, 60, 30);
    const twice = trimPlayHistory(once.history, once.aggregates, now, 60, 30);
    expect(daysPlayedTotal(twice.history, twice.aggregates)).toBe(daysPlayed(history));
    expect(totalMinutesWithBanked(twice.history, twice.aggregates)).toBe(
      totalMinutesWithBanked(history, emptyPlayAggregates()),
    );
  });

  it('never trims the open tail session', () => {
    let history = longHistory(120);
    history = openPlaySession(history, 121 * DAY, 121); // left open
    const out = trimPlayHistory(history, emptyPlayAggregates(), 121 * DAY, 60, 10);
    const tail = out.history[out.history.length - 1]!;
    expect(tail.dayNumber).toBe(121);
    expect(tail.endedUtc).toBe(tail.startedUtc);
  });
});
