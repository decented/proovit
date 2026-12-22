import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { challenge, skillState } from '@core/session/practicalSkills';
import type { PlaceFrame } from '../src/worlds/valley/contract';
import { createMoon } from '../src/worlds/valley/moon';
import { roverPoints } from '../src/worlds/valley/moon/art';
import { restoreMoon } from '../src/worlds/valley/moon/model';

function routeMap(reduced: boolean) {
  let snapshot = restoreMoon(undefined),
    gifts = 0;
  const render = createMoon({
    saved: undefined,
    gifts: {},
    reduced,
    challenge: (skill) => challenge(skillState({}, skill, 1)),
    redraw() {},
    change(next, outcome) {
      snapshot = restoreMoon(next);
      gifts += outcome?.gifts ?? 0;
    },
  });
  let frame: PlaceFrame = render();
  const refresh = () => (frame = render());
  const all = () => [...frame.actions, ...(frame.tools ?? [])];
  const find = (id: string) => all().find((a) => a.id === id);
  function tap(id: string) {
    const target = find(id);
    expect(target, `${id} offered by ${frame.job}`).toBeDefined();
    target!.run();
    refresh();
  }
  tap('launch');
  if (!find('land-moon')) {
    frame.animate?.(100);
    refresh();
  }
  tap('land-moon');
  tap('rover');
  if (find('wheel')!.label === 'Route map') tap('wheel');
  function drive(site: 'base' | 'ridge' | 'crater') {
    tap(`site-${site}`);
    if (!reduced) {
      frame.animate!(1.6);
      refresh();
    }
  }
  return {
    tap,
    drive,
    refresh,
    frame: () => frame,
    action: (id: string) => find(id)!,
    aliases: () => all().filter((a) => a.hit),
    save: () => snapshot,
    gifts: () => gifts,
  };
}

for (const reduced of [false, true])
  describe(`parked rover collects the sample (${reduced ? 'reduced' : 'ordinary'} motion)`, () => {
    it('aliases only the marker under the parked, uncollected rover', () => {
      const p = routeMap(reduced);
      expect(p.aliases()).toEqual([]);
      for (const site of ['ridge', 'crater'] as const) {
        p.drive(site);
        const ids = p.frame().actions.map((a) => a.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(p.aliases().map((a) => a.id)).toEqual([`site-${site}`]);
        const a = p.action(`site-${site}`);
        const rover = a.hit!;
        expect(rover).not.toBe(a.object);
        expect(rover.parent).toBe(p.frame().scene);
        expect(a.object!.parent).toBe(p.frame().scene);
        expect(rover.visible).toBe(true);
        expect([rover.position.x, rover.position.z]).toEqual([...roverPoints[site]]);
        expect(new Box3().setFromObject(rover).isEmpty()).toBe(false);
      }
    });

    it('credits once, then drops the alias, including after returning', () => {
      const p = routeMap(reduced);
      p.drive('ridge');
      const collect = p.action('site-ridge');
      collect.run();
      collect.run();
      p.refresh();
      collect.run();
      expect(p.save().samples).toEqual(['ridge']);
      expect(p.gifts()).toBe(1);
      expect(p.aliases()).toEqual([]);
      p.drive('base');
      expect(p.aliases()).toEqual([]);
      p.drive('ridge');
      expect(p.aliases()).toEqual([]);
    });

    it('ignores a stale alias action after leaving the site', () => {
      const p = routeMap(reduced);
      p.drive('ridge');
      const stale = p.action('site-ridge');
      expect(stale.hit).toBeDefined();
      p.drive('crater');
      stale.run();
      expect(p.save().samples).toEqual([]);
      expect(p.gifts()).toBe(0);
    });

    it('has no alias while driving manually', () => {
      const p = routeMap(reduced);
      p.drive('ridge');
      p.tap('wheel');
      expect(p.aliases()).toEqual([]);
    });
  });

describe('moving rover', () => {
  it('has no alias and cannot credit until parked', () => {
    const p = routeMap(false);
    p.drive('ridge');
    const stale = p.action('site-ridge');
    p.tap('site-crater');
    expect(p.aliases()).toEqual([]);
    stale.run();
    p.action('site-ridge').run();
    p.action('site-crater').run();
    expect(p.save().samples).toEqual([]);
    expect(p.gifts()).toBe(0);
  });
});
