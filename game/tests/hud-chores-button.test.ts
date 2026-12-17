/**
 * HUD chores button — the care board's second door, beside the day-phase
 * chip. Hidden until the shell says the board is
 * legitimate (morning + chores unlocked), a real button when shown, and it
 * stands down with the rest of the HUD during an in-world chore.
 *
 * @vitest-environment jsdom
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createHud } from '@ui/hud';
import type { AudioPromptService } from '@core/ports';

function fakeAudio(): AudioPromptService {
  return {
    speak: () => Promise.resolve(),
    speakText: () => Promise.resolve(),
    cancel: () => undefined,
    attachHoldToHear: (el: HTMLElement, key: string) => {
      el.setAttribute('data-hold-to-hear', key);
    },
  } as AudioPromptService;
}

function makeHud(onChoresPress?: () => void) {
  return createHud({
    audio: fakeAudio(),
    formatMoney: (minor) => `£${(minor / 100).toFixed(2)}`,
    onPause: () => undefined,
    ...(onChoresPress ? { onChoresPress } : {}),
  });
}

describe('HUD chores button', () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it('is absent when the shell wires no handler', () => {
    const hud = makeHud();
    document.body.appendChild(hud.el);
    expect(hud.el.querySelector('.la-hud__chores')).toBeNull();
  });

  it('starts hidden and appears only when the shell shows it', () => {
    const hud = makeHud(() => undefined);
    document.body.appendChild(hud.el);
    const btn = hud.el.querySelector<HTMLButtonElement>('.la-hud__chores');
    expect(btn).not.toBeNull();
    expect(btn!.hidden).toBe(true);
    hud.setChoresVisible(true);
    expect(btn!.hidden).toBe(false);
    hud.setChoresVisible(false);
    expect(btn!.hidden).toBe(true);
  });

  it('presses through to the handler', () => {
    const onChoresPress = vi.fn();
    const hud = makeHud(onChoresPress);
    document.body.appendChild(hud.el);
    hud.setChoresVisible(true);
    hud.el.querySelector<HTMLButtonElement>('.la-hud__chores')!.click();
    expect(onChoresPress).toHaveBeenCalledOnce();
  });

  it('sits in the top-centre cluster with the day-phase chip', () => {
    const hud = makeHud(() => undefined);
    document.body.appendChild(hud.el);
    const centre = hud.el.querySelector('.la-hud__centre');
    expect(centre).not.toBeNull();
    expect(centre!.querySelector('.la-hud__phase')).not.toBeNull();
    expect(centre!.querySelector('.la-hud__chores')).not.toBeNull();
  });

  it('is a labelled button with hold-to-hear', () => {
    const hud = makeHud(() => undefined);
    document.body.appendChild(hud.el);
    const btn = hud.el.querySelector<HTMLButtonElement>('.la-hud__chores')!;
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.textContent).toContain('Today');
    expect(btn.getAttribute('data-hold-to-hear')).toBe('hud.chores');
  });
});
