import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { expeditionRover, rover, sampleSite } from '../src/worlds/valley/moon/art';
import {
  Odometer,
  contactLift,
  driveTrip,
  ease,
  rollWheels,
  trackTop,
  tripSeconds,
  wheelCenterY,
  wheelRadius,
  type RoverRig,
} from '../src/worlds/valley/moon/rover-motion';

const TAU = Math.PI * 2;
const base: [number, number] = [-3.8, 2.65];
const crater: [number, number] = [4.15, 2.45];

function build(scale = 0.78, upgraded = false) {
  const scene = new T.Group();
  const rig = expeditionRover(scene, 0, 0, scale, upgraded);
  return { scene, rig };
}
function firstWheel(rig: RoverRig): T.Group {
  const wheel = rig.wheels[0];
  if (!wheel) throw new Error('rover has no wheels');
  return wheel;
}
function part(wheel: T.Group, index: number): T.Mesh {
  const child = wheel.children[index];
  if (!(child instanceof T.Mesh)) throw new Error(`missing wheel part ${index}`);
  return child;
}
function bounds(scene: T.Group, object: T.Object3D) {
  scene.updateMatrixWorld(true);
  return new T.Box3().setFromObject(object, true);
}
function meshes(root: T.Object3D) {
  const out: T.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof T.Mesh) out.push(o);
  });
  return out;
}
function angleGap(a: number, b: number) {
  const d = (((a - b) % TAU) + TAU) % TAU;
  return Math.min(d, TAU - d);
}
function allRolls(rig: RoverRig) {
  return rig.wheels.map((w) => w.rotation.x);
}

describe('helpers', () => {
  it('eases with zero speed at both ends and clamps', () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5, 12);
    expect(ease(-3)).toBe(0);
    expect(ease(9)).toBe(1);
    expect(ease(Number.NaN)).toBe(0);
    expect(ease(0.01)).toBeLessThan(0.001);
  });
  it('computes a scale-aware contact lift', () => {
    for (const s of [0.5, 0.78, 1, 2]) {
      expect((contactLift(s) + wheelCenterY - wheelRadius) * s).toBeCloseTo(trackTop, 12);
    }
    expect(contactLift(0)).toBe(0);
  });
});

describe.each([false, true])('rover() consumers keep their frame (upgraded=%s)', (upgraded) => {
  it('stays on the ground plane with the original silhouette', () => {
    const scene = new T.Group();
    const g = rover(scene, 2, 3, 0.78, upgraded);
    expect(g.parent).toBe(scene);
    expect(g.position.toArray()).toEqual([2, 0, 3]);
    expect(g.scale.x).toBe(0.78);
    const b = bounds(scene, g);
    expect(b.min.y).toBeCloseTo(0.02 * 0.78, 2);
    expect(b.max.y).toBeCloseTo(1.79 * 0.78, 2);
    const half = (b.max.x - b.min.x) / 2;
    expect(half).toBeGreaterThan(0.85 * 0.78);
    expect(half).toBeLessThan(0.9 * 0.78);
    const depth = b.max.z - b.min.z;
    // Rear tyre extends 0.63 + 0.28 behind centre. Headlights reach 0.8 + 0.12.
    expect(depth).toBeCloseTo((0.63 + 0.28 + 0.8 + 0.12) * 0.78, 3);
  });
  it('expedition variant has the same size, only lifted', () => {
    const scene = new T.Group();
    const plain = bounds(scene, rover(scene, 0, 0, 0.78, upgraded));
    const lifted = bounds(scene, expeditionRover(scene, 0, 0, 0.78, upgraded).root);
    expect(lifted.max.y - lifted.min.y).toBeCloseTo(plain.max.y - plain.min.y, 3);
    expect(lifted.max.x - lifted.min.x).toBeCloseTo(plain.max.x - plain.min.x, 6);
  });
});

describe.each([false, true])('expedition rover wheels (upgraded=%s)', (upgraded) => {
  it('keeps six wheels at the original axle positions', () => {
    const { rig } = build(0.78, upgraded);
    const spots = rig.wheels.map((w) => `${w.position.x},${w.position.y},${w.position.z}`).sort();
    const expected: string[] = [];
    for (const x of [-0.69, 0.69]) for (const z of [-0.63, 0, 0.63]) expected.push(`${x},${wheelCenterY},${z}`);
    expect(spots).toEqual(expected.sort());
  });

  it('stays inside the mesh budget and shares resources', () => {
    const { rig } = build(0.78, upgraded);
    for (const w of rig.wheels) expect(meshes(w).length).toBeLessThanOrEqual(10);
    const all = meshes(rig.root);
    expect(all.length).toBeLessThanOrEqual(72);
    expect(new Set(all.map((m) => m.geometry)).size).toBeLessThanOrEqual(20);
    expect(new Set(all.map((m) => m.material)).size).toBeLessThanOrEqual(20);
  });

  it('attaches hub, marker and lugs to the tire on the axle line', () => {
    const { scene, rig } = build(0.78, upgraded);
    for (const wheel of rig.wheels) {
      const tire = bounds(scene, part(wheel, 0));
      const hub = bounds(scene, part(wheel, 1));
      expect(hub.intersectsBox(tire)).toBe(true);
      expect(bounds(scene, part(wheel, 2)).intersectsBox(hub)).toBe(true);
      for (let i = 3; i < 9; i++) expect(bounds(scene, part(wheel, i)).intersectsBox(tire)).toBe(true);
      const hubMesh = part(wheel, 1);
      expect(hubMesh.position.y).toBe(0);
      expect(hubMesh.position.z).toBe(0);
      const wheelAt = wheel.getWorldPosition(new T.Vector3());
      const hubAt = hubMesh.getWorldPosition(new T.Vector3());
      expect(Math.sign(hubAt.x - wheelAt.x)).toBe(Math.sign(wheelAt.x));
    }
  });

  it('spins about the hub without moving it', () => {
    const { scene, rig } = build(0.78, upgraded);
    const hub = part(firstWheel(rig), 1);
    scene.updateMatrixWorld(true);
    const before = hub.getWorldPosition(new T.Vector3());
    rollWheels(rig, 1.234);
    scene.updateMatrixWorld(true);
    expect(hub.getWorldPosition(new T.Vector3()).distanceTo(before)).toBeLessThan(1e-9);
  });

  it.each([0.5, 0.78, 1, 1.4])('meets the track at scale %d, at rest and while rolling', (scale) => {
    const { scene, rig } = build(scale, upgraded);
    for (const wheel of rig.wheels) {
      const b = bounds(scene, wheel);
      expect(b.min.y).toBeGreaterThan(trackTop - 0.001);
      expect(b.min.y).toBeLessThan(trackTop + 0.001);
      expect((b.max.y - b.min.y) / 2).toBeCloseTo(wheelRadius * scale, 2);
      expect((b.max.y + b.min.y) / 2).toBeCloseTo((contactLift(scale) + wheelCenterY) * scale, 2);
    }
    expect(bounds(scene, rig.root).min.y).toBeGreaterThan(trackTop - 0.001);
    for (let i = 0; i < 48; i++) {
      rollWheels(rig, (i * TAU) / 48);
      for (const wheel of rig.wheels) {
        const low = bounds(scene, wheel).min.y;
        expect(low).toBeGreaterThan(trackTop - 0.0025 * scale);
        expect(low).toBeLessThan(trackTop + 0.013 * scale);
      }
    }
  });

  it('rolls forward along +z without slipping', () => {
    const { scene, rig } = build(0.78, upgraded);
    const lug = part(firstWheel(rig), 6);
    const odo = new Odometer(rig);
    odo.update();
    scene.updateMatrixWorld(true);
    const z0 = lug.getWorldPosition(new T.Vector3()).z;
    rig.root.position.z = 0.02;
    odo.update();
    scene.updateMatrixWorld(true);
    const z1 = lug.getWorldPosition(new T.Vector3()).z;
    expect(firstWheel(rig).rotation.x).toBeGreaterThan(0);
    // The tread point at the bottom is nearly stationary relative to the ground.
    expect(Math.abs(z1 - z0)).toBeLessThan(0.02 * 0.15);
    rig.root.position.z = 0;
    odo.update();
    expect(firstWheel(rig).rotation.x).toBeCloseTo(0, 9);
    rig.root.position.z = -0.02;
    odo.update();
    expect(firstWheel(rig).rotation.x).toBeLessThan(0);
  });

  it.each([0.5, 0.78, 1.5])('scales travelled distance to radians at scale %d', (scale) => {
    const { rig } = build(scale, upgraded);
    const odo = new Odometer(rig);
    odo.update();
    for (let i = 1; i <= 30; i++) {
      rig.root.position.z = i * 0.1;
      odo.update();
    }
    for (const roll of allRolls(rig)) expect(angleGap(roll, 3 / (wheelRadius * scale))).toBeLessThan(1e-6);
  });

  it('rolls forward for heading along +x and ignores sideways slide', () => {
    const { rig } = build(0.78, upgraded);
    const odo = new Odometer(rig);
    odo.update();
    rig.root.position.x = 0.5;
    odo.update();
    expect(firstWheel(rig).rotation.x).toBeCloseTo(0, 9);
    rig.root.rotation.y = Math.PI / 2;
    rig.root.position.x = 1;
    odo.update();
    expect(angleGap(firstWheel(rig).rotation.x, 0.5 / (wheelRadius * 0.78))).toBeLessThan(1e-9);
  });

  it('follows a steered arc by its arc length', () => {
    const { rig } = build(0.78, upgraded);
    const odo = new Odometer(rig);
    const steps = 60;
    const place = (i: number) => {
      const phi = ((i / steps) * Math.PI) / 2;
      rig.root.position.set(2 * Math.sin(phi), 0, 2 * Math.cos(phi));
      rig.root.rotation.y = Math.atan2(Math.cos(phi), -Math.sin(phi));
    };
    place(0);
    odo.update();
    for (let i = 1; i <= steps; i++) {
      place(i);
      odo.update();
    }
    expect(angleGap(firstWheel(rig).rotation.x, Math.PI / (wheelRadius * 0.78))).toBeLessThan(0.05);
  });

  it('does not spin on the first frame, even far from the origin', () => {
    const { rig } = build(0.78, upgraded);
    rig.root.position.set(5, 0, 7.65);
    const odo = new Odometer(rig);
    odo.update();
    for (const roll of allRolls(rig)) expect(roll).toBe(0);
    odo.update();
    for (const roll of allRolls(rig)) expect(roll).toBe(0);
    rig.root.position.z += 0.1;
    odo.update();
    expect(angleGap(firstWheel(rig).rotation.x, 0.1 / (wheelRadius * 0.78))).toBeLessThan(1e-9);
  });

  it('stops when idle and on repeated positions', () => {
    const { rig } = build(0.78, upgraded);
    const odo = new Odometer(rig);
    odo.update();
    rig.root.position.z = 0.5;
    odo.update();
    const rolled = allRolls(rig);
    expect(rolled[0]).toBeGreaterThan(0);
    for (let i = 0; i < 5; i++) odo.update();
    expect(allRolls(rig)).toEqual(rolled);
    rig.root.position.z = 0;
    odo.update();
    expect(angleGap(firstWheel(rig).rotation.x, 0)).toBeLessThan(1e-9);
  });

  it('treats a jump as an instant reset without spinning', () => {
    const { rig } = build(0.78, upgraded);
    const odo = new Odometer(rig);
    odo.update();
    rig.root.position.z = 0.1;
    odo.update();
    const rolled = firstWheel(rig).rotation.x;
    rig.root.position.set(20, 0, -15);
    odo.update();
    expect(firstWheel(rig).rotation.x).toBe(rolled);
    rig.root.position.z += 0.1;
    odo.update();
    expect(angleGap(firstWheel(rig).rotation.x, rolled + 0.1 / (wheelRadius * 0.78))).toBeLessThan(1e-9);
    rig.root.position.x = Number.NaN;
    odo.update();
    expect(Number.isNaN(firstWheel(rig).rotation.x)).toBe(false);
  });

  it('only rolls wheels: yaw and steering in place never spin, position and yaw are untouched', () => {
    const { rig } = build(0.78, upgraded);
    rig.root.position.set(1, 0, 2);
    const odo = new Odometer(rig);
    odo.update();
    const before = rig.root.position.clone();
    const children = rig.root.children.length;
    for (let i = 0; i < 10; i++) {
      rig.root.rotation.y += 0.3;
      odo.update();
    }
    const yaw = rig.root.rotation.y;
    odo.update();
    for (const roll of allRolls(rig)) expect(roll).toBe(0);
    expect(rig.root.position.equals(before)).toBe(true);
    expect(rig.root.rotation.y).toBe(yaw);
    expect(rig.root.children.length).toBe(children);
  });

  it('rolls an automatic trip by its eased distance, scaled by wheel size', () => {
    const { rig } = build(0.78, upgraded);
    const [ax, az] = base;
    const [bx, bz] = crater;
    const distance = Math.hypot(bx - ax, bz - az);
    const total = distance / (wheelRadius * 0.78);
    driveTrip(rig, ax, az, bx, bz, 0);
    expect(rig.root.position.x).toBe(ax);
    expect(rig.root.position.z).toBe(az);
    expect(rig.root.position.y).toBe(0);
    expect(firstWheel(rig).rotation.x).toBe(0);
    expect(rig.root.rotation.y).toBeCloseTo(Math.atan2(bx - ax, bz - az), 12);
    for (const t of [0.4, 0.8, 1.2]) {
      driveTrip(rig, ax, az, bx, bz, t);
      const travelled = Math.hypot(rig.root.position.x - ax, rig.root.position.z - az);
      expect(firstWheel(rig).rotation.x * wheelRadius * 0.78).toBeCloseTo(travelled, 9);
      expect(firstWheel(rig).rotation.x).toBeCloseTo(ease(t / tripSeconds) * total, 9);
    }
    driveTrip(rig, ax, az, bx, bz, tripSeconds);
    expect(rig.root.position.x).toBe(bx);
    expect(rig.root.position.z).toBe(bz);
    expect(firstWheel(rig).rotation.x).toBeCloseTo(total, 9);
    driveTrip(rig, ax, az, bx, bz, 99);
    expect(firstWheel(rig).rotation.x).toBeCloseTo(total, 9);
    driveTrip(rig, ax, az, bx, bz, Number.NaN);
    expect(firstWheel(rig).rotation.x).toBe(0);
  });

  it('is continuous, monotonic, eased and repeatable at absolute times', () => {
    const { rig } = build(0.78, upgraded);
    const [ax, az] = base;
    const [bx, bz] = crater;
    const total = Math.hypot(bx - ax, bz - az) / (wheelRadius * 0.78);
    const dt = 0.02;
    const limit = ((total * 1.5 * dt) / tripSeconds) * 1.001;
    const rolls: number[] = [];
    for (let t = 0; t <= tripSeconds + 1e-9; t += dt) {
      driveTrip(rig, ax, az, bx, bz, t);
      rolls.push(firstWheel(rig).rotation.x);
    }
    const steps: number[] = [];
    rolls.forEach((roll, i) => {
      const prev = rolls[i - 1];
      if (prev !== undefined) steps.push(roll - prev);
    });
    for (const step of steps) {
      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThanOrEqual(limit);
    }
    const first = steps[0] ?? Number.NaN;
    const last = steps[steps.length - 1] ?? Number.NaN;
    const mid = steps[Math.floor(steps.length / 2)] ?? Number.NaN;
    expect(first).toBeLessThan(mid * 0.1);
    expect(last).toBeLessThan(mid * 0.1);
    driveTrip(rig, ax, az, bx, bz, 0.7);
    const seen = [firstWheel(rig).rotation.x, rig.root.position.x, rig.root.position.z];
    driveTrip(rig, ax, az, bx, bz, 1.2);
    driveTrip(rig, ax, az, bx, bz, 0.7);
    expect([firstWheel(rig).rotation.x, rig.root.position.x, rig.root.position.z]).toEqual(seen);
  });

  it('does not roll a zero-length trip', () => {
    const { rig } = build(0.78, upgraded);
    const [ax, az] = base;
    driveTrip(rig, ax, az, ax, az, 0.8);
    for (const roll of allRolls(rig)) expect(roll).toBe(0);
    expect(rig.root.position.x).toBe(ax);
  });

  it('parks at the target for reduced motion and stays put', () => {
    const { rig } = build(0.78, upgraded);
    const [ax, az] = base;
    const [bx, bz] = crater;
    driveTrip(rig, ax, az, bx, bz, tripSeconds);
    const parked = [rig.root.position.x, rig.root.position.z, ...allRolls(rig)];
    expect(parked[0]).toBe(bx);
    expect(parked[1]).toBe(bz);
    driveTrip(rig, ax, az, bx, bz, tripSeconds);
    expect([rig.root.position.x, rig.root.position.z, ...allRolls(rig)]).toEqual(parked);
  });

  it('does not move wheels on construction', () => {
    const { rig } = build(0.78, upgraded);
    for (const roll of allRolls(rig)) expect(roll).toBe(0);
  });
});

it('keeps the landing area clear of sample rocks for every arrival heading', () => {
  const { scene, rig } = build(.78, true);
  const radius = Math.max(...meshes(rig.root).map(m => {
    const { min, max } = bounds(scene, m);
    return Math.hypot(Math.max(-min.x, max.x), Math.max(-min.z, max.z));
  }));
  for (const site of ['crater', 'ridge', 'ice'] as const) {
    const marker = sampleSite(scene, site, false);
    marker.position.set(0, 0, 0);
    const rocks = meshes(marker).filter(m => m.geometry instanceof T.DodecahedronGeometry);
    expect(rocks.length).toBeGreaterThan(0);
    for (const rock of rocks) {
      const box = bounds(scene, rock);
      expect(box.distanceToPoint(new T.Vector3()), site).toBeGreaterThan(radius);
    }
  }
});
