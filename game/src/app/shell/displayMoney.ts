/**
 * Display-currency conversion for the shell (decisions.md A-11).
 *
 * The wallet is stored ONCE, in GBP minor units (pence), forever. A parent
 * may choose a different DISPLAY currency (USD, EUR, sats); every displayed
 * amount is then converted at render time via `convertForDisplay` using the
 * fixed illustrative rates from the content registry — never relabelled.
 * (The old defect this fixes: £5.00 shown as "500 sats" because raw pence
 * were fed straight to the sats formatter.)
 *
 * SATS display integers by construction: sats have `minorPerMajor: 1` and an
 * integer formatter, and `convertForDisplay` rounds to whole minor units.
 *
 * NOTE the split the orchestrator applies:
 *  - pure DISPLAY surfaces (HUD wallet chip, lobby status, prices shown in
 *    text, day-complete total) go through `makeMoneyFormatter`;
 *  - coin-INTERACTION surfaces (settlement tray, shop payment) stay in the
 *    wallet's own currency (GBP): the physical coins the child counts are
 *    the farm's real coins, and their denominations must match the amounts.
 */

import type { CurrencyDef, Minor } from '@core/types';
import { convertForDisplay } from '@core/economy/wallet';
import { illustrativeMajorPerGbp } from '@content/currencies';

/** Rate lookup with a safe identity fallback for unknown codes. */
export function displayRateFor(currency: CurrencyDef): number {
  return illustrativeMajorPerGbp[currency.code] ?? 1;
}

/**
 * Builds the `formatMoney(gbpMinor)` the shell hands to display surfaces:
 * converts the stored GBP minor amount into the display currency's minor
 * units, then formats with that currency's own formatter. For GBP this is
 * the identity conversion.
 */
export function makeMoneyFormatter(currency: CurrencyDef): (gbpMinor: Minor) => string {
  const rate = displayRateFor(currency);
  return (gbpMinor: Minor) => currency.format(convertForDisplay(gbpMinor, currency, rate));
}

/**
 * A CurrencyDef whose `format` accepts GBP minor and renders the converted
 * display amount — for overlays that take a CurrencyDef but only ever
 * format (never lay coins).
 */
export function displayCurrencyDef(currency: CurrencyDef): CurrencyDef {
  return { ...currency, format: makeMoneyFormatter(currency) };
}
