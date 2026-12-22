import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { scoutBot } from '../src/worlds/valley/moon/art';
import { animateScout, scoutCycleSeconds } from '../src/worlds/valley/moon/scout';

function setup(scale = 1) {
  const root = new T.Group();
  const scout = scoutBot(root, 0, 0, 0xffda75);
  const pivots = scout.bot.children.filter((child) => Math.abs(Math.abs(child.position.x) - 0.46) < 1e-6);
  const wheels = pivots.map((pivot) => pivot.children[0]!);
  const bounds = new T.Box3().setFromObject(wheels[0]!);
  const radius = ((bounds.max.y - bounds.min.y) / 2) * scale;
  scout.dock.scale.setScalar(scale);
  root.updateMatrixWorld(true);
  return { root, scout, pivots, wheels, radius };
}

function record(scale: number) {
  const { root, scout, pivots, wheels, radius } = setup(scale);
  const count = Math.ceil(scoutCycleSeconds * 240);
  const frames = Array.from({ length: count + 1 }, (_, i) => {
    animateScout(scout, (i / count) * scoutCycleSeconds);
    root.updateMatrixWorld(true);
    return {
      x: scout.bot.position.x,
      z: scout.bot.position.z,
      yaw: scout.bot.rotation.y,
      look: scout.head.rotation.y,
      pitch: scout.head.rotation.x,
      glow: scout.lamp.material.emissiveIntensity,
      spin: wheels.map((wheel) => wheel.rotation.x),
      steer: pivots.map((pivot) => pivot.rotation.y),
      axles: pivots.map((pivot) => pivot.getWorldPosition(new T.Vector3())),
      forward: pivots.map((pivot) => new T.Vector3(0, 0, 1).applyQuaternion(pivot.getWorldQuaternion(new T.Quaternion()))),
    };
  });
  return {
    frames,
    radius,
    dt: scoutCycleSeconds / count,
    sides: pivots.map((pivot) => pivot.position.x),
    tangents: pivots.map((pivot) => Math.atan(-pivot.position.z / pivot.position.x)),
  };
}

const cache = new Map<number, ReturnType<typeof record>>();
function sample(scale = 1) {
  const data = cache.get(scale) ?? record(scale);
  cache.set(scale, data);
  return data;
}

type Frame = ReturnType<typeof record>['frames'][number];
const drive = (a: Frame, b: Frame) => Math.hypot(b.x - a.x, b.z - a.z);
const turn = (a: Frame, b: Frame) => Math.abs(b.yaw - a.yaw);
const pose = (f: Frame) => [f.x, f.z, f.yaw, f.look, f.pitch, f.glow, ...f.spin, ...f.steer];

describe('Scout inspection routine', () => {
  it.each([1, 0.6])('rolls every wheel without scrubbing in both directions at scale %s', (scale) => {
    const { frames, radius, sides } = sample(scale);
    expect(sides).toHaveLength(4);
    let forward = 0;
    let reverse = 0;
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1]!;
      const b = frames[i]!;
      b.axles.forEach((axle, w) => {
        const move = axle.clone().sub(a.axles[w]!);
        const heading = b.forward[w]!.clone().add(a.forward[w]!).normalize();
        const travel = move.dot(heading);
        expect(move.x * heading.z - move.z * heading.x).toBeCloseTo(0, 6);
        expect((b.spin[w]! - a.spin[w]!) * radius).toBeCloseTo(travel, 6);
        forward = Math.max(forward, travel);
        reverse = Math.min(reverse, travel);
      });
    }
    expect(forward).toBeGreaterThan(0.001 * scale);
    expect(reverse).toBeLessThan(-0.001 * scale);
  });

  it('steers only while paused, is tangent to turn and straight to drive', () => {
    const { frames, tangents } = sample();
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1]!;
      const b = frames[i]!;
      b.steer.forEach((angle, w) => {
        if (Math.abs(angle - a.steer[w]!) > 1e-4) expect(drive(a, b) + turn(a, b)).toBeLessThan(1e-5);
        if (turn(a, b) > 1e-5) expect(angle).toBeCloseTo(tangents[w]!, 4);
        if (drive(a, b) > 1e-5) expect(angle).toBeCloseTo(0, 4);
      });
    }
  });

  it('keeps every axle fixed on the body', () => {
    const { frames } = sample();
    const reach = Math.hypot(0.46, 0.33);
    for (const frame of frames)
      for (const axle of frame.axles) {
        expect(Math.hypot(axle.x - frame.x, axle.z - frame.z)).toBeCloseTo(reach, 8);
        expect(axle.y).toBeCloseTo(0.24, 8);
      }
  });

  it('never slips sideways, only turns when parked, and stays in the dock', () => {
    const { frames } = sample();
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1]!;
      const b = frames[i]!;
      expect((b.x - a.x) * Math.cos(b.yaw) - (b.z - a.z) * Math.sin(b.yaw)).toBeCloseTo(0, 8);
      if (turn(a, b) > 1e-9) expect(Math.hypot(b.x, b.z)).toBeLessThan(1e-6);
      expect(Math.abs(b.x)).toBeLessThanOrEqual(0.68);
      expect(Math.abs(b.z)).toBeLessThanOrEqual(0.5);
    }
  });

  it('eases starts and stops, and looks before it moves', () => {
    const { frames, dt } = sample();
    let drives = 0;
    let turns = 0;
    for (let i = 2; i < frames.length; i++) {
      const before = frames[i - 2]!;
      const a = frames[i - 1]!;
      const b = frames[i]!;
      for (const step of [drive, turn]) {
        const was = step(before, a) > 1e-9;
        const is = step(a, b) > 1e-9;
        if (was !== is) expect(Math.max(step(before, a), step(a, b))).toBeLessThan(1e-5);
      }
      const recent = frames.slice(Math.max(0, i - Math.round(1.5 / dt)), i);
      if (turn(a, b) > 1e-9 && turn(before, a) <= 1e-9) {
        turns++;
        expect(a.look * (b.yaw - a.yaw)).toBeGreaterThan(0);
        expect(Math.abs(a.look)).toBeGreaterThan(0.5);
      }
      if (drive(a, b) > 1e-9 && drive(before, a) <= 1e-9) {
        drives++;
        const outward = Math.hypot(b.x, b.z) > Math.hypot(a.x, a.z);
        if (outward) expect(a.pitch).toBeGreaterThan(0.05);
        else expect(Math.max(...recent.map((f) => Math.abs(f.look)))).toBeGreaterThan(1);
      }
    }
    expect(drives).toBe(4);
    expect(turns).toBe(3);
  });

  it('pauses for varied lengths and reacts with its lamp while parked', () => {
    const { frames, dt } = sample();
    const pauses: number[] = [];
    let still = 0;
    let brightest = 0;
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1]!;
      const b = frames[i]!;
      if (drive(a, b) + turn(a, b) <= 1e-9) {
        still++;
        brightest = Math.max(brightest, b.glow);
      } else {
        if (still * dt > 0.3) pauses.push(Math.round(still * dt * 10));
        still = 0;
      }
    }
    expect(new Set(pauses).size).toBeGreaterThanOrEqual(4);
    expect(brightest).toBeGreaterThan(1);
  });

  it('has no snaps, including across the repeat seam', () => {
    const { frames } = sample();
    for (let i = 1; i < frames.length; i++) {
      const previous = pose(frames[i - 1]!);
      pose(frames[i]!).forEach((value, k) => expect(Math.abs(value - previous[k]!)).toBeLessThan(0.05));
    }
    const last = pose(frames[frames.length - 1]!);
    pose(frames[0]!).forEach((value, k) => expect(last[k]).toBeCloseTo(value, 8));
  });

  it('depends only on absolute time, whatever the frame history', () => {
    const steady = setup();
    const jumpy = setup();
    for (const time of [1.8, 7.31, 13.9, 21.4]) {
      animateScout(steady.scout, time);
      for (const other of [0.02, 19, 3.7, time + scoutCycleSeconds * 3]) animateScout(jumpy.scout, other);
      expect(jumpy.scout.bot.position.x).toBeCloseTo(steady.scout.bot.position.x, 8);
      expect(jumpy.scout.bot.position.z).toBeCloseTo(steady.scout.bot.position.z, 8);
      expect(jumpy.scout.bot.rotation.y).toBeCloseTo(steady.scout.bot.rotation.y, 8);
      expect(jumpy.scout.head.rotation.y).toBeCloseTo(steady.scout.head.rotation.y, 8);
      jumpy.wheels.forEach((wheel, i) => expect(wheel.rotation.x).toBeCloseTo(steady.wheels[i]!.rotation.x, 8));
      jumpy.pivots.forEach((pivot, i) => expect(pivot.rotation.y).toBeCloseTo(steady.pivots[i]!.rotation.y, 8));
    }
  });

  it('keeps the straight roll API straight', () => {
    const { scout, pivots, wheels, radius } = setup();
    scout.roll(radius);
    wheels.forEach((wheel) => expect(wheel.rotation.x).toBeCloseTo(1, 6));
    pivots.forEach((pivot) => expect(pivot.rotation.y).toBe(0));
  });

  it('has large off-centre hub marks and proud tread bars', () => {
    const { pivots, wheels } = setup();
    wheels.forEach((wheel, i) => {
      const axle = pivots[i]!.getWorldPosition(new T.Vector3());
      const mark = new T.Box3().setFromObject(wheel.getObjectByName('hub mark')!);
      const size = mark.getSize(new T.Vector3());
      const centre = mark.getCenter(new T.Vector3());
      expect(size.y).toBeGreaterThanOrEqual(0.13);
      expect(size.z).toBeGreaterThanOrEqual(0.08);
      expect(centre.y - axle.y).toBeGreaterThanOrEqual(0.06);
      expect((centre.x - axle.x) * Math.sign(axle.x)).toBeGreaterThan(0.11);
      const tread = new T.Box3().setFromObject(wheel.getObjectByName('tread')!);
      expect(tread.max.y - axle.y).toBeCloseTo(0.232, 6);
      expect(tread.max.x - tread.min.x).toBeGreaterThan(0.18);
    });
  });

  it('steers clear of the chassis', () => {
    const { scout, pivots } = setup();
    for (const amount of [0, 0.5, 1]) {
      scout.steer(amount);
      scout.dock.updateMatrixWorld(true);
      const shafts = scout.bot.children.filter(o => o.name === 'steering axle');
      for (const wheel of pivots) {
        const centre = wheel.getWorldPosition(new T.Vector3());
        expect(shafts.some(s => new T.Box3().setFromObject(s).distanceToPoint(centre) < 1e-6)).toBe(true);
      }
      for (const name of ['hull', 'deck']) {
        const body = new T.Box3().setFromObject(scout.bot.getObjectByName(name)!);
        for (const pivot of pivots) expect(body.intersectsBox(new T.Box3().setFromObject(pivot))).toBe(false);
      }
    }
  });

  it('is visibly out on its first excursion early on', () => {
    const { scout } = setup();
    animateScout(scout, 1.8);
    expect(Math.abs(scout.bot.position.x)).toBeGreaterThan(0.4);
  });
});
