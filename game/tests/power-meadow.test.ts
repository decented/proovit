import { expect, it } from 'vitest';
import { createPower } from '../src/worlds/valley/power';
import { meadow } from '../src/worlds/valley/power/meadow';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Outcome } from '../src/worlds/valley/contract';

it('keeps independent free planting, flower count, adaptive sharing and an unfinished visit', () => {
  let saved: unknown;
  const outcomes: Outcome[] = [];
  const open = () =>
    createPower({
      saved,
      gifts: {},
      challenge: () => ({ level: 2, help: false }),
      reduced: false,
      redraw() {},
      change(next, outcome) {
        saved = structuredClone(next);
        if (outcome) outcomes.push(outcome);
      },
    });
  let render = open();
  function tap(id?: string) {
    const frame = render();
    const target = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
    frame.animate?.(1);
    frame.animate?.(2);
    disposeScene(frame.scene);
    if (id) {
      expect(target, id).toBeDefined();
      target!.run();
    }
    return frame.message;
  }
  tap('hive');
  expect(tap()).toContain('Power the greenhouse');
  for (const id of ['solar', 'solar', 'send', 'hive', 'bed-0', 'bed-0', 'bed-0', 'bed-1', 'check-beds'])
    tap(id);
  expect(tap()).toContain('fuller bed');
  render = open();
  for (const id of ['hive', 'lift-0', 'bed-1', 'check-beds', 'colour', 'bed-1']) tap(id);
  expect(tap()).toContain('2 + 3 = 5');
  render = open();
  tap('hive');
  expect(tap()).toContain('Planting coral');
  tap('bee-order');
  expect(tap()).toContain('8 flowers');
  expect(tap()).toContain('2 + 3 = 5');
  expect(outcomes.filter((o) => o.skill === 'sharing').map((o) => o.result)).toEqual(['miss', 'supported']);
});
it('bounds damaged meadow data and accepts pre-meadow saves', () => {
  expect(meadow(undefined).beds).toEqual([[], []]);
  expect(meadow({ beds: [[1, 3, 9, -1], null], target: 77 })).toMatchObject({
    beds: [[1, 3], []],
    target: 2,
  });
});
