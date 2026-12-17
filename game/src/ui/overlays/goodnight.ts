/**
 * The goodnight card (N-78): the farm has gone to sleep after the playtime
 * the grown-ups chose. Calm and final for today — the sign's paper and
 * wooden frame (N-76), one barn-red action that walks back to the gate, and
 * an optional small line telling grown-ups where the length is set. No exit
 * cross, no "come back for…", no reward and no countdown: nothing here can
 * be read as a timer (ethics guard: visibleTimers, guiltOrUrgencyDialogue).
 */

import type { AudioPromptService } from '@core/ports';
import { button, iconLabel, overlay } from './dom';

export interface GoodnightDeps {
  audio: AudioPromptService;
  /** Back to the front door through the ordinary leave path. */
  onHome: () => void;
}

export interface GoodnightApi {
  el: HTMLElement;
  destroy(): void;
}

export function createGoodnight(deps: GoodnightDeps): GoodnightApi {
  const parts = overlay({ titleKey: 'evening.night.title', audio: deps.audio });
  parts.root.classList.add('la-goodnight');
  parts.body.append(iconLabel({ key: 'evening.night.body', audio: deps.audio, tag: 'p' }));
  parts.body.append(
    button({
      key: 'evening.night.action.home',
      kind: 'primary',
      audio: deps.audio,
      onPress: () => {
        if (parts.root.inert) return;
        parts.root.inert = true;
        deps.onHome();
      },
    }),
  );
  parts.body.append(
    iconLabel({ key: 'evening.night.grownups', audio: deps.audio, tag: 'p', className: 'la-quiet-line' }),
  );
  return {
    el: parts.root,
    destroy() {
      parts.root.remove();
    },
  };
}
