import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { mass } from '../src/worlds/valley/bay/glasshouse/mass';
import type { Bench, Brief, Plan } from '../src/worlds/valley/bay/glasshouse/types';

const crane = mass.BU04!;
const trolley = mass.BU05!;
const raft = mass.BU06!;
function plan(brief: Brief, patch: Plan, round = 0, level = 1) {
  return { ...brief.initial(round, level), ...patch };
}
function test(brief: Brief, patch: Plan, round = 0, level = 1) {
  return brief.check(plan(brief, patch, round, level), round, level);
}
function dispose(scene: Object3D) {
  scene.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    obj.geometry.dispose();
    for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) material.dispose();
  });
}
function play(brief: Brief) {
  const methods: string[] = [];
  const bench: Bench = {
    plan: brief.initial(0, 1),
    round: 0,
    level: 1,
    direct: false,
    tested: false,
    helped: false,
    complete: false,
    use: 0,
    plays: 0,
    edit(patch, method) {
      if (method) methods.push(method);
      bench.plan = { ...bench.plan, ...patch };
    },
    play(use) {
      bench.use = use;
      bench.plays++;
    },
  };
  function act(id: string) {
    const f = brief.frame(bench);
    try {
      const a = [...f.actions, ...(f.tools ?? [])].find((a) => a.id === id);
      expect(a, id).toBeDefined();
      expect(a!.disabled, id).toBeFalsy();
      a!.run();
    } finally {
      dispose(f.scene);
    }
  }
  function finish() {
    expect(brief.check(bench.plan, 0, 1).ok).toBe(true);
    bench.complete = true;
  }
  function assertFreeUse(ids: string[]) {
    const f = brief.frame(bench);
    try {
      expect(f.actions.map((a) => a.id).sort()).toEqual([...ids].sort());
      expect(f.actions.every((a) => a.object)).toBe(true);
      f.animate?.(0);
      f.animate?.(3);
    } finally {
      dispose(f.scene);
    }
  }
  return { bench, act, finish, assertFreeUse, methods };
}

describe('Yard transport briefs', () => {
  it('balances 7 kg in distinct ways and describes both directions of tilt', () => {
    expect(test(crane, { w5: 1, w2: 1 }).ok).toBe(true);
    expect(test(crane, { w5: 1, w1: 2 }).ok).toBe(true);
    expect(test(crane, { w1: 1, w2: 3 }).ok).toBe(true);
    expect(test(crane, { adjustable: 7 }).ok).toBe(true);
    expect(test(crane, { w5: 1, w1: 1 })).toMatchObject({
      ok: false,
      skills: { mass: false },
      feedback: expect.stringContaining('stone pan is lower'),
    });
    expect(test(crane, { w5: 1, w2: 1, w1: 1 }).feedback).toContain('weight pan is lower');
    expect(test(crane, { w1: 7 }).ok).toBe(false);
  });

  it('dispatches all indivisible stones in two loads and permits spare capacity', () => {
    const balanced = test(trolley, { s0: 1, s1: 2, s2: 2, s3: 1 });
    expect(balanced).toMatchObject({
      ok: true,
      skills: { mass: true },
      feedback: expect.stringContaining('7 kg and trip B 7 kg'),
    });
    expect(test(trolley, { s0: 1, s1: 2, s2: 1, s3: 2 }).ok).toBe(true);
    const heavy = test(trolley, { s0: 1, s1: 1, s2: 2, s3: 2 });
    expect(heavy.ok).toBe(false);
    expect(heavy.feedback).toContain('1 kg over the limit');
    expect(heavy.feedback).toContain('3 kg spare');
    expect(test(trolley, { s0: 1, s1: 2, s2: 2 }).feedback).toContain('1 stone still waiting');
  });

  it('separates equal contributions from cargo adequacy and permits several safe arrangements', () => {
    expect(test(raft, { f0: 1, f1: 1, f2: 1, rolls: 8 })).toMatchObject({
      ok: true,
      skills: { mass: true, groups: true },
    });
    expect(test(raft, { f0: 1, f2: 1, f3: 1, rolls: 9 }).ok).toBe(true);
    expect(test(raft, { f0: 1, f1: 1, f2: 1, f3: 1, rolls: 10 }).ok).toBe(true);
    expect(test(raft, { f0: 1, f1: 1, f2: 1, rolls: 10 })).toMatchObject({
      ok: false,
      skills: { mass: false, groups: true },
      feedback: expect.stringContaining('sinks below water'),
    });
    expect(test(raft, { f0: 1, f1: 1, f2: 1, rolls: 7 })).toMatchObject({
      ok: false,
      skills: { mass: false, groups: true },
    });
    expect(test(raft, { f0: 1, f1: 1, rolls: 8 })).toMatchObject({
      ok: false,
      skills: { mass: false, groups: false },
    });
    expect(test(raft, { f0: 1, f1: 1, f2: 1, f3: 1, rolls: 11 }).ok).toBe(false);
  });

  it('keeps every later visit and challenge tier solvable', () => {
    for (let level = 1; level <= 3; level++)
      for (let round = 0; round <= 5; round++) {
        let weightSolutions = 0,
          loadSolutions = 0,
          boatSolutions = 0;
        for (let adjustable = 1; adjustable <= 20; adjustable++) {
          if (test(crane, { adjustable }, round, level).ok) weightSolutions++;
        }
        for (let pattern = 0; pattern < 16; pattern++) {
          const assign = Object.fromEntries([0, 1, 2, 3].map((i) => [`s${i}`, 1 + ((pattern >> i) & 1)]));
          if (test(trolley, assign, round, level).ok) loadSolutions++;
          const floats = Object.fromEntries([0, 1, 2, 3].map((i) => [`f${i}`, (pattern >> i) & 1]));
          for (let rolls = 1; rolls <= 20; rolls++)
            if (test(raft, { ...floats, rolls }, round, level).ok) boatSolutions++;
        }
        expect(weightSolutions).toBe(1);
        expect(loadSolutions).toBeGreaterThanOrEqual(2);
        expect(boatSolutions).toBeGreaterThan(0);
      }
    expect(test(crane, { adjustable: 7 }, 1).ok).toBe(false);
    expect(test(crane, { adjustable: 7 }, 0, 2).ok).toBe(false);
  });

  it('keeps object work across direct mode and opens both crane uses on commit', () => {
    const game = play(crane);
    game.act('bu04-add-5');
    game.act('bu04-add-1');
    expect(crane.check(game.bench.plan, 0, 1).ok).toBe(false);
    game.bench.direct = true;
    expect(game.bench.plan.w5).toBe(1);
    game.act('bu04-more');
    expect(game.bench.plan.adjustable).toBe(7);
    game.finish();
    game.assertFreeUse(['bu04-deliver', 'bu04-stack']);
    game.act('bu04-deliver');
    game.act('bu04-stack');
    expect(game.bench.plays).toBe(2);
    game.assertFreeUse(['bu04-deliver', 'bu04-stack']);
  });

  it('blocks overloaded travel and rolls every wheel along the track when released', () => {
    const game = play(trolley);
    game.bench.plan = { s0: 1, s1: 1, s2: 2, s3: 2 };
    game.bench.tested = true;
    const f = trolley.frame(game.bench);
    try {
      f.animate!(.825);
      const a = f.scene.getObjectByName('Stone trolley A')!;
      const b = f.scene.getObjectByName('Stone trolley B')!;
      expect(f.scene.getObjectsByProperty('name', 'Brake locked')).toHaveLength(1);
      expect(a.position.z).toBeCloseTo(-.8);
      expect(b.position.z).toBeLessThan(-1);
      for (const cart of [a, b]) {
        const wheels = cart.children.filter(c => c.name === 'Stone wheel');
        expect(wheels).toHaveLength(4);
        for (const wheel of wheels) {
          expect(wheel.rotation.x * .22).toBeCloseTo(cart.position.z + .8);
          expect(wheel.position.y + cart.position.y - .22).toBeCloseTo(.04);
        }
      }
      f.animate!(2);
      expect(b.position.z).toBeCloseTo(-.8);
      expect(b.getObjectByName('Stone wheel')!.rotation.x).toBeCloseTo(0);
    } finally { dispose(f.scene); }
  });

  it('takes each labelled parcel from the selected deck and preserves its identity through unloading', () => {
    const game = play(trolley);
    game.bench.plan = { s0: 1, s1: 2, s2: 2, s3: 1 };
    game.finish();
    const before = trolley.frame(game.bench);
    game.act('bu05-path');
    const after = trolley.frame(game.bench);
    try {
      const point = (i: number) => after.scene.getObjectByName('Stone parcel ' + i)!.position;
      const final = [0, 1, 2, 3].map(i => point(i).clone());
      after.animate!(0);
      for (let i = 0; i < 4; i++) {
        const original = before.scene.getObjectByName('Stone parcel ' + i)!.getWorldPosition(new Vector3());
        expect(point(i).distanceTo(original)).toBeLessThan(.0001);
      }
      after.animate!(1.6);
      for (let i = 0; i < 4; i++) {
        const car = after.scene.getObjectByName('Stone trolley ' + (i === 0 || i === 3 ? 'A' : 'B'))!;
        expect(point(i).z - car.position.z).toBeCloseTo(-.31);
      }
      after.animate!(6);
      final.forEach((v, i) => {
        expect(v.y).toBeCloseTo(.04);
        expect(v.z).toBeCloseTo(-3.4);
        expect(point(i).distanceTo(v)).toBeLessThan(.0001);
      });
    } finally {
      dispose(before.scene);
      dispose(after.scene);
    }
  });

  it('credits only manifest taps as partition work when the physical stones are also available', () => {
    const game = play(trolley);
    game.bench.direct = true;
    const view = trolley.frame(game.bench);
    try {
      const controls = view.actions.filter(a => a.id.startsWith('bu05-'));
      expect(controls).toHaveLength(8);
      expect(controls.every(a => a.object && !a.pin && a.label)).toBe(true);
    } finally { dispose(view.scene); }
    game.act('bu05-stone-0');
    game.act('bu05-manifest-3');
    game.finish();
    expect(game.methods).toEqual(['stones', 'partition manifest']);
  });

  it('cycles labelled physical loads and manifest edits on the same trolleys', () => {
    const game = play(trolley);
    game.act('bu05-stone-0');
    game.act('bu05-stone-1');
    expect(trolley.check(game.bench.plan, 0, 1).ok).toBe(false);
    game.bench.direct = true;
    game.act('bu05-stone-1');
    game.act('bu05-stone-2');
    game.act('bu05-stone-2');
    game.act('bu05-stone-3');
    game.finish();
    game.assertFreeUse(['bu05-pull', 'bu05-path']);
    game.act('bu05-pull');
    game.act('bu05-path');
    game.assertFreeUse(['bu05-pull', 'bu05-path']);
    expect(game.bench.use).toBe(2);
  });

  it('clips floats, handles an overloaded raft, and reuses the cargo in two ways', () => {
    const game = play(raft);
    game.act('bu06-float-0');
    game.act('bu06-float-2');
    game.bench.direct = true;
    game.act('bu06-more-float');
    for (let i = 0; i < 10; i++) game.act('bu06-add-roll');
    expect(raft.check(game.bench.plan, 0, 1).ok).toBe(false);
    game.act('bu06-return-roll');
    game.finish();
    game.assertFreeUse(['bu06-steer', 'bu06-rig-sail']);
    game.act('bu06-steer');
    game.act('bu06-rig-sail');
    game.assertFreeUse(['bu06-steer', 'bu06-rig-sail']);
    expect(game.bench.plays).toBe(2);
  });
});


describe('crane suspension and landing', () => {
  it.each([1, 2] as const)('keeps the same load connected until it rests on support %i', use => {
    const game = play(crane);
    game.bench.plan = plan(crane, { w2: 1, w5: 1 });
    game.finish();
    game.bench.play(use);
    const frame = crane.frame(game.bench);
    try {
      const get = (name: string) => frame.scene.getObjectByName(name)!;
      const pan = get('Load pan'), beam = get('Balance beam');
      const pallet = get(use === 1 ? 'Delivery pallet' : 'Stack pallet');
      const top = new Box3().setFromObject(pallet, true).max.y;
      const cargo = get('Stone carrier');
      const stones = cargo.getObjectsByProperty('name', 'Carried stone');
      expect(stones).toHaveLength(7);
      const restored = pan.getWorldPosition(new Vector3());
      const gap = () => pan.getWorldPosition(new Vector3()).y - .065 - top;
      expect(gap()).toBeCloseTo(0, 6);
      let largest = 0;
      for (let i = 0; i <= 204; i++) {
        frame.animate!(i / 60);
        frame.scene.updateMatrixWorld(true);
        for (const [index, load] of [pan, get('Counterweight pan')].entries()) {
          const wire = get(load.name + ' cable');
          const pivot = beam.localToWorld(new Vector3(index ? 2.11 : -2.11, 0, 0));
          const hub = load.localToWorld(new Vector3(0, 1.13, 0));
          largest = Math.max(largest, pivot.distanceTo(wire.localToWorld(new Vector3(0, .5, 0))),
            hub.distanceTo(wire.localToWorld(new Vector3(0, -.5, 0))));
        }
        expect(gap()).toBeGreaterThan(-.00001);
        expect(cargo.visible && stones.every(m => m.visible && m.parent === cargo)).toBe(true);
      }
      expect(largest).toBeLessThan(.00001);
      expect(gap()).toBeCloseTo(0, 6);
      expect(pan.getWorldPosition(new Vector3()).distanceTo(restored)).toBeLessThan(.00001);
      const centre = pallet.worldToLocal(restored);
      expect(Math.hypot(centre.x, centre.z)).toBeLessThan(.00001);
      const deckY = pan.getWorldPosition(new Vector3()).y + .195;
      for (const stone of stones) expect(new Box3().setFromObject(stone, true).min.y).toBeCloseTo(deckY, 5);
    } finally { dispose(frame.scene); }
  });

  it.each([0, 15])('holds both pans on the beam at %i kg of counterweight', adjustable => {
    const game = play(crane);
    game.bench.plan = plan(crane, { adjustable });
    const frame = crane.frame(game.bench);
    try {
      frame.animate!(1);
      const beam = frame.scene.getObjectByName('Balance beam')!;
      for (const side of [-1, 1]) {
        const wire = frame.scene.getObjectByName((side < 0 ? 'Load' : 'Counterweight') + ' pan cable')!;
        expect(beam.localToWorld(new Vector3(side * 2.11, 0, 0)).distanceTo(
          wire.localToWorld(new Vector3(0, .5, 0)))).toBeLessThan(.00001);
      }
    } finally { dispose(frame.scene); }
  });
});
