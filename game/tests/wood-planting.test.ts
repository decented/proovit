import { describe, expect, it } from 'vitest';
import type { Outcome, PlaceFrame } from '../src/worlds/valley/contract';
import { createWood } from '../src/worlds/valley/wood';
import { plantHabitat, restoreWood, seedsAvailable } from '../src/worlds/valley/wood/model';
import * as T from 'three';

const oldProgress = {
  trail: {
    start: [1, 3],
    legs: [
      { direction: 'north', steps: 2 },
      { direction: 'east', steps: 2 },
    ],
    path: [
      [1, 3],
      [1, 2],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
  },
  nest: { birds: 3, capacity: 1, fixed: 1, boxes: [true, true, true, false, false] },
  pool: { target: 4, larger: 2, pours: [2, 2] },
  visits: { trail: 1, nest: 1, pool: 1 },
};

function harness(saved: unknown) {
  let data = restoreWood(saved);
  const outcomes: Outcome[] = [];
  const render = createWood({
    saved,
    reduced: true,
    gifts: {},
    challenge: () => ({ level: 1, help: false }),
    change(next, outcome) {
      data = restoreWood(JSON.parse(JSON.stringify(next)));
      if (outcome) outcomes.push(outcome);
    },
    redraw() {},
  });
  let frame: PlaceFrame | undefined;
  function current() {
    frame?.scene.traverse((object) => {
      if (!(object instanceof T.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    });
    frame = render();
    return frame;
  }
  function act(id: string) {
    const next = current();
    const action = [...next.actions, ...(next.tools ?? [])].find((a) => a.id === id);
    expect(action).toBeDefined();
    expect(action?.disabled).toBeFalsy();
    action!.run();
  }
  return { current, act, data: () => data, outcomes };
}

describe('Wildwood return visits and native plant choices', () => {
  it('shares earned plants across the habitats without double spending or planting unrestored areas', () => {
    const saved = restoreWood(oldProgress);
    expect(seedsAvailable(saved)).toBe(3);
    const planted = plantHabitat(saved, 'nest', 2);
    expect(planted.plantings.nest).toEqual([false, false, true]);
    expect(seedsAvailable(planted)).toBe(2);
    expect(plantHabitat(planted, 'nest', 2)).toBe(planted);
    expect(plantHabitat(planted, 'pool', 3)).toBe(planted);
    const empty = plantHabitat(plantHabitat(planted, 'nest', 0), 'pool', 1);
    expect(seedsAvailable(empty)).toBe(0);
    expect(plantHabitat(empty, 'trail', 0)).toBe(empty);
    const beforeRestoration = restoreWood({ nest: oldProgress.nest });
    expect(seedsAvailable(beforeRestoration)).toBe(1);
    expect(plantHabitat(beforeRestoration, 'pool', 0)).toBe(beforeRestoration);
  });

  it('lets children discover a planting spot in each habitat, watch its visitor and return after reloading', () => {
    const game = harness(oldProgress);
    expect(game.current().invitation).toBe('wood-plant-trail-0');
    game.act('wood-plant-trail-2');
    expect(game.current().scene.getObjectByName('Visitor at hazel bush 3')).toBeDefined();
    game.act('wood-rest');
    expect(game.current().invitation).toBe('wood-plant-nest-0');
    expect(game.current().actions.find((a) => a.id === 'wood-nest')?.pin).toBe(true);
    game.act('wood-plant-nest-0');
    expect(game.current().scene.getObjectByName('Restored berry bush 1')).toBeDefined();
    game.act('wood-rest');
    game.act('wood-plant-pool-1');
    expect(game.current().scene.getObjectByName('Visitor at pond flowers 2')).toBeDefined();
    expect(seedsAvailable(game.data())).toBe(0);
    expect(game.outcomes).toEqual([]);
    const reload = harness(game.data());
    game.act('wood-plant-pool-2');
    expect(game.current().message).toContain('another plant');
    expect(game.data().plantings.pool).toEqual([false, true, false]);
    expect(reload.current().scene.getObjectByName('Visitor at hazel bush 3')).toBeDefined();
    expect(reload.current().scene.getObjectByName('Visitor at berry bush 1')).toBeDefined();
    expect(reload.current().scene.getObjectByName('Visitor at pond flowers 2')).toBeDefined();
    reload.act('wood-pool');
    expect(reload.current().actions.some((action) => action.id === 'wood-watch-frog')).toBe(true);
    reload.act('wood-pool-repeat');
    const target = reload.data().poolDraft!.target;
    for (let i = 0; i < target; i++) reload.act('wood-can-small');
    reload.act('wood-check-pool');
    expect(reload.outcomes).toEqual([{ jobs: 1, gifts: 1, skill: 'capacity', result: 'success' }]);
    expect(seedsAvailable(reload.data())).toBe(1);
    reload.act('wood-back');
    reload.act('wood-plant-nest-2');
    expect(reload.data().plantings.nest).toEqual([true, false, true]);
    expect(reload.data().pool?.target).toBe(target);
    expect(reload.data().trail).toEqual(restoreWood(oldProgress).trail);
    expect(reload.data().nest).toEqual(restoreWood(oldProgress).nest);
  });
});
