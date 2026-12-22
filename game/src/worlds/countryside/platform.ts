import { goodsCrane, craneTravel, hoistMs } from './hoist';
import { passengerPath, passengerSeconds } from './boarding';
import {playCamera} from '../playCamera';
import * as T from 'three';
import {
  type Railway,
  type Stop,
  type Cargo,
  capacity,
  cargoDestinations,
  goods,
  goodsAt,
  stops,
  ticketsAt,
} from '@core/session/railway';
import { buildVisitor } from '@world/models/characters';
import { t } from '@content/strings';
import { factoryRenderer } from '../robot-factory/renderer';
import { box, cylinder, material, scenery } from './scenery';
import { freightPiece, placeFreight, stationSignals, track, train } from './track';
import {
  atTrack, beside, cameraTrack, centres, coachOffset, direction, headingOf,
  journeyPath, nearSide, onPlatform, stationDistance, trackDistance,
} from './line';

export type PlatformTarget = 'train' | 'goods' | 'people' | 'signal' | 'wagon' | 'coach' | 'station';

const platformHeight = 0.28;
const halfPlatform = 5.8;

function sphere(root: T.Object3D, colour: string, x: number, y: number, z: number, radius: number) {
  const mesh = new T.Mesh(new T.SphereGeometry(radius, 12, 8), material(colour));
  mesh.position.set(x, y, z);
  root.add(mesh);
  return mesh;
}
function platformSlab(root: T.Group, centre: number) {
  function strip(inner: number, outer: number, lower: number, upper: number, colour: string) {
    const positions: number[] = [],
      indices: number[] = [];
    const divisions = 32;
    for (let i = 0; i <= divisions; i++) {
      const distance = centre - halfPlatform + (2 * halfPlatform * i) / divisions;
      positions.push(
        ...beside(distance, inner, lower).toArray(),
        ...beside(distance, outer, upper).toArray(),
      );
      if (i > 0) {
        const a = (i - 1) * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const m = material(colour);
    m.side = T.DoubleSide;
    root.add(new T.Mesh(geometry, m));
  }
  strip(1.23, 3.43, platformHeight, platformHeight, '#cfbda0');
  strip(1.23, 1.23, platformHeight, 0, '#a49683');
  strip(3.43, 3.43, 0, platformHeight, '#a49683');
  strip(1.25, 1.38, platformHeight + 0.014, platformHeight + 0.014, '#f3dd9c');
  for (const d of [-halfPlatform, halfPlatform]) {
    const cap = new T.Group();
    atTrack(cap, centre + d);
    root.add(cap);
    box(cap, '#b4a38b', -2.33, platformHeight / 2, 0, 2.2, platformHeight, 0.042);
  }
  for (let i = -5; i <= 5; i++) {
    const joint = new T.Group();
    atTrack(joint, centre + i * 1.06);
    root.add(joint);
    box(joint, '#b4a38b', -2.42, platformHeight + 0.008, 0, 1.95, 0.012, 0.018);
  }
}
function station(root: T.Scene, stop: Stop) {
  const centre = centres[stop];
  const group = new T.Group();
  root.add(group);
  platformSlab(group, centre);
  // A modest nameboard, flower box and bench make even the rural halts feel
  // like a real place to wait. The established depot and village buildings
  // remain behind the train on the other side of the line.
  const board = new T.Group();
  const boardDistance = centre + 4.47;
  onPlatform(board, boardDistance, 3.52);
  board.scale.setScalar(0.88);
  group.add(board);
  for (const x of [-0.84, 0.84]) box(board, '#375c56', x, 0.94, 0, 0.12, 1.88, 0.12);
  box(board, '#2e5955', 0, 1.82, 0, 2.25, 0.56, 0.12);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#315d56';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#e5cfa2';
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, 502, 118);
  ctx.fillStyle = '#fff2cd';
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(t('rail.play.stop.' + stop), 256, 65, 460);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const face = new T.Mesh(new T.PlaneGeometry(2.19, 0.51), new T.MeshBasicMaterial({ map: texture }));
  face.position.set(0, 1.82, 0.068);
  board.add(face);
  const planter = new T.Group();
  board.add(planter);
  box(planter, '#aa7753', 0, 0.22, 0.15, 1.86, 0.44, 0.58);
  box(planter, '#716047', 0, 0.46, 0.15, 1.65, 0.04, 0.46);
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.27;
    cylinder(planter, '#5d8648', x, 0.62, 0.15, 0.035, 0.05, 0.28, 7);
    sphere(planter, i % 2 ? '#f0bd56' : '#d87368', x, 0.75, 0.15, 0.1);
  }
  const bench = new T.Group();
  onPlatform(bench, centre - 4.88, 3.06, platformHeight);
  group.add(bench);
  for (const x of [-0.46, 0.46]) box(bench, '#335c54', x, 0.21, 0, 0.12, 0.42, 0.35);
  box(bench, '#ae8358', 0, 0.47, 0, 1.38, 0.13, 0.43);
  box(bench, '#ae8358', 0, 0.79, -0.17, 1.38, 0.21, 0.105);
  const signals = stationSignals(group, stop, platformHeight);
  const bounds: Record<Stop, [number, number, number, number, number, number]> = {
    farm: [-34.3, 2.25, -15.6, 5.8, 4.5, 4.5],
    village: [-2, 1.9, -2.1, 4.7, 3.8, 2.85],
    depot: [15.1, 2.05, 3.1, 7, 4.1, 4.9],
    factory: [34.6, 1.75, 3.8, 9.7, 3.5, 5.8],
  };
  const [x, y, z, w, h, d] = bounds[stop];
  const building = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  building.position.set(x, y, z);
  group.add(building);
  return { board, building, bench, signals, texture, crane: goodsCrane(group, stop) };
}

function freightSets(parent: T.Object3D) {
  const result = {} as Record<Cargo, T.Group[]>;
  for (const kind of goods) {
    result[kind] = Array.from({ length: capacity }, () => {
      const piece = freightPiece(kind);
      parent.add(piece);
      piece.visible = false;
      return piece;
    });
  }
  return result;
}
function hideSets(sets: ReturnType<typeof freightSets>) {
  for (const pieces of Object.values(sets)) for (const piece of pieces) piece.visible = false;
}

// A single label texture follows each crate from platform to wagon.
// Turn the paper towards the platform when unloading on the return leg.
function freightLabels(...sets: ReturnType<typeof freightSets>[]) {
  const slots = Array.from({ length: capacity }, (_, i) => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    const signs: T.Mesh[] = [];
    for (const set of sets) {
      for (const kind of goods) {
        const sign = new T.Mesh(
          new T.PlaneGeometry(0.5, 0.5),
          new T.MeshBasicMaterial({ map: texture }),
        );
        const top = kind === 'parts' ? 0.47 : kind === 'produce' ? 0.6 : 0.66;
        sign.position.set(0, top + 0.065, 0);
        sign.rotation.set(-Math.PI / 2 + 0.24, -Math.PI / 2, 0, 'YXZ');
        sign.visible = false;
        set[kind][i]!.add(sign);
        signs.push(sign);
      }
    }
    let previous: number | undefined;
    return {
      texture,
      show(cameraYaw: number, count?: number) {
        const visible = count !== undefined && Number.isSafeInteger(count) && count > 0;
        for (const sign of signs) {
          sign.visible = visible;
          sign.rotation.y = cameraYaw;
        }
        if (!visible || previous === count) return;
        previous = count;
        ctx.fillStyle = '#f6e7c8';
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = '#927452';
        ctx.lineWidth = 8;
        ctx.strokeRect(10, 10, 236, 236);
        ctx.fillStyle = '#344236';
        ctx.font = 'bold 172px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(count), 128, 135, 218);
        texture.needsUpdate = true;
      },
    };
  });
  return {
    textures: slots.map((slot) => slot.texture),
    show(cameraYaw: number, loads?: readonly number[]) {
      slots.forEach((slot, i) => slot.show(cameraYaw, loads?.[i]));
    },
  };
}

interface Transfer {
  kind: 'boarding' | 'alighting' | 'loading' | 'unloading';
  cargo?: Cargo;
  count: number;
  loads?: number[];
  start: number;
}
function transferDuration(transfer: Transfer) {
  if (transfer.kind === 'boarding' || transfer.kind === 'alighting')
    return passengerSeconds(transfer.count) * 1000;
  return hoistMs;
}

// The portrait shot looks down the line. Turn the paper with that shot
// while retaining the physical orientation of the crate beneath it.
export function platformYaw(aspect: number) {
  return T.MathUtils.lerp(1.19, 0.13, T.MathUtils.smoothstep(aspect, 0.45, 1.55));
}

export function platformShot(
  position: number,
  aspect: number,
  fov: number,
  journey?: ReturnType<typeof journeyPath>,
) {
  const { along, weight, target } = cameraTrack(position, journey);
  const normal = nearSide(along), tangent = direction(along);
  const wide = T.MathUtils.smoothstep(aspect, 0.45, 1.55);
  const yaw = platformYaw(aspect);
  const pitch = T.MathUtils.lerp(0.72, 0.57, wide);
  const span = Math.max(8.7, (12.8 * Math.cos(yaw) + 3.1 * Math.sin(yaw)) / Math.max(aspect, 0.3) / 0.9);
  const lens = 2 * Math.tan(T.MathUtils.degToRad(fov / 2));
  const centre = beside(along, 0.35, 1.05);
  const offset = normal.multiplyScalar(Math.cos(yaw)).addScaledVector(tangent, Math.sin(yaw));
  offset.multiplyScalar(Math.cos(pitch));
  offset.y = Math.sin(pitch);
  // Leave extra room for the train to curve across a narrow viewport.
  const travelling = journey
    ? T.MathUtils.smoothstep(Math.min(position - journey.from, journey.to - position), 0, 6)
    : 0;
  offset.multiplyScalar((1 + 0.26 * (1 - wide) * travelling) * span / lens);
  if (target && weight) {
    const tall = 1 - T.MathUtils.smoothstep(aspect, 0.6, 1.1);
    const angle = tall * Math.PI / 2;
    const height = Math.max(19 + tall * 24, (30.5 - tall * 13.5) / aspect);
    const loopOffset = new T.Vector3(Math.sin(angle), 2.4, Math.cos(angle));
    offset.lerp(loopOffset.setLength(height / lens), weight);
    // Leave space for the story below the train in portrait. Pull back
    // before panning so the trailing coach stays in frame.
    target.x += tall * 1.6;
    centre.lerp(target, weight ** 2);
  }
  const eye = centre.clone().add(offset);
  return { centre, eye };
}

export function openPlatform(
  host: HTMLElement,
  initial: Railway,
  reduced: boolean,
  tap: (id: PlatformTarget) => void,
  arrived: () => void,
  project: (id: PlatformTarget, x: number, y: number) => void,
) {
  const renderer = factoryRenderer();
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene();
  scene.background = new T.Color('#cee5da');
  const haze = new T.Fog('#cee5da', 29, 65);
  scene.fog = haze;
  const hemi = new T.HemisphereLight('#fff5dc', '#879b9b', 1.5);
  const sun = new T.DirectionalLight('#fff0cb', 2.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -12.5,
    right: 12.5,
    top: 12.5,
    bottom: -12.5,
    near: 0.1,
    far: 48,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.035;
  scene.add(hemi, sun, sun.target);
  // Extend the meadow beyond the modelled destinations, so a tall phone
  // view at a terminus still looks out into countryside instead of an edge.
  const meadow = new T.Mesh(new T.PlaneGeometry(220, 160), new T.MeshLambertMaterial({ color: '#8cba68' }));
  meadow.rotation.x = -Math.PI / 2;
  meadow.position.y = -0.025;
  scene.add(meadow);
  const landscape = scenery(scene, trackDistance);
  track(scene);
  const stations = Object.fromEntries(stops.map((stop) => [stop, station(scene, stop)])) as Record<
    Stop,
    ReturnType<typeof station>
  >;
  const locomotive = train(scene);
  const coach = locomotive.coach;
  const stock = freightSets(scene),
    delivered = freightSets(scene),
    transferPieces = freightSets(scene),
    loaded = freightSets(locomotive.wagon);
  const labels = freightLabels(loaded, transferPieces);
  for (const kind of goods)
    loaded[kind].forEach((piece, i) => {
      placeFreight(piece, i);
    });
  const passengers = Array.from({ length: capacity }, (_, i) => {
    const person = buildVisitor(8127 + i * 59, i === 2);
    scene.add(person.root);
    person.root.visible = false;
    return person;
  });
  scene.traverse((object) => {
    if (object instanceof T.Mesh) {
      object.receiveShadow = true;
      object.castShadow = object.geometry.type !== 'PlaneGeometry' && !object.material.transparent;
    }
  });
  const canvas = renderer.domElement;
  canvas.className = 'rail-platform-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:absolute; inset:0; display:block; width:100%; height:100%; touch-action:manipulation';
  const previousPosition = host.style.position;
  const makePosition = window.getComputedStyle(host).position === 'static';
  if (makePosition) host.style.position = 'relative';
  host.prepend(canvas);
  const zoom=playCamera(host,canvas,'railway',reduced,()=>render(performance.now(),1));
  const camera = new T.PerspectiveCamera(44, 1, 0.12, 110);
  const aim = new T.Vector3(),
    projection = new T.Vector3();
  let width = 0,
    height = 0,
    frame = 0,
    disposed = false,
    last = 0,
    lastRender = 0,
    lastShadow = -Infinity;
  let view = initial;
  let position = stationDistance(initial),
    cameraReady = false,
    cameraSettled = false;
  let journey:
    (ReturnType<typeof journeyPath> & { key: string; start: number; complete: boolean }) | undefined;
  let travelTimer: number | undefined;
  let passengerTransfer: Transfer | undefined;
  let cargoTransfer: Transfer | undefined;
  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2();
  const targets = new Map<T.Object3D, PlatformTarget>();
  function target(object: T.Object3D, id: PlatformTarget) {
    targets.set(object, id);
  }
  target(locomotive.engine, 'train');
  target(locomotive.wagon, 'wagon');
  target(coach.root, 'coach');
  for (const person of passengers) target(person.root, 'people');
  for (const kind of goods) for (const piece of stock[kind]) target(piece, 'goods');
  // Delivered crates remain in the world until collected by their recipients.
  for (const kind of goods) for (const piece of delivered[kind]) target(piece, 'goods');

  function waitingPosition(i: number) {
    return beside(
      centres[view.at] - headingOf(view) * (coachOffset - 0.63) + ((i % 2) - 0.5) * 0.82,
      2.05 + Math.floor(i / 2) * 0.82,
      platformHeight + 0.03,
    );
  }
  function cratePosition(i: number, delivery = false) {
    // Keep the same four slots on the loading apron and in the wagon.
    // A delivered pallet sits alongside any stock waiting to go out.
    const shift = delivery && goodsAt(view.at).length ? 1.88 : 0;
    const offset = loaded.parts[i]!.position.clone();
    offset.x -= 2.43 * headingOf(view);
    offset.z += shift;
    offset.y = platformHeight + 0.03;
    return locomotive.wagon.localToWorld(offset);
  }
  function cargoPosition(kind: Cargo, i: number) {
    return locomotive.wagon.localToWorld(loaded[kind][i]!.position.clone());
  }
  function doorway(y: number, offset: number) {
    return coach.root.localToWorld(new T.Vector3(-offset * headingOf(view), y, 0));
  }
  function placedCargo(group: T.Group, position: T.Vector3) {
    group.position.copy(position);
    group.rotation.y = locomotive.wagon.rotation.y;
    group.scale.copy(loaded.parts[0]!.scale);
  }
  function pose(now: number, dt: number, moving: boolean) {
    locomotive.pose(position, now / 1000, moving, reduced);
    scene.updateMatrixWorld(true);
    hideSets(stock);
    hideSets(delivered);
    hideSets(loaded);
    hideSets(transferPieces);
    const cargo = view.cargo;
    const countLoaded = cargo?.count ?? 0;
    let seats = view.tickets?.count ?? 0;
    let open = 0;
    const stationary = !view.to || Boolean(journey && now < journey.start);
    const waitingCount =
      !stationary || !ticketsAt(view.at).length
        ? 0
        : !view.tickets
          ? capacity
          : ticketsAt(view.at).includes(view.tickets.to)
            ? capacity - view.tickets.count
            : 0;
    const peopleTransfer = stationary ? passengerTransfer : undefined;
    const freightTransfer = stationary ? cargoTransfer : undefined;
    const paperYaw = platformYaw(width / height) - headingOf(view) * Math.PI / 2;
    labels.show(paperYaw, freightTransfer ? freightTransfer.loads : cargo?.loads);
    if (peopleTransfer) {
      const elapsed = (now - peopleTransfer.start) / 1000;
      open = Math.min(1, elapsed * 5, Math.max(0, (passengerSeconds(peopleTransfer.count) - elapsed) * 5));
      seats = 0;
    }
    passengers.forEach((person, i) => {
      const group = person.root;
      const stand = waitingPosition(i);
      group.visible = waitingCount > 0 && i >= capacity - waitingCount;
      if (peopleTransfer?.kind === 'boarding') group.visible = true;
      group.position.copy(stand);
      group.rotation.y = Math.atan2(nearSide(centres[view.at]).x, nearSide(centres[view.at]).z) + (i % 2 ? -0.5 : 0.55);
      let speed = 0;
      if (peopleTransfer && i < peopleTransfer.count) {
        const path = passengerPath(
          (now - peopleTransfer.start) / 1000, peopleTransfer.kind === 'boarding',
          peopleTransfer.count, i, stand, doorway(platformHeight + 0.03, 1.22),
          doorway(0.8, 0.23), group.rotation.y,
        );
        group.visible = !path.seated;
        group.position.copy(path.location);
        group.rotation.y = path.yaw;
        speed = path.speed;
        if (path.seated) seats++;
      }
      if (group.visible) person.motion.update(dt, speed ? 'walk' : 'idle', reduced, speed);
    });
    coach.open(open, headingOf(view));
    coach.seats(seats, headingOf(view));
    if (stationary) {
      for (const kind of goodsAt(view.at)) {
        const removed = cargo?.kind === kind ? cargo.count : 0;
        stock[kind].forEach((piece, i) => {
          piece.visible = i >= removed && !(freightTransfer?.cargo === kind && i < freightTransfer.count);
          placedCargo(piece, cratePosition(i));
        });
      }
      for (const kind of goods) {
        if (cargoDestinations[kind] !== view.at) continue;
        delivered[kind].forEach((piece, i) => {
          piece.visible = i < Math.min(view.delivered[kind], capacity);
          if (freightTransfer?.cargo === kind && freightTransfer.kind === 'unloading') piece.visible = false;
          placedCargo(piece, cratePosition(i, true));
        });
      }
    }
    if (freightTransfer?.cargo) {
      const kind = freightTransfer.cargo;
      const loading = freightTransfer.kind === 'loading';
      const motion = craneTravel(now - freightTransfer.start, loading);
      const pieces = transferPieces[kind].slice(0, freightTransfer.count);
      pieces.forEach((piece, i) => {
        const location = cratePosition(i, !loading && cargoDestinations[kind] === view.at);
        location.lerp(cargoPosition(kind, i), motion.across);
        location.y = motion.height;
        placedCargo(piece, location);
        piece.visible = true;
      });
      stations[view.at].crane.pose(pieces, motion.grip);
    } else if (cargo)
      loaded[cargo.kind].forEach((piece, i) => {
        piece.visible = i < countLoaded;
      });
    for (const stop of stops)
      stations[stop].signals.forEach((signal, i) =>
        signal.show(stop === view.at && i === (headingOf(view) === 1 ? 1 : 0) && view.green && stationary),
      );
    if (passengerTransfer && now - passengerTransfer.start >= transferDuration(passengerTransfer))
      passengerTransfer = undefined;
    if (cargoTransfer && now - cargoTransfer.start >= transferDuration(cargoTransfer)) {
      stations[view.at].crane.pose();
      cargoTransfer = undefined;
    }
  }
  function aimCamera(dt: number, moving: boolean) {
    const aspect = width / Math.max(1, height);
    camera.aspect = aspect;
    const { centre, eye } = platformShot(position, aspect, camera.fov, journey);
    // Automatic loop shots must still include the last carriage.
    const scale=moving?Math.max(1,zoom.distance):1.16*zoom.distance;
    eye.sub(centre).multiplyScalar(scale).add(centre);
    const blend = !cameraReady || reduced || moving ? 1 : 1 - Math.exp(-dt * 7);
    aim.lerp(centre, blend);
    camera.position.lerp(eye, blend);
    cameraSettled = aim.distanceTo(centre) < 0.025 && camera.position.distanceTo(eye) < 0.025;
    cameraReady = true;
    // Fog belongs beyond the landscape. Keep the rails and train clear
    // when the camera rises high enough to fit a full loop on a phone.
    haze.near = Math.max(29, camera.position.distanceTo(aim) + 10);
    haze.far = haze.near + 36;
    camera.lookAt(aim);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }
  function projectPoint(id: PlatformTarget, point: T.Vector3) {
    projection.copy(point).project(camera);
    if (Math.abs(projection.x) <= 1 && Math.abs(projection.y) <= 1 && Math.abs(projection.z) <= 1)
      project(id, ((projection.x + 1) * width) / 2, ((1 - projection.y) * height) / 2);
  }
  function projections() {
    if (view.to) return;
    const current = stations[view.at];
    projectPoint('train', locomotive.engine.localToWorld(new T.Vector3(0, 1.96, -0.1)));
    projectPoint('wagon', locomotive.wagon.localToWorld(new T.Vector3(0, 1.45, 0)));
    projectPoint('coach', coach.root.localToWorld(new T.Vector3(0, 2.57, 0)));
    projectPoint('station', current.board.localToWorld(new T.Vector3(0, 2.14, 0)));
    projectPoint(
      'signal',
      current.signals[headingOf(view) === 1 ? 1 : 0].group.localToWorld(new T.Vector3(0, 2.55, 0)),
    );
    if (passengers.some((person) => person.root.visible) && !view.tickets)
      projectPoint('people', waitingPosition(0).add(new T.Vector3(0, 1.48, 0)));
    const supplying = goodsAt(view.at).length > 0;
    const receiving = goods.some((kind) => cargoDestinations[kind] === view.at && view.delivered[kind] > 0);
    if (supplying || receiving)
      projectPoint('goods', cratePosition(0, !supplying).add(new T.Vector3(0, 0.7, 0)));
  }
  function render(now: number, dt: number) {
    if (!width || !height || disposed) return;
    const moving = Boolean(journey && !journey.complete && now >= journey.start);
    pose(now, dt, moving);
    aimCamera(dt, moving);
    if (now - lastShadow > 140) {
      const centre = locomotive.wagon.position;
      sun.target.position.copy(centre);
      sun.position.copy(centre).add(new T.Vector3(-10, 18, 11));
      renderer.shadowMap.needsUpdate = true;
      lastShadow = now;
    }
    renderer.render(scene, camera);
    projections();
  }
  function finish() {
    if (!journey || journey.complete || disposed) return;
    journey.complete = true;
    position = journey.to;
    if (travelTimer !== undefined) window.clearTimeout(travelTimer);
    travelTimer = undefined;
    render(performance.now(), 1);
    arrived();
  }
  function wake() {
    if (!disposed && !frame) frame = requestAnimationFrame(step);
  }
  function step(now: number) {
    frame = 0;
    if (disposed) return;
    let complete = false;
    if (journey && !journey.complete) {
      const progress = reduced ? 1 : T.MathUtils.clamp((now - journey.start) / journey.duration, 0, 1);
      position = journey.position(progress);
      complete = progress >= 1;
    }
    if (now - lastRender >= 31 || reduced || complete) {
      const dt = Math.min(0.12, Math.max(0.001, (now - (last || now)) / 1000));
      last = now;
      lastRender = now;
      render(now, dt);
    }
    if (complete) finish();
    const animated = !reduced && (!cameraSettled || passengers.some((person) => person.root.visible));
    if (animated || (journey && !journey.complete) || passengerTransfer || cargoTransfer) wake();
  }
  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height || disposed) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5, 1440 / width, 1000 / height));
    renderer.setSize(width, height, false);
    cameraReady = false;
    render(performance.now(), 1);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  function show(next: Railway) {
    if (disposed) return;
    const previous = view;
    view = next;
    lastRender = -Infinity;
    const landscapeView = { ...view, cargo: undefined, focus: 'station' as const };
    landscape.show(landscapeView);
    locomotive.show(landscapeView);
    lastShadow = -Infinity;
    if (view.to) {
      const key = view.at + '>' + view.to;
      if (journey?.key !== key) {
        if (travelTimer !== undefined) window.clearTimeout(travelTimer);
        const path = journeyPath(view, view.to);
        const duration = reduced ? 0 : path.duration;
        const now = performance.now();
        const delay = Math.max(
          0,
          ...[passengerTransfer, cargoTransfer].map((transfer) =>
            transfer ? transfer.start + transferDuration(transfer) - now : 0,
          ),
        );
        journey = { ...path, key, duration, start: now + delay, complete: false };
        position = path.from;
        travelTimer = window.setTimeout(finish, delay + duration + (reduced ? 0 : 180));
      }
    } else {
      if (journey && travelTimer !== undefined) window.clearTimeout(travelTimer);
      travelTimer = undefined;
      journey = undefined;
      position = stationDistance(view);
      if (!reduced && previous.at === view.at && !previous.to) {
        const start = performance.now();
        if (!previous.tickets && view.tickets)
          passengerTransfer = { kind: 'boarding', count: view.tickets.count, start };
        else if (previous.tickets && !view.tickets)
          passengerTransfer = { kind: 'alighting', count: previous.tickets.count, start };
        if (!previous.cargo && view.cargo)
          cargoTransfer = {
            kind: 'loading',
            count: view.cargo.count,
            cargo: view.cargo.kind,
            loads: view.cargo.loads,
            start,
          };
        else if (previous.cargo && !view.cargo)
          cargoTransfer = {
            kind: 'unloading',
            count: previous.cargo.count,
            cargo: previous.cargo.kind,
            loads: previous.cargo.loads,
            start,
          };
      } else {
        passengerTransfer = undefined;
        if (cargoTransfer) stations[previous.at].crane.pose();
        cargoTransfer = undefined;
      }
    }
    // A reduced-motion state change is immediately visible, including restored cargo.
    if (reduced) render(performance.now(), 1);
    wake();
  }
  function visible(object: T.Object3D) {
    for (let node: T.Object3D | null = object; node; node = node.parent) if (!node.visible) return false;
    return true;
  }
  function pick(event: MouseEvent) {
    if (view.to) return;
    const current = stations[view.at];
    const local = new Map(targets);
    local.set(current.board, 'station');
    local.set(current.building, 'station');
    local.set(current.bench, 'station');
    local.set(current.signals[headingOf(view) === 1 ? 1 : 0].group, 'signal');
    const bounds = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      (-(event.clientY - bounds.top) / bounds.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(Array.from(local.keys()).filter(visible), true);
    for (const hit of hits) {
      if (!visible(hit.object)) continue;
      for (let node: T.Object3D | null = hit.object; node; node = node.parent) {
        const match = local.get(node);
        if (match) return match;
      }
    }
    // A tap between two waiting neighbours should address the group. Test
    // actual models first so a nearby crate, signal or coach keeps priority.
    if (view.tickets || passengerTransfer) return;
    for (const person of passengers) {
      if (!person.root.visible) continue;
      projection.copy(person.root.position);
      projection.y += 0.56;
      projection.project(camera);
      if (Math.abs(projection.z) > 1) continue;
      const dx = (projection.x - pointer.x) * bounds.width / 2;
      const dy = (projection.y - pointer.y) * bounds.height / 2;
      if (Math.hypot(dx, dy) <= 24) return 'people';
    }
  }
  function onClick(event: MouseEvent) {
    const id = pick(event);
    if (id) tap(id);
  }
  function onMove(event: MouseEvent) {
    canvas.style.cursor = pick(event) ? 'pointer' : 'default';
  }
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('pointermove', onMove);
  function destroy() {
    zoom.destroy();
    if (disposed) return;
    disposed = true;
    if (frame) cancelAnimationFrame(frame);
    if (travelTimer !== undefined) window.clearTimeout(travelTimer);
    observer.disconnect();
    canvas.removeEventListener('click', onClick);
    canvas.removeEventListener('pointermove', onMove);
    // Farm character geometry and materials are shared. Release the local
    // skeletons without disposing the cached meshes used on the farm.
    for (const person of passengers) {
      person.root.traverse((object) => {
        if (object instanceof T.SkinnedMesh) object.skeleton.dispose();
      });
      person.root.removeFromParent();
    }
    scene.traverse((object) => {
      if (object instanceof T.Mesh) {
        if (object instanceof T.InstancedMesh) object.dispose();
        object.geometry.dispose();
        for (const mat of Array.isArray(object.material) ? object.material : [object.material]) mat.dispose();
      }
    });
    for (const texture of [
      ...landscape.textures,
      ...Object.values(stations).map((place) => place.texture),
      ...labels.textures,
    ])
      texture.dispose();
    sun.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    if (makePosition) host.style.position = previousPosition;
  }
  show(initial);
  resize();
  return { show, destroy };
}
