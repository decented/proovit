/**
 * Settlement builder — the value box as a maths moment (farm-park-game-design.md §4.2).
 *
 * The scaffolding tier comes from the child's money-skill mastery via the
 * single public tier API (decisions.md A-4: LearnerModel.masteryTier).
 * Tier is per-skill, never per-child:
 *   counting  — every coin enumerated on the tray, count them up.
 *   grouped   — payments cluster into "n visitors each left a" groups
 *               (multiplication + addition in money notation).
 *   stretch   — grouped, plus a quiet yesterday comparison line.
 *
 * Pure module: state in, state out. Wallet credit happens only through
 * completeSettlement.
 */

import type {
  MasteryTier,
  Minor,
  SettlementState,
  VisitorPayment,
  WalletState,
} from '@core/types';
import type { LearnerModel } from '@core/ports';
import type { LearnerState, SkillTagId } from '@core/types';
import { learning } from '@tuning/index';
import { applySettlementCredit, noticeDiscrepancy, unnoticedDiscrepancies } from './wallet';

/** The money skill the settlement scaffolds on (skill-tag vocabulary). */
export const SETTLEMENT_SKILL_TAG: SkillTagId = 'totalling';

/**
 * Mastery tier → settlement scaffolding tier.
 *
 * `multReady` (G-14): grouped and stretch embed real multiplications
 * ("5 visitors each left 50p"), so they additionally require some
 * demonstrated multiplication mastery — totalling fluency alone can be pure
 * counting-on. Without it the numbers stay exactly as the day earned them,
 * and the presentation drops to counting every coin.
 */
export function settlementTierFor(
  tier: MasteryTier,
  multReady = true,
): SettlementState['tier'] {
  if (!multReady) return 'counting';
  switch (tier) {
    case 'learning':
      return 'counting';
    case 'consolidating':
      return 'grouped';
    case 'fluent':
      return 'stretch';
  }
}

/** Any secure-or-better multiplication fact counts as readiness (G-14). */
export function multReadyFor(
  learnerModel: Pick<LearnerModel, 'atomMasteryState'>,
  learnerState: LearnerState,
  multFactAtomIds: readonly string[],
): boolean {
  return multFactAtomIds.some((id) => {
    const s = learnerModel.atomMasteryState(id, learnerState);
    return s === 'ConceptSecure' || s === 'Fluent' || s === 'Durable';
  });
}

/** Cluster identical amounts into "n visitors left a" groups, largest count first. */
export function groupPayments(
  payments: readonly VisitorPayment[],
): readonly { count: number; amountMinor: Minor }[] {
  const byAmount = new Map<Minor, number>();
  for (const p of payments) {
    byAmount.set(p.amountMinor, (byAmount.get(p.amountMinor) ?? 0) + 1);
  }
  return [...byAmount.entries()]
    .map(([amountMinor, count]) => ({ count, amountMinor }))
    .sort((a, b) => b.count - a.count || a.amountMinor - b.amountMinor);
}

export function buildSettlement(
  amountsMinor: readonly Minor[],
  tier: SettlementState['tier'],
  yesterdayTotalMinor: Minor | null,
): SettlementState {
  const payments: VisitorPayment[] = amountsMinor.map((amountMinor, i) => ({
    visitorId: `visitor-${i + 1}`,
    amountMinor,
  }));
  return {
    payments,
    totalMinor: amountsMinor.reduce((sum, a) => sum + a, 0),
    tier,
    groups: groupPayments(payments),
    completed: false,
    // The yesterday comparison is a stretch-tier line only.
    yesterdayTotalMinor: tier === 'stretch' ? yesterdayTotalMinor : null,
  };
}

/** Convenience: build straight from the learner model's tier for 'totalling'. */
export function buildSettlementFor(
  learnerModel: Pick<LearnerModel, 'masteryTier' | 'atomMasteryState'>,
  learnerState: LearnerState,
  amountsMinor: readonly Minor[],
  yesterdayTotalMinor: Minor | null,
  multFactAtomIds: readonly string[],
): SettlementState {
  const tier = settlementTierFor(
    learnerModel.masteryTier(SETTLEMENT_SKILL_TAG, learnerState),
    multReadyFor(learnerModel, learnerState, multFactAtomIds),
  );
  return buildSettlement(amountsMinor, tier, yesterdayTotalMinor);
}

export interface SettlementCompletion {
  wallet: WalletState;
  settlement: SettlementState;
}

/**
 * The child finished totalling: takings go into the wallet, once. Errors on
 * the way are the feedback subsystem's business (hint ladder / tier
 * consequences) — completing the settlement always credits the true total.
 */
export function completeSettlement(
  wallet: WalletState,
  settlement: SettlementState,
): SettlementCompletion {
  if (settlement.completed) return { wallet, settlement };
  return {
    wallet: applySettlementCredit(wallet, settlement.totalMinor),
    settlement: { ...settlement, completed: true },
  };
}

export interface DiscrepancySurfacing {
  wallet: WalletState;
  /** Ledger entries the settlement screen should mention, neutrally. */
  surfaced: readonly { id: string; amountMinor: Minor }[];
}

/**
 * The fluent-tier safety net (farm-park-game-design.md §4.5, feedback brief D11): any
 * standing discrepancy the child has not noticed by settlement is surfaced
 * neutrally here — marked noticed so it is mentioned exactly once, and left
 * in the ledger until the child corrects it (resolveDiscrepancy).
 */
export function surfaceStandingDiscrepancies(wallet: WalletState): DiscrepancySurfacing {
  if (!learning.feedback.fluentSurfaceAtSettlement) return { wallet, surfaced: [] };
  const pending = unnoticedDiscrepancies(wallet);
  let next = wallet;
  for (const d of pending) next = noticeDiscrepancy(next, d.id);
  return {
    wallet: next,
    surfaced: pending.map((d) => ({ id: d.id, amountMinor: d.amountMinor })),
  };
}
