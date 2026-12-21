import { describe, expect, it } from 'vitest';
import { clearings, needed, nextTrip, places, repair, trailState } from '@core/session/helperTrail';
import { freshYard, type Yard } from '@core/session/factoryYard';
describe('Helper trail', () => {
  it('lets a keeper choose the order, bring a part and come back later', () => {
    const other = freshYard();
    let yard: Yard = { ...other, trail: trailState() };
    for (const place of ['camp', 'orchard', 'pond'] as const) {
      const [x, z] = clearings[place];
      const trail = { ...trailState(yard.trail), x, z };
      yard = { ...yard, trail, cargo: needed(trail, place) };
      const done = repair(yard);
      expect(done.cargo).toBeUndefined();
      expect(done.trail?.helped).toContain(place);
      expect(repair({ ...done, cargo: yard.cargo }).cargo).toBe(yard.cargo);
      yard = structuredClone(done);
    }
    expect(other.trail).toBeUndefined();
    expect(yard.trail?.helped).toHaveLength(3);
    const again = nextTrip(yard);
    expect(again.trail?.helped).toEqual([]);
    for (const place of places) expect(needed(again.trail!, place)).not.toBe(needed(yard.trail!, place));
  });
  it('requires the right part and proximity, leaves interrupted trips alone and rejects corrupt positions', () => {
    const trail = trailState();
    const yard: Yard = { ...freshYard(), trail, cargo: 'bolt' };
    expect(repair(yard)).toBe(yard);
    expect(nextTrip(yard)).toBe(yard);
    const wrong: Yard = { ...yard, trail: { ...trail, x: 6, z: -5 } };
    expect(repair(wrong)).toBe(wrong);
    expect(trailState({ ...trail, x: 100 })).toEqual(trail);
    expect(trailState({ ...trail, helped: ['pond', 'pond'] })).toEqual(trail);
  });
});
