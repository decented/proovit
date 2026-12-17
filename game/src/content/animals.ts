/**
 * Animal registry — data only, per the shared vocabulary. Adding a
 * species is adding an entry here (plus its strings and world model); the
 * engine never forks on species.
 *
 * `count` is the most a pen holds, not the starting herd: a new farm opens
 * with one goat and one hen (progression slice 1) and everything else
 * arrives through mornings of care (`@content/arrivals`).
 *
 * `dailyRation` is what one animal eats every day, the same every day. A
 * times table comes from what things come in, and the ration is one of
 * those numbers (goat 4 scoops, rabbit 3 carrot pieces, sheep 3 scoops); the
 * herd is only the "how many times". Rations agree with the wholesaler's bag
 * and `bagsPerDayPerAnimal` (bag × rate = ration) for every species except
 * the rabbit, whose bag of 10 at 0.2 a day gives 2 a day against its ration
 * of 3 (flagged in decisions.md; the rate maths is left as it was).
 */

import type { AnimalDef } from '@core/types';

export const goatDef: AnimalDef = {
  speciesId: 'goat',
  nameKey: 'animal.species.goat',
  habitat: 'goat-pen',
  count: 4,
  defaultNames: ['Bramble', 'Clover', 'Nutmeg', 'Pip'],
  care: {
    feedItemKind: 'scoop',
    feedPerAnimalRange: [2, 4],
    bagsPerDayPerAnimal: 0.5,
    dailyRation: 4,
    // Ten, so a new farm's first mornings are bonds to 10 at the trough.
    troughCapacity: 10,
    producesEggs: false,
    beddingPerAnimalRange: [2, 3],
  },
  plausibility: {
    onScreenCountRange: [1, 4],
    quantityPerAnimalRange: [1, 4],
  },
  moods: ['content', 'curious', 'peckish', 'playful', 'sleepy'],
  soundCue: 'goat',
  modelId: 'goat',
  unlockRequirements: null,
};

export const rabbitDef: AnimalDef = {
  speciesId: 'rabbit',
  nameKey: 'animal.species.rabbit',
  habitat: 'rabbit-run',
  count: 5,
  defaultNames: ['Hazel', 'Biscuit', 'Moss', 'Poppy', 'Sage'],
  care: {
    feedItemKind: 'carrot-piece',
    feedPerAnimalRange: [1, 3],
    bagsPerDayPerAnimal: 0.2,
    dailyRation: 3,
    troughCapacity: 10,
    producesEggs: false,
    beddingPerAnimalRange: [1, 2],
  },
  plausibility: {
    onScreenCountRange: [1, 5],
    quantityPerAnimalRange: [1, 3],
  },
  moods: ['content', 'curious', 'peckish', 'sleepy'],
  soundCue: 'rabbit',
  modelId: 'rabbit',
  unlockRequirements: null,
};

export const chickenDef: AnimalDef = {
  speciesId: 'chicken',
  nameKey: 'animal.species.chicken',
  habitat: 'chicken-coop',
  count: 6,
  defaultNames: ['Marigold', 'Pepper', 'Dot', 'Henny', 'Olive', 'Peck'],
  care: {
    feedItemKind: 'grain-handful',
    feedPerAnimalRange: [1, 2],
    bagsPerDayPerAnimal: 1 / 6, // 6 chickens share exactly one grain-bag a day
    dailyRation: 2,
    troughCapacity: 12,
    producesEggs: true,
    eggsPerNestRange: [1, 3],
    beddingPerAnimalRange: [1, 2],
  },
  plausibility: {
    onScreenCountRange: [1, 6],
    quantityPerAnimalRange: [1, 2],
  },
  moods: ['content', 'curious', 'peckish', 'busy'],
  soundCue: 'chicken',
  modelId: 'chicken',
  unlockRequirements: null,
};

/**
 * Stretch species (decisions.md A-10): NOT part of the starter farm. The
 * locked pond plot in the world points at this entry; the pond is bought
 * with savings alone.
 */
export const duckDef: AnimalDef = {
  speciesId: 'duck',
  nameKey: 'animal.species.duck',
  habitat: 'duck-pond',
  count: 3,
  defaultNames: ['Puddle', 'Willow', 'Paddle'],
  care: {
    feedItemKind: 'grain-handful',
    feedPerAnimalRange: [1, 3],
    bagsPerDayPerAnimal: 1 / 3, // 3 ducks share one grain-bag a day
    dailyRation: 3,
    troughCapacity: 9,
    producesEggs: true,
    eggsPerNestRange: [1, 2],
    beddingPerAnimalRange: [1, 2],
  },
  plausibility: {
    onScreenCountRange: [1, 3],
    quantityPerAnimalRange: [1, 3],
  },
  moods: ['content', 'curious', 'peckish', 'splashy'],
  soundCue: 'duck',
  modelId: 'duck',
  // Savings alone (progression slice 1): no animal or home waits on maths.
  unlockRequirements: { priceMinor: 2500 },
};

export const guineaPigDef: AnimalDef = {
  speciesId: 'guinea-pig', nameKey: 'animal.species.guinea-pig', habitat: 'guinea-garden', count: 6,
  defaultNames: ['Pebble', 'Button', 'Pumpkin', 'Maple', 'Bean', 'Daisy'],
  care: { feedItemKind: 'carrot-piece', feedPerAnimalRange: [1, 3], bagsPerDayPerAnimal: 1/6, dailyRation: 2,
    troughCapacity: 12, producesEggs: false, beddingPerAnimalRange: [1, 2] },
  plausibility: { onScreenCountRange: [1, 6], quantityPerAnimalRange: [1, 3] },
  moods: ['content','curious','sleepy'], soundCue: 'guinea', modelId: 'guinea-pig', unlockRequirements: null,
};

export const sheepDef: AnimalDef = {
  speciesId: 'sheep', nameKey: 'animal.species.sheep', habitat: 'sheep-meadow', count: 3,
  defaultNames: ['Fern', 'Cloud', 'Thistle'],
  care: { feedItemKind: 'scoop', feedPerAnimalRange: [1, 3], bagsPerDayPerAnimal: 1/3, dailyRation: 3,
    troughCapacity: 12, producesEggs: false, beddingPerAnimalRange: [1, 3] },
  plausibility: { onScreenCountRange: [1, 3], quantityPerAnimalRange: [1, 3] },
  moods: ['content', 'curious', 'peckish'], soundCue: 'sheep', modelId: 'sheep', unlockRequirements: null,
};

export const donkeyDef: AnimalDef = {
  speciesId: 'donkey', nameKey: 'animal.species.donkey', habitat: 'donkey-paddock', count: 2,
  defaultNames: ['Bertie', 'Tansy'],
  care: { feedItemKind: 'scoop', feedPerAnimalRange: [2, 4], bagsPerDayPerAnimal: 1/2, dailyRation: 4,
    troughCapacity: 12, producesEggs: false, beddingPerAnimalRange: [2, 3] },
  plausibility: { onScreenCountRange: [1, 2], quantityPerAnimalRange: [1, 4] },
  moods: ['content', 'curious', 'playful'], soundCue: 'donkey', modelId: 'donkey', unlockRequirements: null,
};

/**
 * The chicks (progression slice 2): ten of them in the brooder beside the hen
 * house. They are a brood, never one by one: no name tags, no petting, and
 * their names are only so no two are the same. They eat chick crumbs, not a
 * bag from the wholesaler, and the brooder has its own two jobs: feed them,
 * and count them back under the lamp.
 */
export const chickDef: AnimalDef = {
  speciesId: 'chick', nameKey: 'animal.species.chick', habitat: 'brooder', count: 10,
  defaultNames: ['Sunny', 'Nugget', 'Buttercup', 'Dandelion', 'Primrose', 'Crumble', 'Tilly', 'Fluff', 'Honey', 'Custard'],
  care: { feedItemKind: 'grain-handful', feedPerAnimalRange: [1, 1], bagsPerDayPerAnimal: 0, dailyRation: 1,
    troughCapacity: 10, producesEggs: false, jobs: ['feeding', 'headcount'] },
  plausibility: { onScreenCountRange: [1, 10], quantityPerAnimalRange: [1, 1] },
  moods: ['content', 'curious', 'sleepy'], soundCue: 'chick', modelId: 'chick', unlockRequirements: null,
};

/**
 * The cockerel (progression slice 2): one, never more, living with the hens.
 * His own species, so "the hens" in every story and every egg sum are the
 * hens alone: he lays nothing and is never counted as a layer. He eats with
 * the hens from their bag.
 */
export const cockerelDef: AnimalDef = {
  speciesId: 'cockerel', nameKey: 'animal.species.cockerel', habitat: 'chicken-coop', count: 1,
  defaultNames: ['Rusty'],
  care: { feedItemKind: 'grain-handful', feedPerAnimalRange: [1, 2], bagsPerDayPerAnimal: 0, dailyRation: 2,
    troughCapacity: 12, producesEggs: false, beddingPerAnimalRange: [1, 2] },
  plausibility: { onScreenCountRange: [1, 1], quantityPerAnimalRange: [1, 2] },
  moods: ['content', 'curious', 'proud'], soundCue: 'cockerel', modelId: 'cockerel', unlockRequirements: null,
};

/**
 * Starter species and earned residents. A pen's first species comes first
 * (the hens before the cockerel): code that asks "who lives in the hen
 * house?" finds the hens.
 */
export const animalRegistry: readonly AnimalDef[] = [
  goatDef,
  rabbitDef,
  chickenDef,
  duckDef,
  guineaPigDef,
  sheepDef,
  donkeyDef,
  chickDef,
  cockerelDef,
];

export function getAnimalDef(speciesId: string): AnimalDef | undefined {
  return animalRegistry.find((a) => a.speciesId === speciesId);
}

/**
 * The mother hen (progression slice 2): the first hen on the farm, the one a
 * new farm starts with (Marigold) or an existing farm's own first hen. Nothing is
 * stored for it; the world and the words both ask this.
 */
export function motherHenOf<A extends { speciesId: string }>(animals: readonly A[]): A | undefined {
  return animals.find((a) => a.speciesId === 'chicken');
}

/** What a new save starts with: two pens, one animal each (progression slice 1). */
export const starterSpecies: readonly string[] = ['goat', 'chicken'];

/**
 * Species the shared scoop, water and bedding tasks may be about: every one but
 * the pond's, the chicks (the brooder poses its own jobs) and the cockerel
 * (the hen-house stories are about the hens).
 */
export const careSpecies = animalRegistry
  .filter(def => !['duck', 'chick', 'cockerel'].includes(def.speciesId))
  .map(def => def.speciesId);
