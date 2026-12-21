// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  festivalLine, festivalMismatch, festivalPattern, festivalState, finishFestival, nextFestival,
  placeFestivalFlag, villageBunting, villageState, type Village,
} from '@core/session/village';
import { newWorkshop } from '@core/session/factory';
import { freshRailway } from '@core/session/railway';
import { square } from '@app/adventures/village';
import type { JourneySession } from '@app/adventures/session';

vi.mock('../src/worlds/countryside/land', () => ({ openLand: () => { throw new Error('No WebGL'); } }));

describe('festival bunting', () => {
  it('preserves the examples, supports correction, and saves the finished decoration', () => {
    let v = villageState();
    expect(villageBunting(v)).toEqual(Array(12).fill(null));
    expect(placeFestivalFlag(v, 0, 'blue', false)).toBe(v);
    v = placeFestivalFlag(v, 4, 'gold', false);
    expect(festivalMismatch(v)).toBe(4);
    expect(finishFestival(v)).toBe(v);
    const { fixed, expected } = festivalPattern(0);
    expected.forEach((flag, n) => {
      if (n >= fixed) v = placeFestivalFlag(v, n, flag, false);
    });
    expect(festivalMismatch(v)).toBe(-1);
    expect(festivalLine(v)).toEqual(expected);
    v = finishFestival(v);
    expect(villageBunting(v)).toEqual(expected);
    expect(festivalState(v).done).toBe(true);
    expect(placeFestivalFlag(v, 4, null, false)).toBe(v);
    v = placeFestivalFlag(v, 0, 'gold', true);
    v = placeFestivalFlag(v, 1, null, true);
    v = nextFestival(v);
    expect(festivalPattern(festivalState(v).round).unit).toEqual(['blue', 'blue', 'gold']);
    expect(villageBunting(v).slice(0, 2)).toEqual(['gold', null]);
    expect(villageState(JSON.parse(JSON.stringify(v)))).toEqual(v);
  });

  it('lets a player correct a wrong flag, hang the pattern and change the design after re-entry', async () => {
    let saved = villageState();
    const session = {
      railway: freshRailway,
      village: () => saved,
      workshop: newWorkshop,
      farm: null,
    } as unknown as JourneySession;
    const audio = { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() };
    const host = document.createElement('div');
    document.body.append(host);
    const save = (v: Village) => { saved = v; };
    let dispose = square(host, session, audio, true, vi.fn(), save);
    const click = (selector: string) => host.querySelector<HTMLButtonElement>(selector)!.click();
    const action = (id: string) => click(`[data-festival-action="${id}"]`);
    try {
      await vi.waitFor(() => expect(host.classList.contains('vs-simple')).toBe(true));
      click('[data-key="village.festival"]');
      action('colour-gold');
      action('check');
      expect(host.querySelector('.vs-project-feedback:not([hidden])')?.textContent).toContain('hooks 5 and 1');
      expect(host.querySelector('[data-festival-action="hook-4"]')?.getAttribute('aria-pressed')).toBe('true');
      for (let i = 0; i < 4; i++) {
        action('colour-red');
        action('colour-blue');
      }
      action('check');
      expect(festivalState(saved).done).toBe(true);
      action('view');
      expect(host.querySelector('.vs-festival')?.hasAttribute('hidden')).toBe(true);
      dispose();
      host.replaceChildren();
      host.classList.remove('vs-simple');
      dispose = square(host, session, audio, true, vi.fn(), save);
      await vi.waitFor(() => expect(host.classList.contains('vs-simple')).toBe(true));
      click('[data-key="village.festival"]');
      action('design');
      action('colour-gold');
      expect(villageBunting(saved)[0]).toBe('gold');
      action('remove');
      expect(villageBunting(saved)[0]).toBeNull();
    } finally {
      dispose();
      host.remove();
    }
  });
});
