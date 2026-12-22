import { expect, it } from 'vitest';
import { restoreDay, operate } from '../src/worlds/valley/power/promise';
it('stores a shared sunny surplus once, then spends it on two rides and the walk after reload', () => {
  const day = restoreDay();
  const [full] = operate(day, 'fountain');
  expect(full).toMatchObject({ stored: 6, phase: 'dusk', fountain: true });
  expect(operate(full, 'fountain')[0]).toBe(full);
  expect(operate(full, 'export')[0]).toBe(full);
  const [first] = operate(restoreDay(JSON.parse(JSON.stringify(full))), 'ride');
  const [second] = operate(first, 'ride');
  const [home] = operate(second, 'walk');
  expect([first.stored, second.stored, home.stored]).toEqual([4, 2, 0]);
  expect(home.walkway).toBe(true);
  expect(operate(home, 'ride')[0]).toBe(home);
  const [extra] = operate(home, 'export');
  expect(extra).toMatchObject({ stored: 2, exportLeft: 0 });
  expect(operate(extra, 'export')[0]).toBe(extra);
  const [cloudy] = operate(extra, 'next');
  expect(operate(cloudy, 'sun')[0].stored).toBe(4);
});
it('never pays a partial ride or duplicates an export when nearly full', () => {
  const [day] = operate(restoreDay({ stored: 5 }), 'export');
  expect(day).toMatchObject({ stored: 6, exportLeft: 1 });
  const short = restoreDay({ phase: 'dusk', stored: 1 });
  expect(operate(short, 'ride')[0]).toBe(short);
  expect(operate(short, 'walk')[0]).toBe(short);
});

import { learningVisits, play, otherProfile } from './fixtures/learningVisits';
import { createPower } from '../src/worlds/valley/power';
import type { Projects } from '../src/worlds/valley/power/parkProjects';

it('links one real forecast to the fair, restores dusk and never mints charge from a replay', async () => {
  const { visit, store } = await learningVisits();
  try {
    let session = await visit();
    let park = play(session, 'power-planet', createPower);
    const saved = () => park.data() as Projects;
    const taps = async (...ids: string[]) => {
      for (const id of ids) await park.tap(id);
    };
    await taps('PO07', 'PO07-charge', 'PO07-charge', 'PO07-charge', 'works-test');
    expect(saved().shared?.stored).toBe(4);
    await taps('PO07-uncharge', 'PO07-fountain', 'works-test', 'PO07-jets', 'works-back');
    expect(saved().shared?.stored).toBe(4);
    await taps('linked-park', 'apply-promise');
    expect(saved().shared).toMatchObject({ stored: 6, phase: 'dusk', fountain: true });
    session = await visit();
    park = play(session, 'power-planet', createPower);
    await taps(
      'PO07',
      'PO07-flags',
      'works-back',
      'today',
      'swap',
      'PO08',
      'PO08-hold-2',
      'PO08-ticket-2',
      'works-test',
      'works-back',
      'linked-park',
      'apply-promise',
    );
    expect(saved().shared).toMatchObject({ stored: 0, phase: 'home', rides: 2, walkway: true });
    await taps('promise-ride');
    expect(saved().shared?.stored).toBe(0);
    expect(session.project('power-planet').jobs).toBe(2);
    expect((await visit(otherProfile)).project('power-planet').jobs).toBe(0);
  } finally {
    store.close();
  }
});

it('only starts the linked wheel on a funded change, including after re-entry and restore', () => {
  let saved: Projects = { shared: restoreDay({phase: 'dusk', rides: 1, stored: 2}) };
  const open = () => createPower({
    saved, gifts: {}, challenge: () => ({level: 1, help: false}),
    change: value => { saved = structuredClone(value) as Projects; }, redraw() {}, reduced: false,
  });
  let render = open();
  const tap = (id: string) => {
    const frame = render();
    const command = [...frame.actions, ...(frame.tools ?? [])].find(a => a.id === id)!;
    command.run();
  };
  const rotation = () => {
    const frame = render();
    const wheel = frame.scene.getObjectByName('promise-wheel')!;
    frame.animate!(0);
    frame.animate!(2);
    return wheel.rotation.z;
  };
  tap('night-day');
  expect(rotation()).toBe(0);
  tap('promise-ride');
  expect(rotation()).toBeLessThan(-1);
  expect(saved.shared).toMatchObject({stored: 0, rides: 2});
  tap('promise-ride');
  expect(rotation()).toBe(0);
  expect(saved.shared).toMatchObject({stored: 0, rides: 2});
  tap('promise-back');
  tap('night-day');
  expect(rotation()).toBe(0);
  render = open();
  tap('night-day');
  expect(rotation()).toBe(0);
});
