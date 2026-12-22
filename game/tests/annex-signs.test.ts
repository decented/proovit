import * as T from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { lunar } from '../src/worlds/valley/moon/lunar';
import type { Bench } from '../src/worlds/valley/bay/glasshouse/types';

beforeAll(() => {
  vi.stubGlobal('document', {
    createElement: () => {
      const canvas = { width: 0, height: 0, getContext: (): unknown => ctx };
      const ctx: object = new Proxy({} as Record<string, unknown>, {
        get: (o, k: string) => (k in o ? o[k] : () => ctx),
        set: (o, k: string, v) => { o[k] = v; return true; },
      });
      return canvas;
    },
  });
});
afterAll(() => { vi.unstubAllGlobals(); });

function open(plan: Record<string, number> = {}, patch: Partial<Bench> = {}) {
  const brief = lunar.MO12!;
  const bench = { plan: { ...brief.initial(0, 1), ...plan }, round: 0, level: 1, direct: false, tested: false, helped: false, requested: false, complete: false, use: 0, plays: 0, edit() {}, play() {}, ...patch } as Bench;
  const frame = brief.frame(bench);
  frame.scene.updateMatrixWorld(true);
  return frame;
}
type Frame = ReturnType<typeof open>;
const shown = (o: T.Object3D): boolean => o.visible && (!o.parent || shown(o.parent));
function faces(frame: Frame) {
  const found: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = [];
  frame.scene.traverse((o) => { if (o.userData.reading && shown(o)) found.push(o as T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>); });
  return found;
}
function camera(frame: Frame, width: number) {
  const [x, z, w, d] = frame.focus as [number, number, number, number];
  const height = 844, pitch = .83, focal = height * .89;
  const distance = (w / (width - 22)) * focal + d * .5 * Math.cos(pitch) + .37;
  const view = new T.PerspectiveCamera(2 * Math.atan(height / (2 * focal)) * 180 / Math.PI, width / height, .1, 200);
  view.position.set(x, .36 + distance * Math.sin(pitch), z + distance * Math.cos(pitch));
  view.lookAt(x, .36, z);
  view.updateMatrixWorld(true);
  return view;
}
// Painted letter size in screen pixels, from the 86px font on a 108px tall canvas.
function letters(face: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>, view: T.Camera, width: number) {
  const { width: w, height: h } = face.geometry.parameters;
  const at = (x: number, y: number) => {
    const p = face.localToWorld(new T.Vector3(x, y, 0)).project(view);
    return new T.Vector2(p.x * width / 2, p.y * 422);
  };
  const canvas = face.material.map!.image as { width: number };
  const corners = [at(-w / 2, -h / 2), at(w / 2, -h / 2), at(-w / 2, h / 2), at(w / 2, h / 2)];
  return {
    tall: at(0, -h / 2).distanceTo(at(0, h / 2)) * 86 / 108,
    wide: at(-w / 2, 0).distanceTo(at(w / 2, 0)) * 86 / canvas.width,
    reach: Math.max(...corners.map((c) => Math.abs(c.x))),
  };
}
const flat = (o: T.Object3D) => {
  const b = new T.Box3().setFromObject(o);
  return new T.Box2(new T.Vector2(b.min.x, b.min.z), new T.Vector2(b.max.x, b.max.z));
};
const overlap = (a: T.Box2, b: T.Box2) =>
  Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x) > .001 && Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y) > .001;

const states: [string, Record<string, number>, Partial<Bench>][] = [
  ['start', {}, {}], ['direct', {}, { direct: true }],
  ['short', { panels: 1, bank: 1 }, { tested: true }], ['spill', { panels: 3, bank: 1 }, { tested: true }],
  ['loose', { panels: 2, bank: 0 }, { tested: true, direct: true }], ['complete', { panels: 2, bank: 1 }, { complete: true }],
  ...[0, 1, 2, 3, 4].map((cardSite): [string, Record<string, number>, Partial<Bench>] => ['card ' + cardSite, { cardSite }, {}]),
];

describe('MO12 annex lettering at phone size', () => {
  it.each(states)('%s reads large, unclipped and without overlap', (_, plan, patch) => {
    const frame = open(plan, patch);
    const all = faces(frame);
    for (const width of [320, 390]) {
      const view = camera(frame, width);
      for (const face of all) {
        const text = face.userData.reading as string;
        const size = letters(face, view, width);
        expect(size.reach, text + ' clipped').toBeLessThan(width / 2 - 2);
        if (/^[123]$/.test(text)) continue;
        expect(size.tall, text + ' height').toBeGreaterThanOrEqual(12.5);
        expect(size.wide, text + ' width').toBeGreaterThanOrEqual(12.5);
      }
    }
    all.forEach((a, i) => all.slice(i + 1).forEach((b) =>
      expect(overlap(flat(a), flat(b)), a.userData.reading + ' over ' + b.userData.reading).toBe(false)));
  });

  it.each([0, 1])('puts connection status %i on the large pin, without a tiny tag', (bank) => {
    for (const direct of [false, true]) {
      const frame = open({ bank }, { direct });
      const pin = frame.actions.find((a) => a.id === 'MO12-bank')!;
      expect(pin.label).toBe(bank ? 'Bank linked. Unplug?' : 'Bank loose. Clip in');
      expect(faces(frame).map((f) => f.userData.reading)).not.toEqual(expect.arrayContaining([bank ? 'Linked' : 'Loose']));
    }
  });

  it('keeps the loan card large and apart from the signs and other taps', () => {
    let seen = 0;
    for (const direct of [false, true]) for (const cardSite of [0, 1, 2, 3, 4]) {
      const frame = open({ cardSite, yield1: 0, yield2: 0 }, { direct });
      const loan = frame.actions.find((a) => a.id === 'MO12-loan-card');
      if (!loan) continue;
      seen++;
      const box = flat(loan.object!);
      expect(box.max.x - box.min.x).toBeGreaterThanOrEqual(2);
      for (const a of frame.actions) if (a !== loan) expect(overlap(box, flat(a.object!)), a.id).toBe(false);
      for (const face of faces(frame)) if (face.userData.reading !== 'Loan card')
        expect(overlap(box, flat(face)), face.userData.reading).toBe(false);
    }
    expect(seen).toBeGreaterThan(0);
  });
});
