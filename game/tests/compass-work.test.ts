import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { lunar } from '../src/worlds/valley/moon/lunar';

function open(plan: object = {}, extra: object = {}) {
  const frame = (lunar as any).MO07.frame({
    plan: { col: 1, row: 1, ...plan }, round: 0, level: 1, direct: false, tested: false, helped: false,
    complete: false, plays: 0, use: 0, edit() {}, play() {}, ...extra,
  });
  frame.scene.updateMatrixWorld(true);
  return frame;
}

const bounds = (o: T.Object3D) => new T.Box3().setFromObject(o);
function arrows(root: T.Object3D) {
  const found: T.Object3D[] = [];
  root.traverse((o) => { if (o.name === 'arrow') found.push(o); });
  return found;
}
// World-space ends of a bar along its local z axis.
function ends(o: T.Object3D): [T.Vector3, T.Vector3] {
  const g = (o as T.Mesh).geometry;
  g.computeBoundingBox();
  const b = g.boundingBox!;
  return [b.min.z, b.max.z].map((z) => o.localToWorld(new T.Vector3(0, 0, z))) as [T.Vector3, T.Vector3];
}
function pointsTo(root: T.Object3D, dx: number, dz: number) {
  const f = new T.Vector3(dx, 0, dz).normalize(), side = new T.Vector3(-f.z, 0, f.x);
  const origin = root.getWorldPosition(new T.Vector3());
  const along = (p: T.Vector3) => p.clone().sub(origin).dot(f);
  const across = (p: T.Vector3) => p.clone().sub(origin).dot(side);
  const [shaft, ...wings] = root.children;
  const nose = Math.max(...ends(shaft!).map(along));
  expect(wings.length).toBe(2);
  const tips = wings.map((w) => {
    const [back, tip] = ends(w).sort((a, b) => along(a) - along(b)) as [T.Vector3, T.Vector3];
    expect(Math.abs(across(tip))).toBeLessThan(Math.abs(across(back)) / 2);
    expect(along(tip)).toBeGreaterThan(nose);
    return tip;
  });
  expect(tips[0]!.distanceTo(tips[1]!)).toBeLessThan(0.06 * root.scale.x);
}
// Bottom of the top object touches (or is barely set into) the support.
function rests(top: T.Object3D, support: T.Object3D) {
  const gap = bounds(top).min.y - bounds(support).max.y;
  expect(gap).toBeGreaterThan(-0.02);
  expect(gap).toBeLessThan(0.002);
}
const headings = [[1, 0], [-1, 0], [0, -1], [0, 1]] as const;

describe('MO07 direction and legibility', () => {
  it('pad arrows point their named way, are large and sit on the pad', () => {
    const f = open();
    expect(f.actions.map((a: any) => a.id)).toEqual([0, 1, 2, 3].map((i) => `MO07-move-${i}`));
    f.actions.forEach((a: any, i: number) => {
      const [glyph] = arrows(a.object);
      pointsTo(glyph!, headings[i]![0], headings[i]![1]);
      const s = bounds(glyph!).getSize(new T.Vector3());
      expect(Math.max(s.x, s.z)).toBeGreaterThan(0.85);
      rests(glyph!, a.object.children[0]);
      expect(bounds(a.object.children[0]).min.y).toBeLessThan(0.01);
    });
  });
  it('laid arrows follow east, north, west, south', () => {
    const f = open({ route: 214 });
    const laid = arrows(f.scene).filter((o) => o.parent === f.scene);
    expect(laid.length).toBe(4);
    [0, 2, 1, 3].forEach((h, i) => {
      pointsTo(laid[i]!, headings[h]![0], headings[h]![1]);
      const b = bounds(laid[i]!);
      expect(b.min.y).toBeLessThan(0.121);
      expect(b.max.y).toBeGreaterThan(0.125);
    });
  });
  it('compass arrow points north (top of map) and rests on the dial', () => {
    const compass = open().scene.getObjectByName('MO07-compass')!;
    const [glyph] = arrows(compass);
    pointsTo(glyph!, 0, -1);
    rests(glyph!, compass.children[0]!);
    expect(bounds(compass).min.y).toBeLessThan(0.01);
  });
  it('draws large, raised, contrasting letters clear of the grid', () => {
    const scene = open().scene;
    for (const c of 'NESWABCD12345' + 'E') {
      const glyphs: T.Object3D[] = [];
      scene.traverse((o: T.Object3D) => { if (o.name === `MO07-glyph-${c}`) glyphs.push(o); });
      expect(glyphs.length, c).toBeGreaterThan(0);
      for (const g of glyphs) {
        const b = bounds(g), support = g.parent!.children[0]!, s = bounds(support);
        expect(b.max.z - b.min.z).toBeGreaterThan(0.44);
        expect(b.min.y - s.max.y).toBeLessThan(0.002);
        expect(b.max.y).toBeGreaterThan(s.max.y);
        expect(b.min.x >= s.min.x && b.max.x <= s.max.x && b.min.z >= s.min.z && b.max.z <= s.max.z).toBe(true);
        const ink = (g.children[0] as any).material.color, back = (support as any).material.color;
        const lum = (k: T.Color) => 0.2126 * k.r + 0.7152 * k.g + 0.0722 * k.b + 0.05;
        expect(lum(ink) / lum(back)).toBeGreaterThan(4.5);
        // Outside the 5 by 5 grid and inside the framed width and height.
        expect(s.min.x >= 3.19 || s.max.x <= -3.19 || s.max.z <= -3.72).toBe(true);
        expect(Math.max(-s.min.x, s.max.x)).toBeLessThan(5.1);
        expect(s.min.z).toBeGreaterThan(-4.65);
      }
    }
  });
  it('keeps free-play captions short and lifted, without moving the route', () => {
    const done = open({ col: 3, row: 2 }, { complete: true });
    expect(done.actions.map((a: any) => a.id)).toEqual(['MO07-weave', 'MO07-panorama']);
    for (const a of done.actions as any[]) {
      expect(a.label.length).toBeLessThanOrEqual(11);
      expect(a.pinHeight).toBeGreaterThanOrEqual(2);
      expect(a.pinLeaderHeight).toBeGreaterThan(0);
    }
  });
});
