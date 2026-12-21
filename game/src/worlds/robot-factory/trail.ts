import * as T from 'three';
import { block, discard, factoryRobot } from '@world/factoryRobot';
import { mergeSculpts, type Placed, type SculptData } from '@world/sculpt';
import oak from '@world/sculpt/data/treeOak.json';
import pine from '@world/sculpt/data/treePine.json';
import blossom from '@world/sculpt/data/treeBlossom.json';
import bush from '@world/sculpt/data/bush.json';
import grass from '@world/sculpt/data/grassTuft.json';
import daisies from '@world/sculpt/data/daisies.json';
import flowers from '@world/sculpt/data/buttercups.json';
import crate from '@world/sculpt/data/crate.json';
import stones from '@world/sculpt/data/stones.json';
import duck from '@world/sculpt/data/duck.json';
import { clearings, places, type Trail } from '@core/session/helperTrail';
import {
  friendPosition,
  safeTrailPoint,
  trailPath,
  trailStep,
  type TrailPoint,
} from '@core/session/trailPaths';
import type { Design } from '@core/session/factory';
import type { Yard } from '@core/session/factoryYard';
import { factoryRenderer } from './renderer';
import { part } from './yard';

// A seeded surface keeps the path and stone chips still as the camera moves.
function meadow(scene: T.Scene, rand: () => number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1536;
  const g = canvas.getContext('2d')!;
  g.setTransform(48, 0, 0, 48, 768, 768);
  g.fillStyle = '#89b864';
  g.fillRect(-16, -16, 32, 32);
  for (let i = 0; i < 650; i++) {
    const x = rand() * 30 - 15,
      z = rand() * 30 - 15;
    const brush = g.createRadialGradient(x, z, 0, x, z, 1 + rand() * 2);
    brush.addColorStop(0, i % 2 ? '#39633922' : '#ffff922a');
    brush.addColorStop(1, '#f7f3b000');
    g.fillStyle = brush;
    g.fillRect(x - 3, z - 3, 6, 6);
  }
  const road = new Path2D();
  road.roundRect(-6, -5, 12, 10, 1.1);
  g.lineJoin = 'round';
  for (const [width, c] of [
    [2.22, '#86704750'],
    [2.12, '#c49d6b'],
    [2, '#dab178'],
    [1.88, '#e2ba83'],
  ] as const) {
    g.lineWidth = width;
    g.strokeStyle = c;
    g.stroke(road);
  }
  const onRoad = (x: number, z: number) => {
    const dx = Math.abs(x) - 4.9,
      dz = Math.abs(z) - 3.9;
    return Math.hypot(Math.max(0, dx), Math.max(0, dz)) + Math.min(0, Math.max(dx, dz)) - 1.1;
  };
  for (let i = 0; i < 23000; i++) {
    const x = rand() * 24 - 12,
      z = rand() * 24 - 12;
    const d = Math.abs(onRoad(x, z));
    g.fillStyle = d < 1 ? (i % 2 ? '#a66e3d40' : '#fff7ce65') : i % 2 ? '#58844244' : '#d8e67454';
    const r = rand() * 0.047 + 0.012;
    g.beginPath();
    g.ellipse(x, z, r * (d > 0.9 && d < 1.2 ? 2.4 : 1), r * 0.55, rand() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const floor = new T.Mesh(new T.PlaneGeometry(32, 32), new T.MeshLambertMaterial({ map: tex }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  return tex;
}
function changes(scene: T.Scene) {
  const apples = new T.Group(),
    water = new T.Group(),
    lamps = new T.Group();
  scene.add(apples, water, lamps);
  function ball(parent: T.Object3D, x: number, y: number, z: number, r: number, c: string) {
    const fruit = new T.Mesh(new T.SphereGeometry(r, 12, 8), new T.MeshStandardMaterial({ color: c }));
    fruit.position.set(x, y, z);
    parent.add(fruit);
    return fruit;
  }
  for (let i = 0; i < 8; i++)
    ball(
      apples,
      -7.46 + (i % 4) * 0.3,
      0.29,
      -6.74 + (i % 2) * 0.26 + (i >= 4 ? 0.22 : 0),
      0.144,
      i % 3 ? '#db4833' : '#ffc33e',
    );
  const ripples = [-1, 1].map((s) => {
    const ring = new T.Mesh(
      new T.RingGeometry(0.49, 0.53, 28),
      new T.MeshBasicMaterial({ color: '#e6fcff', transparent: true, opacity: 0.7 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(s < 0 ? 4.9 : 6.65, 0.046, s < 0 ? -8 : -7.9);
    water.add(ring);
    return ring;
  });
  for (let side of [-1, 1]) {
    const x = 6 + side * 1.72;
    block(scene, '#9a613c', x, 0.89, 3.12, 0.12, 1.78, 0.12);
    block(scene, '#633d29', x, 1.84, 3.12, 0.42, 0.13, 0.42);
    const lantern = ball(lamps, x, 1.59, 3.12, 0.22, '#ffbd40');
    lantern.material.emissive.set('#ffbf4e');
  }
  const fire = ball(lamps, 6, 0.22, 3.92, 0.22, '#e88132');
  fire.material.emissive.set('#ff9139');
  return {
    show(done: Trail['helped']) {
      apples.visible = done.includes('orchard');
      water.visible = done.includes('pond');
      lamps.visible = done.includes('camp');
    },
    tick(time: number) {
      for (const ring of ripples) ring.scale.setScalar(0.8 + (time % 1.7) * 0.52);
      fire.scale.y = 1.38 + 0.24 * Math.sin(time * 6);
    },
  };
}

function scenery(scene: T.Scene) {
  const pieces: Placed[] = [];
  let seed = 57;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function place(data: SculptData, x: number, z: number, scale = 1, y = 0) {
    const at = new T.Matrix4().makeRotationY(random() * 6.28);
    at.scale(new T.Vector3(scale, scale, scale));
    at.setPosition(x, y, z);
    pieces.push({ data, at, options: { detail: 'lite' } });
  }
  const tex = meadow(scene, random);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 19; i++) {
      const x = 1.6 * i - 14;
      place(i % 2 ? pine : oak, x, sign * (11 + random() * 2), 0.8 + random());
      place(i % 3 ? pine : blossom, sign * (11 + random() * 2), x, 0.8 + random() * 0.7);
    }
  }
  for (let i = 0; i < 720; i++) {
    const x = random() * 28 - 14,
      z = random() * 24 - 12;
    if (Math.hypot(x - 6, z + 8.45) < 3) continue;
    if (
      (Math.abs(Math.abs(x) - 6) < 1.04 && Math.abs(z) < 6.1) ||
      (Math.abs(Math.abs(z) - 5) < 1.04 && Math.abs(x) < 7.1)
    )
      continue;
    place(i % 6 ? grass : i % 12 ? daisies : flowers, x, z, 0.48 + random() * 0.72);
  }
  for (let i = 0; i < 5; i++) {
    place(i % 2 ? oak : blossom, -10 + i * 1.75, -8 - random(), 1.2);
    place(bush, -9.2 + i * 1.7, -7.45, 0.9);
  }
  place(crate, -7, -6.6);
  for (let i = 0; i < 7; i++) place(stones, 3.5 + i * 0.82, -9 + random() * 0.6, 0.95);
  const pond = new T.Mesh(
    new T.CylinderGeometry(2.8, 2.8, 0.06, 40),
    new T.MeshStandardMaterial({ color: '#70c8d3' }),
  );
  pond.position.set(6, 0, -8.45);
  pond.scale.z = 0.64;
  scene.add(pond);
  place(duck, 4.9, -8, 0.91, 0.03);
  place(duck, 6.65, -7.9, 0.72, 0.03);
  for (let i = 0; i < 3; i++) place(pine, 8 + i, 2 + i * 1.5, 1.1);
  for (const sign of [-1, 1])
    block(scene, sign < 0 ? '#ef9959' : '#c66d3e', 6 + sign * 0.58, 1, 2.5, 0.11, 2.42, 2.8).rotation.z =
      sign * 0.56;
  block(scene, '#d7803f', 6, 1.92, 2.5, 0.15, 0.15, 3);
  for (let i = 0; i < 4; i++) place(bush, -9, 2 + i);
  for (const x of [-7.3, -4.7]) block(scene, '#965f3d', x, 0.95, 3.6, 0.2, 2, 0.24);
  block(scene, '#207874', -6, 2, 3.6, 3.2, 0.55, 0.35);
  for (let i = 0; i < 3; i++) block(scene, '#ffe3a3', -6.5 + i * 0.5, 2, 3.8, 0.27, 0.24, 0.08);
  const terrain = mergeSculpts(pieces);
  terrain.material = new T.MeshLambertMaterial({ vertexColors: true });
  scene.add(terrain);
  return tex;
}

export function driveTrail(
  host: HTMLElement,
  design: Design,
  saved: Trail,
  reduced: boolean,
  arrive: (x: number, z: number) => void,
) {
  const renderer = factoryRenderer();
  const scene = new T.Scene();
  scene.background = new T.Color('#c1ecf5');
  scene.fog = new T.Fog('#c1ecf5', 13, 27);
  const camera = new T.PerspectiveCamera(50, 1, 0.1, 55);
  const sun = new T.DirectionalLight('#ffe9c7', 2.2);
  sun.position.set(-10, 18, 7);
  scene.add(sun, new T.HemisphereLight('#fffcea', '#bdc9d3', 1.87));
  const surface = scenery(scene);
  const effects = changes(scene);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 0.1, far: 50 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.026;
  scene.traverse((obj) => {
    if (obj instanceof T.Mesh && obj.geometry.type !== 'PlaneGeometry') obj.castShadow = true;
  });
  renderer.shadowMap.needsUpdate = true;
  const bot = factoryRobot(design);
  const restored = safeTrailPoint(saved);
  bot.position.set(restored.x, 0.03, restored.z);
  bot.rotation.y = Math.PI;
  scene.add(bot);
  const shade = (parent: T.Object3D) => {
    const mesh = new T.Mesh(
      new T.CircleGeometry(0.57, 20),
      new T.MeshBasicMaterial({ color: '#4b4329', transparent: true, opacity: 0.2 }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.01;
    parent.add(mesh);
  };
  shade(bot);
  const helpers = places.map((place, i) => {
    const { x, z } = friendPosition(place);
    const friend = factoryRobot({ paint: [2, 1, 3][i]!, stripe: true, tank: i === 1 });
    friend.position.set(x, 0.03, z);
    friend.scale.setScalar(0.86);
    shade(friend);
    scene.add(friend);
    const beacon = new T.Mesh(
      new T.OctahedronGeometry(0.22),
      new T.MeshStandardMaterial({ color: '#ffd050', emissive: '#8a4805' }),
    );
    beacon.position.set(0, 1.6, 0);
    friend.add(beacon);
    return { friend, beacon, x };
  });
  const crate = new T.Group();
  crate.position.y = design.tank ? 1 : 0.69;
  bot.add(crate);
  const canvas = renderer.domElement;
  host.append(canvas);
  let route: TrailPoint[] = [];
  let frame = 0,
    last = 0,
    time = 0,
    moving = restored.x !== saved.x || restored.z !== saved.z,
    disposed = false,
    trip = saved.trip,
    helped = saved.helped;
  const held = new Set<string>();
  function render() {
    const p = bot.position;
    camera.position.set(p.x, 6.3, p.z + 6.5);
    camera.lookAt(p.x, 0, p.z - 1.55);
    renderer.render(scene, camera);
  }
  function finish() {
    if (!moving) return;
    moving = false;
    arrive(bot.position.x, bot.position.z);
  }
  function travelTo(point: TrailPoint) {
    const dx = point.x - bot.position.x,
      dz = point.z - bot.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance > 0) {
      bot.rotation.y = Math.atan2(dx, dz);
      bot.position.set(point.x, 0.03, point.z);
      bot.roll(distance);
      moving = true;
    }
  }
  function step(now: number) {
    frame = 0;
    if (disposed || document.hidden || !host.clientWidth) return;
    if (!moving && !held.size && now - last < 1000 / 24) {
      wake();
      return;
    }
    const dt = Math.min(held.size ? 0.12 : 0.38, last ? (now - last) / 1000 : 0);
    last = now;
    time += dt;
    const p = bot.position;
    const dx = Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'));
    const dz = Number(held.has('ArrowDown')) - Number(held.has('ArrowUp'));
    if (dx || dz) {
      const speed = (dt * 5.2) / Math.hypot(dx, dz);
      travelTo(trailStep(p, dx * speed, dz * speed));
    } else if (!held.size) {
      let remaining = dt * 5.2;
      while (route.length && remaining > 0) {
        const next = route[0]!;
        const distance = Math.hypot(next.x - p.x, next.z - p.z);
        if (distance <= remaining) {
          travelTo(next);
          route.shift();
          remaining -= distance;
        } else {
          travelTo({
            x: p.x + ((next.x - p.x) * remaining) / distance,
            z: p.z + ((next.z - p.z) * remaining) / distance,
          });
          remaining = 0;
        }
      }
      if (!route.length) finish();
    }
    if (!reduced) effects.tick(time);
    if (!reduced)
      helpers.forEach(({ friend, x, beacon }, i) => {
        if (beacon.visible) beacon.position.y = 1.64 + 0.12 * Math.sin(time * 2 + i);
        else {
          friend.position.x = x + Math.sin(time) * 0.24;
          friend.rotation.y = Math.cos(time) * 0.65;
        }
      });
    render();
    if (moving || held.size || !reduced) wake();
  }
  function wake() {
    if (!frame && !disposed) frame = requestAnimationFrame(step);
  }
  function go(x: number, z: number) {
    held.clear();
    route = trailPath(bot.position, { x, z });
    if (reduced && route.length) {
      const destination = route[route.length - 1]!;
      bot.position.set(destination.x, 0.03, destination.z);
      route = [];
    }
    moving = true;
    wake();
  }
  function show(yard: Yard, trail: Trail) {
    if (trip !== trail.trip) {
      trip = trail.trip;
      const point = safeTrailPoint(trail);
      bot.position.set(point.x, 0.03, point.z);
      route = [];
      held.clear();
      moving = point.x !== trail.x || point.z !== trail.z;
    }
    helped = trail.helped;
    effects.show(helped);
    helpers.forEach(({ friend, beacon, x }, i) => {
      const ready = helped.includes(places[i]!);
      beacon.visible = !ready;
      friend.position.x = x;
      friend.rotation.z = ready ? 0 : 0.27;
      friend.rotation.y = 0;
    });
    for (const child of [...crate.children]) discard(child);
    if (yard.cargo) part(crate, yard.cargo);
    wake();
  }
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h || disposed) return;
    const scale = Math.min(1.5, devicePixelRatio, 1152 / w, 1024 / h);
    renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    render();
    wake();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const key = (event: KeyboardEvent) => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if (event.type === 'keydown') {
      route = [];
      held.add(event.key);
    } else held.delete(event.key);
    wake();
  };
  const stop = () => {
    held.clear();
    route = [];
    finish();
    wake();
  };
  window.addEventListener('keydown', key);
  window.addEventListener('keyup', key);
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', stop);
  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect();
    const ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height),
      camera,
    );
    const point = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3());
    if (point) {
      const mark = helpers.find(
        (o) => Math.hypot(o.friend.position.x - point.x, o.friend.position.z - point.z) < 1.2,
      );
      if (mark) go(...clearings[places[helpers.indexOf(mark)]!]);
      else go(point.x, point.z);
    }
  };
  resize();
  return {
    go,
    checkpoint:finish,
    show,
    destroy() {
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', stop);
      observer.disconnect();
      surface.dispose();
      sun.shadow.dispose();
      discard(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
