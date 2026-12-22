import { Group, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { challenge, skillState } from '@core/session/practicalSkills';
import type { PlaceFrame } from '../src/worlds/valley/contract';
import { createMoon } from '../src/worlds/valley/moon';

function open(path: string[], reduced: boolean): PlaceFrame | null {
  const render = createMoon({
    saved: undefined,
    gifts: { 'power-planet': 0 },
    reduced,
    challenge: (skill) => challenge(skillState({}, skill, 1)),
    redraw() {},
    change() {},
  });
  let frame: PlaceFrame = render();
  for (const id of path) {
    const action = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
    if (!action || action.disabled) return null;
    action.run();
    frame = render();
  }
  return frame;
}

const offers = (frame: PlaceFrame, id: string) =>
  [...frame.actions, ...(frame.tools ?? [])].some((a) => a.id === id);


function parts(frame: PlaceFrame) {
  const ship = frame.scene.getObjectByName('flight-rocket') as Group;
  expect(ship).toBeDefined();
  const plume = ship.children.find((c) => Math.abs(c.position.y + 0.16) < 1e-6)!;
  expect(plume).toBeDefined();
  return { ship, plume };
}

const up = new Vector3(0, 1, 0);
const degrees = 180 / Math.PI;

describe.each([
  { name: 'Moon', path: () => ['launch'], from: -4.5, to: 4.5 },
  { name: 'Earth', path: () => ["launch", "land-moon", "return-earth"], from: 5.4, to: -4.4 },
])('rocket flight to $name', ({ path, from, to }) => {
  it('eases into the parked pose without snapping', () => {
    const frame = open(path(), false)!;
    const { ship, plume } = parts(frame);
    const samples = Array.from({ length: 205 }, (_, i) => {
      frame.animate!(i / 60);
      return {
        position: ship.position.clone(),
        rotation: ship.quaternion.clone(),
        plume: plume.visible ? plume.scale.x : 0,
      };
    });
    const first = samples[0]!;
    const last = samples[samples.length - 1]!;

    expect(first.position.distanceTo(new Vector3(from, 2.45, 2.8))).toBeLessThan(1e-6);
    expect(last.position.distanceTo(new Vector3(to, 2.45, 2.8))).toBeLessThan(1e-6);
    const tangent = new Vector3(to - from, 1.45 * Math.PI, -1.2 * Math.PI).normalize();
    expect(up.clone().applyQuaternion(first.rotation).dot(tangent)).toBeGreaterThan(0.999);
    expect(last.rotation.angleTo(new Quaternion())).toBeLessThan(1e-6);
    expect(first.plume).toBe(1);
    expect(last.plume).toBe(0);

    let previousTurn: number | undefined;
    let previousDistance = Infinity;
    for (let i = 1; i < samples.length; i++) {
      const before = samples[i - 1]!;
      const now = samples[i]!;
      const turn = before.rotation.angleTo(now.rotation) * degrees;
      expect(turn).toBeLessThan(4);
      if (previousTurn !== undefined) expect(Math.abs(turn - previousTurn)).toBeLessThan(0.4);
      previousTurn = turn;

      const distance = before.position.distanceTo(now.position);
      if (i > 143) {
        expect(distance).toBeLessThanOrEqual(previousDistance + 1e-6);
        previousDistance = distance;
      }
      expect(now.plume).toBeLessThanOrEqual(before.plume + 1e-6);
      expect(before.plume - now.plume).toBeLessThan(0.05);
    }
    expect(previousTurn).toBeLessThan(0.1);
    expect(previousDistance).toBeLessThan(0.01);

    frame.animate!(10);
    expect(ship.position.distanceTo(last.position)).toBeLessThan(1e-6);
    expect(ship.quaternion.angleTo(last.rotation)).toBeLessThan(1e-6);
  });

  it('starts parked with no plume under reduced motion', () => {
    const { ship, plume } = parts(open(path(), true)!);
    expect(ship.position.distanceTo(new Vector3(to, 2.45, 2.8))).toBeLessThan(1e-6);
    expect(ship.quaternion.angleTo(new Quaternion())).toBeLessThan(1e-6);
    expect(plume.visible).toBe(false);
  });
});
