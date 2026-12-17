/**
 * Wholesaler catalogue — supplies ordered at the farm office for next-day
 * delivery (farm-park-game-design.md §4.6). Supplies are provided value-for-value in the
 * fiction, so ordering is a LOGISTICS task (quantities, rates, durations),
 * never a financial drain: no prices here by design.
 *
 * `unitsPerBag` is the rate-maths anchor ("8 scoops in each bag") and must
 * stay consistent with the care rates in ./animals.ts.
 */

import type { WholesalerItemDef } from '@core/types';

export const wholesalerItems: readonly WholesalerItemDef[] = [
  {
    itemKind: 'feed-bag-goat',
    nameKey: 'wholesaler.item.feed-bag-goat',
    iconId: 'bag',
    unitsPerBag: 8, // scoops
    species: 'goat',
  },
  {
    itemKind: 'feed-bag-rabbit',
    nameKey: 'wholesaler.item.feed-bag-rabbit',
    iconId: 'bag',
    unitsPerBag: 10, // carrots
    species: 'rabbit',
  },
  {
    itemKind: 'grain-bag',
    nameKey: 'wholesaler.item.grain-bag',
    iconId: 'bag',
    unitsPerBag: 12, // grain handfuls
    species: 'chicken',
  },
  {
    // Stretch species (duck capstone): listed at the office only once the
    // pond is built — the orchestrator filters by unlocked species.
    // 3 ducks × up to 3 handfuls a day = one 9-handful bag (animals.ts rates).
    itemKind: 'feed-bag-duck',
    nameKey: 'wholesaler.item.feed-bag-duck',
    iconId: 'bag',
    unitsPerBag: 9, // grain handfuls
    species: 'duck',
  },
  { itemKind: 'feed-bag-guinea', nameKey: 'wholesaler.item.feed-bag-guinea', iconId: 'bag', unitsPerBag: 12, species: 'guinea-pig' },
  { itemKind: 'feed-bag-sheep', nameKey: 'wholesaler.item.feed-bag-sheep', iconId: 'bag', unitsPerBag: 9, species: 'sheep' },
  { itemKind: 'feed-bag-donkey', nameKey: 'wholesaler.item.feed-bag-donkey', iconId: 'bag', unitsPerBag: 8, species: 'donkey' },
  {
    itemKind: 'bedding-bale',
    nameKey: 'wholesaler.item.bedding-bale',
    iconId: 'box',
    unitsPerBag: 1, // one bale per mucking-out
  },
];

export function getWholesalerItem(itemKind: string): WholesalerItemDef | undefined {
  return wholesalerItems.find((i) => i.itemKind === itemKind);
}
