import type { AnimalDef, WorldSave } from '@core/types';
import { feel } from '@tuning/index';
import { careMorningsDone } from './arrivals';

export const namingCareDays = 2;

/** Finishing several jobs or petting again on one farm day counts as one day together. */
export function recordCareDay(save: WorldSave, day: number, includes: (animal: WorldSave['animals'][number]) => boolean): WorldSave {
  return { ...save, animals: save.animals.map(a => {
    if (!includes(a) || (a.careDays ?? 0) >= namingCareDays || (a.lastCareDay ?? 0) >= day) return a;
    return { ...a, careDays: (a.careDays ?? 0) + 1, lastCareDay: day };
  }) };
}

export function nameAnimal(save: WorldSave, id: string, input: string): WorldSave | null {
  const name = input.trim().normalize('NFC').replace(/ +/g, ' ');
  if ([...name].length > 24 || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ’'-]*$/u.test(name)) return null;
  const animal = save.animals.find(a => a.animalId === id);
  if (!animal || (animal.careDays ?? 0) < namingCareDays) return null;
  return { ...save, animals: save.animals.map(a => a === animal ? { ...a, name, named: true as const } : a) };
}

/**
 * Whether the player chose this animal's name. The flag says so outright; a
 * name that is not one of the species' own defaults also counts, so an animal
 * a child renamed before the flag existed still reads as named.
 */
export function isPlayerNamed(animal: { name: string; named?: boolean }, defaultNames: readonly string[]): boolean {
  return animal.named === true || !defaultNames.includes(animal.name);
}

function residents(def: AnimalDef, count: number) {
  return def.defaultNames.slice(0, count).map((name, index) => ({
    name, animalId: def.speciesId + '-' + index, speciesId: def.speciesId, trust: feel.expansion.arrivalTrust,
    fedToday: false, wateredToday: false, mood: 'content',
  }));
}

/**
 * An older farm's promised hutch (an existing farm): the child builds it on
 * Day 3 or later and Pebble moves in. It counts as that morning's arrival,
 * so the next one is counted from it (`@core/economy/arrivals`). New farms
 * have no planned hutch: their guinea pigs come in the arrival queue.
 */
export function buildStarterHutch(save: WorldSave, day: number, guineaPig: AnimalDef): WorldSave {
  if (save.starterHutch !== 'planned' || day < 3 || save.unlockedSpecies.includes(guineaPig.speciesId)) return save;
  // Counted in mornings of care, as every arrival is (N-63).
  const builtAfterVisits = careMorningsDone(save);
  return {
    ...save,
    starterHutch: { builtAfterVisits },
    arrivals: { lastArrivalAfterVisits: builtAfterVisits },
    animals: [...save.animals, ...residents(guineaPig, 1)],
    unlockedSpecies: [...save.unlockedSpecies, guineaPig.speciesId],
    habitatCleanliness: { ...save.habitatCleanliness, [guineaPig.habitat]: feel.expansion.arrivalCleanliness },
  };
}
