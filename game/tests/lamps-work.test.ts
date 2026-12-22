import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { lunar } from '../src/worlds/valley/moon/lunar';
import type { Bench } from '../src/worlds/valley/bay/glasshouse/types';

// A recording canvas, so tests can read what the painted signs say.
beforeAll(() => {
  vi.stubGlobal('document', {
    createElement: () => {
      const canvas = { width: 0, height: 0, text: '', getContext: (): unknown => ctx };
      const ctx: object = new Proxy({} as Record<string, unknown>, {
        get: (o, k: string) => (k === 'fillText' ? (s: string) => { canvas.text = s; } : k in o ? o[k] : () => ctx),
        set: (o, k: string, v) => { o[k] = v; return true; },
      });
      return canvas;
    },
  });
});
afterAll(() => { vi.unstubAllGlobals(); });

function open(plan: Record<string, number> = {}, patch: Partial<Bench> = {}) {
  const brief = lunar.MO12!;
  const bench = { plan: { ...brief.initial(0, 1), ...plan }, round: 0, level: 1, direct: false, tested: false, helped: false, complete: false, use: 0, plays: 0, edit() {}, play() {}, ...patch } as Bench;
  const frame = brief.frame(bench);
  frame.scene.updateMatrixWorld(true);
  return frame;
}
const shown = (o: T.Object3D): boolean => o.visible && (!o.parent || shown(o.parent));
function named(root: T.Object3D, name: string) {
  const found: T.Object3D[] = [];
  root.traverse((o) => { if (o.name === name && shown(o)) found.push(o); });
  return found;
}
function signs(root: T.Object3D) {
  const found: { text: string; depth: number }[] = [];
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || !shown(o)) return;
    const image = (o.material as T.MeshBasicMaterial).map?.image as { text?: string } | undefined;
    if (image?.text) found.push({ text: image.text, depth: (o.geometry as T.PlaneGeometry).parameters.height });
  });
  return found;
}
const perHour = (root: T.Object3D, name: string) =>
  [1, 2, 3].map((n) => named(root.getObjectByName('mo12-hour-' + n) ?? new T.Group(), name).length);
function run(plan: Record<string, number>, time = 20) {
  const frame = open(plan, { tested: true });
  frame.animate!(0);
  frame.animate!(time);
  return frame.scene;
}

describe('MO12 phone legibility and feedback', () => {
  it('compares made with needed in every hour before testing', () => {
    const { scene } = open({ panels: 2 });
    expect(perHour(scene, 'mo12-made')).toEqual([2, 4, 0]);
    expect(perHour(scene, 'mo12-need')).toEqual([1, 1, 2]);
    const text = signs(scene).map((s) => s.text);
    for (const t of ['Hour 1', 'Hour 2', 'Dark', 'Each 1', 'Each 2']) expect(text).toContain(t);
    expect(perHour(scene, 'mo12-stored')).toEqual([0, 0, 0]);
    expect(text.join()).not.toMatch(/Short|Spill|fewest|Stored/);
  });

  it('paints numbers and choices at phone size', () => {
    for (const direct of [false, true]) {
      const all = signs(open({ panels: 2 }, { direct }).scene).filter((s) => /\d|Dark|Linked|Loose/.test(s.text));
      expect(all.length).toBeGreaterThan(8);
      for (const s of all) expect(s.depth, s.text).toBeGreaterThanOrEqual(0.54);
      for (const n of ['1', '2', '3']) expect(all.find((s) => s.text === n)!.depth).toBeGreaterThanOrEqual(0.7);
    }
  });

  it('paints card and choice signs well above 10px text', () => {
    // A sign face d units deep paints text about d * 22 * 86 / 108 px tall.
    for (const direct of [false, true]) {
      const all = signs(run({ panels: 1, bank: 1 })).concat(signs(open({ panels: 3 }, { direct }).scene))
        .filter((s) => /^(Hour|Dark|Each|Made|Need|Short|Spill|Store)|panel|\//.test(s.text));
      for (const s of all) expect(s.depth, s.text).toBeGreaterThanOrEqual(/^(Made|Need|Short|Spill|Store)/.test(s.text) ? 0.78 : 0.68);
    }
  });

  it('reveals stored cells hour by hour during a test', () => {
    const frame = open({ panels: 2, bank: 1 }, { tested: true });
    frame.animate!(0);
    expect(perHour(frame.scene, 'mo12-stored')).toEqual([1, 0, 0]);
    frame.animate!(1.3);
    expect(perHour(frame.scene, 'mo12-stored')).toEqual([1, 4, 0]);
    frame.animate!(2.6);
    expect(perHour(frame.scene, 'mo12-stored')).toEqual([1, 4, 2]);
  });

  it('shows where power is short or spilled', () => {
    const few = run({ panels: 1, bank: 1 });
    expect(perHour(few, 'mo12-short')).toEqual([0, 0, 1]);
    expect(signs(few).map((s) => s.text)).toContain('Short 1');
    const many = run({ panels: 3, bank: 1 });
    expect(perHour(many, 'mo12-spill')).toEqual([0, 1, 0]);
    expect(signs(many).map((s) => s.text)).toContain('Spill 1');
    const loose = run({ panels: 2, bank: 0 });
    expect(perHour(loose, 'mo12-spill')).toEqual([1, 1, 0]);
    expect(perHour(loose, 'mo12-short')).toEqual([0, 0, 1]);
  });

  it('keeps the bank cells in clear view, with no sign across its leads', () => {
    const { scene } = open({ panels: 2, bank: 1 }, { tested: true });
    expect(signs(scene).map((s) => s.text)).not.toContain('Stored energy');
    // 32px wide by 22px deep per unit: the camera looks down at about 43 degrees.
    const toCamera = new T.Vector3(0, 0.6875, 0.726).normalize();
    for (let i = 0; i < 6; i++) {
      const from = new T.Vector3(1.8 + (i - 2.5) * 0.49, 0.12 + 0.95, -2.2);
      const ray = new T.Raycaster(from, toCamera);
      const blockers = ray.intersectObject(scene, true).filter((h) => h.object instanceof T.Mesh && shown(h.object));
      expect(blockers.length, 'cell ' + (i + 1)).toBe(0);
    }
  });

  it('leaves every energy block and painted sign uncovered, even at full supply', () => {
    const toCamera = new T.Vector3(0, 0.6875, 0.726).normalize();
    for (const direct of [false, true]) {
      for (const plan of [{ panels: 3, bank: 1 }, { panels: 3, bank: 0 }, { panels: 0, bank: 0 }]) {
        const frame = open(plan, { direct, tested: true });
        frame.animate!(0);
        frame.animate!(20);
        frame.scene.updateMatrixWorld(true);
        const targets: T.Mesh[] = [];
        frame.scene.traverse((o) => {
          if (!(o instanceof T.Mesh) || !shown(o)) return;
          if (/^mo12-(made|need|stored)$/.test(o.name) || (o.material as T.MeshBasicMaterial).map) targets.push(o);
        });
        for (const target of targets) {
          const box = new T.Box3().setFromObject(target);
          const from = box.getCenter(new T.Vector3()).setY(box.max.y + 0.003);
          const hits = new T.Raycaster(from, toCamera).intersectObject(frame.scene, true)
            .filter((h) => h.object !== target && h.object instanceof T.Mesh && shown(h.object));
          const image = (target.material as T.MeshBasicMaterial).map?.image as { text?: string } | undefined;
          expect(hits.length, (image?.text ?? target.name) + ' at ' + from.toArray().map((n) => n.toFixed(2))).toBe(0);
        }
      }
    }
  });

  it('keeps every action id for both methods and the loan card', () => {
    const step = open().actions.map((a) => a.id);
    expect(step).toEqual(['MO12-panel-1', 'MO12-panel-2', 'MO12-panel-3', 'MO12-bank']);
    const direct = open({}, { direct: true }).actions.map((a) => a.id);
    expect(direct).toEqual(['MO12-bank', 'MO12-supply-0', 'MO12-supply-1', 'MO12-supply-2', 'MO12-supply-3']);
    expect(open({ yield1: 0, yield2: 0 }).actions.map((a) => a.id)).toContain('MO12-loan-card');
    const done = open({ panels: 2, bank: 1 }, { complete: true }).actions.map((a) => a.id);
    expect(done).toEqual(['MO12-drive-scout', 'MO12-move-pots']);
  });

  const bench = (plan: Record<string, number>, patch: Partial<Bench> = {}) =>
    ({ plan, round: 0, level: 1, direct: false, tested: true, helped: false, complete: false, use: 0, plays: 0, edit() {}, play() {}, ...patch }) as Bench;
  const words = (plan: Record<string, number>, patch: Partial<Bench> = {}) => ({
    hint: lunar.MO12!.hint(bench(plan, patch)),
    feedback: lunar.MO12!.check(plan, 0, 1).feedback,
  });
  const card = (panels: number, bank: number, yield1 = 1, yield2 = 2) => ({ panels, bank, cardSite: 0, yield1, yield2 });

  // The workshop sets helped after a miss or a clue request, and requested only for a request.
  const automatic = { tested: true, helped: true, requested: false };
  const asked = { tested: true, helped: true, requested: true };

  it('keeps the automatic clue after a miss short and open', () => {
    const w = words(card(1, 1), automatic);
    expect(w.feedback).toBe('At hour 3, lamps are short 1.');
    expect(w.hint).toBe('Need 2. Made 0, saved 1. What could change earlier?');
  });

  it('gives more support only when a clue is requested', () => {
    const w = words(card(1, 1), asked);
    expect(w.hint).toBe('Dark needs 2 but has 1. Day spare fills the bank. How could you save more?');
    expect(w.hint).not.toBe(words(card(1, 1), automatic).hint);
  });

  it('never gives away the fix or repeats the feedback after a miss', () => {
    for (const state of [automatic, asked]) {
      const w = words(card(1, 1), state);
      expect(w.hint).not.toMatch(/panel|add|short|hour 3/i);
    }
  });

  it('holds back the bank and spare-panel answers until a clue is requested', () => {
    const loose = words(card(1, 0), automatic);
    expect(loose.feedback).toBe('The bank lead is loose, so spare power is lost.');
    expect(loose.hint).toBe('How could the bank help in the Dark?');
    expect(words(card(1, 0), asked).hint).toBe('Clip in the bank lead. The bank saves spare power for night.');
    const extra = words(card(3, 1), automatic);
    expect(extra.feedback).toBe('Both lamps work, but try fewer panels.');
    expect(extra.hint).toMatch(/^\d saved at the end\. Is every panel needed\?$/);
    expect(words(card(3, 1), asked).hint).toBe('Keep the bank linked. Take a panel off, then test every hour again.');
  });

  it('does not repeat itself before there are panels or on a weak card', () => {
    const none = words(card(0, 0), automatic);
    expect(none.feedback).toBe('No panels yet, so no power is made.');
    expect(none.hint).toBe('Check the Each signs. How could you make power?');
    expect(words(card(0, 0), asked).hint).toBe('Each shows what a panel can make. Add a panel, then check Made.');
    const weak = words(card(1, 1, 0, 0), automatic);
    expect(weak.feedback).toBe('This card cannot sustain every lamp hour. Use the loan card.');
    expect(weak.hint).toBe('Tap Loan card for a new sky.');
  });

  it('keeps success words and targets', () => {
    const w = words(card(2, 1), automatic);
    expect(w.feedback).toBe('Both lamps work through the dark hour. The bank finishes with 2 stored energy units.');
    expect(w.hint).toBe('Every lamp hour is covered.');
    expect(lunar.MO12!.check(card(2, 1), 0, 1).skills).toEqual({ energy: true, groups: true });
  });

  it('never asks for fewer panels when one connected panel fails in hour 3', () => {
    for (const requested of [false, true]) {
      const w = words(card(1, 1), { helped: true, requested });
      expect(w.feedback).toContain('hour 3');
      expect(w.hint).toMatch(/2.*1/);
      expect(w.hint + w.feedback).not.toContain('fewer');
    }
  });

  it('keeps hint and feedback consistent on every card, without giving the count', () => {
    for (let y1 = 0; y1 <= 4; y1++) for (let y2 = 0; y2 <= 4; y2++) {
      const min = [1, 2, 3].find((n) => lunar.MO12!.check(card(n, 1, y1, y2), 0, 1).skills.energy);
      for (let panels = 0; panels <= 3; panels++) for (const bank of [0, 1]) for (const tested of [false, true]) for (const helped of [false, true]) for (const requested of [false, true]) {
        const w = words(card(panels, bank, y1, y2), { tested, helped, requested });
        const both = w.hint + ' ' + w.feedback;
        const at = JSON.stringify({ y1, y2, panels, bank, tested, helped, requested, ...w });
        expect(both, at).not.toMatch(/\b([123]|one|two|three) (solar )?panels?\b(?!’)/i);
        expect(w.hint.length, at).toBeLessThanOrEqual(110);
        expect(w.feedback.length, at).toBeLessThanOrEqual(110);
        if (min === undefined) {
          expect(w.hint, at).toMatch(/Loan card/);
          expect(w.feedback, at).toMatch(/loan card/i);
          expect(both, at).not.toContain('fewer');
        } else if (panels === 0) {
          expect(w.feedback, at).toContain('No panels');
          expect(both, at).not.toContain('fewer');
        } else if (!bank) {
          expect(w.feedback, at).toContain('bank lead');
          expect(w.hint, at).toContain('bank');
          expect(both, at).not.toContain('fewer');
        } else if (panels < min) {
          expect(w.feedback, at).toMatch(/hour [123]/);
          expect(both, at).not.toContain('fewer');
        } else if (panels > min) {
          expect(w.feedback, at).toContain('fewer');
          if (tested) expect(w.hint, at).toMatch(requested ? /Take a panel off/ : /Is every panel needed/);
          else expect(w.hint, at).not.toContain('fewer');
        } else {
          expect(w.feedback, at).toContain('Both lamps');
          expect(both, at).not.toContain('fewer');
        }
      }
    }
  });

  it('teaches Each, Made and the bank, and grows when a clue is requested', () => {
    expect(open().message).toMatch(/Each.*Made.*bank/i);
    const before = { tested: false, helped: true };
    expect(words(card(1, 1), before).hint).toBe('Test to see what is saved for night.');
    expect(words(card(1, 1), { ...before, requested: true }).hint).toBe('Lamps use Made first. The bank saves the rest for night. Test each hour.');
  });

  const targetOf = (a: object) => Object.values(a).find((v): v is T.Object3D => v instanceof T.Object3D)!;
  const press = (a: object) => { for (const v of Object.values(a)) if (typeof v === 'function') (v as () => void)(); };

  it('uses a short title, short finish text and taps on the real Scout and crop bench', () => {
    expect(lunar.MO12!.title).toBe('Light the annex');
    const frame = open({ panels: 2, bank: 1 }, { complete: true });
    expect(frame.message).toBe('Tap Scout, the white robot in the ring, to drive right. Tap the greenhouse to move pots.');
    expect(frame.actions.map((a) => a.label)).toEqual(['Drive Scout', 'Move pots']);
    expect(frame.focus).toEqual([0, 1.95, 9.05, 10.3]);
    const text = signs(frame.scene).map((s) => s.text);
    expect(text).not.toContain('Drive');
    expect(text).not.toContain('Pots');
    expect(frame.scene.getObjectByName('mo12-drive')).toBeUndefined();
    expect(frame.scene.getObjectByName('mo12-pots')).toBeUndefined();
    const [scout, crop] = frame.actions.map(targetOf);
    expect(scout!.position.x).toBeCloseTo(-3.7);
    expect(scout!.position.z).toBeCloseTo(0.25);
    expect(scout!.scale.x).toBeCloseTo(0.68);
    const bounds = new T.Box3().setFromObject(crop!);
    expect(crop).not.toBe(frame.scene);
    expect(bounds.containsPoint(new T.Vector3(2.1, bounds.getCenter(new T.Vector3()).y, -0.27))).toBe(true);
    expect(bounds.max.z).toBeLessThan(1.2);
    expect(frame.scene.getObjectByName('benchCrop') ?? crop).toBe(crop);
  });

  it('plays the drive and the pot move from those taps', () => {
    const played: number[] = [];
    const play = (n?: number) => { played.push(n!); };
    const done = open({ panels: 2, bank: 1 }, { complete: true, play });
    done.actions.forEach(press);
    expect(played).toEqual([1, 2]);
    const drive = open({ panels: 2, bank: 1 }, { complete: true, use: 1, plays: 1 });
    const scout = targetOf(drive.actions[0]!);
    drive.animate!(0);
    expect(scout.position.x).toBeCloseTo(-3.7);
    drive.animate!(5);
    expect(scout.position.x).toBeCloseTo(4);
    const pots = open({ panels: 2, bank: 1 }, { complete: true, use: 2, plays: 1 });
    expect(pots.actions.map((a) => a.id)).toEqual(['MO12-drive-scout', 'MO12-move-pots']);
    const count = (root: T.Object3D) => { let n = 0; root.traverse(() => n++); return n; };
    expect(count(pots.scene)).toBeGreaterThan(count(done.scene));
  });

  it('uses plain short sentences with no semicolons or colons', () => {
    const all: string[] = [];
    for (const direct of [false, true]) all.push(open({}, { direct }).message);
    for (let panels = 0; panels <= 3; panels++) for (const bank of [0, 1]) for (const tested of [false, true]) for (const requested of [false, true]) {
      const w = words(card(panels, bank), { tested, helped: true, requested });
      all.push(w.hint, w.feedback);
    }
    for (const t of all) expect(t).not.toMatch(/[;:]|sunny spare|sunshine power|sockets or keys/i);
    expect(open().message).toBe('Each is one panel’s power. Made is the total power. The bank saves spare for night. Use the fewest panels.');
    expect(all.join(' ')).not.toMatch(/Made counts/);
    expect(open({}, { direct: true }).message).toContain('hour 1 and hour 2');
  });
});

describe('MO12 follow-up on phone clues, finish taps and card', () => {
  const benchFor = (plan: Record<string, number>, patch: Partial<Bench>) =>
    ({ plan, round: 0, level: 1, direct: false, tested: true, helped: true, requested: true, complete: false, use: 0, plays: 0, edit() {}, play() {}, ...patch }) as Bench;

  it('adds only a short lead before a requested clue', () => {
    for (const direct of [false, true]) for (let y1 = 0; y1 <= 4; y1++) for (let y2 = 0; y2 <= 4; y2++)
      for (let panels = 0; panels <= 3; panels++) for (const bank of [0, 1]) {
        const plan = { panels, bank, cardSite: 0, yield1: y1, yield2: y2 };
        const { message } = open(plan, { direct, tested: true, helped: true, requested: true });
        const combined = message + ' ' + lunar.MO12!.hint(benchFor(plan, { direct }));
        expect(combined.length, combined).toBeLessThan(100);
        expect(message, combined).toMatch(/^[^.;:]{1,24}\.$/);
        expect(combined).not.toMatch(/Each is|fewest/);
      }
  }, 20_000);

  it('keeps the full task intro until help has been given', () => {
    for (const tested of [false, true])
      expect(open({ panels: 1, bank: 1 }, { tested, helped: false, requested: false }).message).toContain('Each is one panel’s power.');
  });

  it('does not move or edit the plan when a clue is requested', () => {
    const plan = { panels: 1, bank: 1 };
    const edit = vi.fn();
    const a = open(plan, { tested: true, edit });
    const b = open(plan, { tested: true, helped: true, requested: true, edit });
    expect(b.actions.map((x) => x.id)).toEqual(a.actions.map((x) => x.id));
    expect(edit).not.toHaveBeenCalled();
  });

  it('draws no leader pins to Scout or the greenhouse after the solve', () => {
    for (const use of [0, 1, 2]) {
      const { actions } = open({ panels: 2, bank: 1 }, { complete: true, use, plays: use ? 1 : 0 });
      expect(actions.map((a) => [a.label, a.pin, Boolean(a.disabled)])).toEqual([['Drive Scout', false, false], ['Move pots', false, false]]);
    }
  });

  it('highlights both finish taps where the camera can see them', () => {
    const toCamera = new T.Vector3(0, 0.6875, 0.726).normalize();
    expect(named(open({ panels: 2 }).scene, 'mo12-tap')).toEqual([]);
    for (const use of [0, 1, 2]) {
      const frame = open({ panels: 2, bank: 1 }, { complete: true, use, plays: use ? 1 : 0 });
      frame.animate!(0);
      frame.animate!(8);
      frame.scene.updateMatrixWorld(true);
      for (const a of frame.actions) {
        const marks = named((a as unknown as { object: T.Object3D }).object, 'mo12-tap') as T.Mesh[];
        expect(marks.length, a.label).toBeGreaterThan(0);
        let clear = 0, total = 0;
        for (const mesh of marks) {
          // Bars are sampled along their top face, the ring at its vertices.
          const samples: T.Vector3[] = [];
          const points = mesh.geometry.getAttribute('position');
          if (mesh.geometry.type === 'TorusGeometry') {
            for (let i = 0; i < points.count; i++) samples.push(new T.Vector3().fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld));
          } else {
            const b = new T.Box3().setFromObject(mesh);
            for (let i = 0; i <= 10; i++) for (let j = 0; j <= 2; j++)
              samples.push(new T.Vector3(T.MathUtils.lerp(b.min.x, b.max.x, i / 10), b.max.y, T.MathUtils.lerp(b.min.z, b.max.z, j / 2)));
          }
          for (const from of samples) {
            from.addScaledVector(toCamera, 0.02);
            total++;
            const hits = new T.Raycaster(from, toCamera).intersectObject(frame.scene, true)
              .filter((h) => h.object instanceof T.Mesh && shown(h.object) && !marks.includes(h.object));
            if (!hits.length) clear++;
          }
        }
        expect(clear / total, a.label + ' use ' + use).toBeGreaterThan(0.6);
      }
    }
  });

  it('paints a short, large card name clear of every contact', () => {
    const names = ['Loan crater', 'Ridge field', 'Crater field', 'Flat field', 'Earth roof'];
    for (const direct of [false, true]) names.forEach((name, cardSite) => {
      const frame = open({ cardSite }, { direct });
      let face: T.Mesh | undefined;
      frame.scene.traverse((o) => { if (o.userData.reading === name) face = o as T.Mesh; });
      expect(face, name).toBeDefined();
      const size = (face!.geometry as T.PlaneGeometry).parameters;
      expect(size.height).toBeGreaterThanOrEqual(0.68);
      expect(size.width).toBeGreaterThanOrEqual(3);
      const sign = new T.Box3().setFromObject(face!).expandByVector(new T.Vector3(0, 1, 0));
      for (const a of frame.actions) {
        const target = new T.Box3().setFromObject((a as unknown as { object: T.Object3D }).object);
        expect(sign.intersectsBox(target), name + ' over ' + a.id).toBe(false);
      }
    });
  });
});

describe('MO12 after help and an edit', () => {
  const benchFor = (plan: Record<string, number>, patch: Partial<Bench>) =>
    ({ plan, round: 0, level: 1, direct: false, tested: false, helped: true, requested: false, complete: false, use: 0, plays: 0, edit() {}, play() {}, ...patch }) as Bench;

  it('stays concise without telling an untested result', () => {
    for (const direct of [false, true]) for (const requested of [false, true]) for (const [y1, y2] of [[0, 0], [1, 2], [2, 1], [4, 4]] as const) {
      const connected = new Set<string>();
      for (let panels = 0; panels <= 3; panels++) for (const bank of [0, 1]) {
        const plan = { panels, bank, cardSite: 0, yield1: y1, yield2: y2 };
        const patch = { direct, requested, tested: false, helped: true };
        const { message } = open(plan, patch);
        const combined = message + ' ' + lunar.MO12!.hint(benchFor(plan, patch));
        expect(combined.length, combined).toBeLessThan(100);
        expect(combined).not.toMatch(/Each is|fewest|Dark hour|saved power/);
        if (panels && bank) connected.add(message);
      }
      // The panel count changes the result, so it must not change the words.
      expect(connected.size).toBe(1);
    }
  });

  it('stays concise after an automatic clue, and keeps what the keys mean', () => {
    const patch = { helped: true, requested: false };
    expect(open({ panels: 1, bank: 1 }, { ...patch, tested: true }).message).toBe('Check the Dark hour.');
    expect(open({ panels: 1, bank: 1 }, { ...patch, tested: false }).message).toBe('Check your setup.');
    expect(open({ panels: 1, bank: 1 }, { ...patch, direct: true }).message).toBe('Keys show hour 1, 2.');
  });

  const toCamera = new T.Vector3(0, 0.6875, 0.726).normalize();
  const objectOf = (a: object) => (a as { object: T.Object3D }).object;
  const within = (o: T.Object3D | null, root: T.Object3D): boolean => !!o && (o === root || within(o.parent, root));

  it('takes a tap anywhere from the label to above the plug, and along the lead', () => {
    for (const direct of [false, true]) for (const bank of [0, 1]) {
      const frame = open({ panels: 2, bank }, { direct });
      const cable = objectOf(frame.actions.find((a) => a.id === 'MO12-bank')!);
      const targets = frame.actions.map(objectOf);
      const hit = (p: T.Vector3, at: string) => {
        const ray = new T.Raycaster(p.clone().addScaledVector(toCamera, 20), toCamera.clone().negate());
        const first = ray.intersectObjects(targets, true)[0];
        expect(within(first?.object ?? null, cable), at + ' bank ' + bank + ' direct ' + direct).toBe(true);
      };
      // u is height up the screen, measured on the ground plane.
      for (const x of [-0.6, -0.2, 0.2]) for (let u = 0.2; u <= 1.38; u += 0.04)
        hit(new T.Vector3(x, 0, -u / 0.6875), 'x ' + x + ' u ' + u.toFixed(2));
      const from = new T.Vector3(bank ? 0.04 : 0.32, 0.51, bank ? -0.68 : -0.85);
      const to = new T.Vector3(1.8, 0.43, -1.84);
      for (let i = 0; i <= 20; i++) hit(from.clone().lerp(to, i / 20), 'lead ' + i);
    }
  });
});
