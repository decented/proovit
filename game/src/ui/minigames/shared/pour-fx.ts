/**
 * pour-fx — the cosmetic half of "fill it up".
 *
 * The water-scene view owns the logical level; everything here only dresses a
 * change that has already happened. Three small pieces:
 *
 *  - `createSloshDriver`: a damped surface wobble (or a squash / a spring for
 *    heaps) driven by a few overlapping impulses. Continuous under rapid taps
 *    (impulses add), hard-bounded in time (each ends by itself), and it stops
 *    asking for frames the moment nothing is left, leaving no transform.
 *  - `createCueGate`: lets at most one cue through per `minGapMs`.
 *  - `pourCss`: the keyframes and classes for the item swinging in, the
 *    stream, the falling pellets.
 *
 * Reduced motion and the neutral rung never call any of this.
 */

import { feel } from '@tuning/index';

/** How far below the fill's own bottom the water mass extends (px), so a tilt never shows a gap. */
export const MASS_BELOW_PX = 60;

export type ImpulseKind = 'tilt' | 'squash' | 'spring';

interface Impulse {
  t0: number;
  kind: ImpulseKind;
  amp: number;
}

export interface SloshDriver {
  /** Add an impulse starting `delayMs` from now. Signed amplitude for tilt (degrees). */
  kick(kind: ImpulseKind, amp: number, delayMs?: number): void;
  /** Drop everything and leave no transform. */
  clear(): void;
  /** True while any impulse is still pending or running. */
  active(): boolean;
}

const now = (): number =>
  typeof performance !== 'undefined' ? performance.now() : Date.now();

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function createSloshDriver(target: HTMLElement): SloshDriver {
  const f = feel.pour;
  let impulses: Impulse[] = [];
  let frame: number | null = null;
  let frameIsTimeout = false;

  const durationOf = (k: ImpulseKind): number => (k === 'squash' ? f.squashMs : f.sloshMs);

  function evaluate(t: number): { rot: number; scale: number } {
    let rot = 0;
    let scale = 1;
    for (const im of impulses) {
      const u = t - im.t0;
      if (u < 0) continue;
      const dur = durationOf(im.kind);
      if (u >= dur) continue;
      const s = u / 1000;
      if (im.kind === 'squash') {
        scale -= im.amp * Math.sin((Math.PI * u) / dur);
      } else {
        const taper = 1 - smoothstep(dur * 0.75, dur, u);
        const decay = im.kind === 'tilt' ? f.sloshDecayPerS : f.springDecayPerS;
        const hz = im.kind === 'tilt' ? f.sloshHz : f.springHz;
        const wave = Math.exp(-decay * s) * Math.sin(2 * Math.PI * hz * s) * taper;
        if (im.kind === 'tilt') rot -= im.amp * wave;
        else scale += im.amp * wave;
      }
    }
    rot = Math.max(-f.sloshMaxDeg, Math.min(f.sloshMaxDeg, rot));
    scale = Math.max(0.9, Math.min(1.1, scale));
    return { rot, scale };
  }

  function apply(t: number): void {
    const { rot, scale } = evaluate(t);
    const parts: string[] = [];
    if (Math.abs(rot) > 0.001) parts.push(`rotate(${rot.toFixed(3)}deg)`);
    if (Math.abs(scale - 1) > 0.0005) parts.push(`scaleY(${scale.toFixed(4)})`);
    target.style.transform = parts.join(' ');
  }

  function cancelFrame(): void {
    if (frame === null) return;
    if (frameIsTimeout) clearTimeout(frame);
    else if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    frame = null;
  }

  function schedule(): void {
    if (frame !== null) return;
    const run = (): void => {
      frame = null;
      const t = now();
      impulses = impulses.filter((im) => t - im.t0 < durationOf(im.kind));
      if (impulses.length === 0) {
        target.style.transform = '';
        return;
      }
      apply(t);
      schedule();
    };
    if (typeof requestAnimationFrame === 'function') {
      frameIsTimeout = false;
      frame = requestAnimationFrame(run);
    } else {
      frameIsTimeout = true;
      frame = setTimeout(run, 16) as unknown as number;
    }
  }

  return {
    kick(kind, amp, delayMs = 0) {
      impulses.push({ t0: now() + delayMs, kind, amp });
      schedule();
    },
    clear() {
      impulses = [];
      cancelFrame();
      target.style.transform = '';
    },
    active: () => impulses.length > 0,
  };
}

/** Lets one cue through per `minGapMs`; the rest are swallowed. */
export function createCueGate(minGapMs: number): () => boolean {
  let last = -Infinity;
  return () => {
    const t = now();
    if (t - last < minGapMs) return false;
    last = t;
    return true;
  };
}

/** The keyframes and classes for the pouring actors. Needs no palette: the art is its own colour. */
export function pourCss(): string {
  const f = feel.pour;
  const p = feel.palette;
  const g = f.gestureMs;
  return `
.water-vessel { position: relative; display: flex; }
.pour-layer { position: absolute; inset: 0; pointer-events: none; z-index: 6; overflow: visible; }
.pour-actor {
  position: absolute; width: 0; height: 0;
  animation-duration: ${g}ms; animation-fill-mode: both; animation-timing-function: ease-in-out;
}
.pour-clip { position: absolute; overflow: hidden; }
.pour-art { position: absolute; }
.pour-art svg { display: block; }
.pour-actor--tip { animation-name: pour-tip; }
.pour-actor--dip { animation-name: pour-dip; }
.pour-actor--drop { animation-name: pour-drop; animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.5); }
.pour-actor--lift { animation-name: pour-lift; }
@keyframes pour-tip {
  0% { opacity: 0; transform: translate(36px, -24px) rotate(16deg); }
  18% { opacity: 1; transform: translate(0, 0) rotate(-6deg); }
  36%, 64% { opacity: 1; transform: rotate(var(--tilt, ${f.tiltDeg}deg)); }
  100% { opacity: 0; transform: translate(36px, -24px) rotate(12deg); }
}
@keyframes pour-dip {
  0% { opacity: 0; transform: translate(26px, -64px) rotate(12deg); }
  20% { opacity: 1; transform: translate(0, -30px) rotate(0deg); }
  44% { opacity: 1; transform: translate(0, 26px) rotate(0deg); }
  66% { opacity: 1; transform: translate(0, -30px) rotate(-6deg); }
  100% { opacity: 0; transform: translate(-10px, -84px) rotate(-14deg); }
}
@keyframes pour-drop {
  0% { opacity: 0; transform: translateY(0) rotate(14deg); }
  10% { opacity: 1; }
  62% { opacity: 1; transform: translateY(var(--fall, 80px)) rotate(0deg); }
  80% { opacity: 0; transform: translateY(calc(var(--fall, 80px) + 6px)) scale(0.9); }
  100% { opacity: 0; }
}
/* The egg that is set in IS the new egg in the basket (never a second picture). */
.water-egg--in { animation: egg-lower ${Math.round(g * 0.75)}ms cubic-bezier(0.2, 0.6, 0.3, 1) both; }
@keyframes egg-lower {
  0% { opacity: 0; transform: translateY(calc(var(--drop, 80px) * -1)); }
  12% { opacity: 1; }
  100% { opacity: 1; transform: translateY(0); }
}
@keyframes pour-lift {
  0% { opacity: 0; transform: translateY(6px); }
  20% { opacity: 1; transform: translateY(-6px); }
  100% { opacity: 0; transform: translateY(-74px) rotate(8deg); }
}
.pour-stream { position: absolute; overflow: visible; }
.pour-stream path {
  fill: none; stroke-linecap: round; stroke-dasharray: 1; stroke-dashoffset: 1;
  animation: pour-stream ${g}ms linear both;
}
.pour-stream .pour-stream-core { stroke: ${p.waterLight}; }
.pour-stream .pour-stream-body { stroke: ${p.water}; }
@keyframes pour-stream {
  0%, 27% { opacity: 0; stroke-dashoffset: 1; }
  28% { opacity: 1; stroke-dashoffset: 1; }
  46% { stroke-dashoffset: 0; }
  66% { stroke-dashoffset: 0; }
  86% { opacity: 1; stroke-dashoffset: -1; }
  100% { opacity: 0; stroke-dashoffset: -1; }
}
.pour-bit {
  position: absolute; opacity: 0;
  animation: pour-bit ${f.bitFallMs}ms cubic-bezier(0.45, 0, 0.9, 0.6) both;
}
.pour-bit svg { display: block; }
.pour-bit--pellet { width: ${f.bitPx}px; height: ${Math.round(f.bitPx * 0.7)}px; border-radius: 50%; background: ${p.feedPellet}; box-shadow: inset -1px -1px 0 ${p.feedPelletDark}; }
.pour-bit--kernel { width: ${f.bitPx}px; height: ${Math.round(f.bitPx * 0.5)}px; border-radius: 50%; background: ${p.grain}; box-shadow: inset -1px -1px 0 ${p.grainDark}; }
@keyframes pour-bit {
  0% { opacity: 0; transform: translate(0, 0) rotate(0deg); }
  10% { opacity: 1; }
  92% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--dx, -12px), var(--fall, 80px)) rotate(var(--rot, 90deg)); }
}
`;
}
