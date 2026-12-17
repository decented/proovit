/**
 * Purchase log — what the child chose to buy, and when, with the price
 * actually paid. This is the record that makes "in-game purchases save the
 * parent money" checkable rather than merely claimed (grown-ups' area,
 * spec §17).
 *
 * Pure module: no clock, no DOM (core has no Date.now() — every `atUtc` is a
 * parameter, supplied by the caller from the injected clock). `recordPurchase`
 * never mutates its input and rings the buffer at `maxEntries` so the log can
 * never grow without bound across a long-lived save.
 *
 * Every site in the game that trades money for goods
 * (adds to `owned` or `unlockedSpecies` in exchange for a wallet debit):
 *
 *  - the shop (src/ui/overlays/shop.ts, wired in src/app/game.ts openShop's
 *    `onPurchase`): `inventory.owned` gains an itemId for `item.priceMinor`
 *    — the price actually debited, never what the child tendered at the
 *    coin tray (change is handed back, not spent);
 *  - the expansion / pond offer (src/app/game.ts interactExpansionPlot →
 *    openPondOffer, via core/economy/expansion.ts applyExpansionPurchase):
 *    `unlockedSpecies` gains a speciesId for the registry's
 *    `unlockRequirements.priceMinor`.
 *
 * The wholesaler (src/ui/overlays/wholesaler.ts) is NOT a money-for-goods
 * site: its catalogue (src/content/wholesaler.ts) carries no price by
 * design — "supplies are provided value-for-value in the fiction, so
 * ordering is a LOGISTICS task... never a financial drain: no prices here by
 * design" — so committing an order never touches the wallet. `kind` keeps
 * 'wholesaler' reserved for if that design ever changes, but no site
 * produces it today; only 'shop' and 'expansion' are ever recorded.
 */

import type { Minor } from '@core/types';

export interface PurchaseRecord {
  itemId: string;
  kind: 'shop' | 'wholesaler' | 'expansion';
  priceMinor: Minor;
  dayNumber: number;
  atUtc: number;
}

/**
 * Appends `record` to `log`, ringing the buffer at `maxEntries` (the oldest
 * entries drop off the front). Always returns a new array — never mutates
 * `log`.
 */
export function recordPurchase(
  log: readonly PurchaseRecord[],
  record: PurchaseRecord,
  maxEntries: number,
): readonly PurchaseRecord[] {
  const appended = [...log, record];
  return appended.length > maxEntries
    ? appended.slice(appended.length - maxEntries)
    : appended;
}

/**
 * The shop's record: `priceMinor` must be the amount actually debited from
 * the wallet (from `purchase()`'s outcome / the item's list price — never
 * what was tendered before change).
 */
export function shopPurchaseRecord(
  itemId: string,
  priceMinor: Minor,
  dayNumber: number,
  atUtc: number,
): PurchaseRecord {
  return { itemId, kind: 'shop', priceMinor, dayNumber, atUtc };
}

/**
 * The expansion plot's record: a species unlock, for the registry's
 * `unlockRequirements.priceMinor` (the exact amount `applyExpansionPurchase`
 * debits — the offer can never fire below that price; see expansion.ts).
 */
export function expansionPurchaseRecord(
  speciesId: string,
  priceMinor: Minor,
  dayNumber: number,
  atUtc: number,
): PurchaseRecord {
  return { itemId: speciesId, kind: 'expansion', priceMinor, dayNumber, atUtc };
}
