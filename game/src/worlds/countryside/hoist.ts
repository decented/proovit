import * as T from 'three';
import { box, cylinder } from './scenery';
import { beside, centres } from './line';
import type { Stop } from '@core/session/railway';

export const hoistMs = 2900;
export function craneTravel(elapsed: number, loading: boolean) {
  const p = T.MathUtils.clamp(elapsed / hoistMs, 0, 1);
  const t = loading ? p : 1 - p;
  // The four slings move as one. Lift clear of the wagon sides before
  // traversing, then set the load down vertically and withdraw the hook.
  const ease = (a: number, b: number) => T.MathUtils.smoothstep(t, a, b);
  return {
    across: ease(0.34, 0.66),
    height: T.MathUtils.lerp(0.31, 1.51, ease(0.15, 0.34)) - 0.61 * ease(0.66, 0.85),
    grip: ease(0, 0.15) * (1 - ease(0.85, 1)),
  };
}

export function goodsCrane(parent: T.Group, stop: Stop) {
  const base = beside(centres[stop], -1.55);
  const tower = new T.Group();
  parent.add(tower);
  tower.position.copy(base);
  const steel = '#375c56',
    brass = '#d7a348',
    grey = '#374344';
  cylinder(tower, grey, 0, 0.23, 0, 0.24, 0.32, 0.46);
  cylinder(tower, steel, 0, 1.85, 0, 0.11, 0.16, 3);
  for (const y of [0.46, 2.87, 3.21]) cylinder(tower, brass, 0, y, 0, 0.175, 0.175, 0.105);
  const boom = new T.Group();
  tower.add(boom);
  boom.position.y = 3.31;
  box(boom, grey, 0, 0, -0.32, 0.38, 0.33, 0.54);
  const jib = box(boom, brass, 0, 0, 0, 0.16, 0.14, 1);
  const end = box(boom, steel, 0, -0.05, 0, 0.27, 0.28, 0.32);
  const hook = box(boom, brass, 0, 0, 0, 0.21, 0.15, 0.21);
  const line = box(boom, grey, 0, 0, 0, 0.036, 1, 0.036);
  const straps = Array.from({ length: 4 }, () => box(parent, grey, 0, 0, 0, 0.025, 0.025, 1));
  const home = beside(centres[stop], -0.9, 2.77);
  const tip = new T.Vector3();
  const middle = new T.Vector3();
  const contact = new T.Vector3();
  function pose(load: T.Group[] = [], grip = 0) {
    middle.set(0, 0, 0);
    for (const piece of load) middle.add(piece.position);
    if (load.length) middle.divideScalar(load.length);
    middle.y += 1.08;
    tip.lerpVectors(home, middle, grip);
    const dx = tip.x - base.x,
      dz = tip.z - base.z;
    const reach = Math.hypot(dx, dz);
    boom.rotation.y = Math.atan2(dx, dz);
    jib.scale.z = reach;
    jib.position.z = reach / 2;
    end.position.z = reach;
    hook.position.set(0, tip.y - boom.position.y, reach);
    line.scale.y = -hook.position.y;
    line.position.set(0, hook.position.y / 2, reach);
    straps.forEach((strap, i) => {
      const piece = load[i];
      strap.visible = !!piece && grip > 0;
      if (!piece || !grip) return;
      // A short bridle pays out with the winch. Keep the centre of each
      // paper label clear by attaching at the far rim.
      contact.set(0.2, 0.4, 0).applyQuaternion(piece.quaternion).add(piece.position);
      contact.lerp(tip, 1 - grip);
      strap.position.lerpVectors(tip, contact, 0.5);
      strap.scale.z = tip.distanceTo(contact);
      strap.lookAt(contact);
    });
  }
  pose();
  return { pose };
}
