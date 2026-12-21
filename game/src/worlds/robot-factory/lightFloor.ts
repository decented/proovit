import * as T from 'three';
import { tiles, tilePoint } from '@core/session/lightTrail';

export function lightFloor(scene: T.Scene) {
  const camera = new T.OrthographicCamera();
  camera.position.set(-4.5, 11, 5);
  camera.lookAt(-4.5, 0, 0);
  const floor = new T.Group();
  scene.add(floor);
  const lamps = tiles.map((id) => {
    const { x, z } = tilePoint(id);
    const base = new T.Mesh(
      new T.BoxGeometry(1.42, 0.055, 1.42),
      new T.MeshStandardMaterial({ color: '#3d5359' }),
    );
    base.position.set(x, 0.007, z);
    const pane = new T.Mesh(
      new T.BoxGeometry(1.28, 0.025, 1.28),
      new T.MeshStandardMaterial({ roughness: 0.38 }),
    );
    pane.position.y = 0.034;
    base.add(pane);
    floor.add(base);
    return { base, pane };
  });
  function paint(lit: number[], editing = false, steps = lit.length) {
    lamps.forEach(({ base, pane }, id) => {
      const i = lit.indexOf(id);
      base.visible = editing || i >= 0;
      const on = i >= 0 && i < steps;
      const colour = on
        ? ['#ffd055', '#ff9558', '#75e5c3', '#84cafa'][i % 4]!
        : i >= 0
          ? '#62978e'
          : '#d8d7be';
      pane.material.color.set(colour);
      pane.material.emissive.set(colour);
      pane.material.emissiveIntensity = on ? 0.47 : 0.02;
    });
  }
  function size(width: number, height: number, top: number, bottom: number) {
    const available = Math.max(80, height - top - bottom);
    const unit = Math.min((width - 16) / 7.5, available / 4.5, 116);
    const shift = (top - bottom) / 2;
    Object.assign(camera, {
      left: -width / 2 / unit,
      right: width / 2 / unit,
      top: (height / 2 + shift) / unit,
      bottom: (shift - height / 2) / unit,
      near: 0.1,
      far: 80,
    });
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return lamps.map(({ base }) => {
      const p = base.position.clone().project(camera);
      return { x: ((p.x + 1) * width) / 2, y: ((1 - p.y) * height) / 2, size: unit * 1.5 };
    });
  }
  return { camera, paint, size };
}
