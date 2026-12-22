import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { lunar } from '../src/worlds/valley/moon/lunar';
import { disposeScene } from '../src/worlds/valley/stage';

// MO07 routes are base-5 digits: 1 east, 2 west, 3 north, 4 south.
const beacons = [
  { round: 0, plan: { col: 3, row: 2 }, at: [1.28, -0.53] },
  { round: 1, plan: { col: 1, row: 2 }, at: [-1.28, -0.53] },
  { round: 2, plan: { col: 3, row: 1 }, at: [1.28, 0.75] },
  // East, West, West: doubling back must turn on the spot.
  { round: 0, plan: { col: 0, row: 1, route: 37 } },
];
const samples = [
  { round: 0, plan: { route: 2, out: 30, home: 20 } },
  { round: 1, plan: { route: 2, out: 30, home: 20 } },
  { round: 1, plan: { route: 1, out: 30, home: 40 } },
  { round: 2, plan: { route: 2, out: 40, home: 30 } },
  // Runs out of charge one section short.
  { round: 0, plan: { route: 1, out: 30, home: 40 }, short: true },
];
type Mode = { complete: boolean; plays: number; use: number };
const first: Mode = { complete: true, plays: 0, use: 0 };
const modes: Mode[] = [
  { complete: false, plays: 0, use: 0 },
  first,
  { complete: true, plays: 1, use: 1 },
  { complete: true, plays: 2, use: 2 },
];

function open(id: 'MO07' | 'MO08', round: number, plan: object, mode: Mode) {
  const frame = lunar[id]!.frame({
    plan: { ...plan }, round, level: 1, direct: false, tested: true, helped: false,
    ...mode, edit() {}, play() {},
  });
  const rover = frame.scene.getObjectByName(`${id}-rover`)!;
  const cargo = frame.scene.getObjectByName('MO08-cargo');
  const wheels: T.Object3D[] = [];
  rover.traverse((o) => { if (o.type === 'Group' && o.children.length === 9) wheels.push(o); });
  const moving = new Set<T.Object3D>();
  rover.traverse((o) => moving.add(o));
  cargo?.traverse((o) => moving.add(o));
  const scenery: T.Object3D[] = [];
  frame.scene.traverse((o) => { if ((o as T.Mesh).isMesh && !moving.has(o)) scenery.push(o); });
  return { frame, rover, cargo, wheels, scenery };
}
function shown(o: T.Object3D) {
  let visible = o.visible;
  o.traverseAncestors((a) => (visible &&= a.visible));
  return visible;
}
// Each mesh as a box in its mover's own frame, so a turning rover keeps its true footprint.
function boxes(root: T.Object3D) {
  const list: { box: T.Box3; frame: T.Matrix4; yaw: number }[] = [];
  const inverse = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    const mesh = o as T.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
    list.push({ box, frame: root.matrixWorld, yaw: root.rotation.y });
  });
  return list;
}
// Separating axes between a yawed rover part and an upright obstacle box, with 2 cm tolerance.
function touches({ box, frame, yaw }: ReturnType<typeof boxes>[number], other: T.Box3) {
  const corners = [box.min.x, box.max.x].flatMap((x) => [box.min.z, box.max.z].map((z) => new T.Vector3(x, box.min.y, z).applyMatrix4(frame)));
  const target = [other.min.x, other.max.x].flatMap((x) => [other.min.z, other.max.z].map((z) => new T.Vector3(x, 0, z)));
  const scale = new T.Vector3().setFromMatrixScale(frame).y;
  const low = corners[0]!.y, high = low + (box.max.y - box.min.y) * scale;
  if (Math.min(high, other.max.y) - Math.max(low, other.min.y) < 0.02) return false;
  return [0, Math.PI / 2, yaw, yaw + Math.PI / 2].every((angle) => {
    const axis = new T.Vector3(Math.cos(angle), 0, -Math.sin(angle));
    const a = corners.map((v) => v.dot(axis)), b = target.map((v) => v.dot(axis));
    return Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b)) > 0.02;
  });
}
const turnBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function sample(id: 'MO07' | 'MO08', round: number, plan: object, mode: Mode) {
  const s = open(id, round, plan, mode);
  const problems = new Set<string>();
  const rest = s.rover.position.clone();
  let position: T.Vector3 | undefined, yaw = 0, spin = 0, load: T.Vector3 | undefined, rolled = 0;
  // The unanimated frame is the finished picture, so scenery bounds can be taken once.
  s.frame.scene.updateMatrixWorld(true);
  const bounds = s.scenery.map((o) => ({ o, b: new T.Box3().setFromObject(o) }));
  // Anything standing proud of the running surface is an obstacle.
  const obstacles = bounds.filter(({ b }) => b.max.y > 0.2);
  const floor = bounds.filter(({ b }) => b.min.y < 0.25).map(({ o }) => o);
  for (let i = 0; i <= 1000; i++) {
    s.frame.animate!(i / 60);
    s.frame.scene.updateMatrixWorld(true);
    const p = s.rover.position;
    if (position) {
      const moved = p.distanceTo(position), turned = turnBetween(s.rover.rotation.y, yaw);
      if (moved > 0.12) problems.add(`jump ${moved.toFixed(2)} at ${i}`);
      if (turned > 0.12) problems.add(`snap ${turned.toFixed(2)} at ${i}`);
      // Loops restart the wheel angle, so only count ordinary frame steps.
      const wheel = Math.abs(s.wheels[0]!.rotation.x - spin);
      if (moved + turned > 0.01) {
        rolled += wheel;
        if (wheel === 0) problems.add(`slide at ${i}`);
      }
    }
    position = p.clone();
    yaw = s.rover.rotation.y;
    spin = s.wheels[0]!.rotation.x;
    if (s.cargo) {
      const c = shown(s.cargo) ? s.cargo.position : undefined;
      if (c && load && c.distanceTo(load) > 0.12) problems.add(`cargo jump ${c.distanceTo(load).toFixed(2)} at ${i}`);
      load = c?.clone();
    }
    if (i % 8) continue;
    for (const wheel of s.wheels) {
      // Precise bounds: a loose box around a rolling wheel reads lower than its tread.
      const b = new T.Box3().setFromObject(wheel, true), c = b.getCenter(new T.Vector3());
      const cast = (dx: number, dz: number) => new T.Raycaster(new T.Vector3(c.x + dx, b.min.y + 0.12, c.z + dz), new T.Vector3(0, -1, 0))
        .intersectObjects(floor, false)[0];
      let hit = cast(0, 0);
      // A hairline seam between tiles is not a hole: try either side of it.
      if (!hit || b.min.y - hit.point.y > 0.03)
        hit = [cast(0.03, 0), cast(-0.03, 0), cast(0, 0.03), cast(0, -0.03)]
          .sort((a, z) => (z?.point.y ?? -9) - (a?.point.y ?? -9))[0];
      const gap = hit ? b.min.y - hit.point.y : 9;
      if (gap < -0.045 || gap > 0.03) {
        const under = new T.Box3().setFromObject(hit!.object), size = under.getSize(new T.Vector3()), mid = under.getCenter(new T.Vector3());
        problems.add(`tread on ${(hit!.object as any).geometry.type} at ${mid.toArray().map((n) => n.toFixed(2))} size ${size.toArray().map((n) => n.toFixed(2))}`);
      }
    }
    const bodies = [...boxes(s.rover), ...(s.cargo && shown(s.cargo) ? boxes(s.cargo) : [])];
    for (const { o, b } of obstacles) {
      // The sample stand and home locker receive the sample from above.
      if (shown(o) && bodies.some((body) => touches(body, b))) {
        const c = b.getCenter(new T.Vector3());
        const receiving = mode.use === 2 || i < 600;
        const holder = id === 'MO08' && receiving && s.cargo && boxes(s.cargo).some((body) => touches(body, b))
          && !boxes(s.rover).some((body) => touches(body, b));
        if (!holder) problems.add(`hit ${c.x.toFixed(1)},${c.y.toFixed(1)},${c.z.toFixed(1)}`);
      }
    }
  }
  const result = { problems: [...problems].slice(0, 8), rolled, rest, ...s };
  return result;
}

describe('MO07 beacon and MO08 sample motion', () => {
  for (const [id, cases] of [['MO07', beacons], ['MO08', samples]] as const)
    for (const [index, c] of cases.entries())
      for (const mode of modes) {
        if (mode.complete && (index === cases.length - 1)) continue;
        it(`${id} case ${index} complete=${mode.complete} use=${mode.use}: moves continuously on its treads and clear`, () => {
          const r = sample(id, c.round, c.plan, mode);
          expect(r.problems.slice(0, 3).join(' ; ')).toBe('');
          if (!(id === 'MO07' && mode.use === 2)) expect(r.rolled).toBeGreaterThan(5);
          disposeScene(r.frame.scene);
        });
      }

  it('gives reduced motion the same finished picture, with the beacon on its grid point', () => {
    for (const b of beacons.slice(0, 3)) {
      const s = open('MO07', b.round, b.plan, first);
      const still = s.rover.position.clone();
      const marker = s.frame.scene.getObjectByName('MO07-beacon')!;
      expect(marker.position.x).toBeCloseTo(b.at![0]!);
      expect(marker.position.z).toBeCloseTo(b.at![1]!);
      expect(Math.hypot(still.x - marker.position.x, still.z - marker.position.z)).toBeCloseTo(0.76);
      s.frame.animate!(0);
      expect(marker.visible).toBe(false);
      s.frame.animate!(60);
      expect(s.rover.position.distanceTo(still)).toBeLessThan(1e-6);
      expect(marker.visible).toBe(true);
      expect(marker.scale.y).toBe(1);
      disposeScene(s.frame.scene);
    }
  });

  it('collects the sample at the site and carries it all the way home', () => {
    for (const c of samples.slice(0, 4)) {
      const s = open('MO08', c.round, c.plan, first);
      const riding = () => Math.hypot(s.cargo!.position.x - s.rover.position.x, s.cargo!.position.z - s.rover.position.z);
      const still = s.cargo!.position.clone();
      expect(s.rover.position.x).toBeCloseTo(-2.65);
      expect(riding()).toBeLessThan(0.1);
      s.frame.animate!(0);
      expect(s.cargo!.position.x).toBeCloseTo(3.85);
      s.frame.animate!(60);
      expect(s.cargo!.position.distanceTo(still)).toBeLessThan(1e-6);
      disposeScene(s.frame.scene);
    }
  });

  it('keeps the long return lettering low, in front of its path and clear of other props', () => {
    for (const round of [0, 1, 2])
      for (const direct of [false, true]) {
        const frame = lunar.MO08!.frame({
          plan: {}, round, level: 1, direct, tested: false, helped: false,
          complete: false, plays: 0, use: 0, edit() {}, play() {},
        });
        frame.scene.updateMatrixWorld(true);
        const sign = frame.scene.getObjectByName('MO08-long-sign')!;
        const b = new T.Box3().setFromObject(sign);
        expect(b.max.y).toBeLessThan(0.2);
        // Long path: unit is 5.3 / bridge sections, 1.1 wide.
        const pathZ = -0.12 + 5.3 / (round === 2 ? 3 : 2);
        expect(b.min.z).toBeGreaterThan(pathZ + 0.55);
        const own = new Set<T.Object3D>();
        sign.traverse((o) => own.add(o));
        frame.scene.traverse((o) => {
          if (!(o as T.Mesh).isMesh || own.has(o)) return;
          const other = new T.Box3().setFromObject(o);
          if (other.max.y <= 0.2) return;
          const over = other.min.x < b.max.x && other.max.x > b.min.x && other.min.z < b.max.z && other.max.z > b.min.z;
          expect(over).toBe(false);
        });
        disposeScene(frame.scene);
      }
  });

  it('seats a larger sample on the rover without touching the mast, and hides it inside the locker', () => {
    const s = open('MO08', 0, samples[0]!.plan, { complete: true, plays: 2, use: 2 });
    s.frame.scene.updateMatrixWorld(true);
    const ball = s.frame.scene.getObjectByName('MO08-sample')!;
    const size = new T.Box3().setFromObject(ball, true).getSize(new T.Vector3());
    expect(size.y).toBeGreaterThan(0.4);
    const load = new T.Box3().setFromObject(s.cargo!, true);
    s.rover.traverse((o) => {
      if ((o as T.Mesh).isMesh && new T.Box3().setFromObject(o, true).max.y > load.min.y + 0.05)
        expect(new T.Box3().setFromObject(o, true).intersectsBox(load)).toBe(false);
    });
    s.frame.animate!(0);
    s.frame.animate!(1.34);
    s.frame.scene.updateMatrixWorld(true);
    expect(new T.Box3().setFromObject(s.cargo!, true).max.y).toBeLessThan(0.43);
    disposeScene(s.frame.scene);
  });

  it('counts a single spare energy unit in the singular', () => {
    const check = (round: number, plan: object) => lunar.MO08!.check(plan as any, round, 1).feedback;
    expect(check(0, samples[0]!.plan)).toContain('1 stored energy unit remains.');
    expect(check(1, samples[1]!.plan)).toContain('2 stored energy units remain.');
    expect(check(1, samples[2]!.plan)).toContain('0 stored energy units remain.');
  });

  it('repeats each replay from its parked pose', () => {
    for (const id of ['MO07', 'MO08'] as const)
      for (const use of [1, 2]) {
        const c = id === 'MO07' ? beacons[0]! : samples[0]!;
        const s = open(id, c.round, c.plan, { complete: true, plays: use, use });
        const parked = s.rover.position.clone(), yaw = s.rover.rotation.y;
        s.frame.animate!(5);
        expect(s.rover.position.distanceTo(parked)).toBeLessThan(1e-6);
        expect(turnBetween(s.rover.rotation.y, yaw)).toBeLessThan(1e-6);
        disposeScene(s.frame.scene);
      }
  });
});
