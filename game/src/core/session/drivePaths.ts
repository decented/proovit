export interface Point {
  x: number;
  z: number;
}

export function stationPoint(index: number): Point {
  return { x: ((index % 3) - 1) * 9, z: index < 3 ? -5 : 5 };
}

export function dockPoint(index: number): Point {
  const station = stationPoint(index);
  return { x: station.x, z: station.z + 2.7 };
}

// Leave room for the robot's wheels around each station's footprint.
const radiusX = 2.15 + 0.54;
const radiusZ = 1.8 + 0.54;
const clearance = 0.04;
const stations = Array.from({ length: 6 }, (_, i) => stationPoint(i));

function clamp({ x, z }: Point): Point {
  return {
    x: Math.max(-14, Math.min(14, Number.isNaN(x) ? 0 : x)),
    z: Math.max(-10, Math.min(10, Number.isNaN(z) ? 0 : z)),
  };
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

function intersects(a: Point, b: Point, station: Point): boolean {
  // Clip the entire segment against the rectangle, including its boundary.
  let entry = 0;
  let exit = 1;
  for (const [start, delta, radius] of [
    [a.x - station.x, b.x - a.x, radiusX],
    [a.z - station.z, b.z - a.z, radiusZ],
  ] as const) {
    if (delta === 0) {
      if (Math.abs(start) > radius) return false;
      continue;
    }
    const near = (-radius - start) / delta;
    const far = (radius - start) / delta;
    entry = Math.max(entry, Math.min(near, far));
    exit = Math.min(exit, Math.max(near, far));
  }
  return entry <= exit;
}

function canTravel(a: Point, b: Point): boolean {
  return !stations.some((station) => intersects(a, b, station));
}

// Ground taps or older saved positions inside a station resolve onto the nearest clear edge.
export function safePoint(point: Point): Point {
  const p = clamp(point);
  const station = stations.find((s) => intersects(p, p, s));
  if (!station) return p;
  const candidates = [
    { x: station.x - radiusX - clearance, z: p.z },
    { x: station.x + radiusX + clearance, z: p.z },
    { x: p.x, z: station.z - radiusZ - clearance },
    { x: p.x, z: station.z + radiusZ + clearance },
  ];
  return candidates.reduce((nearest, candidate) =>
    distance(p, candidate) < distance(p, nearest) ? candidate : nearest,
  );
}

// The padded corners form a visibility graph. Direct paths stay direct, while
// longer journeys follow only the corners needed to get around the stations.
const corners = stations.flatMap((station) =>
  [-1, 1].flatMap((x) =>
    [-1, 1].map((z) => ({
      x: station.x + x * (radiusX + clearance),
      z: station.z + z * (radiusZ + clearance),
    })),
  ),
);
const neighbours = corners.map((a, i) =>
  corners.flatMap((b, j) => (i !== j && canTravel(a, b) ? [{ index: j, length: distance(a, b) }] : [])),
);

export function drivePath(from: Point, to: Point): Point[] {
  const start = safePoint(from);
  const goal = safePoint(to);
  if (canTravel(start, goal)) return [goal];

  const end = corners.length;
  const points = [...corners, goal];
  const costs = points.map((point) => (canTravel(start, point) ? distance(start, point) : Infinity));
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
    for (const { index, length } of neighbours[next]!) {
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

  const path: Point[] = [];
  for (let i = end; i !== -1; i = previous[i]!) path.push(points[i]!);
  return path.reverse();
}

function moveUntilContact(from: Point, to: Point): Point {
  if (canTravel(from, to)) return to;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    const point = { x: from.x + (to.x - from.x) * mid, z: from.z + (to.z - from.z) * mid };
    if (canTravel(from, point)) low = mid;
    else high = mid;
  }
  return { x: from.x + (to.x - from.x) * low, z: from.z + (to.z - from.z) * low };
}

export function driveStep(point: Point, delta: Point): Point {
  const from = safePoint(point);
  const to = clamp({ x: from.x + delta.x, z: from.z + delta.z });
  if (canTravel(from, to)) return to;
  const contact = moveUntilContact(from, to);
  const slides = [
    moveUntilContact(contact, { x: to.x, z: contact.z }),
    moveUntilContact(contact, { x: contact.x, z: to.z }),
  ];
  // Preserve the full movement segment, even when one frame is particularly long.
  // A slide that would cut a corner when rendered from the original point is unsafe.
  return slides.reduce(
    (best, candidate) =>
      canTravel(from, candidate) && distance(to, candidate) < distance(to, best) ? candidate : best,
    contact,
  );
}
