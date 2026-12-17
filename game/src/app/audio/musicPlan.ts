/**
 * What the music should be doing, worked out from the farm's state alone
 * (N-84). Pure, so the rules are tested without a browser; the session feeds
 * it and hands the answer to the cues.
 *
 * The rules:
 *  - Night (from the goodnight card on): nothing.
 *  - On the farm with jobs to do: the farm tune. Once the jobs are done the
 *    radio is there, and what it is set to replaces the farm tune; Off is
 *    quiet.
 *  - A chore or maths game whose shell shows the music switch: the chore
 *    mood, whatever the farm was playing (radio Off stays quiet).
 *  - Anything else holding the screen with no switch (a dialogue, placing a
 *    bought thing): silence, as before (N-37). The Farm menu, Settings and the
 *    radio itself carry a switch and keep whatever the farm is playing.
 *  - A dev audition (`?music=`) forces one programme everywhere except night
 *    and the no-switch screens.
 */

import type { EveningPhase } from '@core/session/evening'
import type { RadioChoice, RadioStationId } from '@core/types'
import { feel } from '@tuning/index'
import type { MusicProgrammeId } from './programmes'

export const RADIO_STATION_IDS: readonly RadioStationId[] = feel.radio.stations.map((s) => s.id)

/** The station a child has before choosing one. */
export const DEFAULT_RADIO: RadioStationId = 'farm'

/** What holds the screen: nothing, a task with the music switch, or something without one. */
export type ScreenHolder = 'farm' | 'task' | 'silent'

export interface MusicSituation {
  /** The radio is on the farm (the jobs are done, or the dev flag). */
  radioShown: boolean
  /** What the radio is playing now (the child's choice, or Bedtime at sunset). */
  radio: RadioChoice
  phase: EveningPhase
  holder: ScreenHolder
  /** Dev audition only. */
  force?: MusicProgrammeId | null
}

export interface MusicPlan {
  programme: MusicProgrammeId | null
  /** Fade to silence under a screen with no switch. */
  silenced: boolean
}

export function planMusic(s: MusicSituation): MusicPlan {
  if (s.phase === 'night') return { programme: null, silenced: false }
  const silenced = s.holder === 'silent'
  if (s.force) return { programme: s.force, silenced }
  const farm: MusicProgrammeId | null = s.radioShown ? (s.radio === 'off' ? null : s.radio) : 'farm'
  if (s.holder === 'task') return { programme: farm === null ? null : 'chore', silenced: false }
  return { programme: farm, silenced }
}

/** A saved choice, or the default for anything absent or unknown (an older or newer build's save). */
export function readRadioChoice(saved: unknown): RadioChoice {
  if (saved === 'off') return 'off'
  return typeof saved === 'string' && (RADIO_STATION_IDS as readonly string[]).includes(saved)
    ? (saved as RadioStationId)
    : DEFAULT_RADIO
}

/**
 * The radio through the evening. `chosen` is what the child picked (and what
 * is saved); `live` is what plays. When the sunset begins the radio turns to
 * Bedtime by itself, without changing the saved choice; Off stays off. The
 * child can still pick anything, and that becomes both.
 */
export interface RadioTuner {
  chosen: RadioChoice
  live: RadioChoice
  /** The evening phase last seen, to act on the edge into sunset only once. */
  phase: EveningPhase | null
}

export function createRadioTuner(chosen: RadioChoice): RadioTuner {
  return { chosen, live: chosen, phase: null }
}

/** Feed the evening phase each tick. Entering sunset (or starting in it) turns to Bedtime once. */
export function tunerAtPhase(t: RadioTuner, phase: EveningPhase): RadioTuner {
  if (phase === t.phase) return t
  const enteringSunset = phase === 'sunset' && t.phase !== 'sunset'
  const live = enteringSunset && t.live !== 'off' ? 'bedtime' : t.live
  return { ...t, live, phase }
}

/** The child picks a station (or Off). */
export function tunerPick(t: RadioTuner, choice: RadioChoice): RadioTuner {
  return { ...t, chosen: choice, live: choice }
}

/** Dev audition: `?music=<programme>`, read only in dev builds by the caller. */
export function readMusicForce(search: string, isProgramme: (v: unknown) => v is MusicProgrammeId): MusicProgrammeId | null {
  const v = new URLSearchParams(search).get('music')
  return isProgramme(v) ? v : null
}
