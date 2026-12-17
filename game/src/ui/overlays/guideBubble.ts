/**
 * Pip's speech bubble.
 *
 * DOM, not a texture in the scene — deliberately. Style guide §7 requires
 * keyboard operability, 4.5:1 contrast, an icon with every label and
 * hold-to-hear on anything a child must read; a canvas-rendered bubble in the
 * Three.js scene would fail all four. So the bubble is an ordinary panel,
 * positioned from Pip's projected world position the same way the HUD's
 * contextual button is anchored.
 *
 * One line at a time (never a wall of text at a six-year-old), and the way
 * out is present in every beat — refusal is fine (style guide §3.6).
 */

import type { AudioPromptService } from '@core/ports';
import type { StringKey } from '@core/types';
import type { Vec2 } from '@world/contract';
import { h, clear, iconLabel, button } from './dom';
import { injectUiStyles } from './styles';

export interface GuideBubbleDeps {
  audio: AudioPromptService;
  /** The child has declined the tour. Always available, in every beat. */
  onSkip: () => void;
}

export interface GuideBubbleShowOptions {
  /** Every line has been read. */
  onDone: () => void;
  /** Hide the skip control (used when re-asking after the tour is over). */
  hideSkip?: boolean;
  /**
   * Beat-specific label for the "Go on" control (spec §4.5: beat 1 presents
   * a real choice — "Show me round" — not the generic label). Every other
   * beat omits this and gets "Go on".
   */
  nextKey?: StringKey;
  /** Beat-specific label for the "I can manage" control — see `nextKey`. */
  skipKey?: StringKey;
}

export interface GuideBubbleApi {
  el: HTMLElement;
  show(lines: readonly StringKey[], opts: GuideBubbleShowOptions): void;
  /** Screen-space anchor from `world.getAnchorFor('guide')`; null docks an active message on screen. */
  setAnchor(anchor: Vec2 | null): void;
  hide(): void;
  /**
   * True while a beat's lines are actually up. The world anchor tracker
   * runs every frame regardless of whether she is mid-beat, so callers that
   * also drive a screen-space control near her (the HUD's contextual
   * button) need this to avoid painting on top of her own controls.
   */
  isShowing(): boolean;
  destroy(): void;
}

export function createGuideBubble(deps: GuideBubbleDeps): GuideBubbleApi {
  injectUiStyles();
  const el = h('div', 'la-guide-bubble la-ui');
  el.hidden = true;
  // Announced to assistive tech as it fills, without stealing focus.
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');

  const stack = h('div', 'la-stack la-guide-bubble__lines');
  const controls = h('div', 'la-row la-guide-bubble__controls');
  el.append(stack, controls);

  let lines: readonly StringKey[] = [];
  let shown = 0;
  let onDone: () => void = () => undefined;
  // Tracks whether there is content to show, independent of the anchor.
  // Without this, a caller that repositions the bubble every animation
  // frame (the world anchor tracker, since Pip is a permanent fixture and
  // is on-screen far more often than she is actually speaking) would force
  // `el.hidden = false` back open on the very next frame after every
  // `hide()` — the same trap `hud.setInteractionAnchor` avoids by checking
  // `currentInteraction` before it unhides the contextual button.
  let visible = false;
  // Rebuilt each `show()` — the label can vary per beat (nextKey/skipKey),
  // so these are the CURRENT beat's controls, not fixed at construction.
  let nextBtn: HTMLButtonElement;
  let skipBtn: HTMLButtonElement;

  function revealNext(): void {
    if (shown >= lines.length) {
      onDone();
      return;
    }
    const key = lines[shown]!;
    shown += 1;
    const line = iconLabel({ key, audio: deps.audio, tag: 'p' });
    line.setAttribute('data-guide-line', '');
    stack.appendChild(line);
    void deps.audio.speak(key);
    nextBtn.focus({ preventScroll: true });
  }

  return {
    el,

    show(nextLines, opts) {
      lines = nextLines;
      shown = 0;
      onDone = opts.onDone;
      visible = true;
      clear(stack);
      clear(controls);

      nextBtn = button({
        key: opts.nextKey ?? 'onboarding.action.next',
        kind: 'primary',
        audio: deps.audio,
        onPress: () => revealNext(),
      });
      nextBtn.setAttribute('data-guide-next', '');
      controls.appendChild(nextBtn);

      if (!opts.hideSkip) {
        skipBtn = button({
          key: opts.skipKey ?? 'onboarding.action.skip',
          kind: 'quiet',
          audio: deps.audio,
          onPress: () => deps.onSkip(),
        });
        skipBtn.setAttribute('data-guide-skip', '');
        controls.appendChild(skipBtn);
      }

      el.hidden = false;
      revealNext();
    },

    setAnchor(anchor) {
      if (!visible) return;
      if (anchor) {
        el.style.setProperty('--guide-x', Math.round(anchor.x) + 'px');
        el.style.setProperty('--guide-y', Math.round(anchor.y) + 'px');
      } else {
        el.style.removeProperty('--guide-x');
        el.style.removeProperty('--guide-y');
      }
    },

    hide() {
      visible = false;
      el.hidden = true;
      deps.audio.cancel();
    },

    isShowing() {
      return visible;
    },

    destroy() {
      deps.audio.cancel();
      el.remove();
    },
  };
}
