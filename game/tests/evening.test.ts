/**
 * Playtime after the jobs (N-78): the phase is worked out from counted play
 * and the current setting, never stored; only active play counts; a reload
 * resumes, a new date starts fresh; night never interrupts an open job; and
 * nothing here writes an evidence record.
 */

import { describe, expect, it } from 'vitest';
import { feel } from '@tuning/index';
import {
  clampPlaytimeMinutes,
  createEveningClock,
  eveningLight,
  eveningPhase,
  eveningRecordFor,
  jobsAllDone,
  playtimeMinutes,
  sunsetSpanMs,
  type EveningTickInput,
} from '@core/session/evening';
import { createEthicsGuard } from '@core/session/ethicsGuard';
import { lintCatalogue, defaultLintConfig } from '@core/session/stringLint';
import { catalogue } from '@content/strings';
import { evening as eveningStrings } from '@content/strings/en-GB/evening';
import { newWorldSave } from '@app/game';
import { isValidWorldSave } from '@app/persistence/db';

const MIN = 60 * 1000;
const DATE = '2026-12-15';

function input(over: Partial<EveningTickInput>): EveningTickInput {
  return { nowMs: 0, date: DATE, jobsDone: true, playing: true, busy: false, minutes: 15, ...over };
}

/** Plays `ms` of visible, unbusy farm time in tuned ticks, from `from`. */
function play(clock: ReturnType<typeof createEveningClock>, from: number, ms: number, over: Partial<EveningTickInput> = {}) {
  const step = feel.evening.tickMs;
  let now = from;
  let last = clock.tick(input({ nowMs: now, ...over }));
  const seen = { sunsetLines: 0, closes: 0, persists: 0 };
  while (now < from + ms) {
    now += step;
    last = clock.tick(input({ nowMs: now, ...over }));
    if (last.sunsetLine) seen.sunsetLines++;
    if (last.closeNow) seen.closes++;
    if (last.persist) seen.persists++;
  }
  return { last, now, seen };
}

describe('the setting', () => {
  it('defaults to fifteen minutes, null means no limit, and other lengths are clamped', () => {
    expect(feel.evening.defaultMinutes).toBe(15);
    expect(playtimeMinutes(undefined)).toBe(15);
    expect(playtimeMinutes({ minutes: null })).toBeNull();
    expect(playtimeMinutes({ minutes: 30 })).toBe(30);
    expect(playtimeMinutes({ minutes: 1 })).toBe(feel.evening.minMinutes);
    expect(playtimeMinutes({ minutes: 10_000 })).toBe(feel.evening.maxMinutes);
    expect(clampPlaytimeMinutes(12.6)).toBe(13);
    expect(clampPlaytimeMinutes(Number.NaN)).toBe(15);
  });
});

describe('the phase', () => {
  it('is day until the sunset, sunset over its last minutes, then night', () => {
    const span = sunsetSpanMs(15 * MIN);
    expect(span).toBe(feel.evening.sunsetMs);
    expect(eveningPhase(0, 15)).toEqual({ phase: 'day', sunsetProgress: 0 });
    expect(eveningPhase(15 * MIN - span - 1, 15).phase).toBe('day');
    expect(eveningPhase(15 * MIN - span, 15)).toEqual({ phase: 'sunset', sunsetProgress: 0 });
    expect(eveningPhase(15 * MIN - span / 2, 15).sunsetProgress).toBeCloseTo(0.5);
    expect(eveningPhase(15 * MIN - 1, 15).phase).toBe('sunset');
    expect(eveningPhase(15 * MIN, 15)).toEqual({ phase: 'night', sunsetProgress: 1 });
  });

  it('clamps the sunset for a short allowance', () => {
    const span = sunsetSpanMs(5 * MIN);
    expect(span).toBe(5 * MIN * feel.evening.sunsetMaxShare);
    expect(span).toBeLessThan(feel.evening.sunsetMs);
    expect(eveningPhase(5 * MIN - span - 1, 5).phase).toBe('day');
    expect(eveningPhase(5 * MIN - span, 5).phase).toBe('sunset');
  });

  it('never darkens with no limit, however long the play', () => {
    expect(eveningPhase(48 * 60 * MIN, null)).toEqual({ phase: 'day', sunsetProgress: 0 });
    expect(eveningLight(eveningPhase(48 * 60 * MIN, null), false)).toBe(0);
  });

  it('a longer setting turns night back into day, with nothing stored to undo', () => {
    const played = 16 * MIN;
    expect(eveningPhase(played, 15).phase).toBe('night');
    expect(eveningPhase(played, 30).phase).toBe('day');
    expect(eveningPhase(played, null).phase).toBe('day');
  });

  it('less motion steps to the same end states', () => {
    const mid = eveningPhase(14 * MIN, 15);
    expect(eveningLight(mid, true)).toBe(feel.evening.sunsetGlowShare);
    expect(eveningLight(eveningPhase(15 * MIN, 15), true)).toBe(1);
    expect(eveningLight(eveningPhase(15 * MIN, 15), false)).toBe(1);
    expect(eveningLight(eveningPhase(0, 15), true)).toBe(0);
  });
});

describe('the record', () => {
  it('a new date starts fresh and the same date resumes', () => {
    expect(eveningRecordFor({ date: '2026-12-14', playedMs: 9 * MIN }, DATE)).toEqual({ date: DATE, playedMs: 0 });
    expect(eveningRecordFor({ date: DATE, playedMs: 9 * MIN }, DATE)).toEqual({ date: DATE, playedMs: 9 * MIN });
    expect(eveningRecordFor(undefined, DATE)).toEqual({ date: DATE, playedMs: 0 });
    expect(eveningRecordFor({ date: DATE, playedMs: Number.NaN } as never, DATE)).toEqual({ date: DATE, playedMs: 0 });
  });

  it('needs every job done', () => {
    expect(jobsAllDone([])).toBe(false);
    expect(jobsAllDone([{ status: 'done' }, { status: 'pending' } as never])).toBe(false);
    expect(jobsAllDone([{ status: 'done' }, { status: 'done' }])).toBe(true);
  });

  it('older saves without the fields still load', () => {
    // A fresh farm has no day yet; give it one, as the first visit does.
    const save = { ...newWorldSave('p-1' as never), dayState: {} as never };
    expect(save.evening).toBeUndefined();
    expect(isValidWorldSave(save)).toBe(true);
    expect(isValidWorldSave({ ...save, evening: { date: DATE, playedMs: 5 }, playtimeAfterChores: { minutes: null } })).toBe(true);
  });
});

describe('the session clock', () => {
  it('has no limit at all before the jobs are done', () => {
    const clock = createEveningClock(undefined);
    const { last } = play(clock, 0, 60 * MIN, { jobsDone: false });
    expect(last.record).toBeUndefined();
    expect(last.state.phase).toBe('day');
  });

  it('starts at zero the moment the jobs are done, and keeps that at once', () => {
    const clock = createEveningClock(undefined);
    const first = clock.tick(input({ nowMs: 1000 }));
    expect(first.record).toEqual({ date: DATE, playedMs: 0 });
    expect(first.persist).toBe(true);
  });

  it('counts only active play: hidden time, lobby time and long gaps do not count', () => {
    const clock = createEveningClock(undefined);
    play(clock, 0, 2 * MIN);
    expect(clock.record()!.playedMs).toBe(2 * MIN);
    // Hidden 800 ms after the last count: play up to that moment counts…
    clock.tick(input({ nowMs: 2 * MIN + 800, playing: false }));
    expect(clock.record()!.playedMs).toBe(2 * MIN + 800);
    // …and the hour hidden does not.
    clock.tick(input({ nowMs: 62 * MIN, playing: false }));
    // Back: the first visible tick only restarts the count.
    clock.tick(input({ nowMs: 62 * MIN + 5 }));
    expect(clock.record()!.playedMs).toBe(2 * MIN + 800);
    // A laptop that slept while visible: the gap is not believed.
    clock.tick(input({ nowMs: 200 * MIN }));
    expect(clock.record()!.playedMs).toBe(2 * MIN + 800 + feel.evening.maxTickGapMs);
  });

  it('a reload resumes the count, so a refresh never buys more time', () => {
    const a = createEveningClock(undefined);
    play(a, 0, 10 * MIN);
    const saved = a.record();
    expect(saved!.playedMs).toBe(10 * MIN);
    const b = createEveningClock(saved, eveningPhase(saved!.playedMs, 15).phase);
    const first = b.tick(input({ nowMs: 999 * MIN }));
    expect(first.record!.playedMs).toBe(10 * MIN);
    expect(first.persist).toBe(false);
  });

  it('a new calendar date starts fresh', () => {
    const clock = createEveningClock({ date: '2026-12-14', playedMs: 15 * MIN }, 'night');
    const first = clock.tick(input({ nowMs: 0 }));
    expect(first.record).toEqual({ date: DATE, playedMs: 0 });
    expect(first.state.phase).toBe('day');
  });

  it('writes on a coarse interval while playing', () => {
    const clock = createEveningClock(undefined);
    const { seen } = play(clock, 0, 5 * MIN);
    const expected = Math.floor((5 * MIN) / feel.evening.persistEveryMs);
    // the first record of the day, then one each interval
    expect(seen.persists).toBeGreaterThanOrEqual(expected);
    expect(seen.persists).toBeLessThanOrEqual(expected + 1);
  });

  it('says the sunset line once, on the edge, and not again after a reload mid-sunset', () => {
    const clock = createEveningClock(undefined);
    const { seen, last } = play(clock, 0, 14 * MIN);
    expect(last.state.phase).toBe('sunset');
    expect(seen.sunsetLines).toBe(1);
    const reloaded = createEveningClock(clock.record(), 'sunset');
    const again = play(reloaded, 0, 30 * 1000);
    expect(again.seen.sunsetLines).toBe(0);
  });

  it('holds the sunset line while a job is open, then says it', () => {
    const clock = createEveningClock({ date: DATE, playedMs: 11 * MIN }, 'day');
    const busy = play(clock, 0, 2 * MIN, { busy: true });
    expect(busy.last.state.phase).toBe('sunset');
    expect(busy.seen.sunsetLines).toBe(0);
    const free = clock.tick(input({ nowMs: busy.now + 1000 }));
    expect(free.sunsetLine).toBe(true);
  });

  it('never interrupts a job: night waits for the next free moment', () => {
    const clock = createEveningClock({ date: DATE, playedMs: 14.5 * MIN }, 'sunset');
    const busy = play(clock, 0, 2 * MIN, { busy: true });
    expect(busy.last.state.phase).toBe('night');
    expect(busy.seen.closes).toBe(0);
    // One free tick is not yet a settled moment (it may be the gap between
    // two steps of one flow); the next free one is.
    const gap = clock.tick(input({ nowMs: busy.now + 1000, busy: false }));
    expect(gap.closeNow).toBe(false);
    const between = clock.tick(input({ nowMs: busy.now + 2000, busy: true }));
    expect(between.closeNow).toBe(false);
    clock.tick(input({ nowMs: busy.now + 3000, busy: false }));
    const free = clock.tick(input({ nowMs: busy.now + 4000, busy: false }));
    expect(free.closeNow).toBe(true);
    expect(free.persist).toBe(true);
  });

  it('a longer setting reopens the day for a farm already at night', () => {
    const clock = createEveningClock({ date: DATE, playedMs: 20 * MIN }, 'night');
    expect(clock.tick(input({ nowMs: 0, minutes: 15 })).state.phase).toBe('night');
    const raised = clock.tick(input({ nowMs: 1, minutes: 30 }));
    expect(raised.state.phase).toBe('day');
    expect(raised.closeNow).toBe(false);
    const unlimited = clock.tick(input({ nowMs: 2, minutes: null }));
    expect(unlimited.state.phase).toBe('day');
  });

  it('writes only the evening record: no evidence of any kind', () => {
    const clock = createEveningClock(undefined);
    const { last } = play(clock, 0, 16 * MIN);
    expect(last.state.phase).toBe('night');
    expect(Object.keys(last).sort()).toEqual(['closeNow', 'persist', 'record', 'state', 'sunsetLine']);
    expect(Object.keys(last.record!).sort()).toEqual(['date', 'playedMs']);
  });
});

describe('the ethics guard and the words', () => {
  it('keeps every timer and urgency rule off', () => {
    const guard = createEthicsGuard(catalogue, defaultLintConfig, false);
    expect(guard.rules.visibleTimers).toBe(false);
    expect(guard.rules.timeLimitedEvents).toBe(false);
    expect(guard.rules.guiltOrUrgencyDialogue).toBe(false);
    expect(guard.rules.postStopRetentionPrompt).toBe(false);
  });

  it('the new strings pass the lint, and the child never sees a number', () => {
    expect(lintCatalogue(eveningStrings)).toEqual([]);
    for (const [key, entry] of Object.entries(eveningStrings)) {
      expect(catalogue[key]).toBe(entry);
      if (!key.startsWith('parent.')) {
        expect(entry.text).not.toMatch(/\d|\{|minute|hurry|soon|clock|time/i);
      }
    }
  });
});
