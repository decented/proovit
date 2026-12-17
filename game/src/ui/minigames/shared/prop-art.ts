/**
 * prop-art — the things the flat jobs are built from that are not countable
 * items (those live in item-art): the duck and the boots that cross the
 * stones, a poo, the wheelbarrow's wheel, handles and leg, a nail and rope.
 *
 * Same rules as item-art: photographs of the farm's own models, the same
 * markup every call.
 */

import { feel } from '@tuning/index';
import { picture } from '../art/pictures';
import { hasItemArt, itemArt } from './item-art';

/** A photograph filling a box `w` by `h`, over a plain shape for the moment before it has loaded. */
function photo(name: string, w: number, h: number, behind: string, fit = 'xMidYMax meet'): string {
  return (
    `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="${fit}" aria-hidden="true" focusable="false">${behind}` +
    `<image href="${picture(name)}" width="${w}" height="${h}"/></svg>`
  );
}
const P = feel.palette;

/** The farm's white duck, seen from the side. */
export const duckArt = (): string => photo('duck', 107, 92, `<ellipse cx="46" cy="58" rx="28" ry="16" fill="${P.chickenWhite}"/>`);

/** The keeper's green wellingtons. */
export const bootsArt = (): string => photo('boots', 93, 69, `<path d="M15 18V56H36M55 12V50H76" fill="none" stroke="${P.uiGood}" stroke-width="12"/>`);

/** A single poo: three soft coils and a tip. */
export const pooArt = (): string => photo('poo', 24, 24, `<ellipse cx="12" cy="18" rx="7" ry="3.5" fill="${P.soil}"/>`);

/** The barrow's wheel. */
export const wheelArt = (): string => photo('barrow-wheel', 128, 128, `<circle cx="64" cy="64" r="52" fill="${P.uiInk}"/>`);

/** The barrow's handle, side-on, its grip to the right. */
export const handlesArt = (): string => photo('barrow-handles', 241, 22, `<path d="M8 11H230" stroke="${P.woodLight}" stroke-width="10"/>`, 'none');

/** The barrow's wooden leg. */
export const legArt = (): string => photo('barrow-leg', 50, 99, `<path d="M25 6V90" stroke="${P.woodDark}" stroke-width="12"/>`);

/** A nail with a short length of rope hanging from it. */
export const nailArt = (): string => photo('nail', 12, 33, `<circle cx="6" cy="6" r="4" fill="${P.scoopMetalDark}"/>`);

/** Each item picture's own drawn bounds in its 24-unit box, so a cropped picture fills the place it is given. */
const CROPS: Record<string, string> = {
  egg: '4 4.2 16 18.4',
  scoop: '1 1.2 22 22',
  jug: '1 5.2 22 18',
  'water-scoop': '1 4 22 19.2',
  'straw-bundle': '1 4.4 22 18.4',
  bale: '1 4.4 22 18.4',
  'bedding-bale': '1 4.4 22 18.4',
};

/**
 * The item picture from item-art, cropped to its own bounds (the same crop
 * for every item of a kind) so it reads at a small size. The neutral rung
 * keeps its plain counter, uncropped.
 */
export function croppedItemArt(kind: string | undefined, opts: { neutral?: boolean } = {}): string {
  const art = itemArt(kind, { neutral: opts.neutral });
  const crop = opts.neutral || !hasItemArt(kind) ? undefined : CROPS[kind ?? ''];
  return crop ? art.replace('viewBox="0 0 24 24"', `viewBox="${crop}"`) : art;
}
