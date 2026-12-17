/**
 * Local IconLabel + button helpers for minigame chrome: icon + short text +
 * hold-to-hear on every action/object label (accessibility brief D8). Strings
 * come from the catalogue only — no literals.
 *
 * TODO(feel): if the accessibility layer ships a canonical <IconLabel>, these
 * helpers can be swapped to delegate; the call sites are stable.
 */

import type { StringKey } from '@core/types';
import { catalogue } from '@content/strings/index';
import type { MinigameHost } from '../contract';
import { iconSvg } from './icons';

export function iconLabel(
  host: MinigameHost,
  key: StringKey,
  slots?: Record<string, string | number>,
): HTMLElement {
  const entry = catalogue[key];
  const wrap = document.createElement('span');
  wrap.className = 'mg-iconlabel';
  // Icon only when the string labels an action/object (has an iconId);
  // captions and equations render text-only.
  if (entry?.iconId) wrap.innerHTML = iconSvg(entry.iconId);
  const label = document.createElement('span');
  label.textContent = host.t(key, slots);
  wrap.appendChild(label);
  host.audio.attachHoldToHear(wrap, key, slots);
  return wrap;
}

export interface ButtonOptions {
  primary?: boolean;
  quiet?: boolean;
  slots?: Record<string, string | number>;
  onPress: () => void;
}

export function mgButton(
  host: MinigameHost,
  key: StringKey,
  opts: ButtonOptions,
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `mg-btn${opts.primary ? ' mg-btn--primary' : ''}${opts.quiet ? ' mg-btn--quiet' : ''}`;
  btn.appendChild(iconLabel(host, key, opts.slots));
  btn.addEventListener('click', () => opts.onPress());
  return btn;
}
