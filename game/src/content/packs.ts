/**
 * Packs: the countable pictures for times tables up to 12 × 12 (progression
 * slice 3, decision N-70). A child counts identical packs that visibly hold
 * the same number — twelve trays of ten, seven dozen boxes, six days of a
 * goat's ration — never a loose heap of 84 eggs.
 *
 * One entry per pack. The size comes from the farm wherever the farm already
 * knows it: a day's ration is the species' `dailyRation`, a feed bag is the
 * wholesaler's `unitsPerBag`. Trays, boxes, bunches and weeks are what they
 * are in the world (a tray of ten, a dozen box, a week of seven days).
 *
 * The view (src/ui/minigames/views/pack-shelf.ts) reads the pack by the
 * task's template id through `packForTemplate`; the templates
 * (src/content/templates-ext/packs.ts) are built from the same list, so a
 * pack and its story can never disagree about its size.
 */

import { animalRegistry } from './animals';
import { wholesalerItems } from './wholesaler';

/** How a pack looks and handles. */
export type PackStyle =
  /** An open tray (egg tray, bottle crate, straw stack): it clicks into the rack. */
  | 'tray'
  /** A lidded egg box: open to show the eggs, its lid closes when handled. */
  | 'box'
  /** A feed bag with its count printed on it: handled, it opens and pours. */
  | 'bag'
  /** One day's feed in a dish: set out when handled. */
  | 'ration'
  /** A bunch of carrots tied with twine. */
  | 'bunch'
  /** A week: a row of seven day-slots, one egg in each. */
  | 'week'
  /** A tray of ten and one more beside it. */
  | 'trayAndOne';

export type PackChore = 'egg-collection' | 'feeding' | 'water' | 'mucking-out';

export interface PackDef {
  /** Template id of the story this pack belongs to. */
  templateId: string;
  /** Short name for string keys (`tasks.packs.<slug>.total`). */
  slug: string;
  style: PackStyle;
  chore: PackChore;
  /** How many items one pack holds (a list, so the shape can grow; one size today). */
  sizes: readonly number[];
  /** The item each pack holds; omitted where it follows the species' feed. */
  itemKind?: string;
  /** Species whose story it is (the template's species pool). */
  speciesPool?: readonly string[];
}

const TRAY = 10;
const HALF_DOZEN = 6;
const DOZEN = 12;
const WEEK = 7;
const BUNCH = 5;

/** Species grouped by a size the farm gives them, smallest size first. */
function bySize(entries: readonly (readonly [string, number])[]): [number, string[]][] {
  const out = new Map<number, string[]>();
  for (const [species, size] of entries) if (size >= 2) out.set(size, [...(out.get(size) ?? []), species]);
  return [...out.entries()].sort((a, b) => a[0] - b[0]);
}
// The chicks and the cockerel are never in a shared feed story: the brooder
// poses its own jobs (N-67) and the hen-house stories are the hens' (N-66).
const OWN_STORIES = new Set(['chick', 'cockerel']);
const RATIONS = bySize(animalRegistry.filter((a) => !OWN_STORIES.has(a.speciesId)).map((a) => [a.speciesId, a.care.dailyRation] as const));
const BAGS = bySize(wholesalerItems.flatMap((w) => (w.species ? [[w.species, w.unitsPerBag] as const] : [])));

export const PACKS: readonly PackDef[] = [
  // ---- eggs (the coop) -----------------------------------------------------
  { templateId: 'packs-egg-tray', slug: 'eggTray', style: 'tray', chore: 'egg-collection', sizes: [TRAY], itemKind: 'egg', speciesPool: ['chicken'] },
  { templateId: 'packs-egg-half-dozen', slug: 'eggHalfDozen', style: 'box', chore: 'egg-collection', sizes: [HALF_DOZEN], itemKind: 'egg', speciesPool: ['chicken'] },
  { templateId: 'packs-egg-dozen', slug: 'eggDozen', style: 'box', chore: 'egg-collection', sizes: [DOZEN], itemKind: 'egg', speciesPool: ['chicken'] },
  { templateId: 'packs-egg-week', slug: 'eggWeek', style: 'week', chore: 'egg-collection', sizes: [WEEK], itemKind: 'egg', speciesPool: ['chicken'] },
  { templateId: 'packs-egg-tray-and-one', slug: 'eggTrayAndOne', style: 'trayAndOne', chore: 'egg-collection', sizes: [TRAY + 1], itemKind: 'egg', speciesPool: ['chicken'] },
  // ---- feed: a day's ration and a feed bag, whichever animal is fed ----------
  // One story per size, told by the animals whose ration or bag it is (the
  // pools are read from the registries, so a story never claims a size an
  // animal does not have). Its item follows the animal: scoops, carrots, grain.
  ...RATIONS.map(([size, pool]): PackDef => ({ templateId: `packs-ration-${size}`, slug: 'ration', style: 'ration', chore: 'feeding', sizes: [size], speciesPool: pool })),
  ...BAGS.map(([size, pool]): PackDef => ({ templateId: `packs-feed-bag-${size}`, slug: 'feedBag', style: 'bag', chore: 'feeding', sizes: [size], speciesPool: pool })),
  { templateId: 'packs-carrot-bunch', slug: 'carrotBunch', style: 'bunch', chore: 'feeding', sizes: [BUNCH], itemKind: 'carrot-piece', speciesPool: ['rabbit', 'guinea-pig'] },
  // ---- water and mucking out: the tens they already pack in (tray-tens) -----
  { templateId: 'packs-water-crate', slug: 'waterCrate', style: 'tray', chore: 'water', sizes: [TRAY], itemKind: 'jug' },
  { templateId: 'packs-straw-stack', slug: 'strawStack', style: 'tray', chore: 'mucking-out', sizes: [TRAY], itemKind: 'straw-bundle' },
];

/**
 * How one pack's contents are laid out, landscape: rows × cols cells.
 * Two rows wherever the size halves into a row of six or fewer (a tray of ten
 * is 2 × 5, a dozen box 2 × 6), three rows of three for nine, one row for a
 * small ration, a bunch or a week. A tray-and-one is its tray of ten.
 */
export function packGrid(style: PackStyle, size: number): { rows: number; cols: number } {
  if (style === 'trayAndOne') return { rows: 2, cols: 5 };
  if (style === 'week' || style === 'bunch' || size <= 4 && style === 'ration') return { rows: 1, cols: size };
  if (size === 9) return { rows: 3, cols: 3 };
  if (size % 2 === 0 && size / 2 <= 6) return { rows: 2, cols: size / 2 };
  if (size % 3 === 0) return { rows: 3, cols: size / 3 };
  return { rows: 1, cols: size };
}

const BY_TEMPLATE = new Map(PACKS.map((p) => [p.templateId, p]));

/** The pack a task's template draws, or null when the template is not a pack story. */
export function packForTemplate(templateId: string): PackDef | null {
  return BY_TEMPLATE.get(templateId) ?? null;
}
