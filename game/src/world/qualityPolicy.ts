/**
 * Quality policy (G-4): who decides the renderer's tier, and when the fps
 * probe is allowed to.
 *
 * An explicit preference always wins (accessibility brief D5): 'full' and
 * 'simple' pin the tier and silence the probe. 'auto' starts where the
 * device last proved it belongs — high with the probe live on a fresh
 * device, low with no probe on one that has already dropped (the drop is
 * remembered in device meta, so nobody re-suffers the probe window every
 * session). The probe only ever drops; it never raises mid-play.
 */

import type { QualityTier } from './renderer'

export type VisualQualityPref = 'auto' | 'full' | 'simple'

export interface QualityPolicy {
  tier: QualityTier
  probing: boolean
}

export function resolveQualityPolicy(pref: VisualQualityPref, learnedLow: boolean): QualityPolicy {
  if (pref === 'full') return { tier: 'high', probing: false }
  if (pref === 'simple') return { tier: 'low', probing: false }
  return learnedLow ? { tier: 'low', probing: false } : { tier: 'high', probing: true }
}
