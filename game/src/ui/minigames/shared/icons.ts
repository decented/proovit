/**
 * Inline SVG icons for minigame chrome — single-colour (currentColor), 2px
 * rounded strokes (style guide §2 Iconography). Unknown ids get a neutral
 * fallback shape so any id from the shared icon vocabulary renders safely.
 *
 * TODO(feel): the accessibility layer owns the canonical icon set; `iconSvg`
 * may be swapped to delegate to it. The ids used here are all
 * from the fixed shared vocabulary.
 */
import { swapPath } from '@ui/swapIcon';

const S =
  'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

const shapes: Record<string, string> = {
  'check': `<path d="M5 13l4 4 10-10" ${S}/>`,
  'tick-circle': `<circle cx="12" cy="12" r="9" ${S}/><path d="M8 12l3 3 5-6" ${S}/>`,
  'cross-soft': `<path d="M8 8l8 8M16 8l-8 8" ${S}/>`,
  'sound': `<path d="M4 10v4h4l5 4V6l-5 4H4z" ${S}/><path d="M16 9a5 5 0 0 1 0 6" ${S}/>`,
  'lantern': `<path d="M9 4h6M10 4v2h4V4M8 8h8l-1 10H9L8 8z" ${S}/><circle cx="12" cy="13" r="2" ${S}/>`,
  'undo': `<path d="M8 7L4 11l4 4" ${S}/><path d="M4 11h9a5 5 0 0 1 0 10h-2" ${S}/>`,
  'exit': `<path d="M14 5h5v14h-5M10 8l-4 4 4 4M6 12h10" ${S}/>`,
  'plus': `<path d="M12 6v12M6 12h12" ${S}/>`,
  'minus': `<path d="M6 12h12" ${S}/>`,
  'replay': `<path d="M5 12a7 7 0 1 1 2 5" ${S}/><path d="M5 17v-5h5" ${S}/>`,
  'sparkle': `<path d="M12 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6z" ${S}/>`,
  'hand': `<path d="M8 12V6a1.5 1.5 0 0 1 3 0v5V5a1.5 1.5 0 0 1 3 0v6V7a1.5 1.5 0 0 1 3 0v8a5 5 0 0 1-5 5h-1a5 5 0 0 1-4-2l-3-4a1.6 1.6 0 0 1 2.5-2L8 14z" ${S}/>`,
  'basket': `<path d="M4 10h16l-2 9H6l-2-9zM8 10l4-6 4 6" ${S}/>`,
  'bag': `<path d="M6 8h12l1 12H5L6 8z" ${S}/><path d="M9 8a3 3 0 0 1 6 0" ${S}/>`,
  'box': `<path d="M4 8l8-4 8 4v9l-8 4-8-4V8z" ${S}/><path d="M4 8l8 4 8-4M12 12v9" ${S}/>`,
  // An oval, round on top and widest low down: never a point, so it cannot be read as the water drop.
  'egg': `<path d="M12 3C8.2 3 5 8.4 5 14a7 7 0 0 0 14 0C19 8.4 15.8 3 12 3z" ${S}/>`,
  'feed-bucket': `<path d="M5 8h14l-2 11H7L5 8z" ${S}/><path d="M8 8a4 4 0 0 1 8 0" ${S}/>`,
  'water-drop': `<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" ${S}/>`,
  'goat': `<circle cx="12" cy="13" r="6" ${S}/><path d="M8 8L5 4M16 8l3-4M10 14h.01M14 14h.01" ${S}/>`,
  'rabbit': `<circle cx="12" cy="14" r="5" ${S}/><path d="M10 9V3M14 9V3M10 14h.01M14 14h.01" ${S}/>`,
  'chicken': `<circle cx="12" cy="13" r="6" ${S}/><path d="M10 7c0-2 4-2 4 0M12 13l2 2-2 1" ${S}/>`,
  'note': `<path d="M6 4h9l3 3v13H6V4z" ${S}/><path d="M15 4v3h3M9 12h6M9 16h6" ${S}/>`,
  'arrow-right': `<path d="M5 12h14M13 6l6 6-6 6" ${S}/>`,
  'swap': `<path d="${swapPath}" ${S}/>`,
  'arrow-left': `<path d="M19 12H5M11 6l-6 6 6 6" ${S}/>`,
  'broom': `<path d="M15 3l-5 8M8 12l7-1 2 8-11 1 2-8z" ${S}/>`,
  'duck': `<path d="M8 10a3 3 0 1 1 6 0v2M14 10h4l-2 2h-2M5 15a6 4 0 0 0 13 1l-1-2H7z" ${S}/>`,
  'coin': `<circle cx="12" cy="12" r="8" ${S}/><path d="M12 8v8M9.5 10.5h5" ${S}/>`,
  'star': `<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 5.9L12 16.4 6.7 19.3l1.2-5.9L3.4 9.3l6-.7L12 3z" ${S}/>`,
};

const fallback = `<rect x="5" y="5" width="14" height="14" rx="4" ${S}/><circle cx="12" cy="12" r="2" ${S}/>`;

/** Render an icon id to an inline SVG string (fallback for unknown ids). */
export function iconSvg(iconId: string | undefined): string {
  const body = (iconId && shapes[iconId]) || fallback;
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
}
