import { expect, it } from 'vitest';
import { Group } from 'three';
import { blankWorks, restoreWorks, workshop } from '../src/worlds/valley/bay/glasshouse/workshop';
import type { Brief } from '../src/worlds/valley/bay/glasshouse/types';

const plan = { rows: 3, cols: 2 };
const bed: Brief = {
  title: 'Plant a bed',
  skill: 'area',
  initial: () => plan,
  hint: () => '',
  check: p => ({ ok: p.rows === 3 && p.cols === 2, feedback: '', skills: { area: true } }),
  frame: b => ({
    scene: new Group(), animate() {}, message: String(b.supplies?.picked ?? 0),
    actions: [{ id: 'pick', label: 'Pick', run: () => b.play(2, { picked: (b.supplies?.picked ?? 0) + 1 }) }],
  }),
};
const briefs = { MO04: bed };
const original = { round: 0, level: 1, use: 1, plays: 1, plan };
const restore = (build: object) => restoreWorks({ ...blankWorks(), finished: { MO04: build } }, briefs);
it('keeps optional inventory separate from a legacy solution, score and keeper', () => {
  const initial = restore(original);
  const work = workshop({
    saved: undefined, gifts: {}, challenge: () => ({ level: 1, help: false }),
    change() {}, redraw() {}, reduced: true,
  }, briefs, initial, (_save, evidence) => expect(evidence).toBeUndefined());
  work.open('MO04');
  const first = work.render(() => {})!.actions.find(a => a.id === 'pick')!;
  first.run();
  const moving = work.render(() => {})!;
  expect(moving.animate).toBeDefined();
  moving.actions.find(a => a.id === 'pick')!.run();
  first.run();
  work.render(() => {});
  work.open('MO04');
  const restored = work.render(() => {})!;
  expect(restored.message).toBe('2');
  expect(restored.animate).toBeUndefined();
  const next = restoreWorks(JSON.parse(JSON.stringify(work.state)), briefs);
  expect(next.finished.MO04).toEqual({ ...original, use: 2, plays: 3, supplies: { picked: 2 } });
  expect(initial.finished.MO04).toEqual(original);
  expect(restore(original).finished.MO04).toEqual(original);
});
it.each([{ picked: -1 }, { picked: 1441 }, { picked: .5 }, { picked: '3' }, [], null])(
  'drops broken inventory without losing the original solution (%j)', supplies => {
    expect(restore({ ...original, supplies }).finished.MO04).toEqual(original);
  },
);
