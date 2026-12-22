import { describe, expect, it } from 'vitest';
import { Mesh, Raycaster, TorusGeometry, Vector3, type Object3D } from 'three';
import { challenge, skillState } from '@core/session/practicalSkills';
import type { PlaceFrame } from '../src/worlds/valley/contract';
import { createMoon } from '../src/worlds/valley/moon';
import { restoreMoon } from '../src/worlds/valley/moon/model';

type P = [number, number];

describe('free relay steering discovery', () => {
  it('explains flying after docking, on return, and keeps the pulse challenge separate', () => {
    const first = steer();
    first.tap('new-orbit');
    const plan = first.save().orbit!;
    const p = steer({
      ...first.save(),
      orbit: { ...plan, sectors: 6, start: 3, target: 1, clockwise: false, pulses: 0, fired: null },
    });
    p.tap('pulse-2');
    p.tap('fire');
    expect(p.frame().message).toContain(
      '2 pulses reach station 2. Signal sent to Earth! Tap any station to fly there.',
    );

    const label = (id: string) =>
      [...p.frame().actions, ...(p.frame().tools ?? [])].find((a) => a.id === id)?.label;
    expect(label('new-orbit')).toBe('New pulse challenge');
    expect(label('relay-console')).toBe('New pulse challenge at the console');
    expect(label('relay-4')).toBe('Steer probe to station 4');

    p.tap('relay-4');
    expect(p.save().relay).toBe(3);
    expect(p.save().orbit).toBeNull();

    p.tap('moon-base');
    p.tap('orbit');
    expect(p.frame().message).toContain('Tap any station to fly there.');
    expect(label('new-orbit')).toBe('New pulse challenge');

    for (const id of ['new-orbit', 'relay-console']) {
      const again = steer(p.save());
      again.tap(id);
      expect(again.save().orbit).not.toBeNull();
      again.tap('moon-base');
      again.tap('orbit');
      expect(again.save().orbit).not.toBeNull();
    }
  });
});
const unit = 9.6 / (320 - 20);
const gap = 2 * unit;

function open(saved: unknown) {
  let snapshot = restoreMoon(saved);
  const render = createMoon({
    saved,
    gifts: { 'power-planet': 0 },
    reduced: true,
    challenge: (skill) => challenge(skillState({}, skill, 1)),
    redraw() {},
    change(next) {
      snapshot = restoreMoon(next);
    },
  });
  let frame: PlaceFrame = render();
  function tap(id: string) {
    const target = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
    expect(target, id).toBeDefined();
    target!.run();
    frame = render();
  }
  return { tap, frame: () => frame, save: () => snapshot };
}

function hull(points: P[]): P[] {
  const s = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: P, a: P, b: P) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: P[]) => {
    const out: P[] = [];
    for (const p of list) {
      while (out.length > 1 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(s), ...half([...s].reverse())];
}

// Screen-space convex outline of every mesh, for the camera at (0,35,26) looking at the origin.
function shapes(object: Object3D): P[][] {
  const out: P[][] = [];
  object.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const position = o.geometry.getAttribute('position');
    const points: P[] = [];
    for (let i = 0; i < position.count; i++) {
      const v = new Vector3().fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
      points.push([v.x, (26 * v.y - 35 * v.z) / Math.hypot(26, 35)]);
    }
    out.push(hull(points));
  });
  return out;
}

function apart(a: P[], b: P[], by: number) {
  return [a, b].some((poly) =>
    poly.some((p, i) => {
      const q = poly[(i + 1) % poly.length]!;
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (length < 1e-6) return false;
      const n: P = [(q[1] - p[1]) / length, (p[0] - q[0]) / length];
      const span = (s: P[]) => s.map((v) => v[0] * n[0] + v[1] * n[1]);
      const x = span(a),
        y = span(b);
      return Math.min(...y) - Math.max(...x) >= by || Math.min(...x) - Math.max(...y) >= by;
    }),
  );
}

function problems(frame: PlaceFrame, count: number, clockwise: boolean | null) {
  const { scene } = frame;
  scene.updateMatrixWorld(true);
  const found: string[] = [];
  const named = (name: string): P[][] => {
    const object = scene.getObjectByName(name);
    if (!object) {
      found.push(`missing ${name}`);
      return [];
    }
    return shapes(object);
  };
  const hits = (a: P[][], b: P[][]) => a.some((x) => b.some((y) => !apart(x, y, gap)));
  // The three indicator lamps are the only groups drawn at this scale.
  const lamps: Object3D[] = [];
  scene.traverse((o) => {
    if (o.scale.x === 0.56) lamps.push(o);
    if (o instanceof Mesh && o.geometry instanceof TorusGeometry && o.geometry.parameters.radius === 1)
      found.push('stray gold ring');
  });
  if (lamps.length !== 3) found.push(`expected 3 lamps, got ${lamps.length}`);
  if (lamps.flatMap(shapes).flat().some(([x]) => Math.abs(x) > 4.8)) found.push('lamp off screen');
  const others: [string, P[][]][] = [
    ['probe', named('relay-probe')],
    ['planet', named('relay-planet')],
  ];
  lamps.forEach((lamp, i) => others.push([`lamp-${i + 1}`, shapes(lamp)]));
  for (const action of frame.actions)
    if (action.id.startsWith('pulse-')) others.push([action.id, shapes(action.object!)]);
  for (let i = 1; i <= count; i++) others.push([`arrow-${i}`, named(`relay-arrow-${i}`)]);
  // Station discs and the gold goal ring: everything on the station except its number.
  const discs = Array.from({ length: count }, (_, i) => {
    const number = scene.getObjectByName(`station-number-${i + 1}`)!;
    return number.parent!.children.filter((c) => c !== number).flatMap(shapes);
  });
  discs.forEach((disc, i) => others.push([`station-${i + 1}`, disc]));
  const numbers = Array.from({ length: count }, (_, i) => named(`station-number-${i + 1}`));
  numbers.forEach((number, i) => {
    for (const [name, shape] of others) if (hits(number, shape)) found.push(`number ${i + 1} / ${name}`);
    numbers.forEach((other, j) => {
      if (j > i && hits(number, other)) found.push(`number ${i + 1} / number ${j + 1}`);
    });
    if (number.flat().some(([x]) => Math.abs(x) > 4)) found.push(`number ${i + 1} off board`);
  });
  for (let i = 0; i < count; i++) {
    const arrow = scene.getObjectByName(`relay-arrow-${i + 1}`);
    if (!arrow) continue;
    const a = ((i + 0.5) * Math.PI * 2) / count;
    const sign = clockwise === false ? -1 : 1;
    // The geometry itself must have one leading point and a wide trailing edge.
    const mesh = arrow as Mesh;
    const heading = new Vector3(Math.cos(a) * sign, 0, Math.sin(a) * sign);
    const side = new Vector3(-heading.z, 0, heading.x);
    const centre = arrow.getWorldPosition(new Vector3());
    const position = mesh.geometry.getAttribute('position');
    const local = Array.from({ length: position.count }, (_, k) =>
      new Vector3().fromBufferAttribute(position, k).applyMatrix4(arrow.matrixWorld).sub(centre),
    );
    const along = local.map((v) => v.dot(heading));
    const width = (at: number) => {
      const across = local.filter((_, k) => Math.abs(along[k]! - at) < 0.01).map((v) => v.dot(side));
      return Math.max(...across) - Math.min(...across);
    };
    if (width(Math.max(...along)) > 0.01 || width(Math.min(...along)) < 0.3)
      found.push(`arrow ${i + 1} heading`);
    const points = shapes(arrow).flat();
    const size = (k: 0 | 1) =>
      (Math.max(...points.map((p) => p[k])) - Math.min(...points.map((p) => p[k]))) / unit;
    if (Math.max(size(0), size(1)) < 14 || Math.min(size(0), size(1)) < 10) found.push(`arrow ${i + 1} small`);
    discs.forEach((disc, j) => {
      if (hits(disc, shapes(arrow))) found.push(`arrow ${i + 1} / station ${j + 1}`);
    });
  }
  return found;
}

function board(sectors: number, start: number, clockwise: boolean) {
  const first = open(undefined);
  first.tap('launch');
  first.tap('land-moon');
  first.tap('orbit');
  const saved = first.save();
  const p = open({
    ...saved,
    relaySectors: sectors,
    orbit: {
      ...saved.orbit!,
      sectors,
      start,
      target: (start + 2) % sectors,
      clockwise,
      pulses: sectors - 1,
      fired: null,
    },
  });
  p.tap('launch');
  p.tap('land-moon');
  p.tap('orbit');
  expect(p.save().orbit).toMatchObject({ sectors, start, clockwise });
  return p;
}

describe('relay station visibility at 320', () => {
  it.each([4, 6, 8])('keeps numbers and arrows readable at every stop (%i sectors)', (sectors) => {
    const found: string[] = [];
    for (const clockwise of [true, false])
      for (let start = 0; start < sectors; start++)
        for (const problem of problems(board(sectors, start, clockwise).frame(), sectors, clockwise))
          found.push(`${clockwise ? 'cw' : 'ccw'} stop ${start + 1}: ${problem}`);
    expect(found).toEqual([]);
  });
  it.each([4, 6, 8])('stays readable during free steering (%i sectors)', (sectors) => {
    const p = board(sectors, 0, true);
    p.tap('pulse-2');
    p.tap('fire');
    p.tap('moon-base');
    p.tap('orbit');
    const found: string[] = [];
    for (let i = 1; i <= sectors; i++) {
      p.tap(`relay-${i}`);
      expect(p.save().relay).toBe(i - 1);
      found.push(...problems(p.frame(), sectors, null).map((problem) => `stop ${i}: ${problem}`));
    }
    expect(found).toEqual([]);
  });
});

const parkedSave = () => {
  const fresh = restoreMoon(undefined);
  return { ...fresh, relay: 0, relaySectors: 6 as const, orbit: null, visits: { ...fresh.visits, orbit: 1 } };
};

function steer(saved: unknown = parkedSave(), reduced = false) {
  let snapshot = restoreMoon(saved);
  const render = createMoon({
    saved,
    gifts: { 'power-planet': 0 },
    reduced,
    challenge: (skill) => challenge(skillState({}, skill, 1)),
    redraw() {},
    change(next) {
      snapshot = restoreMoon(next);
    },
  });
  let frame: PlaceFrame = render();
  function redraw() {
    frame = render();
  }
  function tap(id: string) {
    const target = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
    expect(target, id).toBeDefined();
    target!.run();
    redraw();
  }
  tap('launch');
  tap('land-moon');
  tap('orbit');
  return { tap, redraw, frame: () => frame, save: () => snapshot };
}

// Fractional station index of the probe, read from its heading.
function at(frame: PlaceFrame, sectors = 6): number {
  const scene = Object.values(frame).find(
    (v): v is Object3D => (v as { isObject3D?: boolean } | null)?.isObject3D === true,
  );
  const craft = scene?.getObjectByName('relay-probe');
  expect(craft).toBeDefined();
  const s = (-craft!.rotation.y * sectors) / (Math.PI * 2);
  const wrapped = ((s % sectors) + sectors) % sectors;
  return wrapped > sectors - 1e-6 ? 0 : wrapped;
}

describe('relay station touch targets', () => {
  const view = new Vector3(0, -35, -26).normalize();
  const right = new Vector3(1, 0, 0);
  const up = new Vector3(0, 26, -35).normalize();

  // The action a tap picks, `dx`/`dy` CSS px (right/up) from a world point at 320 (31px per unit).
  function pick(frame: PlaceFrame, centre: Vector3, dx: number, dy: number) {
    const aim = centre
      .clone()
      .addScaledVector(right, dx / 31)
      .addScaledVector(up, dy / 31);
    const ray = new Raycaster(aim.addScaledVector(view, -100), view);
    let best: { id: string; distance: number } | undefined;
    for (const action of frame.actions) {
      if (!action.object) continue;
      action.object.updateWorldMatrix(true, true);
      const walk = (o: Object3D) => {
        if (!o.visible) return;
        for (const hit of ray.intersectObject(o, false))
          if (!best || hit.distance < best.distance)
            best = { id: action.id, distance: hit.distance };
        o.children.forEach(walk);
      };
      walk(action.object);
    }
    return best?.id;
  }

  function centres(frame: PlaceFrame, i: number) {
    const point = frame.actions.find((a) => a.id === `relay-${i}`)!.object!;
    point.updateWorldMatrix(true, true);
    const number = point.getObjectByName(`station-number-${i}`)!;
    return [point.getWorldPosition(new Vector3()), number.getWorldPosition(new Vector3())] as const;
  }

  for (const sectors of [6, 8] as const) {
    it(`takes a 14px touch on every plate and disc of ${sectors} without theft`, () => {
      const frame = steer({ ...parkedSave(), relaySectors: sectors }).frame();
      const wrong: string[] = [];
      for (let i = 1; i <= sectors; i++)
        centres(frame, i).forEach((centre, part) => {
          for (let turn = -1; turn < 8; turn++) {
            const r = turn < 0 ? 0 : 14;
            const a = (turn * Math.PI) / 4;
            const got = pick(frame, centre, r * Math.cos(a), r * Math.sin(a));
            if (got !== `relay-${i}`)
              wrong.push(`${i} ${part ? 'plate' : 'disc'} turn ${turn}: ${got}`);
          }
        });
      expect(wrong).toEqual([]);
    });
  }

  it('takes the replayed tap above numeral 3 but stays small', () => {
    const frame = steer().frame();
    const [, plate] = centres(frame, 3);
    expect(pick(frame, plate, 0, 10)).toBe('relay-3');
    expect(pick(frame, plate, 0, 17)).toBeUndefined();
    expect(pick(frame, plate, 0, 22)).toBeUndefined();
    expect(pick(frame, plate, 17, 0)).toBeUndefined();
  });

  it('offers no station touch targets while a course is being solved', () => {
    const frame = board(6, 0, true).frame();
    expect(frame.actions.filter((a) => /^relay-\d+$/.test(a.id))).toEqual([]);
  });
});

describe('relay free steering', () => {
  it('uses a timeless message and saves the destination at once', () => {
    const p = steer();
    p.tap('relay-4');
    expect(p.save().relay).toBe(3);
    expect(p.frame().message).toContain('Station 4 selected. Tap another station to steer.');
    p.frame().animate?.(5);
    expect(at(p.frame())).toBeCloseTo(3);
  });
  it('steers from the last rendered fractional position', () => {
    const p = steer();
    p.tap('relay-4');
    p.frame().animate?.(0.9);
    expect(at(p.frame())).toBeCloseTo(1.5);
    p.tap('relay-6');
    expect(at(p.frame())).toBeCloseTo(1.5);
    p.frame().animate?.(0.9);
    expect(at(p.frame())).toBeCloseTo(3.25);
    p.frame().animate?.(1.8);
    expect(at(p.frame())).toBeCloseTo(5);
  });
  it('never laps when the same station is tapped', () => {
    const p = steer();
    p.tap('relay-4');
    p.frame().animate?.(0.9);
    p.tap('relay-4');
    expect(at(p.frame())).toBeCloseTo(1.5);
    p.frame().animate?.(0.9);
    expect(at(p.frame())).toBeCloseTo(2.25);
    p.frame().animate?.(1.8);
    p.tap('relay-4');
    p.frame().animate?.(0.9);
    expect(at(p.frame())).toBeCloseTo(3);
  });
  it('keeps its place across a redraw and ignores the replaced frame', () => {
    const p = steer();
    p.tap('relay-4');
    const old = p.frame();
    old.animate?.(0.9);
    p.redraw();
    expect(at(p.frame())).toBeCloseTo(1.5);
    old.animate?.(1.8);
    p.tap('relay-5');
    expect(at(p.frame())).toBeCloseTo(1.5);
  });
  it('parks after leaving and re-entering, whatever old frames do', () => {
    const p = steer();
    p.tap('relay-4');
    const old = p.frame();
    old.animate?.(0.9);
    p.tap('moon-base');
    old.animate?.(1);
    p.tap('orbit');
    old.animate?.(1.2);
    expect(at(p.frame())).toBeCloseTo(3);
    p.tap('relay-5');
    expect(at(p.frame())).toBeCloseTo(3);
  });
  it('is parked with reduced motion and after a restore', () => {
    const p = steer(parkedSave(), true);
    p.tap('relay-4');
    expect(at(p.frame())).toBeCloseTo(3);
    p.tap('relay-2');
    expect(at(p.frame())).toBeCloseTo(1);
    expect(at(steer(p.save()).frame())).toBeCloseTo(1);
  });
  it.each([
    [0, 2, 1, 'pulse reaches station 2. Add 1 pulse to dock at the gold relay.'],
    [5, 1, 3, 'pulses reach station 3. Remove 1 pulse to dock at the gold relay.'],
    [5, 1, 2, 'pulses reach station 2. Signal sent to Earth! Tap any station to fly there.'],
    [0, 1, 1, 'pulse reaches station 2. Signal sent to Earth! Tap any station to fly there.'],
  ])('states the route from %i to %i with %i fired', (start, target, pulses, rest) => {
    const first = steer();
    first.tap('new-orbit');
    const plan = first.save().orbit!;
    const p = steer(
      {
        ...first.save(),
        orbit: { ...plan, sectors: 6, start, target, clockwise: true, pulses, fired: null },
      },
      true,
    );
    p.tap('fire');
    expect(p.frame().message).toContain(`${pulses} ${rest}`);
  });
  it('handles a new anticlockwise plan and steering during its flight', () => {
    const first = steer();
    first.tap('relay-3');
    const stale = first.frame();
    first.tap('new-orbit');
    const plan = first.save().orbit!;
    const p = steer({
      ...first.save(),
      orbit: { ...plan, sectors: 6, start: 3, target: 1, clockwise: false, pulses: 0, fired: null },
    });
    stale.animate?.(0.9);
    expect(at(p.frame())).toBeCloseTo(3);
    p.tap('pulse-2');
    p.tap('fire');
    expect(p.frame().message).toContain('2 pulses reach station 2. Signal sent to Earth!');
    p.frame().animate?.(0.9);
    expect(at(p.frame())).toBeCloseTo(2);
    p.tap('relay-2');
    expect(at(p.frame())).toBeCloseTo(2);
    p.frame().animate?.(0.9);
    expect(at(p.frame())).toBeCloseTo(1.5);
    p.tap('relay-4');
    expect(at(p.frame())).toBeCloseTo(1.5);
    p.frame().animate?.(1.8);
    expect(at(p.frame())).toBeCloseTo(3);
  });
});
