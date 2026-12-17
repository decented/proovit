/**
 * hop-fx — one small helper for "this thing went from there to here".
 *
 * Purely cosmetic. The caller moves the element in the DOM and updates its
 * logical state FIRST (rapid presses are safe, nothing waits on motion); then
 * calls `hopFrom` with where the element used to be. The element is drawn from
 * its old box, hops in an arc to its new one and lands with a small squash.
 *
 *  - Web Animations API on the element's own transform; nothing is written to
 *    `style`, so an ended, cancelled or interrupted hop leaves no transform.
 *  - Interruptible: a new hop on the same element takes over from where the
 *    old one had got to (the caller measures `from` before moving it).
 *  - At most `MAX_HOP_MS`. Reduced motion, or no `animate`, does nothing.
 *
 * `cueForKind` picks the landing sound by what the item is made of, the same
 * voices the 3D stage uses; `createHopCues` lets at most one through per
 * `CUE_GAP_MS`.
 */

import { feel } from '@tuning/index';
import type { MinigameHost } from '../contract';

export const MAX_HOP_MS = feel.hop.maxMs;
export const CUE_GAP_MS = feel.hop.cueGapMs;

const running = new WeakMap<Element, Animation>();

export interface HopOptions {
  /** Reduced motion: do nothing at all. */
  reduced: boolean;
  /** Length of the whole hop, capped at `MAX_HOP_MS`. */
  durationMs?: number;
  /** How high the arc peaks above the straight line, in px. */
  arcPx?: number;
  /** A landing squash. Default true. */
  squash?: boolean;
}

/**
 * Animates `el` (already in its new place) from the box it had. Returns the
 * animation, or null when nothing was started.
 */
export function hopFrom(el: HTMLElement, from: DOMRect, opts: HopOptions): Animation | null {
  cancelHop(el);
  if (opts.reduced || typeof el.animate !== 'function') return null;
  const to = el.getBoundingClientRect();
  if (to.width === 0 && to.height === 0) return null;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const f = feel.hop;
  const s0 = to.width > 0 ? Math.min(1.4, Math.max(0.6, from.width / to.width)) : 1;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return null;
  const dist = Math.hypot(dx, dy);
  const arc = opts.arcPx ?? Math.min(f.arcMaxPx, f.arcBasePx + dist * f.arcPerPx);
  const dur = Math.min(f.maxMs, Math.max(f.minMs, opts.durationMs ?? f.defaultMs));
  const squash = opts.squash !== false;
  const at = (k: number, scale: number): string =>
    `translate(${(dx * (1 - k)).toFixed(1)}px, ${(dy * (1 - k) - Math.sin(Math.PI * k) * arc).toFixed(1)}px) scale(${scale.toFixed(3)})`;
  const frames: Keyframe[] = [
    { offset: 0, transform: at(0, s0), easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)', zIndex: '30' },
    { offset: 0.5, transform: at(0.5, (s0 + 1) / 2), easing: 'cubic-bezier(0.6, 0, 0.9, 0.6)', zIndex: '30' },
    { offset: 0.82, transform: 'translate(0, 0) scale(1)', easing: 'ease-out', zIndex: '30' },
  ];
  if (squash) {
    frames.push({ offset: 0.92, transform: `translate(0, 0) scale(${f.squashX}, ${f.squashY})`, easing: 'ease-in-out', zIndex: '30' });
  }
  frames.push({ offset: 1, transform: 'translate(0, 0) scale(1)', zIndex: '30' });
  const anim = el.animate(frames, { duration: dur, fill: 'none' });
  running.set(el, anim);
  // A piece in the air is not a target: a second tap at the place it left
  // reaches whatever is there now, not the piece still flying.
  el.style.pointerEvents = 'none';
  const done = (): void => {
    if (running.get(el) === anim) {
      running.delete(el);
      el.style.pointerEvents = '';
    }
  };
  anim.onfinish = done;
  anim.oncancel = done;
  return anim;
}

/** Stops a hop in flight; the element is simply where it is. */
export function cancelHop(el: Element): void {
  const a = running.get(el);
  if (!a) return;
  running.delete(el);
  (el as HTMLElement).style.pointerEvents = '';
  try {
    a.cancel();
  } catch {
    /* already gone */
  }
}

/** True while `el` still has a hop pending or running. */
export function isHopping(el: Element): boolean {
  return running.has(el);
}

/** The cue an item makes when it is set down, by what it is made of. */
export function cueForKind(kind: string | undefined): string {
  switch (kind) {
    case 'carrot-piece':
      return 'stage.place.root';
    case 'egg':
      return 'stage.place.shell';
    case 'water-scoop':
    case 'jug':
      return 'stage.place.water';
    case 'scoop':
      return 'stage.place.metal';
    case 'grain-handful':
    case 'straw-bundle':
    case 'bedding-bale':
    case 'bale':
      return 'stage.place.soft';
    default:
      return 'stage.place';
  }
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export interface HopCues {
  /** An item set down (in a vessel, a basket, a cell). */
  land(kind?: string): void;
  /** An item lifted back out. */
  lift(): void;
  /** A named cue (`mg.deal`, `mg.tray`), through the same gate. */
  named(id: string): void;
}

/** Sounds for the hops, at most one per `CUE_GAP_MS`. */
export function createHopCues(host: Pick<MinigameHost, 'cues'>): HopCues {
  let last = -Infinity;
  const play = (id: string): void => {
    const t = now();
    if (t - last < CUE_GAP_MS) return;
    last = t;
    host.cues.animal(id);
  };
  return {
    land: (kind) => play(cueForKind(kind)),
    lift: () => play('stage.pickup'),
    named: (id) => play(id),
  };
}
