import * as T from 'three';
import { expect, it } from 'vitest';
import { apiary, meadow } from '../src/worlds/valley/power/meadow';
import { gridState } from '../src/worlds/valley/power/grid';
import { plant } from '../src/worlds/valley/power/plant';
import { disposeScene } from '../src/worlds/valley/stage';

const fps = 60;

function gap(a: T.Box3, b: T.Box3) {
  return Math.hypot(
    Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x),
    Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y),
    Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z),
  );
}

function scan(m: ReturnType<typeof meadow>, busy: boolean, from: number | null, duration: number) {
  const { scene, loads } = plant(gridState(undefined));
  const previous = new T.Group();
  const origin =
    from === null ? null : apiary(previous, { ...m, side: from > 0 ? 1 : 0 }, true, busy, null).bee;
  const site = apiary(
    scene,
    m,
    true,
    busy,
    origin ? { position: origin.position.clone(), yaw: origin.rotation.y } : null,
  );
  disposeScene(previous);
  const head = site.bee.getObjectByName('Bumble head')!;
  const flowers: T.Object3D[] = [];
  for (const bed of site.beds)
    bed.traverse((o) => {
      if (o.name === 'Bumble blossom centre') flowers.push(o);
    });
  const solids = [
    ...loads,
    site.hive,
    // The boundary posts and rails behind the two beds are part of the
    // actual wider park scene, rather than the apiary's local geometry.
    ...scene.children.filter((o) => o.position.z === 7.75),
    ...site.beds.flatMap((bed) => bed.children.slice(0, 2)),
  ].map((o) => new T.Box3().setFromObject(o));
  const before = site.bee.position.clone();
  const startHead = head.getWorldPosition(new T.Vector3());
  const contact = flowers.map(() => 0);
  const contactRuns = flowers.map(() => [] as number[]);
  const lastContact = flowers.map(() => -2);
  const headPosition = new T.Vector3(),
    flowerPosition = new T.Vector3();
  const beeBounds = new T.Box3();
  const partBounds = new T.Box3();
  let last = before.clone(),
    lastYaw = site.bee.rotation.y;
  let maxStep = 0,
    maxTurn = 0,
    minGap = Infinity,
    minHeadGap = Infinity,
    minBodyGap = Infinity;
  let minY = Infinity,
    maxY = -Infinity,
    yawMin = Infinity,
    yawMax = -Infinity;
  const samples: T.Vector3[] = [];
  try {
    for (let i = 0; i <= duration * fps; i++) {
      site.move(i / fps);
      const position = site.bee.position;
      const yaw = site.bee.rotation.y;
      const turn = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw));
      maxStep = Math.max(maxStep, position.distanceTo(last));
      maxTurn = Math.max(maxTurn, Math.abs(turn));
      yawMin = Math.min(yawMin, yaw);
      yawMax = Math.max(yawMax, yaw);
      minY = Math.min(minY, position.y);
      maxY = Math.max(maxY, position.y);
      last.copy(position);
      lastYaw = yaw;
      beeBounds.setFromObject(site.bee);
      for (const solid of solids) minGap = Math.min(minGap, gap(beeBounds, solid));
      head.getWorldPosition(headPosition);
      flowers.forEach((flower, j) => {
        flower.getWorldPosition(flowerPosition);
        // The head is a 0.47-radius sphere and the flower centre is 0.15.
        // Tangency on the top of the bloom is a real contact, not a collision.
        const distance = headPosition.distanceTo(flowerPosition) - 0.62;
        minHeadGap = Math.min(minHeadGap, distance);
        if (distance < 0.004) {
          contact[j]!++;
          const runs = contactRuns[j]!;
          if (lastContact[j] === i - 1) runs[runs.length - 1]!++;
          else runs.push(1);
          lastContact[j] = i;
          for (const part of site.bee.children) {
            if (part !== head) {
              minBodyGap = Math.min(minBodyGap, partBounds.setFromObject(part).min.y - (flowerPosition.y + 0.15));
            }
          }
        }
      });
      samples.push(position.clone());
    }
    expect(samples[0]!.distanceTo(before)).toBeLessThan(0.0001);
    expect(maxStep, 'world units travelled in a single 60 Hz step').toBeLessThan(0.13);
    expect(maxTurn, 'radians turned in a single 60 Hz step').toBeLessThan(0.1);
    expect(minGap, 'clearance between bee bounds and fixed solids').toBeGreaterThan(0.05);
    expect(minHeadGap, 'closest approach to any blossom centre').toBeGreaterThanOrEqual(-0.00001);
    expect(minBodyGap, 'abdomen and wings stay above blossom tops during contact').toBeGreaterThan(0.02);
    return { startHead, samples, contact, contactRuns, minY, maxY, yawMin, yawMax };
  } finally {
    disposeScene(scene);
  }
}

it('hovers and turns continuously in open space when there are no flowers, without a fictitious dip', () => {
  const wander = scan(meadow(undefined), false, null, 12);
  expect(wander.minY).toBeGreaterThan(2.8);
  expect(wander.yawMax - wander.yawMin).toBeGreaterThan(0.9);
  const emptyBed = scan(meadow({ side: 1 }), true, null, 12);
  expect(emptyBed.minY).toBeGreaterThan(2.8);
  expect(emptyBed.contact).toEqual([]);
});

it.each([-7, 7])('starts over the old bed and arcs safely to the other from %i', (from) => {
  const side = from < 0 ? 1 : 0;
  const result = scan(
    meadow({
      side,
      beds: [
        [0, 1],
        [2, 3],
      ],
    }),
    true,
    from,
    15,
  );
  const start = result.samples[0]!;
  const settled = result.samples[3.4 * fps]!;
  expect(result.startHead.x).toBeCloseTo(from - 2);
  expect(Math.sign(settled.x - start.x)).toBe(-Math.sign(from));
  expect(Math.abs(settled.x - start.x)).toBeCloseTo(14);
  expect(result.maxY).toBeGreaterThan(4.4);
  expect(result.samples[100]!.z).toBeGreaterThan(start.z + 0.7);
  const [own, other] = side
    ? [result.contact.slice(2), result.contact.slice(0, 2)]
    : [result.contact.slice(0, 2), result.contact.slice(2)];
  expect(own.every((frames) => frames >= 35)).toBe(true);
  expect(other).toEqual([0, 0]);
});

it('pauses to contact each actual blossom before turning and moving to the next', () => {
  const result = scan(meadow({ beds: [[1, 2, 3], [0]], side: 0 }), true, null, 17);
  expect(result.contact.slice(0, 3).every((frames) => frames >= 35)).toBe(true);
  expect(result.contact[3]).toBe(0);
  expect(result.minY).toBeCloseTo(1.97);
  expect(result.yawMax - result.yawMin).toBeGreaterThan(3);
});

it('varies contact duration and rebuilds the deterministic pose at an arbitrary elapsed time', () => {
  const m = meadow({ beds: [[0], []] });
  const result = scan(m, true, null, 34);
  const runs = result.contactRuns[0]!;
  expect(runs.length).toBeGreaterThanOrEqual(5);
  expect(Math.max(...runs) - Math.min(...runs)).toBeGreaterThan(12);
  const a = new T.Group(), b = new T.Group();
  try {
    const first = apiary(a, m, true, true, null);
    const rebuilt = apiary(b, m, true, true, null);
    for (const t of [0, 1.4, 3.9, 10, 21.23]) first.move(t);
    rebuilt.move(21.23);
    expect(rebuilt.bee.position.distanceTo(first.bee.position)).toBeLessThan(1e-8);
    expect(rebuilt.bee.rotation.y).toBeCloseTo(first.bee.rotation.y, 6);
  } finally {
    disposeScene(a);
    disposeScene(b);
  }
});

it('constructs a safe static reduced-motion pose without advancing the animation clock', () => {
  const scene = new T.Group();
  const site = apiary(scene, meadow({ side: 1, beds: [[], [0]] }), true, true, null);
  try {
    const initial = site.bee.position.clone();
    const yaw = site.bee.rotation.y;
    expect(initial.y).toBeCloseTo(2.85);
    expect(site.bee.getObjectByName('Bumble head')!.getWorldPosition(new T.Vector3()).x).toBeCloseTo(5);
    site.move(0);
    expect(site.bee.position).toEqual(initial);
    expect(site.bee.rotation.y).toBe(yaw);
  } finally {
    disposeScene(scene);
  }
});

it('keeps the last rendered position when the player taps again halfway across', async () => {
  const { createPower } = await import('../src/worlds/valley/power');
  const render = createPower({
    saved: { town: { flowers: 1, deliveries: 1 }, meadow: { beds: [[0], [1]] } },
    gifts: {},
    reduced: false,
    redraw() {},
    change() {},
    challenge: () => ({ level: 1, help: false }),
  });
  let frame = render();
  function tap(id: string) {
    const bee = frame.scene.getObjectByName('Bumble')!;
    const position = bee.position.clone(),
      yaw = bee.rotation.y;
    const action = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id)!;
    action.run();
    disposeScene(frame.scene);
    frame = render();
    const moved = frame.scene.getObjectByName('Bumble')!;
    expect(moved.position.distanceTo(position)).toBeLessThan(1e-6);
    expect(moved.rotation.y).toBeCloseTo(yaw, 6);
  }
  tap('hive');
  tap('bed-1');
  frame.animate!(1.65);
  tap('colour');
  frame.animate!(0.1);
  tap('bed-0');
  frame.animate!(4);
  expect(frame.scene.getObjectByName('Bumble')!.position.x).toBeLessThan(-6);
  disposeScene(frame.scene);
});

it('switches between the two live meadow views and the sharing overview without planting or awarding credit', async () => {
  const { createPower } = await import('../src/worlds/valley/power');
  const changes: unknown[] = [];
  const render = createPower({
    saved: { town: { flowers: 1, deliveries: 1 }, meadow: { beds: [[0, 2], [1, 3]] } },
    gifts: {},
    reduced: false,
    redraw() {},
    change(data, outcome) {
      expect(outcome).toBeUndefined();
      changes.push(structuredClone(data));
    },
    challenge: () => ({ level: 1, help: false }),
  });
  let frame = render();
  function tap(id: string) {
    const action = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
    expect(action, id).toBeDefined();
    action!.run();
    disposeScene(frame.scene);
    frame = render();
  }
  try {
    tap('hive');
    expect(frame.focus).toEqual([0, 5.5, 21, 10]);
    expect(frame.actions.filter((a) => a.pin).map((a) => a.id)).toEqual(['bed-0', 'bed-1']);
    tap('watch-bee');
    expect(frame.workCamera).toBe(true);
    expect(frame.focus![0]).toBeLessThan(-6);
    expect(frame.actions.filter((a) => a.pin).map((a) => a.id)).toEqual(['bed-0']);
    const departure = frame.scene.getObjectByName('Bumble')!.position.clone();
    tap('watch-other-bed');
    expect(frame.scene.getObjectByName('Bumble')!.position.distanceTo(departure)).toBeLessThan(1e-8);
    expect(frame.focus![0]).toBeGreaterThan(6);
    frame.animate!(4);
    expect(frame.scene.getObjectByName('Bumble')!.position.x).toBeGreaterThan(4);
    tap('watch-other-bed');
    frame.animate!(4);
    expect(frame.scene.getObjectByName('Bumble')!.position.x).toBeLessThan(-6);
    tap('both-beds');
    expect(frame.workCamera).toBe(false);
    expect(frame.focus).toEqual([0, 5.5, 21, 10]);
    expect(frame.actions.filter((a) => a.pin).map((a) => a.id)).toEqual(['bed-0', 'bed-1']);
    expect(changes).toHaveLength(2);
    for (const data of changes) expect(data).toMatchObject({ meadow: { beds: [[0, 2], [1, 3]] } });
    tap('back-grid');
    tap('hive');
    expect(frame.focus).toEqual([0, 5.5, 21, 10]);
  } finally {
    disposeScene(frame.scene);
  }
});
