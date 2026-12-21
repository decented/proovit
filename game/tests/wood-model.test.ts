import { describe, expect, it } from 'vitest';
import {
  type Direction,
  boxCount,
  directions,
  follow,
  inTrail,
  newNest,
  newPool,
  newTrail,
  pour,
  restoreWood,
  spaces,
  toggleBox,
  trailPosition,
  undoPour,
  water,
} from '../src/worlds/valley/wood/model';

describe('Wildwood practical maths', () => {
  it('keeps each adaptive direction route inside the clearing, including repeat rounds', () => {
    for (const level of [1, 2, 3] as const)
      for (let visit = 0; visit < 5; visit++) {
        let trail = newTrail(level, visit);
        const total = trail.legs.reduce((sum, leg) => sum + leg.steps, 0);
        while (trail.leg < trail.legs.length) {
          const correct = trail.legs[trail.leg]!.direction;
          const wrong = directions.find((direction) => direction !== correct)!;
          expect(follow(trail, wrong)).toBe(trail);
          trail = follow(trail, correct);
          expect(inTrail(trailPosition(trail))).toBe(true);
        }
        expect(trail.path).toHaveLength(total + 1);
        expect(restoreWood({ trail }).trail).toEqual(trail);
      }
  });
  it('resumes a partial direction route at exactly its saved stepping stone', () => {
    const draft = follow(newTrail(3, 0), 'west');
    const restored = restoreWood(JSON.parse(JSON.stringify({ trailDraft: draft }))).trailDraft;
    expect(restored).toEqual(draft);
    expect(follow(restored!, 'west').steps).toBe(2);
    const altered = { ...draft, path: [draft.start, [0, 0]] };
    expect(restoreWood({ trailDraft: altered }).trailDraft).toBeNull();
  });
  it('models nesting places as occupied equal groups and protects the initial boxes', () => {
    for (const level of [1, 2, 3] as const)
      for (let visit = 0; visit < 5; visit++) {
        let nest = newNest(level, visit);
        expect(spaces(nest)).toBeLessThan(nest.birds);
        expect(toggleBox(nest, 0)).toBe(nest);
        expect(toggleBox(nest, -1)).toBe(nest);
        for (let i = nest.fixed; spaces(nest) < nest.birds; i++) nest = toggleBox(nest, i);
        expect(spaces(nest)).toBe(nest.birds);
        expect(boxCount(nest) * nest.capacity).toBe(nest.birds);
        expect(restoreWood({ nest }).nest).toEqual(nest);
        const restored = restoreWood({ nestDraft: nest }).nestDraft;
        expect(toggleBox(restored!, nest.fixed).boxes[nest.fixed]).toBe(false);
      }
  });
  it('lets a learner overfill, see the surplus, undo and reach all marked water levels', () => {
    for (const level of [1, 2, 3] as const)
      for (let visit = 0; visit < 5; visit++) {
        let pool = newPool(level, visit);
        while (water(pool) <= pool.target) pool = pour(pool, pool.larger);
        expect(water(pool)).toBeGreaterThan(pool.target);
        expect(pour(pool, 1)).toBe(pool);
        expect(restoreWood({ poolDraft: pool }).poolDraft).toEqual(pool);
        pool = undoPour(pool);
        while (water(pool) < pool.target) pool = pour(pool, 1);
        expect(water(pool)).toBe(pool.target);
        expect(restoreWood({ pool }).pool).toEqual(pool);
      }
  });
  it('recovers invalid save fields while preserving independently valid creations', () => {
    const state = restoreWood({
      nest: { birds: 6, capacity: 2, fixed: 1, boxes: [true, true, true, false, false] },
      trailDraft: { start: [-1, 2] },
      pool: { target: 4, larger: 2, pours: [1, 3] },
      visits: { nest: 9, pool: -1, trail: '2' },
      lilies: [true, true, false, false, true, true],
      perch: 2,
    });
    expect(state.nest?.birds).toBe(6);
    expect(state.pool).toBeNull();
    expect(state.trailDraft).toBeNull();
    expect(state.visits).toEqual({ nest: 9, trail: 0, pool: 0 });
    expect(state.lilies).toEqual([true, true, false, false, true, true]);
    expect(state.perch).toBe(2);
  });
});
