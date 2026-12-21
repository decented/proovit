import { factoryRenderer } from './renderer';
import { paradeFrame } from '@core/session/factoryProjects';
import * as T from 'three';
import { block, discard, factoryRobot } from '@world/factoryRobot';
import { sculptGeometry, type SculptData } from '@world/sculpt';
import pine from '@world/sculpt/data/treePine.json';
import blossom from '@world/sculpt/data/treeBlossom.json';
import bush from '@world/sculpt/data/bush.json';
import flowers from '@world/sculpt/data/flowerbed.json';
import crate from '@world/sculpt/data/crate.json';
import { paints, type Design } from '@core/session/factory';
import {
  beds,
  yardStations,
  machines,
  parts,
  type Part,
  type Station,
  type Yard,
} from '@core/session/factoryYard';

const navy = '#254554',
  cream = '#fff0cb',
  gold = '#f9b338',
  teal = '#24978c',
  red = '#e46449';
const markerColours = [teal, red, gold];
const bay = (i: number) => ((i % 3) - 1) * 5;
const dock = (yard: Yard) => {
  const i = yardStations(yard).indexOf(yard.at);
  return new T.Vector3(bay(i), 0.03, i < 3 ? -1.2 : 1.2);
};
function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function round(
  parent: T.Object3D,
  colour: string,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  top = r,
  n = 24,
) {
  const mesh = new T.Mesh(
    new T.CylinderGeometry(top, r, h, n),
    new T.MeshStandardMaterial({ color: colour }),
  );
  parent.add(mesh);
  mesh.position.set(x, y, z);
  return mesh;
}
function prop(parent: T.Object3D, data: SculptData, x: number, z: number, scale = 1, y = 0) {
  // Own the cloned geometry so leaving the yard cannot dispose a farm mesh.
  const obj = new T.Mesh(
    sculptGeometry(data, { detail: 'lite' }).clone(),
    new T.MeshLambertMaterial({ vertexColors: true }),
  );
  obj.position.set(x, y, z);
  obj.scale.setScalar(scale);
  parent.add(obj);
}
export function part(parent: T.Object3D, kind: Part) {
  if (kind === 'bolt') {
    round(parent, navy, 0, 0.26, 0, 0.15, 0.5);
    round(parent, '#94b7c6', 0, 0.55, 0, 0.33, 0.22, 0.33, 6);
    for (let i = 1; i < 4; i++) round(parent, '#b4dbe0', 0, i * 0.12, 0, 0.2, 0.06);
  } else if (kind === 'cog') {
    round(parent, red, 0, 0.18, 0, 0.34, 0.23);
    for (let i = 0; i < 4; i++)
      block(parent, red, 0, 0.18, 0, 0.16, 0.2, 0.88).rotation.y = (i * Math.PI) / 4;
    round(parent, navy, 0, 0.32, 0, 0.14, 0.07);
  } else {
    round(parent, navy, 0, 0.1, 0, 0.27, 0.2);
    round(parent, gold, 0, 0.33, 0, 0.22, 0.34, 0.18);
    round(parent, cream, 0, 0.53, 0, 0.18, 0.09, 0.09);
  }
}

function landscape(scene: T.Scene) {
  block(scene, '#7fbd76', 0, -0.45, 0, 21, 0.78, 15, 0.36);
  block(scene, '#d4b785', 0, -0.05, 0, 17, 0.11, 3.65);
  for (let i = -7; i <= 7; i++) block(scene, cream, i, 0.011, 0, 0.48, 0.015, 0.075);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++)
      prop(scene, i % 3 === 0 ? blossom : pine, side * 8.65, i * 1.8 - 6, 0.65 + (i % 3) * 0.18);
    if (side < 0)
      for (let i = -4; i <= 4; i++) prop(scene, i % 3 === 0 ? blossom : pine, i * 1.95, side * 6.8, 0.9);
    for (const x of [-7.4, -2.5, 2.5, 7.4]) {
      prop(scene, bush, x, side * 3, 0.94);
      prop(scene, flowers, x, side * 1.99, 0.7);
    }
  }
}

function partSheds(scene: T.Scene, yard: Yard) {
  const root = group(scene);
  const layout = yardStations(yard);
  for (const [i, id] of parts.entries()) {
    const x = bay(layout.indexOf(id));
    const shed = group(root, x, 0, 3.45);
    const paint = markerColours[i]!;
    block(shed, navy, 0, 0.29, 0, 3.7, 0.66, 2.25, 0.12);
    block(shed, '#b97145', 0, 0.68, 0, 3.94, 0.18, 2.42);
    block(shed, paint, 0, 0.4, 1.14, 3.34, 0.41, 0.09);
    for (const side of [-1, 1]) {
      block(shed, cream, side * 1.64, 1.16, 0.89, 0.13, 1.2, 0.13);
      prop(shed, crate, side * 1.18, -0.24, 0.73, 0.77);
    }
    for (let j = -4; j <= 4; j++)
      block(shed, j % 2 ? cream : paint, j * 0.44, 1.79, 0.8, 0.445, 0.16, 0.88).rotation.x = -0.22;
    for (let j = -1; j <= 1; j++) part(group(shed, j * 1.15, 0.91, -0.24), id);
    round(root, paint, x, 0.019, 1.23, 0.59, 0.025);
  }
  return root;
}

function projects(scene: T.Scene, yard: Yard) {
  const root = group(scene);
  const ticks: ((seconds: number) => void)[] = [];
  for (let i = 0; i < beds; i++) {
    const x = (i - 2.5) * 2.48;
    block(root, '#906044', x, 0.05, 5.48, 2.13, 0.21, 1.06);
    block(root, '#623f31', x, 0.16, 5.48, 1.92, 0.07, 0.85);
    const plant = yard.border?.[i];
    if (plant) prop(root, { pine, blossom, flowers }[plant], x, 5.48, plant === 'flowers' ? 1.06 : 0.52, 0.2);
  }
  const layout = yardStations(yard);
  machines.forEach((machine, i) => {
    const x = bay(layout.indexOf(machine));
    const site = group(root, x, 0, -3.65);
    round(root, markerColours[i]!, x, 0.019, -1.23, 0.59, 0.025);
    const colour = paints[yard.colours[machine]]!;
    const installed = yard.installed[machine];
    const running = installed.length === 3 && !yard.paused.includes(machine);
    block(site, '#7b998d', 0, 0.02, 0, 4.1, 0.16, 3.3, 0.1);
    block(site, '#f1d398', 0, 0.13, 0, 3.85, 0.14, 3.06);
    for (const [j, p] of parts.entries()) {
      round(site, installed.includes(p) ? '#68e39a' : navy, j * 0.44, 0.24, 1.28, 0.14, 0.08);
    }
    if (machine === 'mill') {
      round(site, cream, 0, 1.42, 0, 1, 2.56, 0.6, 12);
      round(site, colour, 0, 2.96, 0, 0.89, 0.85, 0.06, 12);
      block(site, installed.includes('bolt') ? colour : navy, 0, 0.71, 0.92, 0.65, 1, 0.15, 0.07);
      const rotor = group(site, 0, 2.28, 1.14);
      if (installed.includes('cog'))
        for (let n = 0; n < 4; n++) {
          const wing = group(rotor);
          wing.rotation.z = (n * Math.PI) / 2 + 0.38;
          block(wing, navy, 0, 0.84, 0, 0.11, 1.68, 0.13);
          block(wing, colour, 0.18, 1.09, 0, 0.39, 1.12, 0.11);
          block(wing, cream, 0.18, 1.52, 0.07, 0.39, 0.18, 0.06);
        }
      round(rotor, installed.includes('lamp') ? gold : navy, 0, 0, 0.09, 0.25, 0.32).rotation.x = Math.PI / 2;
      if (running) ticks.push((s) => (rotor.rotation.z = -s * 0.78));
    } else if (machine === 'train') {
      for (const r of [1.18, 1.58]) {
        const rail = new T.Mesh(
          new T.TorusGeometry(r, 0.048, 6, 48),
          new T.MeshStandardMaterial({ color: navy }),
        );
        rail.rotation.x = Math.PI / 2;
        rail.scale.y = 0.63;
        rail.position.y = 0.28;
        site.add(rail);
      }
      const engine = group(site);
      block(engine, colour, 0, 0.57, 0, 0.72, 0.4, 1.27);
      if (installed.includes('bolt')) {
        block(engine, navy, 0, 0.98, -0.32, 0.7, 0.62, 0.62);
        block(engine, cream, 0, 1.35, -0.32, 0.86, 0.14, 0.8);
        for (const d of [-1, 1]) block(engine, '#b3f0ff', d * 0.35, 1, -0.32, 0.06, 0.32, 0.34);
      }
      if (installed.includes('cog'))
        for (const d of [-1, 1])
          for (const z of [-0.38, 0.38])
            round(engine, red, d * 0.37, 0.45, z, 0.21, 0.12).rotation.z = Math.PI / 2;
      if (installed.includes('lamp')) round(engine, gold, 0, 0.75, 0.65, 0.17, 0.16).rotation.x = Math.PI / 2;
      round(engine, navy, 0, 0.97, 0.33, 0.11, 0.58, 0.18);
      if (yard.order === 'packed') prop(site, crate, 0, 0, 0.72, 0.19);
      const move = (s: number) => {
        engine.position.set(1.38 * Math.cos(s), 0, 0.87 * Math.sin(s));
        engine.rotation.y = Math.atan2(-1.38 * Math.sin(s), 0.87 * Math.cos(s));
      };
      move(0.4);
      if (running) ticks.push(move);
    } else {
      if (yard.order === 'delivered') prop(site, crate, 0, 1, 0.6, 0.2);
      for (const x of [-1, 1]) {
        block(site, colour, x, 0.42, 0, 1.32, 0.48, 2);
        block(site, '#74482e', x, 0.68, 0, 1.17, 0.09, 1.85);
        if (installed.includes('bolt')) prop(site, flowers, x, 0, 0.77, 0.72);
        if (running) prop(site, yard.order === 'grown' ? pine : blossom, x, -0.43, 0.65, 0.65);
      }
      if (installed.includes('cog')) {
        round(site, teal, 0, 1, 0, 0.13, 1.58);
        const sprinkler = group(site, 0, 1.82, 0);
        block(sprinkler, teal, 0, 0, 0, 2.25, 0.17, 0.17);
        if (running) {
          for (let j = 0; j < 14; j++)
            round(sprinkler, '#68dff4', j % 2 ? 1 : -1, -(j % 7) * 0.15, 0, 0.06, 0.12);
          ticks.push((s) => (sprinkler.rotation.y = 0.6 * Math.sin(s * 2)));
        }
      }
      if (installed.includes('lamp')) for (const x of [-1.45, 1.45]) part(group(site, x, 0.69, 0.75), 'lamp');
    }
  });
  return { root, ticks };
}

// Keep the player's actual six colours and beat sequence visible on the yard.
function showProjects(scene: T.Scene, yard: Yard, reduced: boolean) {
  const root = group(scene);
  const ticks: ((s: number) => void)[] = [];
  const parade = yard.projects?.parade.installed;
  if (parade) {
    const line = group(root, 0, 0, -5.42);
    for (const x of [-7.2, -2.45, 2.45, 7.2]) {
      round(line, navy, x, 1.02, 0, 0.072, 2.04);
      round(line, gold, x, 2.1, 0, 0.13, 0.18);
    }
    const lights = parade.lamps.map((colour, i) => {
      const x = (i - 2.5) * 2.4;
      const lamp = group(line, x, 1.42, 0);
      round(lamp, navy, 0, 0.27, 0, 0.025, 0.44);
      const shade = round(lamp, paints[colour], 0, 0, 0, 0.23, 0.41, 0.22, 8);
      for (const y of [-0.216, 0.216]) round(lamp, navy, 0, y, 0, 0.15, 0.065);
      shade.material.emissive.set(paints[colour]);
      shade.material.emissiveIntensity = 0.65;
      return shade.material;
    });
    for (const x of [-4.8, 0, 4.8]) block(line, navy, x, 1.93, 0, 4.8, 0.04, 0.04);
    if (!reduced)
      ticks.push((s) => {
        const pattern = paradeFrame(parade.motion, Math.floor(s * 1.75));
        lights.forEach((mat, i) => (mat.emissiveIntensity = pattern[i] ? 1.42 : 0.03));
      });
  }
  const band = yard.projects?.band.installed;
  if (band) {
    const stage = group(root, bay(yardStations(yard).indexOf('garden')), 0, -2.52);
    block(stage, navy, 0, 0.47, 0, 3.35, 0.19, 0.78);
    block(stage, cream, 0, 0.58, 0, 3.42, 0.06, 0.79);
    const players = band.instruments.map((instrument, i) => {
      const foot = group(stage, i - 1, 0.61, 0);
      const musician = factoryRobot({ paint: [2, 0, 3][i]!, stripe: true, tank: false });
      musician.scale.setScalar(0.74);
      foot.add(musician);
      if (instrument === 'drum') {
        round(foot, red, 0, 0.14, 0.43, 0.2, 0.22);
        round(foot, cream, 0, 0.265, 0.43, 0.21, 0.04);
      } else if (instrument === 'bell') {
        round(foot, gold, 0, 0.18, 0.43, 0.19, 0.21, 0.09);
        round(foot, navy, 0, 0.3, 0.43, 0.04, 0.08);
      } else for (let j = -1; j <= 1; j++) round(foot, teal, j * 0.13, 0.13, 0.43, 0.05, 0.24 + j * 0.08);
      return foot;
    });
    if (!reduced)
      ticks.push((s) => {
        const beat = s * 2;
        const performer = band.beats[Math.floor(beat) % 4];
        players.forEach((obj, i) => {
          const f = i === performer ? Math.sin((beat % 1) * Math.PI) : 0;
          obj.position.y = 0.61 + f * 0.14;
          obj.rotation.z = (i === 1 ? -1 : 1) * f * 0.14;
        });
      });
  }
  return { root, ticks };
}

// A single batch for the gravel, clover and grass along the road.
function verge(scene: T.Scene) {
  const count = 950;
  const geometry = new T.IcosahedronGeometry(1, 0);
  const mat = new T.MeshLambertMaterial();
  const bits = new T.InstancedMesh(geometry, mat, count);
  let seed = 209;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const transform = new T.Object3D();
  for (let i = 0; i < count; i++) {
    const x = 16 * random() - 8,
      sign = i % 2 ? 1 : -1,
      gravel = i % 4 < 2;
    const z = sign * (gravel ? 1.36 + random() * 0.42 : 1.84 + random() * 4.4);
    const r = 0.02 + random() * 0.07;
    transform.position.set(x, gravel ? 0.009 : -0.02, z);
    transform.scale.set(r, gravel ? 0.009 : r * 1.8, r * 0.7);
    transform.rotation.set(0, random() * Math.PI, gravel ? 0 : random() - 0.5);
    transform.updateMatrix();
    bits.setMatrixAt(i, transform.matrix);
    bits.setColorAt(i, new T.Color(gravel ? (i % 3 ? '#bb9969' : '#f6d498') : i % 3 ? '#669c4b' : '#acd55a'));
  }
  scene.add(bits);
}

export function openYard(
  host: HTMLElement,
  design: Design,
  initial: Yard,
  reduced: boolean,
  visit: (at: Station) => void,
) {
  const renderer = factoryRenderer();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color('#a7ddd7');
  const camera = new T.OrthographicCamera(-8.9, 8.9, 5.6, -5.6, 0.1, 60);
  camera.position.set(0, 16, 14);
  camera.lookAt(0, 0.55, 0);
  camera.updateMatrixWorld();
  const sun = new T.DirectionalLight('#fff1d1', 2.08);
  sun.position.set(-7, 12, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 0.5, far: 35 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.0003;
  const sky = new T.HemisphereLight('#ffffef', '#adc8dc', 1.92);
  scene.add(sun, sky);
  landscape(scene);
  verge(scene);
  let performanceSet = showProjects(scene, initial, reduced);
  let sheds = partSheds(scene, initial);
  let sites = projects(scene, initial);
  const robot = factoryRobot(design);
  robot.scale.setScalar(1.32);
  scene.add(robot);
  robot.position.copy(dock(initial));
  const cargo = group(robot, 0, design.tank ? 1 : 0.69, 0);
  const shadow = round(scene, '#493427', 0, 0.045, 0, 0.75, 0.007);
  shadow.material.transparent = true;
  shadow.material.opacity = 0.22;
  let yard = initial,
    frame = 0,
    last = 0,
    clock = 0,
    disposed = false;
  const target = robot.position.clone();
  const canvas = renderer.domElement;
  host.append(canvas);
  const near = new T.Vector3();
  let close = false,
    inView = true,
    suspended = false;
  const offset = new T.Vector3(0, 16, 14);
  function lighting(root: T.Object3D) {
    renderer.shadowMap.needsUpdate = true;
    root.traverse((mesh) => {
      if (mesh instanceof T.Mesh && mesh !== shadow) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
  }
  lighting(scene);
  robot.traverse((o) => (o.castShadow = false));
  renderer.shadowMap.needsUpdate = true;
  const render = () => {
    const x = close ? robot.position.x : 0;
    const z = close ? robot.position.z * 1.63 : 0;
    camera.position.copy(offset);
    camera.position.x += x;
    camera.position.z += z;
    camera.lookAt(x, 0.55, z);
    shadow.position.set(robot.position.x, 0.045, robot.position.z);
    renderer.render(scene, camera);
  };
  function animate(now: number) {
    frame = 0;
    if (disposed || suspended || document.hidden || !inView || !host.clientWidth) return;
    if (now - last < 1000 / 30) {
      frame = requestAnimationFrame(animate);
      return;
    }
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    clock += dt;
    const delta = near.subVectors(target, robot.position);
    const distance = delta.length();
    if (distance > 0.001) {
      robot.rotation.y = Math.atan2(delta.x, delta.z);
      robot.roll(Math.min(dt * 8, distance));
      robot.position.addScaledVector(delta, Math.min(1, (dt * 8) / distance));
      if (robot.position.distanceTo(target) < 0.001) robot.rotation.y = target.z < 0 ? Math.PI : 0;
    }
    if (!reduced) {
      for (const tick of sites.ticks) tick(clock);
      for (const tick of performanceSet.ticks) tick(clock);
    }
    render();
    if (distance > 0.001 || (!reduced && (sites.ticks.length || performanceSet.ticks.length)))
      frame = requestAnimationFrame(animate);
  }
  function refresh() {
    if (disposed || suspended || !host.clientWidth) return;
    const w = Math.min(1540, Math.ceil(host.clientWidth * Math.min(devicePixelRatio, 2)));
    if (canvas.width !== w) renderer.setSize(w, Math.round((w * 11.2) / 17.8), false);
    render();
    if (!frame) frame = requestAnimationFrame(animate);
  }
  const observer = new ResizeObserver(refresh);
  observer.observe(host);
  const visible = new IntersectionObserver(([entry]) => {
    inView = !!entry?.isIntersecting;
    if (inView) refresh();
  });
  visible.observe(host);
  document.addEventListener('visibilitychange', refresh);
  const pointer = (event: MouseEvent) => {
    const rect = canvas.getBoundingClientRect();
    const u = (event.clientX - rect.left) / rect.width,
      v = (event.clientY - rect.top) / rect.height;
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(u * 2 - 1, 1 - v * 2), camera);
    const point = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3());
    if (!point) return;
    if (Math.abs(point.z) < 0.85 && !reduced) {
      target.set(T.MathUtils.clamp(point.x, -7, 7), 0.03, point.z);
      refresh();
      return;
    }
    const i = T.MathUtils.clamp(Math.round(point.x / 5) + 1, 0, 2) + (point.z < 0 ? 0 : 3);
    visit(yardStations(yard)[i]!);
  };
  canvas.addEventListener('click', pointer);
  function show(next: Yard) {
    const dim = next.dusk === true;
    sun.color.set(dim ? '#ffc3a3' : '#fff1d1');
    sun.intensity = dim ? 0.64 : 2.08;
    sky.color.set(dim ? '#a5bfff' : '#ffffef');
    sky.intensity = dim ? 0.96 : 1.92;
    const layoutChanged = next.layout !== yard.layout;
    if (
      layoutChanged ||
      JSON.stringify([next.projects?.band.installed, next.projects?.parade.installed]) !==
        JSON.stringify([yard.projects?.band.installed, yard.projects?.parade.installed])
    ) {
      discard(performanceSet.root);
      performanceSet = showProjects(scene, next, reduced);
      lighting(performanceSet.root);
    }
    if (layoutChanged) {
      discard(sheds);
      sheds = partSheds(scene, next);
      lighting(sheds);
    }
    if (
      layoutChanged ||
      next.border !== yard.border ||
      next.order !== yard.order ||
      next.installed !== yard.installed ||
      next.paused !== yard.paused ||
      next.colours !== yard.colours
    ) {
      discard(sites.root);
      sites = projects(scene, next);
      lighting(sites.root);
    }
    for (const child of [...cargo.children]) discard(child);
    if (next.cargo) part(cargo, next.cargo);
    yard = next;
    target.copy(dock(next));
    if (reduced) robot.position.copy(target);
    if (robot.position.equals(target)) robot.rotation.y = target.z < 0 ? Math.PI : 0;
    refresh();
  }
  show(initial);
  return {
    show,
    suspend(value: boolean) {
      suspended = value;
      if (!value) refresh();
    },
    zoom(enabled: boolean) {
      close = enabled;
      camera.zoom = close ? 1.84 : 1;
      camera.updateProjectionMatrix();
      refresh();
    },
    destroy() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      visible.disconnect();
      document.removeEventListener('visibilitychange', refresh);
      canvas.removeEventListener('click', pointer);
      sun.shadow.dispose();
      discard(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
