import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { platformShot } from '../src/worlds/countryside/platform';
import { stationSignals, track, train } from '../src/worlds/countryside/track';
import {
  cameraTrack,
  centres,
  circuitLength,
  circuitPoint,
  coachOffset,
  engineOffset,
  headingOf,
  journeyPath,
  length,
  loopLength,
  loops,
  nearSide,
  placeOnLine,
  stationDistance,
  trackDistance,
} from '../src/worlds/countryside/line';
import { arrive, depart, freshRailway, railwayState, setRoute, setSignal, stops } from '@core/session/railway';

function vehicles(rail: ReturnType<typeof train>) {
  return [rail.coach.root, rail.wagon, rail.engine];
}
function snapshot(rail: ReturnType<typeof train>) {
  return vehicles(rail).map((v) => ({
    position: v.position.clone(),
    heading: v.quaternion.clone(),
    wheels: v.children.filter((child) => child.name === 'Wheel').map((child) => child.rotation.x),
  }));
}

describe('countryside train circuit', () => {
  it('builds a visible loop beyond each platform joined tangentially to the same single line', () => {
    const scene = new T.Scene();
    track(scene);
    for (const loop of Object.values(loops)) {
      const switchPoint = loop.junction;
      const peak = loop.getPointAt(0.5);
      expect(peak.distanceTo(switchPoint)).toBeGreaterThan(13);
      expect(trackDistance(peak.x, peak.z)).toBeLessThan(0.1);
      expect(loop.getPointAt(0).distanceTo(switchPoint)).toBeLessThan(1e-6);
      expect(loop.getPointAt(1).distanceTo(switchPoint)).toBeLessThan(1e-6);
      expect(loop.getTangentAt(0).x).toBeCloseTo(loop.sign);
      expect(loop.getTangentAt(1).x).toBeCloseTo(-loop.sign);
      const ray = new T.Raycaster(peak.clone().setY(5), new T.Vector3(0, -1, 0));
      expect(ray.intersectObjects(scene.children).length).toBeGreaterThan(0);
    }
    for (let d = 1; d < length; d++) {
      expect(circuitPoint(d).distanceTo(circuitPoint(2 * length + loopLength - d))).toBeLessThan(1e-6);
    }
  });

  it('drives forwards with smooth headings and connected cars everywhere, including both switches', () => {
    const rail = train(new T.Scene());
    const offsets = [-coachOffset, 0, engineOffset];
    const step = 0.1;
    rail.pose(-step, 0, true, false);
    let previous = snapshot(rail);
    let minAdvance = Infinity, maxAdvance = 0, maxDeviation = 0, minSpacing = Infinity, maxYaw = 0;
    for (let d = 0; d < circuitLength + 1; d += step) {
      rail.pose(d, 0, true, false);
      const current = snapshot(rail);
      current.forEach((vehicle, i) => {
        const old = previous[i]!;
        const delta = vehicle.position.clone().sub(old.position);
        const forward = new T.Vector3(0, 0, 1).applyQuaternion(old.heading);
        minAdvance = Math.min(minAdvance, delta.dot(forward));
        maxAdvance = Math.max(maxAdvance, delta.length());
        maxYaw = Math.max(maxYaw, old.heading.angleTo(vehicle.heading));
        const expected = circuitPoint(d + offsets[i]!);
        maxDeviation = Math.max(maxDeviation, vehicle.position.distanceTo(expected));
        if (i) minSpacing = Math.min(minSpacing, vehicle.position.distanceTo(current[i - 1]!.position));
        const radius = i === 2 ? 0.385 : 0.29;
        for (const [j, angle] of vehicle.wheels.entries()) {
          const advance = (angle - old.wheels[j]!) * radius;
          minAdvance = Math.min(minAdvance, advance);
          maxAdvance = Math.max(maxAdvance, advance);
        }
      });
      previous = current;
    }
    expect(minAdvance).toBeGreaterThan(step * 0.96);
    expect(maxAdvance).toBeLessThan(step * 1.04);
    expect(maxYaw).toBeLessThan(0.025);
    expect(maxDeviation).toBeLessThan(0.095);
    expect(minSpacing).toBeGreaterThan(3.3);
  });

  it('matches the saved train at both ends of every journey, including mid-line reversals', () => {
    const rail = train(new T.Scene());
    for (const at of stops) for (const destination of stops) {
      if (at === destination) continue;
      for (const heading of [-1, 1] as const) {
        const start = railwayState({ ...freshRailway(), at, heading });
        const underway = depart(setSignal(setRoute(start, destination), true));
        const path = journeyPath(underway, destination);
        const finish = arrive(underway);
        expect(path.from).toBe(stationDistance(start));
        expect(path.position(0)).toBeCloseTo(path.from);
        expect(path.position(1)).toBeCloseTo(path.to);
        expect(path.to).toBeGreaterThan(path.from);
        expect(path.to - path.from).toBeLessThan(circuitLength);
        const turns = headingOf(start) !== headingOf(finish);
        expect(path.turn).toBe(turns ? (headingOf(start) === 1 ? loops.factory : loops.farm) : undefined);
        rail.pose(path.to, 0, false, false);
        const before = snapshot(rail);
        const restored = railwayState(structuredClone(finish));
        rail.pose(stationDistance(restored), 0, false, true);
        snapshot(rail).forEach((car, i) => {
          const old = before[i]!;
          expect(car.position.distanceTo(old.position)).toBeLessThan(1e-6);
          expect(car.heading.angleTo(old.heading)).toBeLessThan(1e-6);
          car.wheels.forEach((angle, j) => {
            expect(Math.cos(angle - old.wheels[j]!)).toBeCloseTo(1, 6);
          });
        });
      }
    }
  });

  it('keeps a wide view until the rear of the last coach clears each loop', () => {
    for (const at of ['factory', 'farm'] as const) {
      const path = journeyPath({ at }, at === 'factory' ? 'farm' : 'factory');
      const start = at === 'factory' ? length : circuitLength - loopLength;
      const clear = start + loopLength + coachOffset + 1.7;
      for (let d = start - engineOffset; d <= clear; d += 0.2) {
        expect(cameraTrack(d, path).weight).toBe(1);
      }
      expect(cameraTrack(path.from, path).weight).toBe(0);
      expect(cameraTrack(path.to, path).weight).toBe(0);
      expect(circuitPoint(clear - coachOffset).distanceTo(path.turn!.junction)).toBeCloseTo(1.7);
    }
  });

  it('keeps the complete train in the shot through each turn on desktop and phone', () => {
    const rail = train(new T.Scene());
    const boxes = vehicles(rail).map((v) => new T.Box3().setFromObject(v));
    for (const aspect of [950 / 680, 390 / 820, 360 / 700, 0.94, 1, 16 / 9]) {
      const camera = new T.PerspectiveCamera(44, aspect, 0.12, 110);
      for (const at of ['factory', 'farm'] as const) {
        const path = journeyPath({ at }, at === 'factory' ? 'farm' : 'factory');
        let maxX = 0, maxY = 0;
        for (let distance = path.from; distance <= path.to; distance += 0.5) {
          const { centre, eye } = platformShot(distance, aspect, camera.fov, path);
          camera.position.copy(eye);
          camera.lookAt(centre);
          camera.updateMatrixWorld(true);
          rail.pose(distance, 0, true, false);
          vehicles(rail).forEach((car, i) => {
            const { min, max } = boxes[i]!;
            for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
              const p = car.localToWorld(new T.Vector3(x, y, z)).project(camera);
              maxX = Math.max(maxX, Math.abs(p.x));
              maxY = Math.max(maxY, Math.abs(p.y));
            }
          });
        }
        expect(maxX, String(aspect) + at).toBeLessThan(1);
        expect(maxY, String(aspect) + at).toBeLessThan(0.8);
      }
    }
  });

  it('opens the platform-facing door and lights the signal ahead of the locomotive on either heading', () => {
    const rail = train(new T.Scene());
    for (const heading of [1, -1] as const) {
      const distance = stationDistance({ at: 'village', heading });
      rail.pose(distance, 0, false, false);
      rail.coach.open(1, heading);
      const near = rail.coach.root.getObjectByName(heading === 1 ? 'Left door' : 'Right door')!;
      const far = rail.coach.root.getObjectByName(heading === 1 ? 'Right door' : 'Left door')!;
      expect(near.position.z).toBeCloseTo(0.62);
      expect(far.position.z).toBe(0);
      const outward = near.getWorldPosition(new T.Vector3()).sub(rail.coach.root.position);
      expect(outward.dot(nearSide(centres.village - heading * coachOffset))).toBeGreaterThan(0);
      rail.coach.open(0, heading);
      expect(near.position.z).toBe(0);
      const signals = stationSignals(new T.Scene(), 'village', 0.28);
      const ahead = signals[heading === 1 ? 1 : 0];
      const start = placeOnLine(centres.village);
      expect((ahead.group.position.x - start.x) * heading).toBeGreaterThan(engineOffset);
    }
  });
});
