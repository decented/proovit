/** @vitest-environment jsdom */
import { describe, it, expect, vi } from 'vitest';
import { createRobotProgram } from '@ui/overlays/robotProgram';
import { t } from '@content/strings/index';
import type { AudioPromptService } from '@core/ports';

function mount(seed: number, reducedMotion = true) {
  const onProgrammed = vi.fn();
  const overlay = createRobotProgram({
    seed, reducedMotion, onProgrammed, onExit: vi.fn(),
    audio: { attachHoldToHear() {} } as unknown as AudioPromptService,
  });
  document.body.append(overlay.el);
  const find = (key: string) => [...overlay.el.querySelectorAll('button')]
    .find(b => b.querySelector('.la-btn__label')?.textContent === t('robot.' + key))!;
  return { overlay, onProgrammed, find, press: (key: string) => find(key).click(),
    message: () => overlay.el.querySelector('[role=status]')!.textContent! };
}

describe('programming a sweeper', () => {
  it.each([0, 1, 2, 3])('gives a working hint after a detour on board %i', seed => {
    const { overlay, onProgrammed, find, press, message } = mount(seed);
    press('right');
    for (let i = 0; i < 25; i++) {
      press('hint');
      if (message() === t('robot.test')) break;
      const move = ['left', 'forward', 'right'].find(key => message().includes(t('robot.' + key)));
      expect(move).toBeDefined();
      press(move!);
    }
    expect(find('start').hidden).toBe(true);
    press('run');
    expect(message()).toBe(t('robot.done'));
    expect(overlay.el.querySelector('.rp-cup .rp-bot')).toBeTruthy();
    expect(onProgrammed).not.toHaveBeenCalled();
    press('start');
    press('start');
    expect(onProgrammed).toHaveBeenCalledTimes(1);
    overlay.destroy();
  });
  it('stops at obstacles and edges and permits editing after each run', () => {
    const { overlay, onProgrammed, find, press, message } = mount(0);
    for (const plan of [['left', 'forward'], ['forward', 'forward', 'forward']]) {
      plan.forEach(press);
      press('run');
      expect(message()).toBe(t('robot.blocked', { n: plan.length }));
      press('undo');
      press('run');
      expect(message()).toBe(t('robot.more'));
      press('clear');
      expect(find('run').disabled).toBe(true);
    }
    expect(onProgrammed).not.toHaveBeenCalled();
    overlay.destroy();
  });
  it('cancels playback on exit', () => {
    vi.useFakeTimers();
    try {
      const { overlay, onProgrammed, find, press } = mount(0, false);
      press('forward');
      press('run');
      expect(find('undo').disabled).toBe(true);
      overlay.destroy();
      vi.runAllTimers();
      expect(overlay.el.querySelector('.rp-trace')).toBeNull();
      expect(onProgrammed).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
