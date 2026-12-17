/**
 * Progression slice 1 — arrivals through mornings of care, a new farm's
 * two-pen opening, and an existing farm (a save from before the arrivals update) loading with nothing lost.
 *
 * Animals, pens and companions never wait on maths: at most one arrival a
 * morning, each counted from the one before. An existing farm (a goat, a
 * rabbit and a hen, the hutch still promised) keeps every animal, name,
 * coin, decoration and placed item, builds its hutch as promised, and has
 * its later arrivals counted from the day the update first loads.
 */

import { describe, expect, it } from 'vitest';
import type { GameDayState, LearnerState, WorldSave } from '@core/types';
import { createWallet } from '@core/economy/wallet';
import { buildStarterHutch } from '@core/economy/animalGrowth';
import { careMorningsDone, migrateArrivals, morningsUntilNext, nextArrival, noteCareMorning, welcomeArrivals } from '@core/economy/arrivals';
import { tableStatus } from '@core/curriculum/tableLadder';
import { buildChores, createSessionDirector } from '@core/session/director';
import { dayDate, decideDayOnLoad, nextDayNumber } from '@core/session/calendarDay';
import { sanitiseRecentAnswers } from '@core/generator/answerVariety';
import { createEmptyLearnerState } from '@core/learner/learnerModel';
import { initItemState } from '@core/scheduler/stability';
import { animalRegistry, getAnimalDef, guineaPigDef } from '@content/animals';
import { arrivalQueue, companionCycle } from '@content/arrivals';
import { tableSteps } from '@content/atoms';
import { learning } from '@tuning/index';
import { isValidLearnerState, isValidWorldSave } from '@app/persistence/db';
import { migrateInventory, newWorldSave } from '@app/game';

const PLAN = { queue: arrivalQueue, companions: companionCycle };
const animal = (animalId: string, speciesId: string, name: string, extra: Partial<WorldSave['animals'][number]> = {}) =>
  ({ animalId, speciesId, name, trust: 0.55, mood: 'content', fedToday: true, wateredToday: true, ...extra });

/** Shaped like an existing farm from before the arrivals update: three pens, one goat, one rabbit, one hen, the hutch still planned. */
function existingFarmSave(): WorldSave {
  return {
    schemaVersion: 1,
    starterHutch: 'planned',
    profileId: 'p-existing',
    dayState: { dayNumber: 2, phase: 'dayComplete', chores: [] } as unknown as GameDayState,
    wallet: { ...createWallet('GBP'), balanceMinor: 1375 },
    inventory: {
      supplies: { 'feed-bag-goat': 1, 'feed-bag-rabbit': 2, 'grain-bag': 2, 'bedding-bale': 1 },
      owned: ['dec-bunting', 'dec-bench'],
      placedDecorations: { 'slot-1': 'dec-bunting' },
      placedItems: [{ instanceId: 'placed-1', itemId: 'dec-bench', x: 2.5, z: -1, rot: 0.5 }],
      equippedCostume: null,
      pendingDeliveries: [{ itemKind: 'grain-bag', quantity: 1, arrivesDay: 3 }],
    },
    animals: [
      animal('goat-0', 'goat', 'Snowdrop', { named: true, careDays: 2, lastCareDay: 2 }),
      animal('rabbit-0', 'rabbit', 'Hazel', { careDays: 1, lastCareDay: 1 }),
      animal('chicken-0', 'chicken', 'Marigold', { careDays: 2, lastCareDay: 2 }),
    ],
    habitatCleanliness: { 'goat-pen': 0.8, 'rabbit-run': 0.7, 'chicken-coop': 0.75 },
    reputationStars: 3,
    reputationRolling: 0.5,
    unlockedSpecies: ['goat', 'rabbit', 'chicken'],
    valueTalkSeen: true,
    totalsHistory: [{ day: 1, totalMinor: 120 }, { day: 2, totalMinor: 140 }],
    daysCompleted: 2,
    lastPlayedUtc: 1_766_000_000_000,
  };
}

/** Every pen job of the day on `date` done: a morning of care (N-63). */
function cared(save: WorldSave, date: string): WorldSave {
  return noteCareMorning(save, { chores: [{ status: 'done' }] as GameDayState['chores'], calendarDate: date }, date);
}

/** Run one morning: the arrivals check, then every pen job is done. */
function morning(save: WorldSave, day: number): WorldSave {
  return cared(welcomeArrivals(save, animalRegistry, PLAN), `day-${day}`);
}

describe('an existing farm (a save from before the arrivals update) loads with nothing lost', () => {
  it('migrates by adding only the arrival counter, from the day the update loads', () => {
    const before = existingFarmSave();
    const after = migrateArrivals(JSON.parse(JSON.stringify(before)) as WorldSave);
    expect(after).toEqual({ ...before, arrivals: { lastArrivalAfterVisits: 2 }, careMornings: { count: 2, lastDate: null } });
    expect(migrateArrivals(after)).toBe(after); // idempotent
    // Every animal, the rabbit included, with names and the named flag.
    expect(after.animals).toEqual(before.animals);
    expect(after.animals.find((a) => a.speciesId === 'goat')).toMatchObject({ name: 'Snowdrop', named: true });
    expect(after.wallet.balanceMinor).toBe(1375);
    expect(after.inventory).toEqual(before.inventory);
    expect(after.unlockedSpecies).toEqual(['goat', 'rabbit', 'chicken']);
    expect(after.starterHutch).toBe('planned');
    const stored = JSON.parse(JSON.stringify(after));
    expect(isValidWorldSave(stored)).toBe(true);
    expect(stored).toEqual(after);
  });

  it('keeps the rabbit run in the morning jobs: ten jobs on an existing farm', () => {
    const save = migrateArrivals(existingFarmSave());
    const unlocked = animalRegistry.filter((d) => save.unlockedSpecies.includes(d.speciesId));
    const chores = buildChores(3, unlocked.map((d) => d.habitat), unlocked.filter((d) => d.care.producesEggs).map((d) => d.habitat));
    expect(chores).toHaveLength(10);
    expect(chores.some((c) => c.habitat === 'rabbit-run')).toBe(true);
  });

  it('builds the promised hutch first, then one arrival at a time, counted from it', () => {
    let save = migrateArrivals(existingFarmSave());
    // Morning 3: the hutch is the next arrival and the child builds it.
    save = welcomeArrivals(save, animalRegistry, PLAN);
    expect(save.animals).toHaveLength(3);
    save = buildStarterHutch(save, 3, guineaPigDef);
    expect(save.animals.map((a) => a.name)).toEqual(['Snowdrop', 'Hazel', 'Marigold', 'Pebble']);
    save = cared(save, 'day-3');
    const log: string[] = [];
    for (let day = 4; day <= 24; day++) {
      const before = save.animals.length;
      const prevNames = save.animals.map((a) => a.name);
      save = morning(save, day);
      // Nothing is ever removed or renamed.
      expect(save.animals.slice(0, before).map((a) => a.name)).toEqual(prevNames);
      const added = save.animals.slice(before);
      if (added.length) log.push(`${day}:${added.map((a) => a.speciesId).join('+')}`);
      // One arrival a morning: one companion, or one new pen's herd.
      expect(new Set(added.map((a) => a.speciesId)).size).toBeLessThanOrEqual(1);
    }
    // Slice 2: after the hutch come the ten chicks, then the queue carries on.
    expect(log[0]).toBe('5:' + Array(10).fill('chick').join('+'));
    // Then the queue (a second goat, sheep, donkeys), the cockerel as the
    // first to join the hens, then companions one pen at a time in turn.
    expect(log.slice(1)).toEqual(['7:goat', '10:sheep+sheep+sheep', '13:donkey+donkey', '15:cockerel', '17:chicken', '19:rabbit', '21:guinea-pig', '23:chicken']);
    // The mother hen is still the existing farm's own first hen.
    expect(save.animals.find((a) => a.speciesId === 'chicken')!.name).toBe('Marigold');
    // The second goat takes a free default name, never Snowdrop's.
    expect(save.animals.filter((a) => a.speciesId === 'goat').map((a) => a.name)).toEqual(['Snowdrop', 'Clover']);
  });

  it('gets the ten chicks after the hutch, with everything else exactly as it was (slice 2)', () => {
    const before = migrateArrivals(existingFarmSave());
    let save = buildStarterHutch(welcomeArrivals(before, animalRegistry, PLAN), 3, guineaPigDef);
    const withHutch = save;
    save = cared(save, 'day-3');
    for (let day = 4; day <= 5; day++) save = morning(save, day);
    const chicks = save.animals.filter((a) => a.speciesId === 'chick');
    expect(chicks).toHaveLength(10);
    expect(save.unlockedSpecies).toEqual([...withHutch.unlockedSpecies, 'chick']);
    // Nothing else moved: every animal as it was, the coins, the stores, the pens.
    expect(save.animals.filter((a) => a.speciesId !== 'chick')).toEqual(withHutch.animals);
    expect(save.wallet).toEqual(before.wallet);
    expect(save.inventory).toEqual(before.inventory);
    expect(save.habitatCleanliness).toEqual({ ...withHutch.habitatCleanliness, brooder: expect.any(Number) });
    expect(save.starterHutch).toEqual(withHutch.starterHutch);
    // Their mother is the existing farm's own first hen.
    expect(save.animals.find((a) => a.speciesId === 'chicken')!.name).toBe('Marigold');
    const stored = JSON.parse(JSON.stringify(save));
    expect(isValidWorldSave(stored)).toBe(true);
    expect(stored).toEqual(save);
  });

  it('gives an older, grown farm no flood of overdue animals on the first load', () => {
    const grown: WorldSave = {
      ...existingFarmSave(),
      starterHutch: { builtAfterVisits: 3 },
      animals: [...existingFarmSave().animals, animal('guinea-pig-0', 'guinea-pig', 'Pebble'),
        animal('guinea-pig-1', 'guinea-pig', 'Button')],
      unlockedSpecies: ['goat', 'rabbit', 'chicken', 'guinea-pig'],
      daysCompleted: 30,
    };
    let save = migrateArrivals(grown);
    save = morning(save, 31);
    expect(save.animals).toHaveLength(grown.animals.length);
    save = morning(save, 32);
    expect(save.animals).toHaveLength(grown.animals.length);
    save = morning(save, 33);
    // One arrival: the brood of ten chicks (slice 2), then nothing more that morning.
    expect(save.animals).toHaveLength(grown.animals.length + 10);
    expect(save.animals.slice(grown.animals.length).every((a) => a.speciesId === 'chick')).toBe(true);
    save = morning(save, 34);
    expect(save.animals).toHaveLength(grown.animals.length + 10);
    save = morning(save, 35);
    expect(save.animals.at(-1)).toMatchObject({ speciesId: 'goat', name: 'Clover' });
  });

  it('stops counting old 1× answers towards a table, without deleting them', () => {
    const ones = Array.from({ length: 10 }, (_, i) => ({
      ...initItemState({ profileId: 'p', cueItemId: `mult.fact.1x${i + 1}#story`, familyId: 'f', atomId: `mult.fact.1x${i + 1}`, difficultyDefault: 0.25 }),
      unhintedSuccessDates: [0, 86_400_000],
    }));
    const status = tableStatus({ firstTryFamilies: ['1x10', '1x5', '1x7'] }, ones, { steps: tableSteps, ...learning.tables });
    expect([...status.open]).toEqual([10]);
    expect(status.known.size + status.secured.size).toBe(0);
    expect(ones).toHaveLength(10);
  });
});

describe('a new farm', () => {
  it('opens with two pens: Bramble the goat and Marigold the hen, one each', () => {
    const save = newWorldSave('p-new');
    expect(save.animals.map((a) => [a.speciesId, a.name])).toEqual([['goat', 'Bramble'], ['chicken', 'Marigold']]);
    expect(save.unlockedSpecies).toEqual(['goat', 'chicken']);
    expect(save.starterHutch).toBeUndefined();
    expect(save.arrivals).toEqual({ lastArrivalAfterVisits: 0 });
    expect(save.careMornings).toEqual({ count: 0, lastDate: null });
    expect(Object.keys(save.habitatCleanliness).sort()).toEqual(['chicken-coop', 'goat-pen']);
    expect(getAnimalDef('goat')!.care.troughCapacity).toBe(10);
    const chores = buildChores(1, ['goat-pen', 'chicken-coop'], ['chicken-coop']);
    expect(chores).toHaveLength(learning.session.choresPerDay);
  });

  it('welcomes the chicks on the third morning, then one arrival at a time', () => {
    let save = newWorldSave('p-new');
    expect(morningsUntilNext(save, animalRegistry, PLAN)).toMatchObject({ step: { speciesId: 'chick' }, mornings: 2 });
    const log: string[] = [];
    for (let day = 1; day <= 18; day++) {
      const before = save.animals.length;
      save = morning(save, day);
      const added = save.animals.slice(before);
      if (added.length) log.push(`${day}:${added.length === 10 ? 'ten chicks' : added.map((a) => a.name).join('+')}`);
    }
    expect(log).toEqual(['3:ten chicks', '5:Hazel', '7:Clover', '9:Pebble', '12:Fern+Cloud+Thistle', '15:Bertie+Tansy', '17:Rusty']);
    // The cockerel came before any hen companion; the next is a second hen.
    expect(nextArrival(save, animalRegistry, PLAN)).toEqual({ speciesId: 'chicken', herd: 2 });
  });

  it('brings ten chicks to the brooder, every one with its own name, and one cockerel only', () => {
    const save = newWorldSave('p-new');
    expect(nextArrival(save, animalRegistry, PLAN)).toEqual({ speciesId: 'chick', herd: 10 });
    const arrived = welcomeArrivals({ ...save, careMornings: { count: 2, lastDate: 'day-2' } }, animalRegistry, PLAN);
    const chicks = arrived.animals.filter((a) => a.speciesId === 'chick');
    expect(chicks).toHaveLength(10);
    expect(new Set(chicks.map((a) => a.name)).size).toBe(10);
    expect(arrived.unlockedSpecies).toContain('chick');
    expect(arrived.habitatCleanliness).toHaveProperty('brooder');
    expect(getAnimalDef('cockerel')!.count).toBe(1);
    expect(arrivalQueue.filter((s) => s.speciesId === 'cockerel')).toEqual([{ speciesId: 'cockerel', herd: 1 }]);
    expect(companionCycle).not.toContain('cockerel');
  });
});

// ---------------------------------------------------------------------------
// Arrivals with the calendar day (N-56 with N-58)
// ---------------------------------------------------------------------------

const director = createSessionDirector({ lastDayNumber: () => 0 });

/**
 * Opening the farm on `today`, in beginDay's order: only a new calendar date
 * starts a new day and runs the morning's arrivals check; the same date
 * resumes the saved day and checks nothing.
 */
function openFarm(save: WorldSave, today: string): WorldSave {
  if (decideDayOnLoad(save.dayState, today) !== 'new') return save;
  const next = welcomeArrivals(save, animalRegistry, PLAN);
  const days = createSessionDirector({ lastDayNumber: () => nextDayNumber(save) - 1 });
  return { ...next, dayState: days.startDay(next.profileId, today) };
}

describe('arrivals count real mornings, never reloads (N-56)', () => {
  it('reload on the same date: no second arrival, the same day', () => {
    // Two mornings of care on a new farm: the chicks are due on the third.
    let save: WorldSave = { ...newWorldSave('p-cal'), careMornings: { count: 2, lastDate: '2026-12-14' },
      dayState: { ...director.startDay('p-cal', '2026-12-14'), phase: 'dayComplete' } };
    save = openFarm(save, '2026-12-15');
    expect(save.animals).toHaveLength(12);
    expect(save.animals.slice(2).every((a) => a.speciesId === 'chick')).toBe(true);
    const day = save.dayState!;
    expect(day.calendarDate).toBe('2026-12-15');

    // Reload, twice, the same date: the day resumes and nothing arrives.
    expect(decideDayOnLoad(save.dayState, '2026-12-15')).not.toBe('new');
    for (let i = 0; i < 2; i++) save = openFarm(save, '2026-12-15');
    expect(save.animals).toHaveLength(12);
    expect(save.dayState).toBe(day);
    // Even run again on the same save, the morning check is a no-op.
    expect(welcomeArrivals(save, animalRegistry, PLAN)).toBe(save);

    // Cared for today, then reloaded today: still nothing.
    save = cared({ ...save, dayState: { ...day, phase: 'dayComplete' } }, '2026-12-15');
    save = openFarm(save, '2026-12-15');
    expect(save.animals).toHaveLength(12);
    // The next date is one morning after the chicks: too soon for the rabbit.
    save = openFarm(save, '2026-12-16');
    expect(save.animals).toHaveLength(12);
    save = openFarm(cared({ ...save, dayState: { ...save.dayState!, phase: 'dayComplete' } }, '2026-12-16'), '2026-12-17');
    expect(save.animals.at(-1)!.name).toBe('Hazel');
    expect(save.animals).toHaveLength(13);
  });

  it('an existing-farm save (numeric visit date, no learner memory) loads with nothing lost', () => {
    const old: WorldSave = {
      ...existingFarmSave(),
      animals: [
        animal('goat-0', 'goat', 'Bramble', { careDays: 2, lastCareDay: 2 }),
        animal('rabbit-0', 'rabbit', 'Hazel', { named: true, careDays: 2, lastCareDay: 2 }),
        animal('chicken-0', 'chicken', 'Marigold', { careDays: 2, lastCareDay: 2 }),
      ],
      dayState: { ...director.startDay('p-existing', '2026-12-15'), dayNumber: 2, calendarDate: undefined,
        visitDate: 20261215 } as GameDayState,
    };
    delete (old.dayState as Partial<GameDayState>).calendarDate;
    const stored = JSON.parse(JSON.stringify(old)) as WorldSave;
    expect(isValidWorldSave(stored)).toBe(true);
    const loaded = migrateArrivals(migrateInventory(stored));
    // Only additive fields appear: the arrival and care counters and the outfit slot.
    const { arrivals, careMornings, inventory, ...rest } = loaded;
    const { inventory: oldInventory, ...oldRest } = stored;
    expect(rest).toEqual(oldRest);
    expect(inventory).toMatchObject(oldInventory);
    expect(arrivals).toEqual({ lastArrivalAfterVisits: 2 });
    expect(careMornings).toEqual({ count: 2, lastDate: null });
    expect(loaded.animals.map((a) => [a.speciesId, a.name, a.named === true]))
      .toEqual([['goat', 'Bramble', false], ['rabbit', 'Hazel', true], ['chicken', 'Marigold', false]]);
    expect(loaded.wallet.balanceMinor).toBe(1375);
    expect(loaded.inventory.placedItems).toEqual([{ instanceId: 'placed-1', itemId: 'dec-bench', x: 2.5, z: -1, rot: 0.5 }]);
    expect(loaded.starterHutch).toBe('planned');

    // Saved earlier today by the older build: the day resumes, nothing arrives.
    expect(dayDate(loaded.dayState!)).toBe('2026-12-15');
    expect(openFarm(loaded, '2026-12-15')).toBe(loaded);
    // Tomorrow: a new day, but the promised hutch still comes first.
    const tomorrow = openFarm(loaded, '2026-12-16');
    expect(tomorrow.animals).toEqual(loaded.animals);
    expect(tomorrow.dayState!.dayNumber).toBe(3);

    // The learner record from before N-57 and slice 1 reads as empty memory.
    const learner = JSON.parse(JSON.stringify(createEmptyLearnerState('p-existing'))) as LearnerState;
    delete (learner as Partial<LearnerState>).recentAnswers;
    delete (learner as Partial<LearnerState>).firstTryFamilies;
    expect(isValidLearnerState(learner)).toBe(true);
    expect(sanitiseRecentAnswers(learner.recentAnswers)).toEqual([]);
    expect([...tableStatus(learner, [], { steps: tableSteps, ...learning.tables }).open]).toEqual([10]);
  });
});

// ---------------------------------------------------------------------------
// Arrivals never wait on maths: mornings of care, not counted boxes (N-63)
// ---------------------------------------------------------------------------

/** A new day on `date` with every pen job done, or only the first `done` of them. */
function dayOn(save: WorldSave, date: string, done = Infinity): GameDayState {
  const day = director.startDay(save.profileId, date);
  return { ...day, chores: day.chores.map((c, i) => (i < done ? { ...c, status: 'done' as const } : c)) };
}

describe('a morning of care counts the pen jobs, not the value box (N-63)', () => {
  it('jobs all done and left before the box is counted: the morning counts, and the chicks still come', () => {
    let save = newWorldSave('p-care');
    for (const date of ['2026-12-14', '2026-12-15']) {
      save = openFarm(save, date);
      // Every pen job done; the child leaves before counting the box.
      const day = dayOn(save, date);
      save = noteCareMorning({ ...save, dayState: day }, day, date);
      expect(save.daysCompleted).toBeUndefined(); // nothing was settled
    }
    expect(careMorningsDone(save)).toBe(2);
    expect(morningsUntilNext(save, animalRegistry, PLAN)).toMatchObject({ step: { speciesId: 'chick' }, mornings: 0 });
    save = openFarm(save, '2026-12-16');
    expect(save.animals.filter((a) => a.speciesId === 'chick')).toHaveLength(10);
  });

  it('the same date counts once, however often its jobs are finished or reloaded', () => {
    let save = newWorldSave('p-once');
    const day = dayOn(save, '2026-12-14');
    save = noteCareMorning(save, day, '2026-12-14');
    expect(save.careMornings).toEqual({ count: 1, lastDate: '2026-12-14' });
    expect(noteCareMorning(save, day, '2026-12-14')).toBe(save);
    // A tab left open past midnight still belongs to the day's own date.
    expect(noteCareMorning(save, day, '2026-12-15')).toBe(save);
    expect(careMorningsDone(cared(save, '2026-12-15'))).toBe(2);
  });

  it('a day with a pen job still to do does not count', () => {
    const save = newWorldSave('p-part');
    const day = dayOn(save, '2026-12-14', 6); // seven jobs on a new farm, six done
    expect(day.chores.filter((c) => c.status !== 'done')).toHaveLength(1);
    expect(noteCareMorning(save, day, '2026-12-14')).toBe(save);
    expect(noteCareMorning(save, { ...day, chores: [] }, '2026-12-14')).toBe(save);
  });

  it('a settled day alone moves nothing: the homes countdown runs on mornings of care', () => {
    const save = migrateArrivals(newWorldSave('p-count'));
    const settled = { ...save, daysCompleted: 5 };
    expect(morningsUntilNext(settled, animalRegistry, PLAN)).toEqual(morningsUntilNext(save, animalRegistry, PLAN));
    expect(welcomeArrivals(settled, animalRegistry, PLAN)).toBe(settled);
    expect(morningsUntilNext(cared(save, 'd1'), animalRegistry, PLAN)!.mornings).toBe(1);
  });

  it('migrates an older save without crediting its inflated day numbers or setting anything back', () => {
    // An existing farm before this update: many day numbers from the old
    // "Another day" button, a hutch still promised, no arrival counter.
    const existing: WorldSave = { ...existingFarmSave(), daysCompleted: 14,
      dayState: { ...director.startDay('p-existing', '2026-12-15'), dayNumber: 20, phase: 'dayComplete' } };
    const loaded = migrateArrivals(existing);
    expect(loaded.careMornings).toEqual({ count: 14, lastDate: null });
    expect(loaded.starterHutch).toBe('planned'); // promised, still promised
    expect(morningsUntilNext(loaded, animalRegistry, PLAN)).toBeNull(); // the hutch comes first
    // After the hutch, the next arrival is a full wait away, never overdue.
    const built = buildStarterHutch(loaded, 21, guineaPigDef);
    expect(morningsUntilNext(built, animalRegistry, PLAN)).toMatchObject({ step: { speciesId: 'chick' }, mornings: 2 });
    // A second load migrates nothing, and the save stores and reloads as is.
    expect(migrateArrivals(loaded)).toBe(loaded);
    const stored = JSON.parse(JSON.stringify(loaded));
    expect(isValidWorldSave(stored)).toBe(true);
    expect(stored).toEqual(loaded);

    // A save that already counted arrivals keeps exactly the mornings it had left.
    const counting: WorldSave = { ...newWorldSave('p-mid'), daysCompleted: 3, arrivals: { lastArrivalAfterVisits: 2 } };
    delete (counting as Partial<WorldSave>).careMornings;
    const before = morningsUntilNext(counting, animalRegistry, PLAN);
    const after = migrateArrivals(counting);
    expect(after.careMornings).toEqual({ count: 3, lastDate: null });
    expect(after.arrivals).toEqual({ lastArrivalAfterVisits: 2 });
    expect(morningsUntilNext(after, animalRegistry, PLAN)).toEqual(before);
    expect(migrateArrivals(after)).toBe(after);
  });
});

describe('malformed saved arrivals data reads as safe defaults', () => {
  const grown = (): WorldSave => ({
    ...newWorldSave('p-bad'),
    animals: [animal('goat-0', 'goat', 'Bramble'), animal('chicken-0', 'chicken', 'Marigold'), animal('rabbit-0', 'rabbit', 'Hazel')],
    unlockedSpecies: ['goat', 'chicken', 'rabbit'],
    careMornings: { count: 5, lastDate: null },
  });
  const bad = (save: WorldSave, patch: Record<string, unknown>) => ({ ...save, ...patch }) as unknown as WorldSave;

  it('an empty arrivals object never brings an animal at once, and the countdown still shows', () => {
    const save = bad(grown(), { arrivals: {} });
    expect(welcomeArrivals(save, animalRegistry, PLAN)).toBe(save);
    const left = morningsUntilNext(save, animalRegistry, PLAN);
    expect(left?.mornings).toBeGreaterThan(0);
    expect(Number.isFinite(left?.mornings)).toBe(true);
  });

  it('non-finite or non-number values count as defaults, never concatenate', () => {
    for (const value of [Number.NaN, Infinity, -Infinity, '5', null, {}, -3]) {
      const save = bad(grown(), { arrivals: { lastArrivalAfterVisits: value }, careMornings: { count: value, lastDate: null }, daysCompleted: 4 });
      // The morning count falls back to the settled days, a number.
      expect(careMorningsDone(save), String(value)).toBe(4);
      expect(welcomeArrivals(save, animalRegistry, PLAN)).toBe(save);
      const left = morningsUntilNext(save, animalRegistry, PLAN);
      expect(Number.isFinite(left?.mornings), String(value)).toBe(true);
      const cared = noteCareMorning(save, { chores: [{ status: 'done' }] as never, calendarDate: '2026-12-20' }, '2026-12-20');
      expect(cared.careMornings?.count, String(value)).toBe(5);
    }
    const noCounters = bad(grown(), { careMornings: undefined, daysCompleted: undefined, totalsHistory: undefined });
    expect(careMorningsDone(noCounters)).toBe(0);
  });

  it('migration repairs the bad values and is then idempotent', () => {
    const save = bad(grown(), { arrivals: { lastArrivalAfterVisits: '7' }, careMornings: { count: 'x', lastDate: 3 }, daysCompleted: 6 });
    const fixed = migrateArrivals(save);
    expect(fixed.careMornings).toEqual({ count: 6, lastDate: null });
    expect(fixed.arrivals).toEqual({ lastArrivalAfterVisits: 6 });
    expect(migrateArrivals(fixed)).toBe(fixed);
    const good = grown();
    expect(migrateArrivals({ ...good, arrivals: { lastArrivalAfterVisits: 2 } })).toMatchObject({ arrivals: { lastArrivalAfterVisits: 2 }, careMornings: { count: 5 } });
  });
});

