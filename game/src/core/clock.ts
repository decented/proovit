/**
 * Clock implementations. The core only ever sees the Clock interface —
 * injected so tests and replays control time completely.
 */

import type { Clock } from './types';

export function realClock(): Clock {
  return {
    nowUtcMs: () => Date.now(),
    monotonicMs: () => performance.now(),
    localDate: () => localDateIso(Date.now()),
  };
}

/**
 * The local calendar date of an instant, as YYYY-MM-DD, in the device's own
 * timezone. Adapter-side (it reads the timezone): core logic only ever
 * compares the strings it is handed.
 */
export function localDateIso(utcMs: number): string {
  const d = new Date(utcMs);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Test/replay clock — fully scriptable. */
export function fixedClock(startUtcMs: number, startMonotonicMs = 0): Clock & {
  advance(ms: number): void;
} {
  let now = startUtcMs;
  let mono = startMonotonicMs;
  return {
    nowUtcMs: () => now,
    monotonicMs: () => mono,
    localDate: () => localDateIso(now),
    advance(ms: number) {
      now += ms;
      mono += ms;
    },
  };
}

export const DAY_MS = 86_400_000;

/** Local-date stamp (ms at UTC midnight) for distinct-date mastery evidence. */
export function dateStamp(utcMs: number): number {
  return utcMs - (utcMs % DAY_MS);
}
