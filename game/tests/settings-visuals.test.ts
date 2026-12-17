/**
 * The Visuals control in child-reachable settings (G-4): three concrete,
 * reversible choices — decide for me / full / simple — writing
 * `visualQuality` through the PrefsStore like every other setting.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it } from 'vitest';
import type { AccessibilityPreferences } from '@core/types';
import { createSettings } from '@app/shell/settings';
import { defaultPreferences } from '@app/shell/defaults';

function makePrefsStore() {
  let prefs: AccessibilityPreferences = defaultPreferences();
  return {
    get: () => prefs,
    set: (patch: Partial<AccessibilityPreferences>) => {
      prefs = { ...prefs, ...patch };
    },
    subscribe: () => () => undefined,
  };
}

const audio = {
  speak: () => Promise.resolve(),
  speakText: () => Promise.resolve(),
  cancel: () => undefined,
  attachHoldToHear: () => undefined,
} as never;

describe('settings — visuals', () => {
  it('offers the three choices and writes the preference', () => {
    const prefsStore = makePrefsStore();
    const api = createSettings({
      prefs: prefsStore,
      audio,
      onBack: () => undefined,
      aiVoiceOn: () => false,
    });
    document.body.appendChild(api.el);

    const options = [...api.el.querySelectorAll<HTMLButtonElement>('[data-visual-quality]')];
    expect(options.map((b) => b.dataset.visualQuality)).toEqual(['auto', 'full', 'simple']);

    // Auto is the default and reads as chosen.
    expect(options[0]?.getAttribute('aria-pressed')).toBe('true');

    options[2]?.click();
    expect(prefsStore.get().visualQuality).toBe('simple');
    expect(options[2]?.getAttribute('aria-pressed')).toBe('true');
    expect(options[0]?.getAttribute('aria-pressed')).toBe('false');

    api.destroy();
  });
});
