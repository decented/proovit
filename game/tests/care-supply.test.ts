/**
 * Care & supply economy tests — feeding consumes supplies at registry rates,
 * the emergency top-up keeps hunger structurally unreachable, and animal
 * trust rises with care/petting (bounded, never decaying).
 */

import { describe, expect, it } from 'vitest';

import type { GameDayState, WorldSave } from '@core/types';
import { feel } from '@tuning/index';
import { createWallet } from '@core/economy/wallet';
import {
  dailyBagsNeeded,
  dueConsequences,
  enqueueConsequence,
  planConsequence,
  takeConsequence,
  tickConsequencesAfterActivity,
} from '@core/economy/consequences';
import {
  applyFeedingCare,
  applyHabitatTrust,
  applyMuckingCare,
  applyPetTrust,
  applyWateringCare,
  feedKindForSpecies,
} from '@core/economy/care';
import { happinessOf } from '@core/economy/payments';
import { animalRegistry, goatDef, starterSpecies } from '@content/animals';
import { wholesalerItems } from '@content/wholesaler';

const careDeps = { animals: animalRegistry, wholesaler: wholesalerItems };

function makeDay(over: Partial<GameDayState> = {}): GameDayState {
  return {
    dayNumber: 2,
    phase: 'morning',
    chores: [],
    visitorSeed: 42,
    deferredCues: [],
    mathsDecisionsMade: 0,
    momentsEnjoyed: 0,
    cleanliness: 0.7,
    optionalTasksDone: 0,
    closureOffersMade: 0,
    pendingConsequences: [],
    settlement: null,
    resumePoint: null,
    ...over,
  };
}

function makeSave(over: Partial<WorldSave> = {}): WorldSave {
  return {
    schemaVersion: 1,
    profileId: 'p1',
    dayState: makeDay(),
    wallet: createWallet(),
    inventory: {
      supplies: { 'feed-bag-goat': 3, 'feed-bag-rabbit': 2, 'grain-bag': 2, 'bedding-bale': 2 },
      owned: [],
      placedDecorations: {},
      equippedCostume: null,
      pendingDeliveries: [],
    },
    animals: [
      { animalId: 'goat-0', speciesId: 'goat', name: 'Bramble', trust: 0.4, mood: 'content', fedToday: false, wateredToday: false },
      { animalId: 'goat-1', speciesId: 'goat', name: 'Clover', trust: 0.4, mood: 'content', fedToday: false, wateredToday: false },
      { animalId: 'rabbit-0', speciesId: 'rabbit', name: 'Hazel', trust: 0.4, mood: 'content', fedToday: false, wateredToday: false },
    ],
    habitatCleanliness: { 'goat-pen': 0.5, 'rabbit-run': 0.6 },
    reputationStars: 2,
    reputationRolling: 0.4,
    unlockedSpecies: [...starterSpecies],
    totalsHistory: [],
    lastPlayedUtc: 0,
    ...over,
  };
}

describe('feeding consumes supplies at registry rates (farm-park-game-design.md §4.6)', () => {
  it('a goat-pen feed uses the goats’ daily bags from the store', () => {
    const save = makeSave();
    const { save: next, toppedUp, bagsConsumed } = applyFeedingCare(save, 'goat-pen', careDeps);
    expect(bagsConsumed).toBe(dailyBagsNeeded(goatDef, save)); // the two resident goats share one bag
    expect(next.inventory.supplies['feed-bag-goat']).toBe(3 - dailyBagsNeeded(goatDef, save));
    expect(toppedUp).toBe(false);
    for (const a of next.animals.filter((x) => x.speciesId === 'goat')) {
      expect(a.fedToday).toBe(true);
      expect(a.trust).toBeCloseTo(0.4 + feel.trust.careGain, 10);
    }
    // Other habitats untouched.
    expect(next.animals.find((a) => a.speciesId === 'rabbit')?.fedToday).toBe(false);
  });

  it('emergency top-up fires first: a short store never blocks the feed', () => {
    const save = makeSave({
      inventory: { ...makeSave().inventory, supplies: { 'feed-bag-goat': 0 } },
    });
    const { save: next, toppedUp } = applyFeedingCare(save, 'goat-pen', careDeps);
    expect(toppedUp).toBe(true);
    // Topped up to the day's need, then consumed: never negative.
    expect(next.inventory.supplies['feed-bag-goat']).toBe(0);
    expect(next.animals.filter((a) => a.speciesId === 'goat').every((a) => a.fedToday)).toBe(true);
  });

  it('feedKindForSpecies maps through the wholesaler registry', () => {
    expect(feedKindForSpecies('goat', wholesalerItems)).toBe('feed-bag-goat');
    expect(feedKindForSpecies('chicken', wholesalerItems)).toBe('grain-bag');
    expect(feedKindForSpecies('unknown', wholesalerItems)).toBeUndefined();
  });

  it('mucking out uses one bedding bale and never goes below zero', () => {
    const first = applyMuckingCare(makeSave(), 'goat-pen', careDeps);
    expect(first.inventory.supplies['bedding-bale']).toBe(1);
    expect(first.habitatCleanliness['goat-pen']).toBeCloseTo(0.95, 10);
    const empty = applyMuckingCare(
      makeSave({ inventory: { ...makeSave().inventory, supplies: {} } }),
      'goat-pen',
      careDeps,
    );
    expect(empty.inventory.supplies['bedding-bale'] ?? 0).toBe(0);
  });

  it('a stood arranging error leaves the pen a shade less settled — never dirtier than before (G-16)', () => {
    const missed = applyMuckingCare(
      makeSave(),
      'goat-pen',
      careDeps,
      feel.consequences.muckMissedCleanliness,
    );
    expect(missed.habitatCleanliness['goat-pen']).toBeCloseTo(
      feel.consequences.muckMissedCleanliness,
      10,
    );
    // Still a big improvement on a mucky pen: consequence, not punishment.
    expect(missed.habitatCleanliness['goat-pen']).toBeGreaterThan(
      makeSave().habitatCleanliness['goat-pen'] ?? 0,
    );
    // Trust and bedding behave identically to a clean pass.
    expect(missed.inventory.supplies['bedding-bale']).toBe(1);
  });
});

describe('animal trust grows with care and petting (farm-park-game-design.md §2)', () => {
  it('watering from a board cell affects only that pen', () => {
    const save = makeSave();
    const watered = applyWateringCare(save, { habitat: 'goat-pen', animals: animalRegistry });
    for (const [i, animal] of watered.animals.entries()) {
      if (animal.speciesId === 'goat') {
        expect(animal.wateredToday).toBe(true);
        expect(animal.trust).toBeGreaterThan(save.animals[i]!.trust);
      } else {
        expect(animal).toEqual(save.animals[i]);
      }
    }
  });

  it('watering nudges everyone; petting nudges one animal', () => {
    const watered = applyWateringCare(makeSave());
    expect(watered.animals.every((a) => a.wateredToday)).toBe(true);
    expect(watered.animals.every((a) => a.trust > 0.4)).toBe(true);

    const petted = applyPetTrust(makeSave(), 'rabbit-0');
    expect(petted.animals.find((a) => a.animalId === 'rabbit-0')?.trust).toBeCloseTo(
      0.4 + feel.trust.petGain,
      10,
    );
    expect(petted.animals.find((a) => a.animalId === 'goat-0')?.trust).toBe(0.4);
  });

  it('trust is bounded by feel.trust.max no matter how much care lands', () => {
    let save = makeSave();
    for (let i = 0; i < 200; i++) save = applyHabitatTrust(save, 'goat-pen', feel.trust.careGain, careDeps);
    for (const a of save.animals.filter((x) => x.speciesId === 'goat')) {
      expect(a.trust).toBeLessThanOrEqual(feel.trust.max);
    }
  });

  it('trust feeds the payments-side happiness signal', () => {
    const before = happinessOf(makeSave());
    const after = happinessOf(applyWateringCare(makeSave()));
    expect(after).toBeGreaterThan(before);
  });
});

describe('order consequences reach the day queue (farm-park-game-design.md §4.5)', () => {
  it('a consolidating over-order nudge becomes due after the planned delay and is delivered once', () => {
    const event = planConsequence('consolidating', {
      kind: 'over-order',
      itemKind: 'feed-bag-goat',
      quantityDelta: 5,
      discrepancyId: 'over-order-2-feed-bag-goat',
    });
    expect(event).not.toBeNull();
    let day = enqueueConsequence(makeDay(), event!);
    expect(dueConsequences(day)).toHaveLength(0); // delayed by afterActivities
    for (let i = 0; i < feel.consequences.nudgeDelayActivities; i++) {
      day = tickConsequencesAfterActivity(day);
    }
    const due = dueConsequences(day);
    expect(due).toHaveLength(1);
    day = takeConsequence(day, due[0]!);
    expect(day.pendingConsequences).toHaveLength(0);
  });

  it('the learning tier gets no world-side order consequence at all', () => {
    expect(
      planConsequence('learning', {
        kind: 'under-order',
        itemKind: 'feed-bag-goat',
        quantityDelta: -1,
        discrepancyId: 'under-order-2-feed-bag-goat',
      }),
    ).toBeNull();
  });
});
