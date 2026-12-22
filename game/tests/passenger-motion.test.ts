import { it, expect } from 'vitest';
import { Group, Vector3 } from 'three';
import { atCircuit, beside, centres, coachOffset, stationDistance } from '../src/worlds/countryside/line';
import { passengerSeconds, passengerPath } from '../src/worlds/countryside/boarding';
import { stops } from '@core/session/railway';

it('walks each party through the open door in order with space between passengers on both headings', () => {
  let nearest = Infinity,
    fastest = 0,
    biggestStep = 0,
    worstYaw = 0;
  for (const at of stops)
    for (const heading of [1, -1] as const) {
      const coach = new Group();
      atCircuit(coach, stationDistance({ at, heading }) - coachOffset);
      const step = coach.localToWorld(new Vector3(-1.22 * heading, 0.31, 0));
      const inside = coach.localToWorld(new Vector3(-0.23 * heading, 0.8, 0));
      const stands = Array.from({ length: 4 }, (_, i) =>
        beside(
          centres[at] - heading * (coachOffset - 0.63) + ((i % 2) - 0.5) * 0.82,
          2.05 + Math.floor(i / 2) * 0.82,
          0.31,
        ),
      );
      for (const boarding of [true, false])
        for (const count of [1, 2, 3, 4]) {
          const duration = passengerSeconds(count);
          const pose = (t: number) =>
            stands.slice(0, count).map((s, i) => passengerPath(t, boarding, count, i, s, step, inside, 0));
          let previous = pose(0);
          expect(previous.filter((p) => p.seated)).toHaveLength(boarding ? 0 : count);
          for (let i = 1; i <= Math.ceil(duration * 60); i++) {
            const now = pose(i / 60);
            now.forEach((p, j) => {
              const last = previous[j]!;
              biggestStep = Math.max(biggestStep, p.location.distanceTo(last.location));
              fastest = Math.max(fastest, p.speed);
              const angle = p.yaw - last.yaw;
              worstYaw = Math.max(worstYaw, Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))));
              if (!p.seated)
                for (const other of now.slice(j + 1))
                  if (!other.seated) nearest = Math.min(nearest, p.location.distanceTo(other.location));
            });
            previous = now;
          }
          expect(previous.filter((p) => p.seated)).toHaveLength(boarding ? count : 0);
        }
    }
  expect(nearest).toBeGreaterThan(0.45);
  expect(fastest).toBeLessThan(2.2);
  expect(biggestStep).toBeLessThan(0.06);
  expect(worstYaw).toBeLessThan(0.4);
});
