/**
 * The evening's screen wash and the HUD's "Evening" label (N-78). The wash
 * follows the same level as the light and sits only on the canvas; the label
 * says "Evening" once the sun starts to set and never carries a number.
 *
 * @vitest-environment jsdom
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { feel } from '@tuning/index';
import { createEveningWash, washAmounts } from '@ui/eveningWash';
import { createHud } from '@ui/hud';
import type { AudioPromptService } from '@core/ports';

describe('washAmounts', () => {
  it('is nothing by day, builds to the full sunset, then gives way to night', () => {
    const split = feel.evening.sunsetGlowShare;
    expect(washAmounts(0)).toEqual({ sunset: 0, night: 0 });
    expect(washAmounts(split / 2).sunset).toBeCloseTo(0.5);
    expect(washAmounts(split)).toEqual({ sunset: 1, night: 0 });
    const dusk = washAmounts((split + 1) / 2);
    expect(dusk.sunset).toBeCloseTo(0.5);
    expect(dusk.night).toBeCloseTo(0.5);
    expect(washAmounts(1)).toEqual({ sunset: 0, night: 1 });
  });

  it('is still plainly a sunset at 80% of the sunset', () => {
    const a = washAmounts(0.8);
    expect(a.sunset).toBeGreaterThan(0.6);
  });

  it('holds inside 0..1 for any level', () => {
    expect(washAmounts(-3)).toEqual({ sunset: 0, night: 0 });
    expect(washAmounts(9)).toEqual({ sunset: 0, night: 1 });
    expect(washAmounts(Number.NaN)).toEqual({ sunset: 0, night: 0 });
  });
});

describe('the wash element', () => {
  it('never takes a tap, is hidden from assistive tech, and is off by day', () => {
    const wash = createEveningWash();
    expect(wash.el.style.pointerEvents).toBe('none');
    expect(wash.el.getAttribute('aria-hidden')).toBe('true');
    wash.setLevel(0, false);
    expect(wash.el.style.display).toBe('none');
    wash.setLevel(0.4, false);
    expect(wash.el.style.display).toBe('');
    wash.destroy();
  });

  it('steps without a fade under less motion, and fades otherwise', () => {
    const wash = createEveningWash();
    const sunset = wash.el.querySelector<HTMLElement>('.la-evening-wash__sunset')!;
    wash.setLevel(0.5, true);
    expect(sunset.style.transition).toBe('none');
    wash.setLevel(0.6, false);
    expect(sunset.style.transition).toContain('opacity');
  });
});

describe('the HUD phase pill in the evening', () => {
  beforeEach(() => document.body.replaceChildren());
  const audio = {
    speak: () => Promise.resolve(),
    speakText: () => Promise.resolve(),
    cancel: () => undefined,
    attachHoldToHear: () => undefined,
  } as unknown as AudioPromptService;
  const pill = (hud: ReturnType<typeof createHud>) => hud.el.querySelector('.la-hud__phase')!.textContent ?? '';

  it('says Evening during the sunset and at night, and a re-sent day phase never takes it back', () => {
    const hud = createHud({ audio, formatMoney: (m) => `£${m}`, onPause: () => undefined });
    hud.setDayPhase('morning');
    expect(pill(hud)).toBe('Morning');
    hud.setEvening('sunset');
    expect(pill(hud)).toBe('Evening');
    hud.setDayPhase('morning');
    expect(pill(hud)).toBe('Evening');
    hud.setEvening('night');
    expect(pill(hud)).toBe('Evening');
    expect(pill(hud)).not.toMatch(/\d/);
    hud.setEvening('day');
    expect(pill(hud)).toBe('Morning');
  });
});
