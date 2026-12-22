import { describe, expect, it } from 'vitest';
import * as T from 'three';
import type { Action, Outcome, PlaceFrame } from '../src/worlds/valley/contract';
import { createWood } from '../src/worlds/valley/wood';
import { directions, inTrail, restoreWood, step, trailPosition } from '../src/worlds/valley/wood/model';

function harness(saved?: unknown, reduced = true) {
  let data = restoreWood(saved);
  const outcomes: Outcome[] = [];
  const changes: Record<string, 1 | 2 | 3> = { direction: 1, groups: 2, capacity: 3 };
  const render = createWood({
    saved,
    gifts: {},
    reduced,
    challenge: (skill) => ({ level: changes[skill] ?? 1, help: false }),
    change(next, outcome) {
      data = restoreWood(JSON.parse(JSON.stringify(next)));
      if (outcome) outcomes.push(outcome);
    },
    redraw() {},
  });
  let frame: PlaceFrame | undefined;
  function current() {
    if (frame)
      frame.scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          const materials = Array.isArray(o.material) ? o.material : [o.material];
          materials.forEach((m) => m.dispose());
        }
      });
    frame = render();
    return frame;
  }
  function act(id: string) {
    const next = current();
    const action = [...next.actions, ...(next.tools ?? [])].find((a: Action) => a.id === id);
    expect(action?.disabled).toBeFalsy();
    expect(action).toBeDefined();
    action!.run();
  }
  return { current, act, data: () => data, outcomes, changes };
}

describe('Wildwood scene actions and durable consequences', () => {
  it('allows purposeful track practice, retry, help, free roaming and a new visit', () => {
    const game = harness();
    expect(game.current().actions.filter((a) => a.pin).map((a) => a.id)).toEqual([
      'wood-rest',
      'wood-trail',
      'wood-nest',
      'wood-pool',
    ]);
    game.act('wood-trail');
    const track = game.data().trailDraft!;
    const wrong = directions.find(
      (dir) => dir !== track.legs[0]!.direction && inTrail(step(trailPosition(track), dir)),
    )!;
    game.act('wood-dir-' + wrong);
    expect(game.outcomes.at(-1)).toEqual({ skill: 'direction', result: 'miss' });
    expect(game.current().message).toMatch(/Those tracks head north/);
    game.act('wood-help');
    expect(game.outcomes.at(-1)).toEqual({ skill: 'direction', result: 'hint' });
    game.act('wood-dir-north');
    expect(game.data().trailDraft?.steps).toBe(1);
    const reload = harness(game.data());
    reload.act('wood-trail');
    expect(reload.data().trailDraft?.steps).toBe(1);
    while (reload.data().trailDraft) {
      const draft = reload.data().trailDraft!;
      reload.act('wood-dir-' + draft.legs[draft.leg]!.direction);
    }
    expect(reload.data().trail).not.toBeNull();
    expect(reload.outcomes.at(-1)).toEqual({ skill: 'direction', result: 'supported', jobs: 1, gifts: 1 });
    reload.act('wood-watch-fox');
    expect(reload.current().message).toMatch(/fox/);
    const before = reload.data().trail;
    reload.changes.direction = 2;
    reload.act('wood-trail-repeat');
    expect(reload.data().trail).toEqual(before);
    expect(reload.data().trailDraft!.legs).toHaveLength(3);
  });

  it('shows waiting birds when capacity is short, rewards equal groups and saves the chosen perch', () => {
    const game = harness();
    game.act('wood-nest');
    expect(game.data().nestDraft?.capacity).toBe(2);
    game.act('wood-check-nest');
    expect(game.current().message).toMatch(/4 birds are still on the ground/);
    expect(game.outcomes.at(-1)).toEqual({ skill: 'groups', result: 'miss' });
    game.act('wood-box-1');
    game.act('wood-box-2');
    game.act('wood-box-3');
    game.act('wood-check-nest');
    expect(game.current().message).toMatch(/2 spaces are empty/);
    game.act('wood-box-3');
    game.act('wood-check-nest');
    expect(game.data().nest?.boxes).toEqual([true, true, true, false, false]);
    expect(game.outcomes.at(-1)).toEqual({ skill: 'groups', result: 'supported', jobs: 1, gifts: 1 });
    game.act('wood-perch-2');
    expect(game.data().perch).toBe(2);
    const reload = harness(game.data());
    reload.act('wood-nest');
    expect(reload.current().actions.some((a) => a.id === 'wood-perch-2')).toBe(true);
    reload.act('wood-nest-repeat');
    expect(reload.data().nestDraft?.birds).toBe(8);
  });

  it('measures water with actual can sizes, permits undo and persists free lily arrangements', () => {
    const game = harness();
    game.act('wood-pool');
    expect(game.data().poolDraft?.larger).toBe(4);
    game.act('wood-can-large');
    game.act('wood-can-large');
    game.act('wood-can-large');
    expect(game.current().message).toMatch(/1 above the line/);
    game.act('wood-check-pool');
    expect(game.outcomes.at(-1)).toEqual({ skill: 'capacity', result: 'miss' });
    game.act('wood-return-water');
    game.act('wood-can-small');
    game.act('wood-check-pool');
    expect(game.current().message).toMatch(/needs 2 more/);
    game.act('wood-can-small');
    game.act('wood-can-small');
    game.act('wood-check-pool');
    expect(game.outcomes.at(-1)).toEqual({ skill: 'capacity', result: 'supported', jobs: 1, gifts: 1 });
    game.act('wood-lily-1');
    expect(game.data().lilies[1]).toBe(true);
    expect(game.data().frogSpot).toBe(1);
    game.act('wood-launch-leaf');
    expect(game.current().message).toMatch(/leaf boat sails/);
    const reload = harness(game.data());
    reload.act('wood-pool');
    expect(reload.data().lilies[1]).toBe(true);
    expect(reload.data().frogSpot).toBe(1);
    reload.act('wood-pool-repeat');
    expect(reload.data().poolDraft?.target).toBe(13);
    reload.act('wood-can-large');
    reload.act('wood-play-existing');
    expect(reload.current().actions.some((a) => a.id === 'wood-launch-leaf')).toBe(true);
    reload.act('wood-pool-repeat');
    expect(reload.data().poolDraft?.pours).toEqual([4]);
  });

  it('has a living fox, waiting frog and optional woodland visits before doing maths', () => {
    const game = harness(undefined, false);
    const start = game.current();
    const fox = start.scene.getObjectByName('Woodland fox')!;
    const original = fox.position.clone();
    expect(start.scene.getObjectByName('Frog waiting for water')).toBeDefined();
    expect(start.message).toContain('Morning');
    expect(start.animate).toBeDefined();
    // The fox listens before it sets off. Check both the pause and its first walk.
    start.animate!(1);
    expect(fox.position.distanceTo(original)).toBeLessThan(0.01);
    let furthest = 0;
    for (let frame=31; frame<=150; frame++) {
      const before = fox.position.clone();
      start.animate!(frame/30);
      expect(fox.position.distanceTo(before)).toBeLessThan(0.03);
      furthest = Math.max(furthest, fox.position.distanceTo(original));
    }
    expect(furthest).toBeGreaterThan(0.3);
    game.act('wood-follow-fox');
    expect(game.data().foxStop).toBe(1);
    expect(game.current().walkTo).toHaveLength(2);
    expect(game.current().message).toMatch(/sniffs the pawprints/);
    game.act('wood-rest');
    expect(game.current().message).toMatch(/Afternoon.*Birds are waiting/);
    expect(game.current().walkTo).toBeUndefined();
    game.act('wood-rest');
    expect(game.current().message).toMatch(/Evening.*frog is waiting/);
    expect(game.outcomes).toEqual([]);
    const reload = harness(game.data());
    expect(reload.current().message).toMatch(/Evening/);
    expect(reload.current().animate).toBeUndefined();
    expect(reload.data().foxStop).toBe(1);
    reload.act('wood-waiting-frog');
    expect(reload.data().poolDraft).not.toBeNull();
  });

  it('keeps habitats linked and available while revisiting, restoring and taking on new jobs', () => {
    // A completed save from before the woodland visits and travelling fox.
    const oldProgress = {
      trail: { start: [1, 3], legs: [{ direction: 'north', steps: 2 }, { direction: 'east', steps: 2 }],
        path: [[1, 3], [1, 2], [1, 1], [2, 1], [3, 1]] },
      nest: { birds: 3, capacity: 1, fixed: 1, boxes: [true, true, true, false, false] },
      pool: { target: 4, larger: 2, pours: [2, 2] },
      visits: { trail: 1, nest: 1, pool: 1 },
      lilies: [true, true, false, false, true, false],
      frogSpot: 0,
      perch: 2,
    };
    const game = harness(oldProgress);
    const before = game.data();
    expect(before.outing).toBe(0);
    expect(before.foxStop).toBe(0);
    expect(game.current().scene.getObjectByName('Frog at home in the pond')).toBeDefined();
    expect(game.current().scene.getObjectByName('Wetland wildflower')).toBeDefined();
    expect(game.current().scene.getObjectByName('Butterfly over the wildflowers')).toBeDefined();
    game.act('wood-rest');
    expect(game.current().scene.getObjectByName('Bird visiting the rain pool')).toBeDefined();
    game.act('wood-perch-0');
    expect(game.data().perch).toBe(0);
    game.act('wood-hop-frog');
    expect(game.data().frogSpot).toBe(1);
    game.act('wood-pool');
    game.act('wood-pool-bird');
    expect(game.current().message).toContain('your nesting grove');
    game.act('wood-launch-leaf');
    game.act('wood-new-water');
    expect(game.data().poolDraft).not.toBeNull();
    game.act('wood-back');
    // Old pond progress still renders in the landscape during new work.
    expect(game.current().scene.getObjectByName('Your leaf boat')).toBeDefined();
    expect(game.current().scene.getObjectByName('Frog at home in the pond')).toBeDefined();
    game.act('wood-nest');
    game.act('wood-new-flock');
    game.act('wood-back');
    game.act('wood-trail');
    game.act('wood-fresh-tracks');
    game.act('wood-back');
    const returned = harness(game.data());
    const saved = returned.data();
    expect(saved.trail).toEqual(before.trail);
    expect(saved.nest).toEqual(before.nest);
    expect(saved.pool).toEqual(before.pool);
    expect(saved.visits).toEqual(before.visits);
    expect(saved.trailDraft).not.toBeNull();
    expect(saved.nestDraft).not.toBeNull();
    expect(saved.poolDraft).not.toBeNull();
    expect(saved.leafBoat).toBe(true);
    expect(saved.perch).toBe(0);
    expect(saved.frogSpot).toBe(1);
    expect(returned.current().scene.getObjectByName('Your leaf boat')).toBeDefined();
    expect(returned.current().scene.getObjectByName('Bird visiting the rain pool')).toBeDefined();
    expect(game.outcomes).toEqual([]);
  });
});
