/**
 * Guide bubble tests — one line at a time, skip always present, hold-to-hear
 * on every line, and the anchor driving position rather than layout.
 *
 * @vitest-environment jsdom
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createGuideBubble } from '@ui/overlays/guideBubble';
import type { AudioPromptService } from '@core/ports';

function fakeAudio(): AudioPromptService & { spoken: string[] } {
  const spoken: string[] = [];
  return {
    spoken,
    speak: (key: string) => {
      spoken.push(key);
      return Promise.resolve();
    },
    speakText: (text: string) => {
      spoken.push(text);
      return Promise.resolve();
    },
    cancel: () => undefined,
    attachHoldToHear: (el: HTMLElement, key: string) => {
      el.setAttribute('data-hold-to-hear', key);
    },
  } as AudioPromptService & { spoken: string[] };
}

describe('guide bubble', () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it('reveals one line at a time', () => {
    const audio = fakeAudio();
    const bubble = createGuideBubble({ audio, onSkip: () => undefined });
    document.body.appendChild(bubble.el);
    bubble.show(['onboarding.hello.line1', 'onboarding.hello.line2'], { onDone: () => undefined });

    expect(bubble.el.querySelectorAll('[data-guide-line]').length).toBe(1);
    bubble.el.querySelector<HTMLButtonElement>('[data-guide-next]')?.click();
    expect(bubble.el.querySelectorAll('[data-guide-line]').length).toBe(2);
  });

  it('calls onDone after the final line', () => {
    const audio = fakeAudio();
    const onDone = vi.fn();
    const bubble = createGuideBubble({ audio, onSkip: () => undefined });
    document.body.appendChild(bubble.el);
    bubble.show(['onboarding.hello.line1'], { onDone });

    bubble.el.querySelector<HTMLButtonElement>('[data-guide-next]')?.click();
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('speaks each line as it is revealed', () => {
    const audio = fakeAudio();
    const bubble = createGuideBubble({ audio, onSkip: () => undefined });
    document.body.appendChild(bubble.el);
    bubble.show(['onboarding.hello.line1', 'onboarding.hello.line2'], { onDone: () => undefined });
    bubble.el.querySelector<HTMLButtonElement>('[data-guide-next]')?.click();

    expect(audio.spoken).toEqual(['onboarding.hello.line1', 'onboarding.hello.line2']);
  });

  it('attaches hold-to-hear to every revealed line', () => {
    const audio = fakeAudio();
    const bubble = createGuideBubble({ audio, onSkip: () => undefined });
    document.body.appendChild(bubble.el);
    bubble.show(['onboarding.hello.line1'], { onDone: () => undefined });

    const line = bubble.el.querySelector('[data-guide-line]');
    expect(line?.getAttribute('data-hold-to-hear')).toBe('onboarding.hello.line1');
  });

  // Refusal is fine (style guide §3.6) — the way out is present in every beat.
  it('offers skip in every beat and reports it', () => {
    const audio = fakeAudio();
    const onSkip = vi.fn();
    const bubble = createGuideBubble({ audio, onSkip });
    document.body.appendChild(bubble.el);
    bubble.show(['onboarding.hello.line1', 'onboarding.hello.line2'], { onDone: () => undefined });

    const skip = bubble.el.querySelector<HTMLButtonElement>('[data-guide-skip]');
    expect(skip).not.toBeNull();
    skip?.click();
    expect(onSkip).toHaveBeenCalledOnce();
  });

  it('follows the anchor and keeps a live beat available when Pip leaves the camera', () => {
    const audio = fakeAudio();
    const bubble = createGuideBubble({ audio, onSkip: () => undefined });
    document.body.appendChild(bubble.el);
    bubble.show(['onboarding.hello.line1'], { onDone: () => undefined });

    bubble.setAnchor({ x: 120, y: 240 });
    expect(bubble.el.style.getPropertyValue('--guide-x')).toBe('120px');
    expect(bubble.el.style.getPropertyValue('--guide-y')).toBe('240px');

    bubble.setAnchor(null);
    expect(bubble.el.hidden).toBe(false);
    expect(bubble.el.style.getPropertyValue('--guide-y')).toBe('');
    bubble.hide();
    bubble.setAnchor({x: 120, y: 240});
    expect(bubble.el.hidden).toBe(true);
  });

  it('is keyboard reachable — next and skip are real buttons', () => {
    const audio = fakeAudio();
    const bubble = createGuideBubble({ audio, onSkip: () => undefined });
    document.body.appendChild(bubble.el);
    bubble.show(['onboarding.hello.line1'], { onDone: () => undefined });

    for (const sel of ['[data-guide-next]', '[data-guide-skip]']) {
      const el = bubble.el.querySelector(sel);
      expect(el?.tagName).toBe('BUTTON');
    }
  });

  // Default labels, unchanged, when no beat opts into an override.
  it('shows the generic labels when no override is given', () => {
    const audio = fakeAudio();
    const bubble = createGuideBubble({ audio, onSkip: () => undefined });
    document.body.appendChild(bubble.el);
    bubble.show(['onboarding.hello.line1'], { onDone: () => undefined });

    expect(bubble.el.querySelector('[data-guide-next]')?.textContent).toContain('Go on');
    expect(bubble.el.querySelector('[data-guide-skip]')?.textContent).toContain('I can manage');
  });

  // Spec §4.5: beat 1 presents a real choice, not the generic controls.
  it('uses nextKey/skipKey overrides for the labels when given', () => {
    const audio = fakeAudio();
    const onSkip = vi.fn();
    const bubble = createGuideBubble({ audio, onSkip });
    document.body.appendChild(bubble.el);
    bubble.show(['onboarding.hello.line1'], {
      onDone: () => undefined,
      nextKey: 'onboarding.action.showMeRound',
      skipKey: 'onboarding.action.lookMyself',
    });

    expect(bubble.el.querySelector('[data-guide-next]')?.textContent).toContain('Show me round');
    expect(bubble.el.querySelector('[data-guide-skip]')?.textContent).toContain(
      "I'll look round myself",
    );
    // The override changes the LABEL only — "I'll look round myself" still
    // does exactly what "I can manage" always did: it skips.
    bubble.el.querySelector<HTMLButtonElement>('[data-guide-skip]')?.click();
    expect(onSkip).toHaveBeenCalledOnce();
  });

  // The bubble is a permanent-fixture follower (the world anchor tracker
  // repositions it every animation frame regardless of whether she is
  // speaking) — callers need to know when there is actually content up.
  it('reports isShowing across show/hide', () => {
    const audio = fakeAudio();
    const bubble = createGuideBubble({ audio, onSkip: () => undefined });
    document.body.appendChild(bubble.el);
    expect(bubble.isShowing()).toBe(false);

    bubble.show(['onboarding.hello.line1'], { onDone: () => undefined });
    expect(bubble.isShowing()).toBe(true);

    bubble.hide();
    expect(bubble.isShowing()).toBe(false);
  });
});
