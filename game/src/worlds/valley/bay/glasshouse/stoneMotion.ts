type V3 = { x: number; y: number; z: number };

const DIST = 0.72;
const CART = 0.32;
const SLOT = 0.17;
// Clear the tallest adjacent stone and the limit board before crossing the deck.
const LIFT = 0.85;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const ease = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const mix = (a: number, b: number, t: number): number => a * (1 - t) + b * t;

export function stoneMotion(
  p: number,
  index: number,
  start: V3,
  end: V3,
): { x: number; y: number; z: number; travel: number } {
  const t = Number.isNaN(p) ? 0 : clamp(p, 0, 1);
  const travel = DIST * ease(t / CART);
  if (t >= 1) return { x: end.x, y: end.y, z: end.z, travel };

  const i = clamp(Number.isFinite(index) ? Math.trunc(index) : 0, 0, 3);
  const u = clamp((t - CART - SLOT * i) / SLOT, 0, 1);
  if (u <= 0) return { x: start.x, y: start.y, z: start.z - travel, travel };

  const my = start.y;
  const mz = start.z - DIST;
  const peak = Math.max(my, end.y) + LIFT;
  const h = ease((u - 0.3) / 0.45);
  const y =
    u < 0.75 ? mix(my, peak, ease(u / 0.3)) : mix(peak, end.y, ease((u - 0.75) / 0.25));

  return { x: mix(start.x, end.x, h), y, z: mix(mz, end.z, h), travel };
}
