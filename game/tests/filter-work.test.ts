import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { lunar } from '../src/worlds/valley/moon/lunar';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Bench } from '../src/worlds/valley/bay/glasshouse/types';

// 320px phone: about 17px per unit of depth; sign type is 86/108 of the sign depth.
const textPx = (depth: number) => depth * (86 / 108) * 17;
const names = ['Empty', 'Dust', 'Dry'];

function frameFor(o: Partial<Bench> = {}) {
  const round = o.round ?? 0, level = o.level ?? 1;
  const frame = lunar.MO11!.frame({
    plan: lunar.MO11!.initial(round, level), round, level, direct: false, tested: false,
    helped: false, complete: false, use: 0, plays: 0, edit() {}, play() {}, ...o,
  } as Bench);
  frame.scene.updateMatrixWorld(true);
  return frame;
}
const bounds = (o: T.Object3D) => new T.Box3().setFromObject(o, true);
function tagged(root: T.Object3D, key: string) {
  const found: T.Object3D[] = [];
  root.traverse((o) => { if (o.userData[key] !== undefined) found.push(o); });
  return found;
}
const signs = (root: T.Object3D) => tagged(root, 'sign').map((o) => o.userData.sign as string);
const size = (o: T.Object3D) => bounds(o).getSize(new T.Vector3());
const layouts = [0, 1, 2].flatMap((round) => [false, true].map((direct) => ({ round, direct })));

describe('MO11 legibility', () => {
  it.each(layouts)('has large, separate signs inside the view: %o', (layout) => {
    const frame = frameFor(layout);
    const all = tagged(frame.scene, 'sign');
    expect(all.length).toBeGreaterThanOrEqual(10);
    const [cx, cz, w, d] = frame.focus as number[];
    const boxes = all.map(bounds);
    boxes.forEach((b, i) => {
      expect(textPx(b.max.z - b.min.z)).toBeGreaterThanOrEqual(11);
      expect(b.min.x).toBeGreaterThanOrEqual(cx! - w! / 2);
      expect(b.max.x).toBeLessThanOrEqual(cx! + w! / 2);
      expect(b.min.z).toBeGreaterThanOrEqual(cz! - d! / 2);
      expect(b.max.z).toBeLessThanOrEqual(cz! + d! / 2);
      for (const other of boxes.slice(i + 1))
        expect(b.max.x > other.min.x && other.max.x > b.min.x && b.max.z > other.min.z && other.max.z > b.min.z).toBe(false);
    });
    disposeScene(frame.scene);
  });

  it('shows the repeat in order and where it left off', () => {
    const frame = frameFor();
    expect(signs(frame.scene)).toEqual(expect.arrayContaining(['1 Dust', '2 Dust', '3 Dry', 'Left off: 1', 'Dust', 'Empty']));
    disposeScene(frame.scene);
  });

  it('says how to cycle by touch, only while slots are tappable', () => {
    const help = 'Tap a slot: Empty → Dust → Dry ↻';
    for (const [o, shown] of [[{}, true], [{ direct: true }, false], [{ complete: true }, false]] as const) {
      const frame = frameFor(o);
      expect(signs(frame.scene).includes(help)).toBe(shown);
      disposeScene(frame.scene);
    }
    const frame = frameFor();
    expect(frame.message).toContain('Tap a slot');
    disposeScene(frame.scene);
  });

  it('draws large dust dots and dry bars on the cartridges', () => {
    const frame = frameFor({ plan: { slot0: 1, slot1: 2, slot2: 0, slot3: 0, slot4: 0 } });
    const marks = (n: number) => tagged(frame.actions.find((a) => a.id === 'MO11-slot-' + n)!.object!, 'mark');
    expect(marks(1).map((m) => m.userData.mark)).toEqual(['dot', 'dot', 'dot']);
    for (const m of marks(1)) expect(size(m).x).toBeGreaterThanOrEqual(0.3);
    expect(marks(2).map((m) => m.userData.mark)).toEqual(['bar', 'bar']);
    for (const m of marks(2)) expect(size(m).x).toBeGreaterThanOrEqual(0.18);
    expect(marks(3)).toEqual([]);
    disposeScene(frame.scene);
  });

  it.each([0, 1, 2])('draws every phase as five large marked tiles matching its label: round %i', (round) => {
    const edits: Record<string, number>[] = [];
    const frame = frameFor({ round, direct: true, edit: (p: Record<string, number>) => edits.push(p) } as Partial<Bench>);
    const phases = frame.actions.filter((a) => a.id.startsWith('MO11-phase-'));
    expect(phases).toHaveLength(3);
    const seen = new Set<string>();
    for (const phase of phases) {
      const tiles = tagged(phase.object!, 'symbol');
      expect(tiles).toHaveLength(5);
      for (const tile of tiles) {
        expect(size(tile).x).toBeGreaterThanOrEqual(1);
        const kinds = new Set(tagged(tile, 'mark').map((m) => m.userData.mark));
        expect([...kinds]).toEqual([tile.userData.symbol === 1 ? 'dot' : 'bar']);
      }
      const run = tiles.map((t) => names[t.userData.symbol as number]!).join(', ');
      expect(phase.label.endsWith(run)).toBe(true);
      seen.add(run);
    }
    expect(seen.size).toBe(3);
    disposeScene(frame.scene);
  });

  const states = [0, 1, 2].flatMap((round) => [false, true].flatMap((direct) => [false, true].map((tested) => ({ round, direct, tested }))));

  it.each(states)('keeps every sign clear of the rear corner posts: %o', (state) => {
    const frame = frameFor(state);
    for (const sign of tagged(frame.scene, 'sign')) {
      const b = bounds(sign);
      // Posts stand at x = +-3.8 (inner face 3.525) and hide whatever lies behind them.
      if (b.min.z >= -2.6) continue;
      expect(b.min.x, sign.userData.sign).toBeGreaterThanOrEqual(-3.4);
      expect(b.max.x, sign.userData.sign).toBeLessThanOrEqual(3.4);
    }
    disposeScene(frame.scene);
  });

  it.each([0, 1, 2])('separates the rear plaques: round %i', (round) => {
    const frame = frameFor({ round });
    const row = tagged(frame.scene, 'sign').filter((s) => { const c = bounds(s).getCenter(new T.Vector3()); return c.z < -1 && c.z > -3; }).map(bounds).sort((a, b) => a.min.x - b.min.x);
    expect(row).toHaveLength(4);
    for (let i = 1; i < row.length; i++) expect(row[i]!.min.x - row[i - 1]!.max.x).toBeGreaterThanOrEqual(0.25);
    disposeScene(frame.scene);
  });

  it('puts the Misted plaque in front of the window', () => {
    const frame = frameFor({ tested: true });
    const misted = tagged(frame.scene, 'sign').find((s) => s.userData.sign === 'Misted')!;
    expect(bounds(misted).min.z).toBeGreaterThan(0.2);
    disposeScene(frame.scene);
  });

  it.each([0, 1, 2])('frames the last-used cartridge in the repeat and the log: round %i', (round) => {
    const frame = frameFor({ round });
    const markers = tagged(frame.scene, 'marker');
    expect(markers).toHaveLength(2);
    for (const marker of markers) {
      expect(size(marker).x).toBeGreaterThanOrEqual(1.5);
      expect(bounds(marker).max.y).toBeGreaterThanOrEqual(0.4);
    }
    const at = (o: T.Object3D) => bounds(o).getCenter(new T.Vector3()).x;
    const previous = [0, 1, 1][round]!;
    const plaques = tagged(frame.scene, 'sign').filter((s) => /^[123] /.test(s.userData.sign));
    expect(at(markers[0]!)).toBeCloseTo(at(plaques[previous]!), 1);
    disposeScene(frame.scene);
  });

  it.each(states)('rests headings, help and status signs on a support: %o', (state) => {
    const frame = frameFor(state);
    const supports = tagged(frame.scene, 'support').map(bounds);
    const free = tagged(frame.scene, 'sign').filter((s) => /^(Repeat|Left off|Tap a slot|Misted)/.test(s.userData.sign));
    expect(free.length).toBeGreaterThanOrEqual(2);
    for (const sign of free) {
      const b = bounds(sign), c = b.getCenter(new T.Vector3());
      expect(supports.some((s) => s.min.y <= 0.14 && s.max.y >= b.min.y - 0.01 && s.min.x <= c.x && s.max.x >= c.x && s.min.z <= c.z && s.max.z >= c.z), sign.userData.sign).toBe(true);
    }
    disposeScene(frame.scene);
  });

  it('keeps keyboard and touch instructions short', () => {
    for (const direct of [false, true]) {
      const frame = frameFor({ direct });
      expect(frame.message.length).toBeLessThanOrEqual(120);
      disposeScene(frame.scene);
    }
  });

  it('keeps the slot controls cycling Empty, Dust, Dry', () => {
    for (const from of [0, 1, 2]) {
      const edits: unknown[] = [];
      const frame = frameFor({ plan: { slot0: from, slot1: 0, slot2: 0, slot3: 0, slot4: 0 }, edit: (p: unknown) => edits.push(p) } as Partial<Bench>);
      expect(frame.actions.map((a) => a.id)).toEqual([1, 2, 3, 4, 5].map((n) => 'MO11-slot-' + n));
      frame.actions[0]!.run();
      expect(edits).toEqual([{ slot0: (from + 1) % 3 }]);
      disposeScene(frame.scene);
    }
  });
});
