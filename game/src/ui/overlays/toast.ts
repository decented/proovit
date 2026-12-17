/**
 * Caption/toast chip layer — the visual counterpart for meaningful sounds
 * (accessibility brief D9). Chips are quiet, bottom-centre, self-dismissing.
 * Never used for urgency; there is nothing time-pressured to say.
 */

import type { StringKey } from '@core/types';
import { t, catalogue } from '@content/strings/index';
import { h, svgIcon } from './dom';

// TODO(feel): chip dwell time is a feel decision; functional default here.
const CHIP_DWELL_MS = 2600;
const MAX_CHIPS = 3;

export interface CaptionLayerApi {
  el: HTMLElement;
  /** Show a caption chip for a sound cue or short notice. */
  caption(key: StringKey, slots?: Record<string, string | number>): void;
  /**
   * Show a caption chip for already-resolved text with no catalogue key
   * behind it (T6: AI-rephrased hints) — same chip, dwell time and
   * caption-preference gate as `caption`, minus the key lookup (so no icon).
   */
  captionText(text: string): void;
  /** Whether caption chips should show (mirrors AccessibilityPreferences.captions). */
  setCaptionsEnabled(on: boolean): void;
  destroy(): void;
}

export function createCaptionLayer(): CaptionLayerApi {
  const el = h('div', 'la-caption-layer la-ui');
  el.setAttribute('aria-live', 'polite');
  let enabled = true;
  const timers = new Set<ReturnType<typeof setTimeout>>();

  function showChip(text: string, iconId?: string, stageAction = false): void {
    if (!enabled) return;
    const chip = h('div', 'la-caption-chip');
    if (stageAction) {
      // Only the latest sound is current. Stacking each pickup/drop over the
      // bench covered the very pieces the child was counting.
      el.querySelector('[data-stage-action]')?.remove();
      chip.dataset.stageAction = '';
    }
    if (iconId) chip.appendChild(svgIcon(iconId, 18));
    chip.appendChild(h('span', undefined, text));
    el.appendChild(chip);
    while (el.childElementCount > MAX_CHIPS) el.firstElementChild?.remove();
    const timer = setTimeout(() => {
      chip.remove();
      timers.delete(timer);
    }, CHIP_DWELL_MS);
    timers.add(timer);
  }

  return {
    el,
    caption(key, slots) {
      showChip(t(key, slots), catalogue[key]?.iconId, key.startsWith('caption.cue.'));
    },
    captionText(text) {
      showChip(text);
    },
    setCaptionsEnabled(on) {
      enabled = on;
    },
    destroy() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      el.remove();
    },
  };
}
