import { describe, expect, it } from 'vitest';
import { Mesh, Vector3 } from 'three';
import { arrays } from '../src/worlds/valley/bay/glasshouse/arrays';
import type { Bench, Brief, Plan } from '../src/worlds/valley/bay/glasshouse/types';
import type { PlaceFrame } from '../src/worlds/valley/contract';

function brief(id: string) {
  return arrays[id]!;
}
function harness(job: Brief, initial?: Plan) {
  const bench: Bench = {
    plan: initial ?? job.initial(0, 1),
    round: 0,
    level: 1,
    direct: false,
    tested: false,
    complete: false,
    helped: false,
    use: 0,
    plays: 0,
    edit(patch) {
      bench.plan = { ...bench.plan, ...patch };
      bench.tested = false;
    },
    play(use) {
      bench.use = use;
      bench.plays++;
    },
  };
  function view<T>(read: (frame: PlaceFrame) => T) {
    const frame = job.frame(bench);
    try {
      return read(frame);
    } finally {
      frame.scene.traverse((obj) => {
        if (!(obj instanceof Mesh)) return;
        obj.geometry.dispose();
        for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) mat.dispose();
      });
    }
  }
  function take(id: string) {
    view((frame) => {
      const action = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
      expect(action, id).toBeDefined();
      expect(action!.disabled, id).toBeFalsy();
      action!.run();
    });
  }
  return { bench, take, view, check: () => job.check(bench.plan, bench.round, bench.level) };
}

describe('Glasshouse turning place', () => {
  it('distinguishes an equal-area strip from an apron with room to turn', () => {
    const pave = brief('BU07');
    expect(pave.check({ rows: 2, columns: 6, corner: 0 }, 0, 1)).toMatchObject({
      ok: false,
      skills: { area: true, fit: false },
    });
    expect(pave.check({ rows: 3, columns: 3, corner: 0 }, 0, 1)).toMatchObject({
      ok: false,
      skills: { area: false, fit: true },
    });
    expect(pave.check({ rows: 3, columns: 4, corner: 1 }, 0, 1).ok).toBe(true);
    expect(pave.check({ rows: 4, columns: 3, corner: 3 }, 0, 1).ok).toBe(true);
    expect(pave.check({ rows: 4, columns: 4, corner: 0 }, 1, 1).ok).toBe(true);
    expect(pave.check({ rows: 4, columns: 5, corner: 0 }, 0, 2).ok).toBe(true);
  });

  it('halts all four wheels on paving when a narrow apron runs out in either direction', () => {
    for (const corner of [0, 1, 2, 3]) {
      for (const rows of [2, 6]) {
        const game = harness(brief('BU07'), { rows, columns: 12 / rows, corner });
        game.bench.tested = true;
        game.view(frame => {
          frame.animate!(3.4);
          const cart = frame.scene.getObjectByName('Milo’s seedling trolley')!;
          const slabs = frame.scene.children.filter(o => o.name.startsWith('Slab row'));
          const wheels = cart.children.filter(o => o.name === 'Trolley wheel');
          expect(wheels).toHaveLength(4);
          for (const wheel of wheels) {
            const p = wheel.getWorldPosition(new Vector3());
            expect(slabs.some(s =>
              Math.abs(p.x - s.position.x) <= .37 && Math.abs(p.z - s.position.z) <= .37
            )).toBe(true);
          }
          const stopped = cart.position.clone();
          frame.animate!(12);
          expect(cart.position.equals(stopped)).toBe(true);
        });
      }
    }
  });

  it('lays physical rows and columns, compares another orientation and lets the child drive after a repair', () => {
    const game = harness(brief('BU07'));
    game.take('BU07-rows-2');
    game.take('BU07-columns-6');
    expect(game.check().ok).toBe(false);
    game.bench.tested = true;
    game.view((frame) => {
      expect(frame.scene.getObjectByName('Slab row 2 column 6')).toBeDefined();
      expect(frame.scene.getObjectByName('Slab row 3 column 1')).toBeUndefined();
    });
    game.take('BU07-rotate');
    expect(game.bench.plan).toMatchObject({ rows: 6, columns: 2 });
    game.bench.direct = true;
    game.take('BU07-rows-less');
    game.take('BU07-rows-less');
    game.take('BU07-columns-more');
    expect(game.check().ok).toBe(true);
    game.bench.complete = true;
    expect(game.view((frame) => frame.actions.map((a) => a.id))).toEqual(['BU07-drive', 'BU07-mosaic']);
    game.take('BU07-drive');
    game.view((frame) => {
      const trolley = frame.scene.getObjectByName('Milo’s seedling trolley')!;
      frame.animate!(0);
      const initial = trolley.position.clone();
      const wheels = trolley.children.filter(o => o.name === 'Trolley wheel');
      expect(wheels).toHaveLength(4);
      let last = trolley.quaternion.clone();
      let length = 0;
      const previous = initial.clone();
      for (let i = 1; i <= 198; i++) {
        frame.animate!(i / 60);
        expect(last.angleTo(trolley.quaternion)).toBeLessThan(.29);
        last = trolley.quaternion.clone();
        length += trolley.position.distanceTo(previous);
        previous.copy(trolley.position);
        for (const wheel of wheels) expect(wheel.position.y + trolley.position.y - .15).toBeCloseTo(.25);
      }
      for (const wheel of wheels) expect(-wheel.rotation.x * .15).toBeCloseTo(length, 2);
      frame.animate!(0.8);
      expect(trolley.position.distanceTo(initial)).toBeGreaterThan(0.5);
      frame.animate!(3.4);
      expect(trolley.position.distanceTo(initial)).toBeLessThan(0.001);
    });
    game.take('BU07-mosaic');
    expect(game.bench.use).toBe(2);
  });
});

describe('Gate hinges', () => {
  it('accepts sleeves in any order, preserves remainders and rejects a partial or an unaccounted hinge', () => {
    const hinges = brief('BU08');
    const start = hinges.initial(0, 1);
    expect(hinges.check({ ...start, s0: 4, s1: 4, s2: 4, s3: 2 }, 0, 1)).toMatchObject({
      ok: false,
      feedback: expect.stringContaining('2 empty'),
    });
    expect(hinges.check({ ...start, s0: 4, s2: 4, s4: 4, loose: 2 }, 0, 1).ok).toBe(true);
    expect(hinges.check({ ...start, s0: 4, s1: 4, s2: 4, loose: 1 }, 0, 1).ok).toBe(false);
    expect(hinges.check({ ...start, s0: 4, s1: 4, loose: 6 }, 0, 1).ok).toBe(false);
    expect(hinges.check({ ...start, s0: 3, s1: 3, s3: 3, loose: 2 }, 1, 1).ok).toBe(true);
  });

  it('shows the wrong fourth sleeve from a direct choice and allows unpacking its hinges into the tin', () => {
    const game = harness(brief('BU08'));
    game.bench.direct = true;
    for (let i = 0; i < 4; i++) game.take('BU08-sleeves-more');
    expect(game.bench.plan).toMatchObject({ s0: 4, s1: 4, s2: 4, s3: 2, s4: 0 });
    expect(game.check().ok).toBe(false);
    game.bench.direct = false;
    for (let i = 0; i < 2; i++) {
      game.take('BU08-unpack-3');
      game.take('BU08-spare');
    }
    expect(game.check().ok).toBe(true);
    game.bench.complete = true;
    game.take('BU08-open');
    game.view((frame) => {
      const trolley = frame.scene.getObjectByName('Milo’s seedling trolley')!;
      expect(frame.scene.getObjectByName('Completed gate 3')).toBeDefined();
      frame.animate!(0);
      const start = trolley.position.clone();
      frame.animate!(1.2);
      expect(trolley.position.z).toBe(start.z);
      frame.animate!(3);
      for (const wheel of trolley.children.filter(o => o.name === 'Trolley wheel'))
        expect(wheel.rotation.x * .15).toBeCloseTo(trolley.position.z - start.z);
      expect(trolley.position.distanceTo(start)).toBeGreaterThan(2);
      expect(frame.actions.map((a) => a.id)).toEqual(['BU08-open', 'BU08-sign']);
    });
    game.take('BU08-sign');
    expect(game.bench.plays).toBe(2);
  });
});

describe('Glasshouse frames', () => {
  it('checks equal shares regardless of mullion layout and rejects an unequal allocation', () => {
    const panes = brief('BU09');
    expect(panes.check({ f0: 5, f1: 4, f2: 3, layout: 0 }, 0, 1)).toMatchObject({
      ok: false,
      feedback: expect.stringContaining('overhang'),
    });
    expect(panes.check({ f0: 4, f1: 4, f2: 4, layout: 0 }, 0, 1).ok).toBe(true);
    expect(panes.check({ f0: 4, f1: 4, f2: 4, layout: 1 }, 0, 1).ok).toBe(true);
    expect(panes.check({ f0: 3, f1: 3, f2: 3, layout: 1 }, 1, 1).ok).toBe(true);
    expect(panes.check({ f0: 6, f1: 6, f2: 6, layout: 1 }, 0, 2).ok).toBe(true);
  });

  it('reallocates visible panes without destroying the work and lets the keeper use both finished features', () => {
    const game = harness(brief('BU09'));
    for (const [frame, n] of [5, 4, 3].entries()) {
      for (let i = 0; i < n; i++) game.take(`BU09-add-${frame}`);
    }
    expect(game.check().ok).toBe(false);
    game.bench.tested = true;
    game.view((frame) => {
      expect(frame.scene.getObjectByName('Frame 1 overhanging pane 1')).toBeDefined();
      expect(frame.scene.getObjectByName('Frame 3 pane 4')).toBeUndefined();
    });
    game.take('BU09-remove-0');
    game.take('BU09-add-2');
    game.take('BU09-layout');
    expect(game.bench.plan).toMatchObject({ f0: 4, f1: 4, f2: 4, layout: 1 });
    expect(game.check().ok).toBe(true);
    game.bench.complete = true;
    game.take('BU09-light');
    game.view((frame) => {
      const glasshouse = frame.scene.getObjectByName('Glazing frame 1')!;
      expect(glasshouse).toBeDefined();
      const pane = frame.scene.getObjectByName('Frame 1 pane 1')!;
      expect(pane.getWorldPosition(new Vector3()).y).toBeGreaterThan(0.1);
      expect(frame.actions.map((a) => a.id)).toEqual(['BU09-light', 'BU09-colour']);
    });
    game.take('BU09-colour');
    expect(game.bench.use).toBe(2);
    const direct = harness(brief('BU09'));
    direct.bench.direct = true;
    for (let i = 0; i < 4; i++) direct.take('BU09-share-more');
    expect(direct.check().ok).toBe(true);
  });
});
