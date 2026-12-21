// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  allocateVillage,
  arrange,
  arrangeVillageProject,
  completeVillageOrder,
  nextVillageOrder,
  supplies,
  unallocated,
  villageOrder,
  villagePattern,
  villageProject,
  villageProjectFeedback,
  villageState,
  villageView,
  type Site,
  type Village,
} from '@core/session/village';
import { newWorkshop } from '@core/session/factory';
import { freshRailway } from '@core/session/railway';
import { square } from '@app/adventures/village';
import type { JourneySession } from '@app/adventures/session';

vi.mock('../src/worlds/countryside/land', () => ({ openLand: () => { throw new Error('No WebGL'); } }));

function give(v: Village, site: Site, target: number, amount: number) {
  for (let n = 0; n < amount; n++) v = allocateVillage(v, site, target, 1);
  return v;
}
const inputs = supplies(null, newWorkshop(), { seeds: 8, parts: 8, produce: 8 });

describe('village orders', () => {
  it('shares seeds and apples using the real quantities, correcting unequal shares without losing stock', () => {
    for (const site of ['seeds', 'produce'] as const) {
      let v = villageState();
      const initial = villageProject(v, site);
      const order = villageOrder(site, initial);
      expect(villageProjectFeedback(site, initial)).toEqual({ kind: 'remaining' });
      expect(completeVillageOrder(v, site)).toBe(v);
      v = give(v, site, 0, order.each + 1);
      v = give(v, site, 1, order.each - 1);
      expect(unallocated(site, villageProject(v, site))).toBe(0);
      expect(allocateVillage(v, site, 0, 1)).toBe(v);
      expect(villageProjectFeedback(site, villageProject(v, site))).toEqual({
        kind: 'unequal',
        target: 0,
        other: 1,
      });
      expect(completeVillageOrder(v, site)).toBe(v);
      v = allocateVillage(v, site, 0, -1);
      v = allocateVillage(v, site, 1, 1);
      expect(villageProjectFeedback(site, villageProject(v, site))).toEqual({ kind: 'ready' });
      const done = completeVillageOrder(v, site);
      expect(villageView(done, inputs)[site]).toBe(2);
      expect(villagePattern(done)[site]).toBe(3);
      expect(villagePattern(villageState(nextVillageOrder(done, site)))[site]).toBe(3);
      expect(villageProject(done, site)).toMatchObject({ done: true, prepared: order.groups });
      expect(allocateVillage(done, site, 0, -1)).toBe(done);
      expect(completeVillageOrder(done, site)).toBe(done);
    }
  });

  it('makes complete toolkits, identifying oversized and incomplete groups', () => {
    const site = 'parts';
    let v = villageState();
    v = give(v, site, 0, 5);
    expect(villageProjectFeedback(site, villageProject(v, site))).toEqual({ kind: 'oversized', target: 0 });
    v = allocateVillage(v, site, 0, -1);
    v = give(v, site, 1, 3);
    v = give(v, site, 2, 1);
    expect(villageProjectFeedback(site, villageProject(v, site))).toEqual({ kind: 'unfinished', target: 1 });
    v = allocateVillage(v, site, 2, -1);
    v = allocateVillage(v, site, 1, 1);
    v = completeVillageOrder(v, site);
    expect(villageProject(v, site)).toMatchObject({
      done: true,
      allocation: [4, 4, 0],
      prepared: 2,
      display: 2,
    });
  });

  it('allows arranging at the visible cap and keeps the next order and earlier supply gifts', () => {
    let v = give(villageState(), 'parts', 0, 4);
    v = give(v, 'parts', 1, 4);
    v = completeVillageOrder(v, 'parts');
    const original = structuredClone(inputs);
    v = arrangeVillageProject(v, 'parts', 3);
    expect(villageView(v, inputs).parts).toBe(3);
    v = arrangeVillageProject(v, 'parts', 1);
    expect(villageView(v, inputs).parts).toBe(1);
    expect(arrangeVillageProject(v, 'parts', 4)).toBe(v);
    v = nextVillageOrder(v, 'parts');
    expect(villageOrder('parts', villageProject(v, 'parts'))).toMatchObject({ total: 9, each: 3 });
    expect(villageView(v, inputs).parts).toBe(1);
    v = arrange(v, 'seeds', 2);
    v = allocateVillage(v, 'parts', 2, 1);
    expect(villageState(JSON.parse(JSON.stringify(v)))).toEqual(v);
    v = arrangeVillageProject(v, 'parts');
    expect(villageView(v, inputs).parts).toBe(3);
    expect(inputs).toEqual(original);
  });

  it('normalises older and invalid saves and rejects impossible moves', () => {
    const old = arrange(villageState(), 'produce', 1);
    expect(villageState(old)).toEqual(old);
    expect(allocateVillage(old, 'produce', -1, 1)).toBe(old);
    expect(allocateVillage(old, 'produce', 0, -1)).toBe(old);
    expect(allocateVillage(old, 'produce', 2, 1)).toBe(old);
    expect(
      villageState({
        ...old,
        projects: { parts: { round: 0, done: false, allocation: [6, 6, 0], prepared: 0 } },
      }),
    ).toEqual(old);
  });
});

describe('village order interactions', () => {
  it('opens a plot, saves each move, fixes an unequal order and shows the new garden state', async () => {
    let saved = villageState();
    const session = {
      railway: () => ({ ...freshRailway(), delivered: { seeds: 5, produce: 0, parts: 0 } }),
      village: () => saved,
      workshop: newWorkshop,
      farm: null,
    } as unknown as JourneySession;
    const audio = { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() };
    const host = document.createElement('div');
    document.body.append(host);
    const save = (v: Village) => {
      saved = v;
    };
    let dispose = square(host, session, audio, true, vi.fn(), save);
    const click = (selector: string) => host.querySelector<HTMLButtonElement>(selector)!.click();
    const action = (id: string) => click(`[data-project-action="${id}"]`);
    const open = () => click('.vs-order-toggle');
    try {
      await vi.waitFor(() => expect(host.classList.contains('vs-simple')).toBe(true));
      click('[data-key="village.seeds"]');
      open();
      expect(host.querySelectorAll('.vs-stock-pieces .vs-token')).toHaveLength(6);
      for (let i = 0; i < 4; i++) action('give-0');
      for (let i = 0; i < 2; i++) action('give-1');
      action('submit');
      expect(host.querySelector('.vs-project-feedback')?.textContent).toContain('Bed 1 has more than Bed 2');
      dispose();
      host.replaceChildren();
      host.classList.remove('vs-simple');
      dispose = square(host, session, audio, true, vi.fn(), save);
      await vi.waitFor(() => expect(host.classList.contains('vs-simple')).toBe(true));
      click('[data-key="village.seeds"]');
      open();
      expect(host.querySelectorAll('.vs-allocation .vs-token')).toHaveLength(6);
      action('take-0');
      action('give-1');
      action('submit');
      expect(villageProject(saved, 'seeds').done).toBe(true);
      expect(host.querySelector('.vs-status')?.textContent).toContain('Two beds');
      expect(villageView(saved, inputs).seeds).toBe(2);
      action('view');
      click('[data-key="village.remove"]');
      expect(villageView(saved, inputs).seeds).toBe(1);
      open();
      action('next');
      expect(host.querySelector('.vs-order-prompt')?.textContent).toContain('12 bean seeds');
      expect(villageProject(saved, 'seeds').done).toBe(false);
    } finally {
      dispose();
      host.remove();
    }
  });
});
