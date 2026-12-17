/**
 * The photographs the flat games are made of. `art/photo.mjs` takes them from
 * the farm's own models, so a carrot here is the carrot on the farm; see
 * `art/ART.md`. Vite bundles every file imported here, and the service worker
 * stores it with the rest, so the pictures work offline.
 *
 * `?no-inline` keeps each one a file of its own: a tray shows the same egg
 * thirty times, and the page should hold one copy of it.
 */
import { feel } from '@tuning/index';

const FILES = import.meta.glob<string>('./*.webp', { eager: true, query: '?no-inline', import: 'default' });

/** Where a picture is served from. A name with no picture is a mistake in the code, so it says so at once. */
export function picture(name: string): string {
  const url = FILES[`./${name}.webp`];
  if (url === undefined) throw new Error(`no picture called ${name}`);
  return url;
}

/** A picture as a CSS image. */
export const pictureUrl = (name: string): string => `url("${picture(name)}")`;

/** Pictures are kept at this many pixels to one on the page. */
const DENSITY = 2;

/**
 * CSS that dresses a box of any size in a photograph of a tray, a board or a
 * frame: its corners are kept, its sides and middle drawn out. `corner` is how
 * much of the photograph belongs to a corner, in page pixels, and `width` how
 * wide that becomes on the box. The box needs a border style for it to show.
 */
export const framedIn = (name: string, corner: number, width = corner): string =>
  `border-image: ${pictureUrl(name)} ${corner * DENSITY} fill / ${width}px stretch;`;

/**
 * How a vessel's two photographs are cut up to fit any load. Sizes are page
 * pixels in the photograph. The corners are kept as they are; the stretch
 * between them is drawn out, or repeated where it has a pattern.
 */
export interface VesselPicture {
  w: number;
  h: number;
  /** The inside edge of the near rim, down from the top: the pieces stand just behind it. */
  lip: number;
  /** Width of the left and right corners, and height of the far rim (with any handle). */
  left: number;
  right: number;
  top: number;
  /** A pattern along the long side comes round again this often. */
  repeat?: number;
  /** What it is mostly made of, for the moment before the photographs load. */
  colour: string;
}

const P = feel.palette;
export const VESSEL_PICTURES = {
  bowl: { w: 313, h: 140, lip: 100, left: 96, right: 96, top: 26, colour: P.bowlEnamel },
  trough: { w: 300, h: 154, lip: 92, left: 24, right: 24, top: 14, colour: P.woodLight },
  bucket: { w: 311, h: 187, lip: 139, left: 80, right: 80, top: 62, colour: P.scoopMetal },
  pail: { w: 311, h: 187, lip: 139, left: 80, right: 80, top: 62, colour: P.enamel },
  basket: { w: 319, h: 205, lip: 151, left: 70, right: 70, top: 70, repeat: 20, colour: P.woodLight },
  nest: { w: 315, h: 137, lip: 88, left: 78, right: 78, top: 26, repeat: 60, colour: P.straw },
  barrow: { w: 379, h: 155, lip: 94, left: 78, right: 86, top: 56, colour: P.barnRed },
  bin: { w: 306, h: 162, lip: 95, left: 24, right: 24, top: 18, colour: P.woodLight },
} as const satisfies Record<string, VesselPicture>;
