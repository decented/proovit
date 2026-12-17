/**
 * The play-out after a stated answer: the scene finishes itself one piece at a
 * time, in the order a child would place or count them. Never in chunks.
 *
 * A long play-out starts at a calm pace and eases down towards a floor, so the
 * first few pieces can be followed one by one and a hundred-odd still finish
 * in a few seconds. No DOM here, so the pacing is testable on its own.
 */

import { feel } from '@tuning/index';

export interface PlayOutPace {
  startMs: number;
  ease: number;
  floorMs: number;
}

/** The pause after piece `step` (0-based): eases from `startMs` down to `floorMs`. */
export function playOutDelayMs(step: number, pace: PlayOutPace = feel.minigamesExt.playOut): number {
  const eased = pace.startMs * Math.pow(pace.ease, Math.max(0, step));
  return Math.max(pace.floorMs, Math.round(eased));
}

/**
 * The pauses for a play-out of `pieces` pieces: one pause after each piece but
 * the last. A steady beat (a counted hop along a track) keeps every pause the
 * same; reduced motion keeps the floor throughout, so the end state arrives
 * as soon as it can while still one piece at a time.
 */
export function playOutDelays(
  pieces: number,
  opts: { steadyMs?: number; reduced?: boolean; pace?: PlayOutPace } = {},
): number[] {
  const pace = opts.pace ?? feel.minigamesExt.playOut;
  return Array.from({ length: Math.max(0, pieces - 1) }, (_, i) =>
    opts.steadyMs !== undefined ? opts.steadyMs : opts.reduced ? pace.floorMs : playOutDelayMs(i, pace),
  );
}
