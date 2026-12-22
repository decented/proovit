import * as T from 'three';
import type { Action } from '../valley/contract';
import {
  box,
  cylinder,
  group,
  cream,
  wood,
  darkWood,
  brass,
  teal,
  navy,
  red,
  steel,
  gold,
  warmRed,
  metres,
  plaque,
  rod,
  pip,
} from './mechanism-art';
export {
  box,
  cylinder,
  group,
  cream,
  wood,
  darkWood,
  brass,
  teal,
  navy,
  red,
  steel,
  gold,
  warmRed,
  metres,
  plaque,
  rod,
  pip,
  hall,
  wagon,
  deckLine,
} from './mechanism-art';
export function choose<T>(r: number, l: number, tiers: readonly (readonly T[])[]) {
  const tier = tiers[Math.max(0, Math.min(tiers.length - 1, l - 1))]!;
  return tier[Math.max(0, r) % tier.length]!;
}
export function int(n: number | undefined, def = 0) {
  return Number.isSafeInteger(n) ? n! : def;
}
export const centred = (i: number, n: number, s: number) => (i - (n - 1) / 2) * s;
export function ease(t: number) {
  const u = T.MathUtils.clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}
export function action(
  id: string,
  label: string,
  object: T.Group,
  run: () => void,
  pin = false,
  disabled = false,
  selected?: boolean,
  pinHeight = 0.36,
): Action {
  return { id, label, object, run, pin, instant: true, disabled, selected, pinHeight };
}
export function panel(p: T.Object3D, x: number, z: number, w: number, d: number, colour = wood) {
  const g = group(p, x, 0.13, z);
  box(g, darkWood, 0, 0.07, 0, w + 0.08, 0.15, d + 0.08);
  box(g, colour, 0, 0.16, 0, w, 0.11, d);
  for (const s of [-1, 1]) box(g, brass, s * (w / 2 - 0.05), 0.22, 0, 0.065, 0.06, d);
  return g;
}
export function knob(p: T.Object3D, x: number, z: number, more: boolean) {
  const g = group(p, x, 0.13, z);
  cylinder(g, navy, 0, 0.07, 0, 0.33, 0.15, 0.36, 16);
  cylinder(g, more ? teal : red, 0, 0.2, 0, 0.29, 0.16, 0.31, 16);
  box(g, cream, 0, 0.29, 0, 0.3, 0.028, 0.065);
  if (more) box(g, cream, 0, 0.29, 0, 0.065, 0.028, 0.3);
  return g;
}
export function arrow(
  p: T.Object3D,
  x: number,
  y: number,
  z: number,
  heading: number,
  colour = cream,
  size = 0.38,
) {
  const g = group(p, x, y, z);
  g.rotation.y = (-heading * Math.PI) / 2;
  box(g, colour, 0, 0, 0.055, 0.085, 0.035, size * 0.66);
  for (const s of [-1, 1])
    box(g, colour, s * 0.075, 0, -size * 0.22, 0.065, 0.035, size * 0.45).rotation.y = s * -0.7;
  return g;
}
export function labelNum(p: T.Object3D, n: number, x: number, y: number, z: number, size = 0.24) {
  box(p, navy, x, y, z, String(n).length * size * 0.81 + 0.13, 0.06, size * 1.28);
  return metres(p, n, x, y + 0.039, z, size, cream);
}
export function parcel(parent: T.Object3D, x: number, y: number, z: number) {
  const g = group(parent, x, y, z);
  box(g, '#c8a677', 0, 0.18, 0, 0.48, 0.36, 0.46);
  box(g, cream, 0, 0.18, 0.236, 0.075, 0.35, 0.025);
  box(g, cream, 0, 0.365, 0, 0.075, 0.025, 0.44);
  box(g, navy, 0.13, 0.24, 0.239, 0.16, 0.12, 0.03);
  for (const i of [-1, 1]) box(g, cream, 0.13 + i * 0.035, 0.24, 0.259, 0.017, 0.095, 0.02);
  return g;
}
export function tile(parent: T.Object3D, kind: number, x: number, z: number, scale = 1, filled = true) {
  const g = group(parent, x, 0.15, z);
  g.scale.setScalar(scale);
  box(g, navy, 0, 0.075, 0, 0.72, 0.15, 0.72);
  box(
    g,
    filled ? (kind === 1 ? teal : kind === 2 ? gold : kind === 5 ? warmRed : steel) : '#9da799',
    0,
    0.172,
    0,
    0.65,
    0.085,
    0.65,
  );
  if (kind === 1) arrow(g, 0, 0.224, 0, 0, cream, 0.48);
  else if (kind === 2 || kind === 5) {
    box(g, cream, 0, 0.23, 0, 0.27, 0.08, 0.28);
    box(g, darkWood, 0, 0.277, 0, 0.065, 0.025, 0.3);
    arrow(g, 0, 0.23, kind === 2 ? 0.18 : -0.18, kind === 2 ? 2 : 0, navy, 0.22);
  } else if (kind === 3 || kind === 4) {
    const dir = kind === 3 ? 1 : -1;
    box(g, cream, -dir * 0.08, 0.23, 0.07, 0.085, 0.04, 0.31);
    box(g, cream, 0, 0.23, -0.07, 0.25, 0.04, 0.09);
    arrow(g, dir * 0.08, 0.23, -0.07, dir, cream, 0.28);
  }
  return g;
}
export function crateLift(parent: T.Object3D, x: number, z: number, colour = teal) {
  const g = group(parent, x, 0.13, z);
  box(g, navy, 0, 0.1, 0, 0.89, 0.2, 0.75);
  box(g, colour, 0, 0.24, 0, 0.83, 0.1, 0.68);
  for (const a of [-0.31, 0.31]) box(g, cream, a, 0.3, 0, 0.045, 0.035, 0.61);
  return g;
}
