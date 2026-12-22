import {playCamera} from '../playCamera';
import { lightFloor } from './lightFloor';
import { tilePoint } from '@core/session/lightTrail';
import * as T from 'three';
import { drivePath, driveStep, stationPoint, type Point } from '@core/session/drivePaths';
import { initialPosition, looseGear, loose, location, type Target } from '@core/session/drive';
import { yardStations, type Yard } from '@core/session/factoryYard';
import type { Design } from '@core/session/factory';
import { factoryRobot, discard, block } from '@world/factoryRobot';
import { grounds } from './grounds';
import { driveSites } from './driveSites';
import { factoryRenderer } from './renderer';
import { part } from './yard';

export function drive(
  host: HTMLElement,
  design: Design,
  initial: Yard,
  reduced: boolean,
  arrive: (p: Point, id?: Target) => void,
  focus: (p: Point, busy: boolean) => Target | undefined,
  anchor: (x: number, y: number) => void,
) {
  const renderer = factoryRenderer();
  const canvas = renderer.domElement;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(50, 1, 0.1, 85);
  const sky = new T.Color('#c3ebf1');
  scene.background = sky;
  scene.fog = new T.Fog(sky, 14, 39);
  const sun = new T.DirectionalLight('#fff1ce', 2.18);
  sun.position.set(-13, 22, 9);
  const hemi = new T.HemisphereLight('#fffbe5', '#bed2cd', 1.85);
  scene.add(sun, hemi);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, bottom: -20, top: 20, near: 0.1, far: 58 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.025;
  const clean = grounds(scene);
  let yard = initial,
    models = driveSites(scene, initial, reduced),
    p = initialPosition(yard);
  function shade(group: T.Object3D) {
    group.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        obj.receiveShadow = true;
        if (obj.geometry.type !== 'PlaneGeometry') obj.castShadow = true;
      }
    });
    renderer.shadowMap.needsUpdate = true;
  }
  shade(scene);
  const floor = lightFloor(scene);
  let editing = false;
  let run: { route: number[]; progress: (index: number) => void } | undefined;
  const bot = factoryRobot(design);
  scene.add(bot);
  bot.scale.setScalar(1.27);
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.65, 32),
    new T.MeshBasicMaterial({ color: '#4a3626', transparent: true, opacity: 0.25, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const load = new T.Group();
  load.position.y = design.tank ? 1.0 : 0.76;
  bot.add(load);
  const gear = new T.Group();
  scene.add(gear);
  function gold(to: T.Group) {
    const ring = new T.Mesh(
      new T.TorusGeometry(0.38, 0.134, 10, 26),
      new T.MeshStandardMaterial({ color: '#fca914', emissive: '#663300' }),
    );
    to.add(ring);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      block(to, '#ffc431', 0.5 * Math.sin(a), 0.5 * Math.cos(a), 0, 0.17, 0.23, 0.21).rotation.z = -a;
    }
  }
  gold(gear);
  gear.position.set(loose.x, 0.69, loose.z);
  const waypoint = new T.Mesh(
    new T.RingGeometry(0.27, 0.35, 28),
    new T.MeshBasicMaterial({ color: '#fff8be', side: T.DoubleSide }),
  );
  waypoint.rotation.x = -Math.PI / 2;
  waypoint.visible = false;
  scene.add(waypoint);
  const sparks = Array.from({ length: 16 }, (_, i) => {
    const spark = new T.Mesh(
      new T.OctahedronGeometry(0.09),
      new T.MeshBasicMaterial({ color: i % 2 ? '#ffcf37' : '#fff2b5' }),
    );
    scene.add(spark);
    spark.visible = false;
    return spark;
  });
  let path: Point[] = [],
    goal: Target | undefined,
    moving = false,
    time = 0,
    frame = 0,
    last = 0,
    disposed = false,
    burst = -1;
  const pressed = new Set<string>();
  const centre = new T.Vector3(p.x, 0, p.z);
  const tmp = new T.Vector3();
  const pad = new T.Vector2();
  const dir = new T.Vector2();
  let width = 0,
    height = 0;
  function point(id: Target) {
    return id === 'loose' ? loose : stationPoint(yardStations(yard).indexOf(id));
  }
  function render() {
    if (!width || !height) return;
    zoom.enable(!editing);
    const factor=editing?1:zoom.distance;
    const behind=(width<height?9.4:8.1)*factor;
    camera.position.set(centre.x, 0.3+7.6*factor**1.35, centre.z + behind);
    camera.lookAt(centre.x, 0.3, centre.z - 2.65);
    camera.updateMatrixWorld();
    bot.position.set(p.x, 0.035, p.z);
    shadow.position.set(p.x, 0.022, p.z);
    models.sites.forEach((site, i) => {
      const pos = stationPoint(i);
      site.visible = editing ? pos.z < 0 : !(pos.z > p.z + 1.1 && Math.abs(pos.x - p.x) < 3.25);
    });
    const target = editing ? undefined : focus(p, moving);
    if (target) {
      const q = point(target);
      if (q.z > centre.z + 3.2) {
        anchor(width / 2 + ((q.x - p.x) * width) / 15, height + 1);
      } else {
        tmp
          .set(
            q.x,
            target === 'loose' ? 1.4 : target === 'mill' ? 3.85 : 2.5,
            q.z + (target === 'loose' ? 0 : 1.1),
          )
          .project(camera);
        anchor(((1 + tmp.x) * width) / 2, ((1 - tmp.y) * height) / 2);
      }
    }
    renderer.render(scene, editing ? floor.camera : camera);
  }
  function tick(now: number) {
    frame = 0;
    if (disposed || document.hidden || !width) return;
    if (now - last < 1000 / 32) {
      wake();
      return;
    }
    const dt = Math.min((now - last) / 1000, 0.2);
    last = now;
    time += dt;
    const x = Number(pressed.has('ArrowRight')) - Number(pressed.has('ArrowLeft')) + pad.x;
    const z = Number(pressed.has('ArrowDown')) - Number(pressed.has('ArrowUp')) + pad.y;
    const old = p;
    if (x || z) {
      goal = undefined;
      path = [];
      moving = true;
      waypoint.visible = false;
      dir
        .set(x, z)
        .clampLength(0, 1)
        .multiplyScalar(dt * 5.3);
      p = driveStep(p, { x: dir.x, z: dir.y });
    } else if (path.length) {
      const next = path[0]!,
        dx = next.x - p.x,
        dz = next.z - p.z;
      const fraction = reduced ? 1 : Math.min(1, (dt * 6.6) / (Math.hypot(dx, dz) || 1));
      p = { x: p.x + dx * fraction, z: p.z + dz * fraction };
      if (fraction === 1) {
        path.shift();
        if (run && path.length < run.route.length) {
          const index = run.route.length - path.length - 1;
          floor.paint(run.route, true, index + 1);
          const notify = run.progress;
          if (!path.length) run = undefined;
          notify(index);
        }
      }
    }
    const distance = Math.hypot(p.x - old.x, p.z - old.z);
    if (distance > 0.0001) {
      bot.rotation.y = Math.atan2(p.x - old.x, p.z - old.z);
      bot.roll(distance);
    }
    if (!path.length && !x && !z && moving) {
      moving = false;
      waypoint.visible = false;
      const id = goal;
      goal = undefined;
      if (id && id !== 'loose') bot.rotation.y = Math.PI;
      if (!editing) arrive({ ...p }, id);
    }
    centre.lerp(tmp.set(p.x, 0, p.z), reduced ? 1 : 1 - Math.exp(-dt * 12));
    if (!reduced) {
      models.tick(time);
      gear.rotation.y = Math.sin(time * 1.7) * 0.55;
      gear.position.y = 0.73 + 0.08 * Math.sin(time * 3);
      if (burst >= 0) {
        const u = time - burst;
        sparks.forEach((s, i) => {
          s.visible = u < 1.25;
          const a = i * 2.4;
          s.position.set(
            p.x + Math.cos(a) * u * 1.9,
            1.2 + 3.2 * u - 3 * u * u,
            p.z - 1 + Math.sin(a) * u * 1.6,
          );
          s.scale.setScalar(Math.max(0, 1.4 - u));
        });
        if (u >= 1.25) burst = -1;
      }
    }
    render();
    if (
      moving ||
      pressed.size ||
      (!reduced &&
        (gear.visible ||
          burst >= 0 ||
          Object.values(yard.installed).some((a) => a.length === 3) ||
          centre.distanceToSquared(bot.position) > 0.002))
    )
      wake();
  }
  function wake() {
    if (!disposed && !frame) frame = requestAnimationFrame(tick);
  }
  function go(id?: Target, where?: Point) {
    pressed.clear();
    pad.set(0, 0);
    const q = id ? location(yard, id) : where!;
    path = drivePath(p, q);
    if (!path.length) return;
    goal = id;
    moving = true;
    if (reduced) path = path.slice(-1);
    waypoint.position.set(q.x, 0.04, q.z);
    waypoint.visible = true;
    wake();
  }
  function show(next: Yard, celebrate = false) {
    if (
      next !== yard &&
      (next.layout !== yard.layout ||
        next.colours !== yard.colours ||
        next.projects !== yard.projects ||
        next.installed !== yard.installed ||
        next.paused !== yard.paused ||
        next.order !== yard.order ||
        next.border !== yard.border)
    ) {
      discard(models.root);
      models = driveSites(scene, next, reduced);
      shade(models.root);
    }
    yard = next;
    if (!editing) floor.paint(yard.lights?.lit ?? []);
    gear.visible = looseGear(yard);
    sun.intensity = yard.dusk ? 0.84 : 2.18;
    hemi.intensity = yard.dusk ? 1.1 : 1.85;
    hemi.color.set(yard.dusk ? '#92acff' : '#fffbe5');
    for (const child of [...load.children]) discard(child);
    if (yard.cargo === 'cog') {
      gold(load);
      load.scale.setScalar(0.64);
      load.position.y = design.tank ? 1.36 : 1.05;
    } else if (yard.cargo) {
      load.scale.setScalar(1);
      load.position.y = design.tank ? 1 : 0.73;
      part(load, yard.cargo);
    }
    if (celebrate && !reduced) burst = time;
    wake();
  }
  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio || 1, 1350 / width, 1050 / height));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    render();
    wake();
  }
  const key = (e: KeyboardEvent) => {
    if (editing) return;
    const k =
      ({ w: 'ArrowUp', s: 'ArrowDown', a: 'ArrowLeft', d: 'ArrowRight' } as Record<string, string>)[
        e.key.toLowerCase()
      ] ?? e.key;
    if (e.type === 'keydown' && document.querySelector('.potter dialog[open]')) return;
    if (
      !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k) ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey
    )
      return;
    e.preventDefault();
    if (e.type === 'keydown') pressed.add(k);
    else pressed.delete(k);
    wake();
  };
  const stop = () => {
    pressed.clear();
    pad.set(0, 0);
    if (editing) {
      wake();
      return;
    }
    if (moving) arrive({ ...p });
    path = [];
    goal = undefined;
    moving = false;
    waypoint.visible = false;
    wake();
  };
  const ray = new T.Raycaster();
  function pick(e: MouseEvent) {
    if (editing) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height),
      camera,
    );
    // The centre hole belongs to the gear too, especially for small fingers.
    if (gear.visible && ray.ray.distanceToPoint(gear.position) < 0.74) {
      go('loose');
      return;
    }
    const hit = ray.intersectObjects(
      [...models.sites.filter((s) => s.visible), ...(gear.visible ? [gear] : [])],
      true,
    )[0];
    if (hit) {
      let obj: T.Object3D = hit.object;
      while (obj.parent && obj !== gear && !models.sites.includes(obj as T.Group)) obj = obj.parent;
      const i = models.sites.indexOf(obj as T.Group);
      if (obj === gear || i >= 0) {
        go(obj === gear ? 'loose' : yardStations(yard)[i]!);
        return;
      }
    }
    const q = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), tmp);
    if (q) go(undefined, { x: q.x, z: q.z });
  }
  canvas.addEventListener('click', pick);
  window.addEventListener('keydown', key);
  window.addEventListener('keyup', key);
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', stop);
  const observer = new ResizeObserver(resize);
  host.append(canvas);
  const zoom=playCamera(host,canvas,'factory',reduced,render);
  observer.observe(host);
  show(yard);
  resize();
  return {
    show,
    go,
    floorSize(top: number, bottom: number) {
      const positions = floor.size(host.clientWidth, host.clientHeight, top, bottom);
      wake();
      return positions;
    },
    preview(route: number[] | undefined) {
      pressed.clear();
      pad.set(0, 0);
      goal = run = undefined;
      moving = false;
      path = [];
      waypoint.visible = false;
      editing = !!route;
      floor.paint(route ?? yard.lights?.lit ?? [], editing);
      if (route?.length) {
        path = drivePath(p, tilePoint(route[0]!));
        moving = true;
      }
      centre.set(p.x, 0, p.z);
      wake();
    },
    follow(route: number[], progress: (index: number) => void) {
      run = { route, progress };
      path = [...drivePath(p, tilePoint(route[0]!)), ...route.slice(1).map(tilePoint)];
      floor.paint(route, true, 0);
      moving = true;
      wake();
    },
    position: () => ({ ...p }),
    steer(x: number, z: number) {
      pad.set(x, z);
      wake();
    },
    destroy() {
      zoom.destroy();
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', stop);
      canvas.remove();
      clean();
      sun.shadow.dispose();
      discard(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
