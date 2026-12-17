/**
 * The keeper's look picker (N-79): rows of large swatches and hair pictures,
 * free and always. It is used twice: as the first section of the wardrobe and
 * as the optional step on the front door when a new keeper is made. It owns no
 * preview; the caller shows the keeper and is told after every tap.
 *
 * Every choice is a real button (48 px, keyboard reachable, a visible ring) with
 * a plain name for screen readers, and the chosen one carries a tick as well as
 * `aria-pressed`, so the choice never rests on colour alone. Nothing here has a
 * price or a lock.
 */

import type { AudioPromptService } from '@core/ports';
import type { KeeperLook } from '@core/types';
import {
  lookChoices,
  lookHex,
  lookNameKey,
  resolveKeeperLook,
  tidyKeeperLook,
  type LookPart,
  type ResolvedKeeperLook,
} from '@core/keeperLook';
import { t } from '@content/strings/index';
import { feel } from '@tuning/index';
import { h, svgIcon } from '@ui/overlays/dom';
import { injectUiStyles } from '@ui/overlays/styles';
import { hairThumbnail } from '@world/itemThumbnails';

export interface LookPickerDeps {
  /** What was chosen before (the profile's look; undefined = the usual keeper). */
  look: KeeperLook | undefined;
  audio: AudioPromptService;
  /** After every tap: the tidy look to keep (undefined when it is the usual keeper again). */
  onChange: (look: KeeperLook | undefined) => void;
}

export interface LookPickerApi {
  el: HTMLElement;
}

const STYLE_ID = 'look-picker-styles';
let pickerCount = 0;

/** The order of the rows: the face first, then the hair, then the clothes. */
const GROUPS: readonly LookPart[] = ['skin', 'hairStyle', 'hairColour', 'eyes', 'jumper', 'trousers', 'glasses'];

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const L = feel.keeperLook;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.la-look { display: flex; flex-direction: column; gap: 14px; }
.la-look__group { margin: 0; padding: 0; border: 0; min-width: 0; }
.la-look__group > legend, .la-look__label { padding: 0; margin: 0 0 6px; font-weight: 700; }
.la-look__row { display: flex; flex-wrap: wrap; gap: 10px; }
.la-look__opt {
  position: relative; flex: 0 0 auto; display: flex; flex-direction: column; align-items: center; gap: 2px;
  padding: 0; border: 0; background: none; font: inherit; color: ${p.uiInk}; cursor: pointer; text-align: center;
}
.la-look__swatch {
  position: relative; display: block; width: ${L.swatchPx}px; height: ${L.swatchPx}px; border-radius: 50%;
  background: var(--swatch); border: 3px solid ${p.uiPanel};
  box-shadow: 0 0 0 2px ${p.woodDark};
  display: flex; align-items: center; justify-content: center;
}
.la-look__opt[aria-pressed="true"] .la-look__swatch, .la-look__opt[aria-pressed="true"] .la-look__pic {
  box-shadow: 0 0 0 3px ${p.uiDoorAction}, 0 0 0 6px ${p.uiPanel};
}
.la-look__opt:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 5px; border-radius: 12px; }
.la-look__tick {
  position: absolute; top: -6px; right: -6px; display: none; padding: 2px; border-radius: 50%;
  background: ${p.uiDoorAction}; color: #ffffff; line-height: 0;
}
.la-look__opt[aria-pressed="true"] .la-look__tick { display: block; }
.la-look__pic {
  display: flex; align-items: center; justify-content: center; width: ${L.hairThumbPx}px; height: ${L.hairThumbPx}px;
  border-radius: 12px; background: ${p.uiPanel}; border: 2px solid ${p.uiPanelEdge}; overflow: hidden;
}
.la-look__pic img { width: 100%; height: 100%; display: block; }
.la-look__cap { font-size: 0.8em; line-height: 1.2; max-width: ${L.hairThumbPx + 12}px; overflow-wrap: anywhere; }
.la-look__frames { width: 70%; height: auto; }
/* On a phone the keeper stays in view while the choices scroll beneath: the
   preview (in the front door's look step, or the wardrobe's left column) is
   pinned to the top on a paper background, so a tap is always seen at once.
   Only where a look picker is on the page: the shop's fitting room shares the
   wardrobe's columns and is left as it is. */
@media (max-width: 600px) {
  .la-door__lookstage:has(.la-look) > .la-door__lookview,
  .la-fit:has(.la-look) > .la-fit__left {
    position: sticky; top: 0; z-index: 2; background: ${p.uiPanel};
  }
  .la-door__lookstage:has(.la-look) > .la-door__lookview { box-shadow: 0 8px 8px -6px ${p.uiPanel}; }
}
`;
  document.head.appendChild(style);
}

/** A little pair of glasses, drawn in the frame colour; "no glasses" is the same face with a slash through it. */
function glassesGlyph(frame: string | null): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 40 20');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'la-look__frames');
  const add = (tag: string, attrs: Record<string, string>): void => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.appendChild(el);
  };
  const stroke = frame ?? feel.palette.uiInk;
  const common = { fill: 'none', stroke, 'stroke-width': '3', 'stroke-linecap': 'round' };
  add('circle', { cx: '10', cy: '10', r: '6.5', ...common });
  add('circle', { cx: '30', cy: '10', r: '6.5', ...common });
  add('path', { d: 'M16.5 9 Q20 6.5 23.5 9', ...common });
  if (!frame) add('path', { d: 'M4 18 L36 2', ...common, 'stroke-width': '2.5' });
  return svg;
}

export function createLookPicker(deps: LookPickerDeps): LookPickerApi {
  injectUiStyles();
  ensureStyles();
  let chosen: ResolvedKeeperLook = resolveKeeperLook(deps.look);
  const root = h('div', 'la-look');

  /** Per part: every button by id, so a tap changes the marks without rebuilding (and losing the keyboard's place). */
  const buttons = new Map<LookPart, Map<string, HTMLButtonElement>>();
  const hairPictures = new Map<string, HTMLImageElement>();

  function paintHairPictures(): void {
    for (const [id, img] of hairPictures) {
      const url = hairThumbnail(id, chosen);
      if (url) img.src = url;
    }
  }

  function choose(part: LookPart, id: string): void {
    if (chosen[part] === id) return;
    chosen = { ...chosen, [part]: id };
    for (const [optId, btn] of buttons.get(part) ?? []) btn.setAttribute('aria-pressed', String(optId === id));
    if (part === 'skin' || part === 'hairColour') paintHairPictures();
    deps.onChange(tidyKeeperLook(chosen));
  }

  for (const part of GROUPS) {
    const group = h('div', 'la-look__group');
    group.setAttribute('role', 'group');
    const label = h('div', 'la-look__label', t(`shell.look.group.${part}`));
    const labelId = `la-look-${++pickerCount}-${part}`;
    label.id = labelId;
    group.setAttribute('aria-labelledby', labelId);
    const row = h('div', 'la-look__row');
    const byId = new Map<string, HTMLButtonElement>();
    for (const id of lookChoices(part)) {
      const nameKey = lookNameKey(part, id);
      const name = t(nameKey);
      const btn = h('button', 'la-look__opt');
      btn.type = 'button';
      btn.setAttribute('aria-label', name);
      btn.title = name;
      btn.setAttribute('aria-pressed', String(chosen[part] === id));
      if (part === 'hairStyle') {
        const pic = h('span', 'la-look__pic');
        const img = document.createElement('img');
        img.alt = '';
        const url = hairThumbnail(id, chosen);
        if (url) {
          img.src = url;
          pic.appendChild(img);
          hairPictures.set(id, img);
        }
        btn.appendChild(pic);
        btn.appendChild(h('span', 'la-look__cap', name));
        const tick = h('span', 'la-look__tick');
        tick.appendChild(svgIcon('check', 14));
        // The tick sits on the button, not the picture, so the picture's rounded edge does not clip it.
        btn.appendChild(tick);
      } else {
        const swatch = h('span', 'la-look__swatch');
        if (part === 'glasses') {
          swatch.style.setProperty('--swatch', feel.palette.uiPanel);
          swatch.appendChild(glassesGlyph(lookHex('glasses', id)));
        } else {
          swatch.style.setProperty('--swatch', lookHex(part, id) ?? 'transparent');
        }
        const tick = h('span', 'la-look__tick');
        tick.appendChild(svgIcon('check', 14));
        btn.append(swatch, tick);
        if (part === 'glasses') btn.appendChild(h('span', 'la-look__cap', name));
      }
      btn.addEventListener('click', () => choose(part, id));
      deps.audio.attachHoldToHear(btn, nameKey);
      byId.set(id, btn);
      row.appendChild(btn);
    }
    buttons.set(part, byId);
    group.append(label, row);
    root.appendChild(group);
  }
  return { el: root };
}
