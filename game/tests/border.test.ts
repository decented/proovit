import { describe, expect, it } from 'vitest';
import { emptyBorder, flowering, inBarrel, validBorder } from '@core/session/border';
import { checkOrder, crops, deliver, harvest, newGarden, startPacking, storeBedding, tend, validGarden, type Garden } from '@core/session/garden';
import { gardenModel } from '@world/garden';

function full(g = newGarden()) {
  let p = tend(tend(g, 'rain'), 'exchange');
  for (let pot = 0; pot < 3; pot++) p = tend(p, { pot, amount: pot + 1 });
  return p;
}

describe('rain and compost', () => {
  it('swaps one load of old bedding once, or leaves if none is available', () => {
    const fresh = newGarden();
    const two = storeBedding(storeBedding(fresh));
    expect(tend(tend(two, 'exchange'), 'exchange')).toMatchObject({ bedding: 1, border: { source: 'bedding' } });
    expect(tend(fresh, 'exchange')).toMatchObject({ bedding: 0, border: { source: 'leaves' } });
    expect(tend(storeBedding(tend(fresh, 'exchange')), 'exchange').bedding).toBe(1);
    expect(storeBedding({...fresh, bedding: 6}).bedding).toBe(6);
    expect(fresh.border).toBeUndefined();
  });
  it('conserves the six litres in every reachable pour and across interrupted visits', () => {
    const before = tend(tend(newGarden(), 'exchange'), 'rain');
    for (let a = 0; a <= 1; a++) for (let b = 0; b <= 2; b++) for (let c = 0; c <= 3; c++) {
      let g = before;
      [a,b,c].forEach((amount,pot) => g = tend(g, { pot, amount }));
      const again = tend(structuredClone(g), 'rain');
      expect(validGarden(again)).toBe(true);
      expect(inBarrel(again.border!)).toBe(6 - a - b - c);
      expect(flowering(again.border!)).toBe(a+b+c === 6);
      expect(tend(g, { pot: 0, amount: 2 })).toEqual(g);
      expect(tend(g, 'reset').border?.litres).toEqual([0,0,0]);
      expect(newGarden(g).border).toEqual(g.border);
    }
    expect(validGarden({ ...before, inBorder: true, stage: 'share' })).toBe(false);
    expect(validBorder({ ...emptyBorder(), cut: true })).toBe(false);
    expect(validBorder({ ...emptyBorder(), litres: [0,0,1] })).toBe(false);
    expect(validBorder({ ...full().border, litres: [2,1,3] })).toBe(false);
    expect(validGarden({ ...before, bedding: -1 })).toBe(false);
    expect(validGarden({ ...before, border: null })).toBe(false);
  });
  it('keeps each main-bed order within the maths template and spends each cut flower once', () => {
    const border = tend(full(), 'cut').border!;
    const choices = [...crops, null];
    const sizes = new Set<number>();
    for (let code = 0; code < 4096; code++) {
      const bed = Array.from({ length: 6 }, (_, i) => choices[(code >> (2*i)) & 3]!);
      const regular = harvest(bed);
      const { left, stock, baskets, flights } = harvest(bed, border);
      if (!flights.length || !baskets) continue;
      sizes.add(baskets);
      expect(stock.flowers).toBe(regular.stock.flowers + 2);
      expect(left.flowers + baskets * 2).toBe(stock.flowers);
      expect(crops.some(c => left[c] > 0)).toBe(true);
      const g = startPacking({ ...newGarden(), stage: 'harvest', bed, border });
      expect(validGarden(g)).toBe(true);
      const share = checkOrder({ ...g, draft: { ...g.draft!, input: String(baskets * 4) } }, 0);
      expect(tend(share, 'keep')).toBe(share);
      expect(validGarden(deliver(share, 'picnic'))).toBe(true);
    }
    expect([...sizes].sort()).toEqual([2,3,4]);
  });
  it('leaves uncut flowers across plantings and regrows cut flowers from scratch', () => {
    const g = full();
    const cut = tend(g, 'cut');
    expect(tend(cut, 'reset')).toEqual(cut);
    expect(tend(cut, 'keep')).toEqual(g);
    expect(newGarden(g).border).toEqual(g.border);
    expect(newGarden(cut).border).toBeUndefined();
    const art = [newGarden(), cut, g].map(gardenModel);
    const counts = art.map(m => m.geometry.getAttribute('position').count);
    expect(counts[2]).toBeGreaterThan(counts[1]!);
    expect(counts[1]).toBeGreaterThan(counts[0]!);
    for (const m of art) m.geometry.dispose();
  });
});
