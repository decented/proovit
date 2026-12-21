import * as T from 'three';
import type { Stop } from '@core/session/railway';

const coordinates = [
  [-44, -9],
  [-35, -9],
  [-28, -8.8],
  [-20, -5.4],
  [-12.5, 0.8],
  [-2, 2.2],
  [6.5, 3.1],
  [12.7, 7.15],
  [17, 8.2],
  [25, 9.5],
  [35, 10.1],
  [44, 10.1],
] as const;
const knot = { farm: 1, village: 5, depot: 8, factory: 10 };
const points = coordinates.map(([x, z]) => new T.Vector3(x, 0, z));
export const curve = new T.CatmullRomCurve3(points, false, 'centripetal');
curve.arcLengthDivisions = 1200;
export const length = curve.getLength();
export const samples = curve.getSpacedPoints(500);
export const nearest = (x: number, z: number) => {
  let best = Infinity,
    index = 0;
  // Used for station positions and to keep grass out of the track.
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i]!,
      d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) {
      best = d;
      index = i;
    }
  }
  return { distance: Math.sqrt(best), along: (index / (samples.length - 1)) * length };
};
export const along: Record<Stop, number> = Object.fromEntries(
  Object.entries(knot).map(([stop, index]) => [stop, nearest(points[index]!.x, points[index]!.z).along]),
) as Record<Stop, number>;
// Each stop is measured to the middle wagon, leaving room for the whole consist.
export const centres: Record<Stop, number> = { ...along, village: along.village + 3.6 };
export const engineOffset = 3.55;
export const coachOffset = 3.45;
export const placeOnLine = (distance: number) => curve.getPointAt(T.MathUtils.clamp(distance / length, 0, 1));
export const direction = (distance: number) => curve.getTangentAt(T.MathUtils.clamp(distance / length, 0, 1));
export function nearSide(distance: number) {
  const tangent = direction(distance);
  return new T.Vector3(-tangent.z, 0, tangent.x);
}
export function beside(distance: number, offset: number, y = 0) {
  const point = placeOnLine(distance).addScaledVector(nearSide(distance), offset);
  point.y = y;
  return point;
}
export function atTrack(root: T.Object3D, distance: number) {
  root.position.copy(placeOnLine(distance));
  const tangent = direction(distance);
  root.rotation.y = Math.atan2(tangent.x, tangent.z);
}
export function onPlatform(root: T.Object3D, distance: number, offset: number, y = 0) {
  root.position.copy(beside(distance, offset, y));
  const normal = nearSide(distance);
  root.rotation.y = Math.atan2(normal.x, normal.z);
}

type Heading = 1 | -1;
type Departure = { at: Stop; heading?: Heading };
export function headingOf({ at, heading }: Departure): Heading {
  return heading ?? (at === 'farm' ? -1 : 1);
}

// A balloon loop is three circular arcs, all with the same radius. Two
// 60-degree bends meet the single track tangentially at the same switch.
// The long arc sweeps the remaining 300 degrees around the meadow.
const radius = 5;
const sixth = Math.PI / 3;
export const loopLength = 7 * sixth * radius;
export class BalloonLoop extends T.Curve<T.Vector3> {
  constructor(readonly junction: T.Vector3, readonly sign: Heading) {
    super();
  }
  override getPoint(t: number, point = new T.Vector3()) {
    const angle = t * 7 * sixth;
    const bend = Math.min(t, 1 - t) * 7 * sixth;
    const x = bend < sixth ? Math.sin(bend) : Math.sqrt(3) + Math.sin(angle - 2 * sixth);
    const z = bend < sixth ? (1 - Math.cos(bend)) * (t < 0.5 ? -1 : 1) : -Math.cos(angle - 2 * sixth);
    return point.set(x * radius * this.sign, 0, z * radius * this.sign).add(this.junction);
  }
  override getPointAt(t: number, point = new T.Vector3()) {
    return this.getPoint(t, point);
  }
  override getTangentAt(t: number, tangent = new T.Vector3()) {
    const angle = t * 7 * sixth;
    const yaw = t < 1 / 7 ? -angle : t > 6 / 7 ? 10 * sixth - angle : angle - 2 * sixth;
    return tangent.set(this.sign * Math.cos(yaw), 0, this.sign * Math.sin(yaw));
  }
}
export const loops = {
  factory: new BalloonLoop(placeOnLine(length), 1),
  farm: new BalloonLoop(placeOnLine(0), -1),
};
const loopSamples = Object.values(loops).flatMap((loop) => loop.getSpacedPoints(200));
export function trackDistance(x: number, z: number) {
  let distance = nearest(x, z).distance;
  if (Math.abs(x) < 39) return distance;
  for (const p of loopSamples) distance = Math.min(distance, Math.hypot(p.x - x, p.z - z));
  return distance;
}

// Count forwards around the entire circuit. Each car samples its own
// distance, including when a switch lies between two cars. The return
// portion traverses exactly the same piece of main line in reverse.
const returnStart = length + loopLength;
const farmSwitch = returnStart + length;
export const circuitLength = farmSwitch + loopLength;
const wrap = (d: number) => T.MathUtils.euclideanModulo(d, circuitLength);
export function stationDistance(view: Departure) {
  return headingOf(view) === 1 ? centres[view.at] : farmSwitch - centres[view.at];
}
export function circuitPoint(distance: number) {
  const d = wrap(distance);
  if (d <= length) return placeOnLine(d);
  if (d < returnStart) return loops.factory.getPointAt((d - length) / loopLength);
  if (d <= farmSwitch) return placeOnLine(farmSwitch - d);
  return loops.farm.getPointAt((d - farmSwitch) / loopLength);
}
// Fixed views at the switches prevent the camera spinning with the engine.
// Keep the full loop in frame until the rear of the coach has cleared it.
export function cameraTrack(distance: number, journey?: ReturnType<typeof journeyPath>) {
  const d = wrap(distance);
  const along = d <= length ? d : d < returnStart ? length : Math.max(0, farmSwitch - d);
  if (!journey?.turn) return { along, weight: 0, target: undefined };
  const loop = journey.turn;
  const start = loop === loops.factory ? length : farmSwitch;
  const enter = T.MathUtils.smoothstep(distance, Math.max(journey.from, start - 12), start - 4);
  const leave = T.MathUtils.smoothstep(distance, start + loopLength + 5.5, start + loopLength + 20);
  // Start panning back along the line as the engine leaves the loop.
  // The entire loop is still visible as the last carriage crosses the points.
  const follow = T.MathUtils.smoothstep(distance, start + loopLength - 1, start + loopLength + 14);
  const target = loop.junction.clone().add(new T.Vector3((3 - 8 * follow) * loop.sign, 0.6, 0));
  return { along, weight: enter * (1 - leave), target };
}
export function atCircuit(root: T.Object3D, distance: number) {
  // Span the wheelbase so the axles take the chord through a bend.
  const front = circuitPoint(distance + 0.95);
  const back = circuitPoint(distance - 0.95);
  root.position.lerpVectors(back, front, 0.5);
  root.rotation.y = Math.atan2(front.x - back.x, front.z - back.z);
}
export function journeyPath(view: Departure, destination: Stop) {
  const heading = centres[destination] > centres[view.at] ? 1 : -1;
  const from = stationDistance(view);
  const finish = stationDistance({ at: destination, heading });
  const to = finish < from ? finish + circuitLength : finish;
  const distance = to - from;
  const turning = heading !== headingOf(view);
  const duration = Math.max(3500, distance * (turning ? 120 : 112));
  return {
    from, to, duration,
    turn: turning ? (heading === -1 ? loops.factory : loops.farm) : undefined,
    position(progress: number) {
      // Nearly constant speed with gentle starts and stops.
      const ramp = 0.15;
      const eased = progress < ramp
        ? progress ** 2 / (2 * ramp)
        : progress > 1 - ramp
          ? 1 - ramp - (1 - progress) ** 2 / (2 * ramp)
          : progress - ramp / 2;
      return T.MathUtils.lerp(from, to, eased / (1 - ramp));
    },
  };
}
