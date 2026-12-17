/**
 * Visitor payments — the value-for-value engine (farm-park-game-design.md §4.1).
 *
 * PURE and SEEDED (motivation brief D7): identical (day, save, registry)
 * inputs produce identical payments, forever. Per-visitor texture comes from
 * a deterministic RNG stream forked from `day.visitorSeed`, bounded by
 * `feel.payments.variationBand`. No Math.random, no clock — this is a
 * legible consequence of visible care, never a slot machine.
 *
 * Amounts are additionally SNAPPED to a small set of friendly values so the
 * settlement's grouped tier ("3 visitors each left £2.50") clusters cleanly
 * — richer arithmetic by construction, not by accident.
 */

import type {
  GameDayState,
  Minor,
  ShopItemDef,
  VisitorContribution,
  VisitorTurnout,
  WorldSave,
} from '@core/types';
import { createRng } from '@core/rng';
import { feel, learning } from '@tuning/index';

/** Average animal trust — the animals' side of husbandry. */
export function happinessOf(save: WorldSave): number {
  if (save.animals.length === 0) return 0.5;
  const total = save.animals.reduce((sum, a) => sum + a.trust, 0);
  return clamp01(total / save.animals.length);
}

/**
 * Decoration appeal with diminishing returns: 1 − Π(1 − appeal). A second
 * windmill helps less than the first; the score can approach but never
 * exceed 1.
 */
export function decorationScore(
  placedItemIds: readonly string[],
  shopItems: readonly ShopItemDef[],
): number {
  let remainder = 1;
  for (const itemId of placedItemIds) {
    const def = shopItems.find((i) => i.itemId === itemId);
    if (def) remainder *= 1 - clamp01(def.visitorAppeal);
  }
  return 1 - remainder;
}

/**
 * Everything on display, whichever era placed it: legacy slot decorations
 * plus the freely placed items. Visitors don't care who chose the spot.
 */
export function displayedItemIds(inventory: WorldSave['inventory']): readonly string[] {
  return [
    ...Object.keys(inventory.placedDecorations),
    ...(inventory.placedItems ?? []).map((p) => p.itemId),
  ];
}

/** Weighted husbandry score in 0..1 (weights from feel.payments; moments capped). */
export function husbandryScore(
  day: GameDayState,
  save: WorldSave,
  shopItems: readonly ShopItemDef[],
): number {
  const p = feel.payments;
  const moments = Math.min(day.momentsEnjoyed, p.maxMomentsCounted) / p.maxMomentsCounted;
  return clamp01(
    p.happinessWeight * happinessOf(save) +
      p.cleanlinessWeight * clamp01(day.cleanliness) +
      p.decorationsWeight * decorationScore(displayedItemIds(save.inventory), shopItems) +
      p.momentsWeight * moments,
  );
}

/**
 * Visitors today, from reputation stars (feel.visitors).
 *
 * Defensive by design: `Math.min/Math.max` propagate NaN rather than clamping
 * it, so a corrupt star rating used to index the table with NaN and return
 * `undefined` — which emptied the value box the child was about to count.
 * The save validator now rejects such a record (persistence/db.ts), and this
 * degrades to the quietest farm rather than to nothing whatever reaches it.
 */
export function visitorCountFor(save: WorldSave): number {
  return feel.visitors.countByReputation[reputationIndex(save, feel.visitors.countByReputation.length)]!;
}

/**
 * Star rating as a safe array index. Shared by every reputation-keyed table
 * so none of them can be indexed with NaN or read off its own end.
 */
function reputationIndex(save: WorldSave, length: number): number {
  const stars = Number.isFinite(save.reputationStars) ? Math.round(save.reputationStars) : 1;
  return Math.min(Math.max(stars - 1, 0), length - 1);
}

/**
 * Mean payment per visitor before per-visitor variation. Husbandry maps
 * linearly onto 0.5×..1.5× of the reputation base.
 * TODO(feel): the 0.5+h mapping shape (how much a neglected farm still pays) is
 * a generosity-feel decision — mechanism here, curve tunable there.
 */
export function paymentMeanMinor(
  day: GameDayState,
  save: WorldSave,
  shopItems: readonly ShopItemDef[],
): Minor {
  const base =
    feel.payments.baseByReputationMinor[
      reputationIndex(save, feel.payments.baseByReputationMinor.length)
    ]!;
  let mean = base * (0.5 + husbandryScore(day, save, shopItems));
  // Keep the settlement total inside the core-tier magnitude cap so the
  // totalling task always fits the child's number range (generator brief).
  const cap = learning.generator.settlementAmountMaxCoreMinor;
  const visitors = visitorCountFor(save);
  const maxMean = cap / (visitors * (1 + feel.payments.variationBand));
  if (mean > maxMean) mean = maxMean;
  return Math.max(10, Math.round(mean));
}

/**
 * The friendly amounts visitors choose between today: up to three distinct
 * values inside the variation band, snapped to a round step so grouped
 * settlement totals cluster cleanly.
 */
export function paymentCandidatesMinor(meanMinor: Minor): readonly Minor[] {
  const band = feel.payments.variationBand;
  const lo = Math.ceil(meanMinor * (1 - band));
  const hi = Math.floor(meanMinor * (1 + band));
  const step = meanMinor >= 200 ? 50 : meanMinor >= 50 ? 10 : 5;
  const values = new Set<Minor>();
  for (const target of [lo, meanMinor, hi]) {
    let snapped = Math.round(target / step) * step;
    if (snapped < lo) snapped += step;
    if (snapped > hi) snapped -= step;
    if (snapped >= lo && snapped <= hi && snapped > 0) values.add(snapped);
  }
  if (values.size === 0) values.add(Math.max(1, meanMinor));
  return [...values].sort((a, b) => a - b);
}

/**
 * Who came, and what each of them did — the value-for-value model made
 * literal (farm-park-game-design.md §4.1). Everyone gets in free; some leave something,
 * some leave nothing and come back another day to settle for both visits.
 *
 * Pure and seeded like everything else here: same (day, save, registry) in,
 * same turnout out, forever.
 *
 * Two invariants keep the settlement honest and unstuck:
 *  - at least `feel.payments.minGiversPerDay` visitors always give, so the
 *    value box is never empty and the counting task always has coins;
 *  - the day's total never passes the core-tier magnitude cap, so a returner
 *    leaving double can't push the totalling task out of the child's range.
 */
export function computeVisitorTurnout(
  day: GameDayState,
  save: WorldSave,
  shopItems: readonly ShopItemDef[],
): VisitorTurnout {
  const p = feel.payments;
  const mean = paymentMeanMinor(day, save, shopItems);
  const candidates = paymentCandidatesMinor(mean);
  const rng = createRng(day.visitorSeed, 'visitor-payments');
  const count = visitorCountFor(save);
  const cap = learning.generator.settlementAmountMaxCoreMinor;

  // Pass 1: who gives at all. The FIRST arrivals are held as givers whatever
  // the roll says, so the minimum is met without ever re-rolling the stream.
  const minGivers = Math.min(count, Math.max(1, p.minGiversPerDay));
  const gives: boolean[] = [];
  for (let i = 0; i < count; i++) {
    const roll = rng.fork(`turnout-${i}`).next();
    gives.push(i < minGivers ? true : roll >= p.firstVisitShare);
  }

  // Pass 2: amounts. A returner leaves double — but only while the day's
  // total still fits under the cap WITH the visitors still to come budgeted
  // at their dearest, so an early double can never squeeze a later one out.
  // Fixed iteration order, so the result stays deterministic.
  const dearest = candidates[candidates.length - 1]!;
  const contributions: VisitorContribution[] = [];
  let total = 0;
  let giversLeft = gives.filter(Boolean).length;
  for (let i = 0; i < count; i++) {
    const visitorId = `visitor-${i + 1}`;
    if (!gives[i]) {
      contributions.push({ visitorId, amountMinor: 0, kind: 'first-visit' });
      continue;
    }
    giversLeft -= 1;
    const stream = rng.fork(`visitor-${i}`);
    const base = stream.pick(candidates);
    // A return visit needs a previous trading day. Overnight idle time or
    // reopening yesterday’s unfinished visit cannot increase the box.
    const returning =
      (save.daysCompleted ?? save.totalsHistory.length) > 0 &&
      stream.next() < p.returnVisitShare &&
      total + base * 2 + giversLeft * dearest <= cap;
    const amountMinor = returning ? base * 2 : base;
    total += amountMinor;
    contributions.push({
      visitorId,
      amountMinor,
      kind: returning ? 'came-back' : 'left-something',
    });
  }

  return {
    contributions,
    cameCount: count,
    gaveCount: contributions.filter((c) => c.amountMinor > 0).length,
    firstVisitCount: contributions.filter((c) => c.kind === 'first-visit').length,
    cameBackCount: contributions.filter((c) => c.kind === 'came-back').length,
  };
}

/**
 * What actually landed in the value box: the amounts, in arrival order.
 * (EconomyPort.computeVisitorPayments is a closure over the shop registry
 * calling this.) Visitors who left nothing contribute no coin — they are
 * reported through `computeVisitorTurnout` instead.
 */
export function computeVisitorPayments(
  day: GameDayState,
  save: WorldSave,
  shopItems: readonly ShopItemDef[],
): readonly Minor[] {
  return computeVisitorTurnout(day, save, shopItems)
    .contributions.filter((c) => c.amountMinor > 0)
    .map((c) => c.amountMinor);
}

/**
 * What a typical day in the value box is WORTH, before the day's luck.
 *
 * This is the denominator the household's pocket money is measured against
 * (core/economy/valueForValue.ts). It must be an expectation, not a sample:
 * the whole point is that a child's real pocket money rides on how the guests
 * actually behaved, so the yardstick it is compared to has to be steady.
 *
 * Analytic rather than simulated, and it matches the model term for term:
 * every visitor may leave nothing (`firstVisitShare`), and of those who do
 * leave something a share are returners settling for two visits at once
 * (`returnVisitShare`). The `minGiversPerDay` floor is deliberately NOT
 * modelled — it only bites on the smallest farms, where it would flatter the
 * expectation and quietly shrink what a child earns.
 */
export function expectedDailyTakingsMinor(
  day: GameDayState,
  save: WorldSave,
  shopItems: readonly ShopItemDef[],
): Minor {
  const p = feel.payments;
  const mean = paymentMeanMinor(day, save, shopItems);
  const givers = visitorCountFor(save) * (1 - p.firstVisitShare);
  return Math.max(1, Math.round(givers * mean * (1 + p.returnVisitShare)));
}

// ---------------------------------------------------------------------------
// Reputation (feel.reputation — rolling blend so one day can't crater it)
// ---------------------------------------------------------------------------

export interface ReputationUpdate {
  rolling: number;
  stars: 1 | 2 | 3 | 4 | 5;
}

/** Today's husbandry for reputation purposes (no moments — stars measure care). */
export function reputationDayScore(
  day: GameDayState,
  save: WorldSave,
  shopItems: readonly ShopItemDef[],
): number {
  const r = feel.reputation;
  return clamp01(
    r.happinessWeight * happinessOf(save) +
      r.cleanlinessWeight * clamp01(day.cleanliness) +
      r.decorationsWeight * decorationScore(displayedItemIds(save.inventory), shopItems),
  );
}

export function updateReputation(
  previousRolling: number,
  todayScore: number,
): ReputationUpdate {
  const days = feel.reputation.smoothingDays;
  const rolling = clamp01(previousRolling + (clamp01(todayScore) - previousRolling) / days);
  const stars = Math.min(5, Math.max(1, Math.round(1 + rolling * 4))) as 1 | 2 | 3 | 4 | 5;
  return { rolling, stars };
}

/**
 * NaN-safe: `Math.min`/`Math.max` PROPAGATE NaN rather than clamping it, so a
 * single corrupt trust value used to poison happiness, husbandry, the payment
 * mean and finally the day's takings. A score that is not a number is not a
 * score — it reads as zero.
 */
function clamp01(n: number): number {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}
