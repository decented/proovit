import type { GameDayState, WorldSave } from '@core/types'
import { localDateIso } from '@core/clock'
import { dayNumberOn, nextDayNumber } from '@core/session/calendarDay'

type VisitSave = Pick<WorldSave, 'daysCompleted' | 'totalsHistory'> & {
  dayState: Pick<GameDayState, 'dayNumber' | 'calendarDate' | 'visitDate' | 'phase'> | null
}

/** The number the next new farm day will take. */
export function nextMorningNumber(save: VisitSave): number {
  return nextDayNumber(save)
}

/**
 * Preview and play use the same day (N-56): the saved day while the local
 * date is unchanged, the next number once the date has moved on.
 */
export function farmDayForVisit(save: VisitSave, now: number): number {
  return dayNumberOn(save, localDateIso(now))
}
