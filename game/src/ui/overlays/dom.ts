/**
 * Small DOM-builder kit shared by the shell, HUD and game overlays.
 * No framework. Semantic HTML, IconLabel pattern (icon + text + hold-to-hear),
 * >= 48px targets (64px default), visible focus, keyboard reachable.
 *
 * NOTE: the canonical icon registry + IconLabel belong to the accessibility
 * layer under `src/app/accessibility/`, but `src/ui` may not import `src/app`
 * (architecture: nothing imports app except main.ts). Until the icon registry
 * is exposed from a ui-importable path, this file carries placeholder icon
 * renders with a fallback for unknown ids. // TODO(feel): swap to the
 * accessibility layer's icon set; shapes here are functional placeholders.
 */
import { swapPath } from '@ui/swapIcon';

import { pastureAnimalPaths } from '../animalIcons';
import type { StringKey } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { t, catalogue } from '@content/strings/index';

// ---------------------------------------------------------------------------
// Element helpers
// ---------------------------------------------------------------------------

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function clear(el: HTMLElement): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

// ---------------------------------------------------------------------------
// Icons — placeholder single-colour inline SVG (style guide §2 iconography)
// ---------------------------------------------------------------------------

/** Stroke-path placeholder shapes, 24×24 viewBox, currentColor. */
const ICON_PATHS: Record<string, string> = {
  ...pastureAnimalPaths,
  plan: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  path: 'M3 21C5 13 18 16 16 10Q15 7 9 3 M16 21C24 14 22 8 12 3 M9 21l2-2 M17 15l1-1 M16 7l-1-1',
  move: 'M12 3v18 M3 12h18 M9 6l3-3 3 3 M6 9l-3 3 3 3 M18 9l3 3-3 3 M9 18l3 3 3-3',
  group: 'M3 3l6 6M4 9h5V4M21 3l-6 6M20 9h-5V4M3 21l6-6M4 15h5v5M21 21l-6-6M20 15h-5v5',
  erase: 'M10 20H7l-5-5L14 3l7 7-10 10z M7 10l7 7 M10 20h11',
  signpost: 'M12 3v18 M5 6h13l3 3-3 3H5z M8 21h8',
  flower: 'M12 12v4 M6 16h12l-2 5H8z M12 4C8-1 5 4 7 6C2 6 5 13 9 11C10 16 15 13 15 11C20 13 21 6 17 6C19 2 14 0 12 4z M12 7v.1',
  duck: 'M8 10a3 3 0 1 1 6 0v2 M14 10h4l-2 2h-2 M5 15a6 4 0 0 0 13 1l-1-2H7z M7 20h9',
  'arrow-right': 'M4 12h14 M12 5l7 7-7 7',
  swap: swapPath,
  'arrow-left': 'M20 12H6 M12 5l-7 7 7 7',
  check: 'M4 13l5 5L20 6',
  'cross-soft': 'M7 7l10 10 M17 7L7 17',
  compass: 'M12 2a10 10 0 1 0 .01 0 M16.5 7.5 14 14l-6.5 2.5 2.5-6.5z M10 10l4 4',
  moon: 'M19 14A8 8 0 1 1 10 5a6.5 6.5 0 0 0 9 9z',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2',
  sunrise: 'M4 17h16 M8 13a4 4 0 0 1 8 0 M12 4v5 M9 7l3-3 3 3',
  sunset: 'M4 17h16 M8 13a4 4 0 0 1 8 0 M12 9V4 M9 6l3 3 3-3',
  sound: 'M4 10v4h4l5 4V6l-5 4H4z M16 9a4 4 0 0 1 0 6',
  // The "off" variants are the same glyph with a diagonal slash, so a muted
  // button is never told apart by colour alone.
  'sound-off': 'M4 10v4h4l5 4V6l-5 4H4z M16 9a4 4 0 0 1 0 6 M3 3l18 18',
  music: 'M9.5 17V6l10-2v11 M9.5 9.5l10-2 M4.5 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0z M14.5 15a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0z',
  'music-off': 'M9.5 17V6l10-2v11 M9.5 9.5l10-2 M4.5 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0z M14.5 15a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0z M3 3l18 18',
  expand: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
  coin: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z M12 8v8 M9.5 10.5h5',
  star: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 5.9L12 16.4 6.7 19.3l1.2-5.9L3.4 9.3l6-.7L12 3z',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  pause: 'M8 5v14 M16 5v14',
  play: 'M7 5l12 7-12 7V5z',
  gear: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v3 M12 19v3 M3.3 7l2.6 1.5 M18.1 15.5L20.7 17 M20.7 7l-2.6 1.5 M5.9 15.5L3.3 17',
  'parent-lock': 'M6 11h12v9H6v-9z M8 11V7a4 4 0 0 1 8 0v4 M12 14v3',
  'feed-bucket': 'M5 8h14l-2 11H7L5 8z M8 8a4 4 0 0 1 8 0',
  'water-drop': 'M12 3s6 7 6 11a6 6 0 1 1-12 0c0-4 6-11 6-11z',
  broom: 'M15 3l-5 8 M8 12l7-1 2 8-11 1 2-8z',
  shovel: 'M12 2v11 M10 2h4 M8 13h8v4a4 4 0 0 1-8 0v-4z',
  egg: 'M12 3C8.2 3 5 8.4 5 14a7 7 0 0 0 14 0C19 8.4 15.8 3 12 3z',
  barn: 'M2 11l4-6 6-3 6 3 4 6 M4 9v12h16V9 M8 21v-9h8v9 M8 12l8 9 M16 12l-8 9 M11 7h2',
  sheep: 'M7 10a3 3 0 0 1 0-6 4 4 0 0 1 7-1 3 3 0 1 1 3 7 M7 10v5a5 6 0 0 0 10 0v-5 M7 10l-5 2 3 2 M17 10l5 2-3 2 M10 14h.01 M14 14h.01',
  donkey: 'M7 10Q2 5 5 2Q9 3 10 8h4Q15 3 19 2Q22 5 17 10L18 17Q18 21 12 21Q6 21 6 17Z M7 16h10 M10 12h.01 M14 12h.01',
  'guinea-pig': 'M5 10Q2 9 4 6Q6 4 9 7Q12 6 15 7Q18 4 20 6Q22 9 19 10C26 22 -2 22 5 10Z M8 12h.01 M16 12h.01 M11 15h2',
  goat: 'M8 4c0 2 1.5 3 4 3s4-1 4-3 M7 9a5 5 0 0 1 10 0v4a5 5 0 0 1-10 0V9z M10 12h.01 M14 12h.01',
  rabbit: 'M9 3c0 3 .5 5 1.5 6 M15 3c0 3-.5 5-1.5 6 M7 14a5 5 0 0 1 10 0 5 5 0 0 1-10 0z',
  chicken: 'M10 4c0-1 .8-2 2-2s2 1 2 2 M7 12a5 5 0 0 1 10 0v3a5 5 0 0 1-10 0v-3z M17 12l3 1-3 2',
  shop: 'M4 9l1-4h14l1 4 M4 9v11h16V9 M9 20v-6h6v6',
  catalogue: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z M9 8h6 M9 12h6',
  wardrobe: 'M5 3h14v18H5V3z M12 3v18 M10 11h.01 M14 11h.01',
  home: 'M4 11l8-7 8 7 M6 10v10h12V10',
  hand: 'M8 12V6a1.5 1.5 0 0 1 3 0v5 M11 11V4.5a1.5 1.5 0 0 1 3 0V11 M14 11V6a1.5 1.5 0 0 1 3 0v7a6 6 0 0 1-6 6 6 6 0 0 1-6-6v-2a1.5 1.5 0 0 1 3 0',
  walk: 'M12 4a2 2 0 1 0 0 .1z M12 7v5l-3 7 M12 12l3 7 M9 10l3-2 3 2',
  gate: 'M4 6v14 M20 6v14 M4 8h16 M8 8v12 M12 8v12 M16 8v12',
  box: 'M4 8l8-4 8 4v9l-8 4-8-4V8z M4 8l8 4 8-4 M12 12v9',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  undo: 'M8 5L4 9l4 4 M4 9h10a6 6 0 0 1 0 12h-3',
  exit: 'M14 4h6v16h-6 M4 12h10 M10 8l4 4-4 4',
  replay: 'M4 12a8 8 0 1 1 2.3 5.7 M4 12v6 M4 12h6',
  basket: 'M4 10h16l-2 9H6l-2-9z M8 10l4-6 4 6',
  bag: 'M6 8h12l1 12H5L6 8z M9 8a3 3 0 0 1 6 0',
  sparkle: 'M12 3v6 M12 15v6 M3 12h6 M15 12h6',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  'tick-circle': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M8 12l3 3 5-6',
  joystick: 'M12 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M12 10v6 M6 20h12 M9 16h6',
  keyboard: 'M3 7h18v10H3V7z M6 11h.01 M10 11h.01 M14 11h.01 M18 11h.01 M7 14h10',
  touch: 'M12 3v8 M12 3l-3 3 M12 3l3 3 M8 13a4 4 0 0 0 8 0v-2',
  book: 'M4 5a3 3 0 0 1 3-3h13v18H7a3 3 0 0 0-3 3V5z M7 2v15',
  note: 'M5 4h14v16H5V4z M8 9h8 M8 13h8 M8 17h5',
  lantern: 'M9 3h6 M8 6h8v10a4 4 0 0 1-8 0V6z M12 9v4 M10 21h4',
};

export function svgIcon(iconId: string, sizePx = 24): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(sizePx));
  svg.setAttribute('height', String(sizePx));
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('la-icon');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  // Fallback render for unknown ids (per the shared icon vocabulary).
  path.setAttribute('d', ICON_PATHS[iconId] ?? 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  return svg;
}

// ---------------------------------------------------------------------------
// IconLabel — icon + short text + hold-to-hear (accessibility brief D8)
// ---------------------------------------------------------------------------

export interface IconLabelOptions {
  key: StringKey;
  slots?: Record<string, string | number>;
  /** Overrides the catalogue entry's iconId. */
  iconId?: string;
  audio?: AudioPromptService;
  tag?: 'span' | 'div' | 'h1' | 'h2' | 'h3' | 'p';
  className?: string;
}

export function iconLabel(opts: IconLabelOptions): HTMLElement {
  const entry = catalogue[opts.key];
  const el = h(opts.tag ?? 'span', `la-iconlabel ${opts.className ?? ''}`.trim());
  const iconId = opts.iconId ?? entry?.iconId;
  if (iconId) el.appendChild(svgIcon(iconId));
  const text = h('span', 'la-iconlabel__text', t(opts.key, opts.slots));
  el.appendChild(text);
  opts.audio?.attachHoldToHear(el, opts.key, opts.slots);
  return el;
}

// ---------------------------------------------------------------------------
// Buttons — min 48px targets (floor), 64px default, visible focus
// ---------------------------------------------------------------------------

export interface ButtonOptions {
  key: StringKey;
  slots?: Record<string, string | number>;
  iconId?: string;
  /** 'primary' = one per screen (style guide §6). 'equal' = paired equals (closure D11). */
  kind?: 'primary' | 'secondary' | 'quiet' | 'equal';
  audio?: AudioPromptService;
  onPress: () => void;
  className?: string;
}

export function button(opts: ButtonOptions): HTMLButtonElement {
  const entry = catalogue[opts.key];
  const btn = h('button', `la-btn la-btn--${opts.kind ?? 'secondary'} ${opts.className ?? ''}`.trim());
  btn.type = 'button';
  const iconId = opts.iconId ?? entry?.iconId;
  if (iconId) btn.appendChild(svgIcon(iconId));
  btn.appendChild(h('span', 'la-btn__label', t(opts.key, opts.slots)));
  // Pointer cancellation (accessibility brief D11): `click` fires on release
  // and is cancelled by dragging out of the control — exactly the behaviour
  // required, so no custom pointer handling here.
  btn.addEventListener('click', () => opts.onPress());
  opts.audio?.attachHoldToHear(btn, opts.key, opts.slots);
  return btn;
}

// ---------------------------------------------------------------------------
// Panels & overlay scaffold
// ---------------------------------------------------------------------------

export function panel(className = ''): HTMLElement {
  return h('section', `la-panel ${className}`.trim());
}

// ---------------------------------------------------------------------------
// Overlay focus management — aria-modal is honoured for real: focus moves
// into the dialog when it is appended, Tab cycles within it, and focus
// returns to the opener when the dialog is removed.
// ---------------------------------------------------------------------------

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focusablesIn(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
}

/** Focus the first focusable control inside `container`; true when found. */
export function focusFirstIn(container: HTMLElement): boolean {
  const first = focusablesIn(container)[0];
  if (!first) return false;
  first.focus();
  return true;
}

/** Installs modal focus behaviour on an overlay root. Self-cleaning: the
 *  removal watcher disconnects itself when the root leaves the document. */
export function installOverlayFocus(root: HTMLElement): void {
  root.tabIndex = -1; // fallback focus target when the dialog has no controls
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const focusInto = (): void => {
    if (!focusFirstIn(root)) root.focus();
  };

  // Tab cycles within the dialog — the page underneath is inert to keyboard.
  root.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const items = focusablesIn(root);
    if (items.length === 0) {
      e.preventDefault();
      root.focus();
      return;
    }
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = document.activeElement;
    const inside = active instanceof HTMLElement && root.contains(active);
    if (e.shiftKey) {
      if (!inside || active === first || active === root) {
        e.preventDefault();
        last.focus();
      }
    } else if (!inside || active === last || active === root) {
      e.preventDefault();
      first.focus();
    }
  });

  // If focus escapes the dialog (or lands on <body> after a step swap),
  // bring it back on the next tick.
  root.addEventListener('focusout', () => {
    setTimeout(() => {
      if (!root.isConnected) return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body && root.contains(active)) return;
      focusInto();
    }, 0);
  });

  let restored = false;
  const restoreOpener = (): void => {
    if (restored) return;
    restored = true;
    const active = document.activeElement;
    const focusIsLoose = !(active instanceof HTMLElement) || active === document.body;
    if (focusIsLoose && opener && opener.isConnected) opener.focus();
  };

  // Callers append the root after building it (usually in the same task):
  // poll a few ticks for connection, then take focus and watch for removal.
  let attempts = 0;
  const init = (): void => {
    if (root.isConnected) {
      focusInto();
      const watcher = new MutationObserver(() => {
        if (root.isConnected) return;
        watcher.disconnect();
        restoreOpener();
      });
      watcher.observe(document.documentElement, { childList: true, subtree: true });
    } else if (attempts++ < 10) {
      setTimeout(init, 0);
    }
  };
  setTimeout(init, 0);
}

export interface OverlayOptions {
  titleKey: StringKey;
  titleSlots?: Record<string, string | number>;
  audio?: AudioPromptService;
  /** Exit control top-left (style guide §6 minigame composition). */
  onExit?: () => void;
  exitKey?: StringKey;
  wide?: boolean;
}

export interface OverlayParts {
  /** Full-viewport dimmed container — append to the app root. */
  root: HTMLElement;
  /** The paper panel; append content here. */
  body: HTMLElement;
}

export function overlay(opts: OverlayOptions): OverlayParts {
  const root = h('div', 'la-overlay');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  const pane = panel(`la-overlay__panel ${opts.wide ? 'la-overlay__panel--wide' : ''}`.trim());
  const header = h('header', 'la-overlay__header');
  if (opts.onExit) {
    const exit = button({
      key: opts.exitKey ?? 'common.action.back',
      kind: 'quiet',
      audio: opts.audio,
      onPress: opts.onExit,
      className: 'la-overlay__exit',
    });
    header.appendChild(exit);
  }
  const title = iconLabel({
    key: opts.titleKey,
    slots: opts.titleSlots,
    audio: opts.audio,
    tag: 'h2',
    className: 'la-overlay__title',
  });
  header.appendChild(title);
  pane.appendChild(header);
  const body = h('div', 'la-overlay__body');
  pane.appendChild(body);
  root.appendChild(pane);
  installOverlayFocus(root);
  return { root, body };
}

// ---------------------------------------------------------------------------
// Toggle switch (settings) — a real button with pressed state, never colour-only
// ---------------------------------------------------------------------------

export interface ToggleOptions {
  key: StringKey;
  value: boolean;
  audio?: AudioPromptService;
  onChange: (value: boolean) => void;
}

export function toggleRow(opts: ToggleOptions): HTMLElement {
  const row = h('div', 'la-setting-row');
  row.appendChild(iconLabel({ key: opts.key, audio: opts.audio, className: 'la-setting-row__label' }));
  const btn = h('button', 'la-toggle');
  btn.type = 'button';
  // Keep a stable name when moving directly between controls. aria-pressed
  // conveys the state, so a screen reader can identify each setting.
  btn.setAttribute('aria-label', t(opts.key));
  let value = opts.value;
  const render = () => {
    btn.setAttribute('aria-pressed', String(value));
    btn.classList.toggle('la-toggle--on', value);
    clear(btn);
    // State is shown by icon + word, never colour alone (brief D9).
    btn.appendChild(svgIcon(value ? 'check' : 'cross-soft', 18));
    btn.appendChild(h('span', 'la-toggle__word', t(value ? 'settings.on' : 'settings.off')));
  };
  btn.addEventListener('click', () => {
    value = !value;
    render();
    opts.onChange(value);
  });
  render();
  row.appendChild(btn);
  return row;
}
