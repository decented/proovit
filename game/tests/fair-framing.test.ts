import { describe, expect, it } from 'vitest';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { fairView, serviceViewX, serviceWidth } from '../src/worlds/valley/power/fair-framing';

type Vec3 = readonly [number, number, number];
type Focus = readonly [number, number, number, number];
interface Shot {
  readonly focus: Focus;
  readonly pitch: number;
}
interface Px {
  x: number;
  y: number;
}
interface Probe {
  name: string;
  p: Vec3;
}

const SCREEN_H = 844;
const AIM_Y = 0.36;
const WIDTHS = [320, 390] as const;
const AVAILABLE = [325, 375, 425] as const;

// ---------------------------------------------------------------------------
// Independent camera model: the distance formula from the brief, then a real
// Three.js perspective camera whose focal length in pixels is max(W,H)*.89.
// ---------------------------------------------------------------------------
function focalPx(width: number): number {
  return Math.max(width, SCREEN_H) * 0.89;
}

function cameraDistance(shot: Shot, width: number, avail: number): number {
  const [, , w, d] = shot.focus;
  const fit = Math.max(w / (width - 22), (d * Math.sin(shot.pitch) + 2) / avail);
  return fit * focalPx(width) + d * 0.5 * Math.cos(shot.pitch) + 0.37;
}

function makeProjector(shot: Shot, width: number, avail: number): (p: Vec3) => Px {
  const [aimX, aimZ] = shot.focus;
  const dist = cameraDistance(shot, width, avail);
  const camera = new PerspectiveCamera(
    MathUtils.radToDeg(2 * Math.atan(avail / 2 / focalPx(width))),
    width / avail,
    0.1,
    500,
  );
  camera.position.set(aimX, AIM_Y + dist * Math.sin(shot.pitch), aimZ + dist * Math.cos(shot.pitch));
  camera.lookAt(aimX, AIM_Y, aimZ);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  const v = new Vector3();
  return ([x, y, z]: Vec3): Px => {
    v.set(x, y, z).project(camera);
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * avail };
  };
}

// ---------------------------------------------------------------------------
// Fair scene geometry (from the brief)
// ---------------------------------------------------------------------------
function boxCorners(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Vec3[] {
  const out: Vec3[] = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) out.push([x, y, z]);
  return out;
}

function cylinderPoints(cx: number, cz: number, radius: number, height: number): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    for (const y of [0, height]) out.push([cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius]);
  }
  return out;
}

const WHEEL_BOX = { x0: 0.57, x1: 4.53, y0: 0, y1: 4.04, z0: -0.9, z1: -0.04 };

const fairPoints: Vec3[] = [
  ...boxCorners(-4.14, -2.86, 0, 2.9, 0.03, 0.98), // interactive tower
  ...boxCorners(WHEEL_BOX.x0, WHEEL_BOX.x1, WHEEL_BOX.y0, WHEEL_BOX.y1, WHEEL_BOX.z0, WHEEL_BOX.z1), // wheel extremities
  ...cylinderPoints(-1.1, -1.4, 1.23, 1.47), // pool
  ...boxCorners(-3, 3, 0, 1.62, 1.65, 2.85), // path
];

function fairBorders(shot: Shot, width: number, avail: number) {
  const project = makeProjector(shot, width, avail);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of fairPoints) {
    const s = project(p);
    minX = Math.min(minX, s.x);
    maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y);
    maxY = Math.max(maxY, s.y);
  }
  return { left: minX, right: width - maxX, top: minY, bottom: avail - maxY };
}

const fairShot: Shot = { focus: fairView.focus, pitch: fairView.pitch };

describe('fair framing', () => {
  it('uses a warm angled pitch between 0.42 and 0.53 rad', () => {
    expect(fairView.pitch).toBeGreaterThanOrEqual(0.42);
    expect(fairView.pitch).toBeLessThanOrEqual(0.53);
  });

  it('keeps every play object at least 7px inside all four edges at 320 and 390', () => {
    for (const width of WIDTHS) {
      for (const avail of AVAILABLE) {
        const b = fairBorders(fairShot, width, avail);
        expect(b.left).toBeGreaterThanOrEqual(7);
        expect(b.right).toBeGreaterThanOrEqual(7);
        expect(b.top).toBeGreaterThanOrEqual(7);
        expect(b.bottom).toBeGreaterThanOrEqual(7);
      }
    }
  });

  it('is width-limited and fills the screen: side borders stay close to the 7px floor', () => {
    for (const width of WIDTHS) {
      for (const avail of AVAILABLE) {
        const b = fairBorders(fairShot, width, avail);
        expect(Math.min(b.left, b.right)).toBeLessThanOrEqual(13);
        // roughly centred horizontally
        expect(Math.abs(b.left - b.right)).toBeLessThan(3);
      }
    }
  });

});

function smoothstep(t: number, start: number, end: number): number {
  const s = Math.min(1, Math.max(0, (t - start) / (end - start)));
  return s * s * (3 - 2 * s);
}
function lerp(a: number, b: number, r: number): number {
  return a + (b - a) * r;
}

function rideShot(t: number, viewX: (x: number) => number, width: number) {
  const trolleyX = 4.12 - 5.47 * smoothstep(t, 0.25, 3.28);
  const r = smoothstep(Math.min(t, 4.3 - t), 0, 0.946);
  const w = lerp(10.35, width, r);
  const shot: Shot = {
    focus: [lerp(0, viewX(trolleyX), r), lerp(0.75, 0.38, r), w, (12.3 * w) / 10.35],
    pitch: 0.83 - 0.26 * r,
  };
  return { trolleyX, r, shot };
}

function serviceProbes(trolleyX: number): Probe[] {
  return [
    { name: 'outer hour card', p: [-4.975, 0.52, 4.67] },
    { name: 'outer hour card', p: [4.975, 0.52, 4.67] },
    { name: 'hour 4 card', p: [-3.2, 0.6, 6.43] },
    { name: 'hour 4 card', p: [3.2, 0.6, 6.43] },
    { name: 'bank', p: [4.96, 1.9, -3.62] },
    { name: 'trolley', p: [trolleyX - 1, 1.34, -0.14] },
    { name: 'trolley', p: [trolleyX + 1, 1.34, -0.14] },
  ];
}

const sampleTimes: number[] = [0.25, 0.946, 3.28, 3.354, 4.3];
for (let i = 0; i <= 430; i++) sampleTimes.push(i * 0.01);

function serviceClearance(viewX: (x: number) => number, width: number, w: number, avail: number) {
  let horizontal = Infinity;
  let vertical = Infinity;
  let worst = '';
  for (const t of sampleTimes) {
    const { trolleyX, shot } = rideShot(t, viewX, width);
    const project = makeProjector(shot, w, avail);
    for (const probe of serviceProbes(trolleyX)) {
      const s = project(probe.p);
      const h = Math.min(s.x, w - s.x);
      if (h < horizontal) {
        horizontal = h;
        worst = probe.name;
      }
      vertical = Math.min(vertical, Math.min(s.y, avail - s.y));
    }
  }
  return { horizontal, vertical, worst };
}

const oldViewX = (x: number): number => x * 0.14;
const OLD_WIDTH = 8.1;

describe('service trolley framing', () => {
  it('is a narrower, partial follow (not the old 8.1 width or 0.14 follow)', () => {
    expect(serviceWidth).toBeLessThanOrEqual(10.35 * 0.95);
    expect(serviceWidth).toBeGreaterThan(OLD_WIDTH);
    expect(serviceViewX(0)).toBeCloseTo(0, 9);
    expect(serviceViewX(4)).toBeGreaterThan(serviceViewX(2));
    expect(serviceViewX(2)).toBeGreaterThan(0);
    expect(serviceViewX(4) / 4).toBeLessThan(0.14);
    // the follow is still perceptible when the ride is fully blended
    expect(serviceViewX(3.3867)).toBeGreaterThan(0.15);
  });

  it('keeps cards, hour 4, bank and trolley >=5px inside at every phase, 320 and 390', () => {
    for (const width of WIDTHS) {
      for (const avail of AVAILABLE) {
        const c = serviceClearance(serviceViewX, serviceWidth, width, avail);
        expect(c.horizontal).toBeGreaterThanOrEqual(5);
        expect(c.vertical).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it('actually changes the camera: pitch, aim and apparent card spread', () => {
    const start = rideShot(0, serviceViewX, serviceWidth).shot;
    const mid = rideShot(2, serviceViewX, serviceWidth).shot;
    expect(start.pitch - mid.pitch).toBeGreaterThan(0.25);
    expect(mid.focus[1]).toBeCloseTo(0.38, 9);

    const spread = (shot: Shot): number => {
      const project = makeProjector(shot, 320, 425);
      return project([4.975, 0.52, 4.67]).x - project([-4.975, 0.52, 4.67]).x;
    };
    expect(spread(mid) / spread(start)).toBeGreaterThanOrEqual(1.05);
  });

  it('catches the previous bad values (width 8.1, follow 0.14) clipping outer cards', () => {
    for (const width of WIDTHS) {
      for (const avail of AVAILABLE) {
        const c = serviceClearance(oldViewX, OLD_WIDTH, width, avail);
        expect(c.worst).toBe('outer hour card');
        expect(c.horizontal).toBeLessThan(0);
      }
    }
  });

});
