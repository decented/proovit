/**
 * The keeper's look picker (N-79): rows of large swatches and hair pictures,
 * free and always. It is used twice: as the first section of the wardrobe and
 * as the optional step on the front door when a new keeper is made. Swatches and
 * an SVG face work immediately. Opening the picker brings in the 3D preview
 * and thumbnails without putting them on the welcome screen’s loading path.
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
import { button, h, svgIcon } from '@ui/overlays/dom';
import { injectUiStyles } from '@ui/overlays/styles';
import type { hairThumbnail, itemThumbnail } from '@world/itemThumbnails';
import type { KeeperPreviewApi } from '@world/keeperPreview';
import { avatarChip } from './avatar';

export interface LookPickerDeps {
  /** What was chosen before (the profile's look; undefined = the usual keeper). */
  look: KeeperLook | undefined;
  audio: AudioPromptService;
  preview?: {
    host: HTMLElement;
    reducedMotion: boolean;
    sizePx: number;
    onReady?(preview: KeeperPreviewApi, thumbnail: typeof itemThumbnail): void;
  };
  /** After every tap: the tidy look to keep (undefined when it is the usual keeper again). */
  onChange: (look: KeeperLook | undefined) => void;
}

export interface LookPickerApi {
  el: HTMLElement;
  destroy(): void;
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
  const hairPictures = new Map<string, HTMLElement>();
  let picture: typeof hairThumbnail | undefined;
  let preview: KeeperPreviewApi | undefined;
  let disposed = false;
  let watcher: MutationObserver | undefined;

  // Reserve the turntable's space and keep an interactive fallback when
  // graphics are blocked, or the optional chunks are still on their way.
  const pane = deps.preview;
  const face = h('div', 'la-keeper-preview la-door__lookface');
  if (pane) {
    face.style.cssText = `width:${pane.sizePx}px;height:${pane.sizePx}px;display:grid;place-items:center`;
    face.append(avatarChip(0, 48, deps.look));
    pane.host.prepend(face);
  }

  function paintHairPictures(): void {
    if (!picture) return;
    for (const [id, holder] of hairPictures) {
      const url = picture(id, chosen);
      if (!url) continue;
      const img = document.createElement('img');
      img.alt = '';
      img.src = url;
      holder.replaceChildren(img);
    }
  }

  async function loadPictures(): Promise<void> {
    const [{ createKeeperPreview }, thumbnails] = await Promise.all([
      import('@world/keeperPreview'), import('@world/itemThumbnails'),
    ]);
    // Back, Done or another screen may have already retired this picker.
    // Do not allocate even a thumbnail renderer for an abandoned view.
    if (disposed || !root.isConnected) return;
    if (pane) {
      const { reducedMotion, sizePx } = pane;
      preview = createKeeperPreview({ reducedMotion, sizePx, look: chosen });
      face.replaceWith(preview.el);
      // A screen swap can also remove a live wardrobe without a Back tap.
      watcher = new MutationObserver(() => { if (!root.isConnected) destroy(); });
      watcher.observe(document.documentElement, { childList: true, subtree: true });
      if (reducedMotion) {
        const turns = h('div', 'la-row');
        turns.append(
          button({ key: 'shell.wardrobe.turnLeft', kind: 'quiet', audio: deps.audio, onPress: () => preview?.turnBy(Math.PI / 4) }),
          button({ key: 'shell.wardrobe.turnRight', kind: 'quiet', audio: deps.audio, onPress: () => preview?.turnBy(-Math.PI / 4) }),
        );
        preview.el.after(turns);
      }
      pane.onReady?.(preview, thumbnails.itemThumbnail);
    }
    picture = thumbnails.hairThumbnail;
    paintHairPictures();
  }

  function choose(part: LookPart, id: string): void {
    if (chosen[part] === id) return;
    chosen = { ...chosen, [part]: id };
    for (const [optId, btn] of buttons.get(part) ?? []) btn.setAttribute('aria-pressed', String(optId === id));
    if (part === 'skin' || part === 'hairColour') paintHairPictures();
    const look = tidyKeeperLook(chosen);
    if (preview) preview.setLook(look);
    else if (pane) face.replaceChildren(avatarChip(0, 48, look));
    deps.onChange(look);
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
        hairPictures.set(id, pic);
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
  void loadPictures().catch(() => {
    // A missing graphics context or optional asset never prevents a choice.
  });

  function destroy(): void {
    disposed = true;
    watcher?.disconnect();
    preview?.destroy();
    preview = undefined;
  }

  return { el: root, destroy };
}
