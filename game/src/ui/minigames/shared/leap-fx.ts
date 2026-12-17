/**
 * leap-fx — small cosmetic motions for the flat jobs: a hop along an arc that
 * lands with a squash, a swing that damps to still, a ripple ring, and a beam
 * that settles with a little overshoot.
 *
 * Built like pour-fx: it only dresses a change that has already happened.
 * Logical state is never waiting on it. Every motion
 *  - is interruptible (a new motion on the same element cancels the last),
 *  - is bounded (`MAX_MS`, plus one guard timer that cancels it regardless),
 *  - ends on the element's own resting style (no fill, no inline transform),
 *  - leaves nothing behind once it ends or `clear()` is called.
 * Where `Element.animate` does not exist (old engines, jsdom) nothing is
 * created and `play` says so.
 */

/** No single motion runs longer than this. */
export const MAX_MS = 480;

export interface LeapFx {
  /** Run `frames` on `el`. False when no motion could be made (so the caller keeps its plain end state). */
  play(el: Element, frames: Keyframe[], ms: number, opts?: { easing?: string; delay?: number; onDone?: () => void }): boolean;
  /** Cancel everything and leave no transform. */
  clear(): void;
  /** Motions still running or guarded by a timer. */
  active(): number;
}

interface Running {
  anim: Animation;
  timer: ReturnType<typeof setTimeout>;
  onDone?: () => void;
}

export function createLeapFx(): LeapFx {
  const running = new Map<Element, Running>();

  /** Cancel what runs on `el` and tidy up after it (a ring removes itself), however it ended. */
  function stop(el: Element): void {
    const r = running.get(el);
    if (!r) return;
    running.delete(el);
    clearTimeout(r.timer);
    try {
      r.anim.cancel();
    } catch {
      /* already gone */
    }
    r.onDone?.();
  }

  return {
    play(el, frames, ms, opts = {}) {
      const animate = (el as HTMLElement).animate;
      if (typeof animate !== 'function') return false;
      stop(el);
      const dur = Math.min(MAX_MS, Math.max(1, Math.round(ms)));
      let anim: Animation;
      try {
        anim = animate.call(el, frames, { duration: dur, delay: opts.delay ?? 0, easing: opts.easing ?? 'linear', fill: 'none' });
      } catch {
        return false;
      }
      const done = (): void => {
        if (running.get(el)?.anim === anim) stop(el);
      };
      const timer = setTimeout(done, dur + (opts.delay ?? 0) + 40);
      running.set(el, { anim, timer, onDone: opts.onDone });
      anim.onfinish = done;
      return true;
    },
    clear() {
      for (const el of [...running.keys()]) stop(el);
    },
    active: () => running.size,
  };
}

const ORIGIN_FOOT = '50% 100%';
const ORIGIN_TOP = '50% 0%';

/**
 * A hop that ends at the element's own place. It starts displaced by (dx, dy),
 * rises on an arc `peak` px above the straight line, comes down and squashes
 * on landing, then rests. `squash` is how much flatter it gets (0 for none).
 */
export function hopFrames(dx: number, dy: number, peak: number, squash = 0.16): Keyframe[] {
  const at = (t: number): string => {
    const x = dx * (1 - t);
    const y = dy * (1 - t) - 4 * peak * t * (1 - t);
    return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  };
  const sx = 1 + squash * 0.9;
  const sy = 1 - squash;
  const frames: Keyframe[] = [];
  const steps = 6;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    frames.push({ offset: t * 0.72, transform: at(t) + ' scale(1, 1)', transformOrigin: ORIGIN_FOOT });
  }
  if (squash > 0) {
    frames.push({ offset: 0.84, transform: `translate(0px, 0px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`, transformOrigin: ORIGIN_FOOT });
    frames.push({ offset: 0.93, transform: `translate(0px, 0px) scale(${(1 - (sx - 1) * 0.3).toFixed(3)}, ${(1 + squash * 0.3).toFixed(3)})`, transformOrigin: ORIGIN_FOOT });
  }
  frames.push({ offset: 1, transform: 'translate(0px, 0px) scale(1, 1)', transformOrigin: ORIGIN_FOOT });
  return frames;
}

/** A straight drop from `height` px above its place, landing with a squash. */
export function dropFrames(height: number, squash = 0.14): Keyframe[] {
  const sx = 1 + squash * 0.9;
  const sy = 1 - squash;
  return [
    { offset: 0, opacity: 0, transform: `translate(0px, ${-height}px) scale(1, 1)`, transformOrigin: ORIGIN_FOOT },
    { offset: 0.12, opacity: 1, transform: `translate(0px, ${(-height * 0.88).toFixed(1)}px) scale(1, 1)`, transformOrigin: ORIGIN_FOOT },
    { offset: 0.66, opacity: 1, transform: 'translate(0px, 0px) scale(1, 1)', transformOrigin: ORIGIN_FOOT, easing: 'ease-out' },
    { offset: 0.8, opacity: 1, transform: `translate(0px, 0px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`, transformOrigin: ORIGIN_FOOT },
    { offset: 1, opacity: 1, transform: 'translate(0px, 0px) scale(1, 1)', transformOrigin: ORIGIN_FOOT },
  ];
}

/** A hanging thing nudged once: swings out, back past centre, and is still. */
export function swingFrames(deg: number): Keyframe[] {
  const r = (d: number): string => `rotate(${d.toFixed(2)}deg)`;
  return [
    { offset: 0, transform: r(0), transformOrigin: ORIGIN_TOP },
    { offset: 0.24, transform: r(deg), transformOrigin: ORIGIN_TOP },
    { offset: 0.52, transform: r(-deg * 0.6), transformOrigin: ORIGIN_TOP },
    { offset: 0.76, transform: r(deg * 0.28), transformOrigin: ORIGIN_TOP },
    { offset: 1, transform: r(0), transformOrigin: ORIGIN_TOP },
  ];
}

/**
 * The beam finding its angle: from `from` to `to` degrees with one small
 * overshoot. `origin` is the pivot. The last frame is exactly the resting angle.
 */
export function settleFrames(from: number, to: number, origin = ORIGIN_TOP, prefix = '', suffix = ''): Keyframe[] {
  const r = (d: number): string => `${prefix}rotate(${d.toFixed(3)}deg)${suffix}`;
  const d = to - from;
  return [
    { offset: 0, transform: r(from), transformOrigin: origin },
    { offset: 0.42, transform: r(to + d * 0.14), transformOrigin: origin },
    { offset: 0.72, transform: r(to - d * 0.05), transformOrigin: origin },
    { offset: 1, transform: r(to), transformOrigin: origin },
  ];
}

/** A ring that grows from a point and fades. */
export function ringFrames(): Keyframe[] {
  return [
    { opacity: 0.85, transform: 'translate(-50%, -50%) scale(0.35)' },
    { opacity: 0, transform: 'translate(-50%, -50%) scale(1.5)' },
  ];
}
