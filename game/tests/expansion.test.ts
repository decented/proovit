/**
 * Duck capstone — the expansion unlock state machine.
 *
 * Progression slice 1: no animal or home ever waits on maths. The pond opens
 * on SAVINGS ALONE — the registry price covered makes it purchasable; the
 * purchase debits exactly the price and moves the first ducks in. An older
 * farm still builds its promised hutch first. Headless: pure core + content
 * registries only.
 */

import { describe, expect, it } from 'vitest';
import type { GameDayState, WorldSave } from '@core/types';
import { applyExpansionPurchase, expansionOfferState } from '@core/economy/expansion';
import { createWallet } from '@core/economy/wallet';
import { buildStarterHutch, nameAnimal, recordCareDay } from '@core/economy/animalGrowth';
import { applyArrival } from '@core/economy/arrivals';
import { duckDef, guineaPigDef, starterSpecies } from '@content/animals';
import { getCurrency } from '@content/currencies';
import { feel } from '@tuning/index';

const gbp = getCurrency('GBP');
const req = duckDef.unlockRequirements;
if (!req) throw new Error('duckDef must carry unlockRequirements');
const price = req.priceMinor;

function makeSave(overrides: Partial<WorldSave> = {}): WorldSave {
  return {
    schemaVersion: 1,
    profileId: 'p-test',
    dayState: null as unknown as GameDayState,
    wallet: createWallet('GBP'),
    inventory: {
      supplies: {},
      owned: [],
      placedDecorations: {},
      equippedCostume: null,
      pendingDeliveries: [],
    },
    animals: [],
    habitatCleanliness: { 'goat-pen': 0.55, 'chicken-coop': 0.55 },
    reputationStars: 2,
    reputationRolling: 0.35,
    unlockedSpecies: [...starterSpecies],
    totalsHistory: [],
    lastPlayedUtc: 0,
    ...overrides,
  };
}

const funded = (balanceMinor: number) => ({ ...createWallet('GBP'), balanceMinor });

describe('expansionOfferState — savings alone', () => {
  it('the registry sets no maths condition on the pond', () => {
    expect(req.milestoneId).toBeUndefined();
  });

  it('savings short → saving (a gentle mention, never an offer), with no maths shown at all', () => {
    expect(expansionOfferState(makeSave({ wallet: funded(price - 1) }), duckDef)).toBe('saving');
    expect(expansionOfferState(makeSave({ wallet: funded(0), openMilestones: [] }), duckDef)).toBe('saving');
  });

  it('price covered → purchasable, whatever the maths record', () => {
    expect(expansionOfferState(makeSave({ wallet: funded(price) }), duckDef)).toBe('purchasable');
  });

  it('an older farm builds its promised hutch first (a farm-order rule, not a maths one)', () => {
    const save = makeSave({ starterHutch: 'planned', wallet: funded(price * 2) });
    expect(expansionOfferState(save, duckDef)).toBe('hidden');
    expect(expansionOfferState(buildStarterHutch(save, 3, guineaPigDef), duckDef)).toBe('purchasable');
  });

  it('a legacy def that names a milestone still honours it', () => {
    const legacy = { ...duckDef, unlockRequirements: { milestoneId: 'milestone.duck', priceMinor: price } };
    expect(expansionOfferState(makeSave({ wallet: funded(price) }), legacy)).toBe('hidden');
    expect(expansionOfferState(makeSave({ wallet: funded(price), openMilestones: ['milestone.duck'] }), legacy)).toBe('purchasable');
  });

  it('an already-unlocked species reads unlocked regardless of money', () => {
    const save = makeSave({
      unlockedSpecies: [...starterSpecies, duckDef.speciesId],
    });
    expect(expansionOfferState(save, duckDef)).toBe('unlocked');
  });

  it('a species without unlockRequirements is always hidden', () => {
    const noReq = { ...duckDef, unlockRequirements: null };
    expect(expansionOfferState(makeSave({ wallet: funded(price * 2) }), noReq)).toBe('hidden');
  });
});

describe('applyExpansionPurchase — completing the unlock', () => {
  it('debits exactly the price, unlocks the species and moves the ducks in', () => {
    const save = makeSave({ wallet: funded(price + 300) });
    const outcome = applyExpansionPurchase(save, duckDef, gbp);
    expect(outcome.ok).toBe(true);
    expect(outcome.save.wallet.balanceMinor).toBe(300);
    expect(outcome.save.unlockedSpecies).toContain(duckDef.speciesId);
    const ducks = outcome.save.animals.filter((a) => a.speciesId === duckDef.speciesId);
    expect(ducks.length).toBe(feel.expansion.arrivalCount);
    // Arrivals take the registry's default names, in order.
    expect(ducks.map((d) => d.name)).toEqual(
      duckDef.defaultNames.slice(0, feel.expansion.arrivalCount),
    );
    // The fresh habitat starts clean and ready for the care rotation.
    expect(outcome.save.habitatCleanliness[duckDef.habitat]).toBe(
      feel.expansion.arrivalCleanliness,
    );
    // Ducks start with the day's chores still to do, like any animal.
    for (const d of ducks) {
      expect(d.fedToday).toBe(false);
      expect(d.wateredToday).toBe(false);
    }
  });

  it('refuses while an older farm’s promised hutch is still to build', () => {
    const save = makeSave({ starterHutch: 'planned', wallet: funded(price * 2) });
    const outcome = applyExpansionPurchase(save, duckDef, gbp);
    expect(outcome.ok).toBe(false);
    expect(outcome.save).toBe(save); // untouched, no partial state
  });

  it('refuses when savings are short — wallet untouched, never negative', () => {
    const save = makeSave({ wallet: funded(price - 1) });
    const outcome = applyExpansionPurchase(save, duckDef, gbp);
    expect(outcome.ok).toBe(false);
    expect(outcome.save.wallet.balanceMinor).toBe(price - 1);
    expect(outcome.save.unlockedSpecies).not.toContain(duckDef.speciesId);
  });

  it('can never double-charge: a second purchase refuses once unlocked', () => {
    const save = makeSave({ wallet: funded(price * 2) });
    const first = applyExpansionPurchase(save, duckDef, gbp);
    expect(first.ok).toBe(true);
    expect(expansionOfferState(first.save, duckDef)).toBe('unlocked');
    const second = applyExpansionPurchase(first.save, duckDef, gbp);
    expect(second.ok).toBe(false);
    expect(second.save.wallet.balanceMinor).toBe(first.save.wallet.balanceMinor);
    expect(
      second.save.animals.filter((a) => a.speciesId === duckDef.speciesId).length,
    ).toBe(feel.expansion.arrivalCount);
  });
});

describe('the promised hutch and individual names', () => {
  it('builds the older farm’s free hutch from the displayed third day onwards, as an arrival', () => {
    const start = makeSave({ starterHutch: 'planned', daysCompleted: 2 });
    expect(buildStarterHutch(start, 2, guineaPigDef)).toBe(start);
    const built = buildStarterHutch(start, 3, guineaPigDef);
    expect(built.animals.map(a => a.name)).toEqual(['Pebble']);
    expect(built.wallet).toBe(start.wallet);
    expect(built.arrivals).toEqual({ lastArrivalAfterVisits: 2 });
    expect(buildStarterHutch(built, 3, guineaPigDef)).toBe(built);
    expect(buildStarterHutch(start, 7, guineaPigDef).animals).toEqual(built.animals);
  });
  it('gives naming to one resident after two different care days', () => {
    const garden = applyArrival(makeSave(), { speciesId: 'guinea-pig', herd: 2 }, guineaPigDef, 2);
    const id = garden.animals[0]!.animalId;
    const sibling = garden.animals[1]!;
    const chosen = (a: WorldSave['animals'][number]) => a.animalId === id;
    const first = recordCareDay(garden, 3, chosen);
    expect(nameAnimal(recordCareDay(first, 3, chosen), id, 'Hazel')).toBeNull();
    const ready = recordCareDay(first, 8, chosen);
    expect(nameAnimal(ready, sibling.animalId, 'Cloud')).toBeNull();
    expect(nameAnimal(ready, id, '   ')).toBeNull();
    expect(nameAnimal(ready, id, 'x'.repeat(25))).toBeNull();
    const renamed = nameAnimal(ready, id, '  Rosie  May  ')!;
    expect(renamed.animals[0]).toMatchObject({animalId:id,name:'Rosie May',careDays:2});
    expect(renamed.animals[1]).toBe(sibling);
    // A companion arriving later never takes or changes a chosen name.
    const joined = applyArrival(renamed, { speciesId: 'guinea-pig', herd: 3 }, guineaPigDef, 9);
    expect(joined.animals[0]!.name).toBe('Rosie May');
    expect(joined.animals[2]!.name).toBe('Pumpkin');
  });
});
