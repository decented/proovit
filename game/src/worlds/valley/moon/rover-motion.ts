import * as T from 'three';

/** Outer tread radius (tire body plus lugs) in rover-local units. */
export const wheelRadius = 0.29;
/** Tire body radius in rover-local units; lugs stand proud of it up to `wheelRadius`. */
export const tireRadius = 0.28;
/** Axle height above the rover origin in rover-local units. */
export const wheelCenterY = 0.31;
/** Top surface of the expedition track strips in world units. */
export const trackTop = 0.064;
/** Duration of an automatic trip in seconds. */
export const tripSeconds = 1.6;

const turn = Math.PI * 2;
/** A frame-to-frame displacement above this is a teleport, not driving. */
const jumpDistance = 1.25;

export interface RoverRig {
  readonly root: T.Group;
  readonly wheels: readonly T.Group[];
}

/**
 * Rover-local lift that puts the tread bottom on the track top for a rover of this scale.
 * The lunar ground is approximated by one flat plane at track height.
 */
export function contactLift(scale: number) {
  return scale > 0 ? trackTop / scale - (wheelCenterY - wheelRadius) : 0;
}

/** Smoothstep: zero speed at both ends, clamped, NaN treated as the start. */
export function ease(t: number) {
  const c = t > 0 ? Math.min(1, t) : 0;
  return c * c * (3 - 2 * c);
}

/** Positive roll is forward travel along local +z. */
export function rollWheels(rig: RoverRig, roll: number) {
  for (const wheel of rig.wheels) wheel.rotation.x = roll;
}

/** Automatic trip: pure function of absolute time, so any time can be revisited. */
export function driveTrip(rig: RoverRig, ax: number, az: number, bx: number, bz: number, seconds: number) {
  const { root } = rig;
  const progress = ease(seconds / tripSeconds);
  root.position.set(T.MathUtils.lerp(ax, bx, progress), 0, T.MathUtils.lerp(az, bz, progress));
  root.rotation.y = Math.atan2(bx - ax, bz - az);
  rollWheels(rig, (progress * Math.hypot(bx - ax, bz - az)) / (wheelRadius * root.scale.x));
}

/**
 * Manual driving: the stage owns position and yaw; this only measures how far the
 * rover actually moved along its heading and rolls the wheels by that distance.
 */
export class Odometer {
  private readonly rig: RoverRig;
  private x = 0;
  private z = 0;
  private roll = 0;
  private seated = false;

  constructor(rig: RoverRig) {
    this.rig = rig;
  }

  update() {
    const { root } = this.rig;
    const { x, z } = root.position;
    const dx = x - this.x;
    const dz = z - this.z;
    const seated = this.seated;
    this.x = x;
    this.z = z;
    this.seated = true;
    if (!seated) return;
    const step = Math.hypot(dx, dz);
    const radius = wheelRadius * root.scale.x;
    // Idle, teleports and non-finite positions never spin the wheels.
    if (!(step > 0 && step <= jumpDistance && radius > 0)) return;
    const yaw = root.rotation.y;
    this.roll = (this.roll + (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / radius) % turn;
    rollWheels(this.rig, this.roll);
  }
}
