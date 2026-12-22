import * as T from 'three';
import type { Action, PlaceFrame } from '../../contract';
import { group, box, cylinder, red, navy, wood, darkWood, cream, teal, brass } from '../scenery';
import type { Brief, Bench, Plan } from './types';
import { deckLine, metres, meadow as orchard, plaque, seedPot, type Point } from './measure-art';
import { neighbour } from '../../village/market-art';

function yardSurface(clearX: number, clearZ: number) {
  const scene = new T.Group();
  box(scene, '#93bf77', 0, -0.18, 0, 90, 0.3, 90);
  orchard(scene, (x, z) => Math.abs(x) < clearX + 0.8 && Math.abs(z) < clearZ + 0.8);
  return scene;
}
function station(id: string, goal: string, width: number, depth: number): PlaceFrame & { tools: Action[] } {
  return {
    scene: yardSurface(width / 2, depth / 2), actions: [], tools: [],
    focus: [0, 0, width, depth], message: goal, job: id,
  };
}
function command(id: string, label: string, run: () => void, object?: T.Group): Action {
  return { id, label, object, instant: true, run };
}
function sceneCommand(id: string, label: string, object: T.Group, run: () => void, pin = false): Action {
  return { ...command(id, label, run, object), pin, pinHeight: 0.5 };
}
function free(frame: PlaceFrame, b: Bench, a: string, c: string) {
  frame.tools = [command('use-1', a, () => b.play(1)), command('use-2', c, () => b.play(2))];
}
function arrow(p: T.Group, x: number, z: number, colour: string, plus: boolean) {
  const marker = group(p, x, 0.035, z);
  box(marker, wood, 0, 0.10, 0, 0.62, 0.20, 0.62);
  box(marker, colour, 0, 0.22, 0, 0.52, 0.10, 0.52);
  box(marker, cream, 0, 0.28, 0, 0.27, 0.026, 0.055);
  if (plus) box(marker, cream, 0, 0.28, 0, 0.055, 0.026, 0.27);
  return marker;
}
function seedBed(p: T.Group, x: number, z: number, unit: number, blossom: string, entry?: Point) {
  const bed = group(p, x, 0, z);
  box(bed, '#99724c', 0, 0.05, 0, unit - 0.04, 0.10, unit - 0.04);
  box(bed, '#77583d', 0, 0.10, 0, unit - 0.14, 0.04, unit - 0.14);
  for (const side of [-1, 1]) {
    if (entry?.[0] !== side) box(bed, '#c19762', side * (unit / 2 - 0.045), 0.12, 0, 0.065, 0.14, unit - 0.04);
    if (entry?.[1] !== side) box(bed, '#c19762', 0, 0.12, side * (unit / 2 - 0.045), unit - 0.04, 0.14, 0.065);
    if (!entry) seedPot(bed, side * unit * 0.17, side * unit * 0.15, 0.12, blossom).scale.setScalar(unit * 0.7);
  }
  if (entry) {
    // Keep the metre-square bed, but leave the gate-side lane clear for
    // the cart. New seedlings can be dropped into the two empty pockets.
    const alongX = entry[0] !== 0;
    box(bed, '#d7c399', entry[0] * 0.08, 0.129, entry[1] * 0.08, alongX ? 0.66 : 0.61, 0.026, alongX ? 0.61 : 0.66);
    for (const side of [-1, 1]) cylinder(bed, '#624c37', -entry[1] * side * 0.32 - entry[0] * 0.24, 0.15, entry[0] * side * 0.32 - entry[1] * 0.24, 0.105, 0.04);
  }
}
function step(frame: PlaceFrame, b: Bench, key: string, label: string, min: number, max: number, by = 1) {
  const n = b.plan[key]!;
  for (const side of [-1, 1]) {
    const next = n + side * by;
    frame.tools!.push({
      ...command(key + side, (side < 0 ? '− ' : '+ ') + label, () =>
        b.edit({ [key]: next }, b.direct ? 'plan' : 'marker'),
      ),
      disabled: next < min || next > max,
    });
  }
}
function fenceTarget(round: number) {
  return round % 2 ? ([15, 16] as const) : ([12, 14] as const);
}
const fence: Brief = {
  title: 'Fence the nursery',
  skill: 'length',
  initial: () => ({ wide: 2, deep: 4, gate: -1, rails: 0 }),
  hint: () => 'Walk the four edges. One gap takes a gate instead of a rail.',
  check(p, r) {
    const [beds, limit] = fenceTarget(r);
    const need = 2 * (p.wide! + p.deep!) - 1;
    const area = p.wide! * p.deep! === beds;
    const length = p.gate! >= 0 && p.gate! <= need && need <= limit && p.rails === need;
    return {
      ok: length && area,
      skills: { length, area },
      feedback: !area
        ? 'Count the planted squares. We need ' + beds + '.'
        : p.gate! < 0 || p.gate! > need
          ? 'Tap one edge for the gate.'
          : need > limit
            ? 'The red gap needs ' + (need - limit) + ' m more. Try a more compact shape.'
            : p.rails !== need
              ? 'The gate replaces one rail. Your order differs by ' + Math.abs(need - p.rails!) + ' m.'
              : 'The gate swings clear. Take the cart in!',
    };
  },
  frame(b) {
    const { wide: w = 2, deep: d = 4, gate = -1, rails = 0 } = b.plan;
    const [beds, limit] = fenceTarget(b.round);
    const unit = 0.91;
    const width = w * unit, depth = d * unit;
    const shift = (width + 1.50) / 2;
    const two = b.complete;
    const plot = b.use === 2 ? shift : two ? -shift : 0;
    const f = station(
      'Fence the nursery',
      `${beds} beds · ${limit} m available + 1 m gate. Now ${w} × ${d}, ${rails} m ordered. Tap a fence edge for the gate.`,
      two ? width * 2 + 3.35 : Math.max(6.15, width + 3.4),
      Math.max(5.5, depth + (two ? 3.0 : 2.45)),
    );
    const plots = two ? [-shift, shift] : [0];
    const gateSide = gate >= w + d, gateAt = gate % (w + d), gateAlong = gateAt < w;
    const gateI = gateAlong ? (gateSide ? w - 1 - gateAt : gateAt) : (gateSide ? 0 : w - 1);
    const gateJ = gateAlong ? (gateSide ? d - 1 : 0) : (gateSide ? d - 1 - (gateAt - w) : gateAt - w);
    const entry: Point = gateAlong ? [0, gateSide ? 1 : -1] : [gateSide ? -1 : 1, 0];
    const gardens = plots.map((x, index) => {
      const land = group(f.scene, x, 0, 0);
      box(land, '#d6c5a0', 0, 0.012, 0, width + 0.86, 0.05, depth + 0.84);
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
        seedBed(land, (i + 0.5 - w / 2) * unit, (j + 0.5 - d / 2) * unit, unit, index ? '#e8bc68' : '#e28b63', gate >= 0 && i === gateI && j === gateJ ? entry : undefined);
      }
      return land;
    });
    const apron = depth / 2 + 0.57;
    deckLine(f.scene, '#c4a97e', [-width / 2 - (two ? shift + 1 : 2), apron], [width / 2 + (two ? shift + 1 : 2), apron], 0.017, 0.9, 0.03);
    const n = 2 * (w + d);
    const edgePanels: { edge: T.Group; x: number; z: number }[] = [];
    let end: Point = [0, -depth / 2];
    let normal: Point = [0, -1];
    let hinge: T.Group | undefined;
    for (let i = 0; i < n; i++) {
      const side = i >= w + d, at = i % (w + d), along = at < w;
      const sign = side ? -1 : 1;
      const x = sign * (along ? at + 0.5 - w / 2 : w / 2) * unit;
      const z = sign * (along ? -d / 2 : at - w + 0.5 - d / 2) * unit;
      const edge = group(f.scene, x + plot, 0.02, z);
      edge.rotation.y = (along ? 0 : -Math.PI / 2) + (side ? Math.PI : 0);
      const ordered = i - (i > gate && gate >= 0 ? 1 : 0) < Math.min(limit, rails);
      const isGate = gate === i;
      const fitted = ordered || isGate;
      box(edge, darkWood, -unit / 2, 0.29, 0, 0.09, 0.58, 0.09);
      box(edge, cream, -unit / 2, 0.59, 0, 0.113, 0.07, 0.113);
      const rail = group(edge, -unit / 2, 0.26, 0);
      const colour = isGate ? teal : fitted ? wood : b.tested ? red : '#e9d4a8';
      if (fitted) {
        for (const y of [-0.08, 0.14]) box(rail, colour, unit / 2, y, 0, unit - 0.07, 0.09, 0.095);
        for (let j = 1; j <= 3; j++) box(rail, colour, j * unit / 4, 0.035, 0, 0.075, 0.36, 0.09);
        if (isGate) {
          end = [x, z];
          normal = along ? [0, -sign] : [sign, 0];
          hinge = rail;
          cylinder(rail, brass, unit - 0.11, 0.19, 0, 0.055, 0.065);
        }
      } else {
        // Unordered rails remain a marked gap, with the posts still in place.
        box(rail, colour, unit / 2, -0.2, 0, unit - 0.10, 0.035, 0.115);
      }
      edgePanels.push({ edge, x, z });
      if (!b.complete) f.actions.push(command('edge-' + i, 'Gate on edge ' + (i + 1), () => b.edit({ gate: i }, 'gate'), edge));
    }
    if (b.complete) {
      free(f, b, 'Drive through the gate', 'Fence the other beds');
      const { cart: c, plants, stock, roll } = cargoCart(f.scene);
      c.scale.setScalar(0.66);
      stock.visible = false;
      c.rotation.y = Math.atan2(normal[1], -normal[0]);
      const outside = (distance: number, height: number) => c.position.set(plot + end[0] + normal[0] * distance, height, end[1] + normal[1] * distance);
      const spare = gardens[1]!;
      // The nursery itself and the loaded cart are the two free-play targets.
      f.actions.push(
        sceneCommand('nursery-cart', 'Bring in the seedlings', c, () => b.play(1), true),
        sceneCommand('nursery-move', 'Fence these new beds', spare, () => b.play(2), true),
      );
      f.keeperAt = [0, apron + 0.35];
      const seedlings = group(f.scene, plot + end[0] - normal[0] * (unit / 2 + 0.24), 0.16, end[1] - normal[1] * (unit / 2 + 0.24));
      for (const side of [-1, 1]) seedPot(seedlings, -normal[1] * side * 0.32, normal[0] * side * 0.32, 0.0, cream).scale.setScalar(0.70);
      deckLine(f.scene, '#d7c399', [plot + end[0] + normal[0] * 0.65, end[1] + normal[1] * 0.65], [plot + end[0], end[1]], 0.052, 0.61, 0.078);
      const drive = (time: number) => {
        const opened = b.use === 1 ? T.MathUtils.smoothstep(time, 0, 0.65) : 0;
        if (hinge) hinge.rotation.y = opened * 1.47;
        const progress = b.use === 1 ? T.MathUtils.smoothstep(time, 0.7, 2.7) : 0;
        outside(T.MathUtils.lerp(0.9, -0.26, progress), T.MathUtils.smoothstep(progress, 0.4, 0.9) * 0.14);
        roll(progress * 1.16 / 0.66);
        const delivered = progress >= 0.96;
        seedlings.visible = delivered;
        plants.visible = !delivered;
        if (b.use === 2) {
          for (const [i, panel] of edgePanels.entries()) {
            const u = T.MathUtils.smoothstep(time, i * 0.07, 1.45 + i * 0.07);
            panel.edge.position.set(panel.x + T.MathUtils.lerp(-shift, shift, u), 0.02 + Math.sin(u * Math.PI) * 0.48, panel.z);
          }
        }
      };
      drive(5);
      f.animate = drive;
      f.message = b.use === 1
        ? 'The cart has passed through your gate and delivered pots to the empty planting pockets.'
        : b.use === 2 ? 'The same lengths of fence now protect the second set of beds.'
          : 'Bring the seedling cart through your gate or fence the new beds beside it.';
    } else {
      step(f, b, 'wide', 'width', 1, 7);
      step(f, b, 'deep', 'depth', 1, 6);
      if (b.direct) step(f, b, 'gate', 'gate edge', 0, n - 1);
      const rack = group(f.scene, -width / 2 - 1.18, 0, 0);
      box(rack, darkWood, 0, 0.13, 0, 0.90, 0.25, 1.65);
      for (let i = 0; i < limit - rails; i++)
        box(rack, wood, ((i % 3) - 1) * 0.22, 0.32 + Math.floor(i / 3) * 0.11, 0, 0.18, 0.09, unit - 0.03);
      metres(rack, limit - rails, 0, 0.275, 0.63, 0.29, cream);
      if (rails < limit) f.actions.push(sceneCommand('take-rail', 'Order another metre', rack, () => b.edit({ rails: rails + 1 }, 'rail rack'), true));
      step(f, b, 'rails', 'rail', 0, limit);
      const stakes = group(f.scene, 0, 0, apron + 0.05);
      for (const [index, key, label, value, cap] of [[0, 'wide', 'Width', w, 7], [1, 'deep', 'Depth', d, 6]] as const) {
        const x = (index - 0.5) * 2.5;
        plaque(stakes, label, x, 0.06, 0, 0.98);
        for (const side of [-1, 1]) {
          const marker = arrow(stakes, x + side * 0.97, 0, side > 0 ? teal : red, side > 0);
          const target = value + side;
          f.actions.push({ ...sceneCommand(key + '-stake-' + side, `${side > 0 ? 'Add' : 'Remove'} a ${key === 'wide' ? 'column' : 'row'} of beds`, marker, () => b.edit({ [key]: target }, 'bed stakes')), disabled: target < 1 || target > cap });
        }
      }
      f.keeperAt = [width / 2 + 0.77, 0.8];
    }
    return f;
  },
};
// Draw the same curve the cart will actually follow. Samples are taken once,
// so movement can interpolate by distance without allocating during a frame.
function cartLane(scene: T.Group, points: Point[], colour: string, loading: Point) {
  const route = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z)), false, 'centripetal');
  const samples = route.getSpacedPoints(40);
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!, b = samples[i]!;
    deckLine(scene, colour, [a.x, a.z], [b.x, b.z], 0.022, 0.70, 0.035);
  }
  let nearest = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i]!, b = samples[nearest]!;
    if (Math.hypot(a.x - loading[0], a.z - loading[1]) < Math.hypot(b.x - loading[0], b.z - loading[1])) nearest = i;
  }
  const at = (model: T.Group, progress: number) => {
    const index = T.MathUtils.clamp(progress, 0, 1) * (samples.length - 1);
    const low = Math.min(samples.length - 2, Math.floor(index));
    const a = samples[low]!, b = samples[low + 1]!;
    model.position.set(T.MathUtils.lerp(a.x, b.x, index - low), 0.04, T.MathUtils.lerp(a.z, b.z, index - low));
    model.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
  };
  return { at, load: nearest / (samples.length - 1), length: route.getLength() };
}
function timber(parent: T.Group, x: number, z: number, y: number) {
  for (const j of [-1, 1]) {
    for (let k = 0; k < 3; k++) box(parent, k % 2 ? darkWood : wood, x, y + k * 0.095, z + j * 0.12, 0.65, 0.10, 0.18);
  }
  for (const side of [-1, 1]) box(parent, cream, x + side * 0.17, y + 0.24, z, 0.05, 0.07, 0.52);
}
function cargoCart(parent: T.Group) {
  const cart = group(parent);
  box(cart, navy, 0, 0.18, 0, 0.88, 0.13, 0.59);
  box(cart, teal, 0, 0.31, 0, 0.91, 0.15, 0.66);
  const wheels: T.Group[] = [];
  for (const x of [-0.28, 0.28]) for (const z of [-0.34, 0.34]) {
    const wheel = group(cart, x, 0.14, z);
    cylinder(wheel, navy, 0, 0, 0, 0.14, 0.11).rotation.x = Math.PI / 2;
    cylinder(wheel, brass, 0, 0, Math.sign(z) * 0.07, 0.055, 0.06).rotation.x = Math.PI / 2;
    for (const angle of [0, Math.PI / 3, Math.PI * 2 / 3]) box(wheel, wood, 0, 0, Math.sign(z) * 0.06, 0.20, 0.028, 0.018).rotation.z = angle;
    wheels.push(wheel);
  }
  const tongue = box(cart, wood, 0.68, 0.34, 0, 0.48, 0.09, 0.075);
  tongue.rotation.z = 0.21;
  box(cart, darkWood, 0.9, 0.39, 0, 0.085, 0.07, 0.22);
  const plants = group(cart, 0, 0.39, 0), stock = group(cart, 0, 0.45, 0);
  for (const side of [-1, 1]) seedPot(plants, side * 0.19, 0, 0, side < 0 ? red : cream).scale.setScalar(0.79);
  timber(stock, 0, 0, 0);
  return { cart, plants, stock, roll: (distance: number) => { for (const wheel of wheels) wheel.rotation.z = -distance / 0.14; } };
}
const clock = (n: number) => '09.' + String(n).padStart(2, '0');
function trips(p: Plan, r: number) {
  const first = p.first!,
    later = p.later!,
    duration = r % 2 ? 15 : 20,
    ride = p.short ? 10 : 15;
  return { first, later, duration, ride, arrive: later + ride, deadline: r % 2 ? 35 : 40 };
}
const whistle: Brief = {
  title: 'Beat the whistle',
  skill: 'time',
  initial: () => ({ first: 0, later: 10, short: 0 }),
  hint: () => 'Start the second strip at or after the first strip ends. Leave space before the whistle.',
  check(p, r) {
    const { first, later, duration, arrive, deadline } = trips(p, r);
    const overlap = first + duration - later;
    const ok = overlap <= 0 && arrive < deadline;
    return {
      ok,
      skills: { time: ok },
      feedback:
        overlap > 0
          ? 'One cart, two trips. They overlap by ' + overlap + ' minutes.'
          : arrive >= deadline
            ? 'The train leaves at ' + clock(deadline) + '. Returning at ' + clock(arrive) + ' misses it.'
            : 'Back at ' + clock(arrive) + ' with ' + (deadline - arrive) + ' minutes to spare.',
    };
  },
  frame(b) {
    const { first, later, duration, ride, arrive, deadline } = trips(b.plan, b.round);
    const f = station(
      'Beat the whistle',
      `One cart, home before ${clock(deadline)}. ${clock(first)}–${clock(first + duration)} and ${clock(later)}–${clock(arrive)}. Each mark is 5 minutes.`,
      9.1, 7.8,
    );
    f.focus = [0, -0.35, 9.1, 7.8];
    const home: Point = [0, -1.16];
    const routes = [
      cartLane(f.scene, [home, [-1.5, -0.65], [-3.5, -0.8], [-3.65, -2.13], [-2.6, -2.45], [-1.0, -2.1], home], '#d8c196', [-3.43, -1.99]),
      cartLane(f.scene, b.plan.short
        ? [home, [1.05, -0.92], [2.95, -1.9], [3.65, -2.1], [2.55, -2.55], [0.9, -2.10], home]
        : [home, [1.65, -0.25], [3.75, -0.35], [3.72, -2.17], [2.55, -2.55], [1, -2.10], home], '#c3bda0', [3.44, -1.99]),
    ];
    // Each destination has a recognisable cargo and a real approach lane.
    const left = group(f.scene, -3.08, 0, -2.65);
    const right = group(f.scene, 3.06, 0, -2.65);
    for (const [i, destination] of [left, right].entries()) {
      box(destination, '#bca68a', 0, 0.10, 0, 1.44, 0.20, 0.91);
      box(destination, i ? teal : wood, 0, 0.65, -0.33, 1.38, 0.13, 0.48);
      for (const side of [-1, 1]) box(destination, darkWood, side * 0.58, 0.47, -0.33, 0.10, 0.72, 0.11);
      plaque(destination, i ? 'Timber' : 'Seedlings', 0, 0.73, -0.33, 1.20);
      if (i) timber(destination, 0, 0.16, 0.26);
      else for (const side of [-1, 0, 1]) seedPot(destination, side * 0.38, 0.16, 0.21, side ? cream : red);
    }
    const platform = group(f.scene, 0, 0, -2.85);
    box(platform, '#bbae98', 0, 0.17, 0, 2.43, 0.33, 0.90);
    box(platform, cream, 0, 0.35, 0.39, 2.43, 0.07, 0.12);
    plaque(platform, 'Goods platform', 0, 0.36, 0, 1.73);
    const waiting = [group(platform, -0.71, 0.35, 0.08), group(platform, 0.70, 0.43, 0.08)];
    for (const side of [-1, 1]) seedPot(waiting[0]!, side * 0.14, 0, 0).scale.setScalar(0.73);
    timber(waiting[1]!, 0, 0, 0);
    const { cart: c, plants, stock, roll } = cargoCart(f.scene);
    const switchBox = group(f.scene, 1.55, 0.02, -1.28);
    box(switchBox, darkWood, 0, 0.07, 0, 0.48, 0.13, 0.52);
    box(switchBox, cream, 0, 0.15, 0, 0.41, 0.09, 0.41);
    const lever = group(switchBox, 0, 0.18, 0);
    box(lever, navy, 0, 0.18, 0, 0.072, 0.36, 0.072);
    cylinder(lever, b.plan.short ? teal : red, 0, 0.39, 0, 0.10, 0.14);
    lever.rotation.z = b.plan.short ? -0.65 : 0.65;
    plaque(switchBox, b.plan.short ? '10' : '15', 0, 0.21, 0.14, 0.36);

    // The timetable is a low planning table adjoining the two cart routes.
    const x = (n: number) => (n - 25) * 0.152;
    box(f.scene, darkWood, 0, 0.13, 2.05, 8.18, 0.26, 2.62);
    box(f.scene, '#e3d1a6', 0, 0.31, 2.05, 8.04, 0.11, 2.5);
    for (let i = 0; i <= 50; i += 5) {
      box(f.scene, i === deadline ? red : '#977d56', x(i), 0.38, 2.08, i === deadline ? 0.09 : 0.035, 0.026, 2.18);
      metres(f.scene, i, x(i), 0.405, 3.05, 0.34, navy);
    }
    const overlap = first + duration - later;
    if (b.tested && overlap > 0) {
      const from = Math.max(first, later), to = Math.min(first + duration, later + ride);
      if (to > from) box(f.scene, '#bc4b36', (x(from) + x(to)) / 2, 0.395, 1.98, x(to) - x(from), 0.035, 1.48);
    }
    for (const [i, start, minutes] of [[0, first, duration], [1, later, ride]] as const) {
      const z = 1.51 + i * 0.93;
      const strip = group(f.scene, x(start), 0.42, z);
      box(strip, i ? teal : brass, minutes * 0.076, 0.06, 0, minutes * 0.152, 0.14, 0.72);
      metres(strip, minutes, minutes * 0.076, 0.15, 0, 0.43, i ? cream : navy);
      for (const edge of [0.07, minutes * 0.152 - 0.07]) box(strip, cream, edge, 0.14, 0, 0.055, 0.032, 0.57);
      if (!b.complete) {
        const key = i ? 'later' : 'first';
        f.actions.push(command('slide-' + key, 'Move trip ' + (i + 1) + ' five minutes later, wrap at end', () => b.edit({ [key]: (start + 5) % (i ? 40 : 30) }, 'trip strips'), strip));
        step(f, b, key, b.direct ? 'start ' + (i + 1) : 'trip ' + (i + 1), 0, i ? 35 : 25, 5);
      }
    }
    if (b.direct && !b.complete) {
      // Plan from the deadline backwards: choose an absolute return time,
      // then subtract the route duration to mark the corresponding departure.
      const slate = group(f.scene, 0, 0.08, 0.25);
      box(slate, darkWood, 0, 0.10, 0, 6.62, 0.20, 0.85);
      plaque(slate, `Return minute − ${ride} = departure minute`, 0, 0.21, -0.28, 5.3);
      for (let end = ride; end <= ride + 35; end += 5) {
        const tile = group(slate, (end - ride - 17.5) * 0.17, 0.22, 0.13);
        box(tile, end === arrive ? teal : cream, 0, 0, 0, 0.77, 0.08, 0.40);
        metres(tile, end, 0, 0.055, 0, 0.27, navy);
        f.actions.push({
          ...sceneCommand(`BU11-return-${end}`, `Return by ${clock(end)}; subtract the ${ride}-minute ride`,
            tile, () => b.edit({ later: end - ride }, 'backward return calculation')),
          selected: end === arrive,
        });
      }
      f.message += ' Work backwards from the whistle. Select the return minute on the slate; subtract the ride to find the departure.';
    }
    const marker = group(f.scene, x(0), 0.59, 2.02);
    box(marker, red, 0, 0, 0, 0.07, 0.05, 2.25);
    for (const z of [0.07, -0.07]) box(marker, cream, 0, 0.03, z, 0.14, 0.06, 0.06).rotation.y = z > 0 ? 0.6 : -0.6;

    // Low sleepers, rails, an engine and a freight wagon make the deadline
    // an actual train departure at the goods platform.
    for (let i = -13; i <= 13; i++) box(f.scene, '#846d58', i * 0.50, 0.06, -3.82, 0.29, 0.12, 0.93);
    for (const z of [-4.13, -3.51]) box(f.scene, '#787f7c', 0, 0.14, z, 14, 0.09, 0.09);
    const train = group(f.scene, 0, 0.14, -3.82);
    const engine = group(train, 1.30, 0, 0);
    box(engine, navy, 0, 0.22, 0, 1.64, 0.17, 0.65);
    cylinder(engine, red, 0.19, 0.49, 0, 0.24, 0.97).rotation.z = Math.PI / 2;
    box(engine, red, -0.48, 0.65, 0, 0.52, 0.72, 0.64);
    box(engine, navy, -0.48, 1.05, 0, 0.65, 0.11, 0.77);
    box(engine, cream, -0.47, 0.74, 0.33, 0.30, 0.25, 0.03);
    cylinder(engine, navy, 0.54, 0.83, 0, 0.12, 0.35, 0.17);
    const freight = group(train, -0.45, 0, 0);
    box(freight, cream, 0, 0.27, 0, 1.63, 0.17, 0.68);
    for (const side of [-1, 1]) box(freight, wood, 0, 0.43, side * 0.31, 1.61, 0.24, 0.07);
    for (const wagon of [engine, freight]) for (const dx of [-0.49, 0.49]) for (const dz of [-0.34, 0.34]) {
      cylinder(wagon, navy, dx, 0.18, dz, 0.17, 0.11).rotation.x = Math.PI / 2;
      cylinder(wagon, brass, dx, 0.18, dz * 1.16, 0.068, 0.06).rotation.x = Math.PI / 2;
    }
    const delivered = [group(freight, -0.39, 0.36, 0), group(freight, 0.40, 0.43, 0)];
    for (const side of [-1, 1]) seedPot(delivered[0]!, side * 0.15, 0, 0).scale.setScalar(0.72);
    timber(delivered[1]!, 0, 0, 0);

    const signal = group(f.scene, 2.65, 0, -3.57);
    cylinder(signal, darkWood, 0, 0.55, 0, 0.075, 1.1);
    const flag = group(signal, 0, 1.03, 0);
    box(flag, red, 0.38, 0, 0, 0.76, 0.14, 0.07);
    box(flag, cream, 0.56, 0, 0.045, 0.11, 0.14, 0.02);
    if (!b.complete) {
      const toggle = () => b.edit({ short: b.plan.short ? 0 : 1 }, 'track switch');
      const label = b.plan.short ? 'Use 15 min track' : 'Take 10 min shortcut';
      f.tools.push(command('shortcut', label, toggle));
      f.actions.push(sceneCommand('track-switch', label, switchBox, toggle, true));
    } else {
      free(f, b, 'Ride first trip', 'Ride second trip');
      f.actions.push(sceneCommand('collect-seedlings', 'Collect seedlings by cart', left, () => b.play(1), true));
      f.actions.push(sceneCommand('collect-timber', 'Collect timber by cart', right, () => b.play(2), true));
    }
    f.keeperAt = [-1.1, -0.14];
    const actualLater = Math.max(later, first + duration);
    const schedules = [[first, duration], [actualLater, ride]] as const;
    const selected = b.use === 2 ? 1 : b.use === 1 ? 0 : -1;
    const run = b.tested || b.complete;
    const animate = (time: number) => {
      const minute = selected !== -1
        ? schedules[selected][0] + schedules[selected][1] * Math.min(1.12, time / 5.4)
        : run ? Math.max(0, time * 6.5) : 0;
      marker.position.x = x(Math.min(50, minute));
      const active = run ? schedules.findIndex(([start, length], i) => (selected < 0 || selected === i) && minute >= start && minute < start + length) : -1;
      c.position.set(home[0], 0.04, home[1]);
      c.rotation.y = 0;
      plants.visible = stock.visible = false;
      if (active >= 0) {
        const [start, length] = schedules[active]!;
        const u = (minute - start) / length;
        // Pause at the loading platform, then bring the picked-up goods home.
        const lane = routes[active]!;
        const travel = u < 0.43 ? lane.load * T.MathUtils.smoothstep(u, 0, 0.43) : u < 0.57 ? lane.load : lane.load + (1 - lane.load) * T.MathUtils.smoothstep(u, 0.57, 1);
        lane.at(c, travel);
        roll(travel * lane.length);
        plants.visible = active === 0 && u >= 0.5;
        stock.visible = active === 1 && u >= 0.5;
      }
      for (const [i, [start, length]] of schedules.entries()) {
        const home = run && (selected < 0 || selected === i) && minute >= start + length;
        delivered[i]!.visible = home && start + length < deadline;
        waiting[i]!.visible = home && start + length >= deadline;
      }
      const leaves = selected < 0 && run ? T.MathUtils.smoothstep(minute, deadline, deadline + 7) : 0;
      flag.rotation.z = leaves * 0.63;
      train.position.x = leaves * 2.25;
    };
    animate(run ? 10 : 0);
    f.animate = animate;
    if (selected >= 0) {
      f.ride = { subject: c, seconds: 5.5, width: 5.5 };
      f.message = selected === 0
        ? 'Follow the first cart trip and load the seedling pots onto the goods wagon.'
        : `Follow the ${ride}-minute timber route back to the waiting train.`;
    } else if (b.complete) f.message = `The cart returns at ${clock(arrive)}, before the ${clock(deadline)} train. Choose a delivery to ride.`;
    return f;
  },
};
function stock(p: Plan, r: number) {
  const a = p.rail!,
    n = p.braces!,
    size = r % 2 ? 7 : 6,
    span = r % 2 ? 5 : 4;
  const left = size - a * span - n * 2,
    right = size - (1 - a) * span - (2 - n) * 2;
  return { left, right, span, size };
}
const salvage: Brief = {
  title: 'Keep a useful offcut',
  discloses: true,
  skill: 'length',
  initial: () => ({ rail: 1, braces: 0 }),
  hint: () => 'Put one brace beside the long rail. Can the seat come from the other strip?',
  check(p, r) {
    const { left, right } = stock(p, r);
    const ok = Math.min(left, right) >= 0 && Math.max(left, right) >= 4;
    return {
      ok,
      skills: { length: ok },
      feedback:
        Math.min(left, right) < 0
          ? 'The cut runs past the timber. Move a brace.'
          : !ok
            ? 'Two short scraps meet over thin air. Keep 4 m together.'
            : 'One continuous seat plank fits the supports.',
    };
  },
  frame(b) {
    const { left, right, size, span } = stock(b.plan, b.round);
    const unit = 0.86;
    const f = station(
      'Keep a useful offcut',
      `Cut a ${span} m rail and two 2 m braces. Keep 4 m together for a seat. Left over ${left} m and ${right} m.`,
      8.6, 6.25,
    );
    f.focus = [0, -0.15, 8.6, 6.25];
    box(f.scene, '#c5ae87', 0, 0.01, -0.36, 7.9, 0.065, 3.45);
    deckLine(f.scene, '#d9c6a5', [-4, 2.1], [4, 2.1], 0.017, 1.72, 0.03);
    const n = b.plan.braces!, a = b.plan.rail!;
    const seat = group(f.scene);
    seat.name = 'Continuous four metre offcut';
    const support = group(f.scene, 0, 0, 2.03);
    const offcut = left >= 4 ? 0 : 1;
    const seatWidth = 4 * unit;
    let marking: T.Group | undefined;
    let signFace: T.Group | undefined;
    for (const i of [0, 1]) {
      const line = group(f.scene, -size * unit / 2, 0.42, i * 1.33 - 1.43);
      for (const end of [0.45, size * unit - 0.45]) {
        for (const side of [-1, 1]) box(line, darkWood, end, -0.19, side * 0.32, 0.14, 0.39, 0.13).rotation.x = side * 0.16;
        box(line, wood, end, -0.025, 0, 0.18, 0.14, 0.94);
      }
      box(line, darkWood, size * unit / 2, 0.03, 0, size * unit, 0.16, 0.94);
      for (let j = 0; j <= size; j++) {
        box(line, cream, j * unit, 0.13, 0.4, 0.035, 0.035, 0.17);
        if (j % 2 === 0) metres(line, j, j * unit, 0.16, 0.57, 0.20, navy);
      }
      let at = 0;
      const part = (width: number, colour: string, id: string, run: () => void) => {
        const piece = group(line, (at + width / 2) * unit, 0.20, 0);
        box(piece, colour, 0, 0, 0, width * unit - 0.045, 0.17, 0.69);
        for (const z of [-0.25, 0.25]) box(piece, darkWood, 0, 0.089, z, width * unit - 0.08, 0.016, 0.018);
        metres(piece, width, 0, 0.13, 0, 0.39, cream);
        if (!b.complete) f.actions.push(command('cut-' + i + '-' + id, 'Move ' + width + ' m piece to strip ' + (2 - i), run, piece));
        at += width;
      };
      if (a === 1 - i) part(span, teal, 'rail', () => b.edit({ rail: 1 - a }, 'rail'));
      for (let j = 0; j < (i ? 2 - n : n); j++) part(2, red, '' + j, () => b.edit({ braces: n + (i ? 1 : -1) }, 'brace'));
      if (at < size) {
        const lifted = b.complete && i === offcut;
        const leftover = size - at - (lifted ? 4 : 0);
        if (leftover > 0) box(line, wood, (size - leftover / 2) * unit, 0.19, 0, leftover * unit - 0.04, 0.16, 0.69);
        if (lifted) {
          seat.position.set((at + 2 - size / 2) * unit, 0.63, i * 1.33 - 1.43);
          box(seat, wood, 0, 0, 0, seatWidth - 0.035, 0.15, 0.69);
          for (const z of [-0.24, 0.24]) box(seat, darkWood, 0, 0.08, z, seatWidth - 0.16, 0.016, 0.018);
          for (const x of [-seatWidth / 2 + 0.13, seatWidth / 2 - 0.13]) cylinder(seat, brass, x, 0.09, 0, 0.04, 0.025);
          marking = metres(seat, 4, 0, 0.105, 0, 0.36, cream);
          signFace = group(seat);
          plaque(signFace, 'Nursery →', 0, 0.115, 0, seatWidth - 0.22);
          signFace.visible = false;
        }
      }
    }
    const supportsAt = seatWidth / 2 - 0.18;
    for (const x of [-supportsAt, supportsAt]) {
      box(support, navy, x, 0.32, 0, 0.23, 0.67, 0.75);
      box(support, darkWood, x, 0.07, 0, 0.39, 0.14, 0.94);
    }
    if (b.complete) {
      free(f, b, 'Fit the seat', 'Raise a sign and borrow a seat');
      // The original controls retain their identity. The second target is
      // the vacant sign frame, ready for the same continuous timber.
      const sign = group(f.scene, 0, 0, -2.75);
      for (const x of [-supportsAt, supportsAt]) {
        box(sign, darkWood, x, 0.78, 0, 0.18, 1.56, 0.18);
        box(sign, '#b4aaa1', x, 0.08, 0, 0.31, 0.16, 0.37);
        box(sign, brass, x, 1.48, 0.11, 0.24, 0.16, 0.07);
      }
      f.actions.push(
        sceneCommand('fit-offcut', 'Fit this plank as the bench seat', seat, () => b.play(1), true),
        sceneCommand('use-supports', 'Raise the nursery sign', sign, () => b.play(2), true),
      );
      const source = seat.position.clone();
      const loan = group(support, 0, 0.735, 0);
      for (let i = -1; i <= 1; i++) box(loan, teal, 0, 0, i * 0.22, seatWidth, 0.15, 0.21);
      for (const x of [-supportsAt, supportsAt]) box(loan, darkWood, x, 0.38, -0.29, 0.10, 0.72, 0.10);
      for (const y of [0.53, 0.71]) box(loan, teal, 0, y, -0.30, seatWidth, 0.15, 0.12);
      loan.visible = b.use === 2;
      f.keeperAt = [3.15, 1.28];
      const visitor = neighbour(f.scene, 71, -3.0, 2.55, 0.78);
      const seatedX = -0.78;
      const seatedY = 0.84 - visitor.rig.body.position.y * visitor.root.scale.y;
      const useSign = b.use === 2;
      const useBench = b.use === 1;
      const targetY = useSign ? 1.46 : 0.735;
      const targetZ = useSign ? -2.64 : 2.03;
      const place = (t: number) => {
        const u = b.use ? T.MathUtils.smoothstep(t, 0, 1.7) : 0;
        seat.position.set(source.x * (1 - u), T.MathUtils.lerp(source.y, targetY, u) + Math.sin(u * Math.PI) * 0.85, T.MathUtils.lerp(source.z, targetZ, u));
        seat.rotation.x = useSign ? u * Math.PI / 2 : 0;
        if (marking) marking.visible = !useSign || u < 0.7;
        if (signFace) signFace.visible = useSign && u >= 0.7;
        if (useSign) loan.scale.setScalar(T.MathUtils.smoothstep(t, 1.65, 2.0));
        const walking = b.use ? T.MathUtils.smoothstep(t, 1.9, 3.75) : 0;
        const sitting = b.use ? T.MathUtils.smoothstep(t, 3.75, 4.3) : 0;
        visitor.root.position.set(T.MathUtils.lerp(-3.0, seatedX, walking), sitting * seatedY, T.MathUtils.lerp(2.55, 2.03, sitting));
        visitor.root.rotation.y = sitting > 0 ? 0 : walking > 0 ? Math.PI / 2 : 0.56;
        return walking < 1 && walking > 0 ? 'walk' : sitting > 0 ? 'sit' : 'idle';
      };
      const pose = place(5);
      visitor.rig.motion.update(1, pose, true);
      f.animate = (t) => visitor.gesture(t, place(t), 1.3);
      f.message = useBench ? 'One continuous 4 m plank rests on both supports. The visitor can sit safely.'
        : useSign ? 'Your long plank now points visitors toward the nursery. A borrowed green seat fills the bench supports.'
          : 'Tap the saved long plank to fit the bench, or the sign frame to make a nursery sign and borrow a seat.';
    } else {
      f.keeperAt = [3.25, 1.50];
      if (b.tested) for (const [i, length] of [left, right].entries()) {
        if (length <= 0) continue;
        const fragment = length * unit;
        box(f.scene, wood, i ? seatWidth / 2 - fragment / 2 : -seatWidth / 2 + fragment / 2, 0.76, 2.03, fragment - 0.04, 0.12, 0.65).rotation.z = (i ? 1 : -1) * 0.21;
      }
      f.tools.push(command('swap-rail', 'Rail on strip ' + (a ? 1 : 2), () => b.edit({ rail: 1 - a }, 'cut list')));
      step(f, b, 'braces', b.direct ? 'braces on 1' : 'top brace', 0, 2);
      if (b.direct) {
        const slate = group(f.scene, 0, 0.08, 1.0);
        box(slate, darkWood, 0, 0.1, 0, 4.58, 0.2, 0.94);
        plaque(slate, 'Strip 1 · remaining length', 0, 0.22, -0.31, 3.8);
        for (let count = 0; count <= 2; count++) {
          const remaining = size - a * span - count * 2;
          const tile = group(slate, (count - 1) * 1.36, 0.23, 0.15);
          box(tile, n === count ? teal : cream, 0, 0, 0, 1.25, 0.08, 0.47);
          plaque(tile, `${remaining} m`, 0, 0.055, 0, 1.06);
          f.actions.push({
            ...sceneCommand(`BU12-leftover-${count}`, `Reserve ${remaining} metres on strip one`,
              tile, () => b.edit({ braces: count }, 'remaining length plan')),
            selected: n === count,
          });
        }
        f.message += ' Plan from the remaining length on strip 1 instead of moving pieces. Check whether either offcut can make the seat.';
      }
    }
    return f;
  },
};
export const plans: Record<string, Brief> = { BU10: fence, BU11: whistle, BU12: salvage };
