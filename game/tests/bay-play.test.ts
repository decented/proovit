import { describe, expect, it } from 'vitest';
import { Mesh, type Object3D } from 'three';
import { createBay } from '../src/worlds/valley/bay';
import { boatReady, bridgeLength, restoreBay, waitingCargo, type BaySave } from '../src/worlds/valley/bay/save';
import type { Outcome, PlaceContext, PlaceFrame } from '../src/worlds/valley/contract';
import { challenge, observe, skillState, type SkillRecord } from '../src/core/session/practicalSkills';

function disposal(scene: Object3D) {
  scene.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    obj.geometry.dispose();
    for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) material.dispose();
  });
}
function harness(initial?: unknown, reduced = false) {
  let saved: unknown = initial;
  const history: Outcome[] = [];
  let skills: SkillRecord = {};
  let gifts = 0,
    jobs = 0;
  function context(): PlaceContext {
    return {
      saved,
      reduced,
      gifts: { 'builders-yard': gifts },
      challenge: (skill) => challenge(skillState(skills, skill, 1)),
      redraw() {},
      change(data, outcome) {
        saved = JSON.parse(JSON.stringify(data));
        if (!outcome) return;
        history.push(outcome);
        gifts += outcome.gifts ?? 0;
        jobs += outcome.jobs ?? 0;
        if (outcome.skill && outcome.result) {
          skills = {
            ...skills,
            [outcome.skill]: observe(skillState(skills, outcome.skill, 1), outcome.result),
          };
        }
      },
    };
  }
  let render = createBay(context());
  function view<T>(read: (frame: PlaceFrame) => T): T {
    const frame = render();
    try {
      return read(frame);
    } finally {
      disposal(frame.scene);
    }
  }
  function take(id: string) {
    view((frame) => {
      const action = [...frame.actions, ...(frame.tools ?? [])].find((action) => action.id === id);
      expect(action, id).toBeDefined();
      expect(action!.disabled, id).toBeFalsy();
      action!.run();
    });
  }
  return {
    take,
    view,
    resume() {
      render = createBay(context());
    },
    get save(): BaySave {
      return restoreBay(saved);
    },
    get jobs() {
      return jobs;
    },
    get gifts() {
      return gifts;
    },
    get history() {
      return history;
    },
    get skills() {
      return skills;
    },
    get message() {
      return view((frame) => frame.message);
    },
  };
}

describe('Builder’s Yard hands-on play', () => {
  it('keeps the load on the keeper across visits and delivers it only once', () => {
    const game = harness({ bridges: [{ pieces: [3], colour: 'red', trips: 1 }] }, true);
    game.take('carry-bridge');
    game.resume();
    expect(game.save.carrying).toBe('bridge');
    expect(game.view(frame => !!frame.carried)).toBe(true);
    game.take('bay-round');
    game.resume();
    expect(game.save.carrying).toBeUndefined();
    expect(waitingCargo(game.save, 'bridge')).toBe(0);
    expect(game.view(frame => frame.actions.some(a => a.id === 'carry-bridge'))).toBe(false);
  });

  it('opens on four scene hotspots and lets players ring the bell, take a cart round and explore without maths', () => {
    const game = harness();
    game.view((frame) => {
      expect(frame.focus).toBeUndefined();
      expect(frame.actions.map((a) => a.id)).toEqual(['bay-bridge', 'bay-crane', 'bay-boat', 'bay-bell', 'bay-round', 'BU01','BU04','BU09']);
      expect(frame.actions.every((a) => a.object)).toBe(true);
      expect(frame.actions.filter((a) => a.pin)).toHaveLength(4);
      const meshCount = frame.scene.children.filter((obj) => obj instanceof Mesh).length;
      expect(meshCount).toBeGreaterThan(20);
    });
    game.take('bay-bell');
    expect(game.message).toContain('Ding-dong');
    expect(game.save.bellRings).toBe(1);
    game.take('bay-round');
    expect(game.save.rounds).toBe(1);
    game.view((frame) => {
      const cart = frame.scene.getObjectByName('Milo’s delivery cart')!;
      const start = cart.position.clone();
      frame.animate!(2.5);
      expect(cart.position.distanceTo(start)).toBeGreaterThan(0.4);
      frame.animate!(6);
      expect(cart.position.distanceTo(start)).toBeLessThan(0.001);
    });
    expect(game.jobs).toBe(0);
    expect(game.history).toEqual([]);
    game.take('bay-bridge');
    game.take('bay-back');
    game.take('bay-boat');
    game.take('bay-back');
    game.take('bay-crane');
    game.take('bay-back');
    expect(game.jobs).toBe(0);
  });

  it('connects finished creations to optional deliveries and remembers the growing shelter across visits', () => {
    const game = harness();
    game.take('bay-bridge');
    game.take('bay-span-3');
    game.take('bay-cross-test');
    game.take('bay-back');
    // The object can be used directly in the full scene, no need to reopen the job.
    game.view((frame) => {
      expect(frame.actions.find((a) => a.id === 'bay-cart')?.object?.name).toBe('Bridge delivery cart');
    });
    game.take('bay-cart');
    expect(waitingCargo(game.save, 'bridge')).toBe(1);
    game.take('bay-round');
    expect(game.save.deliveries.bridge).toBe(1);
    expect(waitingCargo(game.save, 'bridge')).toBe(0);
    game.view((frame) => {
      const bench = frame.scene.getObjectByName('timber shelter improvement 1')!;
      frame.animate!(0);
      expect(bench.visible).toBe(false);
      frame.animate!(6);
      expect(bench.visible).toBe(true);
    });

    game.take('bay-crane');
    game.take('bay-weight-2');
    game.take('bay-crane-test');
    game.take('bay-back');
    game.take('bay-hoist-yard');
    expect(waitingCargo(game.save, 'crane')).toBe(1);
    game.take('bay-round');
    expect(game.save.deliveries.crane).toBe(1);

    game.take('bay-boat');
    for (const cell of [0, 1, 2]) game.take(`bay-cell-${cell}`);
    game.take('bay-launch');
    game.take('bay-back');
    game.take('bay-sail');
    expect(waitingCargo(game.save, 'boat')).toBe(1);
    game.take('bay-round');
    expect(game.save.deliveries.boat).toBe(1);
    expect(game.jobs).toBe(3);
    expect(game.gifts).toBe(3);

    game.resume();
    game.view((frame) => {
      for (const material of ['timber', 'stone', 'canvas']) {
        expect(frame.scene.getObjectByName(`${material} shelter improvement 1`)?.visible).toBe(true);
      }
    });
    game.take('bay-cart');
    expect(waitingCargo(game.save, 'bridge')).toBe(0);
    game.take('bay-cart');
    game.take('bay-round');
    expect(game.save.deliveries.bridge).toBe(2);
    expect(game.jobs).toBe(3);
    expect(game.gifts).toBe(3);
  });

  it('restores delivery opportunities from earlier saves and settles the shelter immediately in reduced motion', () => {
    const game = harness({ bridges: [{ pieces: [3], colour: 'red', trips: 1 }] }, true);
    expect(waitingCargo(game.save, 'bridge')).toBe(1);
    game.take('bay-round');
    expect(game.save.deliveries.bridge).toBe(1);
    game.view((frame) => {
      const cart = frame.scene.getObjectByName('Milo’s delivery cart')!;
      const start = cart.position.clone();
      expect(frame.scene.getObjectByName('timber shelter improvement 1')?.visible).toBe(true);
      frame.animate!(10);
      expect(cart.position.distanceTo(start)).toBe(0);
    });
    expect(game.jobs).toBe(0);
    expect(game.gifts).toBe(0);
  });

  it('measures visible timber pieces, leaves a gap or overhang after mistakes, then builds, paints, crosses and restores', () => {
    const game = harness();
    game.take('bay-bridge');
    expect(game.message).toContain('3-unit gap');
    game.take('bay-span-2');
    expect(game.save.bridge?.pieces).toEqual([2]);
    game.take('bay-cross-test');
    expect(game.message).toContain('1 space of water');
    game.take('bay-bridge-help');
    expect(game.message).toContain('markers');
    game.take('bay-span-3');
    game.take('bay-cross-test');
    expect(game.message).toContain('sticks out 2 spaces');
    expect(game.jobs).toBe(0);
    game.resume();
    game.take('bay-bridge');
    expect(game.save.bridge?.pieces).toEqual([2, 3]);
    game.take('bay-lift-span-1');
    game.take('bay-span-1');
    game.take('bay-cross-test');
    expect(game.message).toContain('cart can cross');
    expect(game.save.bridges[0]?.pieces).toEqual([2, 1]);
    expect(game.jobs).toBe(1);
    expect(game.gifts).toBe(1);
    expect(game.history.map((o) => [o.skill, o.result])).toEqual([
      ['length', 'miss'],
      ['length', 'hint'],
      ['length', 'miss'],
      ['length', 'supported'],
    ]);
    game.take('bay-bridge-paint-teal');
    game.take('bay-cart');
    game.view((frame) => {
      const cart = frame.scene.getObjectByName('Bridge delivery cart')!;
      frame.animate!(0);
      const start = cart.position.x;
      frame.animate!(0.9);
      const midpoint = cart.position.x;
      frame.animate!(2);
      expect(start).toBeLessThan(midpoint);
      expect(midpoint).toBeLessThan(cart.position.x);
    });
    game.resume();
    game.take('bay-bridge');
    expect(game.save.bridges[0]).toMatchObject({ colour: 'teal', trips: 1 });
    game.take('bay-cart');
    expect(game.save.bridges[0]?.trips).toBe(2);
    expect(game.gifts).toBe(1);
    game.take('bay-new-bridge');
    expect(game.save.bridge?.target).toBe(4);
  });

  it('balances unequal stone and weight pans, then swings the lifted cargo to destinations independently', () => {
    const game = harness();
    game.take('bay-crane');
    expect(game.message).toContain('2 stones');
    game.take('bay-weight-3');
    game.take('bay-crane-test');
    expect(game.message).toContain('weights pull down');
    expect(game.save.crane?.load).toBe(2);
    expect(game.gifts).toBe(0);
    game.take('bay-remove-weight-0');
    game.take('bay-weight-1');
    game.take('bay-crane-test');
    expect(game.message).toContain('stones pull down');
    game.take('bay-weight-1');
    game.take('bay-crane-test');
    expect(game.save.loads[0]?.weights).toEqual([1, 1]);
    expect(game.gifts).toBe(1);
    game.take('bay-hoist-yard');
    game.view((frame) => {
      const tray = frame.scene.getObjectByName('Stone tray')!;
      frame.animate!(0);
      expect(tray.position.x).toBeLessThan(0);
      frame.animate!(1.1);
      expect(tray.position.y).toBeGreaterThan(1);
      expect(tray.position.z).toBeGreaterThan(1);
      frame.animate!(2.5);
      expect(tray.position.x).toBeGreaterThan(0);
      expect(tray.position.y).toBeCloseTo(0.12);
    });
    game.resume();
    game.take('bay-crane');
    expect(game.save.loads[0]).toMatchObject({ site: 'yard', moves: 1 });
    game.take('bay-hoist-village');
    expect(game.save.loads[0]).toMatchObject({ site: 'village', moves: 2 });
    expect(game.gifts).toBe(1);
    game.take('bay-new-crane');
    expect(game.save.crane?.load).toBe(3);
  });

  it('packs an actual contiguous multiplication array and saves a painted cargo raft for sailing', () => {
    const game = harness();
    game.take('bay-boat');
    expect(game.message).toContain('1 row of 3');
    game.take('bay-cell-0');
    game.take('bay-launch');
    expect(game.message).toContain('2 crates still waiting');
    game.take('bay-cell-4');
    game.take('bay-cell-8');
    game.take('bay-launch');
    expect(game.message).toContain('deck is uneven');
    expect(game.gifts).toBe(0);
    game.take('bay-boat-clear');
    for (const cell of [1, 2, 3]) game.take(`bay-cell-${cell}`);
    game.take('bay-launch');
    expect(game.save.boats[0]?.tiles).toEqual([1, 2, 3]);
    expect(game.gifts).toBe(1);
    game.take('bay-boat-paint-gold');
    game.take('bay-sail-market');
    game.view((frame) => {
      const boat = frame.scene.getObjectByName('Cargo raft')!;
      frame.animate!(0);
      const startingZ = boat.position.z;
      frame.animate!(1.2);
      const halfwayZ = boat.position.z;
      frame.animate!(2.7);
      expect(startingZ).toBeLessThan(halfwayZ);
      expect(halfwayZ).toBeLessThan(boat.position.z);
    });
    game.resume();
    game.take('bay-boat');
    expect(game.save.boats[0]).toMatchObject({ colour: 'gold', site: 'market', trips: 1 });
    game.take('bay-sail-buoy');
    expect(game.save.boats[0]?.trips).toBe(2);
    game.take('bay-new-boat');
    expect(game.save.boat).toMatchObject({ rows: 2, columns: 2 });
    expect(game.history.filter((o) => o.skill === 'groups').map((o) => o.result)).toEqual([
      'miss',
      'miss',
      'supported',
    ]);
  });

  it('raises only the practised skill after independent repeated jobs and keeps previous creations playable', () => {
    const game = harness(undefined, true);
    game.take('bay-bridge');
    game.take('bay-span-3');
    game.take('bay-cross-test');
    game.take('bay-new-bridge');
    game.take('bay-span-2');
    game.take('bay-span-2');
    game.take('bay-cross-test');
    expect(game.skills.length?.level).toBe(2);
    expect(game.skills.balance).toBeUndefined();
    game.take('bay-other-bridge');
    game.take('bay-cart');
    game.view((frame) => {
      const cart = frame.scene.getObjectByName('Bridge delivery cart')!;
      const end = cart.position.x;
      frame.animate!(0);
      frame.animate!(1.5);
      expect(cart.position.x).toBe(end);
      expect(end).toBeGreaterThan(0);
    });
    expect(game.save.bridges[0]?.trips).toBe(1);
    expect(game.save.bridges[1]?.trips).toBe(0);
    game.take('bay-new-bridge');
    expect(game.save.bridge?.target).toBe(8);
    game.take('bay-back');
    game.take('bay-crane');
    expect(game.save.crane?.load).toBe(2);
  });

  it('restores compatible progress, drops malformed drafts and rejects holes in a rectangle', () => {
    const saved = restoreBay({
      bridges: [{ pieces: [1, 2], colour: 'teal', trips: 3 }, { pieces: [100] }],
      loads: [
        { load: 3, weights: [2, 1], moves: 2, site: 'yard' },
        { load: 3, weights: [2] },
      ],
      boats: [{ rows: 2, columns: 2, tiles: [0, 1, 4, 5], colour: 'gold', trips: 2, site: 'market' }],
      bridge: { target: -3, pieces: [1] },
      boat: { rows: 2, columns: 2, tiles: [1, 1, 5] },
      bellRings: -100,
    });
    expect(saved.bridges).toHaveLength(1);
    expect(bridgeLength(saved.bridges[0]!)).toBe(3);
    expect(saved.loads).toHaveLength(1);
    expect(saved.boats).toHaveLength(1);
    expect(saved.bridge).toBeUndefined();
    expect(saved.boat?.tiles).toEqual([1, 5]);
    expect(boatReady({ rows: 2, columns: 2, tiles: [0, 1, 4, 6] })).toBe(false);
    expect(saved.bellRings).toBe(0);
  });
});
