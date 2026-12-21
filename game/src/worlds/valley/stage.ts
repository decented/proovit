import * as T from 'three';
import { groundFor, route, steer } from './paths';
import { buildKeeper } from '@world/models/characters';
import { factoryRenderer } from '../robot-factory/renderer';
import type { Action, PlaceFrame } from './contract';

export function disposeScene(root: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>(),
    materials = new Set<T.Material>();
  root.traverse((obj) => {
    if (obj instanceof T.Mesh || obj instanceof T.Line || obj instanceof T.Points) {
      geometries.add(obj.geometry);
      for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(m);
      if (obj instanceof T.InstancedMesh) obj.dispose();
    }
    if (obj instanceof T.Sprite) materials.add(obj.material);
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => {
    if ('map' in m && m.map instanceof T.Texture) m.map.dispose();
    m.dispose();
  });
  root.removeFromParent();
}

export function openStage(host: HTMLElement, look: unknown, still: boolean, run: (a: Action) => void) {
  const renderer = factoryRenderer();
  const canvas = renderer.domElement;
  renderer.setClearColor('#b7dfeb');
  canvas.setAttribute('aria-hidden', 'true');
  const scene = new T.Scene();
  const overhead = new T.OrthographicCamera(-12, 12, 10, -10, 0.1, 180);
  const close = new T.PerspectiveCamera(47, 1, 0.12, 150);
  let camera: T.Camera = overhead;
  const sun = new T.DirectionalLight(0xfff0cd, 2.1);
  sun.position.set(-9, 19, 9);
  const keeper = buildKeeper(look);
  keeper.root.position.set(host.parentElement?.dataset.place === 'power-planet' ? -4.25 : 0, 0, 4.2);
  const keeperSize = keeper.root.scale.x;
  // Attach the helmet and air pack to the animated bones, leaving the keeper's face visible.
  const helmet = new T.Group(),
    pack = new T.Group();
  if (host.parentElement?.dataset.place === 'moon-base') {
    const visor = new T.Mesh(
      new T.SphereGeometry(0.36, 28, 18),
      new T.MeshPhongMaterial({
        color: '#9edfff',
        shininess: 95,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
    );
    visor.position.y = 0.22;
    const seal = new T.Mesh(
      new T.TorusGeometry(0.285, 0.045, 8, 24),
      new T.MeshStandardMaterial({ color: '#fff8e5' }),
    );
    seal.rotation.x = Math.PI / 2;
    seal.position.y = 0.02;
    helmet.add(visor, seal);
    for (const side of [-1, 1]) {
      const relay = new T.Mesh(
        new T.CylinderGeometry(0.112, 0.112, 0.105, 16),
        new T.MeshStandardMaterial({ color: '#eab05a' }),
      );
      relay.rotation.z = Math.PI / 2;
      relay.position.set(side * 0.335, 0.22, 0);
      helmet.add(relay);
    }
    const air = new T.Mesh(
      new T.BoxGeometry(0.38, 0.44, 0.2),
      new T.MeshStandardMaterial({ color: '#fff5df' }),
    );
    air.position.set(0, 0.19, -0.19);
    pack.add(air);
    const band = new T.Mesh(
      new T.BoxGeometry(0.39, 0.08, 0.21),
      new T.MeshStandardMaterial({ color: '#14777c' }),
    );
    band.position.set(0, 0.2, -0.19);
    pack.add(band);
    keeper.head.add(helmet);
    keeper.body.add(pack);
  }
  const shade = new T.Mesh(
    new T.CircleGeometry(0.52, 20),
    new T.MeshBasicMaterial({ color: 0x273b39, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  shade.rotation.x = -Math.PI / 2;
  scene.add(sun, new T.HemisphereLight(0xfffbeb, 0xc6c6bb, 1.95), keeper.root, shade);
  const ray = new T.Raycaster(),
    point = new T.Vector2(),
    ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const pins = document.createElement('div');
  pins.className = 'place-pins';
  host.append(canvas, pins);
  let frame: PlaceFrame | undefined,
    started = 0,
    previous = 0,
    raf = 0,
    disposed = false,
    dirty = true;
  let pending: Action | undefined;
  const keys = new Set<string>();
  let goal: T.Vector3 | undefined;
  let free = groundFor('');
  let waypoints: T.Vector3[] = [];
  const byObject = new Map<T.Object3D, Action>();
  const markers = new Map<Action, HTMLButtonElement>();
  let follow = false,
    wide = false,
    centreX = 0,
    centreZ = 0;
  let explored = false;
  const stick = document.createElement('div');
  stick.className = 'place-stick';
  stick.setAttribute('aria-hidden', 'true');
  const knob = document.createElement('span');
  stick.append(knob);
  const pad = new T.Vector2();
  let touch: number | undefined;
  function aimPad(e: PointerEvent) {
    if (touch !== e.pointerId) return;
    const box = stick.getBoundingClientRect();
    pad
      .set(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2)
      .divideScalar(box.width * 0.34)
      .clampLength(0, 1);
    if (pad.length() < 0.12) pad.set(0, 0);
    knob.style.transform =
      'translate(' + pad.x * box.width * 0.29 + 'px,' + pad.y * box.height * 0.29 + 'px)';
    schedule();
  }
  function restPad() {
    touch = undefined;
    pad.set(0, 0);
    knob.style.transform = '';
  }
  stick.onpointerdown = (e) => {
    if (touch !== undefined) return;
    e.preventDefault();
    touch = e.pointerId;
    stick.setPointerCapture(touch);
    aimPad(e);
  };
  stick.onpointermove = aimPad;
  stick.onlostpointercapture = restPad;
  host.append(stick);
  const view = document.createElement('button');
  view.type = 'button';
  view.className = 'place-camera';
  view.hidden = true;
  view.onclick = () => {
    wide = !wide;
    resize();
  };
  host.append(view);
  const leads = new Map<Action, HTMLElement>();
  const anchor = (a: Action) => a.object!.getWorldPosition(new T.Vector3());
  function schedule() {
    if (!disposed && !raf) raf = requestAnimationFrame(tick);
  }
  function walk(to: T.Vector3, action?: Action) {
    to.y = 0;
    if (action) {
      to.x += action.approachX ?? 0;
      to.z += frame?.vehicle ? 0.65 : follow ? 2 : 1.1;
    } else explored = true;
    to.x = T.MathUtils.clamp(to.x, -10, 10);
    to.z = T.MathUtils.clamp(to.z, -7, 7);
    pending = action;
    const pos = keeper.root.position;
    waypoints = route(pos, to, free).map((p) => new T.Vector3(p.x, 0, p.z));
    if (still) {
      pos.copy(waypoints.at(-1) ?? pos);
      waypoints = [];
    }
    goal = waypoints.shift() ?? pos.clone();
    schedule();
  }
  function choose(a: Action) {
    if (!frame || a.disabled) return;
    explored = false;
    if (a.instant || !a.object || frame.focus || (wide && !frame.vehicle)) {
      goal = pending = undefined;
      run(a);
    } else walk(anchor(a), a);
  }
  function tick(now: number) {
    raf = 0;
    if (disposed || !frame) return;
    const dt = Math.min(0.12, (now - previous) / 1000 || 0.016);
    previous = now;
    const pos = keeper.root.position;
    const steering = keys.size > 0 || pad.lengthSq() > 0;

    if (steering) {
      const dx =
        Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
      const dz =
        Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup'));
      const move = new T.Vector3(dx + pad.x, 0, dz + pad.y).clampLength(0, 1);
      if (move.lengthSq() > 0) {
        explored = true;
        keeper.root.rotation.y = Math.atan2(move.x, move.z);
        steer(pos, move.x * dt * 5.5, move.z * dt * 5.5, free);
        pending = goal = undefined;
        dirty = true;
      }
    }
    if (goal) {
      dirty = true;
      const delta = goal.clone().sub(pos);
      const step = dt * 7;
      if (delta.length() <= step + 0.03) {
        pos.copy(goal);
        goal = waypoints.shift();
        const a = goal ? undefined : pending;
        if (a) {
          pending = undefined;
          keeper.root.rotation.y = Math.PI;
          run(a);
          return;
        }
      } else {
        keeper.root.rotation.y = Math.atan2(delta.x, delta.z);
        pos.addScaledVector(delta.normalize(), step);
      }
    }
    if (frame.vehicle) {
      frame.vehicle.position.copy(pos);
      frame.vehicle.rotation.y = keeper.root.rotation.y;
    }
    if (frame.carried) {
      frame.carried.position.set(0.76, 0.67, 0.04).applyQuaternion(keeper.root.quaternion).add(pos);
      frame.carried.rotation.y = keeper.root.rotation.y;
    }
    if (follow && (centreX !== pos.x || centreZ !== pos.z)) frameCamera();
    shade.position.set(pos.x, 0.045, pos.z);
    keeper.motion.update(dt, goal || steering ? 'walk' : 'idle', still, 4);
    if (!still && frame.animate) frame.animate((now - started) / 1000);
    if (dirty || !still || goal || steering) renderer.render(scene, camera);
    dirty = false;
    if (!still || goal || steering) schedule();
  }
  function resize() {
    if (!frame || disposed) return;
    const width = host.clientWidth,
      height = host.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5, 1240 / width, 1000 / height));
    renderer.setSize(width, height, false);
    frameCamera();
    dirty = true;
    schedule();
  }
  // Keep a sightline to the walker through roofs, panels and tree canopies.
  // Materials can be shared by unrelated props, so only swap the blocking mesh.
  const originals = new Map<T.Mesh, T.Material>();
  const translucent = new Map<T.Material, T.Material>();
  const bounds = new T.Box3();
  function restoreSightline(dispose = false) {
    for (const [mesh, original] of originals) mesh.material = original;
    originals.clear();
    if (dispose) {
      for (const material of translucent.values()) material.dispose();
      translucent.clear();
    }
  }
  function clearSightline() {
    restoreSightline();
    if (!follow || !frame || frame.vehicle) return;
    const distance = close.position.z - centreZ;
    frame.scene.traverseVisible((node) => {
      if (!(node instanceof T.Mesh) || Array.isArray(node.material)) return;
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
      bounds.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
      const { min, max } = bounds;
      // A single mesh can contain the entire quay or forest. Never fade a whole landscape.
      if (max.x - min.x > 12 || max.z - min.z > 12) return;
      if (
        max.x < centreX - 0.42 ||
        min.x > centreX + 0.42 ||
        max.z < centreZ + 0.15 ||
        min.z > close.position.z ||
        max.y < 0.48
      )
        return;
      const near = Math.max(0, (min.z - centreZ) / distance);
      const far = Math.min(1, (max.z - centreZ) / distance);
      if (
        max.y < T.MathUtils.lerp(0.48, close.position.y, near) ||
        min.y > T.MathUtils.lerp(2.32, close.position.y, far)
      )
        return;
      for (let parent = node.parent; parent; parent = parent.parent) if (parent === frame?.carried) return;
      const original = node.material;
      let ghost = translucent.get(original);
      if (!ghost) {
        ghost = original.clone() as T.Material;
        ghost.transparent = true;
        ghost.opacity = 0.15;
        ghost.depthWrite = false;
        translucent.set(original, ghost);
      }
      originals.set(node, original);
      node.material = ghost;
    });
  }
  function frameCamera() {
    if (!frame) return;
    const width = host.clientWidth,
      height = host.clientHeight;
    const canFollow = !frame.focus && frame.actions.some((a) => a.object);
    view.hidden = !canFollow;
    view.textContent = wide ? 'Walk close' : 'Wide view';
    follow = canFollow && !wide;
    stick.hidden = !follow;
    centreX = keeper.root.position.x;
    centreZ = keeper.root.position.z;
    const [x, z, w, d] = frame.focus ?? [0, 0, 21, 14];
    const scale = frame.focus ? 1 : follow ? 1.65 : 1.46;
    keeper.root.scale.setScalar(scale * keeperSize);
    shade.scale.setScalar(scale);
    const head = host.parentElement!.querySelector('header')!.getBoundingClientRect().height;
    const foot = host.parentElement!.querySelector('footer')!.getBoundingClientRect().height;
    const top = head + (canFollow ? 53 : 0);
    view.style.top = head + 'px';
    const available = Math.max(120, height - top - foot);
    if (follow) {
      camera = close;
      stick.style.bottom = foot + 8 + 'px';
      const distance = width < height * 0.86 ? 7.65 : 6.1;
      close.position.set(centreX, 4.55, centreZ + distance);
      close.lookAt(centreX, 0, centreZ - 3.15);
      const fit = Math.min(1.75, height / available);
      close.fov = (2 * Math.atan(0.33 * fit) * 180) / Math.PI;
      close.setViewOffset(width, height, 0, (foot - head) / 2, width, height);
      close.updateProjectionMatrix();
    } else {
      camera = overhead;
      const unit = Math.max(w / Math.max(140, width - 20), (d * 0.79 + 2.7) / available);
      overhead.position.set(x, 35, z + 26);
      overhead.lookAt(x, 0, z);
      overhead.left = (-width * unit) / 2;
      overhead.right = (width * unit) / 2;
      overhead.top = ((height + top - foot) * unit) / 2;
      overhead.bottom = overhead.top - height * unit;
      overhead.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    frame.scene.updateMatrixWorld();
    clearSightline();
    // The walking view has one invitation. All landmarks stay interactive.
    let invitation =
      [...markers.keys()].find((a) => a.id === frame?.invitation) ?? markers.keys().next().value;
    if (follow && explored) {
      let distance = Infinity;
      for (const a of markers.keys()) {
        const q = anchor(a);
        const cost = Math.hypot(q.x - centreX, q.z - centreZ) + (q.z > centreZ + 1 ? 2 : 0);
        if (cost < distance) {
          invitation = a;
          distance = cost;
        }
      }
    }
    const used: DOMRect[] = [];
    const avoid = [...byObject.keys(), keeper.root]
      .filter((o) => o.visible)
      .map((o) => {
        const p = o.getWorldPosition(new T.Vector3());
        p.y += 0.7;
        p.project(camera);
        return { x: ((p.x + 1) * width) / 2, y: ((1 - p.y) * height) / 2 };
      });
    for (const [a, b] of markers) {
      b.hidden = follow && a !== invitation;
      leads.get(a)!.hidden = b.hidden;
      if (b.hidden) continue;
      const pt = anchor(a);
      pt.y += a.pinHeight ?? 1.1;
      pt.project(camera);

      const px = ((pt.x + 1) * width) / 2,
        py = ((1 - pt.y) * height) / 2;
      if (follow) {
        leads.get(a)!.hidden = true;
        b.setAttribute('aria-label', a.label);
        const behind = pt.z > 1 || py > height - foot;
        const prefix = behind ? '↓ ' : px < 0 ? '‹ ' : px > width ? '› ' : '';
        const caption = prefix + a.label;
        if (b.textContent !== caption) b.textContent = caption;
        b.style.left = T.MathUtils.clamp(px - b.offsetWidth / 2, 8, width - b.offsetWidth - 8) + 'px';
        b.style.top =
          T.MathUtils.clamp(
            py - b.offsetHeight - 10,
            top + 4,
            Math.max(top + 4, head + available * 0.35 - b.offsetHeight),
          ) + 'px';
        continue;
      }
      const clamp = T.MathUtils.clamp;
      const off = px < 0 || px > width;
      const text = off ? (px < 0 ? '‹ ' + a.label : a.label + ' ›') : a.label;
      if (b.textContent !== text) b.textContent = text;
      b.setAttribute('aria-label', a.label);
      let best = Infinity,
        box = new DOMRect();
      const w = b.offsetWidth,
        h = b.offsetHeight;
      const preferAbove = !a.pinBelow && (frame.focus || py < (height + top - foot) * 0.5);
      const aim = preferAbove ? py - h - 22 : py + 22;
      for (let r = -4; r <= 4; r++)
        for (let c = -3; c <= 3; c++) {
          const x = clamp(px - w / 2 + c * (w + 6) * 0.5, 6, width - w - 6);
          const y = clamp(aim + r * (h + 6) * 0.75, top + 3, height - foot - h - 4);
          const covers = avoid.some(
            (p) => p.x > x - 14 && p.x < x + w + 14 && p.y > y - 18 && p.y < y + h + 18,
          );
          const cost =
            Math.hypot(x + w / 2 - px, y - aim) +
            (covers ? 140 : 0) +
            (used.some((u) => x < u.right + 4 && x + w + 4 > u.left && y < u.bottom + 4 && y + h + 4 > u.top)
              ? 10000
              : 0);
          if (cost < best) {
            best = cost;
            box = new DOMRect(x, y, w, h);
          }
        }
      const dx = px - box.x - w / 2,
        dy = py - box.y - h / 2;
      const lead = leads.get(a)!;
      Object.assign(lead.style, {
        left: box.x + w / 2 + 'px',
        top: box.y + h / 2 + 'px',
        width: Math.hypot(dx, dy) + 'px',
        transform: 'rotate(' + Math.atan2(dy, dx) + 'rad)',
      });
      b.style.left = box.x + 'px';
      b.style.top = box.y + 'px';
      used.push(box);
    }
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  observer.observe(host.parentElement!.querySelector('footer')!);
  let walkingPosition: T.Vector3 | undefined;
  function show(next: PlaceFrame) {
    // Close work can place the keeper beside a model in local coordinates.
    if (next.focus && next.keeperAt) walkingPosition ??= keeper.root.position.clone();
    else if (walkingPosition) {
      keeper.root.position.copy(walkingPosition);
      walkingPosition = undefined;
    }
    restoreSightline(true);
    if (frame && frame.scene !== next.scene) disposeScene(frame.scene);
    if (!frame || frame.focus || frame.job !== next.job) explored = false;
    frame = next;
    helmet.visible = pack.visible = !!next.spaceSuit;
    scene.add(frame.scene);
    started = performance.now();
    pending = undefined;
    goal = undefined;
    keys.clear();
    restPad();
    shade.visible = !frame.focus || !!frame.keeperAt;
    keeper.root.visible = shade.visible && !frame.vehicle;
    renderer.setClearColor(frame.spaceSuit || frame.vehicle ? '#111931' : '#b7dfeb');
    if (frame.keeperAt && !frame.focus && !frame.vehicle) keeper.root.rotation.y = 0;
    if (frame.keeperAt) keeper.root.position.set(frame.keeperAt[0], 0, frame.keeperAt[1]);
    free = groundFor(
      frame.vehicle ? 'rover' : frame.spaceSuit ? 'lunar' : (host.parentElement?.dataset.place ?? ''),
      frame.canMove,
    );
    waypoints = [];
    byObject.clear();
    markers.clear();
    leads.clear();
    pins.replaceChildren();
    for (const a of frame.actions) {
      if (!a.object) continue;
      byObject.set(a.object, a);
      if (!a.pin) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.action = a.id;
      b.textContent = a.label;
      b.disabled = !!a.disabled;
      b.onclick = () => choose(a);
      const lead = document.createElement('span');
      lead.setAttribute('aria-hidden', 'true');
      leads.set(a, lead);
      pins.prepend(lead);
      if (a.selected !== undefined) b.setAttribute('aria-pressed', String(a.selected));
      markers.set(a, b);
      pins.append(b);
    }
    resize();
    if (next.walkTo && follow) walk(new T.Vector3(next.walkTo[0], 0, next.walkTo[1]));
  }
  function pick(e: MouseEvent) {
    const rect = canvas.getBoundingClientRect();
    point.set(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2);
    ray.setFromCamera(point, camera);
    for (const hit of ray.intersectObjects([...byObject.keys()], true)) {
      let a: Action | undefined,
        visible = true;
      for (let n: T.Object3D | null = hit.object; n; n = n.parent) {
        if (!n.visible) {
          visible = false;
          break;
        }
        a ??= byObject.get(n);
      }
      if (a && visible) return a;
    }
  }
  canvas.onclick = (e) => {
    const a = pick(e);
    if (a) choose(a);
    else if (!frame?.focus) {
      const hit = ray.ray.intersectPlane(ground, new T.Vector3());
      if (hit) {
        dirty = true;
        walk(hit);
      }
    }
  };
  canvas.onpointermove = (e) => {
    if (e.pointerType === 'mouse') canvas.style.cursor = pick(e) ? 'pointer' : 'default';
  };
  function key(e: KeyboardEvent) {
    if (frame?.focus || document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    if (k === 'e' && !e.repeat) {
      const visible = [...markers].find(([, button]) => !button.hidden);
      if (follow && visible) {
        choose(visible[0]);
        return;
      }
      const nearest = frame?.actions
        .filter((a) => a.object && !a.disabled)
        .sort(
          (a, b) => anchor(a).distanceTo(keeper.root.position) - anchor(b).distanceTo(keeper.root.position),
        )[0];
      if (nearest) choose(nearest);
      return;
    }
    if (!['arrowup', 'arrowdown', 'arrowright', 'arrowleft', 'w', 's', 'a', 'd'].includes(k)) return;
    e.preventDefault();
    keys.add(k);
    schedule();
  }
  const release = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  const stop = () => {
    keys.clear();
    restPad();
  };
  window.addEventListener('keydown', key);
  window.addEventListener('keyup', release);
  window.addEventListener('blur', stop);
  return {
    show,
    choose,
    destroy() {
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', stop);
      restoreSightline(true);
      if (frame) disposeScene(frame.scene);
      disposeScene(helmet);
      disposeScene(pack);
      keeper.root.traverse((n) => {
        if (n instanceof T.SkinnedMesh) n.skeleton.dispose();
      });
      shade.geometry.dispose();
      shade.material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      pins.remove();
      stick.remove();
      view.remove();
    },
  };
}
