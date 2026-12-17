/**
 * Quality policy (G-4, the buildable half): effects degrade before gameplay,
 * and no device pays for the same discovery twice.
 *
 * The renderer already auto-drops to the low tier when sustained fps sits
 * under the floor — but the learned tier evaporated on reload, so a slow
 * Chromebook re-suffered the whole probe window every single session, and a
 * grown-up who knew their device had no say. This pins the policy: an
 * explicit choice always wins (accessibility D5), and in auto mode the
 * remembered drop is where the next session starts.
 */

import { describe, expect, it } from 'vitest'
import { resolveQualityPolicy } from './qualityPolicy'
import { defaultPreferences as appDefaults } from '../app/accessibility/prefs'
import { defaultPreferences as shellDefaults } from '../app/shell/defaults'

describe('resolveQualityPolicy', () => {
  it('full: starts high and never probes — the choice is explicit', () => {
    expect(resolveQualityPolicy('full', false)).toEqual({ tier: 'high', probing: false })
    expect(resolveQualityPolicy('full', true)).toEqual({ tier: 'high', probing: false })
  })

  it('simple: starts low and never probes', () => {
    expect(resolveQualityPolicy('simple', false)).toEqual({ tier: 'low', probing: false })
    expect(resolveQualityPolicy('simple', true)).toEqual({ tier: 'low', probing: false })
  })

  it('auto on a fresh device: starts high with the probe live', () => {
    expect(resolveQualityPolicy('auto', false)).toEqual({ tier: 'high', probing: true })
  })

  it('auto on a device that already dropped: starts low, probe moot', () => {
    expect(resolveQualityPolicy('auto', true)).toEqual({ tier: 'low', probing: false })
  })
})

describe('the preference exists and defaults to auto', () => {
  it('both defaultPreferences builders carry visualQuality auto', () => {
    expect(appDefaults().visualQuality).toBe('auto')
    expect(shellDefaults().visualQuality).toBe('auto')
  })
})
