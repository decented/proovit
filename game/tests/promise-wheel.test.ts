// tests/promise-wheel.test.ts
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  ACCEL_SECONDS,
  CRUISE_SPEED,
  createPromiseWheel,
  getRideDuration,
  getRideProgress,
} from '../src/worlds/valley/power/promise-wheel';

const TAU = Math.PI * 2;
const AXLE = new THREE.Vector3(0, 1.65, 0.21);
const RADIUS = 1.32;

function at<T>(arr: readonly T[], i: number): T {
  const v = arr[i];
  if (v === undefined) throw new Error(`missing element ${i}`);
  return v;
}

function setup(total: number, fresh: number) {
  const parent = new THREE.Group();
  const api = createPromiseWheel(parent, total, fresh);
  parent.updateMatrixWorld(true);
  return { parent, ...api };
}

type Setup = ReturnType<typeof setup>;

function snapshot(s: Setup): number[] {
  s.parent.updateMatrixWorld(true);
  const out: number[] = [...s.wheel.matrixWorld.elements];
  for (const c of s.cabins) out.push(...c.matrixWorld.elements);
  return out;
}

function expectSnapshotsClose(a: number[], b: number[], digits = 9): void {
  expect(a.length).toBe(b.length);
  a.forEach((v, i) => expect(v).toBeCloseTo(at(b, i), digits));
}

function expectUprightAndAttached(s: Setup): void {
  s.parent.updateMatrixWorld(true);
  const center = new THREE.Vector3();
  s.wheel.getWorldPosition(center);
  expect(center.distanceTo(AXLE)).toBeLessThan(1e-9);
  for (const c of s.cabins) {
    const up = new THREE.Vector3(0, 1, 0).transformDirection(c.matrixWorld);
    const right = new THREE.Vector3(1, 0, 0).transformDirection(c.matrixWorld);
    const fwd = new THREE.Vector3(0, 0, 1).transformDirection(c.matrixWorld);
    expect(up.x).toBeCloseTo(0, 9);
    expect(up.y).toBeCloseTo(1, 9);
    expect(up.z).toBeCloseTo(0, 9);
    expect(right.x).toBeCloseTo(1, 9);
    expect(fwd.z).toBeCloseTo(1, 9);
    const pivot = new THREE.Vector3();
    c.getWorldPosition(pivot);
    expect(pivot.distanceTo(center)).toBeCloseTo(RADIUS, 9);
    expect(pivot.z).toBeCloseTo(AXLE.z, 9);
    const box = new THREE.Box3().setFromObject(c, true);
    expect(box.min.y).toBeGreaterThan(0.05);
  }
  const whole = new THREE.Box3().setFromObject(s.wheel, true);
  expect(whole.min.y).toBeGreaterThan(0.05);
}

function run(s: Setup, t0: number, fresh: number, dt: number, each?: (k: number) => void): number {
  const total = getRideDuration(fresh) + 0.5;
  const steps = Math.ceil(total / dt);
  for (let k = 0; k <= steps; k++) {
    s.animate(t0 + k * dt);
    each?.(k);
  }
  return steps;
}

describe('structure', () => {
  it('builds a 6 cabin wheel at the specified axle with restrained resources', () => {
    const s = setup(3, 1);
    expect(s.cabins).toHaveLength(6);
    expect(s.wheel.parent).toBe(s.parent);
    expect(s.wheel.position.x).toBeCloseTo(AXLE.x, 12);
    expect(s.wheel.position.y).toBeCloseTo(AXLE.y, 12);
    expect(s.wheel.position.z).toBeCloseTo(AXLE.z, 12);
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    let meshes = 0;
    s.wheel.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        meshes++;
        geos.add(o.geometry as THREE.BufferGeometry);
        mats.add(o.material as THREE.Material);
      }
    });
    expect(geos.size).toBeLessThanOrEqual(10);
    expect(mats.size).toBeLessThanOrEqual(10);
    expect(meshes).toBeLessThan(80);
    expect(s.wheel.getObjectByName('hub')).toBeDefined();
    expect(s.wheel.getObjectByName('rim-front')).toBeDefined();
    expect(s.wheel.getObjectByName('rim-back')).toBeDefined();
  });

  it('gives every cabin visible seating, distinct from its neighbours in colour', () => {
    const s = setup(2, 0);
    const colours = new Set<number>();
    for (const c of s.cabins) {
      const seat = c.getObjectByName('seat');
      const back = c.getObjectByName('backrest');
      expect(seat).toBeInstanceOf(THREE.Mesh);
      expect(back).toBeInstanceOf(THREE.Mesh);
      const floor = c.getObjectByName('floor') as THREE.Mesh;
      colours.add(((floor.material as THREE.MeshStandardMaterial).color).getHex());
    }
    expect(colours.size).toBe(6);
  });

  it('rest pose is upright, attached and clear of the ground', () => {
    expectUprightAndAttached(setup(0, 0));
    expectUprightAndAttached(setup(9, 0));
  });
});

describe('held poses', () => {
  it('old rides with zero newly funded never move, whatever is redrawn', () => {
    const s = setup(7, 0);
    const before = snapshot(s);
    for (const t of [0, 0.016, 0.5, 3, 100, 1e6, 2]) s.animate(t);
    expect(snapshot(s)).toEqual(before);
    expectUprightAndAttached(s);
  });

  it('zero-new pose equals the completed pose of an animated wheel', () => {
    const held = setup(3, 0);
    const moved = setup(3, 1);
    run(moved, 10, 1, 1 / 60);
    expectSnapshotsClose(snapshot(moved), snapshot(held));
  });

  it('ignores non-finite times and does not move after completion', () => {
    const s = setup(2, 1);
    s.animate(Number.NaN);
    s.animate(Number.POSITIVE_INFINITY);
    run(s, 0, 1, 1 / 60);
    const done = snapshot(s);
    s.animate(500);
    s.animate(9);
    expect(snapshot(s)).toEqual(done);
  });

  it('clamps newly funded rides to the total', () => {
    const s = setup(1, 5);
    run(s, 0, 1, 1 / 60);
    s.animate(getRideDuration(5) + 100);
    expect(-s.wheel.rotation.z).toBeCloseTo(TAU, 9);
  });
});

describe('motion', () => {
  for (const rides of [1, 2]) {
    it(`stays upright, attached and above ground through ${rides} ride(s)`, () => {
      const s = setup(rides, rides);
      run(s, 5, rides, 1 / 60, () => expectUprightAndAttached(s));
    });
  }

  it('does not jump on start when the clock is far from zero', () => {
    const s = setup(4, 1);
    const rest = snapshot(s);
    s.animate(1234.5);
    expectSnapshotsClose(snapshot(s), rest, 12);
    s.animate(1234.5 + 1 / 60);
    expect(Math.abs(s.wheel.rotation.z)).toBeLessThan(0.001);
  });

  it('each paid ride is exactly one revolution', () => {
    for (const rides of [1, 2]) {
      const s = setup(rides, rides);
      let travelled = 0;
      let prev = s.wheel.rotation.z;
      run(s, 3, rides, 1 / 120, () => {
        const z = s.wheel.rotation.z;
        expect(z).toBeLessThanOrEqual(prev + 1e-12);
        travelled += prev - z;
        prev = z;
      });
      expect(travelled).toBeCloseTo(rides * TAU, 9);
      expect(getRideProgress(rides, getRideDuration(rides))).toBeCloseTo(rides * TAU, 9);
    }
  });

  it('accelerates and brakes smoothly with bounded speed and acceleration', () => {
    const dt = 1 / 240;
    const s = setup(1, 1);
    const series: number[] = [];
    run(s, 0, 1, dt, () => series.push(-s.wheel.rotation.z));
    const maxAccel = (CRUISE_SPEED * Math.PI) / (2 * ACCEL_SECONDS);
    for (let i = 1; i < series.length; i++) {
      const step = at(series, i) - at(series, i - 1);
      expect(step).toBeGreaterThanOrEqual(-1e-12);
      expect(step).toBeLessThanOrEqual(CRUISE_SPEED * dt * 1.0001);
    }
    for (let i = 2; i < series.length; i++) {
      const d2 = at(series, i) - 2 * at(series, i - 1) + at(series, i - 2);
      expect(Math.abs(d2)).toBeLessThanOrEqual(maxAccel * dt * dt * 1.05 + 1e-12);
    }
    const first = at(series, 1) - at(series, 0);
    expect(first / dt).toBeLessThan(0.05);
    const last = at(series, series.length - 1) - at(series, series.length - 2);
    expect(last / dt).toBeLessThan(1e-9);
    // reaches cruise speed
    const mid = Math.floor(series.length / 2);
    expect((at(series, mid + 1) - at(series, mid)) / dt).toBeCloseTo(CRUISE_SPEED, 6);
  });

  it('is frame-rate independent and a pure function of elapsed time', () => {
    for (const tau of [0.4, 1.1, 2.4, 3.5, 5.0, 7.0]) {
      const k = Math.round(tau * 30);
      const target = 50 + k / 30;
      const stepped = setup(2, 2);
      for (let i = 0; i <= k; i++) stepped.animate(50 + i / 30);
      const fine = setup(2, 2);
      for (let i = 0; i <= Math.round(tau * 144); i++) fine.animate(50 + i / 144);
      fine.animate(target);
      const jump = setup(2, 2);
      jump.animate(50);
      jump.animate(target);
      expect(stepped.wheel.rotation.z).toBeCloseTo(jump.wheel.rotation.z, 9);
      expect(fine.wheel.rotation.z).toBeCloseTo(jump.wheel.rotation.z, 9);
    }
  });

  it('endpoint matches the held and reduced-motion pose', () => {
    for (const rides of [1, 2]) {
      const animated = setup(rides + 3, rides);
      run(animated, 8, rides, 1 / 30);
      const reduced = setup(rides + 3, 0); // caller never animates
      expectSnapshotsClose(snapshot(animated), snapshot(reduced));
      expectUprightAndAttached(animated);
    }
  });

  it('really moves the cabins mid-ride while they stay upright', () => {
    const s = setup(1, 1);
    const rest = s.cabins.map((c) => c.getWorldPosition(new THREE.Vector3()));
    s.animate(0);
    s.animate(2);
    s.parent.updateMatrixWorld(true);
    s.cabins.forEach((c, i) => {
      const p = c.getWorldPosition(new THREE.Vector3());
      expect(p.distanceTo(at(rest, i))).toBeGreaterThan(0.3);
      expect(Math.abs(c.rotation.z)).toBeGreaterThan(0.5);
    });
    expect(Math.abs(s.wheel.rotation.z)).toBeGreaterThan(0.5);
    expectUprightAndAttached(s);
  });

  it('two rides take one continuous motion with a single start and stop', () => {
    expect(getRideDuration(2)).toBeCloseTo(ACCEL_SECONDS + (2 * TAU) / CRUISE_SPEED, 12);
    expect(getRideDuration(0)).toBe(0);
    const speedMid = (getRideProgress(2, 5.01) - getRideProgress(2, 5)) / 0.01;
    expect(speedMid).toBeCloseTo(CRUISE_SPEED, 6);
  });
});
