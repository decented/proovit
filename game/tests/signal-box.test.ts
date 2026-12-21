/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openSignalBox } from '@app/adventures/signalBox';
import { fitSignal, signalPlan, signalPieces, wiredMinutes, type SignalPiece } from '@core/session/signalBox';
import { routeMinutes, stops } from '@core/session/railway';

const audio = {
  speak: vi.fn(async () => {}),
  speakText: vi.fn(async () => {}),
  cancel: vi.fn(),
  attachHoldToHear: vi.fn(),
};
const complete = vi.fn();
beforeEach(() => {
  // jsdom does not implement modal dialog lifecycle. Browser focus trapping is native.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  document.body.replaceChildren();
  complete.mockClear();
});

describe('working railway signal repair', () => {
  it('uses actual sections and durations in either direction', () => {
    const east = signalPlan('farm', 'factory');
    expect(east).toEqual({
      stops: ['farm', 'village', 'depot', 'factory'],
      sections: [15, 20, 25],
      minutes: 60,
    });
    expect(signalPlan('factory', 'farm')).toEqual({
      stops: [...east.stops].reverse(),
      sections: [25, 20, 15],
      minutes: 60,
    });
    for (const from of stops)
      for (const to of stops)
        expect(signalPlan(from, to).sections.reduce((sum, length) => sum + length, 0)).toBe(
          routeMinutes(from, to),
        );
  });

  it('accepts different combinations, permits every route, and rejects overrun', () => {
    for (const from of stops) {
      for (const to of stops) {
        const plan = signalPlan(from, to);
        let strips: readonly SignalPiece[] = [];
        while (wiredMinutes(strips) < plan.minutes) {
          const remaining = plan.minutes - wiredMinutes(strips);
          const fit = [...signalPieces].reverse().find((piece) => piece <= remaining)!;
          strips = fitSignal(plan, strips, fit);
        }
        expect(wiredMinutes(strips)).toBe(plan.minutes);
        expect(fitSignal(plan, strips, 5)).toBe(strips);
      }
    }
    const plan = signalPlan('farm', 'village');
    const a = fitSignal(plan, [], 15);
    const b = fitSignal(plan, fitSignal(plan, [], 10), 5);
    expect(wiredMinutes(a)).toBe(wiredMinutes(b));
    const partial = fitSignal(plan, [], 10);
    expect(fitSignal(plan, partial, 10)).toBe(partial);
  });

  it('allows fitting, a meaningful overrun correction, undo, and completion through accessible controls', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    openSignalBox(document.body, 'farm', 'village', audio, complete);
    const modal = document.querySelector<HTMLDialogElement>('.signal-box')!;
    const piece = (n: number) => modal.querySelector<HTMLButtonElement>(`[data-signal-piece="${n}"]`)!;
    const action = (id: string) => modal.querySelector<HTMLButtonElement>(`[data-signal-action="${id}"]`)!;
    const status = () => modal.querySelector('[role="status"]')!.textContent!;
    const lights = () => modal.querySelectorAll('.signal-installed .signal-light').length;
    expect(modal.open).toBe(true);
    expect(document.activeElement).toBe(piece(5));
    expect(action('finish').disabled).toBe(true);
    piece(10).click();
    expect(lights()).toBe(2);
    piece(10).click();
    expect(status()).toContain('only 5 minutes left');
    expect(lights()).toBe(2);
    action('undo').click();
    expect(lights()).toBe(0);
    piece(5).click();
    piece(10).click();
    expect(lights()).toBe(3);
    expect(modal.classList.contains('signal-ready')).toBe(true);
    expect(action('finish').disabled).toBe(false);
    expect(document.activeElement).toBe(action('finish'));
    expect(complete).not.toHaveBeenCalled();
    action('finish').click();
    expect(complete).toHaveBeenCalledOnce();
    expect(document.querySelector('.signal-box')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('cancels partial work without granting a repaired signal and prevents duplicate dialogs', () => {
    openSignalBox(document.body, 'factory', 'village', audio, complete);
    openSignalBox(document.body, 'factory', 'village', audio, complete);
    expect(document.querySelectorAll('.signal-box')).toHaveLength(1);
    document.querySelector<HTMLButtonElement>('[data-signal-piece="20"]')!.click();
    document.querySelector<HTMLButtonElement>('[data-signal-action="cancel"]')!.click();
    expect(complete).not.toHaveBeenCalled();
    expect(document.querySelector('.signal-box')).toBeNull();
  });
});
