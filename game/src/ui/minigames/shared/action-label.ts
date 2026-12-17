/**
 * A standing label over the thing that finishes a chore.
 *
 * In-world chores commit through a world action — pull the cart lever, ring the
 * feed bell, shut the tray — and never through a submit button. That is the
 * right idea and it failed in practice for a plain reason: a 30px lever at the
 * side of a bench does not say "this is how you finish", so children filled
 * every crate and then had nowhere to go.
 *
 * The label is an AFFORDANCE, not feedback. Its wording never changes with the
 * state of the arrangement, so it cannot leak whether the answer is right — it
 * only ever says what the control does. Pressing is still done on the prop
 * itself (the canvas owns all pointing); this is a caption for it, hold-to-hear
 * like every other label.
 */

import type { StringKey } from '@core/types';
import type { MinigameHost } from '../contract';
import { iconLabel } from './icon-label';

export interface ActionLabelDeps {
  host: MinigameHost;
  /** Where the label mounts — the shell's scene layer. */
  root: HTMLElement;
  /** Viewport rect of the prop, or null while it has none. */
  rectOf(): { x: number; y: number; w: number; h: number } | null;
  labelKey: StringKey;
}

export interface ActionLabel {
  refresh(): void;
  destroy(): void;
}

export function mountActionLabel(deps: ActionLabelDeps): ActionLabel {
  const el = document.createElement('div');
  el.className = 'mg-action-label';
  el.dataset.mgActionLabel = '1';
  el.setAttribute('aria-hidden', 'true'); // the prop's focus proxy carries the name
  el.appendChild(iconLabel(deps.host, deps.labelKey));
  deps.root.appendChild(el);

  let lastX = NaN;
  let lastY = NaN;
  let lastBelow: boolean | null = null;

  /** Clear of the chore's own bottom bar (hint / undo). */
  const BOTTOM_BAR_PX = 96;
  const LABEL_PX = 52;

  function refresh(): void {
    const r = deps.rectOf();
    if (!r) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    // Below the prop when there is room, above it otherwise. Always above meant
    // the tray lid's label sat over the bottom row of the tray — covering the
    // very places the child is aiming at, which is the thing this label exists
    // to stop happening.
    const below = r.y + r.h + LABEL_PX < window.innerHeight - BOTTOM_BAR_PX;
    const x = Math.round(r.x + r.w / 2);
    const y = Math.round(below ? r.y + r.h : r.y);
    if (x === lastX && y === lastY && below === lastBelow) return;
    lastX = x;
    lastY = y;
    lastBelow = below;
    el.classList.toggle('mg-action-label--below', below);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }

  // The room re-frames itself whenever the screen shape changes, which moves
  // every prop, and it does so a frame or two after the resize event. Tracking
  // per frame (writing only on a real change) is simpler than guessing when
  // that settles, and it is one projection of one small object.
  let raf: number | null = null;
  const tick = (): void => {
    refresh();
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return {
    refresh,
    destroy() {
      if (raf !== null) cancelAnimationFrame(raf);
      raf = null;
      el.remove();
    },
  };
}
