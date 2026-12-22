import * as T from 'three';
import { serviceWidth, serviceViewX } from './fair-framing';
import { plaque as sign } from '../bay/glasshouse/measure-art';
import type { Action, PlaceFrame } from '../contract';
import type { Bench } from '../bay/glasshouse/types';
import { beltRun, beltSpec, restRun, restSpec, steadyRun, shiftSpec } from './night-model';
import {
  amber,
  bank,
  belt,
  box,
  brass,
  chargeColour,
  cream,
  cylinder,
  group,
  hall,
  hub,
  navy,
  plaque,
  press,
  red,
  ringMachine,
  steel,
  teal,
  trolley,
  wire,
} from './night-art';

function command(id: string, label: string, run: () => void, object?: T.Group, pin = false): Action {
  return { id, label, run, object, instant: true, pin, pinHeight: 0.55 };
}
const hourX = (i: number, count: number) =>
  (i - (count - 1) / 2) * (count > 4 ? 1.63 : count === 4 ? 2.05 : 2.65);
// Keep earlier count-only plans playable. A saved socket pattern is
// presentation state and must agree with the mathematical count.
function occupiedSockets(count: number, pattern?: number) {
  if (pattern !== undefined && pattern >= 0 && pattern < 8 &&
      [1, 2, 4].filter(bit => pattern & bit).length === count) return pattern;
  return (1 << count) - 1;
}

function demandRack(scene: T.Group, demand: readonly number[], supply: number, failedHour: number) {
  const step = 9.5 / demand.length;
  const rack = group(scene, 0, 0, 2.78);
  box(rack, navy, 0, .24, 0, 9.64, .28, 3.68);
  demand.forEach((need, i) => {
    const x = (i - (demand.length - 1) / 2) * step;
    const col = group(rack, x, .4, 0);
    col.name = 'Demand hour ' + (i + 1);
    box(col, i === failedHour ? red : steel, 0, .01, 0, step - .09, .12, 3.55);
    for (let j = 0; j < need; j++) {
      box(col, amber, -.45, .18, .37 - j * .369, .81, .16, .307);
    }
    for (let j = 0; j < supply; j++) {
      box(col, chargeColour, .45, .18, .37 - j * .369, .81, .16, .307);
    }
    sign(col, 'H' + (i + 1) + ' · ' + need, 0, .17, 1.13, step - .17, 332, 1.08);
  });
  box(rack, cream, 0, .72, .55 - supply * .369, 9.5, .055, .06);
}

// A low, wide cart docks against the transfer rollers. Use the same hubs
// through the entire animation so the order cannot appear twice.
function hubCart(scene: T.Group, parts: T.Group[], collecting: boolean) {
  const cart = group(scene, 0, .165, 2.72);
  cart.name = 'Hub cart';
  const wheels: T.Group[] = [];
  box(cart, teal, 0, .18, 0, 5.5, .12, 1.3);
  for (const side of [-1, 1]) {
    box(cart, brass, side * 2.67, .39, 0, .16, .35, 1.28);
    for (const x of [-1.35, 1.35]) {
      const wheel = group(cart, x, .21, side * .69);
      cylinder(wheel, navy, 0, 0, 0, .21, .145, .21, 18).rotation.x = Math.PI / 2;
      cylinder(wheel, brass, 0, 0, side * .08, .09, .08).rotation.x = Math.PI / 2;
      box(wheel, cream, 0, .13, side * .087, .057, .09, .03);
      wheels.push(wheel);
    }
  }
  const origins = parts.map(part => part.position.x);
  for (const x of origins) {
    box(scene, steel, x, .27, 1.26, .85, .12, 1.58);
    for (let j = 0; j < 7; j++)
      cylinder(scene, brass, x, .31, .615 + .222 * j, .095, .8).rotation.z = Math.PI / 2;
  }
  function load(t: number) {
    const depart = T.MathUtils.smoothstep(t, 2.4, 3.8);
    cart.position.x = 2.53 * depart;
    wheels.forEach(w => { w.rotation.z = -cart.position.x / .21; });
    parts.forEach((part, i) => {
      const u = T.MathUtils.smoothstep(t - .25 * i, .16, 1.51);
      part.position.set(origins[i]! + cart.position.x, .3975, u * 2.72);
    });
  }
  load(collecting ? 4 : 0);
  return { cart, load };
}

export function steadyFrame(bench: Bench): PlaceFrame {
  const spec = shiftSpec(bench.round, bench.level);
  const run = steadyRun(bench.plan, spec);
  const scene = hall();
  const actions: Action[] = [];
  const tested = bench.tested || bench.complete;
  const count = bench.plan.rings!;
  const mask = occupiedSockets(count, bench.plan.sockets);
  const machines: ReturnType<typeof ringMachine>[] = [];
  for (let i = 0; i < spec.sockets; i++) {
    const x = (i - (spec.sockets - 1) / 2) * 3.17;
    const fitted = !!(mask & (1 << i));
    const socket = group(scene, x, .17, -3.21);
    cylinder(socket, navy, 0, .1, 0, .95, .2, .95, 20);
    cylinder(socket, cream, 0, .23, 0, .85, .065, .85, 20);
    const ring = ringMachine(scene, x, fitted ? -3.21 : -1.69, fitted, false, 1.19);
    ring.machine.position.y = fitted ? .432 : .165;
    ring.machine.name = 'Fusion model ' + (i + 1);
    machines.push(ring);
    wire(scene, [x, -2.22], [x, -.54], fitted ? chargeColour : steel, .21);
    if (!bench.complete && !bench.direct) {
      actions.push({
        ...command('PO10-ring-' + (i + 1),
          fitted ? 'Remove installed ring ' + (i + 1) : 'Roll ring ' + (i + 1) + ' onto a socket',
          () => bench.edit({ rings: count + (fitted ? -1 : 1), sockets: mask ^ (1 << i) }, 'ring sockets'),
          ring.machine),
        selected: fitted,
      });
    }
  }
  belt(scene, 0, 0, 8.7);
  const stop = tested && run.stopped >= 0 ? run.stopped : spec.demand.length - 1;
  const station = (i: number) => bench.complete
    ? (i - (spec.demand.length - 1) / 2) * (spec.demand.length === 3 ? 2 : 1.35)
    : hourX(i, spec.demand.length);
  const stamp = press(scene, station(stop), 0, tested && run.stopped >= 0, bench.complete);
  stamp.stamp.name = 'Hub die';
  if (bench.complete) stamp.root.scale.x = 1.19;
  const parts: T.Group[] = [];
  for (let i = 0; tested && i <= stop; i++) {
    const part = hub(scene, station(i), .4, 0,
      bench.complete && bench.use === 1 ? bench.plays + i : i);
    part.name = 'Shift hub ' + (i + 1);
    if (bench.complete) {
      // The larger hub leaves clearance inside the press and on each roller.
      part.scale.set(1.65, 1.5, 1.5);
      part.position.y = .3975;
      for (let bolt = 0; bolt < 4; bolt++) {
        const a = bolt * Math.PI / 2 + (bench.use === 1 ? bench.plays * .42 : 0);
        cylinder(part, navy, .136 * Math.cos(a), .185, .136 * Math.sin(a), .026, .024);
      }
    } else if (i === run.stopped) part.scale.y = .43;
    parts.push(part);
  }
  let load: ((seconds: number) => void) | undefined;
  if (bench.complete) {
    const carrier = hubCart(scene, parts, bench.use === 2);
    if (bench.use === 2) load = carrier.load;
    if (bench.use === 1) stamp.positionDie(.9075);
    actions.push(
      command('PO10-stamp', 'Stamp different wheel hubs', () => bench.play(1), stamp.root),
      command('PO10-collect', 'Collect the shift’s hubs by cart', () => bench.play(2), carrier.cart),
    );
  } else {
    demandRack(scene, spec.demand, run.supply, bench.tested ? run.stopped : -1);
    if (bench.direct) {
      for (let n = 0; n <= spec.sockets; n++) {
        const option = group(scene, (n - 1.5) * 2.4, 0, 5.51);
        box(option, n === count ? teal : navy, 0, .2, 0, 2.3, .36, 1.58);
        sign(option, n + ' × 2', 0, .43, 0, 2, 280, 1.23);
        actions.push({
          ...command('PO10-count-' + n, n + (n === 1 ? ' ring' : ' rings'),
            () => bench.edit({ rings: n, sockets: (1 << n) - 1 }, 'number'), option),
          selected: n === count,
        });
      }
    }
  }
  let start: number | undefined;
  return {
    scene,
    actions,
    stableRows: true,
    ride: bench.complete && bench.use === 2 ? { subject: parts[Math.floor(parts.length / 2)]!, width: 7, seconds: 4.8 }
      : bench.complete && bench.use === 1 ? { subject: stamp.root, width: 4.9, seconds: 3.25 } : undefined,
    focus: bench.complete ? [.26, .47, 10.45, 9.9] : [0, .47, 10.05, 11.7],
    message: bench.complete
      ? bench.use === 1 ? 'Stamping new hubs. Tap the cart to load them.'
        : bench.use === 2 ? 'Collecting the hubs. Tap the press for a new batch.'
          : run.supply + ' units each hour. Tap the red press to stamp hubs or the cart to collect them.'
      : (bench.direct ? 'Choose a batch of rings.' : 'Tap the fewest fusion rings to cover every gold bar.') +
        ' Each gives 2 per hour. Supply ' + run.supply + '. Demand ' + spec.demand.join(', ') + '.',
    animate(seconds) {
      start ??= seconds;
      const elapsed = seconds - start;
      machines.forEach(machine => machine.animate(seconds));
      if (bench.complete && bench.use === 1) {
        const cycle = elapsed % 1.65;
        const down = T.MathUtils.smoothstep(cycle, .14, .68) - T.MathUtils.smoothstep(cycle, .87, 1.41);
        stamp.positionDie(1.68 - .7725 * down);
      }
      load?.(elapsed);
    },
  };
}

export function beltFrame(bench: Bench): PlaceFrame {
  const spec = beltSpec(bench.round, bench.level);
  const run = beltRun(bench.plan, spec);
  const scene = hall();
  const actions: Action[] = [];
  const tested = bench.tested || bench.complete;
  const step = 6.35 / (spec.hours - 1);
  const cellWidth = Math.min(2.56, step - .09);
  const xAt = (hour: number) => -3.27 + (hour - 1) * step;
  const lanes = [-.52, 3.46];
  const colours = [teal, brass];
  const starts = [bench.plan.first!, bench.plan.second!];
  const feed = -4.7, delivery = 3.87;
  const dock = 4.49, deck = 0.4;
  const rings = Array.from({ length: spec.supply / 2 }, (_, i) =>
    ringMachine(scene, -5.05, -3.32 + i * 1.01, true, false, 0.65),
  );
  const comparisons = group(scene, 0, 2.26, -2.99);
  for (let i = 1; i <= spec.hours; i++) box(scene, navy, xAt(i), .96, -3.14, .18, 1.7, .18);
  comparisons.rotation.x = .60;
  comparisons.name = 'Combined hourly loads';
  for (let hour = 1; hour <= spec.hours; hour++) {
    const col = group(comparisons, xAt(hour), 0, 0);
    const loads = starts.map(start => start === hour ? spec.press : start && start + 1 === hour ? spec.dry : 0);
    const need = run.loads[hour - 1]!;
    const excess = need > spec.supply;
    col.name = 'Hour ' + hour + ': ' + need + ' of ' + spec.supply;
    box(col, excess ? red : navy, 0, .19, 0, cellWidth, .28, 3.87);
    sign(col, 'H' + hour, 0, .37, -1.41, cellWidth - .09, 240, .92);
    if (bench.direct) {
      sign(col, loads.join(' + '), 0, .39, -.08, cellWidth - .09, 260, 1.23);
    } else {
      // Stack the two lanes against the same capacity line. The load
      // colours follow the physical orders so the overlap is visible.
      let unit = 0;
      for (const [lane, load] of loads.entries()) {
        for (let n = 0; n < load; n++, unit++) {
          box(col, colours[lane]!, -.37, .42, .70 - unit * .218, .56, .15, .177);
        }
      }
      for (let n = 0; n < spec.supply; n++) {
        box(col, chargeColour, .37, .42, .70 - n * .218, .56, .15, .177);
      }
      box(col, cream, 0, .55, .81 - spec.supply * .218, cellWidth - .14, .045, .045);
    }
    sign(col, need + ' / ' + spec.supply, 0, .40, 1.36, cellWidth - .09, 292, 1.04);
  }

  const staged: {
    part: T.Group;
    start: number;
    z: number;
    mould?: ReturnType<typeof press>;
    dryer?: T.Group;
  }[] = [];
  for (const [lane, key] of ['first', 'second'].entries()) {
    const start = starts[lane]!;
    const z = lanes[lane]!, colour = colours[lane]!;
    belt(scene, (feed - .23 + delivery + .03) / 2, z, delivery - feed + .26);
    for (let hour = 1; hour <= spec.hours; hour++) {
      const col = group(scene, xAt(hour), 0, z);
      const active = start === hour, drying = !!start && start + 1 === hour;
      if (bench.complete) continue;
      const card = group(col, 0, .33, 1.31);
      card.name = (lane ? 'Gold' : 'Blue') + ' order hour ' + hour;
      card.rotation.x = .21;
      box(card, active ? colour : drying ? steel : navy, 0, 0, 0, cellWidth, .15, 1.54);
      const label = bench.direct
        ? hour === spec.hours ? 'End' : String(hour)
        : active ? 'P ' + spec.press : drying ? 'D ' + spec.dry : hour === spec.hours ? 'End' : 'H' + hour;
      sign(card, label, 0, .11, .01, cellWidth - .15, 247, 1.07);
      if (active) {
        box(card, colour, 0, .1, -.65, cellWidth - .12, .09, .17);
        if (!bench.direct) box(col, colour, step / 2, .43, 1.32, step - cellWidth + .12, .08, .22);
      }
      if (hour < spec.hours) actions.push({
        ...command('PO11-' + key + '-' + hour, 'Order ' + (lane + 1) + ' starts in hour ' + hour,
          () => bench.edit({ [key]: hour }, bench.direct ? 'number' : 'paired belt pieces'), card),
        selected: active,
      });
    }
    if (!bench.complete) box(scene, colour, -5.02, .4, z + 1.31, .23, .19, 1.32);
    let mould: ReturnType<typeof press> | undefined, dryer: T.Group | undefined;
    if (start) {
      mould = press(scene, xAt(start), z, tested && run.stopped === start - 1, true);
      mould.root.name = 'Order ' + (lane + 1) + ' press';
      // The upright posts flank the belt. The die closes on the hub rather
      // than forcing it through a post. The top is clear in the open pose.
      mould.root.rotation.y = Math.PI / 2;
      mould.root.scale.set(1.11, .85, .86);
      mould.positionDie(1.58);
      dryer = group(scene, xAt(start + 1), 0, z);
      dryer.name = 'Order ' + (lane + 1) + ' drying tunnel';
      for (const side of [-1, 1]) box(dryer, colour, 0, .66, side * .52, .83, .68, .13);
      box(dryer, '#a97857', 0, 1.03, 0, .9, .16, 1.17);
      box(dryer, cream, 0, 1.13, 0, .82, .05, .98);
      for (let clip = -1; clip <= 1; clip++) {
        box(dryer, steel, clip * .24, 1.18, 0, .10, .06, .68);
      }
    }
    const style = bench.use === 2 ? bench.plays + lane : lane;
    const part = hub(scene, feed, deck, z, style);
    // Present the hexagon point-first, with the flats alongside the guides.
    if (style % 2) part.rotation.y = Math.PI / 6;
    // A .768 wide hub clears the .8325 press opening and .91 dryer.
    part.scale.set(1.6, 1, 1.6);
    part.name = 'Order ' + (lane + 1) + ' travelling hub';
    staged.push({ part, start, z, mould, dryer });
  }

  // Two belt exits dock into separate slots on a single cart. Hubs remain
  // the same meshes as they roll off the belt, then travel with the deck.
  const cartZ = (lanes[0]! + lanes[1]!) / 2;
  const cart = group(scene, dock, .165, cartZ);
  cart.name = 'Two-hub cart';
  cart.visible = bench.complete;
  box(cart, '#12736c', 0, .18, 0, 1.18, .12, 5.08);
  // The outer rail stays clear of the two loading edges.
  box(cart, amber, .55, .32, 0, .08, .24, 5.01);
  for (const z of [-1.98, 1.98]) box(cart, cream, .54, .46, z, .14, .05, .36);
  const wheels: T.Group[] = [];
  for (const side of [-1, 1]) {
    for (const z of [-1.24, 1.24]) {
      const wheel = group(cart, side * .65, .19, z);
      cylinder(wheel, navy, 0, 0, 0, .19, .14).rotation.z = Math.PI / 2;
      cylinder(wheel, brass, side * .08, 0, 0, .075, .06).rotation.z = Math.PI / 2;
      box(wheel, cream, side * .12, .12, 0, .03, .085, .06);
      wheels.push(wheel);
    }
  }
  for (const z of [-2.48, 0, 2.48])
    box(cart, brass, 0, .30, z, 1.1, .11, .075);

  const tracking = group(scene, 0, 0, cartZ);
  const hourSeconds = 1.45, loadingStart = (spec.hours + 1) * hourSeconds;
  function position(seconds: number, collect: boolean) {
    const travel = T.MathUtils.smoothstep(seconds, loadingStart + 1.25, loadingStart + 3.55) * 2.03;
    const shift = collect ? travel : 0;
    cart.position.z = cartZ + shift;
    wheels.forEach(wheel => { wheel.rotation.x = shift / .19; });
    for (const item of staged) {
      const { part, start, z, mould } = item;
      const time = seconds / hourSeconds - (start - 1);
      const entered = T.MathUtils.smoothstep(time, 0, .44);
      let x = T.MathUtils.lerp(feed, xAt(start), entered);
      if (time >= 1) x = T.MathUtils.lerp(xAt(start), xAt(start + 1), T.MathUtils.smoothstep(time, 1, 1.42));
      if (time >= 2) x = T.MathUtils.lerp(xAt(start + 1), delivery, T.MathUtils.smoothstep(time, 2, 2.54));
      const clamp = T.MathUtils.smoothstep(time, .45, .65) - T.MathUtils.smoothstep(time, .76, .98);
      mould?.positionDie(1.58 - (1.58 - (.64 / .85 + .15)) * clamp);
      if (collect) x = T.MathUtils.lerp(x, dock, T.MathUtils.smoothstep(seconds, loadingStart, loadingStart + 1.07));
      part.position.set(x, deck, z + shift);
    }
    tracking.position.set((staged[0]!.part.position.x + staged[1]!.part.position.x) / 2, 0, cart.position.z);
  }
  if (bench.complete && bench.use) {
    // This is also the outcome shown when animation is disabled.
    position(loadingStart + 4, bench.use === 2);
  } else if (tested && run.stopped >= 0) {
    // Show the actual waiting stage of each order at the failed hour.
    for (const { part, start, mould } of staged) {
      if (start === run.stopped + 1) part.position.x = xAt(start);
      else if (start && start + 1 === run.stopped + 1) part.position.x = xAt(start + 1);
      else if (start && start + 1 < run.stopped + 1) part.position.x = delivery;
      mould?.positionDie(1.58);
    }
  }
  if (bench.complete) {
    const runSwitch = group(scene, -3.36, .19, 1.41);
    box(runSwitch, navy, 0, .15, 0, 2.98, .3, 2.05);
    box(runSwitch, chargeColour, -1.14, .34, 0, .31, .1, 1.63);
    sign(runSwitch, 'Run', .19, .34, 0, 2.01, 212, 1.54);
    actions.push(command('PO11-belts', 'Run both working belts', () => bench.play(1), runSwitch));
    actions.push(command('PO11-moulds', 'Change moulds and assemble a cart', () => bench.play(2), cart));
  }
  return {
    scene, actions,
    stableRows: true,
    ride: bench.complete && bench.use === 2 ? { subject: tracking, width: 7.4, seconds: loadingStart + 4.55 }
      : bench.complete && bench.use === 1 ? { subject: staged[0]!.part, width: 6.5, seconds: loadingStart } : undefined,
    focus: [0, .67, 10.15, 13.4],
    message: bench.complete
      ? bench.use === 1 ? 'The belts are running. Tap the cart to load the hubs.'
        : bench.use === 2 ? 'The cart collects both hubs. Tap Run for another shift.'
          : 'Tap Run to start both belts or tap the green cart to collect the hubs.'
      : bench.tested && run.stopped >= 0
        ? 'Jammed in hour ' + (run.stopped + 1) + ': ' + run.loads[run.stopped] + ' needed, ' + spec.supply + ' available. Move one order.'
        : bench.direct
          ? 'Choose both start hours. Add the two loads in each column, then compare with ' + spec.supply + ' available.'
          : 'Tap a start hour on each belt. Press (P) needs ' + spec.press + ', then dry (D) needs ' + spec.dry +
            '. Fit both orders into ' + spec.supply + ' units each hour.',
    animate(seconds) {
      rings.forEach(ring => ring.animate(seconds));
      if (bench.complete && bench.use) position(seconds, bench.use === 2);
    },
  };
}

export function restFrame(bench: Bench): PlaceFrame {
  const spec = restSpec(bench.round, bench.level);
  const run = restRun(bench.plan, spec);
  const scene = hall();
  const actions: Action[] = [];
  const tested = bench.tested || bench.complete;
  const stop = run.hours.find(h => h.short);
  const connected = !!bench.plan.connected;
  const servicing = bench.complete && bench.use === 1;
  const preview = bench.complete && bench.use === 2;
  const extra = 2 + bench.plays % 3;
  const stored = tested ? run.stored : spec.start;
  const rings = [
    ringMachine(scene, -4, -3.22, true, false, 1.27),
    ringMachine(scene, -1.35, -3.22, true, false, 1.27),
  ];
  for (const ring of rings) ring.machine.position.y = .165;
  const shutter = rings[1]!.shutter;
  shutter.name = 'Rest shutter';
  const pause = group(rings[1]!.machine, 0, 1.36, 0);
  for (const x of [-.16, .16]) box(pause, cream, x, 0, 0, .14, .05, .48);
  const store = bank(scene, 2.94, -3.24, stored, 0, connected);
  store.store.position.y = .165;
  const switchboard = group(store.store, 0, .29, 1.22);
  box(switchboard, connected ? teal : red, 0, .12, 0, 4.03, .24, 1.43);
  sign(switchboard, connected ? 'Bank on' : 'Bank off', 0, .31, 0, 3.69, 422, 1.16);
  const levels = Array.from({ length: 7 }, (_, n) => {
    const label = group(scene, 2.94, 1.91, -3.62);
    label.rotation.x = .53;
    label.name = 'Bank level ' + n;
    sign(label, n + ' stored', 0, 0, 0, 3.52, 422, 1.02);
    return label;
  });
  function showBank(n: number) {
    store.show(n);
    levels.forEach((face, i) => { face.visible = n === i; });
  }
  showBank(stored);
  if (!bench.complete) actions.push({
    ...command('PO12-bank', connected ? 'Disconnect the bank' : 'Connect the bank',
      () => bench.edit({ connected: Number(!connected) }, 'bank cable'), store.store),
    selected: connected,
  });
  for (const x of [-4, -1.35, 2.94]) {
    wire(scene, [x, -2.76], [x, .13], x === 2.94 && !connected ? steel : chargeColour, .21);
  }
  belt(scene, 0, .56, 9.52);
  // Leave the service trolley visible along the full length of its aisle.
  const pressModel = press(scene, -3.52, .56, !!(tested && stop));
  const part = hub(scene, -3.52, .4, .56);
  part.visible = tested;
  if (stop) part.scale.y = .5;

  // Gold is the load. Green is generation. Each hour retains its own
  // outcome so a resting ring and its effect remain visible after playback.
  const highlights: T.Group[] = [];
  for (const [i, need] of spec.demand.entries()) {
    const hour = i + 1;
    const resting = bench.plan.rest === hour;
    const info = run.hours[i];
    const column = group(scene, (i - 1) * 3.36, 0, 2.94);
    const background = tested && info?.short ? red : resting ? '#a54d36' : navy;
    box(column, background, 0, .24, 0, 3.23, .31, 3.46);
    // A raised tab belongs to its hour, including the top edge above the title.
    if (!bench.complete && !bench.direct && hour < 3)
      box(column, resting ? red : teal, 0, .57, -1.67, 3.23, .35, .35);
    const title = hour === 3 ? 'Run 3' : resting ? 'Rest ' + hour : 'Hour ' + hour;
    sign(column, title, 0, .48, -1.05, 2.96, 374, .99);
    for (let j = 0; j < need; j++)
      box(column, amber, -1.03 + j * .67, .5, -.24, .56, .19, .36);
    for (let j = 0; j < (resting ? 2 : 4); j++)
      box(column, chargeColour, -1.03 + j * .67, .5, .25, .56, .19, .36);
    const result = !tested ? 'Need ' + need : !info ? 'Wait' : info.short ? 'Short ' + info.short : 'Bank ' + info.after;
    const reading = group(column, 0, .51, 1.06);
    reading.name = !info && tested ? 'Hour ' + hour + ' pending' : result;
    sign(reading, result, 0, 0, 0, 2.96, 370, 1);
    const cursor = group(column, 0, .48, -1.66);
    box(cursor, cream, 0, .02, 0, 2.96, .1, .11);
    highlights.push(cursor);
    if (!bench.complete && hour < 3) {
      let target = column;
      if (bench.direct) {
        target = group(scene, i ? 2.4 : -2.4, .18, 5.63);
        box(target, resting ? red : navy, 0, .17, 0, 4.61, .34, 1.54);
        sign(target, hour === 1 ? '2 · 4 · 4' : '4 · 2 · 4', 0, .4, 0, 4.26, 490, 1.23);
      }
      const label = bench.direct ? 'Make ' + (hour === 1 ? '2, 4, 4' : '4, 2, 4') + ' units' : 'Rest one ring in hour ' + hour;
      actions.push({
        ...command('PO12-rest-' + hour, label,
          () => bench.edit({ rest: hour }, bench.direct ? 'generation sequence' : 'service shutter'), target),
        selected: resting,
      });
    }
  }

  const trolleyModel = group(scene, servicing ? -1.35 : 4.12, .165, -.67);
  trolleyModel.name = 'Service trolley';
  trolleyModel.visible = bench.complete;
  trolleyModel.scale.setScalar(1.18);
  box(trolleyModel, amber, 0, .37, 0, 1.64, .26, .9);
  box(trolleyModel, teal, .3, .72, 0, .72, .48, .7);
  box(trolleyModel, cream, .3, .76, .36, .4, .1, .05);
  box(trolleyModel, cream, .3, .76, .36, .1, .4, .05);
  cylinder(trolleyModel, steel, -.45, .58, 0, .28, .16);
  cylinder(trolleyModel, brass, -.45, .72, 0, .2, .13);
  const wheels: T.Group[] = [];
  for (const side of [-1, 1]) for (const x of [-.52, .52]) {
    const wheel = group(trolleyModel, x, .24, side * .44);
    cylinder(wheel, navy, 0, 0, 0, .24, .12).rotation.x = Math.PI / 2;
    box(wheel, cream, .08, 0, side * .07, .16, .07, .025);
    wheels.push(wheel);
  }
  if (bench.complete) {
    const balcony = group(scene, 0, .17, 5.68);
    box(balcony, teal, 0, .18, 0, 6.4, .35, 1.51);
    sign(balcony, preview ? '4 made · ' + extra + ' used' : 'Try hour 4', 0, .41, 0, 6.03, 743, 1.21);
    actions.push(
      command('PO12-maintenance-cart', 'Take the maintenance trolley to the resting ring', () => bench.play(1), trolleyModel),
      command('PO12-extra-hour', 'Try another hour on the spare balcony', () => bench.play(2), balcony),
    );
  }

  function showHour(hour: number) {
    const resting = servicing || (!preview && hour > 0 && bench.plan.rest === hour);
    rings[1]!.setState(true, resting);
    pause.visible = resting;
    highlights.forEach((cursor, i) => { cursor.visible = i + 1 === hour; });
  }
  const finalHour = preview ? 4 : servicing ? bench.plan.rest! : tested ? stop?.hour ?? 3 : bench.plan.rest!;
  showHour(finalHour);
  // Follow just a fraction of the trolley travel. The next playable object
  // (hour four) must stay in frame throughout the approach and return.
  const serviceView = group(scene, 0, 0, .38);
  let start: number | undefined;
  return {
    scene,
    actions,
    stableRows: true,
    ride: servicing ? { subject: serviceView, width: serviceWidth, seconds: 4.3 } : undefined,
    focus: [0, .75, 10.35, 12.3],
    message: bench.complete
      ? preview
        ? 'Hour 4 would leave ' + Math.min(6, run.stored + 4 - extra) + ' stored. Tap again to change the load.'
        : servicing ? 'The red shutter marks the resting ring. Tap hour 4 to try a new load.'
          : 'Tap the trolley for service or try hour 4.'
      : (bench.direct ? 'Pick a supply row.' : 'Tap hour 1 or 2 to rest a ring.') +
        (connected ? '' : ' Tap Bank off to connect.') + ' Finish with ' + spec.minimum + ' or more stored.' +
        (bench.helped ? '' : ' Each ring gives 2 green. Gold shows need.'),
    animate(t) {
      start ??= t;
      const elapsed = t - start;
      if (tested && !servicing && !preview) {
        const index = Math.min(run.hours.length, Math.floor(elapsed / 1.5));
        showHour(Math.min(run.hours.length, index + 1));
        showBank(index === 0 ? spec.start : run.hours[index - 1]!.after);
      }
      rings.forEach(ring => ring.animate(elapsed));
      if (servicing) {
        const distance = 5.47 * T.MathUtils.smoothstep(elapsed, .25, 3.28);
        trolleyModel.position.x = 4.12 - distance;
        serviceView.position.x = serviceViewX(trolleyModel.position.x);
        wheels.forEach(wheel => { wheel.rotation.z = distance / (.24 * trolleyModel.scale.x); });
      }
      if (preview) pressModel.positionDie(.91 - .12 * Math.sin(elapsed * 2) ** 2);
    },
  };
}
