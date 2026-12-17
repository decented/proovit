/**
 * The places the flat games happen in: one backdrop per part of the farm, so
 * a job is done in the barn, the coop, the paddock or at the pond rather than
 * on a slab of colour. Each is a photograph of the farm itself with nobody in
 * it (art/photo.mjs), softened and lightened so the pieces stand out.
 *
 * Rules every backdrop keeps:
 * - Scenery only. Nothing here looks like a thing a keeper counts (no eggs,
 *   feed, sacks or animals), and nothing moves.
 * - The middle is calm. Detail sits at the top and the sides, because the
 *   pieces and the buttons sit in the centre.
 */

import { feel } from '@tuning/index';
import { picture } from '../art/pictures';
import { mixHex as mix } from './mix-hex';

export type ScenePlace = 'barn' | 'coop' | 'paddock' | 'pond';

const P = feel.palette;
const R = feel.rooms;
const W = 1000;
const H = 560;

/** What each place is mostly made of, above and below the line `from`: the colours that show until the photograph has loaded. */
const COLOURS: Record<ScenePlace, { above: string; below: string; from: number }> = {
  barn: { above: mix(R.barn.wallA, R.barn.sky, 0.34), below: mix(R.barn.floorA, R.barn.sky, 0.34), from: 290 },
  coop: { above: mix(P.rabbitGrey, P.path, 0.5), below: R.coop.floorA, from: 290 },
  paddock: { above: P.sky, below: mix(P.meadow, P.skyHorizon, 0.28), from: 180 },
  pond: { above: mix(P.meadow, P.skyHorizon, 0.28), below: mix(P.water, P.skyHorizon, 0.28), from: 220 },
};

/** The backdrop as one SVG string, decorative and hidden from assistive tech. */
export function sceneBackdrop(place: ScenePlace): string {
  const { above, below, from } = COLOURS[place];
  return (
    `<svg class="mg-scene-art" data-place="${place}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">` +
    `<rect width="${W}" height="${from}" fill="${above}"/><rect y="${from}" width="${W}" height="${H - from}" fill="${below}"/>` +
    `<image href="${picture(place)}" width="${W}" height="${H}"/></svg>`
  );
}

/**
 * Paints `el` as a place. The art goes in as the first child, behind
 * everything else and out of the way of every press.
 */
export function applyScene(el: HTMLElement, place: ScenePlace): void {
  el.querySelector(':scope > .mg-scene-art')?.remove();
  el.insertAdjacentHTML('afterbegin', sceneBackdrop(place));
  const art = el.firstElementChild as SVGSVGElement;
  art.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;';
  el.style.position ||= 'relative';
  el.style.isolation = 'isolate';
  el.style.overflow ||= 'hidden';
}
