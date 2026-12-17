/**
 * Which farm day is it? (N-56) A new farm day starts only when the keeper's
 * own calendar date has moved on. Leaving and coming back on the same date
 * resumes the same day exactly as it was — done jobs stay done, a half-done
 * job is still half done — and a day already finished stays finished until
 * tomorrow.
 *
 * Pure: the caller hands in today's local date (YYYY-MM-DD) from the
 * injected clock. Dates are compared as strings, which orders correctly for
 * zero-padded ISO dates. This never measures how long anyone was away —
 * only whether the date is a later one (the director's "nothing decays with
 * absence" still holds).
 */

import type { GameDayState, Minor, WorldSave } from '@core/types';

export type DayOnLoad =
  /** No day, an undated old save, or a later date: begin a fresh day. */
  | 'new'
  /** Same date (or the clock went backwards): carry on with the saved day. */
  | 'resume'
  /** Same date and the day is already finished: the farm rests until tomorrow. */
  | 'resumeFinished';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The calendar date a saved day belongs to, or null when the save predates
 * dates. Reads the legacy numeric `visitDate` (YYYYMMDD, the date the day
 * was last played on) when `calendarDate` is absent, so a save made earlier
 * today by an older build resumes instead of losing its jobs.
 */
export function dayDate(day: Pick<GameDayState, 'calendarDate' | 'visitDate'>): string | null {
  if (typeof day.calendarDate === 'string' && ISO_DATE.test(day.calendarDate)) return day.calendarDate;
  const v = day.visitDate;
  if (typeof v === 'number' && Number.isInteger(v) && v >= 10000101 && v <= 99991231) {
    const s = String(v);
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }
  return null;
}

export function decideDayOnLoad(
  saved: Pick<GameDayState, 'phase' | 'calendarDate' | 'visitDate'> | null | undefined,
  today: string,
): DayOnLoad {
  if (!saved) return 'new';
  const date = dayDate(saved);
  if (date === null || today > date) return 'new';
  // Same date, or a clock that has gone backwards: never a new day.
  return saved.phase === 'dayComplete' ? 'resumeFinished' : 'resume';
}

type NumberSave = Pick<WorldSave, 'daysCompleted' | 'totalsHistory'> & {
  dayState: Pick<GameDayState, 'dayNumber'> | null;
};

/**
 * The number the next new day takes: one past every day already on the
 * save. Never reuses or goes below a number already played.
 */
export function nextDayNumber(save: NumberSave): number {
  return Math.max(
    save.dayState?.dayNumber ?? 0,
    save.daysCompleted ?? save.totalsHistory.length,
    save.totalsHistory.at(-1)?.day ?? 0,
  ) + 1;
}

/** The day number a visit on `today` will play (lobby preview and play agree). */
export function dayNumberOn(
  save: NumberSave & { dayState: Pick<GameDayState, 'dayNumber' | 'phase' | 'calendarDate' | 'visitDate'> | null },
  today: string,
): number {
  return decideDayOnLoad(save.dayState, today) === 'new' || !save.dayState
    ? nextDayNumber(save)
    : save.dayState.dayNumber;
}

// ---------------------------------------------------------------------------
// The value box across days: money a child earned is never lost (N-56)
// ---------------------------------------------------------------------------

type BoxDay = Pick<GameDayState, 'phase' | 'settlement' | 'gateVisit' | 'boxCarryMinor'>;

/**
 * Everything in the value box right now, as the coins' payment amounts:
 * whatever was carried in from earlier uncounted days, then today's
 * visitors' (only non-zero contributions reach the box). Empty once the box
 * has been counted — a counted box can never be counted again.
 */
export function valueBoxMinor(day: BoxDay): Minor[] {
  if (day.settlement?.completed === true) return [];
  if (day.phase === 'spendSave' || day.phase === 'dayComplete') return [];
  const today = (day.gateVisit?.turnout.contributions ?? [])
    .map((c) => c.amountMinor)
    .filter((a) => a > 0);
  return [...(day.boxCarryMinor ?? []), ...today];
}

/**
 * A new day inherits the old day's uncounted box. Nothing is settled on the
 * child's behalf: the coins simply wait in the box for the next count.
 */
export function carryValueBox<T extends GameDayState>(newDay: T, oldDay: BoxDay | null | undefined): T {
  const carry = oldDay ? valueBoxMinor(oldDay) : [];
  if (carry.length === 0) return newDay;
  return { ...newDay, boxCarryMinor: carry };
}
