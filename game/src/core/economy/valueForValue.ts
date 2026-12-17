/**
 * Pocket money, and the value-for-value ask — the REAL-money side.
 *
 * Two arrangements live here, and they are deliberately kept apart:
 *
 *  1. POCKET MONEY. The household may set a real amount behind the farm's
 *     pretend coins. The child earns it by playing, and loses part of it by
 *     spending in the farm shop — so a bench bought on the farm costs them
 *     something real. This money never comes near us. We only do the sums;
 *     the handover happens between a grown-up and a child, off-screen.
 *
 *  2. THE ASK. Little Acres is free and open source. If a household thinks it
 *     was worth something, they may give something — any amount, at any time,
 *     with no target, no accrual and no suggestion. Nothing signed, nothing
 *     owed. Giving nothing leaves them in exactly the same place.
 *
 * The two share a period only because the period is a convenient moment to
 * look at both. Neither figure is derived from the other.
 *
 * PURE module (architecture layer rules): no clock, no DOM, no rng, no
 * storage. `nowUtc` is always passed in so every path is testable and the
 * ledger is reproducible.
 *
 * MONEY MODEL (extends decisions.md A-11): the farm wallet is GBP pence and
 * never leaves the game. Pocket money is separate, real, and denominated in
 * the grown-up's chosen currency — the two are NEVER converted into each
 * other. The only bridge is `childSpentMinor`, which applies the SHARE of the
 * period's takings the child chose to spend as a share of what they earned —
 * a ratio, not an exchange rate.
 */

import type {
  Minor,
  PaymentMethodId,
  PledgePeriod,
  ValuePeriodRecord,
  ValuePledge,
} from '@core/types';

export const PLEDGE_SCHEMA_VERSION = 3;

const MS_PER_DAY = 86_400_000;

/** Period lengths in days. Deliberately round, not calendar-exact. */
export function periodDays(period: PledgePeriod): number {
  switch (period) {
    case 'weekly':
      return 7;
    case 'monthly':
      return 30;
    case 'quarterly':
      return 91;
  }
}

/**
 * UTC day key — the accrual grain (one build-up per real calendar day).
 * Plain integer division rather than a Date: this module stays free of the
 * clock and of anything with a local timezone in it.
 */
export function dayKeyUtc(utcMs: number): string {
  return String(Math.floor(utcMs / MS_PER_DAY));
}

/**
 * A fresh note. Amount starts at ZERO on purpose: nobody is opted in to
 * anything by installing the game. The period still runs from day one, so the
 * "here is where you'd settle up" moment arrives for every household — with
 * nothing to hand over unless they set an amount.
 */
export function createPledge(nowUtc: number, currencyCode = 'GBP'): ValuePledge {
  return {
    schemaVersion: PLEDGE_SCHEMA_VERSION,
    amountMinor: 0,
    currencyCode,
    period: 'monthly',
    periodStartUtc: nowUtc,
    daysPlayed: 0,
    lastAccrualDayKey: null,
    childShopSpendMinor: 0,
    childTakingsMinor: 0,
    expectedDailyTakingsMinor: 0,
    history: [],
  };
}

/**
 * Defensive rehydrate from meta storage: anything missing, corrupt or from a
 * future schema falls back to a sane field rather than throwing. A stored
 * pledge is a promise about money — it must never be able to break boot.
 */
export function normalisePledge(raw: unknown, nowUtc: number, currencyCode = 'GBP'): ValuePledge {
  const base = createPledge(nowUtc, currencyCode);
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<ValuePledge>;
  const period: PledgePeriod =
    r.period === 'weekly' || r.period === 'monthly' || r.period === 'quarterly'
      ? r.period
      : base.period;
  const amountMinor = nonNegative(r.amountMinor, 0);
  return {
    schemaVersion: PLEDGE_SCHEMA_VERSION,
    amountMinor,
    currencyCode: typeof r.currencyCode === 'string' ? r.currencyCode : base.currencyCode,
    period,
    periodStartUtc:
      typeof r.periodStartUtc === 'number' && Number.isFinite(r.periodStartUtc)
        ? r.periodStartUtc
        : nowUtc,
    daysPlayed: nonNegative(r.daysPlayed, 0),
    lastAccrualDayKey: typeof r.lastAccrualDayKey === 'string' ? r.lastAccrualDayKey : null,
    childShopSpendMinor: nonNegative(r.childShopSpendMinor, 0),
    childTakingsMinor: nonNegative(r.childTakingsMinor, 0),
    // Schema 1 and 2 earned pocket money by the calendar and never stored a
    // yardstick. Zero means "no expectation recorded yet", which reads as
    // nothing earned until the first farm day of the new arrangement sets it
    // — the safe direction: it can never invent money a household owes.
    expectedDailyTakingsMinor: nonNegative(r.expectedDailyTakingsMinor, 0),
    history: Array.isArray(r.history) ? r.history.map(normaliseRecord) : [],
  };
}

/**
 * A filed period. Schema 1 records had no pocket money in them — the amount
 * was a note about what to give US, and there was nothing to hand to a child.
 * Those records rehydrate with a handover of zero, which is exactly true of
 * them: no pocket money was ever owed under the old arrangement.
 */
function normaliseRecord(raw: unknown): ValuePeriodRecord {
  const r = (raw ?? {}) as Partial<ValuePeriodRecord>;
  return {
    startedUtc: nonNegative(r.startedUtc, 0),
    endedUtc: nonNegative(r.endedUtc, 0),
    pledgedMinor: nonNegative(r.pledgedMinor, 0),
    accruedMinor: nonNegative(r.accruedMinor, 0),
    handedToChildMinor: nonNegative(r.handedToChildMinor, 0),
    settledMinor: nonNegative(r.settledMinor, 0),
    method: typeof r.method === 'string' ? (r.method as PaymentMethodId) : 'none',
    currencyCode: typeof r.currencyCode === 'string' ? r.currencyCode : 'GBP',
    daysPlayed: nonNegative(r.daysPlayed, 0),
  };
}

/** Whole days of this period that have gone by. */
export function elapsedDays(pledge: ValuePledge, nowUtc: number): number {
  return Math.max(0, Math.floor((nowUtc - pledge.periodStartUtc) / MS_PER_DAY));
}

export function periodEndUtc(pledge: ValuePledge): number {
  return pledge.periodStartUtc + periodDays(pledge.period) * MS_PER_DAY;
}

export function daysLeftInPeriod(pledge: ValuePledge, nowUtc: number): number {
  return Math.max(0, periodDays(pledge.period) - elapsedDays(pledge, nowUtc));
}

/** The period has run its course — time to offer the settle-up. */
export function isSettlementDue(pledge: ValuePledge, nowUtc: number): boolean {
  return elapsedDays(pledge, nowUtc) >= periodDays(pledge.period);
}

/**
 * What a full period of play is WORTH in the value box, at this farm's
 * current form — the yardstick the child's real takings are measured against.
 */
export function expectedPeriodTakingsMinor(pledge: ValuePledge): Minor {
  return pledge.expectedDailyTakingsMinor * periodDays(pledge.period);
}

/**
 * What the child has earned, and the heart of the arrangement: it comes from
 * the GUESTS, not from us and not from a daily wage.
 *
 * The farm's visitors already run a value-for-value model of their own — some
 * leave a few pence, some leave nothing at all and are welcome anyway, some
 * come back and settle for two visits at once. The child counts that box at
 * the end of every farm day. This function does nothing more than carry that
 * same money out into the real world at a fixed rate:
 *
 *     earned = amount × (what the guests actually left ÷ what a full period
 *                        of play is worth)
 *
 * So the shape the household was promised holds — play every day and the
 * takings land near a full period's worth, so they earn near the whole
 * amount; play half the days and they earn about half — while the figure
 * itself wobbles the way a tip jar wobbles. A generous week really is worth
 * more than a thin one. Nobody is paid for turning up.
 *
 * Capped at the set amount: the grown-up budgeted a figure and must never be
 * surprised by a bill above it. A lucky month reaches the ceiling sooner, it
 * does not go through it.
 */
export function pocketEarnedMinor(pledge: ValuePledge): Minor {
  const expected = expectedPeriodTakingsMinor(pledge);
  if (expected <= 0 || pledge.amountMinor <= 0) return 0;
  const share = Math.min(1, pledge.childTakingsMinor / expected);
  return Math.min(pledge.amountMinor, Math.round(pledge.amountMinor * share));
}

/**
 * A farm day finished. Counts at most once per real calendar day.
 *
 * `expectedTodayMinor` is what a typical day at this farm is worth right now
 * (payments.expectedDailyTakingsMinor). It is folded into a running mean over
 * the days actually played rather than simply replacing the old figure: a
 * farm whose reputation climbs mid-period would otherwise raise the bar
 * retroactively and quietly shrink what the child had already earned.
 */
export function accrueForPlayedDay(
  pledge: ValuePledge,
  nowUtc: number,
  expectedTodayMinor: Minor,
): ValuePledge {
  const key = dayKeyUtc(nowUtc);
  if (pledge.lastAccrualDayKey === key) return pledge;
  const today = nonNegative(expectedTodayMinor, 0);
  const meanExpected =
    pledge.daysPlayed <= 0
      ? today
      : Math.round(
          (pledge.expectedDailyTakingsMinor * pledge.daysPlayed + today) / (pledge.daysPlayed + 1),
        );
  return {
    ...pledge,
    daysPlayed: pledge.daysPlayed + 1,
    lastAccrualDayKey: key,
    expectedDailyTakingsMinor: meanExpected,
  };
}

/**
 * The coins to actually hand over. Real pocket money is handed across in
 * real coins, and a child who has just counted a value box full of them can
 * count these too — the whole point of doing it this way rather than as a
 * number on a screen. Largest first, which is also how a bank of mum and dad
 * would break it down.
 */
export interface CoinCount {
  denominationMinor: Minor;
  count: number;
}

export function coinBreakdown(
  amountMinor: Minor,
  denominationsMinor: readonly Minor[],
): readonly CoinCount[] {
  let left = Math.max(0, Math.round(amountMinor));
  const out: CoinCount[] = [];
  for (const denomination of [...denominationsMinor].sort((a, b) => b - a)) {
    if (denomination <= 0 || left < denomination) continue;
    const count = Math.floor(left / denomination);
    left -= count * denomination;
    out.push({ denominationMinor: denomination, count });
  }
  return out;
}

/** The grown-up changed the terms. What has been earned clamps to the new ceiling. */
export function setPledgeTerms(
  pledge: ValuePledge,
  terms: Partial<Pick<ValuePledge, 'amountMinor' | 'currencyCode' | 'period'>>,
): ValuePledge {
  const amountMinor = nonNegative(terms.amountMinor ?? pledge.amountMinor, pledge.amountMinor);
  return {
    ...pledge,
    amountMinor,
    currencyCode: terms.currencyCode ?? pledge.currencyCode,
    period: terms.period ?? pledge.period,
  };
}

/** The child bought something in the farm shop (farm pence). */
export function recordShopSpend(pledge: ValuePledge, farmMinor: Minor): ValuePledge {
  return { ...pledge, childShopSpendMinor: pledge.childShopSpendMinor + nonNegative(farmMinor, 0) };
}

/** The value box was counted up and banked (farm pence). */
export function recordTakings(pledge: ValuePledge, farmMinor: Minor): ValuePledge {
  return { ...pledge, childTakingsMinor: pledge.childTakingsMinor + nonNegative(farmMinor, 0) };
}

/**
 * What the child spent of their own pocket money, by spending that share of
 * the farm's takings in the farm shop.
 *
 * Real money, in the grown-up's currency, and it comes OFF the handover —
 * that is the lesson. The shop items themselves are free and always were; no
 * in-app purchase exists and nothing is ever charged to anyone. What changes
 * is only how much of their own allowance the child has left.
 */
export function childSpentMinor(pledge: ValuePledge): Minor {
  const earned = pocketEarnedMinor(pledge);
  if (pledge.childTakingsMinor <= 0 || earned <= 0) return 0;
  const share = Math.min(1, pledge.childShopSpendMinor / pledge.childTakingsMinor);
  return Math.min(earned, Math.round(earned * share));
}

/** What the grown-up owes the child right now: earned, less what they spent. */
export function pocketDueMinor(pledge: ValuePledge): Minor {
  return Math.max(0, pocketEarnedMinor(pledge) - childSpentMinor(pledge));
}

export interface SettleUpInput {
  /** Pocket money handed to the child. Household business; never ours. */
  handedToChildMinor: Minor;
  /** What the grown-up chose to give US. Zero is a first-class answer. */
  settledMinor: Minor;
  method: PaymentMethodId;
  nowUtc: number;
}

/**
 * Closes the period: files the record, opens a fresh one from `nowUtc`. The
 * shop/takings counters and the build-up reset; the standing amount, period
 * and currency carry over untouched.
 */
export function settleUp(pledge: ValuePledge, input: SettleUpInput): ValuePledge {
  const record: ValuePeriodRecord = {
    startedUtc: pledge.periodStartUtc,
    endedUtc: input.nowUtc,
    pledgedMinor: pledge.amountMinor,
    accruedMinor: pocketEarnedMinor(pledge),
    handedToChildMinor: nonNegative(input.handedToChildMinor, 0),
    settledMinor: nonNegative(input.settledMinor, 0),
    method: input.method,
    currencyCode: pledge.currencyCode,
    daysPlayed: pledge.daysPlayed,
  };
  return {
    ...pledge,
    periodStartUtc: input.nowUtc,
    daysPlayed: 0,
    lastAccrualDayKey: null,
    childShopSpendMinor: 0,
    childTakingsMinor: 0,
    history: [...pledge.history, record],
  };
}

/**
 * Given to US, all periods together. Deliberately has no pocket-money twin on
 * the same footing: what a household hands its own child is not our ledger to
 * total up and show back to them.
 */
export function totalSettledMinor(pledge: ValuePledge): Minor {
  return pledge.history.reduce((sum, record) => sum + record.settledMinor, 0);
}

function nonNegative(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : fallback;
}
