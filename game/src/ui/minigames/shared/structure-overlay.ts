/**
 * Equality/structure overlay — appears ON COMMIT (or on a feedback hook)
 * only, never continuously during independent practice (brief D6,
 * `equalityOverlayMode`). It shows the counts side by side so the child can
 * compare the arrangement; wording stays with the feedback subsystem.
 */

import type { MinigameHost } from '../contract';

export interface OverlayEntry {
  /** Plain-data name (animal name, crate ordinal as a numeral). */
  name: string;
  count: number;
}

export function showStructureOverlay(
  host: MinigameHost,
  tray: HTMLElement,
  entries: readonly OverlayEntry[],
): HTMLElement {
  hideStructureOverlay(tray);
  const wrap = document.createElement('div');
  wrap.className = 'mg-overlay-chips';
  wrap.dataset.mgOverlay = 'structure';
  for (const e of entries) {
    const chip = document.createElement('span');
    chip.className = 'mg-overlay-chip';
    chip.textContent = host.t('minigame.overlay.countChip', { name: e.name, n: e.count });
    wrap.appendChild(chip);
  }
  tray.appendChild(wrap);
  return wrap;
}

export function hideStructureOverlay(tray: HTMLElement): void {
  tray.querySelector('[data-mg-overlay="structure"]')?.remove();
}
