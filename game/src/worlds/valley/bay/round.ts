import * as T from 'three';
import { nextStop, waitingCargo, yardStops, type BaySave, type Job } from './save';
import { box, brass, cream, cylinder, darkWood, group, navy, quayCrate, red, teal, wood } from './scenery';

export const cargoNames: Record<Job, string> = { bridge: 'timber', crane: 'stone', boat: 'canvas' };
const colour: Record<Job, string> = { bridge: '#bd8756', crane: '#92a2a0', boat: '#e1ad51' };
const stops: Record<Job, number> = { bridge: -7, crane: -0.9, boat: 7.3 };
export interface DeliveryRun {
  job: Job;
  cargo: boolean;
}

// The little worker and the delivery lorry share the yard road with the keeper.
function worker(parent: T.Group, seated: boolean) {
  const root = group(parent);
  const skin = '#c58a58';
  box(root, navy, 0, seated ? 0.24 : 0.4, 0, 0.27, 0.4, 0.24);
  box(root, '#e6a842', 0.08, seated ? 0.3 : 0.46, 0, 0.15, 0.33, 0.26);
  const head = group(root, 0, seated ? 0.57 : 0.73, 0);
  cylinder(head, skin, 0, 0, 0, 0.13, 0.23, 0.12);
  cylinder(head, brass, 0, 0.13, 0, 0.19, 0.055);
  cylinder(head, '#ebbe44', 0, 0.19, 0, 0.133, 0.12, 0.1);
  for (const side of [-1, 1]) box(head, darkWood, 0.116, 0.022, side * 0.054, 0.026, 0.038, 0.025);
  const legs = [-1, 1].map((side) => {
    const limb = group(root, 0, seated ? 0.12 : 0.26, side * 0.083);
    box(limb, '#415970', 0, -0.09, 0, 0.11, 0.19, 0.12);
    box(limb, darkWood, 0.05, -0.2, 0, 0.19, 0.09, 0.15);
    if (seated) limb.rotation.z = Math.PI / 2;
    return limb;
  });
  const arms = [-1, 1].map((side) => {
    const limb = group(root, 0.03, seated ? 0.4 : 0.58, side * 0.17);
    box(limb, cream, 0, -0.07, 0, 0.105, 0.2, 0.105);
    box(limb, skin, 0, -0.2, 0, 0.095, 0.1, 0.095);
    if (seated) limb.rotation.z = Math.PI / 3;
    return limb;
  });
  return { root, head, legs, arms };
}

function lorry(parent: T.Group) {
  const cart = group(parent);
  cart.name = 'Milo’s delivery cart';
  box(cart, '#344e53', 0, 0.24, 0, 1.36, 0.17, 0.75);
  box(cart, teal, -0.27, 0.4, 0, 0.78, 0.25, 0.88);
  box(cart, darkWood, -0.27, 0.54, 0, 0.69, 0.055, 0.72);
  for (const side of [-1, 1]) box(cart, wood, -0.27, 0.62, side * 0.38, 0.78, 0.19, 0.075);
  box(cart, teal, 0.53, 0.42, 0, 0.3, 0.36, 0.75);
  box(cart, cream, 0.7, 0.48, 0, 0.05, 0.18, 0.56);
  for (const side of [-1, 1]) {
    cylinder(cart, brass, 0.73, 0.45, side * 0.26, 0.07, 0.045).rotation.z = Math.PI / 2;
    for (const x of [-0.44, 0.44]) {
      cylinder(cart, '#343e40', x, 0.15, side * 0.42, 0.17, 0.15).rotation.x = Math.PI / 2;
      cylinder(cart, '#d2a74b', x, 0.15, side * 0.51, 0.077, 0.04).rotation.x = Math.PI / 2;
    }
  }
  const driver = worker(group(cart, 0.12, 0.42, 0), true);
  return { cart, driver };
}

function cargo(parent: T.Group, job: Job, x: number, y: number, z: number) {
  const bundle = group(parent, x, y, z);
  bundle.name = `${cargoNames[job]} waiting for collection`;
  if (job === 'bridge') {
    for (const i of [-1, 0, 1]) box(bundle, wood, 0, 0.1, i * 0.13, 0.67, 0.15, 0.11);
    for (const x of [-0.22, 0.22]) box(bundle, cream, x, 0.182, 0, 0.04, 0.02, 0.39);
  } else if (job === 'crane') {
    quayCrate(bundle, 0, 0, 0, 0.38, colour.crane);
    for (const x of [-0.1, 0.1]) box(bundle, '#a4aaa2', x, 0.38, 0, 0.16, 0.14, 0.23);
  } else {
    for (const x of [-0.17, 0.17]) {
      cylinder(bundle, colour.boat, x, 0.13, 0, 0.118, 0.51).rotation.x = Math.PI / 2;
      cylinder(bundle, cream, x, 0.13, 0.27, 0.087, 0.05).rotation.x = Math.PI / 2;
    }
  }
  return bundle;
}

function shelter(scene: T.Group, save: BaySave, delivery?: DeliveryRun) {
  const root = group(scene, 2.0, 0, 4.72);
  root.name = 'Harbour rest shelter';
  box(root, '#cbb990', 0, 0.015, 0, 2.65, 0.02, 1.46);
  let newest: T.Group | undefined;
  for (const job of yardStops) {
    const count = Math.min(save.deliveries[job], 3);
    for (let i = 0; i < count; i++) {
      const piece = group(root);
      if (delivery?.cargo && delivery.job === job && i + 1 === save.deliveries[job]) newest = piece;
      piece.name = `${cargoNames[job]} shelter improvement ${i + 1}`;
      if (job === 'crane') {
        // Every stone delivery paves another section of the shelter's little apron.
        for (const z of [-0.38, 0.05, 0.48]) {
          box(piece, '#9fa9a0', -0.81 + i * 0.81, 0.045, z, 0.77, 0.065, 0.39);
        }
      } else if (job === 'bridge') {
        // Timber becomes a bench and then a small shelf for the work crew.
        const x = -0.81 + i * 0.81;
        for (const z of [-0.3, 0.09]) box(piece, darkWood, x, 0.28, z, 0.1, 0.5, 0.11);
        box(piece, wood, x, 0.54, -0.11, 0.79, 0.13, 0.57);
        box(piece, '#b9764b', x, 0.82, -0.38, 0.79, 0.2, 0.09);
      } else {
        // Canvas can make shade even before the bench or floor is in place.
        const x = -0.81 + i * 0.81;
        for (const z of [-0.51, 0.53]) {
          cylinder(piece, darkWood, x - 0.37, 0.79, z, 0.048, 1.55);
          cylinder(piece, darkWood, x + 0.37, 0.79, z, 0.048, 1.55);
        }
        box(piece, i % 2 ? cream : teal, x, 1.62, 0, 0.79, 0.065, 1.22);
        box(piece, i % 2 ? cream : teal, x, 1.52, 0.6, 0.79, 0.22, 0.055);
      }
    }
    // The completed shelter remains intact. Further deliveries accumulate as reserve supplies.
    const surplus = Math.min(3, Math.max(0, save.deliveries[job] - 3));
    const lane = yardStops.indexOf(job) - 1;
    for (let i = 0; i < surplus; i++) {
      const bundle = cargo(root, job, lane * 0.79, 0.04 + i * 0.38, 0.94);
      bundle.name = `${cargoNames[job]} reserves ${i + 1}`;
      if (delivery?.cargo && delivery.job === job && i + 4 === save.deliveries[job]) newest = bundle;
    }
  }
  return newest;
}

export function yardRound(scene: T.Group, save: BaySave, run: DeliveryRun | undefined, reduced: boolean) {
  const requested = nextStop(save);
  const helper = worker(scene, false);
  helper.root.name = 'Harbour worker';
  const workerX = stops[requested] + 0.65;
  helper.root.position.set(workerX, 0, 3.19);
  const stand = group(scene, 1.55, 0, 2.6);
  stand.name = 'Delivery departure point';
  const { cart, driver } = lorry(stand);
  cart.rotation.y = Math.PI;
  const cargoOnCart = run?.cargo ? cargo(cart, run.job, -0.24, 0.57, 0) : undefined;
  if (cargoOnCart) cargoOnCart.visible = false;
  let picked: T.Group | undefined;
  const posts = new Map<Job, T.Group>();
  const carried = save.carrying ? cargo(scene, save.carrying, 0, 0, 0) : undefined;
  carried?.scale.setScalar(1.3);
  if (carried && save.carrying === 'bridge') {
    for (const i of [-1, 0, 1]) box(carried, wood, 0, 0.26, i * 0.13, 0.67, 0.15, 0.11);
    for (const x of [-0.22, 0.22]) box(carried, teal, x, 0.18, 0, 0.065, 0.34, 0.4);
  }
  for (const job of yardStops) {
    const at = group(scene, stops[job], 0, 2.56);
    posts.set(job, at);
    const waiting = Math.min(
      3,
      waitingCargo(save, job) - Number(save.carrying === job) + Number(!!run?.cargo && run.job === job),
    );
    const pennant = box(
      at,
      job === requested ? brass : waiting ? teal : '#a7ab8a',
      0.18,
      1.03,
      0.26,
      0.29,
      0.22,
      0.06,
    );
    pennant.name = job === requested ? 'Next harbour request' : `${cargoNames[job]} marker`;
    cylinder(at, darkWood, 0, 0.57, 0.26, 0.045, 1.13);
    for (let i = 0; i < waiting; i++) {
      const bundle = cargo(at, job, (i - 0.5) * 0.42 + 0.46, 0.02, -0.04);
      if (run?.cargo && job === run.job && i === waiting - 1) picked = bundle;
    }
  }
  const newPiece = shelter(scene, save, run);
  if (newPiece && !reduced) newPiece.visible = false;
  if (picked && reduced) picked.visible = false;

  // Keep the delivery route on the front road, with a gentle turnaround at the collection post.
  const destX = stops[run?.job ?? requested] - 0.1;
  const left = destX < 1.55 ? -1 : 1;
  const path = new T.CatmullRomCurve3([
    new T.Vector3(0, 0, 0),
    new T.Vector3(left * 0.72, 0, -0.72),
    new T.Vector3(destX - 1.55, 0, -0.64),
    new T.Vector3(destX - 1.55 + left * 0.46, 0, 0.14),
    new T.Vector3(destX - 1.55, 0, 0.53),
    new T.Vector3(left * 0.9, 0, 0.63),
    new T.Vector3(0.65, 0, 0.57),
    new T.Vector3(0, 0, 0),
  ]);
  const point = new T.Vector3();
  const direction = new T.Vector3();
  return {
    stand,
    posts,
    carried,
    animate(seconds: number) {
      if (reduced) return;
      // Nearby builders pace the quay and pause rather than standing like signs.
      const gait = seconds * 2.0;
      const pace = Math.sin(seconds * 0.48);
      helper.root.position.x = workerX + pace * 0.68;
      helper.root.rotation.y = Math.cos(seconds * 0.48) > 0 ? 0 : Math.PI;
      helper.legs.forEach((leg, i) => (leg.rotation.z = Math.sin(gait + i * Math.PI) * 0.5));
      helper.arms.forEach((arm, i) => (arm.rotation.z = Math.sin(gait + (i + 1) * Math.PI) * 0.35));
      driver.head.rotation.y = 0.15 * Math.sin(seconds * 1.8);
      if (!run) return;
      const progress = Math.min(1, seconds / 5.3);
      path.getPoint(progress, point);
      path.getTangent(progress, direction);
      cart.position.copy(point);
      cart.rotation.y = progress === 1 ? Math.PI : Math.atan2(-direction.z, direction.x);
      if (picked) picked.visible = progress < 0.48;
      if (cargoOnCart) cargoOnCart.visible = progress >= 0.48 && progress < 0.96;
      if (newPiece) newPiece.visible = progress >= 0.96;
    },
  };
}
