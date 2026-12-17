/**
 * Purchase log tests — what the child chose, and when. This is the record
 * that makes "in-game purchases save the parent money" checkable rather than
 * merely claimed.
 */

import { describe, expect, it } from 'vitest';

import {
  expansionPurchaseRecord,
  recordPurchase,
  shopPurchaseRecord,
  type PurchaseRecord,
} from '@core/economy/purchaseLog';

const MAX = 200;

function rec(over: Partial<PurchaseRecord> = {}): PurchaseRecord {
  return {
    itemId: 'costume-straw-hat',
    kind: 'shop',
    priceMinor: 120,
    dayNumber: 3,
    atUtc: 1_000,
    ...over,
  };
}

describe('purchase log', () => {
  it('appends in order', () => {
    let log = recordPurchase([], rec({ itemId: 'a' }), MAX);
    log = recordPurchase(log, rec({ itemId: 'b' }), MAX);
    expect(log.map((r) => r.itemId)).toEqual(['a', 'b']);
  });

  it('keeps the price actually paid', () => {
    const log = recordPurchase([], rec({ priceMinor: 250 }), MAX);
    expect(log[0]!.priceMinor).toBe(250);
  });

  it('records repeat purchases of the same item separately', () => {
    let log = recordPurchase([], rec({ atUtc: 1 }), MAX);
    log = recordPurchase(log, rec({ atUtc: 2 }), MAX);
    expect(log.length).toBe(2);
  });

  it('rings the buffer rather than growing without bound', () => {
    let log: readonly PurchaseRecord[] = [];
    for (let i = 0; i < 250; i += 1) log = recordPurchase(log, rec({ atUtc: i }), MAX);
    expect(log.length).toBe(MAX);
    expect(log[log.length - 1]!.atUtc).toBe(249);
  });

  it('never mutates the log it is given', () => {
    const log = recordPurchase([], rec(), MAX);
    const snapshot = JSON.stringify(log);
    recordPurchase(log, rec({ itemId: 'other' }), MAX);
    expect(JSON.stringify(log)).toBe(snapshot);
  });
});

/**
 * One test per money-for-goods site found in an enumeration of the
 * game's purchase paths — proving each site's record-shaping logic is correct, so
 * a purchase path can't silently log the wrong kind or the wrong amount.
 *
 * `game.ts` calls these same builder functions at the point of sale (shop's
 * `onPurchase`) and at the pond-build offer (`applyExpansionPurchase`'s
 * caller) — see src/app/game.ts. The wholesaler (src/ui/overlays/wholesaler.ts)
 * has no site here because ordering supplies never debits the wallet: its
 * catalogue (src/content/wholesaler.ts) is priceless by design ("a LOGISTICS
 * task... never a financial drain").
 */
describe('purchase log — site records', () => {
  it('shop: records the price actually debited, not what was tendered at the coin tray', () => {
    const record = shopPurchaseRecord('costume-straw-hat', 120, 3, 1_000);
    expect(record).toEqual({
      itemId: 'costume-straw-hat',
      kind: 'shop',
      priceMinor: 120,
      dayNumber: 3,
      atUtc: 1_000,
    });
  });

  it('expansion: records the species unlocked, for the registry price', () => {
    const record = expansionPurchaseRecord('duck', 5_000, 7, 2_000);
    expect(record).toEqual({
      itemId: 'duck',
      kind: 'expansion',
      priceMinor: 5_000,
      dayNumber: 7,
      atUtc: 2_000,
    });
  });

  it('site records append onto an existing log unchanged by kind', () => {
    let log: readonly PurchaseRecord[] = [];
    log = recordPurchase(log, shopPurchaseRecord('hat', 120, 1, 10), MAX);
    log = recordPurchase(log, expansionPurchaseRecord('duck', 5_000, 2, 20), MAX);
    expect(log.map((r) => r.kind)).toEqual(['shop', 'expansion']);
  });
});
