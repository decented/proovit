import * as T from 'three';
import { box, cylinder } from '../../countryside/scenery';
import type { Action, Outcome, PlaceContext } from '../contract';

interface Meadow {
  beds: number[][];
  target: number;
  rounds: number;
  colour: number;
  side: number;
  free: boolean;
}
const shades = ['#ffcd36', '#ff7467', '#b395ff', '#fff7de'];
const names = ['gold', 'coral', 'violet', 'white'];
const sides = ['glasshouse', 'fair'];
export function meadow(value: unknown): Meadow {
  const raw = (value ?? {}) as Partial<Meadow>;
  const valid = (v: unknown, max: number): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
  const beds = [0, 1].map((i) => {
    const bed = raw.beds?.[i];
    return Array.isArray(bed) ? bed.filter((n) => valid(n, 3)).slice(0, 6) : [];
  });
  return {
    beds,
    target: valid(raw.target, 6) && raw.target >= 2 ? raw.target : 2,
    rounds: valid(raw.rounds, 1e6) ? raw.rounds : 0,
    colour: valid(raw.colour, 3) ? raw.colour : 0,
    side: raw.side === 1 ? 1 : 0,
    free: raw.free === true,
  };
}

function ball(parent: T.Group, colour: string, x: number, y: number, z: number, r: number) {
  const obj = new T.Mesh(new T.SphereGeometry(r, 12, 8), new T.MeshStandardMaterial({ color: colour }));
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
export function apiary(scene: T.Group, m: Meadow, ready: boolean, busy: boolean, from: number | null) {
  const beds = m.beds.map((bed, side) => {
    const bedRoot = new T.Group();
    bedRoot.position.set(side ? 7 : -7, 0, 7);
    scene.add(bedRoot);
    box(bedRoot, '#9e6036', 0, 0.29, 0, 5.1, 0.54, 1.23);
    box(bedRoot, '#574432', 0, 0.56, 0, 4.95, 0.05, 1.06);
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.8;
      cylinder(bedRoot, '#be8961', x, 0.6, 0, 0.3, 0.3, 0.08);
      const blossom = bed[i];
      if (blossom === undefined) continue;
      cylinder(bedRoot, '#377741', x, 0.91, 0, 0.065, 0.065, 0.62);
      for (let j = 0; j < 5; j++) {
        const a = j * Math.PI * 0.4;
        ball(bedRoot, shades[blossom]!, x + 0.22 * Math.cos(a), 1.24, 0.22 * Math.sin(a), 0.16);
      }
      ball(bedRoot, '#834322', x, 1.35, 0, 0.15);
    }
    return bedRoot;
  });
  const bee = new T.Group();
  scene.add(bee);
  ball(bee, '#362d34', 0, 0, 0, 0.56).scale.set(1.4, 0.88, 1);
  for (const x of [-0.38, 0.1]) ball(bee, '#ffc22d', x, 0, 0, 0.57).scale.set(0.52, 0.9, 1);
  ball(bee, '#ffbf32', 0.61, 0, 0.17, 0.47);
  const wings = [-1, 1].map((s) => {
    ball(bee, '#342b33', 0.65 + 0.2 * s, 0.13, 0.55, 0.104);
    const wing = ball(bee, '#e6fdff', -0.18, 0.5, 0.33 * s, 0.48);
    wing.scale.set(0.84, 0.28, 1.27);
    return wing;
  });
  const x = busy || m.beds.some((b) => b.length) ? (m.side ? 7 : -7) : -6;
  const z = busy || m.beds.some((b) => b.length) ? 6.6 : 2.3;
  const move = (t: number) => {
    const u = from === null ? 1 : Math.min(1, t / 1.65);
    bee.position.set(
      T.MathUtils.lerp(from ?? x, x, u) + Math.sin(t * 1.5) * 0.91,
      2.35 + 0.22 * Math.cos(t * 3) + Math.sin(u * Math.PI) * 1.6,
      z + Math.sin(t) * 0.41,
    );
    bee.rotation.y = (from !== null && from > x && u < 1) || (u === 1 && Math.cos(t * 1.5) < 0) ? Math.PI : 0;
    wings.forEach((w, i) => (w.rotation.x = (i ? 1 : -1) * (0.6 + 0.45 * Math.sin(t * 16))));
  };
  move(from === null ? 0 : 1.7);
  const hive = new T.Group();
  scene.add(hive);
  hive.position.set(-3.65, 0, 6.7);
  for (let i = 0; i < 4; i++)
    cylinder(
      hive,
      ready ? '#f4b93c' : '#ae8460',
      0,
      0.28 + i * 0.36,
      0,
      0.79 - i * 0.105,
      0.87 - i * 0.1,
      0.36,
    );
  ball(hive, '#4b322e', 0, 0.57, 0.71, 0.23);
  return { bee, beds, hive, move };
}

export function planting(
  m: Meadow,
  site: ReturnType<typeof apiary>,
  challenge: PlaceContext['challenge'],
  update: (next: Meadow, message: string, outcome?: Outcome) => void,
) {
  const actions: Action[] = [],
    tools: Action[] = [];
  const [a, b] = m.beds.map((bed) => bed.length) as [number, number];
  const prompt = m.free
    ? 'Choose a colour at the hive. Tap either bed to plant.'
    : 'Bumble needs ' + m.target * 2 + ' flowers shared equally. Tap a bed to plant.';
  site.beds.forEach((object, side) => {
    const bed = m.beds[side]!;
    const set = (flowers: number[]) =>
      update({ ...m, side, beds: m.beds.map((b, i) => (i === side ? flowers : b)) }, '');
    actions.push({
      id: 'bed-' + side,
      object,
      pin: true,
      pinBelow: true,
      label: (side ? 'Fair' : 'Glasshouse') + ' · ' + bed.length,
      instant: true,
      run: () => {
        if (bed.length < 6) set([...bed, m.colour]);
        else update(m, 'Six flowers fit here. Lift one to make space.');
      },
    });
    tools.push({
      id: 'lift-' + side,
      label: 'Lift ' + sides[side] + ' flower',
      disabled: !bed.length,
      run: () => set(bed.slice(0, -1)),
    });
  });
  actions.push({
    id: 'colour',
    object: site.hive,
    instant: true,
    label: 'Change ' + names[m.colour] + ' flowers',
    run: () => update({ ...m, colour: (m.colour + 1) % 4 }, ''),
  });
  if (!m.free)
    tools.push({
      id: 'check-beds',
      label: 'Call Bumble',
      run: () => {
        if (a !== m.target || b !== m.target) {
          const diff = m.target * 2 - a - b;
          update(
            m,
            diff === 0
              ? 'The total fits. Move one from the fuller bed to the other.'
              : diff > 0
                ? 'Still need ' + diff + ' more.'
                : 'Lift ' + -diff + ' extra.',
            { skill: 'sharing', result: 'miss' },
          );
        } else
          update(
            { ...m, free: true, rounds: m.rounds + 1 },
            'Bumble can visit both beds! Now grow your own colours.',
            { skill: 'sharing', result: 'success', jobs: 1, gifts: 1 },
          );
      },
    });
  else
    tools.push({
      id: 'bee-order',
      label: 'Another bee family',
      run: () => {
        const n = Math.min(6, challenge('sharing').level + 1 + (m.rounds % 3));
        update({ ...m, target: n === m.target ? (n === 6 ? 4 : n + 1) : n, free: false }, '');
      },
    });
  return {
    actions,
    tools,
    prompt:
      prompt +
      ' ' +
      a +
      ' + ' +
      b +
      ' = ' +
      (a + b) +
      '. Planting ' +
      names[m.colour] +
      '. ' +
      (!m.free && challenge('sharing').help ? 'Try one on each side in turn.' : ''),
  };
}
