/**
 * Currency registry — display currencies for the child's wallet.
 *
 * MONEY MODEL (decisions.md A-11): the wallet is stored ONCE, in GBP minor
 * units (pence), forever. Other currencies are DISPLAY conversions only,
 * computed at render time from the fixed illustrative rates below. No real
 * money ever moves, so the rates are deliberately static, round, classroom-
 * friendly numbers — they are not live market data and must never become a
 * network fetch.
 *
 * Content is data only: no clock, no rng, no DOM.
 */

import type { CurrencyDef, Minor } from '@core/types';

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function formatDecimal(symbol: string, amountMinor: Minor): string {
  const negative = amountMinor < 0;
  const abs = Math.abs(Math.round(amountMinor));
  const major = Math.floor(abs / 100);
  const cents = String(abs % 100).padStart(2, '0');
  return `${negative ? '-' : ''}${symbol}${groupThousands(String(major))}.${cents}`;
}

function formatInteger(amountMinor: Minor, unit: string): string {
  const negative = amountMinor < 0;
  const abs = Math.abs(Math.round(amountMinor));
  return `${negative ? '-' : ''}${groupThousands(String(abs))} ${unit}`;
}

/**
 * Coin-face labels. A 2p coin has "2p" stamped on it, not "£0.02", and a
 * child handed a breakdown to count needs to read the coins in front of them
 * — so denominations are named the way they are named in a hand, while
 * TOTALS keep the decimal `format` above.
 */
const MINOR_SUFFIX: Record<string, string> = { GBP: 'p', USD: '\u00a2', EUR: 'c' };

export function denominationLabel(currency: CurrencyDef, amountMinor: Minor): string {
  const abs = Math.abs(Math.round(amountMinor));
  if (!currency.decimalDisplay || currency.minorPerMajor <= 1) return currency.format(abs);
  if (abs >= currency.minorPerMajor) {
    const major = abs / currency.minorPerMajor;
    return Number.isInteger(major) ? `${currency.symbol}${major}` : currency.format(abs);
  }
  return `${abs}${MINOR_SUFFIX[currency.code] ?? 'c'}`;
}

/**
 * Whether a piece of this face value is a note, not a coin: £5, £10 and up,
 * in any currency that has pounds, dollars or euros. A £2 coin is the largest
 * coin, so "a £5.00 coin" is never said; views name the piece with this.
 */
export function isNote(currency: CurrencyDef, amountMinor: Minor): boolean {
  return currency.decimalDisplay && currency.minorPerMajor > 1 && Math.abs(amountMinor) >= 5 * currency.minorPerMajor;
}

/** The generator names a coin in a prompt by its face through the currency it is given (N-82). */
function withFaces(currency: CurrencyDef): CurrencyDef {
  return { ...currency, faceLabel: (amountMinor) => denominationLabel(currency, amountMinor) };
}

/** Read a wallet amount in its displayed unit. Convert with integer digits so 2.30 is exactly 230p. */
export function readCurrencyAmount(text: string, currency: CurrencyDef): number | null {
  let amount = text.trim();
  if (amount.startsWith(currency.symbol)) amount = amount.slice(currency.symbol.length).trim();
  const match = /^(\d+)(?:\.(\d{0,2}))?$|^\.(\d{1,2})$/.exec(amount);
  if (!match || (!currency.decimalDisplay && amount.includes('.'))) return null;
  const fraction = match[2] ?? match[3] ?? '';
  const minor = Number(match[1] ?? 0) * currency.minorPerMajor + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** GBP coins 1p..£2 plus £5/£10 notes — the coin-tray denominations. */
export const gbp: CurrencyDef = withFaces({
  code: 'GBP',
  name: 'Pound sterling',
  symbol: '£',
  minorPerMajor: 100,
  decimalDisplay: true,
  denominationsMinor: [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000],
  format: (amountMinor) => formatDecimal('£', amountMinor),
});

export const usd: CurrencyDef = withFaces({
  code: 'USD',
  name: 'US dollar',
  symbol: '$',
  minorPerMajor: 100,
  decimalDisplay: true,
  denominationsMinor: [1, 5, 10, 25, 100, 500, 1000],
  format: (amountMinor) => formatDecimal('$', amountMinor),
});

export const eur: CurrencyDef = withFaces({
  code: 'EUR',
  name: 'Euro',
  symbol: '€',
  minorPerMajor: 100,
  decimalDisplay: true,
  denominationsMinor: [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000],
  format: (amountMinor) => formatDecimal('€', amountMinor),
});

/** Sats are integers: minorPerMajor 1, integer display (farm-park-game-design.md §2.7). */
export const sats: CurrencyDef = withFaces({
  code: 'SATS',
  name: 'Satoshis',
  symbol: 'sats',
  minorPerMajor: 1,
  decimalDisplay: false,
  denominationsMinor: [1, 10, 100, 1000, 10000],
  format: (amountMinor) => formatInteger(amountMinor, 'sats'),
});

export const currencies: readonly CurrencyDef[] = [gbp, usd, eur, sats];

export function getCurrency(code: string): CurrencyDef {
  const found = currencies.find((c) => c.code === code);
  return found ?? gbp;
}

/**
 * Fixed illustrative display rates: target MAJOR units per one GBP MAJOR
 * unit (£1). Static by design — see the file header. Conversion maths lives
 * in @core/economy/wallet (convertForDisplay).
 */
export const illustrativeMajorPerGbp: Readonly<Record<string, number>> = {
  GBP: 1,
  USD: 1.25,
  EUR: 1.15,
  SATS: 2500,
};
