import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { lunar } from '../src/worlds/valley/moon/lunar';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Bench } from '../src/worlds/valley/bay/glasshouse/types';

// 320px view: one world unit is about 31px across and 22px deep (a 45 degree look down).
const PX = 31, PZ = 22;
const toEye = new T.Vector3(0, 1, 1).normalize();
const sites = ['Ridge', 'Crater', 'Flat'];
const rounds = [0, 1, 2].flatMap((round) => [1, 2, 3].map((level) => [round, level] as const));

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillRect() {}, fillText() {} }) }) });
});
afterAll(() => vi.unstubAllGlobals());

function build(round: number, level: number, patch: Partial<Bench> = {}, plan: Record<string, number> = {}) {
  const brief = lunar.MO09!;
  const bench = { plan: { ...brief.initial(round, level), ...plan }, round, level, direct: false, tested: false, helped: false, complete: false, use: 0, plays: 0, edit() {}, play() {}, ...patch } as Bench;
  const frame = brief.frame(bench);
  frame.scene.updateMatrixWorld(true);
  return { frame, bench };
}
function all(root: T.Object3D, test: (o: T.Object3D) => boolean) {
  const found: T.Object3D[] = [];
  root.traverse((o) => { if (test(o)) found.push(o); });
  return found;
}
const named = (root: T.Object3D, name: string) => {
  const o = root.getObjectByName(name);
  expect(o, name).toBeTruthy();
  return o!;
};
const signs = (root: T.Object3D, text: string) => all(root, (o) => o.userData.reading === text && o instanceof T.Mesh);
const bounds = (o: T.Object3D) => new T.Box3().setFromObject(o);
const size = (o: T.Object3D) => bounds(o).getSize(new T.Vector3());
const centre = (o: T.Object3D) => bounds(o).getCenter(new T.Vector3());
function shown(o: T.Object3D | null): boolean {
  return !o || (o.visible && shown(o.parent));
}
function blocked(root: T.Object3D, label: T.Object3D) {
  const meshes = all(root, (o) => o instanceof T.Mesh && shown(o));
  const own = new Set(all(label, () => true));
  const b = bounds(label);
  const ray = new T.Raycaster();
  for (const u of [0.08, 0.3, 0.5, 0.7, 0.92])
    for (const v of [0.12, 0.5, 0.88]) {
      const from = new T.Vector3(T.MathUtils.lerp(b.min.x, b.max.x, u), b.max.y + 0.004, T.MathUtils.lerp(b.min.z, b.max.z, v));
      ray.set(from, toEye);
      const hit = ray.intersectObjects(meshes, false).find((h) => !own.has(h.object));
      if (hit) return `blocked at ${from.toArray().map((n) => n.toFixed(2))} by hit at ${hit.point.toArray().map((n) => n.toFixed(2))}`;
    }
  return '';
}
const labels = (root: T.Object3D) => [
  ...all(root, (o) => o instanceof T.Mesh && typeof o.userData.reading === 'string'),
  ...all(root, (o) => /^survey-(reading|need-\d|lamp|count)/.test(o.name)),
];

describe('MO09 survey legibility', () => {
  it('keeps the whole need board clear of anything standing in front of it on screen', () => {
    const { frame } = build(0, 1);
    const board = named(frame.scene, 'survey-need-board');
    const own = new Set(all(board, () => true));
    // 45 degree view: screen x is world x, screen height follows z - y.
    const rect = (o: T.Object3D) => { const b = bounds(o); return { x0: b.min.x, x1: b.max.x, s0: b.min.z - b.max.y, s1: b.max.z - b.min.y, top: b.max.y }; };
    const others = all(frame.scene, (o) => o instanceof T.Mesh && shown(o) && !own.has(o));
    const items = [signs(board, 'Need')[0]!, ...[0, 1].flatMap((j) => [signs(board, `Hour ${j + 1}`)[0]!, named(board, `survey-need-${j}`), named(board, `survey-lamp-${j}`)])];
    for (const item of items) {
      const a = rect(item), m = 0.08;
      const hits = others.map(rect).filter((o) => o.top > a.top && o.x0 < a.x1 + m && o.x1 > a.x0 - m && o.s0 < a.s1 + m && o.s1 > a.s0 - m);
      expect(hits, String(item.name || item.userData.reading)).toEqual([]);
    }
    disposeScene(frame.scene);
  });

  it('draws a centred one with an angled cap and a foot, leaving other digits alone', () => {
    const segments: Record<number, number> = { 0: 6, 2: 5, 3: 5, 4: 4 };
    let ones = 0;
    for (const [round, level] of rounds) {
      const { frame } = build(round, level, { direct: true });
      for (const cell of all(frame.scene, (o) => /^survey-(reading|need)-\d/.test(o.name))) {
        const digit = cell.children.find((c) => c instanceof T.Group)!;
        const n = cell.userData.reading as number;
        if (n !== 1) { expect(digit.children.length, `digit ${n}`).toBe(segments[n]); continue; }
        ones++;
        expect(Math.abs(centre(digit).x - centre(cell).x) * PX).toBeLessThanOrEqual(1);
        expect(size(digit).x * PX).toBeGreaterThanOrEqual(13);
        expect(digit.children.filter((c) => Math.abs(c.rotation.y) > 0.5).length).toBe(1);
        const foot = digit.children.reduce((a, b) => (centre(b).z > centre(a).z ? b : a));
        expect(size(foot).x * PX).toBeGreaterThanOrEqual(13);
        expect(Math.abs(centre(foot).x - centre(cell).x)).toBeLessThan(0.01);
      }
      disposeScene(frame.scene);
    }
    expect(ones).toBeGreaterThan(0);
  });

  it('names each site once, large enough, and labels hours in words', () => {
    const { frame } = build(0, 1);
    for (const name of sites) {
      const found = signs(frame.scene, name);
      expect(found.length, name).toBe(1);
      expect(size(found[0]!).z * PZ * (86 / 108)).toBeGreaterThanOrEqual(11.5);
    }
    for (const hour of ['Hour 1', 'Hour 2']) {
      const found = signs(frame.scene, hour);
      expect(found.length).toBe(4);
      for (const f of found) expect(size(f).z * PZ * (86 / 108)).toBeGreaterThanOrEqual(9);
    }
    expect(signs(frame.scene, '?').length).toBe(6);
    disposeScene(frame.scene);
  });

  it('shows large targets and readings in matching columns for every variant', () => {
    for (const [round, level] of rounds) {
      for (const patch of [{ direct: true }, {}] as Partial<Bench>[]) {
        const { frame } = build(round, level, patch, patch.direct ? {} : { observed: 7 });
        const readings: number[][] = [];
        for (let i = 0; i < 3; i++) {
          readings.push([0, 1].map((j) => named(frame.scene, `survey-reading-${i}-${j}`).userData.reading as number));
          const card = named(frame.scene, `survey-card-${i}`);
          const hours = ['Hour 1', 'Hour 2'].map((h) => signs(card, h)[0]!);
          for (let j = 0; j < 2; j++) {
            const cell = named(frame.scene, `survey-reading-${i}-${j}`);
            expect(centre(cell).x).toBeCloseTo(centre(hours[j]!).x, 2);
            expect(centre(cell).z).toBeGreaterThan(centre(hours[j]!).z);
          }
        }
        const need = [0, 1].map((j) => named(frame.scene, `survey-need-${j}`).userData.reading as number);
        const expected = lunar.MO09!.check({ site: 1, observed: 7 }, round, level);
        expect(readings.flat().every(Number.isInteger)).toBe(true);
        expect(expected.ok).toBe(readings[0]!.every((n, j) => n >= need[j]!));
        for (const s of [2, 3])
          expect(lunar.MO09!.check({ site: s, observed: 7 }, round, level).ok).toBe(readings[s - 1]!.every((n, j) => n >= need[j]!));
        expect(signs(frame.scene, '?').length).toBe(0);
        disposeScene(frame.scene);
      }
    }
  });

  it('keeps displays inside the old focus, clear of the lane and each other', () => {
    const { frame } = build(0, 1, { direct: true });
    const [fx, fz, w, d] = [0, -0.15, 9.2, 7.7]; // unchanged framing, so nothing shrinks on screen
    expect(frame.focus).toEqual([fx, fz, w, d]);
    const cards = [0, 1, 2].map((i) => bounds(named(frame.scene, `survey-card-${i}`)));
    const board = bounds(named(frame.scene, 'survey-need-board'));
    for (const b of [...cards, board]) {
      expect(b.min.x).toBeGreaterThanOrEqual(fx - w / 2);
      expect(b.max.x).toBeLessThanOrEqual(fx + w / 2);
      expect(b.min.z).toBeGreaterThanOrEqual(fz - d / 2);
      expect(b.max.z).toBeLessThanOrEqual(fz + d / 2);
    }
    for (const c of cards) {
      expect(c.min.z).toBeGreaterThanOrEqual(1.15);
      expect((c.max.x - c.min.x) * PX).toBeGreaterThanOrEqual(76);
    }
    expect(cards[0]!.max.x).toBeLessThan(cards[1]!.min.x);
    expect(cards[1]!.max.x).toBeLessThan(cards[2]!.min.x);
    for (let j = 0; j < 2; j++) {
      expect(size(named(frame.scene, `survey-need-${j}`)).z * PZ).toBeGreaterThanOrEqual(17);
      expect(size(named(frame.scene, `survey-reading-0-${j}`)).z * PZ).toBeGreaterThanOrEqual(17);
    }
    disposeScene(frame.scene);
  });

  it('keeps every label and lamp in clear sight through all states', () => {
    const states: [Partial<Bench>, Record<string, number>][] = [
      [{}, {}],
      [{ direct: true }, {}],
      ...[1, 2, 3].flatMap((site): [Partial<Bench>, Record<string, number>][] => [
        [{ tested: true }, { site, observed: 7 }],
        [{ complete: true }, { site, observed: 7 }],
        [{ complete: true, use: 1 }, { site, observed: 7 }],
        [{ complete: true, use: 2 }, { site, observed: 7 }],
      ]),
    ];
    for (const [patch, plan] of states) {
      const { frame } = build(0, 1, patch, plan);
      for (const t of [0, 0.6, 1.1, 1.6, 2.2, 4]) {
        frame.animate?.(t);
        frame.scene.updateMatrixWorld(true);
        for (const label of labels(frame.scene).filter(shown))
          expect(blocked(frame.scene, label), `${label.name || label.userData.reading} ${JSON.stringify([patch, plan, t])}`).toBe('');
      }
      disposeScene(frame.scene);
    }
  });

  it('lights the need-board lamp only for an hour that is met', () => {
    for (const [round, level] of rounds)
      for (const site of [1, 2, 3]) {
        const { frame } = build(round, level, { tested: true }, { site, observed: 7 });
        frame.animate?.(4);
        for (let j = 0; j < 2; j++) {
          const met = (named(frame.scene, `survey-reading-${site - 1}-${j}`).userData.reading as number) >= (named(frame.scene, `survey-need-${j}`).userData.reading as number);
          const lamp = named(frame.scene, `survey-lamp-${j}`) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
          expect(lamp.material.emissive.getHex() !== 0).toBe(met);
        }
        disposeScene(frame.scene);
      }
  });

  it('spaces the need board so no lamp or digit crowds the next word', () => {
    const { frame } = build(0, 1, { tested: true }, { site: 1, observed: 7 });
    const board = named(frame.scene, 'survey-need-board');
    const row = [
      signs(board, 'Need')[0]!,
      ...[0, 1].flatMap((j) => [signs(board, `Hour ${j + 1}`)[0]!, named(board, `survey-need-${j}`), named(board, `survey-lamp-${j}`)]),
    ].map(bounds);
    for (let i = 1; i < row.length; i++) expect((row[i]!.min.x - row[i - 1]!.max.x) * PX, `gap ${i}`).toBeGreaterThanOrEqual(3);
    expect((row[4]!.min.x - row[3]!.max.x) * PX).toBeGreaterThanOrEqual(18);
    expect(bounds(board).min.x).toBeGreaterThanOrEqual(-4.6);
    expect(bounds(board).max.x).toBeLessThanOrEqual(4.6);
    disposeScene(frame.scene);
  });

  it('keeps card digits off the edges and each other, with readable matching counts below', () => {
    for (const [round, level] of rounds) {
      const { frame } = build(round, level, { tested: true }, { site: 2, observed: 7 });
      for (let i = 0; i < 3; i++) {
        const card = bounds(named(frame.scene, `survey-card-${i}`));
        const digits = [0, 1].map((j) => bounds(named(frame.scene, `survey-reading-${i}-${j}`)));
        expect(digits[0]!.min.x - card.min.x).toBeGreaterThanOrEqual(0.2);
        expect(card.max.x - digits[1]!.max.x).toBeGreaterThanOrEqual(0.2);
        expect((digits[1]!.min.x - digits[0]!.max.x) * PX).toBeGreaterThanOrEqual(11);
        for (let j = 0; j < 2; j++) {
          const group = named(frame.scene, `survey-count-${i}-${j}`);
          const cells = group.children.filter((c) => c.name === 'survey-cell');
          expect(cells.length).toBe(named(frame.scene, `survey-reading-${i}-${j}`).userData.reading);
          for (const c of cells) {
            expect(size(c).x * PX).toBeGreaterThanOrEqual(7);
            expect(size(c).z * PZ).toBeGreaterThanOrEqual(5);
          }
          const b = bounds(group);
          expect(centre(group).x).toBeCloseTo((digits[j]!.min.x + digits[j]!.max.x) / 2, 2);
          expect((b.min.z - digits[j]!.max.z) * PZ).toBeGreaterThanOrEqual(2);
          expect(b.max.z).toBeLessThanOrEqual(card.max.z);
          expect(blocked(frame.scene, group)).toBe('');
        }
        expect(card.max.z).toBeLessThanOrEqual(3.7);
        expect(card.min.z).toBeGreaterThanOrEqual(1.15);
      }
      disposeScene(frame.scene);
    }
  });

  it('clears the need board once complete and leaves one short caption', () => {
    for (const site of [1, 2, 3])
      for (const use of [0, 1, 2]) {
        const { frame } = build(0, 1, { complete: true, use }, { site, observed: 7 });
        expect(shown(named(frame.scene, 'survey-need-board'))).toBe(false);
        const dome = frame.actions.find((a) => a.id === 'MO09-build-dome')!;
        const drive = frame.actions.find((a) => a.id === 'MO09-drive-survey')!;
        expect([dome.label, drive.label]).toEqual(['Build dome', 'Drive Scout']);
        for (const a of [dome, drive]) {
          expect(a.object && shown(a.object)).toBe(true);
          expect(a.disabled).toBeFalsy();
        }
        expect([dome.pin, drive.pin]).toEqual([true, false]);
        disposeScene(frame.scene);
      }
    const { frame } = build(0, 1);
    expect(shown(named(frame.scene, 'survey-need-board'))).toBe(true);
    disposeScene(frame.scene);
  });

  it('keeps action ids and both methods, in plain words', () => {
    for (const direct of [false, true]) {
      const { frame } = build(0, 1, { direct });
      expect(frame.actions.map((a) => a.id).sort()).toEqual(['MO09-read-1', 'MO09-read-2', 'MO09-read-3', 'MO09-site-1', 'MO09-site-2', 'MO09-site-3']);
      expect(JSON.stringify([frame.message, frame.actions.map((a) => a.label)])).not.toMatch(/peg/i);
      disposeScene(frame.scene);
    }
  });
});
