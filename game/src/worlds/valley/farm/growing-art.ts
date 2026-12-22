import * as T from 'three';
import { sculptGeometry, type SculptData } from '@world/sculpt';
import flowerbed from '@world/sculpt/data/flowerbed.json';
import basketData from '@world/sculpt/data/basket.json';
import coinData from '@world/sculpt/data/farmCoin.json';
import daisies from '@world/sculpt/data/daisies.json';
import { neighbour } from '../village/market-art';
import {
  farmScene,
  animal,
  action,
  ease,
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
  stone,
  soil,
  leaf,
  metres,
  plaque,
  rod,
  wagon,
  seedPot,
  tray,
  bowl,
} from './care-art';

export {
  farmScene,
  animal,
  neighbour,
  action,
  ease,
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
  stone,
  soil,
  leaf,
  metres,
  plaque,
  rod,
  wagon,
  seedPot,
  tray,
  bowl,
};
export const gold = '#e8bd56',
  blue = '#7eb7c6',
  pink = '#cb786a',
  green = '#76a554';
export function sculpt(parent: T.Group, data: SculptData, x: number, y: number, z: number, scale = 1) {
  const root = group(parent, x, y, z);
  const obj = new T.Mesh(
    sculptGeometry(data, { detail: 'lite' }).clone(),
    new T.MeshLambertMaterial({ vertexColors: true }),
  );
  obj.scale.setScalar(scale);
  root.add(obj);
  return root;
}
export function flowers(parent: T.Group, x: number, z: number, scale = 0.6) {
  return sculpt(parent, flowerbed, x, 0.12, z, scale);
}
export function gardenFlower(parent: T.Group, x: number, z: number) {
  return sculpt(parent, daisies, x, 0.15, z, 0.78);
}
export function basket(parent: T.Group, x: number, z: number, scale = 1) {
  return sculpt(parent, basketData, x, 0.14, z, scale);
}
export function coin(parent: T.Group, x: number, z: number, value: number) {
  const root = sculpt(parent, coinData, x, 0.14, z, value === 2 ? 2.55 : 2.15);
  // The stamped denomination is a model-independent marking above the coin.
  metres(root, value, 0, 0.052, 0, 0.24);
  return root;
}
export function crop(parent: T.Group, key: number, x: number, y: number, z: number, scale = 1) {
  const root = group(parent, x, y, z);
  root.scale.setScalar(scale);
  if (key === 0) {
    const bean = new T.Mesh(
      new T.CapsuleGeometry(0.065, 0.33, 4, 10),
      new T.MeshStandardMaterial({ color: '#809f54' }),
    );
    bean.rotation.z = Math.PI / 2 - 0.24;
    root.add(bean);
    for (let i = -1; i <= 1; i++) cylinder(root, '#b7bd73', i * 0.095, 0.041, 0, 0.035, 0.027, 0.04, 8);
  } else if (key === 1) {
    for (let i = 0; i < 7; i++) {
      const leaf = new T.Mesh(
        new T.SphereGeometry(0.15, 10, 7),
        new T.MeshStandardMaterial({ color: i % 2 ? '#84aa53' : '#699b50' }),
      );
      const a = (i * Math.PI * 2) / 7;
      leaf.position.set(Math.cos(a) * 0.14, 0.13, Math.sin(a) * 0.14);
      leaf.scale.set(1, 0.38, 1.42);
      leaf.rotation.y = a;
      root.add(leaf);
    }
    cylinder(root, '#a8bd70', 0, 0.19, 0, 0.1, 0.14);
  } else {
    cylinder(root, green, 0, 0.17, 0, 0.026, 0.34);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const petal = new T.Mesh(
        new T.SphereGeometry(0.066, 8, 6),
        new T.MeshStandardMaterial({ color: i % 2 ? '#e69b70' : '#ecd28a' }),
      );
      petal.position.set(Math.sin(a) * 0.07, 0.34, Math.cos(a) * 0.07);
      root.add(petal);
    }
    cylinder(root, gold, 0, 0.36, 0, 0.046, 0.07);
  }
  return root;
}
export function gardenCell(parent: T.Group, x: number, z: number, size: number) {
  const tile = group(parent, x, 0.1, z);
  box(tile, darkWood, 0, 0.06, 0, size - 0.025, 0.12, size - 0.025);
  box(tile, soil, 0, 0.14, 0, size - 0.12, 0.06, size - 0.12);
  for (const side of [-1, 1]) {
    box(tile, '#b68a5e', side * (size / 2 - 0.045), 0.18, 0, 0.085, 0.14, size - 0.025);
    box(tile, '#b68a5e', 0, 0.18, side * (size / 2 - 0.045), size - 0.025, 0.14, 0.085);
  }
  return tile;
}
export function bee(parent: T.Group, x: number, z: number) {
  const root = group(parent, x, 0.77, z);
  const body = new T.Mesh(new T.SphereGeometry(0.13, 12, 8), new T.MeshStandardMaterial({ color: gold }));
  body.scale.set(1, 0.8, 1.35);
  root.add(body);
  for (const dz of [-0.063, 0.063]) cylinder(root, navy, 0, 0, dz, 0.12, 0.045).rotation.x = Math.PI / 2;
  const wings: T.Group[] = [];
  for (const side of [-1, 1]) {
    const wing = group(root, side * 0.1, 0.13, 0);
    const mesh = new T.Mesh(
      new T.SphereGeometry(0.1, 10, 7),
      new T.MeshStandardMaterial({ color: '#d5e8dd', transparent: true, opacity: 0.65 }),
    );
    mesh.scale.set(1.5, 0.26, 1);
    wing.add(mesh);
    wings.push(wing);
  }
  return {
    root,
    animate(t: number) {
      wings.forEach((w, i) => (w.rotation.z = Math.sin(t * 24 + i) * 0.48));
    },
  };
}
export function stall(parent: T.Group, x: number, z: number, width = 4.1) {
  const root = group(parent, x, 0.1, z);
  box(root, darkWood, 0, 0.29, 0, width, 0.55, 1.15);
  box(root, wood, 0, 0.62, 0, width + 0.15, 0.14, 1.25);
  for (const side of [-1, 1]) box(root, darkWood, side * (width / 2 - 0.1), 1.28, -0.49, 0.1, 2.35, 0.11);
  for (let i = 0; i < 8; i++)
    box(
      root,
      i % 2 ? cream : teal,
      ((i - 3.5) * width) / 8,
      2.35,
      -0.36,
      width / 8 + 0.025,
      0.09,
      1.25,
    ).rotation.x = -0.12;
  return root;
}
