/**
 * Playtime after the jobs (N-78). Once the last pen job of a farm day is
 * done, the farm stays open for a grown-up-chosen amount of ACTIVE play;
 * the last few minutes are a sunset and then the farm sleeps until the next
 * calendar date. Nothing here is a timer the child sees: the only signal is
 * the light (`eveningLight`), and the phase is always worked out afresh from
 * the counted play and the current setting, never stored. So a grown-up who
 * lengthens the time, or lifts the limit, reopens the farm with nothing to
 * migrate.
 *
 * Headless and pure: time comes in as numbers from the caller's injected
 * clock. `createEveningClock` is the session seam — it counts play between
 * ticks, says when the sunset begins and when night may close the farm, and
 * defers that close while a job or a dialogue is open (never interrupt the
 * maths). It writes nothing but the evening record: no evidence, ever.
 */

import { feel } from '@tuning/index';
import type { ChoreState, EveningRecord, PlaytimeSetting } from '../types';

export type EveningPhase = 'day' | 'sunset' | 'night';

export interface EveningState {
  phase: EveningPhase;
  /** 0 until the sunset begins, rising to 1 as it ends; 1 at night. */
  sunsetProgress: number;
}

const MINUTE_MS = 60 * 1000;

/** Free ticks in a row before night closes the farm (see `EveningTick.closeNow`). */
export const NIGHT_FREE_TICKS = 2;

/** A typed-in length, rounded and held inside the tuned bounds. */
export function clampPlaytimeMinutes(minutes: number): number {
  const e = feel.evening;
  if (!Number.isFinite(minutes)) return e.defaultMinutes;
  return Math.min(e.maxMinutes, Math.max(e.minMinutes, Math.round(minutes)));
}

/** The allowance in minutes for a keeper's setting; null means no limit. */
export function playtimeMinutes(setting: PlaytimeSetting | undefined): number | null {
  if (!setting || typeof setting !== 'object') return feel.evening.defaultMinutes;
  if (setting.minutes === null) return null;
  if (typeof setting.minutes !== 'number') return feel.evening.defaultMinutes;
  return clampPlaytimeMinutes(setting.minutes);
}

/** How long the sunset lasts within an allowance: the tuned span, shortened for short allowances. */
export function sunsetSpanMs(allowanceMs: number): number {
  return Math.max(0, Math.min(feel.evening.sunsetMs, allowanceMs * feel.evening.sunsetMaxShare));
}

/** Where the farm's evening stands after `playedMs` of play under an allowance of `minutes`. */
export function eveningPhase(playedMs: number, minutes: number | null): EveningState {
  if (minutes === null) return { phase: 'day', sunsetProgress: 0 };
  const allowance = minutes * MINUTE_MS;
  if (playedMs >= allowance) return { phase: 'night', sunsetProgress: 1 };
  const span = sunsetSpanMs(allowance);
  const start = allowance - span;
  if (span <= 0 || playedMs < start) return { phase: 'day', sunsetProgress: 0 };
  return { phase: 'sunset', sunsetProgress: Math.min(1, Math.max(0, (playedMs - start) / span)) };
}

/**
 * How far the light has gone from the day's grade towards night: 0 is the
 * day as it is, `feel.evening.sunsetGlowShare` the existing sunset grade, 1
 * full night. Less motion steps rather than blends: the sunset grade for the
 * whole sunset, night at night — the same end states.
 */
export function eveningLight(state: EveningState, reducedMotion: boolean): number {
  if (state.phase === 'day') return 0;
  if (state.phase === 'night') return 1;
  if (reducedMotion) return feel.evening.sunsetGlowShare;
  return Math.min(1, Math.max(0, state.sunsetProgress));
}

/** True once there are jobs today and every one of them is done. */
export function jobsAllDone(chores: readonly Pick<ChoreState, 'status'>[]): boolean {
  return chores.length > 0 && chores.every((c) => c.status === 'done');
}

function isRecord(v: unknown): v is EveningRecord {
  return (
    !!v && typeof v === 'object' &&
    typeof (v as EveningRecord).date === 'string' &&
    typeof (v as EveningRecord).playedMs === 'number' &&
    Number.isFinite((v as EveningRecord).playedMs)
  );
}

/**
 * The record for the farm day `date`: the saved one if it is that day's,
 * otherwise a fresh one at zero. A new date always starts fresh; a reload
 * on the same date resumes exactly where it was.
 */
export function eveningRecordFor(saved: EveningRecord | undefined, date: string): EveningRecord {
  if (isRecord(saved) && saved.date === date) return { date, playedMs: Math.max(0, saved.playedMs) };
  return { date, playedMs: 0 };
}

export interface EveningTickInput {
  nowMs: number;
  /** The farm day's own calendar date (`day.calendarDate`), so a tab left open past midnight keeps its day (N-56). */
  date: string;
  /** Every pen job of the farm day is done. Before that there is no limit at all. */
  jobsDone: boolean;
  /** The farm is on screen and the tab visible: only then does play count. */
  playing: boolean;
  /** A job, task, dialogue or overlay is open: night waits for it to close. */
  busy: boolean;
  /** The allowance (null: no limit). */
  minutes: number | null;
}

export interface EveningTick {
  /** The record to keep on the save; undefined until the jobs are done. */
  record: EveningRecord | undefined;
  state: EveningState;
  /** The sunset began during this session and nothing is open: say the one gentle line now. */
  sunsetLine: boolean;
  /**
   * Night, and a settled free moment (`NIGHT_FREE_TICKS` free ticks in a
   * row, so the gap between two steps of one flow never counts): put the
   * farm to bed. Stays true at each free tick after that until acted on.
   */
  closeNow: boolean;
  /** Write the record to the save now (first record of the day, the coarse interval, or night). */
  persist: boolean;
}

export interface EveningClock {
  tick(input: EveningTickInput): EveningTick;
  /** The current record (undefined before the jobs are done). */
  record(): EveningRecord | undefined;
}

export interface EveningClockOptions {
  /** Speeds the count (dev builds only, for browser checks). Default 1. */
  rate?: number;
}

/**
 * The session's evening counter. `initial` is the save's record as loaded;
 * `initialPhase` (the phase that record implies on load) keeps a reload in
 * the middle of the sunset from saying the sunset line a second time.
 */
export function createEveningClock(
  initial: EveningRecord | undefined,
  initialPhase: EveningPhase = 'day',
  opts: EveningClockOptions = {},
): EveningClock {
  const rate = opts.rate && opts.rate > 0 ? opts.rate : 1;
  let record: EveningRecord | undefined = isRecord(initial) ? initial : undefined;
  let lastNow: number | null = null;
  let lastPersist: number | null = null;
  // The sunset line is owed only on a day → sunset edge seen in this session.
  let lastPhase: EveningPhase = initialPhase;
  let lineOwed = false;
  let freeNightTicks = 0;

  return {
    record: () => record,
    tick(input) {
      if (!input.jobsDone) {
        lastNow = null;
        return { record, state: { phase: 'day', sunsetProgress: 0 }, sunsetLine: false, closeNow: false, persist: false };
      }
      let persist = false;
      const forDay = eveningRecordFor(record, input.date);
      if (!record || record.date !== forDay.date || record.playedMs !== forDay.playedMs) {
        record = forDay;
        persist = true; // the clock starts: keep that, so a reload resumes here
      }
      // The time since the last tick was play if that tick was playing: a
      // pause (hidden, leaving) counts up to its own moment, then stops.
      if (lastNow !== null) {
        const gap = Math.min(Math.max(0, input.nowMs - lastNow), feel.evening.maxTickGapMs);
        if (gap > 0) record = { date: record.date, playedMs: record.playedMs + gap * rate };
      }
      if (input.playing) {
        lastNow = input.nowMs;
        if (lastPersist === null) lastPersist = input.nowMs;
        else if (input.nowMs - lastPersist >= feel.evening.persistEveryMs) persist = true;
      } else {
        lastNow = null;
      }
      const state = eveningPhase(record.playedMs, input.minutes);
      if (state.phase === 'sunset' && lastPhase === 'day') lineOwed = true;
      if (state.phase !== 'sunset') lineOwed = false;
      lastPhase = state.phase;
      const sunsetLine = lineOwed && !input.busy;
      if (sunsetLine) lineOwed = false;
      freeNightTicks = state.phase === 'night' && !input.busy ? freeNightTicks + 1 : 0;
      const closeNow = freeNightTicks >= NIGHT_FREE_TICKS;
      if (closeNow || persist) {
        persist = true;
        lastPersist = input.nowMs;
      }
      return { record, state, sunsetLine, closeNow, persist };
    },
  };
}
