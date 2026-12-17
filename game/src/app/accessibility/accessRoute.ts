/**
 * Access-route resolution + reversible-convenience adaptation offers
 * (accessibility brief D4/D5/D15).
 *
 * v1 implements exactly two offerable adaptations:
 *   - `tapToPlace` after repeated failed/cancelled drags,
 *   - `showDemonstration` after repeated instruction replays.
 *
 * Rules enforced here (unit-tested):
 *   - no offer below the evidence minimums (≥ accessEvidenceMinTasks distinct
 *     tasks over ≥ accessEvidenceMinOccasions occasions) — single events never
 *     trigger anything (D14.4);
 *   - a declined offer respects `offerCooldownDays` (D5);
 *   - explicit preferences always win: an adaptation already on is never
 *     re-offered, one turned off is never silently re-applied (D5);
 *   - offers are DATA — the UI shows them; nothing is imposed.
 *
 * Access observations never change the mathematics served (D14.3) — nothing
 * returned here feeds task selection or difficulty.
 */

import type {
  AccessDemandProfile,
  AccessibilityPreferences,
  AccessModality,
  AccessObservation,
  StringKey,
} from '@core/types'
import { learning } from '@tuning/index'

const DAY_MS = 86_400_000

export type AdaptationReason =
  | 'explicitPreference'
  | 'universalDefault'
  | 'childSelectedOffer'
  | 'repeatedInteractionEvidence'
  | 'parentConfiguration'

export type OfferId = 'tapToPlace' | 'showDemonstration'

export interface AdaptationOffer {
  id: OfferId
  /** String-catalogue key the UI renders (never raw text here). */
  labelKey: StringKey
  iconId: string
  reason: AdaptationReason
}

export interface AccessRoute {
  /** Preferred input route — every route always remains available (D12). */
  inputMode: 'drag' | 'tapToPlace' | 'keyboard'
  useSpeech: boolean
  useCaptions: boolean
  reducedMotion: boolean
  offerDemonstration: boolean
  /** Pending reversible-convenience offers for the UI to show (or not). */
  offers: readonly AdaptationOffer[]
  /** Closed-set reasons, logged into evidence records (D16). */
  adaptationReasonsActive: readonly AdaptationReason[]
}

export type AccessObservations = Partial<Record<AccessModality, AccessObservation>>

export interface AccessRouteContext {
  nowUtcMs: number
  /** OfferId → UTC ms until which the child's decline holds (D5 cooldown). */
  declinedUntilUtc: Partial<Record<OfferId, number>>
  /** Recent failed/cancelled drags on the current task family (derived counts, D18). */
  recentDragCancellations?: number
  /** Recent instruction replays on the current task (derived count). */
  recentInstructionReplays?: number
}

/** D14.4 evidence gate — observations below these minimums trigger nothing. */
export function meetsEvidenceMinimums(obs: AccessObservation | undefined): boolean {
  if (!obs) return false
  return (
    obs.distinctTasks >= learning.accessibility.accessEvidenceMinTasks &&
    obs.distinctOccasions >= learning.accessibility.accessEvidenceMinOccasions
  )
}

function cooldownActive(ctx: AccessRouteContext, id: OfferId): boolean {
  const until = ctx.declinedUntilUtc[id]
  return until !== undefined && ctx.nowUtcMs < until
}

/** Bookkeeping helper: the UI calls this when the child declines an offer. */
export function declineOffer(
  declinedUntilUtc: Partial<Record<OfferId, number>>,
  id: OfferId,
  nowUtcMs: number,
): Partial<Record<OfferId, number>> {
  return {
    ...declinedUntilUtc,
    [id]: nowUtcMs + learning.accessibility.offerCooldownDays * DAY_MS,
  }
}

export function chooseAccessRoute(
  demand: AccessDemandProfile,
  prefs: AccessibilityPreferences,
  observations: AccessObservations,
  ctx: AccessRouteContext,
): AccessRoute {
  const reasons = new Set<AdaptationReason>(['universalDefault'])

  // -- Input route: explicit preference outranks everything (D5). -----------
  let inputMode: AccessRoute['inputMode'] = 'drag'
  if (prefs.inputMode === 'keyboardMouse') {
    inputMode = 'keyboard'
    reasons.add('explicitPreference')
  }
  if (prefs.tapToPlace) {
    inputMode = 'tapToPlace'
    reasons.add('explicitPreference')
  }

  if (prefs.instructionSpeech || prefs.captions || prefs.reducedMotion) {
    // Defaults count as universal; deviations from default are explicit.
    const defaults = { instructionSpeech: true, captions: true }
    if (
      prefs.instructionSpeech !== defaults.instructionSpeech ||
      prefs.captions !== defaults.captions
    ) {
      reasons.add('explicitPreference')
    }
  }

  // -- Reversible-convenience offers (D4 class 2; exactly two in v1). -------
  const offers: AdaptationOffer[] = []

  // Offer tap-to-place: only when drag is actually demanded by the task,
  // the child hasn't already chosen it, evidence minimums are met, the
  // recent-drag-trouble threshold is crossed, and no decline cooldown holds.
  const dragObs = observations.drag ?? observations.multiDrag
  if (
    !prefs.tapToPlace &&
    (demand.motor ?? 0) >= 2 &&
    meetsEvidenceMinimums(dragObs) &&
    (ctx.recentDragCancellations ?? 0) >= learning.accessibility.dragNearMissOfferThreshold &&
    !cooldownActive(ctx, 'tapToPlace')
  ) {
    offers.push({
      id: 'tapToPlace',
      labelKey: 'access.offer.tapToPlace',
      iconId: 'touch',
      reason: 'repeatedInteractionEvidence',
    })
  }

  // Offer a demonstration replay after repeated instruction replays.
  const instructionObs = observations.spokenInstruction ?? observations.textInstruction
  if (
    meetsEvidenceMinimums(instructionObs) &&
    (ctx.recentInstructionReplays ?? 0) >= learning.accessibility.replayOfferThreshold &&
    !cooldownActive(ctx, 'showDemonstration')
  ) {
    offers.push({
      id: 'showDemonstration',
      labelKey: 'access.offer.demonstration',
      iconId: 'replay',
      reason: 'repeatedInteractionEvidence',
    })
  }

  if (offers.length > 0) reasons.add('repeatedInteractionEvidence')

  return {
    inputMode,
    useSpeech: prefs.instructionSpeech && !prefs.muteAll,
    useCaptions: prefs.captions,
    reducedMotion: prefs.reducedMotion,
    offerDemonstration: offers.some((o) => o.id === 'showDemonstration'),
    offers,
    adaptationReasonsActive: [...reasons],
  }
}
