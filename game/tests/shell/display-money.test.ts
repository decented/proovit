/**
 * Display-currency conversion (decisions.md A-11): the wallet is GBP minor;
 * display currencies convert via convertForDisplay at render time. The
 * regression these tests guard: raw pence relabelled with a foreign symbol
 * (£5.00 shown as "500 sats").
 */

import { describe, expect, it } from 'vitest'
import { displayCurrencyDef, makeMoneyFormatter } from '@app/shell/displayMoney'
import { eur, gbp, sats, usd } from '@content/currencies'

describe('display money conversion (wallet stays GBP minor)', () => {
  it('GBP display is the identity conversion', () => {
    expect(makeMoneyFormatter(gbp)(500)).toBe('£5.00')
    expect(makeMoneyFormatter(gbp)(0)).toBe('£0.00')
  })

  it('USD converts at the illustrative rate instead of relabelling pence', () => {
    // £5.00 × 1.25 = $6.25 — never "$5.00".
    expect(makeMoneyFormatter(usd)(500)).toBe('$6.25')
  })

  it('SATS converts and displays whole sats', () => {
    // £5.00 × 2500 sats/£ = 12,500 sats — never "500 sats".
    expect(makeMoneyFormatter(sats)(500)).toBe('12,500 sats')
  })

  it('sats amounts are integers even for awkward pence values', () => {
    const text = makeMoneyFormatter(sats)(333) // £3.33 × 2500 = 8,325
    expect(text).toBe('8,325 sats')
    expect(text).not.toContain('.')
  })

  it('displayCurrencyDef wraps a currency so format() accepts GBP minor', () => {
    expect(displayCurrencyDef(eur).format(200)).toBe('€2.30') // £2.00 × 1.15
  })
})
