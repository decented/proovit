import { expect, it } from 'vitest';
import * as T from 'three';
import type { Bench } from '../src/worlds/valley/bay/glasshouse/types';
import { rideFrame } from '../src/worlds/valley/power/night-village';

function ride(use: number) {
  const bench: Bench = {
    plan: { reserve: 2, rides: 2 },
    round: 0,
    level: 0,
    direct: false,
    tested: true,
    helped: false,
    complete: true,
    use,
    plays: 1,
    edit() {},
    play() {},
  };
  return rideFrame(bench);
}

it('keeps the seated PO08 rider upright and in contact through consecutive revolutions', () => {
  const frame = ride(1);
  const rider = frame.scene.getObjectByName('fair-wheel-rider')!;
  const seat = rider.parent!;
  const gondola = frame.scene.getObjectByName('fair-wheel-gondola-6')!;
  expect(seat.name).toBe('fair-wheel-seat');
  expect(seat.parent).toBe(gondola);
  let lowest = Infinity;
  let highest = -Infinity;
  for (let i = 0; i <= 60 * 21; i++) {
    frame.animate!(i / 60);
    const cushion = seat.getWorldPosition(new T.Vector3());
    const hipContact = rider.localToWorld(new T.Vector3(0, 0.235, 0));
    expect(hipContact.distanceTo(cushion)).toBeLessThan(1e-8);
    const up = new T.Vector3(0, 1, 0).applyQuaternion(rider.getWorldQuaternion(new T.Quaternion()));
    expect(up.distanceTo(new T.Vector3(0, 1, 0))).toBeLessThan(1e-8);
    lowest = Math.min(lowest, cushion.y);
    highest = Math.max(highest, cushion.y);
  }
  expect(highest - lowest).toBeGreaterThan(3.1);
});

it('shows the same seated contact before the first animation tick (reduced motion)', () => {
  const frame = ride(1);
  const rider = frame.scene.getObjectByName('fair-wheel-rider')!;
  const seat = rider.parent!;
  const frozen = rider.getWorldPosition(new T.Vector3());
  expect(rider.localToWorld(new T.Vector3(0, 0.235, 0)).distanceTo(seat.getWorldPosition(new T.Vector3()))).toBeLessThan(1e-8);
  frame.animate!(0);
  expect(rider.getWorldPosition(new T.Vector3()).distanceTo(frozen)).toBeLessThan(1e-8);
  expect(ride(2).scene.getObjectByName('fair-wheel-rider')).toBeUndefined();
});
