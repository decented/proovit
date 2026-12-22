// Ground footprints include clearance for the keeper. Flat paths, work mats,
// trails and small decorations remain walkable. Coordinates match each overview.
type Rect = [number, number, number, number];
type Point = { x: number; z: number };
export type Passable = (x: number, z: number) => boolean;
const sites: Record<string, Rect[]> = {
  'builders-yard': [
    [-9, -7, -4.35, -5.1],
    [-2, -7, 2.35, -5.2],
    [5, -7, 9.5, -5.1], // sheds
    [-9.6, -5.1, -3.65, 1.1],
    [3.55, -5.1, 10, 0.54], // water and jetty edges
    [-0.82, -3.65, 1.22, -1.14],
    [-2.7, -0.08, 3, 0.92], // crane and weights
    [-10, 4.11, -3.98, 4.9],
    [3.97, 4.11, 10, 4.9], // low rails
    [-0.53, 3.17, 0.53, 4.03],
    [0.46, 2.02, 2.65, 3.14], // bell and delivery cart
    [2.44, 3.12, 4.35, 4.32],
    [0.38, 3.88, 3.62, 5.57],
    [-3.31, 3.25, -1.3, 4.16],
  ],
  wildwood: [
    [-4.2, 3.84, -1.8, 4.76],
    [-7.25, 0.6, -5.55, 1.4], // signs
    [1.18, 1.55, 2.65, 2.97],
    [2.53, 1.35, 7.8, 5.05],
    [7.51, 2.62, 8.34, 3.56], // barrel, pond, gauge
    ...[1.7, 3.25, 4.8, 6.35, 7.9].map((x, i): Rect => {
      const z = [-3.65, -4.2, -4.37, -4.2, -3.65][i]!;
      return [x - 0.51, z - 0.46, x + 0.51, z + 0.46];
    }),
    ...[2.35, 4.8, 7.3].map((x): Rect => [x - 0.47, -2.52, x + 0.47, -1.52]),
  ],
  'power-planet': [
    [-8.36, -.19, -5.22, 1.43], // hand pump and trough
    [-9.73, 2.24, -4.42, 5.76],
    [-4.72, 5.67, -2.65, 7.76], // greenhouse and hive
    [-9.93, -5.82, -3.9, -2.71],
    [-2.92, -1.13, 2.92, 0.41], // panels and cells
    [4.94, -6.18, 8.86, -2.44],
    [4.66, 3.49, 9.74, 5.43], // fusion and big wheel
    ...[-2.56, 0, 2.56].map((x): Rect => [x - 0.55, x ? -5.1 : -6.65, x + 0.55, x ? -4 : -5.55]),
    ...[-2.6, -1.3, 0, 1.3, 2.6].map((x): Rect => [x - 0.38, 5.5, x + 0.38, 6.3]),
  ],
  'moon-base': [[1.92, -1.45, 4.88, 1.45]],
  lunar: [
    [-2.93, -.57, -.67, .87], // greenhouse planting bench
    [-4.41, 1.07, -2.91, 2.33], // terminal gantry and screen
    [3.05, 2.85, 4.51, 4.31], // survey beacon
    [1.26, .77, 3.82, 2.64], // Scout's inspection runs
    [-3.25, 2.8, 0.45, 5.96],
    [0.15, 2.74, 1.86, 4.84], // hab, log and cargo
    [-8.56, 2.34, -5.44, 5.46],
    [-7.55, -5, -4.75, -2.2], // rocket and dish
    [-2.8, -5.54, 2.8, -1.06],
    [3.49, -4.58, 8.71, -0.82],
    [4.94, 2.27, 7.46, 4.93],
  ],
};
export function groundFor(site: string, allowed?: Passable): Passable {
  const rects = sites[site] ?? [];
  return (x, z) =>
    x >= -10 &&
    x <= 10 &&
    z >= -7 &&
    z <= 8 &&
    !rects.some(([l, t, r, b]) => x >= l && x <= r && z >= t && z <= b) &&
    (!allowed || allowed(x, z));
}

export function clearPath(a: Point, b: Point, free: Passable) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 16));
  for (let i = 1; i <= n; i++)
    if (!free(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
  return true;
}

// Flood only the reachable ground. For a tap inside a model, finish beside
// it on the player's side. Never require a hidden position inside a building.
export function route(start: Point, end: Point, free: Passable): Point[] {
  if (clearPath(start, end, free)) return [end];
  const queue = [{ x: start.x, z: start.z, prev: -1 }];
  const seen = new Set([0]);
  let best = 0,
    score = Infinity;
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]!;
    const d = Math.hypot(end.x - p.x, end.z - p.z);
    if (d < score) {
      best = i;
      score = d;
    }
    if (d <= 0.18) break;
    for (const [dx, dz] of [
      [0.25, 0],
      [-0.25, 0],
      [0, 0.25],
      [0, -0.25],
    ] as const) {
      const x = p.x + dx,
        z = p.z + dz;
      const key = Math.round((x - start.x) * 4) * 128 + Math.round((z - start.z) * 4);
      if (seen.has(key)) continue;
      seen.add(key);
      if (free(x, z)) queue.push({ x, z, prev: i });
    }
  }
  const path: Point[] = [];
  for (let i = best; i > 0; i = queue[i]!.prev) path.push(queue[i]!);
  const steps: Point[] = [];
  let from = start;
  while (path.length) {
    const index = path.findIndex((p) => clearPath(from, p, free));
    if (index < 0) break;
    from = path[index]!;
    steps.push(from);
    path.length = index;
  }
  if (clearPath(from, end, free)) steps.push(end);
  return steps;
}

// Split long frames so the stick cannot skip a thin rail. Slide along a
// blocked edge while allowing either direction away from it.
export function steer(p: Point, dx: number, dz: number, free: Passable) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) * 12));
  for (let i = 0; i < n; i++) {
    if (free(p.x + dx / n, p.z)) p.x += dx / n;
    if (free(p.x, p.z + dz / n)) p.z += dz / n;
  }
}
