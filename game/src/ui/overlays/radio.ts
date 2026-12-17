/**
 * The farm radio (N-84): a small dialogue of big station buttons, each with a
 * colour swatch, a name and a line saying what it sounds like, plus Off. It
 * is free, has no timer and asks nothing back: picking a station just plays
 * it, and the dialogue stays open so another can be tried. The music keeps
 * playing behind it, so every press is heard straight away.
 *
 * At sunset the radio turns to Bedtime by itself; a line here says so, and
 * any station can still be picked.
 */

import type { AudioPromptService } from '@core/ports';
import type { RadioChoice } from '@core/types';
import { feel, floors } from '@tuning/index';
import { h, iconLabel, overlay, svgIcon } from './dom';
import { t } from '@content/strings/index';

export interface RadioDeps {
  audio: AudioPromptService;
  /** What is playing now. */
  live: RadioChoice;
  /** The sunset has turned the radio to Bedtime. */
  sunset: boolean;
  onPick: (choice: RadioChoice) => void;
  onClose: () => void;
}

export interface RadioApi {
  el: HTMLElement;
  /** Show another station as playing (sunset, or a pick). */
  setStation(live: RadioChoice, sunset: boolean): void;
  destroy(): void;
}

const STYLE_ID = 'la-radio-styles';

function ensureRadioStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.la-radio .la-overlay__panel { max-width: 640px; }
.la-radio__stations { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 10px; margin: 12px 0 4px; }
.la-radio__station { display: flex; align-items: center; gap: 12px; text-align: left;
  min-height: ${Math.max(floors.minTargetPx, 72)}px; padding: 10px 14px; border-radius: 16px;
  border: 2px solid ${p.woodLight}; background: ${p.uiPanel}; color: ${p.uiInk};
  box-shadow: 0 3px 0 ${p.woodDark}; font: inherit; cursor: pointer; }
.la-radio__station:focus-visible { outline: 3px solid ${p.uiInk}; outline-offset: 2px; }
.la-radio__station[aria-pressed="true"] { border-color: ${p.barnRed}; box-shadow: 0 3px 0 ${p.barnRed};
  background: color-mix(in srgb, ${p.straw} 25%, ${p.uiPanel}); }
.la-radio__swatch { flex: 0 0 auto; display: grid; place-items: center; width: 44px; height: 44px;
  border-radius: 50%; color: #ffffff; border: 2px solid rgb(0 0 0 / 0.15); }
.la-radio__swatch--off { background: ${p.uiPanel}; color: ${p.uiInk}; border-style: dashed; }
.la-radio__words { display: flex; flex-direction: column; gap: 2px; }
.la-radio__name { font-weight: 800; font-size: 1.1em; }
.la-radio__about { font-size: 0.9em; opacity: 0.85; }
.la-radio__sunset[hidden] { display: none; }
@media (max-width: 480px) {
  .la-radio__stations { grid-template-columns: 1fr 1fr; gap: 8px; }
  .la-radio__station { flex-direction: column; text-align: center; gap: 6px; padding: 10px 8px; }
  .la-radio__about { display: none; }
}
`;
  document.head.appendChild(style);
}

export function createRadio(deps: RadioDeps): RadioApi {
  ensureRadioStyles();
  const parts = overlay({ titleKey: 'radio.title', audio: deps.audio, onExit: deps.onClose, exitKey: 'radio.close' });
  parts.root.classList.add('la-radio');
  parts.body.append(iconLabel({ key: 'radio.intro', audio: deps.audio, tag: 'p' }));
  const sunsetLine = iconLabel({ key: 'radio.sunset', audio: deps.audio, tag: 'p', className: 'la-radio__sunset' });
  parts.body.append(sunsetLine);

  const grid = h('div', 'la-radio__stations');
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', t('radio.title'));
  const buttons = new Map<RadioChoice, HTMLButtonElement>();
  const choices: { id: RadioChoice; swatchHex?: string }[] = [...feel.radio.stations, { id: 'off' }];
  for (const s of choices) {
    const key = `radio.station.${s.id}`;
    const btn = h('button', 'la-radio__station') as HTMLButtonElement;
    btn.type = 'button';
    const swatch = h('span', `la-radio__swatch${s.swatchHex ? '' : ' la-radio__swatch--off'}`);
    if (s.swatchHex) swatch.style.background = s.swatchHex;
    swatch.append(svgIcon(s.id === 'off' ? 'music-off' : s.id === 'bedtime' ? 'moon' : 'music', 24));
    const words = h('span', 'la-radio__words');
    words.append(h('span', 'la-radio__name', t(key)), h('span', 'la-radio__about', t(`${key}.about`)));
    btn.append(swatch, words);
    btn.addEventListener('click', () => deps.onPick(s.id));
    deps.audio.attachHoldToHear(btn, key);
    buttons.set(s.id, btn);
    grid.append(btn);
  }
  parts.body.append(grid);

  function setStation(live: RadioChoice, sunset: boolean): void {
    for (const [id, btn] of buttons) btn.setAttribute('aria-pressed', String(id === live));
    sunsetLine.hidden = !(sunset && live === 'bedtime');
  }
  setStation(deps.live, deps.sunset);

  return {
    el: parts.root,
    setStation,
    destroy() {
      parts.root.remove();
    },
  };
}
