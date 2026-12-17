/**
 * Day-complete overlay — the settled, positive closure moment (motivation
 * brief D11). "Stop and save" and "Stay on the farm" are visually equal
 * choices: same size, same style, no default emphasis, no reward for
 * continuing. There is no "another day" button: a new farm day starts only
 * when the calendar date moves on (N-56).
 */

import type { CurrencyDef, Minor, StringKey } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { h, iconLabel, button, overlay } from './dom';

export interface DayCompleteDeps {
  hutchHint?: StringKey;
  totalMinor: Minor;
  currency: CurrencyDef;
  audio: AudioPromptService;
  onStop: () => void;
  onStay: () => void;
}

export interface DayCompleteApi {
  el: HTMLElement;
  destroy(): void;
}

export function createDayComplete(deps: DayCompleteDeps): DayCompleteApi {
  const parts = overlay({ titleKey: 'day.complete.title', audio: deps.audio });

  parts.body.appendChild(
    iconLabel({
      key: 'day.complete.summary',
      slots: { total: deps.currency.format(deps.totalMinor) },
      audio: deps.audio,
      tag: 'p',
    }),
  );

  if (deps.hutchHint) parts.body.append(iconLabel({ key: deps.hutchHint, audio: deps.audio, tag: 'p' }));
  const row = h('div', 'la-row');
  const choose = (action: () => void) => () => {
    if (parts.root.inert) return;
    parts.root.inert = true;
    action();
  };
  row.append(
    button({ key: 'common.action.stop', kind: 'equal', audio: deps.audio, onPress: choose(deps.onStop) }),
    button({ key: 'day.complete.stay', kind: 'equal', audio: deps.audio, onPress: choose(deps.onStay) }),
  );
  parts.body.appendChild(row);

  // TODO(feel): the "settled" feel (soft evening light, resting animals visible
  // behind the panel) is a presentation decision for the integration pass.

  return {
    el: parts.root,
    destroy() {
      parts.root.remove();
    },
  };
}
