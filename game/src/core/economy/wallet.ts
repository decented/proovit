/**
 * Wallet operations — integer-minor money maths (decisions.md A-11).
 *
 * STORAGE MODEL: the wallet balance is stored in GBP minor units (pence),
 * always. Other display currencies are conversions applied at render time
 * via `convertForDisplay` using the fixed illustrative rates the content
 * registry supplies. Nothing in here reads a clock, touches the DOM, or
 * calls Math.random — all functions are pure and return new state.
 *
 * The discrepancy ledger backs the fluent-tier consequence model (design
 * doc §4.5): a standing error changes the balance AND records itself, so it
 * is always discoverable and always reversible in the same session.
 */

import type { CurrencyDef, Minor, WalletState } from '@core/types';

export function createWallet(currencyCode = 'GBP'): WalletState {
  return { currencyCode, balanceMinor: 0, discrepancies: [] };
}

export function credit(wallet: WalletState, amountMinor: Minor): WalletState {
  return { ...wallet, balanceMinor: wallet.balanceMinor + Math.max(0, Math.round(amountMinor)) };
}

/** Debit clamps at zero — the wallet can never show the child a negative number. */
export function debit(wallet: WalletState, amountMinor: Minor): WalletState {
  const amount = Math.max(0, Math.round(amountMinor));
  return { ...wallet, balanceMinor: Math.max(0, wallet.balanceMinor - amount) };
}

/**
 * Greedy denomination breakdown, largest first — optimal for the canonical
 * denomination sets in the currency registry (GBP/EUR/USD coin systems).
 * Used to lay physical coins on the tray (settlement counting tier, change
 * giving). Returns denominations in descending order.
 */
export function enumerateDenominations(
  amountMinor: Minor,
  denominationsMinor: readonly Minor[],
): Minor[] {
  const coins: Minor[] = [];
  let remaining = Math.max(0, Math.round(amountMinor));
  const descending = [...denominationsMinor].sort((a, b) => b - a);
  for (const d of descending) {
    while (remaining >= d) {
      coins.push(d);
      remaining -= d;
    }
  }
  return coins;
}

export interface PurchaseResult {
  ok: boolean;
  wallet: WalletState;
  /** What comes back from the counter (tendered − price); 0 on exact payment. */
  changeMinor: Minor;
  /** Change laid out as coins for the tray (descending denominations). */
  changeCoins: readonly Minor[];
}

/**
 * Applies a purchase. The child tenders coins (`tenderedMinor` ≥ price when
 * paying at the counter); the wallet loses exactly the price, and the change
 * is computed for the coin tray. Insufficient funds → no state change, the
 * shop UI keeps the item on the shelf (never shame, never a debt).
 */
export function purchase(
  wallet: WalletState,
  priceMinor: Minor,
  currency: CurrencyDef,
  tenderedMinor: Minor = priceMinor,
): PurchaseResult {
  if (wallet.balanceMinor < priceMinor || tenderedMinor < priceMinor) {
    return { ok: false, wallet, changeMinor: 0, changeCoins: [] };
  }
  const changeMinor = tenderedMinor - priceMinor;
  return {
    ok: true,
    wallet: debit(wallet, priceMinor),
    changeMinor,
    changeCoins: enumerateDenominations(changeMinor, currency.denominationsMinor),
  };
}

/** Settlement payout — the day's takings go into the wallet. */
export function applySettlementCredit(wallet: WalletState, totalMinor: Minor): WalletState {
  return credit(wallet, totalMinor);
}

// ---------------------------------------------------------------------------
// Discrepancy ledger (fluent-tier standing errors)
// ---------------------------------------------------------------------------

/**
 * Records a standing discrepancy AND applies its balance effect.
 * `amountMinor` is the signed effect on the balance: negative = the wallet
 * is short (e.g. overpaid at the shop), positive = over-credited.
 *
 * The ledger records what ACTUALLY moved, not what was asked for. `debit`
 * clamps at zero so a child never meets a negative wallet, and that clamp
 * used to be invisible here: a 120p shortfall against a 30p wallet took 30p
 * and wrote down 120p, so putting it right handed back 120p and minted 90p
 * out of nothing. The ledger exists to be reversible, so it has to hold the
 * reversible figure — apply-then-resolve must land exactly where it started,
 * from any balance and any amount.
 */
export function addDiscrepancy(
  wallet: WalletState,
  id: string,
  amountMinor: Minor,
): WalletState {
  const applied =
    amountMinor >= 0 ? credit(wallet, amountMinor) : debit(wallet, -amountMinor);
  const appliedMinor = applied.balanceMinor - wallet.balanceMinor;
  return {
    ...applied,
    discrepancies: [...wallet.discrepancies, { id, amountMinor: appliedMinor, noticed: false }],
  };
}

/** The child (or the settlement safety net) spotted it. */
export function noticeDiscrepancy(wallet: WalletState, id: string): WalletState {
  return {
    ...wallet,
    discrepancies: wallet.discrepancies.map((d) =>
      d.id === id ? { ...d, noticed: true } : d,
    ),
  };
}

/** Correction: reverses the balance effect and clears the ledger entry. */
export function resolveDiscrepancy(wallet: WalletState, id: string): WalletState {
  const entry = wallet.discrepancies.find((d) => d.id === id);
  if (!entry) return wallet;
  const reversed =
    entry.amountMinor >= 0 ? debit(wallet, entry.amountMinor) : credit(wallet, -entry.amountMinor);
  return {
    ...reversed,
    discrepancies: wallet.discrepancies.filter((d) => d.id !== id),
  };
}

export function unnoticedDiscrepancies(
  wallet: WalletState,
): readonly WalletState['discrepancies'][number][] {
  return wallet.discrepancies.filter((d) => !d.noticed);
}

// ---------------------------------------------------------------------------
// Display conversion
// ---------------------------------------------------------------------------

/**
 * Converts a stored GBP-minor amount for display in another currency.
 * `majorPerGbp` is the fixed illustrative rate (target major units per £1)
 * from the content currency registry. Result is integer minor units of the
 * target currency, rounded to the nearest unit. Display only — the stored
 * wallet value is never converted in place.
 */
export function convertForDisplay(
  gbpMinor: Minor,
  target: CurrencyDef,
  majorPerGbp: number,
): Minor {
  return Math.round((gbpMinor / 100) * majorPerGbp * target.minorPerMajor);
}
