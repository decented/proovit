import { factoryRenderer } from './renderer';
import * as T from 'three';
import { available, control, type Device } from '../starbase/device';
import type { Part } from '@core/session/factoryYard';
import { part } from './yard';

interface Tray {
  amount: number;
  active: boolean;
  action: number;
}

// Preserve the device's slot numbers. Picking a particular piece and using
// the accessible buttons both update the same reversible list of moves.
function trays(d: Device): Tray[] {
  switch (d.kind) {
    case 'rack':
      return Array.from({ length: d.capacity }, (_, i) => {
        const marked = d.slots.includes(i);
        const empty = d.operation === 'subtraction' ? marked : d.operation !== 'count' && available(d, i);
        return { amount: empty ? 0 : 1, active: marked, action: i };
      });
    case 'banks':
      return d.panels.map((amount, i) => ({ amount, active: !!d.active[i], action: i }));
    case 'domes':
      return d.bottles.map((amount, i) => ({ amount, active: amount > 0, action: i }));
    case 'cargo':
      return Array.from({ length: d.capacity }, (_, i) => ({
        amount: i < d.aboard ? 1 : 0,
        active: i < d.aboard,
        action: control.one,
      }));
  }
}

export function partsBench(host: HTMLElement, kind: Part, place: (i: number) => void) {
  const renderer = factoryRenderer();
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.set(0, 24, 10);
  camera.lookAt(0, 0, 0);
  scene.background = new T.Color('#214955');
  const sun = new T.DirectionalLight('#fff4df', 2.2);
  sun.position.set(-4, 9, 6);
  scene.add(sun, new T.HemisphereLight('#fffdf0', '#b3c7c5', 1.8));
  const sample = new T.Group();
  part(sample, kind);
  sample.updateMatrixWorld();
  const pieces = sample.children.filter((o): o is T.Mesh => o instanceof T.Mesh);
  const trayGeometry = new T.BoxGeometry(1, 0.09, 1);
  const trayMaterial = new T.MeshStandardMaterial();
  const models: T.InstancedMesh[] = [];
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  let cells: Tray[] = [],
    columns = 1,
    rows = 1;
  function clear() {
    for (const mesh of models) {
      scene.remove(mesh);
      mesh.dispose();
    }
    models.length = 0;
  }
  const draw = () => {
    if (!host.clientWidth) return;
    const width = Math.min(1152, Math.round(host.clientWidth * Math.min(devicePixelRatio, 2)));
    const height = Math.round(width * Math.max(0.29, Math.min(0.68, rows / columns)));
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
    const span = Math.max(columns + 0.08, ((rows + 0.2) * width) / height);
    camera.left = -span / 2;
    camera.right = span / 2;
    camera.top = (0.5 * span * height) / width;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };
  const resize = new ResizeObserver(draw);
  resize.observe(host);
  function show(device: Device) {
    clear();
    cells = trays(device);
    columns = Math.max(1, Math.min(cells.length, Math.ceil(Math.sqrt(cells.length * 1.65))));
    rows = Math.ceil(cells.length / columns);
    const bases = new T.InstancedMesh(trayGeometry, trayMaterial, cells.length);
    const count = cells.reduce((n, c) => n + c.amount, 0);
    const items = pieces.map((p) => new T.InstancedMesh(p.geometry, p.material, count));
    models.push(bases, ...items);
    let k = 0;
    const matrix = new T.Matrix4();
    cells.forEach((cell, i) => {
      const x = (i % columns) - (columns - 1) / 2;
      const z = Math.floor(i / columns) - (rows - 1) / 2;
      bases.setMatrixAt(i, matrix.makeScale(0.94, 1, 0.94).setPosition(x, -0.05, z));
      bases.setColorAt(i, new T.Color(cell.active ? '#80d7a7' : cell.amount ? '#ffedc1' : '#81a7ac'));
      const n = Math.ceil(Math.sqrt(cell.amount));
      const height = Math.ceil(cell.amount / n);
      for (let j = 0; j < cell.amount; j++) {
        const scale = 0.85 / n;
        matrix
          .makeScale(scale, scale, scale)
          .setPosition(
            x + ((j % n) - (n - 1) / 2) * scale,
            0,
            z + (Math.floor(j / n) - (height - 1) / 2) * scale,
          );
        items.forEach((mesh, index) =>
          mesh.setMatrixAt(k, new T.Matrix4().multiplyMatrices(matrix, pieces[index]!.matrixWorld)),
        );
        k++;
      }
    });
    scene.add(...models);
    draw();
  }
  canvas.onclick = (e) => {
    const rect = canvas.getBoundingClientRect();
    const ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    );
    const hit = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3());
    if (!hit) return;
    const x = Math.floor(hit.x + columns / 2),
      y = Math.floor(hit.z + rows / 2);
    const cell = cells[x + y * columns];
    if (x >= 0 && x < columns && cell) place(cell.action);
  };
  return {
    show,
    destroy() {
      resize.disconnect();
      clear();
      trayGeometry.dispose();
      trayMaterial.dispose();
      for (const mesh of pieces) {
        mesh.geometry.dispose();
        (mesh.material as T.Material).dispose();
      }
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
