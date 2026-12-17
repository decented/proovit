/**
 * Economy balance — the shop against the farm that pays for it.
 *
 * The shop is priced as a share of a month's takings (decisions.md E-10), so
 * these tests exist to stop the two drifting apart silently. If the visitor
 * model is retuned and nobody updates `feel.shop.referenceMonthlyTakingsMinor`,
 * every price in the game quietly becomes wrong — and because a child's real
 * pocket money is a share of the same takings, "wrong" means a household's
 * money, not just game feel.
 */

import { describe, expect, it } from 'vitest';

import { expectedDailyTakingsMinor } from '@core/economy/payments';
import { shopItems } from '@content/shop';
import { feel, learning } from '@tuning/index';

/** A well-kept mid-reputation farm: the reference the shop is priced against. */
function midFarm() {
  return {
    animals: Array.from({ length: 15 }, () => ({ trust: 0.8 })),
    reputationStars: 3,
    inventory: { placedDecorations: {} },
  } as never;
}

function midDay() {
  return { dayNumber: 10, visitorSeed: 'balance', cleanliness: 0.8, momentsEnjoyed: 2 } as never;
}

describe('the reference month', () => {
  it('matches what a mid-reputation farm actually takes', () => {
    const perDay = expectedDailyTakingsMinor(midDay(), midFarm(), shopItems);
    const month = perDay * 30;
    const reference = feel.shop.referenceMonthlyTakingsMinor;
    // Within 10%: the reference is a round number on purpose, but it must not
    // be allowed to wander away from the economy it is supposed to describe.
    expect(Math.abs(month - reference) / reference).toBeLessThan(0.1);
  });
});

describe('what the shop costs', () => {
  const perDay = expectedDailyTakingsMinor(midDay(), midFarm(), shopItems);
  const prices = shopItems.map((i) => i.priceMinor);

  it('always has something reachable inside a single day of takings', () => {
    expect(Math.min(...prices)).toBeLessThan(perDay);
  });

  it('always has something worth saving for across several days', () => {
    expect(Math.max(...prices)).toBeGreaterThan(perDay);
  });

  it('never prices an item beyond what a child can count out at the till', () => {
    const cap = learning.generator.settlementAmountMaxCoreMinor;
    for (const item of shopItems) {
      expect(item.priceMinor).toBeLessThanOrEqual(cap);
    }
  });

  it('cannot be bought out in a few days, and does not take a year either', () => {
    const catalogue = prices.reduce((a, b) => a + b, 0);
    const daysToOwnEverything = catalogue / perDay;
    // The floor is structural: with income and prices both capped by the
    // money-task magnitude ceiling, one item a day is the fastest the shop
    // can be cleared. Anything under a week means the choices are not real.
    expect(daysToOwnEverything).toBeGreaterThan(7);
    expect(daysToOwnEverything).toBeLessThan(30);
  });

  it('prices rise in steps a child can tell apart', () => {
    // Colour variants of one thing (four wellies, three caps) honestly cost
    // the same — a red welly is not dearer than a yellow one. Distinctness
    // is asked of everything that ISN'T a colour variant: the decorations
    // and activities, which compete for savings.
    const nonCostume = shopItems.filter((i) => i.category !== 'costume').map((i) => i.priceMinor);
    const sorted = [...new Set(nonCostume)].sort((a, b) => a - b);
    expect(sorted.length).toBe(nonCostume.length); // no two items cost the same
    for (const price of prices) expect(price % 5).toBe(0); // friendly at the till
  });
});
