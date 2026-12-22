import { Box3, Vector3, type Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { challenge, skillState } from '@core/session/practicalSkills';
import type { PlaceFrame } from '../src/worlds/valley/contract';
import { createMoon } from '../src/worlds/valley/moon';
import { newEnergy, restoreMoon, type MoonSave } from '../src/worlds/valley/moon/model';

function play(saved: unknown, gifts = 1) {
  let snapshot = restoreMoon(saved);
  const render = createMoon({
    saved,
    gifts: { 'power-planet': gifts },
    reduced: true,
    challenge: (skill) => challenge(skillState({}, skill, 1)),
    redraw() {},
    change(next) {
      snapshot = restoreMoon(next);
    },
  });
  let frame: PlaceFrame = render();
  const all = () => [...frame.actions, ...(frame.tools ?? [])];
  function tap(id: string) {
    const target = all().find((a) => a.id === id);
    expect(target, `${id} offered by ${frame.job}: ${all().map((a) => a.id).join()}`).toBeDefined();
    target!.run();
    frame = render();
  }
  tap('launch');
  tap('land-moon');
  return { tap, all, frame: () => frame, save: () => snapshot, render: () => (frame = render()) };
}

const free = (): MoonSave => {
  const s = restoreMoon(undefined);
  return { ...s, visits: { ...s.visits, energy: 1 } };
};
const planned = (): MoonSave => ({ ...restoreMoon(undefined), energy: { ...newEnergy(1, 0), panels: 1 } });

function annex(frame: PlaceFrame) {
  const offered = [...frame.actions, ...(frame.tools ?? [])];
  expect(new Set(offered.map((a) => a.id)).size, 'unique ids').toBe(offered.length);
  const hits = frame.actions.filter((a) => a.id === 'MO12');
  expect(hits).toHaveLength(1);
  return hits[0]!;
}
const bounds = (o: Object3D) => new Box3().setFromObject(o, true);

describe('light annex landmark in the Power workshop', () => {
  for (const [name, saved] of [
    ['energy', planned],
    ['energy-free', free],
  ] as const) {
    it(`${name}: is a physical, clear, pinned landmark`, () => {
      const p = play(saved());
      p.tap('energy');
      const frame = p.frame(),
        a = annex(frame);
      expect(a.label).toBe('Go to annex');
      expect(a.pin).toBe(true);
      expect(a.instant).not.toBe(true);
      // The pin goes under the building, clear of the lamp and the demand lamps.
      expect(a.pinBelow).toBe(true);
      frame.scene.updateMatrixWorld(true);
      expect(frame.scene.getObjectByName('Light annex')).toBe(a.object);
      expect(a.object!.getObjectByName('Annex lamp')).toBeDefined();
      expect(a.object!.getObjectsByProperty('name', 'Annex pot')).toHaveLength(3);
      const box = bounds(a.object!),
        centre = box.getCenter(new Vector3());
      expect(centre.x).toBeCloseTo(0, 1);
      expect(centre.z).toBeCloseTo(3.48, 1);
      expect(box.max.z).toBeLessThanOrEqual(4.1);
      for (const other of frame.actions)
        if (other !== a && other.object)
          expect(box.intersectsBox(bounds(other.object)), other.id).toBe(false);
      expect(box.containsPoint(new Vector3(frame.keeperAt![0], 0.2, frame.keeperAt![1]))).toBe(false);
      expect(frame.focus).toEqual([0, 0, 11.5, 8.2]);
    });

    it(`${name}: opens MO12, returns to Moon Base and resumes the workshop`, () => {
      const p = play(saved());
      p.tap('energy');
      const before = structuredClone(p.save());
      const stale = annex(p.frame());
      p.tap('MO12');
      expect(p.frame().actions.some((a) => a.id.startsWith('panel-') || a.id === 'toggle-lamps')).toBe(false);
      const back = p.all().find((a) => a.label === 'Back to Moon Base')!;
      expect(back, p.all().map((a) => a.label).join()).toBeDefined();
      p.tap(back.id);
      expect(p.frame().actions.some((a) => a.id === 'energy')).toBe(true);
      // A handler held from the old workshop frame must not reopen the job.
      stale.run();
      p.render();
      expect(p.frame().actions.some((a) => a.id === 'energy')).toBe(true);
      // Opening starts MO12's usual draft; nothing else in the save moves.
      const after = p.save();
      expect({ ...after, works: undefined }).toEqual({ ...before, works: undefined });
      expect(after.works).toHaveProperty('drafts.MO12');
      p.tap('energy');
      expect(annex(p.frame()).label).toBe('Resume annex lights');
      p.tap('MO12');
      expect(p.save()).toEqual(after);
    });

    it(`${name}: leaves the workshop controls and the job pages working`, () => {
      const p = play(saved());
      p.tap('today');
      p.tap('swap');
      p.tap('swap');
      p.tap('swap');
      expect(p.all().some((a) => a.id === 'MO12')).toBe(true);
      p.tap('energy');
      if (name === 'energy') {
        p.tap('panel-2');
        expect(p.save().energy!.panels).toBe(3);
      } else {
        p.tap('toggle-lamps');
        p.tap('backup-cell');
        expect(p.save().backup).toBe(true);
      }
      expect(annex(p.frame())).toBeDefined();
      expect(p.save().works).toHaveProperty('page', 3);
    });
  }

  it('keeps the lamp lit once MO12 has been finished', () => {
    const p = play(free());
    const lamp = () => {
      const mesh = annex(p.frame()).object!.getObjectByName('Annex lamp') as Mesh;
      return (mesh.material as MeshStandardMaterial).color.getHex();
    };
    p.tap('energy');
    const dark = lamp();
    for (const id of ['MO12', 'MO12-panel-2', 'MO12-bank', 'works-test', 'works-back']) p.tap(id);
    expect(p.save().works).toHaveProperty('finished.MO12.plan.panels', 2);
    const kept = structuredClone(p.save().works);
    p.tap('energy');
    expect(annex(p.frame()).label).toBe('Use annex lights');
    expect(lamp()).not.toBe(dark);
    // Using it again shows the finished work and leaves it as it was.
    p.tap('MO12');
    expect(p.all().some((a) => a.id === 'MO12-drive-scout')).toBe(true);
    expect(p.save().works).toEqual(kept);
  });
});
