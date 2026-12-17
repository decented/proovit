/**
 * Random-search detection (brief D8): >= `count` rejected placements within
 * `windowMs` flags the trial as random search. Headless and clock-free —
 * callers pass monotonic timestamps in (the shell uses the host clock; tests
 * pass literals). Once flagged, the flag is sticky for the trial: acceptance
 * pauses and the child is asked for a prediction before continuing (the view
 * handles that pause; this detector only decides).
 */

export interface RandomSearchDetector {
  /** Record one rejected placement; returns true when the flag is (now) set. */
  recordRejection(atMonotonicMs: number): boolean;
  readonly flagged: boolean;
  reset(): void;
}

export function createRandomSearchDetector(
  count: number,
  windowMs: number,
): RandomSearchDetector {
  let stamps: number[] = [];
  let flagged = false;
  return {
    recordRejection(atMonotonicMs: number): boolean {
      stamps.push(atMonotonicMs);
      stamps = stamps.filter((t) => atMonotonicMs - t <= windowMs);
      if (stamps.length >= count) flagged = true;
      return flagged;
    },
    get flagged() {
      return flagged;
    },
    reset() {
      stamps = [];
      flagged = false;
    },
  };
}
