import { sculptGeometry, type SculptData } from './sculpt';
import body from './sculpt/data/robotBody.json';
import tyre from './sculpt/data/robotWheel.json';
import brush from './sculpt/data/robotBrush.json';
import tank from './sculpt/data/robotTank.json';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { paints, type Design } from '@core/session/factory';

export function block(
  parent: THREE.Object3D,
  colour: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0.04,
) {
  const mesh = new THREE.Mesh(
    new RoundedBoxGeometry(w, h, d, 1, r),
    new THREE.MeshStandardMaterial({ color: colour }),
  );
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
export function factoryRobot(d: Design, wheels = 4) {
  const root = new THREE.Group();
  const colour = paints[d.paint]!;
  const shell = (data: SculptData) => {
    // The farm and workshop dispose robots independently.
    const geometry = sculptGeometry(data, { tint: { shell: colour } }).clone();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
    root.add(mesh);
    return mesh;
  };
  shell(body);
  shell(d.tank ? tank : brush);
  if (d.stripe) block(root, '#fff2cd', 0, 0.665, 0, 0.125, 0.019, 0.52);
  const tyres: THREE.Mesh[] = [];
  for (const side of [-1, 1])
    for (let i = 0; i < wheels / 2; i++) {
      const wheel = shell(tyre);
      wheel.position.set(side * 0.395, 0.182, i === 0 ? 0.232 : -0.232);
      tyres.push(wheel);
    }
  return Object.assign(root, {
    roll(distance: number) {
      for (const wheel of tyres) wheel.rotation.x += distance / (0.185 * root.scale.x);
    },
  });
}
export function discard(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
    }
  });
  root.removeFromParent();
}
