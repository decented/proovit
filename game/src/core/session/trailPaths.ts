import { clearings, places, type Place } from './helperTrail';

export interface TrailPoint {
  x: number;
  z: number;
}

type Obstacle = { x: number; z: number; rx: number; rz: number; box?: true };

export function friendPosition(place: Place): TrailPoint {
  const [x, z] = clearings[place];
  return { x: x + 1.36 * (place === 'orchard' ? 1 : -1), z: z - 0.97 };
}

// World-space footprints include clearance for the robot's wheels, and its own turning radius.
const obstacles: Obstacle[] = [
  { x: 6, z: 2.5, rx: 1.84, rz: 1.96, box: true }, // Tent
  { x: 6, z: 3.92, rx: 0.78, rz: 0.78 }, // Campfire
  ...[4.28, 7.72].map((x) => ({ x, z: 3.12, rx: 0.65, rz: 0.65 })), // Lantern posts
  ...[-7.3, -4.7].map((x) => ({ x, z: 3.6, rx: 0.67, rz: 0.67 })), // Gate posts
  { x: 6, z: -8.45, rx: 3.38, rz: 2.38 }, // Pond
  { x: -7, z: -6.6, rx: 1.4, rz: 1.4 }, // Orchard crate
  ...places.map((place) => ({ ...friendPosition(place), rx: 1.24, rz: 1.09 })),
  ...[0, 1, 2].map((i) => ({ x: 8 + i, z: 2 + i * 1.5, rx: 1.6, rz: 1.6 })), // Pines
  ...[0, 1, 2, 3].map((i) => ({ x: -9, z: 2 + i, rx: 1.32, rz: 1.32 })),
  ...[0, 1, 2, 3, 4].map((i) => ({ x: -9.2 + i * 1.7, z: -7.45, rx: 1.28, rz: 1.28 })),
];

const clamp = ({ x, z }: TrailPoint): TrailPoint => ({
  x: Math.max(-8, Math.min(8, x)),
  z: Math.max(-7, Math.min(7, z)),
});
const distance = (a: TrailPoint, b: TrailPoint) => Math.hypot(a.x - b.x, a.z - b.z);

function intersects(a: TrailPoint, b: TrailPoint, o: Obstacle): boolean {
  const x = (a.x - o.x) / o.rx,
    z = (a.z - o.z) / o.rz;
  const dx = (b.x - a.x) / o.rx,
    dz = (b.z - a.z) / o.rz;
  if (o.box) {
    // Clip the segment against the padded rectangle on both axes.
    let entry = 0,
      exit = 1;
    for (const [start, delta] of [
      [x, dx],
      [z, dz],
    ] as const) {
      if (delta === 0) {
        if (Math.abs(start) > 1) return false;
        continue;
      }
      const near = (-1 - start) / delta,
        far = (1 - start) / delta;
      entry = Math.max(entry, Math.min(near, far));
      exit = Math.min(exit, Math.max(near, far));
    }
    return entry <= exit;
  }
  // Transform an ellipse to a unit circle and find the nearest point on the segment.
  const squaredLength = dx * dx + dz * dz;
  const t = squaredLength ? Math.max(0, Math.min(1, -(x * dx + z * dz) / squaredLength)) : 0;
  return (x + t * dx) ** 2 + (z + t * dz) ** 2 <= 1;
}

export function canTravel(a: TrailPoint, b: TrailPoint): boolean {
  return (
    Math.abs(a.x) <= 8 &&
    Math.abs(a.z) <= 7 &&
    Math.abs(b.x) <= 8 &&
    Math.abs(b.z) <= 7 &&
    !obstacles.some((o) => intersects(a, b, o))
  );
}

// Old saves and taps may land inside scenery. Choose a nearby clear spot for them.
export function safeTrailPoint(point: TrailPoint): TrailPoint {
  const p = clamp(point);
  if (canTravel(p, p)) return p;
  for (let radius = 0.1; radius <= 5; radius += 0.1) {
    for (let i = 0; i < 32; i++) {
      const angle = (2 * Math.PI * i) / 32;
      const candidate = clamp({ x: p.x + radius * Math.cos(angle), z: p.z + radius * Math.sin(angle) });
      if (canTravel(candidate, candidate)) return candidate;
    }
  }
  return { x: 0, z: 0 };
}

// A small visibility graph around the footprints allows direct lines through clear ground,
// while taking only the corners needed to go around scenery.
const nodes = obstacles
  .flatMap((o) => {
    if (o.box)
      return [-1, 1].flatMap((x) =>
        [-1, 1].map((z) => ({ x: o.x + x * (o.rx + 0.04), z: o.z + z * (o.rz + 0.04) })),
      );
    return Array.from({ length: 16 }, (_, i) => {
      const angle = (Math.PI * i) / 8;
      const padding = 1 / Math.cos(Math.PI / 16) + 0.02;
      return { x: o.x + Math.cos(angle) * o.rx * padding, z: o.z + Math.sin(angle) * o.rz * padding };
    });
  })
  .filter((p) => canTravel(p, p));

const neighbours = nodes.map((a, i) =>
  nodes.flatMap((b, j) => (i !== j && canTravel(a, b) ? [{ index: j, length: distance(a, b) }] : [])),
);

export function trailPath(from: TrailPoint, destination: TrailPoint): TrailPoint[] {
  const start = safeTrailPoint(from),
    goal = safeTrailPoint(destination);
  if (canTravel(start, goal)) return [goal];

  // Dijkstra search over the footprint corners and the two endpoints.
  const points = [...nodes, goal];
  const end = nodes.length;
  const costs = points.map((p) => (canTravel(start, p) ? distance(start, p) : Infinity));
  const previous = points.map(() => -1);
  const visited = points.map(() => false);
  for (;;) {
    let next = -1;
    let best = Infinity;
    for (let i = 0; i < costs.length; i++) {
      if (!visited[i] && costs[i]! < best) {
        next = i;
        best = costs[i]!;
      }
    }
    if (next < 0) return [];
    if (next === end) break;
    visited[next] = true;
    const point = points[next]!;
    const edges = neighbours[next]!;
    for (const { index, length } of edges) {
      if (best + length < costs[index]!) {
        costs[index] = best + length;
        previous[index] = next;
      }
    }
    if (canTravel(point, goal) && best + distance(point, goal) < costs[end]!) {
      costs[end] = best + distance(point, goal);
      previous[end] = next;
    }
  }
  const path: TrailPoint[] = [];
  for (let i = end; i !== -1; i = previous[i]!) path.push(points[i]!);
  return path.reverse();
}

// Use the full movement segment for collision checks even when a frame is slow.
// Sliding along an obstacle is useful when a player presses diagonally against it.
export function trailStep(from: TrailPoint, dx: number, dz: number): TrailPoint {
  const destination = clamp({ x: from.x + dx, z: from.z + dz });
  if (canTravel(from, destination)) return destination;
  const x = { x: destination.x, z: from.z };
  if (canTravel(from, x) && x.x !== from.x) return x;
  const z = { x: from.x, z: destination.z };
  if (canTravel(from, z) && z.z !== from.z) return z;
  // Approach the edge without crossing it, regardless of frame length.
  let low = 0,
    high = 1;
  for (let i = 0; i < 10; i++) {
    const mid = (low + high) / 2;
    const point = { x: from.x + (destination.x - from.x) * mid, z: from.z + (destination.z - from.z) * mid };
    if (canTravel(from, point)) low = mid;
    else high = mid;
  }
  return { x: from.x + (destination.x - from.x) * low, z: from.z + (destination.z - from.z) * low };
}
