/**
 * Item art — one picture per ITEM KIND (not per piece class),
 * shared by every 2D minigame view so a carrot is the same carrot on the
 * bench, in a nest-box, on a scale pan and in a tray cell.
 *
 * The props follow the words (decision N-10): the noun in the prompt and the
 * picture agree. Water is a dipper or a jug of water, never a feed disc; feed
 * is never water; each kind has its own silhouette.
 *
 * Rules this module keeps:
 *  - Identical items are identical: no per-call variation in shape, size,
 *    colour or angle (brief D4). The same kind always yields the same markup.
 *  - Each picture is a photograph of the farm's own model (art/photo.mjs),
 *    over a plain shape in `feel.palette` colours for while it loads.
 *  - The neutral counter (a plain ink dot) is the art for the kind
 *    `'neutral'` and is what the fading ladder (N-20) swaps in for every item
 *    at the neutral-manipulative rung — callers pass `neutral: true`.
 *  - Art lives inside a 24x24 box so a view can size it with CSS or `size`.
 */

import { feel } from '@tuning/index';
import { picture } from '../art/pictures';

/** Item kinds that have their own picture. Everything else is today's disc. */
export const ART_KINDS = [
  'carrot-piece',
  'scoop',
  'grain-handful',
  'water-scoop',
  'jug',
  'straw-bundle',
  'bedding-bale',
  'egg',
  'chick',
] as const;

export type ArtKind = (typeof ART_KINDS)[number];

/** `bale` is the shorthand some views use for a straw bundle. */
const ALIASES: Record<string, ArtKind> = { bale: 'straw-bundle' };

function resolveKind(kind: string | undefined): ArtKind | null {
  if (kind === undefined) return null;
  const k = ALIASES[kind] ?? kind;
  return (ART_KINDS as readonly string[]).includes(k) ? (k as ArtKind) : null;
}

/** True when `kind` has its own picture (so a view can keep its own fallback). */
export function hasItemArt(kind: string | undefined): boolean {
  return resolveKind(kind) !== null;
}

export interface ItemArtOptions {
  /** Pixel size; omit to let CSS size the svg (pieces use `.mg-piece svg`). */
  size?: number;
  /** The fading rung: every kind is drawn as the plain counter. */
  neutral?: boolean;
}

function wrap(body: string, size: number | undefined): string {
  const dims = size === undefined ? '' : ` width="${size}" height="${size}"`;
  return `<svg viewBox="0 0 24 24"${dims} aria-hidden="true" focusable="false">${body}</svg>`;
}

/** The plain counter — identical for every item at the neutral rung. */
function neutralBody(): string {
  return `<circle cx="12" cy="12" r="7" fill="${feel.palette.uiInk}"/>`;
}

/** Today's art for kinds with no picture of their own (dropping, bag, coin, ...). */
function discBody(): string {
  return `<circle cx="12" cy="12" r="8" fill="${feel.palette.straw}" stroke="${feel.palette.woodDark}" stroke-width="1.5"/>`;
}

/**
 * A photograph over a plain shape in the thing's own colours. The shape is
 * what shows for the instant before the photograph has loaded (or if it never
 * does), so there is always something there to count. It sits well inside the
 * photograph's edge and is never seen with it.
 */
function photo(name: string, behind: string): string {
  return `${behind}<image href="${picture(name)}" style="width:24px;height:24px"/>`;
}

const P = feel.palette;
const blob = (cx: number, cy: number, rx: number, ry: number, fill: string): string =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;

/** A plain shape scaled about a point, so it stays inside the photograph that covers it. */
const inside = (x: number, y: number, k: number, body: string): string =>
  `<g transform="translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})">${body}</g>`;

const CARROT = photo(
  'carrot',
  `<path d="M7 17.500L13 11" stroke="${P.carrot}" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M16.500 8L18 6.500" stroke="${P.carrotLeaf}" stroke-width="2.500" stroke-linecap="round"/>`,
);
const SCOOP = photo(
  'feed-scoop',
  inside(11, 12, 0.45, `<path d="M5 8h14l-2 11H7L5 8z" fill="${P.scoopMetal}"/>` + blob(12, 8, 6, 3, P.feedPellet)),
);
const GRAIN = photo('grain', blob(12, 16.5, 8, 3.5, P.grain));
const WATER_SCOOP = photo('water-scoop', blob(8, 18, 4.5, 3, P.scoopMetalDark) + blob(8, 14.5, 4.5, 2, P.water));
const JUG = photo('jug', blob(11, 16, 6.5, 5, P.enamel) + blob(11, 9.5, 4, 1.6, P.waterDeep));
const STRAW = photo(
  'straw',
  inside(12, 13.500, 0.7, `<rect x="3" y="6.600" width="18" height="12" rx="1.600" fill="${P.straw}"/>` +
    `<rect x="7.400" y="6.100" width="1.900" height="13.200" rx=".600" fill="${P.twine}"/><rect x="14.700" y="6.100" width="1.900" height="13.200" rx=".600" fill="${P.twine}"/>`),
);
/** The egg keeps today's outline underneath, a little smaller than the photograph. */
const EGG = photo('egg', inside(12, 14, 0.8, `<path d="M12 3c3.5 0 6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 2.5-11 6-11z" fill="${P.chickenWhite}"/>`));

/** A chick from the brooder (progression slice 2): a yellow ball of down. */
const CHICK = photo('chick', blob(12, 15, 6.5, 5.5, P.chickYellow) + blob(14.5, 9.5, 3.6, 3.4, P.chickYellow));

const BODIES: Record<ArtKind, string> = {
  'carrot-piece': CARROT,
  'scoop': SCOOP,
  'grain-handful': GRAIN,
  'water-scoop': WATER_SCOOP,
  'jug': JUG,
  'straw-bundle': STRAW,
  'bedding-bale': STRAW,
  'egg': EGG,
  'chick': CHICK,
};

/**
 * Inline SVG for an item kind.
 *
 *  - `neutral: true` (or kind `'neutral'`/`'token'`): the plain counter.
 *  - A kind with its own picture: that picture.
 *  - Anything else (dropping, bag, coin, stone, post, unknown): today's
 *    straw disc, so nothing that was drawn before disappears.
 */
export function itemArt(kind: string | undefined, opts: ItemArtOptions = {}): string {
  if (opts.neutral || kind === 'neutral' || kind === 'token') return wrap(neutralBody(), opts.size);
  const resolved = resolveKind(kind);
  return wrap(resolved ? BODIES[resolved] : discBody(), opts.size);
}
