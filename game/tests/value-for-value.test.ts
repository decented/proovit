/**
 * Pocket money and the ask — the real-money side.
 *
 * The properties that matter here are ethical as much as arithmetic: nobody
 * is opted in, the money comes from the GUESTS rather than from turning up,
 * a household is never surprised by a figure above the one it set, the farm
 * shop is never a charge to anyone, and giving us nothing leaves the
 * household in exactly the same place as giving everything.
 */

import { describe, expect, it } from 'vitest';

import {
  accrueForPlayedDay,
  childSpentMinor,
  coinBreakdown,
  createPledge,
  dayKeyUtc,
  daysLeftInPeriod,
  elapsedDays,
  expectedPeriodTakingsMinor,
  isSettlementDue,
  normalisePledge,
  periodDays,
  pocketDueMinor,
  pocketEarnedMinor,
  recordShopSpend,
  recordTakings,
  setPledgeTerms,
  settleUp,
  totalSettledMinor,
} from '@core/economy/valueForValue';

const DAY = 86_400_000;
const T0 = 1_700_000_000_000; // fixed epoch — no clock in these tests

/** What a typical day is worth at a mid-reputation farm, in farm pence. */
const TYPICAL_DAY = 1650;

/** A £5-a-month household, period started at T0. */
function fiver() {
  return setPledgeTerms(createPledge(T0), { amountMinor: 500, period: 'monthly' });
}

/**
 * Play `days` consecutive farm days, banking `takingsPerDay` each time.
 * `expectedPerDay` is what a typical day at the farm was worth — equal to
 * the takings unless a test is deliberately exploring luck.
 */
function play(
  pledge: ReturnType<typeof fiver>,
  days: number,
  takingsPerDay = TYPICAL_DAY,
  expectedPerDay = TYPICAL_DAY,
) {
  let next = pledge;
  for (let d = 0; d < days; d++) {
    next = accrueForPlayedDay(next, T0 + d * DAY, expectedPerDay);
    next = recordTakings(next, takingsPerDay);
  }
  return next;
}

describe('the standing note', () => {
  it('starts at nothing — installing the game opts nobody in', () => {
    const pledge = createPledge(T0);
    expect(pledge.amountMinor).toBe(0);
    expect(pocketEarnedMinor(pledge)).toBe(0);
    expect(pledge.history).toEqual([]);
  });

  it('earns nothing at all when no amount is set, however good the takings', () => {
    const pledge = play(createPledge(T0), 40);
    expect(pocketEarnedMinor(pledge)).toBe(0);
    expect(pocketDueMinor(pledge)).toBe(0);
    expect(pledge.daysPlayed).toBe(40);
  });

  it('period lengths are the round ones the copy promises', () => {
    expect(periodDays('weekly')).toBe(7);
    expect(periodDays('monthly')).toBe(30);
    expect(periodDays('quarterly')).toBe(91);
  });
});

describe('the money comes from the guests', () => {
  it('a full period of typical days earns about the whole amount', () => {
    const pledge = play(fiver(), 30);
    expect(expectedPeriodTakingsMinor(pledge)).toBe(TYPICAL_DAY * 30);
    expect(pocketEarnedMinor(pledge)).toBe(500);
  });

  it('half the days earns about half', () => {
    expect(pocketEarnedMinor(play(fiver(), 15))).toBe(250);
    expect(pocketEarnedMinor(play(fiver(), 6))).toBe(100);
  });

  it('is not a wage: the same days can be worth more or less', () => {
    // Twenty days played either way. What differs is only what the guests
    // chose to leave — which is the whole point of a value-for-value farm.
    const generous = play(fiver(), 20, Math.round(TYPICAL_DAY * 1.3), TYPICAL_DAY);
    const thin = play(fiver(), 20, Math.round(TYPICAL_DAY * 0.7), TYPICAL_DAY);
    expect(generous.daysPlayed).toBe(thin.daysPlayed);
    expect(pocketEarnedMinor(generous)).toBeGreaterThan(pocketEarnedMinor(thin));
    expect(pocketEarnedMinor(generous)).toBe(433); // 20/30 × 1.3 ≈ 87%
    expect(pocketEarnedMinor(thin)).toBe(233);
  });

  it('a quiet day in the box earns nothing extra, however long they play', () => {
    const nobodyGave = play(fiver(), 30, 0, TYPICAL_DAY);
    expect(nobodyGave.daysPlayed).toBe(30);
    expect(pocketEarnedMinor(nobodyGave)).toBe(0);
  });

  it('never passes the amount the grown-up set, however lucky the month', () => {
    const lucky = play(fiver(), 30, TYPICAL_DAY * 4, TYPICAL_DAY);
    expect(pocketEarnedMinor(lucky)).toBe(500);
    expect(pocketDueMinor(lucky)).toBe(500);
  });

  it('earns nothing before the first farm day sets a yardstick', () => {
    // No expectation recorded yet: takings alone cannot conjure a figure.
    const noYardstick = recordTakings(fiver(), 9999);
    expect(expectedPeriodTakingsMinor(noYardstick)).toBe(0);
    expect(pocketEarnedMinor(noYardstick)).toBe(0);
  });

  it('a growing farm does not raise the bar retroactively', () => {
    // Ten quiet days, then ten on a much better farm. The yardstick is the
    // running mean over days played, so the early days are not devalued.
    let pledge = play(fiver(), 10, 1000, 1000);
    for (let d = 10; d < 20; d++) {
      pledge = accrueForPlayedDay(pledge, T0 + d * DAY, 3000);
      pledge = recordTakings(pledge, 3000);
    }
    expect(pledge.expectedDailyTakingsMinor).toBe(2000); // mean of 1000 and 3000
    expect(pledge.childTakingsMinor).toBe(40_000);
  });

  it('only counts a day once per real calendar day, however much is played', () => {
    let pledge = accrueForPlayedDay(fiver(), T0 + 3 * DAY, TYPICAL_DAY);
    const afterFirst = pledge;
    pledge = accrueForPlayedDay(pledge, T0 + 3 * DAY + 60_000, TYPICAL_DAY);
    expect(pledge).toEqual(afterFirst);
    expect(pledge.daysPlayed).toBe(1);
  });

  it('a shorter period needs less in the box to fill up', () => {
    const weekly = setPledgeTerms(fiver(), { period: 'weekly' });
    expect(pocketEarnedMinor(play(weekly, 7))).toBe(500);
    expect(expectedPeriodTakingsMinor(play(weekly, 7))).toBe(TYPICAL_DAY * 7);
  });

  it('lowering the amount mid-period lowers the figure, never owes the difference', () => {
    let pledge = play(fiver(), 30);
    expect(pocketEarnedMinor(pledge)).toBe(500);
    pledge = setPledgeTerms(pledge, { amountMinor: 100 });
    expect(pocketEarnedMinor(pledge)).toBe(100);
  });

  it('day keys are timezone-free integers, one per 24h', () => {
    expect(dayKeyUtc(T0)).toBe(dayKeyUtc(T0 + 60_000));
    expect(dayKeyUtc(T0)).not.toBe(dayKeyUtc(T0 + DAY));
  });
});

describe('when the period is up', () => {
  it('is due exactly at the end of the period, not before', () => {
    const pledge = fiver();
    expect(elapsedDays(pledge, T0 + 29 * DAY)).toBe(29);
    expect(isSettlementDue(pledge, T0 + 29 * DAY)).toBe(false);
    expect(isSettlementDue(pledge, T0 + 30 * DAY)).toBe(true);
    expect(daysLeftInPeriod(pledge, T0 + 25 * DAY)).toBe(5);
    expect(daysLeftInPeriod(pledge, T0 + 99 * DAY)).toBe(0);
  });

  it('comes round on the calendar even for a farm nobody played', () => {
    expect(isSettlementDue(fiver(), T0 + 31 * DAY)).toBe(true);
  });
});

describe('what the farm shop costs them', () => {
  it('comes off the handover — real things cost real money', () => {
    let pledge = play(fiver(), 30); // £5.00 earned
    pledge = recordShopSpend(pledge, Math.round(pledge.childTakingsMinor / 4));
    expect(childSpentMinor(pledge)).toBe(125); // a quarter of £5.00
    expect(pocketDueMinor(pledge)).toBe(375);
    // What they earned is untouched: the shop is a choice, not a charge.
    expect(pocketEarnedMinor(pledge)).toBe(500);
  });

  it('is zero before anything is earned or spent', () => {
    expect(childSpentMinor(fiver())).toBe(0);
    expect(childSpentMinor(recordTakings(fiver(), 1000))).toBe(0);
    expect(pocketDueMinor(fiver())).toBe(0);
  });

  it('floors at nothing owed — a child can never end up owing anyone', () => {
    let pledge = play(fiver(), 30);
    pledge = recordShopSpend(pledge, 9_999_999);
    expect(childSpentMinor(pledge)).toBe(pocketEarnedMinor(pledge));
    expect(pocketDueMinor(pledge)).toBe(0);
  });

  it('spending nothing takes home the lot', () => {
    expect(pocketDueMinor(play(fiver(), 30))).toBe(500);
  });
});

describe('handing it over in coins', () => {
  const GBP = [1, 2, 5, 10, 20, 50, 100, 200];

  it('breaks an amount into real coins, largest first', () => {
    expect(coinBreakdown(259, GBP)).toEqual([
      { denominationMinor: 200, count: 1 },
      { denominationMinor: 50, count: 1 },
      { denominationMinor: 5, count: 1 },
      { denominationMinor: 2, count: 2 },
    ]);
  });

  it('always adds back up to exactly the amount', () => {
    for (const amount of [0, 1, 7, 63, 99, 100, 487, 1234]) {
      const total = coinBreakdown(amount, GBP).reduce(
        (sum, c) => sum + c.denominationMinor * c.count,
        0,
      );
      expect(total).toBe(amount);
    }
  });

  it('gives nothing back for nothing, and never a negative coin', () => {
    expect(coinBreakdown(0, GBP)).toEqual([]);
    expect(coinBreakdown(-500, GBP)).toEqual([]);
  });

  it('copes with a currency that has no small change', () => {
    expect(coinBreakdown(7, [1])).toEqual([{ denominationMinor: 1, count: 7 }]);
  });
});

describe('settling up', () => {
  it('files both figures and opens a fresh period', () => {
    let pledge = play(fiver(), 30);
    pledge = recordShopSpend(pledge, Math.round(pledge.childTakingsMinor / 4));
    const settledAt = T0 + 30 * DAY;
    pledge = settleUp(pledge, {
      handedToChildMinor: 375,
      settledMinor: 500,
      method: 'card',
      nowUtc: settledAt,
    });

    expect(pledge.history).toHaveLength(1);
    expect(pledge.history[0]).toMatchObject({
      pledgedMinor: 500,
      accruedMinor: 500,
      handedToChildMinor: 375,
      settledMinor: 500,
      method: 'card',
      daysPlayed: 30,
    });
    // Fresh period, counters cleared, terms carried over untouched.
    expect(pledge.periodStartUtc).toBe(settledAt);
    expect(pledge.daysPlayed).toBe(0);
    expect(pledge.childShopSpendMinor).toBe(0);
    expect(pledge.childTakingsMinor).toBe(0);
    expect(pocketEarnedMinor(pledge)).toBe(0);
    expect(pledge.amountMinor).toBe(500);
    expect(isSettlementDue(pledge, settledAt)).toBe(false);
  });

  it('giving us nothing leaves the household in exactly the same place', () => {
    const built = play(fiver(), 30);
    const at = T0 + 30 * DAY;
    const paid = settleUp(built, {
      handedToChildMinor: 500,
      settledMinor: 500,
      method: 'card',
      nowUtc: at,
    });
    const nothing = settleUp(built, {
      handedToChildMinor: 500,
      settledMinor: 0,
      method: 'none',
      nowUtc: at,
    });
    const strip = (p: typeof paid) => ({ ...p, history: [] });
    expect(strip(nothing)).toEqual(strip(paid));
    expect(nothing.history[0]?.settledMinor).toBe(0);
  });

  it('accepts more than was earned, and totals only what came to us', () => {
    let pledge = play(fiver(), 30);
    pledge = settleUp(pledge, {
      handedToChildMinor: 500,
      settledMinor: 2000,
      method: 'lightning',
      nowUtc: T0 + 30 * DAY,
    });
    pledge = settleUp(pledge, {
      handedToChildMinor: 17,
      settledMinor: 300,
      method: 'bank',
      nowUtc: T0 + 61 * DAY,
    });
    expect(totalSettledMinor(pledge)).toBe(2300);
  });
});

describe('rehydrating a stored note', () => {
  it('survives absent, corrupt and hostile records without throwing', () => {
    for (const raw of [null, undefined, 42, 'nope', [], { amountMinor: -5 }]) {
      const pledge = normalisePledge(raw, T0);
      expect(pledge.amountMinor).toBeGreaterThanOrEqual(0);
      expect(pledge.period).toBe('monthly');
      expect(pledge.history).toEqual([]);
    }
  });

  it('keeps a good record intact', () => {
    let pledge = play(fiver(), 5);
    pledge = settleUp(pledge, {
      handedToChildMinor: 60,
      settledMinor: 250,
      method: 'paypal',
      nowUtc: T0 + 30 * DAY,
    });
    const round = normalisePledge(JSON.parse(JSON.stringify(pledge)), T0 + 31 * DAY);
    expect(round).toEqual(pledge);
  });

  it('an older stored note earns nothing until a farm day sets the yardstick', () => {
    // Schemas 1 and 2 paid by the calendar and stored no expectation. Reading
    // one must never invent a figure a household is told it owes.
    const old = {
      schemaVersion: 2,
      amountMinor: 500,
      accruedMinor: 500,
      childTakingsMinor: 40_000,
      history: [{ pledgedMinor: 500, accruedMinor: 500, settledMinor: 500, method: 'card' }],
    };
    const pledge = normalisePledge(old, T0);
    expect(pledge.schemaVersion).toBe(3);
    expect(pledge.expectedDailyTakingsMinor).toBe(0);
    expect(pocketEarnedMinor(pledge)).toBe(0);
    expect(pledge.history[0]?.handedToChildMinor).toBe(0);
    expect(pledge.history[0]?.settledMinor).toBe(500);
  });
});
