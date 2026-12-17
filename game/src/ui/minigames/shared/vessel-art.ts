/**
 * Vessel art for the flat jobs: a bowl, a trough, a bucket, a pail, a woven
 * basket, a nest basket, a wheelbarrow and a feed bin, each drawn in two
 * layers so the things counted into them sit INSIDE:
 *
 *    back  (the inside of the vessel, its far rim, a handle behind)
 *    load  (the pieces, a flex-wrap grid the view fills)
 *    front (the near wall, rim lip, band, wheel; it hides a sliver of the
 *           bottom row so the items are in, not on, the vessel)
 *
 * The art is generated for an exact size, so a vessel built for twelve items
 * is as big as twelve items need and never stretches. Like the 3D stage the
 * walls stay low: the items stand clear above them, every one in plain sight
 * and countable. Colours are `feel.palette` values (the 3D vessels' own).
 */

import { picture, VESSEL_PICTURES, type VesselPicture } from '../art/pictures';

export const VESSEL_KINDS = ['bowl', 'trough', 'bucket', 'pail', 'basket', 'nest', 'barrow', 'bin'] as const;
export type VesselKind = (typeof VESSEL_KINDS)[number];


/** Containers the tasks name which have no art of their own stand in as the nearest vessel. */
const ALIAS: Record<string, VesselKind> = { pen: 'bin', crate: 'bin', box: 'bin', tray: 'trough' };

/**
 * The vessel art for a task's container word. The noun and the picture agree:
 * the word "basket" is always a woven basket; when what goes in it is eggs it
 * is the low, straw-lined nest basket.
 */
export function vesselKindFor(container: string, itemKind?: string, nest = false): VesselKind {
  if ((VESSEL_KINDS as readonly string[]).includes(container)) {
    if (container === 'basket' && itemKind === 'egg' && nest) return 'nest';
    return container as VesselKind;
  }
  return ALIAS[container] ?? 'basket';
}

interface Metrics {
  /** Side room between the vessel edge and the first piece. */
  x: number;
  /** Room above the first row of pieces (a handle, a far rim). */
  top: number;
  /** Height of the near wall measured up from the bottom edge. */
  wall: number;
  /** The fewest pieces a row is drawn for, so a near-empty vessel still looks like one. */
  minCols: number;
}

const METRICS: Record<VesselKind, Metrics> = {
  bowl: { x: 26, top: 22, wall: 58, minCols: 3 },
  trough: { x: 24, top: 18, wall: 62, minCols: 3 },
  bucket: { x: 30, top: 40, wall: 62, minCols: 3 },
  pail: { x: 30, top: 40, wall: 62, minCols: 3 },
  basket: { x: 24, top: 54, wall: 56, minCols: 3 },
  nest: { x: 28, top: 20, wall: 50, minCols: 3 },
  barrow: { x: 52, top: 22, wall: 74, minCols: 3 },
  bin: { x: 22, top: 20, wall: 64, minCols: 3 },
};

/** The pieces' bottoms rest this far above the lip's top edge: just tucked behind it. */
const TUCK = 4;

export interface VesselSize {
  w: number;
  h: number;
  cols: number;
  rows: number;
  /** Inset of the piece grid inside the vessel. */
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The size a vessel needs for `n` pieces of `item` px, no wider than `availW`. */
export function vesselSize(kind: VesselKind, n: number, item: number, availW: number, maxColsCap?: number, gap = 4): VesselSize {
  const m = METRICS[kind];
  const cell = item + gap;
  // A vessel is deeper than a platter: few to a row (five at most up to ten
  // pieces, seven beyond) so it stays a bowl or a bucket, not a long tray.
  const cap = maxColsCap ?? (n <= 10 ? 5 : 7);
  const maxCols = Math.max(1, Math.min(cap, Math.floor((availW - 2 * m.x + gap) / cell)));
  const rows = Math.max(1, Math.ceil(Math.max(1, n) / maxCols));
  const cols = Math.max(Math.min(maxCols, maxColsCap !== undefined ? Math.min(m.minCols, maxColsCap) : m.minCols), Math.ceil(Math.max(1, n) / rows));
  const w = cols * cell - gap + 2 * m.x;
  const h = m.top + rows * cell - gap + m.wall - TUCK;
  return { w, h, cols, rows, left: m.x, right: m.x, top: m.top, bottom: m.wall - TUCK };
}

// ---------------------------------------------------------------------------
// drawing
// ---------------------------------------------------------------------------

const rect = (x: number, y: number, w: number, h: number, fill: string, rx = 0, extra = ''): string =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${rx}" fill="${fill}" ${extra}/>`;
const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string, extra = ''): string =>
  `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}" ${extra}/>`;
function f(n: number): string {
  return String(Math.round(n * 10) / 10);
}

/** The ground shadow every vessel sits on. */
function groundShadow(w: number, h: number): string {
  return ellipse(w / 2, h - 5, w * 0.47, 6.5, 'rgb(0 0 0 / 0.22)');
}

const layerSvg = (cls: string, w: number, h: number, body: string): string =>
  `<svg class="${cls}" viewBox="0 0 ${f(w)} ${f(h)}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${body}</svg>`;

/** One span of a photograph and the span of the vessel it fills. */
interface Span {
  from: number;
  size: number;
  at: number;
  len: number;
}

/** The left corner, the stretch, the right corner. A vessel too narrow for both corners gets them a little narrower. */
function columns(pic: VesselPicture, w: number): Span[] {
  const squeeze = Math.min(1, w / (pic.left + pic.right));
  const a = pic.left * squeeze;
  const b = pic.right * squeeze;
  const gap = w - a - b;
  const out: Span[] = [{ from: 0, size: pic.left, at: 0, len: a }];
  if (gap > 0.5) {
    const stretch = pic.w - pic.left - pic.right;
    const every = pic.repeat ?? stretch;
    const longest = Math.floor(stretch / every + 0.1) * every;
    const n = pic.repeat ? Math.ceil(gap / longest - 0.15) || 1 : 1;
    const size = Math.max(1, Math.min(Math.round(gap / n / every), longest / every)) * every;
    for (let i = 0; i < n; i++) out.push({ from: pic.left, size, at: a + (gap * i) / n, len: gap / n });
  }
  out.push({ from: pic.w - pic.right, size: pic.right, at: w - b, len: b });
  return out;
}

/** A vessel's foot stands this far above the bottom of its place, inside its own shadow. */
const GROUND = 4;
/** The near wall's picture begins this far above its rim. */
const ABOVE_LIP = 10;

/** The far rim, the depth of the vessel, and the near wall, whose rim must come just over the pieces' feet. */
function rows(kind: VesselKind, pic: VesselPicture, h: number): Span[] {
  const foot = h - GROUND;
  const wall = pic.h - pic.lip + ABOVE_LIP;
  const near = wall * ((METRICS[kind].wall - TUCK + 1) / (pic.h - pic.lip));
  // A deep vessel grows between its far rim and its near one; a shallow one shrinks all over, so its ends stay round.
  const far = pic.top * Math.min(1, (foot - near) / (pic.h - wall));
  return [
    { from: 0, size: pic.top, at: 0, len: far },
    { from: pic.top, size: pic.h - wall - pic.top, at: far, len: foot - near - far },
    { from: pic.h - wall, size: wall, at: foot - near, len: near },
  ].filter((r) => r.len > 0.5);
}

/** Neighbouring cuts overlap by this much, so no hairline shows between them. */
const OVERLAP = 0.4;

function photograph(href: string, pic: VesselPicture, across: Span[], down: Span[]): string {
  return down
    .flatMap((r) =>
      across.map(
        (c) =>
          `<svg x="${f(c.at)}" y="${f(r.at)}" width="${f(c.len + OVERLAP)}" height="${f(r.len + OVERLAP)}" viewBox="${f(c.from)} ${f(r.from)} ${f(c.size)} ${f(r.size)}" preserveAspectRatio="none">` +
          `<image href="${href}" width="${pic.w}" height="${pic.h}" preserveAspectRatio="none"/></svg>`,
      ),
    )
    .join('');
}

/** The near wall as a plain shape, hidden behind its photograph: what holds the pieces until that has loaded. */
function stand(kind: VesselKind, pic: VesselPicture, w: number, h: number): string {
  const { wall } = METRICS[kind];
  return rect(w * 0.3, h - wall + 4, w * 0.4, wall * 0.35, pic.colour, 6);
}

/**
 * The back and front layers for a vessel of exactly this size: its photograph,
 * cut at the corners and drawn out between them, so the weave and the rim are
 * as fine on a vessel for twenty as on a vessel for two.
 */
export function vesselLayers(kind: VesselKind, w: number, h: number): { back: string; front: string } {
  const pic: VesselPicture = VESSEL_PICTURES[kind];
  const across = columns(pic, w);
  const down = rows(kind, pic, h);
  return {
    back: layerSvg('vsl-back', w, h, groundShadow(w, h) + photograph(picture(`${kind}-back`), pic, across, down)),
    // Nothing of the near wall reaches as far up as the far rim.
    front: layerSvg('vsl-front', w, h, stand(kind, pic, w, h) + photograph(picture(`${kind}-front`), pic, across, down.slice(1))),
  };
}

export interface BuiltVessel {
  /** The vessel's outer element (back layer, load area, front layer). */
  root: HTMLElement;
  /** Where the pieces go: they sit between the back and the front. */
  load: HTMLElement;
  size: VesselSize;
}

/** Builds a vessel for `n` pieces of `item` px. `root.className` is the caller's to extend. */
export function buildVessel(kind: VesselKind, n: number, item: number, availW: number, maxColsCap?: number): BuiltVessel {
  const size = vesselSize(kind, n, item, availW, maxColsCap);
  const { back, front } = vesselLayers(kind, size.w, size.h);
  const root = document.createElement('div');
  root.className = 'vsl';
  root.dataset.vessel = kind;
  root.style.width = `${size.w}px`;
  root.style.height = `${size.h}px`;
  root.insertAdjacentHTML('beforeend', back);
  const load = document.createElement('div');
  load.className = 'vsl-load';
  load.style.cssText = `left:${size.left}px;right:${size.right}px;top:${size.top}px;bottom:${size.bottom}px;`;
  root.appendChild(load);
  root.insertAdjacentHTML('beforeend', front);
  return { root, load, size };
}

/** CSS for the layers (injected once by the shared stylesheet). */
export function vesselCss(): string {
  return `
.vsl { position: relative; flex: none; max-width: 100%; }
.vsl > svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; overflow: visible; }
.vsl > .vsl-back { z-index: 0; }
.vsl > .vsl-front { z-index: 3; }
.vsl-load {
  position: absolute; z-index: 2; display: flex; flex-wrap: wrap-reverse; gap: 4px;
  justify-content: flex-start; align-content: flex-start; align-items: flex-end;
}
`;
}

/** Which painted place a job happens in: egg jobs in the coop, everything else in the barn. */
export function placeForItem(itemKind: string | undefined): 'barn' | 'coop' {
  return itemKind === 'egg' || itemKind === 'chick' ? 'coop' : 'barn';
}

/** How much room a view has to lay a vessel or a bench out in (a phone is narrower than a desk). */
export function availableWidth(el: HTMLElement | null, margin = 28): number {
  const w = el && el.clientWidth > 0 ? el.clientWidth : typeof window !== 'undefined' ? window.innerWidth : 1024;
  return Math.max(240, w - margin);
}
