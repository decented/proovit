/**
 * Produce tests — the egg basket and the stall that buys it.
 *
 * The properties here are as much ethical as arithmetic: the basket must be a
 * consequence of CARE and never of maths accuracy, it must not be farmable by
 * repetition, and the sale's numbers must be the numbers actually on screen.
 */

import { describe, expect, it } from 'vitest';

import type { GameDayState, TaskIntent, WorldSave } from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import { feel } from '@tuning/index';
import { createSessionDirector, buildChores } from '@core/session/director';
import {
  applyEggCollection, batchFor, packOne, sellBatch,
  basketCount,
  basketValueMinor,
  eggPriceMinorFor,
  eggsLaidBy,
  sellEggBox,
  EGG_ITEM_KIND,
} from '@core/economy/produce';
import { buildProduceSaleTemplate, buildProduceSaleTask } from '@core/economy/produceTask';
import { animalRegistry, chickenDef, starterSpecies } from '@content/animals';
import { gbp } from '@content/currencies';
import { createWallet } from '@core/economy/wallet';
import { catalogue } from '@content/strings/index';

function makeSave(trust = 0.5): WorldSave {
  const animals = animalRegistry
    .filter((d) => starterSpecies.includes(d.speciesId))
    .flatMap((def) =>
      def.defaultNames.slice(0, def.count).map((name, i) => ({
        animalId: `${def.speciesId}-${i}`,
        speciesId: def.speciesId,
        name,
        trust,
        mood: 'content',
        fedToday: true,
        wateredToday: true,
      })),
    );
  return {
    schemaVersion: 1,
    profileId: 'p' as WorldSave['profileId'],
    dayState: null as unknown as GameDayState,
    wallet: createWallet('GBP'),
    inventory: {
      supplies: {},
      owned: [],
      placedDecorations: {},
      equippedCostume: null,
      pendingDeliveries: [],
    },
    animals,
    habitatCleanliness: {},
    reputationStars: 3,
    reputationRolling: 0.5,
    unlockedSpecies: [...starterSpecies],
    totalsHistory: [],
    lastPlayedUtc: 0,
  };
}

describe('the egg basket', () => {
  it('only the birds lay — the goats and rabbits contribute nothing', () => {
    const save = makeSave();
    expect(eggsLaidBy(save, 'goat-pen', animalRegistry)).toBe(0);
    expect(eggsLaidBy(save, 'rabbit-run', animalRegistry)).toBe(0);
    expect(eggsLaidBy(save, 'chicken-coop', animalRegistry)).toBeGreaterThan(0);
  });

  it('trust is what fills the basket — care pays, nothing else does', () => {
    const [lo, hi] = chickenDef.care.eggsPerNestRange ?? [1, 1];
    const strangers = eggsLaidBy(makeSave(0), 'chicken-coop', animalRegistry);
    const friends = eggsLaidBy(makeSave(1), 'chicken-coop', animalRegistry);
    expect(strangers).toBe(lo * chickenDef.count);
    expect(friends).toBe(hi * chickenDef.count);
    expect(friends).toBeGreaterThan(strangers);
  });

  it('collecting fills the basket and is the same every time for the same farm', () => {
    const save = makeSave(0.5);
    const once = applyEggCollection(save, 'chicken-coop', animalRegistry);
    const again = applyEggCollection(save, 'chicken-coop', animalRegistry);
    expect(basketCount(once)).toBe(basketCount(again));
    expect(basketCount(once)).toBe(eggsLaidBy(save, 'chicken-coop', animalRegistry));
  });

  it('cannot be farmed past the basket ceiling', () => {
    let save = makeSave(1);
    for (let i = 0; i < 50; i++) save = applyEggCollection(save, 'chicken-coop', animalRegistry);
    expect(basketCount(save)).toBe(feel.produce.basketCapacity);
  });

  it.each([6, 12] as const)('sells only a full box of %i and keeps every other egg', size => {
    for (let eggs = 0; eggs <= feel.produce.basketCapacity; eggs++) {
      const save = makeSave()
      save.inventory.supplies[EGG_ITEM_KIND] = eggs
      const sold = sellEggBox(save, size, 10)
      if (eggs < size) expect(sold).toBe(save)
      else {
        expect(basketCount(sold)).toBe(eggs - size)
        expect(sold.wallet.balanceMinor).toBe(save.wallet.balanceMinor + 10 * size)
        if (eggs === size) expect(EGG_ITEM_KIND in sold.inventory.supplies).toBe(false)
      }
    }
  })

  it('duck eggs join the same basket once the pond is built, still under the ceiling', () => {
    const base = makeSave(0.5);
    const duck = animalRegistry.find((d) => d.speciesId === 'duck')!;
    const withDucks: WorldSave = {
      ...base,
      unlockedSpecies: [...base.unlockedSpecies, 'duck'],
      animals: [
        ...base.animals,
        ...duck.defaultNames.slice(0, 2).map((name, i) => ({
          animalId: `duck-${i}`,
          speciesId: 'duck',
          name,
          trust: 0.5,
          mood: 'content',
          fedToday: true,
          wateredToday: true,
        })),
      ],
    };
    const pondLaid = eggsLaidBy(withDucks, 'duck-pond', animalRegistry);
    expect(pondLaid).toBeGreaterThan(0);
    // Both habitats' collections land in the ONE basket, in either order.
    const coopFirst = applyEggCollection(
      applyEggCollection(withDucks, 'chicken-coop', animalRegistry),
      'duck-pond',
      animalRegistry,
    );
    expect(basketCount(coopFirst)).toBe(
      Math.min(
        feel.produce.basketCapacity,
        eggsLaidBy(withDucks, 'chicken-coop', animalRegistry) + pondLaid,
      ),
    );
    // The full two-species basket at the dearest price still reads as a
    // multiplication inside a child's range (magnitude sanity).
    const dearest = Math.max(...feel.produce.eggPricesMinor);
    expect(basketValueMinor(feel.produce.basketCapacity, dearest)).toBeLessThanOrEqual(2000);
  });
});

describe("the stall's price board", () => {
  it('is one of the round prices, deterministically, for a given day', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const price = eggPriceMinorFor(seed);
      expect(feel.produce.eggPricesMinor).toContain(price);
      expect(eggPriceMinorFor(seed)).toBe(price);
    }
  });

  it('offers real variety across days rather than one price forever', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 100; seed++) seen.add(eggPriceMinorFor(seed));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('pays exactly count times price', () => {
    expect(basketValueMinor(12, 10)).toBe(120);
    expect(basketValueMinor(0, 20)).toBe(0);
  });
});

describe('the sale task', () => {
  it('is pinned to the real basket and the real price', () => {
    const template = buildProduceSaleTemplate(13, 10, 4);
    expect(template).not.toBeNull();
    const eggs = template!.variables.find((v) => v.name === 'eggs')!;
    const price = template!.variables.find((v) => v.name === 'price')!;
    const total = template!.variables.find((v) => v.name === 'total')!;
    // min === max: there is exactly one binding, and it is today's farm.
    expect([eggs.min, eggs.max]).toEqual([13, 13]);
    expect([price.min, price.max]).toEqual([10, 10]);
    expect([total.min, total.max]).toEqual([130, 130]);
    expect(template!.curatedFallbacks[0]).toEqual({ eggs: 13, price: 10, total: 130 });
  });

  it('declines to make a multiplication out of one egg', () => {
    expect(buildProduceSaleTemplate(1, 10, 4)).toBeNull();
    expect(buildProduceSaleTemplate(0, 10, 4)).toBeNull();
    expect(buildProduceSaleTemplate(12, 0, 4)).toBeNull();
  });

  it.each(['eggs', 'milk', 'wool'] as const)('uses the wallet amount for the %s sale', kind => {
    const atomId = 'mult.concept.repeated-addition';
    const intent: TaskIntent = {
      cueItemId: `${atomId}#story`,
      atomId,
      familyId: `fam.${atomId}`,
      promptForm: 'story',
      targetRepresentation: 'pictorial',
      stage: 'M1',
      purpose: 'wholesaler',
      schedulerReason: 'egg stall sale',
      selectionReasonCodes: ['wholesaler'],
      predictedRecall: null,
      previousIntervalSeconds: null,
      contextNovelty: 'practised',
      isBridgeItem: false,
      isDelayedCheck: false,
    };
    const world: WorldSnapshot = {
      animals: [],
      unlockedSpecies: ['goat', 'rabbit', 'chicken'],
      supplies: {},
      currencyCode: 'GBP',
      locationId: null,
    };
    const instance = buildProduceSaleTask({
      quantity: 12, kind,
      priceMinor: 10,
      dayNumber: 4,
      intent,
      world,
      currencies: { GBP: gbp },
      resolveString: (key) => catalogue[key]?.text ?? key,
      generatorBuild: 'test',
    });
    expect(instance).not.toBeNull();
    expect(instance!.canonicalAnswer).toBe(basketValueMinor(12, 10));
    expect(instance!.promptTextKey).toBe(`tasks.stall.${kind}.total`);
  });
});

describe('produce from the pens', () => {
  it.each(['milk', 'wool'] as const)('packs %s after care and sells each batch just once', kind => {
    const recipe = feel.produce[kind];
    const save = makeSave();
    save.animals = [{ ...save.animals[0]!, speciesId: recipe.species }];
    const morning = createSessionDirector().startDay(save.profileId);
    morning.chores = buildChores(1, [recipe.habitat]);
    expect(batchFor(save, morning, kind)).toBeUndefined();
    for (const c of morning.chores) c.status = 'done';
    expect(batchFor({ ...save, animals: [] }, morning, kind)).toBeUndefined();
    const partial = packOne(save, morning, kind);
    expect(sellBatch(partial, kind)).toBe(partial);
    const later = { ...morning, dayNumber: 2 };
    const loaded = JSON.parse(JSON.stringify(partial));
    expect(batchFor(loaded, later, kind)).toEqual({ packed: 1, quantity: 2, day: 1 });
    const packed = packOne(loaded, later, kind);
    expect(packOne(packed, later, kind)).toBe(packed);
    const sold = sellBatch(packed, kind);
    expect(sold.wallet.balanceMinor).toBe(kind === 'milk' ? 20 : 40);
    expect(sellBatch(sold, kind)).toBe(sold);
    const next = kind === 'milk' ? 2 : 4;
    expect(batchFor(sold, { ...morning, dayNumber: next - 1 }, kind)).toBeUndefined();
    expect(batchFor(sold, { ...morning, dayNumber: next }, kind)?.packed).toBe(0);
  });
});
