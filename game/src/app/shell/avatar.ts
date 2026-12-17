/**
 * Procedural avatar chip — a small deterministic SVG face derived from a
 * profile's `avatarSeed`. Same seed → same face, always (seeded RNG, never
 * Math.random). // TODO(feel): proportions/palette variants are a feel pass.
 *
 * A keeper who has chosen how they look (N-79) gets a chip of that look: their
 * skin, hair colour and style, jumper and glasses. A keeper who has not keeps
 * the seeded chip exactly as it was.
 */

import { createRng } from '@core/rng';
import { keeperLookColours, resolveKeeperLook, tidyKeeperLook } from '@core/keeperLook';
import type { KeeperLook } from '@core/types';
import { feel } from '@tuning/index';

const SKIN_TONES = ['#f2d6b8', '#e0b48f', '#c68e5f', '#9c6b43', '#6f4a2f'] as const;

export function avatarChip(seed: number, sizePx = 56, look?: KeeperLook): SVGSVGElement {
  const rng = createRng(seed, 'avatar');
  const p = feel.palette;
  let skin: string = SKIN_TONES[Math.floor(rng.next() * SKIN_TONES.length)] ?? SKIN_TONES[0];
  const shirtOptions = [p.barnRed, p.meadowDark, p.water, p.straw, p.woodDark];
  let shirt: string = shirtOptions[Math.floor(rng.next() * shirtOptions.length)] ?? p.barnRed;
  let hasHat = rng.next() > 0.5;
  const eyeY = 26 + Math.floor(rng.next() * 4);
  const mouthW = 8 + Math.floor(rng.next() * 8);

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('width', String(sizePx));
  svg.setAttribute('height', String(sizePx));
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('la-avatar');

  const add = (tag: string, attrs: Record<string, string>): void => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.appendChild(el);
  };

  // The chosen look, when there is one: every part not chosen is the usual keeper's.
  const chosen = tidyKeeperLook(look) ? resolveKeeperLook(look) : null;
  const colours = chosen ? keeperLookColours(chosen) : null;
  if (colours) {
    skin = colours.skin;
    shirt = colours.shirt;
    hasHat = false;
  }
  const hair = colours?.hair ?? p.uiInk;
  const style = chosen?.hairStyle ?? 'mop';

  add('circle', { cx: '32', cy: '32', r: '32', fill: p.skyHorizon });
  // Hair behind the head: round styles stand out, long ones hang down.
  if (colours && ['afro', 'puffs', 'curls'].includes(style)) {
    add('circle', { cx: '32', cy: '24', r: '19', fill: hair });
  } else if (colours && ['long', 'bob', 'locs', 'plaits', 'pony', 'headscarf'].includes(style)) {
    add('rect', { x: '15', y: '17', width: '34', height: style === 'bob' ? '24' : '34', rx: '10', fill: hair });
  }
  add('rect', { x: '14', y: '42', width: '36', height: '22', rx: '8', fill: shirt });
  add('circle', { cx: '32', cy: '28', r: '15', fill: skin });
  if (colours && style === 'bun') add('circle', { cx: '32', cy: '9', r: '6', fill: hair });
  add('circle', { cx: `${32 - 5}`, cy: String(eyeY), r: '1.8', fill: p.uiInk });
  add('circle', { cx: `${32 + 5}`, cy: String(eyeY), r: '1.8', fill: p.uiInk });
  add('path', {
    d: `M ${32 - mouthW / 2} 35 Q 32 ${35 + 4} ${32 + mouthW / 2} 35`,
    stroke: p.uiInk,
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    fill: 'none',
  });
  if (colours) {
    // The fringe over the forehead, in the hair colour, then glasses if they chose them.
    add('path', { d: 'M 17 27 Q 15 11 32 11 Q 49 11 47 27 Q 40 19 32 19 Q 24 19 17 27 Z', fill: hair });
    if (colours.frame) {
      for (const cx of [27, 37]) {
        add('circle', { cx: String(cx), cy: String(eyeY), r: '4.6', fill: 'none', stroke: colours.frame, 'stroke-width': '1.6' });
      }
      add('path', { d: `M 31.4 ${eyeY} L 32.6 ${eyeY}`, stroke: colours.frame, 'stroke-width': '1.6' });
    }
  }
  if (hasHat) {
    add('path', { d: 'M 15 20 Q 32 8 49 20 L 49 23 L 15 23 Z', fill: p.straw });
    add('rect', { x: '11', y: '21', width: '42', height: '4', rx: '2', fill: p.straw });
  }
  return svg;
}
