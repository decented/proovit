// src/worlds/valley/power/promise-wheel.ts
import * as THREE from 'three';

export interface PromiseWheel {
  wheel: THREE.Group;
  cabins: THREE.Group[];
  animate(seconds: number): void;
}

const TAU = Math.PI * 2;

export const WHEEL_RADIUS = 1.32;
export const CABIN_COUNT = 6;
/** Peak angular speed (rad/s) while cruising. */
export const CRUISE_SPEED = 1.5;
/** Seconds spent accelerating (and, mirrored, braking). */
export const ACCEL_SECONDS = 1.1;

const AXLE_POSITION = new THREE.Vector3(0, 1.65, 0.21);
const RIM_Z = 0.1;
const CABIN_COLOURS: readonly number[] = [0xe4572e, 0xf3a712, 0x59a14f, 0x29a3c7, 0x7a5cc7, 0xd9558f];

function count(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/** Seconds a motion of `rides` complete revolutions takes. */
export function getRideDuration(rides: number): number {
  const n = count(rides);
  return n === 0 ? 0 : ACCEL_SECONDS + (n * TAU) / CRUISE_SPEED;
}

function ramp(s: number): number {
  // Distance covered while the speed rises with a cosine ease from 0 to CRUISE_SPEED.
  return (CRUISE_SPEED / 2) * (s - (ACCEL_SECONDS / Math.PI) * Math.sin((Math.PI * s) / ACCEL_SECONDS));
}

/** Radians travelled `elapsed` seconds into a motion of `rides` revolutions. */
export function getRideProgress(rides: number, elapsed: number): number {
  const total = count(rides) * TAU;
  const duration = getRideDuration(rides);
  if (total === 0 || elapsed <= 0) return 0;
  if (elapsed >= duration) return total;
  if (elapsed < ACCEL_SECONDS) return ramp(elapsed);
  if (elapsed > duration - ACCEL_SECONDS) return total - ramp(duration - elapsed);
  return (CRUISE_SPEED * ACCEL_SECONDS) / 2 + CRUISE_SPEED * (elapsed - ACCEL_SECONDS);
}

export function createPromiseWheel(parent: THREE.Group, totalRides: number, newRides: number): PromiseWheel {
  // Newly funded rides can never exceed the total; the caller passes 0 for any rejected spend.
  const fresh = Math.min(count(newRides), count(totalRides));

  const frameMat = new THREE.MeshStandardMaterial({ color: 0xffdf99, roughness: 0.6, metalness: 0.1 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0xc9ccd4, roughness: 0.4, metalness: 0.6 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x5b3a29, roughness: 0.8 });
  const cabinMats = CABIN_COLOURS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }));

  const rimGeo = new THREE.TorusGeometry(WHEEL_RADIUS, 0.045, 8, 48);
  const spokeGeo = new THREE.BoxGeometry(0.048, WHEEL_RADIUS, 0.048);
  const hubGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.3, 16).rotateX(Math.PI / 2);
  const boltGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.42, 10).rotateX(Math.PI / 2);
  const pinGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.26, 8).rotateX(Math.PI / 2);
  const postGeo = new THREE.BoxGeometry(0.02, 0.19, 0.02);
  const floorGeo = new THREE.BoxGeometry(0.36, 0.025, 0.2);
  const benchGeo = new THREE.BoxGeometry(0.22, 0.03, 0.09);
  const backGeo = new THREE.BoxGeometry(0.32, 0.12, 0.02);

  const wheel = new THREE.Group();
  wheel.name = 'promise-wheel';
  wheel.position.copy(AXLE_POSITION);

  const addMesh = (
    host: THREE.Object3D,
    name: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.position.set(x, y, z);
    host.add(m);
    return m;
  };

  // Structural rims (front and back) and hub.
  addMesh(wheel, 'rim-front', rimGeo, frameMat, 0, 0, RIM_Z);
  addMesh(wheel, 'rim-back', rimGeo, frameMat, 0, 0, -RIM_Z);
  addMesh(wheel, 'hub', hubGeo, hubMat, 0, 0, 0);
  addMesh(wheel, 'axle-bolt', boltGeo, hubMat, 0, 0, 0);

  const cabins: THREE.Group[] = [];
  const baseAngles: number[] = [];
  for (let i = 0; i < CABIN_COUNT; i++) baseAngles.push(Math.PI / 2 + (i * TAU) / CABIN_COUNT);

  baseAngles.forEach((a, i) => {
    // Spokes from hub to rim on both sides, aligned with each cabin's attachment point.
    for (const z of [RIM_Z, -RIM_Z]) {
      const spoke = addMesh(
        wheel,
        'spoke',
        spokeGeo,
        frameMat,
        (Math.cos(a) * WHEEL_RADIUS) / 2,
        (Math.sin(a) * WHEEL_RADIUS) / 2,
        z,
      );
      spoke.rotation.z = a - Math.PI / 2;
    }

    // Open cabin hung from a pin through both rims.
    const cabin = new THREE.Group();
    cabin.name = `cabin-${i}`;
    cabin.position.set(Math.cos(a) * WHEEL_RADIUS, Math.sin(a) * WHEEL_RADIUS, 0);
    const colour = cabinMats[i % cabinMats.length] ?? frameMat;
    addMesh(cabin, 'pin', pinGeo, frameMat, 0, 0, 0);
    // Bridge the pin to both suspension posts.
    addMesh(cabin, 'hanger', postGeo, colour, 0, 0, 0).scale.set(15, .16, 2);
    addMesh(cabin, 'post-left', postGeo, frameMat, -0.14, -0.095, 0);
    addMesh(cabin, 'post-right', postGeo, frameMat, 0.14, -0.095, 0);
    addMesh(cabin, 'floor', floorGeo, colour, 0, -0.2, 0);
    addMesh(cabin, 'seat', benchGeo, seatMat, 0, -0.1725, -0.04);
    addMesh(cabin, 'backrest', backGeo, colour, 0, -0.14, -0.085);
    addMesh(cabin, 'front-panel', backGeo, colour, 0, -0.14, 0.085);
    wheel.add(cabin);
    cabins.push(cabin);
  });

  const setAngle = (angle: number): void => {
    wheel.rotation.z = angle;
    // Counter-rotate so every cabin hangs upright under gravity.
    for (const c of cabins) c.rotation.z = 0 - angle;
  };

  // Stable completed pose: whole revolutions leave the wheel at its rest orientation.
  setAngle(0);
  parent.add(wheel);

  let start: number | null = null;
  let finished = fresh === 0;
  const duration = getRideDuration(fresh);

  const animate = (seconds: number): void => {
    if (finished || !Number.isFinite(seconds)) return;
    if (start === null) start = seconds;
    const elapsed = Math.max(0, seconds - start);
    setAngle(0 - getRideProgress(fresh, elapsed));
    if (elapsed >= duration) finished = true;
  };

  return { wheel, cabins, animate };
}
