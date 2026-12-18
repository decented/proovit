/**
 * Shop registry — costumes, decorations and activities (shared COMMON
 * list). Decorations carry `visitorAppeal` (0..1) which feeds visitor
 * payments with diminishing returns applied by @core/economy/payments —
 * beautifying the farm is a real investment decision (farm-park-game-design.md §7).
 * Costumes are purely cosmetic.
 *
 * PRICES ARE SHARES, NOT PENCE (decisions.md E-10). Each item declares what
 * fraction of a MONTH's takings it costs, and the pence figure is derived at
 * module load from `feel.shop.referenceMonthlyTakingsMinor`. Two reasons:
 *
 *  - it keeps the shop honest against the economy. A price in loose pence
 *    drifts the moment the visitor model is retuned; a share cannot.
 *  - it is what makes buying something MEAN something. The child's farm-shop
 *    spending comes off their real pocket money in proportion to the takings
 *    it consumed, so a windmill at 4% of a month is 4% of their allowance —
 *    the same arithmetic whether the household set £2 or £20.
 *
 * The spread is deliberate: the cheapest hat is under a day's takings, so
 * there is always something reachable, and the windmill is over a day's, so
 * wanting it means saving through several. Every price is clamped to the
 * money-task magnitude cap — an item a child cannot count out at the till is
 * not a price, it is a wall.
 */

import type { ShopItemDef } from '@core/types';
import { feel, learning } from '@tuning/index';

/**
 * A share of a month's takings → pence. Rounded to a friendly step so the
 * till's coin work stays clean, and clamped to the money-task ceiling.
 */
function priceFromShare(shareOfMonth: number): number {
  const raw = feel.shop.referenceMonthlyTakingsMinor * shareOfMonth;
  const cap = learning.generator.settlementAmountMaxCoreMinor * feel.shop.maxPriceShareOfCoreCap;
  const step = 5;
  return Math.max(step, Math.min(cap, Math.round(raw / step) * step));
}

/** A costume entry — cosmetic only (visitorAppeal 0), dressed per slot. */
function costume(id: string, slot: NonNullable<ShopItemDef['costumeSlot']>, share: number): ShopItemDef {
  return {
    itemId: id,
    category: 'costume',
    nameKey: `shop.item.${id}`,
    iconId: 'wardrobe',
    priceMinor: priceFromShare(share),
    visitorAppeal: 0,
    modelId: id,
    costumeSlot: slot,
  };
}

export const shopItems: readonly ShopItemDef[] = [
  // Costumes — a wardrobe of slots (hat, wellies, scarf, outfit) with colour
  // variants, so bought things collect rather than replace each other.
  costume('costume-farmer-cap', 'hat', 0.008),
  costume('costume-red-cap', 'hat', 0.008),
  costume('costume-blue-cap', 'hat', 0.008),
  costume('costume-straw-hat', 'hat', 0.02),
  costume('costume-sun-hat', 'hat', 0.022),
  costume('costume-bobble-hat', 'hat', 0.016),
  costume('costume-yellow-wellies', 'boots', 0.014),
  costume('costume-red-wellies', 'boots', 0.014),
  costume('costume-green-wellies', 'boots', 0.014),
  costume('costume-blue-wellies', 'boots', 0.014),
  costume('costume-rainbow-scarf', 'neck', 0.023),
  costume('costume-red-scarf', 'neck', 0.012),
  costume('costume-blue-scarf', 'neck', 0.012),
  costume('costume-bee-suit', 'outfit', 0.038),
  costume('costume-blue-dungarees', 'outfit', 0.03),
  costume('costume-red-raincoat', 'outfit', 0.032),

  // Decorations — placed in a world slot; visitors enjoy them.
  {
    itemId: 'dec-bin',
    category: 'decoration',
    nameKey: 'shop.item.dec-bin',
    detailKey: 'shop.item.dec-bin.detail',
    repeatable: true,
    iconId: 'broom',
    priceMinor: priceFromShare(0.002),
    visitorAppeal: 0,
    modelId: 'decoration-bin',
  },
  {
    itemId: 'dec-sweeper',
    category: 'decoration',
    nameKey: 'shop.item.dec-sweeper',
    detailKey: 'shop.item.dec-sweeper.detail',
    repeatable: true,
    unlockStars: 4,
    iconId: 'broom',
    priceMinor: priceFromShare(0.00606),
    visitorAppeal: 0,
    modelId: 'decoration-sweeper',
  },
  {
    itemId: 'dec-bunting',
    category: 'decoration',
    nameKey: 'shop.item.dec-bunting',
    iconId: 'sparkle',
    priceMinor: priceFromShare(0.011),
    visitorAppeal: 0.2,
    worldSlot: 'slot-gate',
    modelId: 'decoration-bunting',
  },
  {
    itemId: 'dec-flowerbed',
    category: 'decoration',
    nameKey: 'shop.item.dec-flowerbed',
    iconId: 'sparkle',
    priceMinor: priceFromShare(0.017),
    visitorAppeal: 0.25,
    worldSlot: 'slot-path-1',
    modelId: 'decoration-flowerbed',
  },
  {
    itemId: 'dec-bench',
    category: 'decoration',
    nameKey: 'shop.item.dec-bench',
    iconId: 'sparkle',
    priceMinor: priceFromShare(0.026),
    visitorAppeal: 0.3,
    worldSlot: 'slot-path-2',
    modelId: 'decoration-bench',
  },
  {
    itemId: 'dec-scarecrow',
    category: 'decoration',
    nameKey: 'shop.item.dec-scarecrow',
    iconId: 'sparkle',
    priceMinor: priceFromShare(0.034),
    visitorAppeal: 0.35,
    worldSlot: 'slot-green',
    modelId: 'decoration-scarecrow',
  },
  {
    itemId: 'dec-windmill',
    category: 'decoration',
    nameKey: 'shop.item.dec-windmill',
    iconId: 'sparkle',
    priceMinor: priceFromShare(0.04),
    visitorAppeal: 0.45,
    worldSlot: 'slot-barn',
    modelId: 'decoration-windmill',
  },

  // Activities — things visitors can do; appeal like a decoration.
  // TODO(feel): the picnic table shares slot-green with the scarecrow; a later pass
  // decides whether activities get their own anchor or slots become multi.
  {
    itemId: 'act-picnic-table',
    category: 'activity',
    nameKey: 'shop.item.act-picnic-table',
    iconId: 'star',
    priceMinor: priceFromShare(0.03),
    visitorAppeal: 0.4,
    worldSlot: 'slot-green',
    modelId: 'decoration-picnic-table',
  },
];

/** World decoration slots (shared COMMON vocabulary). */
export const decorationSlots: readonly string[] = [
  'slot-gate',
  'slot-path-1',
  'slot-path-2',
  'slot-green',
  'slot-barn',
];

export function getShopItem(itemId: string): ShopItemDef | undefined {
  return shopItems.find((i) => i.itemId === itemId);
}

/**
 * The keeper's worn outfit from the inventory, whichever era saved it: the
 * per-slot record when present, else the legacy single costume mapped into
 * its slot. Never mutates the save — persistence writes `equippedOutfit`
 * the first time the child changes anything.
 */
export function outfitFromInventory(inventory: {
  equippedOutfit?: Partial<Record<NonNullable<ShopItemDef['costumeSlot']>, string | null>>;
  equippedCostume: string | null;
}): Partial<Record<NonNullable<ShopItemDef['costumeSlot']>, string | null>> {
  if (inventory.equippedOutfit) return inventory.equippedOutfit;
  const legacy = inventory.equippedCostume ? getShopItem(inventory.equippedCostume) : undefined;
  return legacy?.costumeSlot ? { [legacy.costumeSlot]: legacy.itemId } : {};
}
