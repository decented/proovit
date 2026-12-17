/**
 * Arrivals through mornings of care (progression slice 1).
 *
 * Animals, pens and companions never wait on maths. One arrival a morning at
 * most, each counted from the previous arrival (not from fixed farm days),
 * walking an ordered queue and then a cycle of companions. The queue and
 * the waits are injected (content and tuning), so this stays pure.
 *
 * A morning of care (N-63) is a calendar date on which that day's pen jobs
 * (feed, water, muck out and eggs, for every pen) were all done, whether or
 * not the value box was counted or the day was finished. It has its own
 * counter on the save (`careMornings`), and a date counts once. The arrival
 * waits and the homes list's countdown count these mornings; the settled-day
 * counter (`daysCompleted`) is left to what it always counted.
 *
 * Older farms: a planned starter hutch is still the next arrival and the
 * child builds it as promised; nothing else arrives before it. Arrivals on
 * an older farm count from the morning this update first loads
 * (`migrateArrivals`), so overdue animals never flood in at once.
 */

import type { AnimalDef, GameDayState, WorldSave } from '@core/types';
import { feel } from '@tuning/index';

export interface ArrivalStep {
  speciesId: string;
  /** The herd this arrival brings the pen up to. */
  herd: number;
  /** A bigger animal: a longer wait before it comes. */
  large?: boolean;
}

export interface ArrivalPlan {
  queue: readonly ArrivalStep[];
  companions: readonly string[];
  gapMornings?: number;
  largeGapMornings?: number;
}

type Animal = WorldSave['animals'][number];

function herdOf(save: Pick<WorldSave, 'animals'>, speciesId: string): number {
  return save.animals.filter((a) => a.speciesId === speciesId).length;
}

type CareCount = Pick<WorldSave, 'careMornings' | 'daysCompleted' | 'totalsHistory'>;

/** Mornings of care so far (N-63). A save not yet migrated reads its settled
 *  days, as before; every loaded save carries the counter. */
export function careMorningsDone(save: CareCount): number {
  return finiteCount(save.careMornings?.count)
    ?? finiteCount(save.daysCompleted)
    ?? (Array.isArray(save.totalsHistory) ? save.totalsHistory.length : 0);
}

/** A saved count read safely: a finite, non-negative number, else undefined.
 *  A missing field, a string or NaN never becomes a count (no "5" + 1 = "51"). */
function finiteCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

/**
 * Count today as a morning of care once every pen job of the day is done.
 * A date counts once, however often it is reloaded or replayed; a day with a
 * job still to do does not count. Returns the same save when nothing changes.
 */
export function noteCareMorning(
  save: WorldSave,
  day: Pick<GameDayState, 'chores' | 'calendarDate'>,
  today: string,
): WorldSave {
  if (day.chores.length === 0 || !day.chores.every((c) => c.status === 'done')) return save;
  const date = day.calendarDate ?? today;
  if (save.careMornings?.lastDate === date) return save;
  return { ...save, careMornings: { count: careMorningsDone(save) + 1, lastDate: date } };
}

/** The next arrival, or null when every pen is full. */
export function nextArrival(
  save: Pick<WorldSave, 'animals' | 'unlockedSpecies'>,
  defs: readonly AnimalDef[],
  plan: ArrivalPlan,
): ArrivalStep | null {
  for (const step of plan.queue) {
    const def = defs.find((d) => d.speciesId === step.speciesId);
    if (!def) continue; // a slot for a species that does not exist yet
    if (herdOf(save, step.speciesId) < Math.min(step.herd, def.count)) return step;
  }
  const maxCount = Math.max(0, ...plan.companions.map((id) => defs.find((d) => d.speciesId === id)?.count ?? 0));
  for (let level = 2; level <= maxCount; level++) {
    for (const id of plan.companions) {
      const def = defs.find((d) => d.speciesId === id);
      if (!def || !save.unlockedSpecies.includes(id) || def.count < level) continue;
      if (herdOf(save, id) < level) return { speciesId: id, herd: level };
    }
  }
  return null;
}

/** Mornings of care still to go before the next arrival (0 = next morning). */
export function morningsUntilNext(
  save: Pick<WorldSave, 'animals' | 'unlockedSpecies' | 'arrivals' | 'careMornings' | 'daysCompleted' | 'totalsHistory' | 'starterHutch'>,
  defs: readonly AnimalDef[],
  plan: ArrivalPlan,
): { step: ArrivalStep; mornings: number } | null {
  if (save.starterHutch === 'planned') return null;
  const step = nextArrival(save, defs, plan);
  if (!step) return null;
  const last = lastArrival(save);
  const gap = gapFor(step, plan);
  return { step, mornings: Math.max(0, gap - (careMorningsDone(save) - last)) };
}

function gapFor(step: ArrivalStep, plan: ArrivalPlan): number {
  return step.large
    ? (plan.largeGapMornings ?? feel.arrivals.largeGapMornings)
    : (plan.gapMornings ?? feel.arrivals.gapMornings);
}

function lastArrival(save: Pick<WorldSave, 'arrivals' | 'starterHutch'> & CareCount): number {
  // A missing or malformed value counts from today's mornings: nothing
  // arrives at once and the countdown shows the full wait.
  const saved = finiteCount(save.arrivals?.lastArrivalAfterVisits);
  if (saved !== undefined) return saved;
  if (save.starterHutch && save.starterHutch !== 'planned') {
    const built = finiteCount(save.starterHutch.builtAfterVisits);
    if (built !== undefined) return built;
  }
  return careMorningsDone(save);
}

/**
 * Who a step brings in, by animal id and name: names from the registry,
 * never reusing a name already in the pen. The one place the name is chosen,
 * so the homes list promises exactly the name that arrives.
 */
export function arrivalAnimals(
  save: Pick<WorldSave, 'animals'>,
  step: ArrivalStep,
  def: AnimalDef,
): { animalId: string; name: string }[] {
  const herd = save.animals.filter((a) => a.speciesId === def.speciesId);
  const target = Math.min(step.herd, def.count);
  const additions: { animalId: string; name: string }[] = [];
  const usedIds = new Set(save.animals.map((a) => a.animalId));
  const usedNames = new Set(herd.map((a) => a.name));
  for (let i = 0; herd.length + additions.length < target && i < 64; i++) {
    const animalId = def.speciesId + '-' + i;
    if (usedIds.has(animalId)) continue;
    const byIndex = def.defaultNames[i];
    const name = byIndex && !usedNames.has(byIndex)
      ? byIndex
      : def.defaultNames.find((n) => !usedNames.has(n)) ?? byIndex ?? def.defaultNames[0]!;
    usedIds.add(animalId);
    usedNames.add(name);
    additions.push({ animalId, name });
  }
  return additions;
}

/**
 * Bring one step's animals in: names from the registry, never reusing a name
 * already in the pen. A new kind of animal moving into a home that is already
 * lived in (the cockerel into the hen house) leaves that home as it was.
 */
export function applyArrival(
  save: WorldSave,
  step: ArrivalStep,
  def: AnimalDef,
  afterVisits: number,
  defs: readonly AnimalDef[] = [],
): WorldSave {
  const additions: Animal[] = arrivalAnimals(save, step, def).map(({ animalId, name }) => ({
    animalId, speciesId: def.speciesId, name, trust: feel.expansion.arrivalTrust,
    mood: 'content', fedToday: false, wateredToday: false,
  }));
  const newPen = !save.unlockedSpecies.includes(def.speciesId);
  const homeLivedIn = defs.some((d) =>
    d.habitat === def.habitat && d.speciesId !== def.speciesId && save.unlockedSpecies.includes(d.speciesId));
  return {
    ...save,
    animals: [...save.animals, ...additions],
    unlockedSpecies: newPen ? [...save.unlockedSpecies, def.speciesId] : save.unlockedSpecies,
    habitatCleanliness: newPen && !homeLivedIn
      ? { ...save.habitatCleanliness, [def.habitat]: feel.expansion.arrivalCleanliness }
      : save.habitatCleanliness,
    arrivals: { lastArrivalAfterVisits: afterVisits },
  };
}

/**
 * The morning check: at most one arrival, when enough mornings of care have
 * passed since the last one. Day numbers never count (N-63): an older farm's
 * day number can run ahead of the real mornings.
 */
export function welcomeArrivals(
  save: WorldSave,
  defs: readonly AnimalDef[],
  plan: ArrivalPlan,
): WorldSave {
  if (save.starterHutch === 'planned') return save; // the child's hutch comes first
  const step = nextArrival(save, defs, plan);
  if (!step) return save;
  const def = defs.find((d) => d.speciesId === step.speciesId);
  if (!def) return save;
  const done = careMorningsDone(save);
  if (done - lastArrival(save) < gapFor(step, plan)) return save;
  return applyArrival(save, step, def, done, defs);
}

/**
 * First load after the update. The care counter starts from the settled-day
 * count the save already has, and the next arrival is counted from that same
 * point, so nothing is credited from old day numbers and nothing already on
 * its way is set back: a save that already counts arrivals keeps exactly the
 * mornings it had left, and one that never did counts from today. A promised
 * hutch stays promised. Leaves everything else untouched. Idempotent.
 */
export function migrateArrivals(save: WorldSave): WorldSave {
  const countOk = finiteCount(save.careMornings?.count) !== undefined;
  const lastOk = finiteCount(save.arrivals?.lastArrivalAfterVisits) !== undefined;
  if (countOk && lastOk) return save;
  const base = careMorningsDone(save);
  const lastDate = save.careMornings?.lastDate;
  return {
    ...save,
    careMornings: countOk ? save.careMornings! : { count: base, lastDate: typeof lastDate === 'string' ? lastDate : null },
    arrivals: lastOk ? save.arrivals! : { lastArrivalAfterVisits: base },
  };
}
