/**
 * Gate welcome — the one time the value-for-value arrangement is explained
 * to the CHILD, at the moment it first becomes true: their hand on the gate,
 * about to let strangers onto their farm for nothing.
 *
 * Shown once per farm, then never again. It is a talk, not a wall: it is
 * paced one line at a time so it can't wall of text a six-year-old, every
 * line is hold-to-hear, and the only way out is forward — because the very
 * next thing that happens is the gates opening.
 *
 * Voice rules (style guide §3): farm terms first, the game named plainly
 * last, nobody owes anybody anything.
 */

import type { AudioPromptService } from '@core/ports';
import { h, iconLabel, button, overlay } from './dom';

export interface GateWelcomeDeps {
  audio: AudioPromptService;
  /** The child has read it — open the gates for real. */
  onOpen: () => void;
}

export interface GateWelcomeApi {
  el: HTMLElement;
  destroy(): void;
}

const LINES = [
  'gates.welcome.line1',
  'gates.welcome.line2',
  'gates.welcome.line3',
  'gates.welcome.line4',
  'gates.welcome.line5',
] as const;

export function createGateWelcome(deps: GateWelcomeDeps): GateWelcomeApi {
  const parts = overlay({ titleKey: 'gates.welcome.title', audio: deps.audio, wide: true });

  const stack = h('div', 'la-stack');
  parts.body.appendChild(stack);

  const openBtn = button({
    key: 'gates.welcome.action.open',
    kind: 'primary',
    audio: deps.audio,
    onPress: () => deps.onOpen(),
  });

  const nextBtn = button({
    key: 'common.action.continue',
    kind: 'secondary',
    audio: deps.audio,
    onPress: () => revealNext(),
  });

  let shown = 0;

  function revealNext(): void {
    const key = LINES[shown];
    if (!key) return;
    shown += 1;
    const line = iconLabel({ key, audio: deps.audio, tag: 'p' });
    stack.appendChild(line);
    void deps.audio.speak(key);
    if (shown >= LINES.length) {
      // Last line read: the only remaining action is the gates themselves.
      nextBtn.remove();
      parts.body.appendChild(openBtn);
      openBtn.focus();
    } else {
      nextBtn.focus();
    }
  }

  parts.body.appendChild(nextBtn);
  revealNext();

  return {
    el: parts.root,
    destroy() {
      parts.root.remove();
    },
  };
}
