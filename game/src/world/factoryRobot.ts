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
  const ink = '#183340';
  block(root, ink, 0, 0.21, 0, 0.65, 0.19, 0.76);
  block(root, colour, 0, 0.42, 0, 0.78, 0.42, 0.78, 0.14);
  block(root, ink, 0, 0.49, 0.337, 0.65, 0.28, 0.16, 0.08);
  for (const side of [-1, 1]) {
    block(root, '#abffed', side * 0.15, 0.5, 0.422, 0.068, 0.13, 0.026);
    for (let i = 0; i < wheels / 2; i++) {
      const z = i === 0 ? 0.25 : -0.25;
      block(root, ink, side * 0.39, 0.18, z, 0.18, 0.36, 0.36, 0.09);
      block(root, '#fff2cb', side * 0.49, 0.18, z, 0.05, 0.2, 0.2);
    }
  }
  if (d.stripe) block(root, '#fff4d4', 0, 0.628, 0, 0.15, 0.025, 0.62);
  if (d.tank) {
    block(root, '#2387b3', 0, 0.73, -0.18, 0.65, 0.34, 0.39, 0.11);
    block(root, '#8aeff4', 0, 0.84, -0.18, 0.66, 0.07, 0.32);
    block(root, ink, 0, 0.926, -0.18, 0.24, 0.06, 0.2);
  } else {
    block(root, '#f2b148', 0, 0.085, 0.46, 0.86, 0.15, 0.18);
    for (let i = -4; i <= 4; i++) block(root, '#9f512d', i * 0.09, 0.048, 0.55, 0.035, 0.09, 0.025);
    block(root, ink, -0.22, 0.733, -0.18, 0.035, 0.29, 0.035);
    block(root, '#ff5945', -0.22, 0.89, -0.18, 0.15, 0.15, 0.15, 0.07);
  }
  return root;
}
export function discard(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
    }
  });
  root.removeFromParent();
}
