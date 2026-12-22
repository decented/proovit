import * as T from 'three';
import type { Action } from '../contract';
import { box, cyl, group, line, moonGround, palette, ring } from './art';

export const colours = {
  ...palette,
  dark: 0x252c41,
  red: 0xcc554b,
  silver: 0xd3d9ed,
  green: 0x75b65b,
  tealDark: 0x267d86,
};
export function choose<T>(round: number, level: number, tiers: readonly (readonly T[])[]): T {
  const tier = tiers[Math.min(tiers.length - 1, Math.max(0, level - 1))]!;
  return tier[Math.max(0, round) % tier.length]!;
}
export function int(value: number | undefined, fallback = 0) {
  return Number.isSafeInteger(value) ? value! : fallback;
}
export function ease(t: number) {
  const u = T.MathUtils.clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}
export function action(
  id: string,
  label: string,
  run: () => void,
  object?: T.Group,
  pin = false,
  disabled = false,
  selected?: boolean,
  pinHeight = 0.4,
): Action {
  return { id, label, run, object, pin, instant: true, disabled, selected, pinHeight };
}
const bars: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  A: 'abcefg',
  B: 'cdefg',
  C: 'adef',
  D: 'bcdeg',
  E: 'adefg',
  F: 'aefg',
  ':': '',
  '-': 'g',
};
// Stamped, screen-independent glyphs on horizontal surfaces, so units survive flat lighting.
export function mark(
  p: T.Group,
  value: number | string,
  x: number,
  y: number,
  z: number,
  size = 0.25,
  colour = colours.cream,
) {
  const g = group(p, x, y, z);
  const width = size * 0.62,
    t = size * 0.13;
  const chars = String(value);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!,
      dx = (i - (chars.length - 1) / 2) * (width + t * 2);
    if (ch === ':') {
      for (const dz of [-size * 0.23, size * 0.23]) box(g, dx, 0, dz, t, 0.013, t, colour);
      continue;
    }
    const segments: [string, number, number, number, number][] = [
      ['a', 0, -size / 2, width, t],
      ['b', width / 2, -size / 4, t, size / 2],
      ['c', width / 2, size / 4, t, size / 2],
      ['d', 0, size / 2, width, t],
      ['e', -width / 2, size / 4, t, size / 2],
      ['f', -width / 2, -size / 4, t, size / 2],
      ['g', 0, 0, width, t],
    ];
    for (const [id, bx, bz, w, d] of segments)
      if (bars[ch]?.includes(id)) box(g, dx + bx, 0, bz, w, 0.015, d, colour);
  }
  return g;
}
export function plate(
  p: T.Group,
  value: number | string,
  x: number,
  y: number,
  z: number,
  size = 0.26,
  colour = colours.navy,
) {
  const w = (String(value).length * 0.79 + 0.42) * size;
  box(p, x, y, z, w, 0.065, size * 1.42, colour);
  return mark(p, value, x, y + 0.044, z, size);
}
export function knob(
  p: T.Group,
  x: number,
  z: number,
  positive: boolean,
  colour = positive ? colours.teal : colours.red,
) {
  const g = group(p, x, 0.14, z);
  cyl(g, 0, 0.075, 0, 0.34, 0.38, 0.15, colours.dark, 20);
  cyl(g, 0, 0.215, 0, 0.29, 0.31, 0.16, colour, 20);
  box(g, 0, 0.304, 0, 0.31, 0.026, 0.065, colours.cream);
  if (positive) box(g, 0, 0.304, 0, 0.065, 0.028, 0.31, colours.cream);
  return g;
}
export function labDeck(earth = false) {
  const root = earth ? new T.Group() : moonGround(true);
  if (earth) box(root, 0, -0.18, 0, 76, 0.36, 76, 0x89ae76);
  box(root, 0, 0.025, 0, 8.7, 0.115, 7.6, colours.metal);
  box(root, 0, 0.095, 0, 8.35, 0.075, 7.3, earth ? 0xc7c5a8 : 0x65718b);
  for (let i = 0; i < 16; i++)
    for (const z of [-3.48, 3.48])
      box(root, (i - 7.5) * 0.5, 0.14, z, 0.43, 0.024, 0.075, i % 2 ? colours.gold : colours.dark);
  for (const x of [-4.04, 4.04])
    for (let i = 0; i < 13; i++)
      box(root, x, 0.14, (i - 6) * 0.5, 0.075, 0.024, 0.43, i % 2 ? colours.gold : colours.dark);
  for (const x of [-3.8, 3.8]) {
    box(root, x, 0.43, -3.14, 0.48, 0.65, 0.55, colours.silver);
    box(root, x, 0.79, -3.14, 0.55, 0.11, 0.61, colours.tealDark);
    cyl(root, x, 0.86, -3.14, 0.08, 0.08, 0.15, colours.gold, 12);
  }
  return root;
}
export function rail(
  p: T.Group,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  y = 0.38,
  colour = colours.metal,
) {
  for (const [x, z] of [
    [x1, z1],
    [x2, z2],
  ])
    cyl(p, x!, y / 2, z!, 0.045, 0.06, y, colour, 10);
  line(p, new T.Vector3(x1, y, z1), new T.Vector3(x2, y, z2), 0.035, colour);
}
export function crate(p: T.Group, x: number, z: number, colour = colours.teal) {
  const g = group(p, x, 0.13, z);
  box(g, 0, 0.18, 0, 0.82, 0.35, 0.62, colours.dark);
  box(g, 0, 0.22, 0, 0.78, 0.26, 0.58, colour);
  for (const s of [-1, 1]) box(g, s * 0.33, 0.23, 0, 0.08, 0.32, 0.65, colours.silver);
  box(g, 0, 0.39, 0, 0.83, 0.08, 0.65, colours.cream);
  box(g, 0, 0.22, 0.324, 0.28, 0.065, 0.04, colours.gold);
  return g;
}
export function trolley(p: T.Group, x: number, z: number, colour = colours.teal) {
  const g = group(p, x, 0.12, z);
  box(g, 0, 0.16, 0, 1.12, 0.19, 0.78, colours.dark);
  box(g, 0, 0.27, 0, 1.08, 0.12, 0.78, colour);
  for (const wx of [-0.36, 0.36])
    for (const side of [-1, 1]) {
      cyl(g, wx, 0.13, side * 0.42, 0.16, 0.16, 0.12, colours.navy, 16).rotation.x = Math.PI / 2;
      cyl(g, wx, 0.13, side * 0.49, 0.065, 0.065, 0.04, colours.silver, 12).rotation.x = Math.PI / 2;
    }
  for (const side of [-1, 1])
    line(
      g,
      new T.Vector3(-0.52, 0.23, side * 0.24),
      new T.Vector3(-0.9, 0.64, side * 0.22),
      0.045,
      colours.metal,
    );
  line(g, new T.Vector3(-0.9, 0.64, -0.22), new T.Vector3(-0.9, 0.64, 0.22), 0.045, colours.cream);
  return g;
}
export function comms(p: T.Group, x: number, z: number, active: boolean) {
  const g = group(p, x, 0.14, z);
  box(g, 0, 0.57, 0, 1.36, 1.08, 0.38, colours.dark);
  box(g, 0, 0.65, 0.215, 1.14, 0.72, 0.06, active ? 0x92d8c6 : 0x4b596b, active ? 0x71bba9 : 0);
  box(g, 0, 0.13, 0.27, 1.18, 0.13, 0.63, colours.silver);
  for (let i = 0; i < 4; i++)
    box(g, (i - 1.5) * 0.24, 0.205, 0.37, 0.16, 0.04, 0.15, i % 2 ? colours.navy : colours.teal);
  for (const y of [0.36, 0.65, 0.94]) box(g, 0, y, -0.215, 1.05, 0.045, 0.05, colours.metal);
  return g;
}
export function ripple(p: T.Group, x: number, z: number, colour = colours.gold) {
  return [1, 2, 3].map((i) => ring(p, x, 0.19, z, 0.23 * i, 0.024, colour));
}
