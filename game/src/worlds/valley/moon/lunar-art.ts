import * as T from 'three';
import {
  box,
  cyl,
  ball,
  group,
  line,
  moonGround,
  ring,
  solarPanel,
  planet,
  scoutBot,
  antenna,
  greenhouse,
  seedling,
  rover,
} from './art';
import { colours, labDeck, mark, plate, rail, action, ease } from './mission-art';
import { plaque } from '../bay/glasshouse/measure-art';

export {
  box,
  cyl,
  ball,
  group,
  line,
  ring,
  solarPanel,
  scoutBot,
  antenna,
  greenhouse,
  seedling,
  rover,
  colours,
  mark,
  plate,
  rail,
  action,
  ease,
  plaque,
};

export type Spot = readonly [number, number];
export const blueWater = 0x66b6d5;
export const amber = 0xeab853;

export function lunarSite(name: string, deck = true) {
  const scene = deck ? labDeck() : moonGround(true);
  scene.name = name;
  // Ridge markers, the distant Earth and spare habitat keep the bench situated
  // on the Moon even when the close camera is locked to the work.
  planet(scene, -4.7, 2.75, -7.55, 0.75, true);
  for (const side of [-1, 1]) {
    const module = group(scene, side * 5.3, 0, -4.8);
    box(module, 0, 0.16, 0, 1.85, 0.31, 1.04, colours.dark);
    box(module, 0, 0.73, 0, 1.6, 0.95, 0.92, colours.silver);
    box(module, 0, 1.22, 0, 1.7, 0.16, 1.02, colours.tealDark);
    box(module, 0, 0.82, 0.49, 0.86, 0.41, 0.05, colours.navy);
    box(module, 0, 0.82, 0.53, 0.65, 0.28, 0.025, 0x94dbd6);
    for (const x of [-0.54, 0.54]) cyl(module, x, 0.26, 0.58, 0.07, 0.07, 0.46, colours.metal);
    solarPanel(scene, side * 5.2, -6.45, true, 0.66);
  }
  return scene;
}

export function track(parent: T.Group, a: Spot, b: Spot, color = colours.track, width = 0.62, y = 0.14) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    length = Math.hypot(dx, dz);
  if (!length) return;
  const segment = box(parent, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, width, 0.05, length, color);
  segment.rotation.y = Math.atan2(dx, dz);
  return segment;
}

export function arrow(parent: T.Group, x: number, z: number, dx: number, dz: number, colour = colours.gold) {
  const root = group(parent, x, 0.23, z);
  root.rotation.y = Math.atan2(dx, dz);
  root.name = 'arrow';
  box(root, 0, 0, -0.05, 0.12, 0.06, 0.48, colour);
  // Each wing's forward end turns inward so the two meet at the tip (+z).
  box(root, -0.115, 0, 0.16, 0.105, 0.06, 0.3, colour).rotation.y = 0.73;
  box(root, 0.115, 0, 0.16, 0.105, 0.06, 0.3, colour).rotation.y = -0.73;
  return root;
}
export function beacon(parent: T.Group, x: number, z: number, active: boolean) {
  const root = group(parent, x, 0.12, z);
  cyl(root, 0, 0.1, 0, 0.23, 0.29, 0.17, colours.metal, 12);
  cyl(root, 0, 0.6, 0, 0.047, 0.057, 0.94, colours.navy, 12);
  box(root, 0, 0.96, 0, 0.35, 0.24, 0.24, active ? colours.teal : colours.orange);
  ball(root, 0, 1.12, 0, 0.1, active ? 0x8de6e2 : colours.gold, 12);
  return root;
}

export function chargeCells(parent: T.Group, x: number, z: number, stored: number) {
  const bank = group(parent, x, 0.12, z);
  box(bank, 0, 0.14, 0, 3.25, 0.26, 0.74, colours.dark);
  const cells: { core: ReturnType<typeof box>; terminal: ReturnType<typeof box> }[] = [];
  for (let i = 0; i < 6; i++) {
    const at = (i - 2.5) * 0.49;
    for (const side of [-1, 1])
      box(bank, at + side * .19, .52, 0, .06, .62, .48, colours.metal);
    box(bank, at, .52, -.22, .4, .62, .065, colours.silver);
    box(bank, at, .52, .215, .32, .56, .025, 0xbdd9dc, 0, .18);
    const core = box(bank, at, .53, -.01, .30, .49, .34, colours.teal, 0x177d82);
    box(bank, at, 0.86, 0, 0.24, 0.075, 0.28, colours.cream);
    const terminal = box(bank, at, .915, 0, .15, .055, .17, colours.dark);
    cells.push({ core, terminal });
    mark(bank, i + 1, at, 0.29, 0.35, 0.16, colours.navy);
  }
  function fill(n: number) {
    cells.forEach(({ core, terminal }, i) => {
      core.scale.y = i < n ? 1 : .105;
      core.position.y = i < n ? .53 : .307;
      terminal.material.color.setHex(i < n ? colours.gold : colours.dark);
    });
  }
  fill(stored);
  return { bank, fill };
}

export function measuringBottle(
  parent: T.Group,
  x: number,
  z: number,
  capacity: number,
  volume: number,
  width = 1.24,
) {
  const root = group(parent, x, 0.12, z);
  const height = 1.83;
  box(root, 0, 0.11, 0, width + 0.18, 0.22, 0.95, colours.dark);
  const frameColour = 0xbbd4df;
  for (const sx of [-1, 1]) {
    box(root, (sx * width) / 2, 0.25 + height / 2, 0, 0.08, height, 0.84, frameColour, 0, 0.4);
    for (const sz of [-1, 1])
      box(root, (sx * width) / 2, 0.25 + height / 2, sz * 0.43, 0.07, height, 0.075, colours.metal);
  }
  box(root, 0, 0.25 + height / 2, -0.44, width, height, 0.055, frameColour, 0, 0.32);
  const fluid = box(root, 0, 0.25 + height / 2, 0, width - 0.12, height, 0.76, blueWater, 0, 0.82);
  const marker = box(root, width / 2, 0.25, 0.43, 0.16, 0.08, 0.13, colours.gold);
  box(root, 0, 0.25 + height, 0, width + 0.1, 0.09, 0.91, colours.metal);
  cyl(root, 0, .25 + height + .085, 0, .24, .28, .13, colours.tealDark, 16);
  cyl(root, 0, .25 + height + .18, 0, .125, .16, .12, colours.silver, 16);
  cyl(root, 0, .25 + height + .24, 0, .11, .11, .06, colours.gold, 16);
  // Visible outlet under the vessel, with a handle an operator could turn.
  cyl(root, 0, .22, -.44, .1, .1, .27, colours.tealDark, 12).rotation.x = Math.PI / 2;
  ball(root, 0, .22, -.59, .12, colours.silver, 12);
  for (let n = 0; n <= capacity; n += 100) {
    const y = 0.25 + (n / capacity) * height;
    box(root, width / 2 + 0.1, y, 0.45, n % 200 === 0 ? 0.18 : 0.09, 0.025, 0.04, colours.cream);
    if (n % 200 === 0 || n === capacity) {
      const stamp = group(root, width / 2 + 0.34, y, 0.49);
      stamp.rotation.x = Math.PI / 2;
      mark(stamp, n, 0, 0, 0, 0.135, colours.navy);
    }
  }
  function fill(n: number) {
    const current = Math.max(0, Math.min(capacity, n));
    fluid.visible = current > 0;
    fluid.scale.y = Math.max(0.001, current / capacity);
    fluid.position.y = 0.25 + (height * current) / capacity / 2;
    marker.position.y = 0.25 + (height * current) / capacity;
  }
  fill(volume);
  return { root, fill };
}
