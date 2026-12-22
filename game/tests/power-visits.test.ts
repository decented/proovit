import { expect, it } from 'vitest';
import type { Skill, Level } from '../src/core/session/practicalSkills';
import type { Outcome } from '../src/worlds/valley/contract';
import { createPower } from '../src/worlds/valley/power';
import { check, flow, offer, type Grid } from '../src/worlds/valley/power/grid';
import { needs, visitGrid, visits, type Visits } from '../src/worlds/valley/power/visits';
import { disposeScene } from '../src/worlds/valley/stage';

it('lets the keeper choose, save, resume and repeat distinct power customer jobs', () => {
  // Start with an existing town delivery and sandbox save created before customer visits.
  let saved = {
    town: { round: 0, stored: 1, lit: 1, flowers: 1, deliveries: 1 },
    park: { stored: 5, reserve: 2, solar: 2 },
    complete: true,
    visits: undefined as Visits | undefined,
  };
  const outcomes: Outcome[] = [];
  let energy: Level = 1;
  const open = () =>
    createPower({
      saved,
      gifts: {},
      challenge: (skill: Skill) => ({
        level: skill === 'energy' ? energy : 2,
        help: false,
      }),
      reduced: false,
      redraw() {},
      change(value, outcome) {
        saved = structuredClone(value) as typeof saved;
        if (outcome) outcomes.push(outcome);
      },
    });
  let render = open();
  function tap(id?: string) {
    const frame = render();
    const target = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
    frame.animate?.(0.9);
    disposeScene(frame.scene);
    if (id) {
      expect(target, id).toBeDefined();
      target!.run();
    }
    return frame.message;
  }
  tap('visit-fair');
  expect(tap()).toContain('1 party at 3 each');
  tap('solar');
  tap('send');
  expect(tap()).toContain('short by 1');
  tap('visit-back');
  tap('visit-path');
  expect(tap()).toContain('3 groups at 2 each');
  expect(tap()).toContain('stored 3/6');
  for (let i = 0; i < 3; i++) tap('wind');
  tap('send');
  expect(tap()).toContain('solar path lantern');
  tap('visit-back');
  render = open();
  tap('visit-fair');
  expect(tap()).toContain('Making 2');
  tap('wind');
  tap('send');
  expect(tap()).toContain('celebration flag');
  expect(visits(saved.visits).served).toEqual({ fair: 1, path: 1 });
  tap('visit-back');
  expect(saved.town).toMatchObject({ stored: 1, flowers: 1, deliveries: 1 });
  expect(saved.park).toMatchObject({ stored: 5, reserve: 2, solar: 2 });
  energy = 2;
  tap('visit-fair');
  expect(tap()).toContain('2 parties at 3 each');
  render = open();
  expect(tap()).toContain('2 parties at 3 each');
  expect(visits(saved.visits).served).toEqual({ fair: 1, path: 1 });
  expect(outcomes).toEqual([
    { skill: 'energy', result: 'miss' },
    { skill: 'storage', result: 'success', jobs: 1, gifts: 1 },
    { skill: 'energy', result: 'supported', jobs: 1, gifts: 1 },
  ]);
});

it('has reachable fair and evening path jobs for each level and weather variation', () => {
  for (const need of needs)
    for (const level of [1, 2, 3] as const)
      for (const round of [0, 1]) {
        const grid = visitGrid(need, level, round);
        const possible = [];
        for (let solar = 0; solar <= 3; solar++)
          for (let wind = 0; wind <= 3; wind++)
            for (let fusion = 0; fusion <= 3; fusion++) {
              const candidate = { ...grid, solar, wind, fusion };
              if (!check(candidate)) possible.push(candidate);
            }
        expect(possible.length, JSON.stringify(grid)).toBeGreaterThan(0);
        expect(flow(possible[0]!).change).toBe(offer(grid).delta);
      }
});

it('names each battery and retains both charges across repeated mode changes and reloads', () => {
  let saved: { town: Grid; park: Grid; free: boolean; complete: boolean } | undefined;
  const outcomes: Outcome[] = [];
  let help = false;
  const open = () =>
    createPower({
      saved,
      gifts: {},
      challenge: () => ({ level: 1, help }),
      reduced: true,
      redraw() {},
      change(value, outcome) {
        saved = structuredClone(value) as typeof saved;
        if (outcome) outcomes.push(outcome);
      },
    });
  let render = open();
  function tap(id?: string, label?: string) {
    const frame = render();
    const target = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
    disposeScene(frame.scene);
    if (id) {
      expect(target, id).toBeDefined();
      if (label) expect(target!.label).toBe(label);
      target!.run();
    }
    return frame.message;
  }
  expect(tap()).toContain('One switch cycles');
  for (let i = 0; i < 4; i++) {
    tap('solar', 'Solar bank ' + i + ' × 2');
    expect(saved!.town.solar).toBe((i + 1) % 4);
    if (i === 2) expect(tap()).toContain('Next tap turns all off.');
    if (i === 3) expect(tap()).toContain('All panels off.');
  }
  for (const id of ['solar', 'solar', 'send']) tap(id);
  const arrival = render();
  expect(arrival.walkTo).toBeDefined();
  expect(arrival.scene.getObjectByName('village-lantern-0')).toMatchObject({
    material: { emissive: { r: 1 } },
  });
  expect(arrival.scene.getObjectByName('village-lantern-1')).toMatchObject({
    material: { emissive: { r: 0 } },
  });
  disposeScene(arrival.scene);
  expect(tap()).toContain('Village stored 1/6 (5 free). Park keeps 0/6.');
  const completedOrder = structuredClone(saved!.town);
  tap('mode', 'Free play');
  expect(tap()).toContain('Park stored 0/6 (6 free). Village keeps 1/6.');
  expect(saved!.town).toEqual(completedOrder);

  for (const id of ['solar', 'solar', 'solar', 'send']) tap(id);
  const chargedPark = structuredClone(saved!.park);
  expect(tap()).toContain('Park stored 3/6 (3 free). Village keeps 1/6.');
  tap('mode', 'Village orders');
  expect(tap()).toContain('Village stored 1/6 (5 free). Park keeps 3/6.');
  expect(saved!.town).toEqual(completedOrder);

  tap('mode', 'Free play');
  render = open();
  const restored = render();
  expect(restored.walkTo).toBeUndefined();
  expect(restored.scene.getObjectByName('village-lantern-0')).toMatchObject({
    material: { emissive: { r: 1 } },
  });
  disposeScene(restored.scene);
  expect(tap()).toContain('Park stored 3/6 (3 free). Village keeps 1/6.');
  tap('mode', 'Village orders');
  expect(saved!.park).toEqual(chargedPark);
  expect(saved!.town).toEqual(completedOrder);
  expect(saved!.complete).toBe(true);
  expect(outcomes).toEqual([{ jobs: 1, gifts: 1, skill: 'storage', result: 'success' }]);

  tap('next');
  tap('mode', 'Free play');
  help = true;
  tap('mode', 'Village orders');
  expect(saved!.town.guided).toBe(true);
  expect(saved!.town.stored).toBe(1);
  expect(saved!.park).toEqual(chargedPark);
});

it('explains a hypothetical draw when night falls without spending stored energy on failure', () => {
  let saved: { park: Grid } | undefined;
  const render = createPower({
    saved: undefined,
    gifts: {},
    challenge: () => ({ level: 1, help: false }),
    reduced: true,
    redraw() {},
    change(value) {
      saved = structuredClone(value) as typeof saved;
    },
  });
  for (const id of ['mode', 'solar', 'solar', 'send', 'weather', 'send']) {
    const frame = render();
    const target = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
    if (id === 'send' && saved!.park.weather === 1) expect(frame.message).toContain('Panels make 0');
    disposeScene(frame.scene);
    target!.run();
  }
  const night = render();
  expect(night.message).toContain('Even with 1 stored, still short by 2.');
  expect(night.message).toContain('No charge used.');
  expect(saved!.park.stored).toBe(1);
  disposeScene(night.scene);
});

it('offers a reasoning prompt before a worked example and keeps the result supported', () => {
  const outcomes: Outcome[] = [];
  const render = createPower({
    saved: undefined, gifts: {}, reduced: true, challenge: () => ({level:1,help:false}), redraw() {},
    change(_, outcome) { if(outcome) outcomes.push(outcome); },
  });
  function doAction(id: string) {
    const frame = render();
    const button = [...frame.actions,...(frame.tools ?? [])].find(a => a.id === id)!;
    button.run();
    disposeScene(frame.scene);
    return frame;
  }
  expect(doAction('hint').message).not.toContain('Two panels');
  const next = doAction('hint');
  expect(next.message).toContain('Count in twos');
  expect(next.message).not.toContain('Two panels');
  expect(next.tools?.find(a=>a.id==='hint')?.label).toBe('Show me');
  expect(doAction('solar').message).toContain('Two panels');
  doAction('solar');
  doAction('send');
  expect(outcomes.at(-1)?.result).toBe('supported');
});

it('keeps a single working pump in the landscape across every suggestion page', () => {
  const render = createPower({
    saved: {}, gifts: {}, challenge: () => ({ level: 1, help: false }),
    reduced: true, redraw() {}, change() {},
  });
  for (const id of ['today', 'swap', 'swap', 'swap', 'today', 'PO04']) {
    const frame = render();
    const pumps = frame.actions.filter(a => a.id === 'PO04');
    expect(pumps).toHaveLength(1);
    expect(pumps[0]!.object).toBeDefined();
    const next = [...frame.actions, ...(frame.tools ?? [])].find(a => a.id === id);
    disposeScene(frame.scene);
    next!.run();
  }
  const frame = render();
  expect(frame.actions.some(a => a.id === 'PO04-hour-9')).toBe(true);
  disposeScene(frame.scene);
});

it('puts page navigation ahead of the three jobs and restores the park controls on close', () => {
  const render = createPower({
    saved: {}, gifts: {}, challenge: () => ({ level: 1, help: false }),
    reduced: true, redraw() {}, change() {},
  });
  function controls() {
    const frame = render();
    disposeScene(frame.scene);
    return frame.tools!;
  }
  controls().find(a => a.id === 'today')!.run();
  for (const last of ['PO07', 'PO08', 'PO09', 'PO12']) {
    const page = controls();
    expect(page.slice(0, 2).map(a => a.id)).toEqual(['swap', 'today']);
    expect(page[4]!.id).toBe(last);
    if (last !== 'PO12') page[0]!.run();
    else page[1]!.run();
  }
  expect(controls().some(a => a.id === 'night-day')).toBe(true);
});
