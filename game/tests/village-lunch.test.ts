import { describe, expect, it } from 'vitest';
import {
  crops, deliver, deliverPair, destinations, harvest, newGarden, pairedShares, reserveFlower, reserveSeed, surplus,
  toggleChange, validGarden, type Bed, type Garden, type Produce,
} from '@core/session/garden';
import { changeLunch, lunchIngredients } from '@core/session/lunch';

type Lunch = NonNullable<Garden['lunch']>;
const P = (beans: number, lettuce: number, flowers: number): Produce => ({ beans, lettuce, flowers });
const zero = () => P(0, 0, 0);
// 22 beans, 2 lettuce, 8 flowers: two baskets leave {14, 0, 4}.
const rich: Bed = ['beans', 'flowers', 'beans', 'lettuce', null, 'flowers'];
// 12 beans, 4 lettuce, 8 flowers: three baskets leave {0, 1, 2}.
const mixed: Bed = ['flowers', 'beans', 'flowers', 'lettuce', 'lettuce', null];
// 22 beans, 4 lettuce, 8 flowers: three of four possible baskets leave {10, 1, 2}.
const wide: Bed = ['flowers', 'beans', 'flowers', 'lettuce', 'lettuce', 'beans'];

const share = (bed: Bed, extra: Partial<Garden> = {}): Garden => ({ ...newGarden(), bed, stage: 'share', ...extra });
const keepBoth = (g: Garden) => reserveFlower(reserveSeed(g));
const opened = (g: Garden, guests = 4): Garden => {
  const open = changeLunch(g, 'open');
  return guests === 4 ? open : changeLunch(open, { guests });
};
const fill = (g: Garden): Garden => g.lunch!.plates.reduce((acc, _, i) => changeLunch(changeLunch(acc, { plate: i }), { plate: i }), g);
const deepFreeze = <T>(v: T): T => {
  if (v && typeof v === 'object') { Object.values(v).forEach(deepFreeze); Object.freeze(v); }
  return v;
};

describe('opening and laying the table', () => {
  const done = deliver(share(mixed), 'pantry');

  it('opens only on a finished, delivered harvest and starts with four empty plates', () => {
    for (const stage of ['plant', 'bloom', 'harvest', 'pack', 'share'] as const) {
      const g = { ...share(mixed), stage };
      expect(changeLunch(g, 'open')).toBe(g);
      expect(lunchIngredients(g)).toBeNull();
    }
    expect(lunchIngredients(done)).toBeNull();
    const open = changeLunch(deepFreeze(structuredClone(done)), 'open');
    expect(open.lunch).toEqual({ plates: [0, 0, 0, 0], served: false, open: true });
    expect(validGarden(open)).toBe(true);
    expect(open.deliveries).toEqual(done.deliveries);
  });

  it('ignores every edit before opening and after going back', () => {
    const actions = ['back', 'serve', { guests: 2 }, { guests: 6 }, { plate: 0 }] as const;
    for (const a of actions) expect(changeLunch(done, a)).toBe(done);
    const closed = changeLunch(changeLunch(opened(done), { plate: 1 }), 'back');
    expect(closed.lunch).toEqual({ plates: [0, 1, 0, 0], served: false, open: false });
    for (const a of actions.slice(1)) expect(changeLunch(closed, a)).toBe(closed);
    expect(lunchIngredients(closed)).toEqual(lunchIngredients(opened(done)));
    expect(changeLunch(closed, 'open').lunch).toEqual({ plates: [0, 1, 0, 0], served: false, open: true });
  });

  it('cycles a plate 0 → 1 → 2 → 0 without touching neighbours or the input', () => {
    let g = deepFreeze(opened(done));
    const seen: number[][] = [];
    for (let i = 0; i < 3; i++) { g = deepFreeze(changeLunch(g, { plate: 2 })); seen.push([...g.lunch!.plates]); }
    expect(seen).toEqual([[0, 0, 1, 0], [0, 0, 2, 0], [0, 0, 0, 0]]);
    for (const plate of [-1, 4, 1.5, NaN, Infinity]) expect(changeLunch(g, { plate })).toBe(g);
    expect(changeLunch(g, { plate: '1' as unknown as number })).toBe(g);
  });

  it('resizes to 2, 4 or 6 guests, keeping overlapping plates and adding empty ones', () => {
    const start = changeLunch(changeLunch(changeLunch(opened(done), { plate: 0 }), { plate: 1 }), { plate: 1 });
    for (const guests of [0, 1, 3, 5, 8, 2.5, NaN, -2]) expect(changeLunch(start, { guests })).toBe(start);
    const two = changeLunch(deepFreeze(start), { guests: 2 });
    expect(two.lunch!.plates).toEqual([1, 2]);
    const six = changeLunch(two, { guests: 6 });
    expect(six.lunch!.plates).toEqual([1, 2, 0, 0, 0, 0]);
    expect(changeLunch(six, { plate: 5 }).lunch!.plates).toEqual([1, 2, 0, 0, 0, 1]);
    expect(changeLunch(six, { plate: 6 })).toBe(six);
    expect(changeLunch(six, { guests: 4 }).lunch!.plates).toEqual([1, 2, 0, 0]);
    for (const g of [two, six]) expect(validGarden(g)).toBe(true);
  });

  it('serves once, only with every plate at two, then stays fixed except open/back', () => {
    const four = opened(done);
    expect(changeLunch(four, 'serve')).toBe(four);
    const nearly = changeLunch(fill(four), { plate: 3 });
    expect(changeLunch(nearly, 'serve')).toBe(nearly);
    const full = fill(four);
    expect(full.lunch!.plates).toEqual([2, 2, 2, 2]);
    // Growing the table adds empty plates, so it is no longer ready.
    const grown = changeLunch(full, { guests: 6 });
    expect(changeLunch(grown, 'serve')).toBe(grown);
    const served = changeLunch(full, 'serve');
    expect(served.lunch).toEqual({ plates: [2, 2, 2, 2], served: true, open: true });
    expect(validGarden(served)).toBe(true);
    for (const a of ['serve', { plate: 0 }, { guests: 2 }, { guests: 6 }] as const) expect(changeLunch(served, a)).toBe(served);
    const back = changeLunch(served, 'back');
    expect(back.lunch).toEqual({ plates: [2, 2, 2, 2], served: true, open: false });
    const again = changeLunch(back, 'open');
    expect(again.lunch).toEqual(served.lunch);
    expect(lunchIngredients(again)).toEqual(lunchIngredients(four));
    const json = JSON.parse(JSON.stringify(back)) as Garden;
    expect(validGarden(json)).toBe(true);
    expect(changeLunch(json, 'open')).toEqual(again);
  });

  it('keeps the pretend till and lunch apart', () => {
    const till = { ...done, changeCoins: [] };
    expect(changeLunch(till, 'open')).toBe(till);
    const closed = changeLunch(fill(opened(done)), 'back');
    const both = toggleChange({ ...closed, changeCoins: [] }, 2);
    expect(both.changeCoins).toEqual([2]);
    expect(validGarden(both)).toBe(true);
    for (const a of ['open', 'back', 'serve', { plate: 0 }, { guests: 2 }] as const) expect(changeLunch(both, a)).toBe(both);
    expect(validGarden({ ...opened(done), changeCoins: [] })).toBe(false);
    // Closing the till (dropping changeCoins) lets lunch reopen with its plan.
    const { changeCoins: _, ...shut } = both;
    expect(changeLunch(shut, 'open').lunch).toEqual({ plates: [2, 2, 2, 2], served: false, open: true });
  });

  it('clears lunch on a new planting while keeper seeds still come up', () => {
    const done2 = deliver(keepBoth(share(rich)), 'neighbour');
    const served = changeLunch(fill(opened(done2)), 'serve');
    const next = newGarden(served);
    expect(next.lunch).toBeUndefined();
    expect(next.bed).toEqual(['flowers', 'beans', null, null, null, null]);
    expect(next.neighbourGrowing && next.neighbourFlowers).toBe(true);
    expect(validGarden(next)).toBe(true);
    expect(lunchIngredients(next)).toBeNull();
    expect(changeLunch(next, 'open')).toBe(next);
    expect(validGarden({ ...next, lunch: served.lunch })).toBe(false);
  });
});

describe('validating saved lunches', () => {
  const done = deliver(share(mixed), 'picnic');
  const good: Lunch = { plates: [0, 1, 2, 0], served: false, open: true };

  it('accepts older saves and good lunches, including after JSON', () => {
    expect(validGarden(JSON.parse(JSON.stringify(done)))).toBe(true);
    for (const lunch of [good, { ...good, open: false }, { plates: [2, 2], served: true, open: false }, { plates: Array(6).fill(1), served: false, open: true }]) {
      expect(validGarden(JSON.parse(JSON.stringify({ ...done, lunch })))).toBe(true);
    }
  });

  it.each([
    ['null', null], ['array', []], ['string', 'lunch'],
    ['no plates', { plates: [], served: false, open: true }],
    ['three guests', { ...good, plates: [0, 0, 0] }],
    ['eight guests', { ...good, plates: Array(8).fill(0) }],
    ['plate of 3', { ...good, plates: [0, 0, 0, 3] }],
    ['negative plate', { ...good, plates: [0, -1, 0, 0] }],
    ['fractional plate', { ...good, plates: [0, 0.5, 0, 0] }],
    ['string plate', { ...good, plates: ['1', 0, 0, 0] }],
    ['null plate', { ...good, plates: [null, 0, 0, 0] }],
    ['plates object', { ...good, plates: { length: 4 } }],
    ['served string', { ...good, served: 'yes' }],
    ['missing open', { plates: [0, 0, 0, 0], served: false }],
    ['missing served', { plates: [0, 0, 0, 0], open: true }],
    ['served unfinished', { plates: [2, 2, 1, 2], served: true, open: false }],
  ])('rejects %s', (_, lunch) => {
    expect(validGarden({ ...done, lunch })).toBe(false);
  });

  it('rejects a lunch outside a delivered harvest', () => {
    for (const stage of ['plant', 'harvest', 'share'] as const) {
      expect(validGarden({ ...share(mixed), stage, lunch: good })).toBe(false);
    }
  });
});

describe('ingredients', () => {
  it.each([
    // Keeper's bean and flower already left the delivery; cottage keeps one of each from its share.
    ['rich to the cottage', deliver(keepBoth(share(rich)), 'neighbour'), 4,
      { delivered: P(13, 0, 3), seed: P(1, 0, 1), used: P(8, 0, 2), village: P(0, 2, 0), later: P(4, 0, 0) }],
    ['rich to the cottage, six guests', deliver(keepBoth(share(rich)), 'neighbour'), 6,
      { delivered: P(13, 0, 3), seed: P(1, 0, 1), used: P(12, 0, 2), village: P(0, 3, 0), later: P(0, 0, 0) }],
    ['rich to the pantry, two guests', deliver(keepBoth(share(rich)), 'pantry'), 2,
      { delivered: P(13, 0, 3), seed: zero(), used: P(4, 0, 1), village: P(0, 1, 0), later: P(9, 0, 2) }],
    ['mixed baskets, no beans left', deliver(share(mixed), 'neighbour'), 4,
      { delivered: P(0, 1, 2), seed: P(0, 0, 1), used: P(0, 1, 1), village: P(8, 1, 0), later: zero() }],
    ['bouquet stall', deliver(reserveSeed(share(mixed, { bouquets: true })), 'neighbour'), 6,
      { delivered: P(11, 4, 0), seed: P(1, 0, 0), used: P(10, 3, 0), village: P(2, 0, 0), later: P(0, 1, 0) }],
    // Split of {9,1,1}: the cottage's share decides the seed even though both homes shared.
    ['split, odd to pantry', deliverPair({ ...keepBoth(share(wide, { requestedBaskets: 3 })), oddTo: 'pantry' }), 4,
      { delivered: P(9, 1, 1), seed: P(1, 0, 0), used: P(8, 1, 1), village: P(0, 1, 0), later: zero() }],
    ['split, odd to cottage', deliverPair({ ...keepBoth(share(wide, { requestedBaskets: 3 })), oddTo: 'neighbour' }), 4,
      { delivered: P(9, 1, 1), seed: P(1, 0, 1), used: P(8, 1, 0), village: P(0, 1, 0), later: zero() }],
  ] as const)('%s', (_, done, guests, want) => {
    expect(validGarden(done)).toBe(true);
    const g = opened(done, guests);
    expect(validGarden(g)).toBe(true);
    expect(lunchIngredients(g)).toEqual(want);
    // The whole plan counts, not just the plates already filled.
    expect(lunchIngredients(fill(g))).toEqual(want);
  });

  it('ignores delivery pictures from earlier harvests', () => {
    const stale = { picnic: P(5, 5, 5), pantry: P(7, 7, 7), neighbour: P(9, 9, 9) };
    const toPicnic = opened(deliver(share(mixed, { deliveries: stale }), 'picnic'), 6);
    expect(lunchIngredients(toPicnic)).toEqual({ delivered: P(0, 1, 2), seed: zero(), used: P(0, 1, 2), village: P(12, 2, 0), later: zero() });
    const split = opened(deliverPair({ ...share(wide, { deliveries: stale, requestedBaskets: 3 }), oddTo: 'pantry' }));
    expect(split.deliveries.picnic).toEqual(P(5, 5, 5));
    expect(lunchIngredients(split)!.delivered).toEqual(P(10, 1, 2));
  });
});

it('balances every lunch against the current harvest, including split gifts and cut borders', () => {
  const choices = [...crops, null];
  const cut = { source: 'leaves' as const, caught: true, litres: [1, 2, 3] as [number, number, number], cut: true };
  const stale = { picnic: P(5, 5, 5), pantry: P(7, 7, 7), neighbour: P(9, 9, 9) };
  let checked = 0;
  for (let code = 0; code < 4096; code++) {
    const bed = Array.from({ length: 6 }, (_, i) => choices[(code >> (2 * i)) & 3]!);
    for (const border of [undefined, cut]) {
      const { baskets, flights } = harvest(bed, border);
      if (!baskets || !flights.length) continue;
      for (const n of [0, 2, 3, 4]) {
        if (n > baskets) continue;
        const order = share(bed, { border, deliveries: stale, bouquets: n === 0, requestedBaskets: n || undefined });
        const options = [order];
        if (reserveSeed(order) !== order) options.push(reserveSeed(order));
        if (reserveFlower(order) !== order) options.push(...options.map(reserveFlower));
        for (const g of options) {
          const remaining = surplus(g);
          const finals = destinations.map(d => deliver(g, d));
          const pair = pairedShares(g);
          if (pair) finals.push(deliverPair({ ...g, oddTo: 'pantry' }));
          if (pair?.hasOdd) finals.push(deliverPair({ ...g, oddTo: 'neighbour' }));
          for (const done of finals) {
            const cottage = done.destination === 'neighbour' ? done.deliveries.neighbour : undefined;
            for (const guests of [2, 4, 6]) {
              const { delivered, seed, used, village, later } = lunchIngredients(opened(done, guests))!;
              const balanced = crops.every(c => delivered[c] === remaining[c] &&
                seed[c] + used[c] + later[c] === delivered[c] &&
                [seed[c], used[c], later[c], village[c]].every(v => Number.isInteger(v) && v >= 0) &&
                !(later[c] && village[c]));
              if (!balanced || seed.beans !== Number(!!cottage?.beans) || seed.flowers !== Number(!!cottage?.flowers) ||
                  seed.lettuce || village.flowers || used.flowers !== Math.min(guests / 2, delivered.flowers - seed.flowers) ||
                  used.beans + village.beans !== 2 * guests || used.lettuce + village.lettuce !== guests / 2) {
                throw new Error(JSON.stringify({ code, border, n, guests, done }));
              }
              checked++;
            }
          }
        }
      }
    }
  }
  expect(checked).toBeGreaterThan(100_000);
});
