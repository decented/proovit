// A square apron with a short quadratic bend either side of each corner.
// Progress zero and one meet halfway through the first turn.
const bend = .18;
const primitive = (v: number) =>
  .5 * (v * Math.sqrt(v * v + .25) + .25 * Math.asinh(2 * v));
// The derivative of a right-angle quadratic has speed proportional to
// sqrt((1-t)^2 + t^2). Integrate it to roll the wheels by physical distance.
const arcLength = (t: number) => 2 * bend * Math.SQRT2 * (primitive(t - .5) - primitive(-.5));
const halfArc = arcLength(1) / 2;

export function pavingMotion(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  progress: number,
): { x: number; z: number; yaw: number; distance: number } {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const sx = x1 >= x0 ? 1 : -1;
  const sz = z1 >= z0 ? 1 : -1;
  const len = Math.abs(x1 - x0);
  const px = [x0, x1, x1, x0];
  const pz = [z0, z0, z1, z1];
  const dxs = [sx, 0, -sx, 0];
  const dzs = [0, sz, 0, -sz];
  const at = (a: number[], i: number) => a[i % 4]!;
  const cycle = len - 2 * bend + 2 * halfArc;

  const u = p * 4;
  const k = Math.min(3, Math.floor(u));
  const f = u - k;
  const w = bend / len;

  if (f >= w && f <= 1 - w) {
    const dx = at(dxs, k);
    const dz = at(dzs, k);
    return {
      x: at(px, k) + dx * f * len,
      z: at(pz, k) + dz * f * len,
      yaw: Math.atan2(dx, dz),
      distance: k * cycle + halfArc + (f * len - bend),
    };
  }

  const c = f < w ? k : k + 1;
  const t = f < w ? (f + w) / (2 * w) : (f - (1 - w)) / (2 * w);
  const cx = at(px, c);
  const cz = at(pz, c);
  const inX = at(dxs, c + 3);
  const inZ = at(dzs, c + 3);
  const outX = at(dxs, c);
  const outZ = at(dzs, c);
  const ax = cx - inX * bend;
  const az = cz - inZ * bend;
  const bx = cx + outX * bend;
  const bz = cz + outZ * bend;
  const m = 1 - t;
  const tx = m * inX + t * outX;
  const tz = m * inZ + t * outZ;
  return {
    x: m * m * ax + 2 * m * t * cx + t * t * bx,
    z: m * m * az + 2 * m * t * cz + t * t * bz,
    yaw: Math.atan2(tx, tz),
    distance: c * cycle - halfArc + arcLength(t),
  };
}
