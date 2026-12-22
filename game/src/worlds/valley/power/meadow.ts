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
  guided?: true;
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
    ...(raw.guided === true ? { guided: true } : {}),
  };
}

function ball(parent: T.Group, colour: string, x: number, y: number, z: number, r: number) {
  const obj = new T.Mesh(new T.SphereGeometry(r, 12, 8), new T.MeshStandardMaterial({ color: colour }));
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
const flowerRadius = 0.15;
const headRadius = 0.47;
const hoverHeight = 2.85;
// The bee's head points along local +X. Facing into the flower row leaves
// the abdomen and wings behind the bloom rather than above its neighbours.
const flowerYaw = 0.44;
const ease = (u: number) => T.MathUtils.smoothstep(u, 0, 1);
const arch = (u: number) => Math.sin(Math.PI * u) ** 2;

export type Departure = { position: T.Vector3; yaw: number };
export function apiary(scene: T.Group, m: Meadow, ready: boolean, busy: boolean, from: Departure | null) {
  const centres: T.Mesh[][] = [[], []];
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
      const centre = ball(bedRoot, '#834322', x, 1.35, 0, flowerRadius);
      centre.name = 'Bumble blossom centre';
      centres[side]!.push(centre);
    }
    return bedRoot;
  });
  const bee = new T.Group();
  bee.name = 'Bumble';
  scene.add(bee);
  // Hold the abdomen a little above the head so neighbouring blooms stay
  // clear when the head dips to drink.
  ball(bee, '#362d34', 0, 0.08, 0, 0.56).scale.set(1.4, 0.88, 1);
  for (const x of [-0.38, 0.1]) ball(bee, '#ffc22d', x, 0.08, 0, 0.57).scale.set(0.52, 0.9, 1);
  const head = ball(bee, '#ffbf32', 0.61, 0, 0.17, headRadius);
  head.name = 'Bumble head';
  const wings = [-1, 1].map((s) => {
    ball(bee, '#342b33', 0.65 + 0.2 * s, 0.13, 0.55, 0.104);
    const wing = ball(bee, '#e6fdff', -0.18, 0.5, 0.33 * s, 0.48);
    wing.scale.set(0.84, 0.28, 1.27);
    return wing;
  });
  const headOffset = head.position.clone().applyAxisAngle(new T.Vector3(0, 1, 0), flowerYaw);
  function flowerPerch(side: number, i: number) {
    const bed = beds[side]!;
    const flower = centres[side]![i];
    return new T.Vector3(
      bed.position.x + (flower?.position.x ?? 0) - headOffset.x,
      hoverHeight,
      bed.position.z + (flower?.position.z ?? 0) - headOffset.z,
    );
  }
  const nearBeds = busy || from !== null || m.beds.some((b) => b.length);
  const perch = nearBeds ? flowerPerch(m.side, 0) : new T.Vector3(-6, hoverHeight, 0.3);
  const start = from?.position;
  const flightTime = start ? Math.max(0.9, (start.distanceTo(perch) * 3.4) / 14) : 0;
  const lift = start ? Math.min(1, start.distanceTo(perch) / 6) : 0;
  const flowers = centres[m.side]!;
  const perches = flowers.map((_, i) => flowerPerch(m.side, i));
  // The side and number of blooms define this motion pattern. Rebuilding the
  // same view at an elapsed time must reproduce exactly the previous pose.
  // Sixteen laps avoid a conspicuous repeated beat even for a single bloom.
  let seed = 217 + m.side * 37 + flowers.length * 19;
  const vary = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 0x100000000);
  let period = 0;
  const visits = Array.from({ length: flowers.length * 16 }, (_, visit) => {
    const index = visit % flowers.length;
    const next = (index + 1) % flowers.length;
    const hover = 0.45 + vary() * 0.52;
    const lower = hover + 0.78 + vary() * 0.18;
    const drink = lower + 0.62 + vary() * 0.58;
    const rise = drink + 0.78 + vary() * 0.18;
    const travel = rise + 1.5 + perches[index]!.distanceTo(perches[next]!) * 0.22 + vary() * 0.35;
    const begin = period;
    period += travel;
    return { index, next, begin, end: period, hover, lower, drink, rise, travel };
  });

  // The stage supplies elapsed time since this scene was shown. All phases
  // are functions of that time, so a slow frame or background tab cannot
  // accumulate errors. Eased endpoints meet at the same pose and heading.
  const move = (t: number) => {
    bee.rotation.y = flowerYaw;
    if (start && t < flightTime) {
      const u = Math.max(0, t) / flightTime;
      const heading = start.x < perch.x ? 0 : Math.PI;
      bee.position.lerpVectors(start, perch, ease(u));
      // Arc behind the meadow over the path, well clear of the hive,
      // the greenhouse roof, and the fair wheel.
      bee.position.y += Math.max(0, 4.45 - Math.max(perch.y, start.y)) * lift * arch(u);
      bee.position.z += Math.max(0, perch.z + 0.8 - start.z) * lift * arch(u);
      const facing = T.MathUtils.lerp(from!.yaw, flowerYaw, ease(u));
      const turn = ease(Math.min(u, 1 - u) / 0.24) * lift;
      bee.rotation.y = T.MathUtils.lerp(facing, heading, turn);
    } else {
      const elapsed = Math.max(0, t - (start ? flightTime : 0));
      bee.position.copy(perch);
      if (flowers.length) {
        const at = elapsed % period;
        const visit = visits.find((v) => at < v.end)!;
        const phase = at - visit.begin;
        const flower = flowers[visit.index]!;
        const contactHeight = beds[m.side]!.position.y + flower.position.y + flowerRadius + headRadius;
        bee.position.copy(perches[visit.index]!);
        if (phase < visit.hover) {
          // Hover over the chosen bloom before lowering the head to its centre.
          const u = phase / visit.hover;
          bee.position.y += 0.08 * arch(u);
          bee.rotation.y += 0.09 * Math.sin(2 * Math.PI * u) * arch(u);
        } else if (phase < visit.lower) {
          bee.position.y = T.MathUtils.lerp(hoverHeight, contactHeight, ease((phase - visit.hover) / (visit.lower - visit.hover)));
        } else if (phase < visit.drink) {
          bee.position.y = contactHeight;
        } else if (phase < visit.rise) {
          bee.position.y = T.MathUtils.lerp(contactHeight, hoverHeight, ease((phase - visit.drink) / (visit.rise - visit.drink)));
        } else {
          const u = (phase - visit.rise) / (visit.travel - visit.rise);
          if (flowers.length > 1) {
            const next = perches[visit.next]!;
            const heading = bee.position.x < next.x ? 0 : Math.PI;
            bee.position.lerp(next, ease(u));
            bee.position.y += 0.22 * arch(u);
            bee.position.z += 0.18 * arch(u);
            bee.rotation.y = T.MathUtils.lerp(flowerYaw, heading, arch(u));
          } else {
            // A solitary bloom merits a rest and a look around before the
            // next sip, rather than a pretend journey to an empty flowerpot.
            bee.position.z += 0.2 * arch(u);
            bee.position.y += 0.12 * arch(u);
            bee.rotation.y += 0.24 * Math.sin(2 * Math.PI * u) * arch(u);
          }
        }
      } else {
        // No bloom to land on. Look around above the soil (or the open
        // approach to the greenhouse) without pretending to collect nectar.
        const u = elapsed * 0.7;
        bee.position.x += 0.36 * (1 - Math.cos(u));
        bee.position.y += 0.08 * (1 - Math.cos(u * 2));
        bee.position.z += 0.18 * (1 - Math.cos(u));
        bee.rotation.y += 0.5 * Math.sin(u);
      }
    }
    wings.forEach((w, i) => (w.rotation.x = (i ? 1 : -1) * (0.6 + 0.45 * Math.sin(t * 16))));
  };
  move(0);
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
            { ...m, guided: true },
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
            { skill: 'sharing', result: m.guided ? 'supported' : 'success', jobs: 1, gifts: 1 },
          );
      },
    });
  else
    tools.push({
      id: 'bee-order',
      label: 'Another bee family',
      run: () => {
        const n = Math.min(6, challenge('sharing').level + 1 + (m.rounds % 3));
        update(
          {
            ...m,
            target: n === m.target ? (n === 6 ? 4 : n + 1) : n,
            free: false,
            guided: challenge('sharing').help ? true : undefined,
          },
          '',
        );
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
      (!m.free && m.guided && challenge('sharing').help ? 'Try one on each side in turn.' : ''),
  };
}
