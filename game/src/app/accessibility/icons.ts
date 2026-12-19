/**
 * Inline single-colour SVG icon registry (style guide §2 Iconography):
 * simple filled/stroked shapes, 2px rounded strokes, `currentColor` so icons
 * inherit text colour. Unknown ids render a neutral circle fallback, so
 * referencing a not-yet-drawn icon can never crash or ship an empty gap.
 *
 * TODO(feel): icon shapes below are functional placeholders with the right
 * silhouette; a later art pass may redraw any of them (same ids).
 */
import { swapPath } from '@ui/swapIcon';

/** Every icon id in the shared COMMON list. */
import { pastureAnimalPaths } from '@ui/animalIcons'
export const ICON_IDS = [
  'guinea-pig', 'sheep', 'donkey',
  'arrow-right',
  'arrow-left',
  'swap',
  'check',
  'cross-soft',
  'moon',
  'lantern',
  'sound',
  'expand',
  'coin',
  'star',
  'pause', 'menu',
  'play',
  'gear',
  'parent-lock',
  'feed-bucket',
  'water-drop',
  'broom',
  'egg',
  'goat',
  'rabbit',
  'chicken',
  'duck',
  'shop',
  'catalogue',
  'wardrobe',
  'home',
  'hand',
  'walk',
  'gate',
  'box',
  'plus',
  'minus',
  'undo',
  'exit',
  'replay',
  'sun',
  'sunrise',
  'sunset',
  'basket',
  'bag',
  'sparkle',
  'heart',
  'tick-circle',
  'joystick',
  'keyboard',
  'touch',
  'book',
  'note',
] as const

export type IconId = (typeof ICON_IDS)[number]

/** Inner SVG content per icon (24×24 viewBox, stroke-based). */
const PATHS: Record<IconId, string> = {
  'arrow-right': '<path d="M4 12h15M13 6l6 6-6 6"/>',
  swap: `<path d="${swapPath}"/>`,
  'arrow-left': '<path d="M20 12H5M11 6l-6 6 6 6"/>',
  check: '<path d="M4.5 12.5l5 5L19.5 7"/>',
  'cross-soft': '<path d="M7 7l10 10M17 7L7 17"/>',
  moon: '<path d="M19 14.5A8 8 0 0 1 9.5 5 8 8 0 1 0 19 14.5z"/>',
  lantern: '<path d="M9 4h6M10 4v2h4V4M8 10a4 4 0 0 1 8 0v5a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z"/><path d="M12 17v3"/>',
  sound: '<path d="M4 10v4h3l5 4V6l-5 4H4z"/><path d="M15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M12 8.5v7M9.5 10.5c0-1.1 1.1-2 2.5-2s2.5.7 2.5 1.7-1 1.5-2.5 1.8-2.5.8-2.5 1.8 1.1 1.7 2.5 1.7 2.5-.9 2.5-2"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  'parent-lock': '<rect x="5" y="10.5" width="14" height="9" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14v2.5"/>',
  'feed-bucket': '<path d="M5 8h14l-1.6 10a2 2 0 0 1-2 1.7H8.6a2 2 0 0 1-2-1.7z"/><path d="M7 8a5 5 0 0 1 10 0"/>',
  'water-drop': '<path d="M12 3.5S6 10 6 14a6 6 0 0 0 12 0c0-4-6-10.5-6-10.5z"/>',
  broom: '<path d="M19 4l-7 7"/><path d="M12 11l-4.5 1.5a4.5 4.5 0 0 0-3 3.5L4 19.5l3.5-.5a4.5 4.5 0 0 0 3.5-3L12.5 11z"/><path d="M7 15.5l2 2"/>',
  egg: '<path d="M12 3C8.2 3 5 8.4 5 14a7 7 0 0 0 14 0C19 8.4 15.8 3 12 3z"/>',
  'guinea-pig': `<path d="${pastureAnimalPaths['guinea-pig']}"/>`,
  sheep: `<path d="${pastureAnimalPaths.sheep}"/>`,
  donkey: `<path d="${pastureAnimalPaths.donkey}"/>`,
  goat: '<path d="M6.5 5C5 5 4 6.5 4.5 8M17.5 5c1.5 0 2.5 1.5 2 3"/><path d="M7 8a5 5 0 0 1 10 0v3a5 5 0 0 1-10 0z"/><path d="M12 16v2M10 13h.01M14 13h.01M9.5 18.5c.5 1.2 1.5 1.7 2.5 1.7s2-.5 2.5-1.7"/>',
  rabbit: '<path d="M9 3.5c-.8 2 0 4.5 1 6M15 3.5c.8 2 0 4.5-1 6"/><ellipse cx="12" cy="14.5" rx="5.5" ry="6"/><path d="M10 13.5h.01M14 13.5h.01M12 16v1.5"/>',
  chicken: '<path d="M10.5 4.5c.3-1 1.2-1.6 2.2-1.4M12 5.5c0-1 .8-2 2-2"/><path d="M6.5 12a5.5 5.5 0 0 1 11 0v2a5.5 5.5 0 0 1-11 0z"/><path d="M17.5 11.5l2.2 1-2.2 1M10 12h.01M12 18.5V20"/>',
  duck: '<path d="M8 10a4 4 0 1 1 8 0c0 1-.5 1.8-1.2 2.5A5.5 5.5 0 0 1 18 17H6.5A4.5 4.5 0 0 1 8 12.8z"/><path d="M16 9.5l3 .8-3 .9M11 9h.01"/>',
  shop: '<path d="M4.5 9L6 4.5h12L19.5 9M4.5 9h15V19a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z"/><path d="M9.5 20v-6h5v6"/>',
  catalogue: '<rect x="5" y="4" width="14" height="16" rx="1.5"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  wardrobe: '<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M12 3.5v17M9.5 11v2M14.5 11v2"/>',
  home: '<path d="M4.5 11L12 4.5 19.5 11"/><path d="M6.5 9.5V19a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V9.5"/><path d="M10 20v-5h4v5"/>',
  hand: '<path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11m0-5.5a1.5 1.5 0 0 1 3 0V11m0-4a1.5 1.5 0 0 1 3 0v6.5a6 6 0 0 1-6 6h-.5a6 6 0 0 1-5-2.6L4 14.5a1.6 1.6 0 0 1 2.6-1.8L8 14"/>',
  walk: '<circle cx="13" cy="5" r="1.8"/><path d="M13 7.5l-2.5 5 3 2.5 1 5M10.5 12.5L8 14l-1.5 4M13.5 15l3 1.5 1.5 3.5"/>',
  gate: '<path d="M4 20V7M20 20V7M4 8.5c5-3 11-3 16 0"/><path d="M8 20v-9.5M12 20v-9M16 20v-9.5M4 15h16"/>',
  box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  undo: '<path d="M8 5L4 9l4 4"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  exit: '<path d="M14 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h8"/><path d="M10 12h10M17 8.5l3.5 3.5-3.5 3.5"/>',
  replay: '<path d="M4 5v5h5"/><path d="M4.5 10a8 8 0 1 1 2 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>',
  sunrise: '<path d="M5 17a7 7 0 0 1 14 0"/><path d="M12 6V3M4 17H2M22 17h-2M12 3l-2.5 2.5M12 3l2.5 2.5M3 20.5h18"/>',
  sunset: '<path d="M5 17a7 7 0 0 1 14 0"/><path d="M12 3v3M4 17H2M22 17h-2M9.5 5.5L12 8l2.5-2.5M3 20.5h18"/>',
  basket: '<path d="M4 10h16l-1.5 8.5a2 2 0 0 1-2 1.5h-9a2 2 0 0 1-2-1.5z"/><path d="M8 10l4-6 4 6M9.5 13.5v3M14.5 13.5v3"/>',
  bag: '<path d="M6 8h12l1 12H5z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  sparkle: '<path d="M12 4l1.5 4.5L18 10l-4.5 1.5L12 16l-1.5-4.5L6 10l4.5-1.5z"/><path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  heart: '<path d="M12 19.5S4.5 14.7 4.5 9.6A4.1 4.1 0 0 1 12 7.2a4.1 4.1 0 0 1 7.5 2.4c0 5.1-7.5 9.9-7.5 9.9z"/>',
  'tick-circle': '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.5l2.8 2.8L16.5 9"/>',
  joystick: '<circle cx="12" cy="7" r="3"/><path d="M12 10v6M7 19.5a5.5 2.5 0 0 0 10 0M6.5 19.5h11"/>',
  keyboard: '<rect x="3" y="8" width="18" height="10" rx="1.5"/><path d="M6.5 11.5h.01M10 11.5h.01M13.5 11.5h.01M17 11.5h.01M7.5 15h9"/>',
  touch: '<path d="M12 8.5V5a1.6 1.6 0 0 1 3.2 0v6.5"/><path d="M15.2 11.5V10a1.6 1.6 0 0 1 3.2 0v4.5a6 6 0 0 1-6 6h-.6a6 6 0 0 1-4.9-2.6l-2.2-3.1a1.6 1.6 0 0 1 2.5-2L9 14.5V6a1.5 1.5 0 0 1 3 0v5.5"/>',
  book: '<path d="M12 6c-1.5-1.3-3.6-2-6.5-2v14c2.9 0 5 .7 6.5 2 1.5-1.3 3.6-2 6.5-2V4c-2.9 0-5 .7-6.5 2z"/><path d="M12 6v14"/>',
  note: '<path d="M9 17V6l9-2v11"/><circle cx="6.8" cy="17" r="2.2"/><circle cx="15.8" cy="15" r="2.2"/>',
}

/** Neutral fallback so unknown ids render visibly but calmly. */
const FALLBACK = '<circle cx="12" cy="12" r="7"/>'

export function hasIcon(id: string): id is IconId {
  return Object.prototype.hasOwnProperty.call(PATHS, id)
}

/** Full SVG markup for an icon id (or the circle fallback). */
export function iconSvg(id: string, sizePx = 24): string {
  const inner = hasIcon(id) ? PATHS[id] : FALLBACK
  return (
    `<svg class="la-icon" viewBox="0 0 24 24" width="${sizePx}" height="${sizePx}" ` +
    'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
    `stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`
  )
}

/** DOM element form (browser contexts). */
export function iconElement(id: string, sizePx = 24, doc: Document = document): SVGSVGElement {
  const holder = doc.createElement('span')
  holder.innerHTML = iconSvg(id, sizePx)
  return holder.firstElementChild as SVGSVGElement
}
