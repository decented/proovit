import { describe, expect, it } from 'vitest';
import { carryValueBox, dayDate, dayNumberOn, decideDayOnLoad, nextDayNumber, valueBoxMinor } from '@core/session/calendarDay';
import { buildSettlement, completeSettlement } from '@core/economy/settlement';
import { createWallet } from '@core/economy/wallet';
import { completeChore, createSessionDirector, healDayState, setResumePoint } from '@core/session/director';
import { fixedClock, localDateIso } from '@core/clock';
import type { GameDayState, VisitorTurnout } from '@core/types';

const TODAY = '2026-12-15';
const director = createSessionDirector({ lastDayNumber: () => 4 });

function halfDoneDay(): GameDayState {
  let day = director.startDay('p1', TODAY);
  const [a, b] = day.chores;
  day = completeChore(day, a!.choreId, a!.habitat);
  day = completeChore(day, b!.choreId, b!.habitat);
  return setResumePoint(day, { kind: 'minigame', choreId: 'water', choreHabitat: 'goat-pen' });
}

function saveWith(dayState: GameDayState | null, daysCompleted = 4) {
  return { dayState, daysCompleted, totalsHistory: [] };
}

describe('a farm day lasts as long as the calendar date (N-56)', () => {
  it('stamps the local date on the day it starts', () => {
    const day = director.startDay('p1', TODAY);
    expect(day.calendarDate).toBe(TODAY);
    expect(day.dayNumber).toBe(5);
  });

  it('same date: resumes the saved day exactly — done jobs stay done, the parked job stays parked', () => {
    const saved = halfDoneDay();
    const roundTripped = JSON.parse(JSON.stringify(saved)) as GameDayState;
    expect(decideDayOnLoad(roundTripped, TODAY)).toBe('resume');
    // What the app resumes is the saved day itself (healing is a no-op here).
    const resumed = healDayState(roundTripped);
    expect(resumed).toEqual(saved);
    expect(resumed.chores.filter((c) => c.status === 'done')).toHaveLength(2);
    expect(resumed.resumePoint?.choreId).toBe('water');
    expect(dayNumberOn(saveWith(roundTripped), TODAY)).toBe(5);
  });

  it('a new date: a new day with fresh jobs and the next number', () => {
    const saved = halfDoneDay();
    expect(decideDayOnLoad(saved, '2026-12-16')).toBe('new');
    expect(dayNumberOn(saveWith(saved), '2026-12-16')).toBe(6);
    const fresh = createSessionDirector({ lastDayNumber: () => nextDayNumber(saveWith(saved)) - 1 })
      .startDay('p1', '2026-12-16');
    expect(fresh.dayNumber).toBe(6);
    expect(fresh.calendarDate).toBe('2026-12-16');
    expect(fresh.chores.every((c) => c.status === 'available')).toBe(true);
    expect(fresh.resumePoint).toBeNull();
    // A month away is still only the next day: nothing counts the gap.
    expect(dayNumberOn(saveWith(saved), '2027-01-20')).toBe(6);
  });

  it('finished, then back the same date: the finished day, not new jobs, and it cannot close twice', () => {
    const finished: GameDayState = {
      ...halfDoneDay(),
      phase: 'dayComplete',
      resumePoint: null,
      settlement: null,
    };
    expect(decideDayOnLoad(finished, TODAY)).toBe('resumeFinished');
    expect(dayNumberOn(saveWith(finished, 5), TODAY)).toBe(5);
    // dayComplete is terminal: no phase advance, so no second settle or close.
    expect(director.advancePhase(finished)).toBe(finished);
    // The next date does start fresh.
    expect(decideDayOnLoad(finished, '2026-12-16')).toBe('new');
    expect(dayNumberOn(saveWith(finished, 5), '2026-12-16')).toBe(6);
  });

  it('a clock gone backwards resumes the saved day; never a lower or repeated number', () => {
    const saved = halfDoneDay();
    expect(decideDayOnLoad(saved, '2026-12-14')).toBe('resume');
    expect(decideDayOnLoad({ ...saved, phase: 'dayComplete' }, '2025-01-01')).toBe('resumeFinished');
    expect(dayNumberOn(saveWith(saved), '2026-12-14')).toBe(5);
    // Even a save whose counters disagree gets a number past all of them.
    expect(nextDayNumber({ dayState: { dayNumber: 3 }, daysCompleted: 7, totalsHistory: [{ day: 9, totalMinor: 0 }] })).toBe(10);
    expect(nextDayNumber({ dayState: null, daysCompleted: undefined, totalsHistory: [] })).toBe(1);
  });

  it('an old save without a date starts a new day; one with the old numeric date is honoured', () => {
    const undated = { ...halfDoneDay() };
    delete undated.calendarDate;
    expect(dayDate(undated)).toBeNull();
    expect(decideDayOnLoad(undated, TODAY)).toBe('new');
    expect(decideDayOnLoad(null, TODAY)).toBe('new');
    expect(decideDayOnLoad(undefined, TODAY)).toBe('new');

    const legacyToday = { ...undated, visitDate: 20261215 };
    expect(dayDate(legacyToday)).toBe(TODAY);
    expect(decideDayOnLoad(legacyToday, TODAY)).toBe('resume');
    const legacyYesterday = { ...undated, visitDate: 20261214 };
    expect(decideDayOnLoad(legacyYesterday, TODAY)).toBe('new');
    // Junk in either field reads as undated, never as a crash.
    expect(dayDate({ calendarDate: 'soon', visitDate: 7 })).toBeNull();
  });

  it('the clock port gives the local calendar date', () => {
    const at = new Date(2026, 11, 15, 23, 59).getTime();
    expect(localDateIso(at)).toBe('2026-12-15');
    const clock = fixedClock(at);
    expect(clock.localDate()).toBe('2026-12-15');
    clock.advance(2 * 60_000);
    expect(clock.localDate()).toBe('2026-12-16');
  });
});

describe('an uncounted value box keeps its coins into the next day (N-56)', () => {
  const turnout = (amounts: number[]): VisitorTurnout => ({
    contributions: amounts.map((amountMinor, i) => ({ visitorId: `v${i}`, amountMinor, kind: 'left-something' as const })),
  }) as unknown as VisitorTurnout;
  const visit = (amounts: number[]) => ({ turnout: turnout(amounts), expectedMinor: 0, careScore: 1, openMs: 0, openedUtc: null });

  it('carries the box over, counts it once with the new day, and never again', () => {
    // Yesterday: gates opened, visitors paid, the child left before counting.
    const yesterday: GameDayState = { ...director.startDay('p1', '2026-12-14'), phase: 'gatesOpen', gateVisit: visit([200, 0, 50]) };
    expect(valueBoxMinor(yesterday)).toEqual([200, 50]);

    // Today starts fresh, but the box still holds yesterday's coins.
    let today = carryValueBox(director.startDay('p1', TODAY), yesterday);
    expect(today.boxCarryMinor).toEqual([200, 50]);
    expect(today.chores.every((c) => c.status === 'available')).toBe(true);
    expect(valueBoxMinor(today)).toEqual([200, 50]); // morning: nothing new yet

    // Gates open today; the count is yesterday's coins and today's together.
    today = { ...today, phase: 'gatesOpen', gateVisit: visit([100]) };
    const settlement = buildSettlement(valueBoxMinor(today), 'counting', null);
    expect(settlement.totalMinor).toBe(350);
    const done = completeSettlement(createWallet('GBP'), settlement);
    expect(done.wallet.balanceMinor).toBe(350);
    // A second confirm of the same count credits nothing more.
    expect(completeSettlement(done.wallet, done.settlement).wallet.balanceMinor).toBe(350);

    // Counted: the box is empty, so the next day carries nothing.
    const counted: GameDayState = { ...today, settlement: done.settlement, boxCarryMinor: undefined, phase: 'spendSave' };
    expect(valueBoxMinor(counted)).toEqual([]);
    expect(carryValueBox(director.startDay('p1', '2026-12-16'), counted).boxCarryMinor).toBeUndefined();
    // Even a totalled box still marked as carrying is never counted again.
    expect(valueBoxMinor({ ...today, settlement: done.settlement })).toEqual([]);
  });

  it('keeps carrying across several uncounted days, and a counted day carries nothing', () => {
    const d1: GameDayState = { ...director.startDay('p1', '2026-12-13'), phase: 'gatesOpen', gateVisit: visit([100]) };
    const d2 = carryValueBox({ ...director.startDay('p1', '2026-12-14') }, d1); // morning, left early
    const d3 = carryValueBox(director.startDay('p1', TODAY), d2);
    expect(d3.boxCarryMinor).toEqual([100]);
    const finished: GameDayState = { ...d1, phase: 'dayComplete' };
    expect(carryValueBox(director.startDay('p1', TODAY), finished).boxCarryMinor).toBeUndefined();
    expect(carryValueBox(director.startDay('p1', TODAY), null).boxCarryMinor).toBeUndefined();
  });
});
