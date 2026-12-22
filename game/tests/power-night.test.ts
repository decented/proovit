import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { Box3, Color, Mesh } from 'three';
import type { Bench, Brief, Plan } from '../src/worlds/valley/bay/glasshouse/types';
import type { PlaceFrame } from '../src/worlds/valley/contract';
import { night, nightBankResult } from '../src/worlds/valley/power/night';
import {
  beltRun,
  beltSpec,
  chargeRun,
  chargeSpec,
  restRun,
  restSpec,
  rideRun,
  rideSpec,
  steadyRun,
  shiftSpec,
  walks,
  walkSpec,
} from '../src/worlds/valley/power/night-model';

function job(id: string) {
  return night[id]!;
}

function play(brief: Brief) {
  const bench: Bench = {
    plan: brief.initial(0, 1),
    level: 1,
    round: 0,
    direct: false,
    tested: false,
    complete: false,
    helped: false,
    use: 0,
    plays: 0,
    edit(patch) {
      bench.plan = { ...bench.plan, ...patch };
      bench.tested = false;
    },
    play(use) {
      bench.use = use;
      bench.plays++;
    },
  };
  function view<T>(read: (frame: PlaceFrame) => T) {
    const frame = brief.frame(bench);
    try {
      return read(frame);
    } finally {
      frame.scene.traverse((obj) => {
        if (!(obj instanceof Mesh)) return;
        obj.geometry.dispose();
        for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) mat.dispose();
      });
    }
  }
  function tap(id: string) {
    view((frame) => {
      const action = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
      expect(action, id).toBeDefined();
      expect(action!.disabled, id).toBeFalsy();
      action!.run();
    });
  }
  function appearance() {
    return view((frame) => {
      const signature = createHash('sha256');
      frame.scene.updateMatrixWorld(true);
      frame.scene.traverseVisible((obj) => {
        if (!(obj instanceof Mesh)) return;
        signature.update(obj.geometry.type);
        signature.update(obj.matrixWorld.elements.map((n) => n.toFixed(3)).join(','));
        for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) {
          if ('color' in material && material.color instanceof Color)
            signature.update(material.color.getHexString());
        }
      });
      return signature.digest('hex');
    });
  }
  return { bench, tap, view, appearance, check: () => brief.check(bench.plan, bench.round, bench.level) };
}

describe('Power Planet night and future factory', () => {
  it('charges only the empty cells and uses extra generation at the fountain', () => {
    const spec = chargeSpec(0, 1);
    expect(spec).toEqual({ start: 4, production: 5, house: 2, fountain: 1 });
    expect(chargeRun({ charge: 3, fountain: 0 }, spec)).toMatchObject({
      spill: 1,
      stored: 6,
      storage: false,
      energy: true,
      ok: false,
    });
    const exact = { charge: 2, fountain: 1 };
    expect(job('PO07').check(exact, 0, 1)).toMatchObject({
      ok: true,
      skills: { energy: true, storage: true },
    });
    expect(nightBankResult('PO07', exact, 0, 1)).toEqual({ start: 4, end: 6 });
    expect(nightBankResult('PO07', { charge: 3, fountain: 0 }, 0, 1)).toBeUndefined();
    expect(job('PO07').check({ charge: 3, fountain: 2 }, 1, 1).ok).toBe(true);
  });

  it('reserves two cells for the walk and prevents a third ride from taking them', () => {
    const spec = rideSpec(0, 1);
    expect(rideRun({ reserve: 2, rides: 3 }, spec)).toMatchObject({
      ok: false,
      completed: 2,
      stored: 2,
      lamps: false,
      charge: [6, 4, 2],
    });
    expect(rideRun({ reserve: 0, rides: 3 }, spec)).toMatchObject({
      ok: false,
      completed: 3,
      stored: 0,
      lamps: false,
    });
    expect(rideRun({ reserve: 2, rides: 2 }, spec)).toMatchObject({
      ok: true,
      stored: 0,
      charge: [6, 4, 2, 0],
      lamps: true,
    });
    expect(rideRun({ reserve: 2, rides: 1 }, spec)).toMatchObject({ ok: false, groups: false, energy: true });
    expect(nightBankResult('PO08', { reserve: 2, rides: 2 }, 0, 1)).toEqual({ start: 6, end: 0 });
  });

  it('lights a shared arch only once and accepts any two connected lanes within the bank', () => {
    const spec = walkSpec(0, 1);
    const direct = { north: 1, south: 1, shortcut: 0, order: 0 };
    expect(walks(direct, spec)).toMatchObject({
      ok: false,
      direction: true,
      sums: false,
      powered: ['N0', 'N1', 'N2', 'S0', 'S1'],
    });
    const fork = { north: 2, south: 2, shortcut: 1, order: 0 };
    expect(walks({ ...fork, shortcut: 0 }, spec).distinct).toHaveLength(6);
    expect(walks(fork, spec)).toMatchObject({
      ok: true,
      distinct: ['C0', 'C1', 'NF0', 'NF1', 'Q0'],
      stored: 0,
    });
    expect(walks({ ...fork, order: 1 }, spec).distinct).toEqual(['C0', 'C1', 'Q0', 'NF0', 'NF1']);
    expect(nightBankResult('PO09', fork, 0, 1)).toEqual({ start: 5, end: 0 });
    expect(nightBankResult('PO09', direct, 1, 1)).toEqual({ start: 6, end: 0 });
    expect(nightBankResult('PO09', fork, 1, 1)).toEqual({ start: 6, end: 1 });
  });

  it('sizes a steady shift for its peak, rather than its total energy', () => {
    const spec = shiftSpec(0, 1);
    expect(spec.demand).toEqual([3, 5, 4]);
    expect(steadyRun({ rings: 2 }, spec)).toMatchObject({ supply: 4, stopped: 1, minimum: 3, ok: false });
    expect(steadyRun({ rings: 3 }, spec)).toMatchObject({ supply: 6, spare: [3, 1, 2], ok: true });
    expect(steadyRun({ rings: 3 }, shiftSpec(1, 1))).toMatchObject({ data: true, groups: false, ok: false });
    expect(job('PO10').check({ rings: 2 }, 1, 1).ok).toBe(true);
  });

  it('staggering two linked orders works in either order and demands an appropriate gap', () => {
    const spec = beltSpec(0, 1);
    expect(beltRun({ first: 1, second: 1 }, spec)).toMatchObject({ loads: [6, 2, 0], stopped: 0, ok: false });
    expect(beltRun({ first: 1, second: 2 }, spec)).toMatchObject({ loads: [3, 4, 1], stopped: -1, ok: true });
    expect(beltRun({ first: 2, second: 1 }, spec).ok).toBe(true);
    expect(beltRun({ first: 1, second: 2 }, beltSpec(1, 1)).ok).toBe(false);
    expect(beltRun({ first: 1, second: 3 }, beltSpec(1, 1)).ok).toBe(true);
  });

  it('stops whole loads on a short hour, preserves disconnected cells, and recharges after maintenance', () => {
    const spec = restSpec(0, 1);
    const early = restRun({ rest: 1, connected: 1 }, spec);
    expect(early).toMatchObject({
      ok: false,
      stored: 1,
      hours: [{ hour: 1, before: 1, after: 1, short: 1 }],
    });
    const disconnected = restRun({ rest: 2, connected: 0 }, spec);
    expect(disconnected.ok).toBe(false);
    expect(disconnected.hours[1]).toMatchObject({ before: 1, after: 1, short: 1 });
    const late = restRun({ rest: 2, connected: 1 }, spec);
    expect(late).toMatchObject({ ok: true, stored: 1 });
    expect(late.hours.map((h) => h.generation)).toEqual([4, 2, 4]);
    expect(late.hours.map((h) => h.after)).toEqual([1, 0, 1]);
  });

  it('gives brief contextual rest hints without selecting the solution', () => {
    const brief = job('PO12');
    const game = play(brief);
    const hint = () => brief.hint(game.bench);
    const initial = hint();
    expect(initial).toMatch(/compare/i);
    game.tap('PO12-rest-1');
    const disconnected = hint();
    expect(disconnected).toMatch(/bank/i);
    game.tap('PO12-bank');
    const connected = hint();
    expect(connected).toMatch(/cells|shortfall/i);
    game.bench.tested = true;
    const checked = hint();
    expect(checked).toMatch(/stored|gap/i);
    expect(new Set([initial, disconnected, connected, checked]).size).toBe(4);
    for (const text of [initial, disconnected, connected, checked]) {
      expect(text.length).toBeLessThanOrEqual(65);
      expect(text).not.toMatch(/(?:hour|rest)\s+(?:1|2|one|two|first|second)\b/i);
    }
    // The prompts address what is missing, without selecting either hour
    // or rewarding the learner for already guessing the correct answer.
    game.bench.tested = false;
    game.tap('PO12-rest-2');
    expect(hint()).toBe(connected);
    game.bench.tested = true;
    expect(hint()).toBe(checked);
    game.tap('PO12-bank');
    expect(hint()).toBe(disconnected);
  });
});

const actionCases = [
  {
    id: 'PO07',
    wrong: ['PO07-charge', 'PO07-charge', 'PO07-charge'],
    repair: ['PO07-uncharge', 'PO07-fountain'],
    free: ['PO07-jets', 'PO07-flags'],
  },
  {
    id: 'PO08',
    wrong: ['PO08-hold-2', 'PO08-ticket-3'],
    repair: ['PO08-ticket-2'],
    free: ['PO08-front-seat', 'PO08-parade'],
  },
  {
    id: 'PO09',
    wrong: ['PO09-north-1', 'PO09-south-1'],
    repair: ['PO09-north-2', 'PO09-south-2', 'PO09-shortcut'],
    free: ['PO09-lantern-walk', 'PO09-parade'],
  },
  {
    id: 'PO10',
    wrong: ['PO10-ring-1', 'PO10-ring-2'],
    repair: ['PO10-ring-3'],
    free: ['PO10-stamp', 'PO10-collect'],
  },
  {
    id: 'PO11',
    wrong: ['PO11-first-1', 'PO11-second-1'],
    repair: ['PO11-second-2'],
    free: ['PO11-belts', 'PO11-moulds'],
  },
  {
    id: 'PO12',
    wrong: ['PO12-rest-1', 'PO12-bank'],
    repair: ['PO12-rest-2'],
    free: ['PO12-maintenance-cart', 'PO12-extra-hour'],
  },
] as const;

it.each(actionCases)(
  '$id responds to a wrong physical construction, a repair and two distinct uses',
  ({ id, wrong, repair, free }) => {
    const game = play(job(id));
    for (const act of wrong) game.tap(act);
    expect(game.check().ok).toBe(false);
    game.bench.tested = true;
    const wrongScene = game.appearance();
    for (const act of repair) game.tap(act);
    expect(game.check().ok).toBe(true);
    game.bench.complete = true;
    const restored = game.appearance();
    expect(restored).not.toBe(wrongScene);
    game.tap(free[0]);
    const first = game.appearance();
    expect(first).not.toBe(restored);
    game.tap(free[1]);
    expect(game.appearance()).not.toBe(first);
    expect(game.bench).toMatchObject({ use: 2, plays: 2 });
  },
);

it('direct selectors edit the same valid plans as the physical tools', () => {
  const charge = play(job('PO07'));
  charge.bench.direct = true;
  charge.tap('PO07-charge-more');
  charge.tap('PO07-charge-more');
  charge.tap('PO07-fountain');
  expect(charge.check().ok).toBe(true);
  const rides = play(job('PO08'));
  rides.bench.direct = true;
  for (const id of ['PO08-reserve-more', 'PO08-reserve-more', 'PO08-rides-more', 'PO08-rides-more'])
    rides.tap(id);
  expect(rides.check().ok).toBe(true);
  const paths = play(job('PO09'));
  paths.bench.direct = true;
  paths.tap('PO09-north-2');
  paths.tap('PO09-south-2');
  paths.tap('PO09-shortcut');
  expect(paths.check().ok).toBe(true);
  const shift = play(job('PO10'));
  shift.bench.direct = true;
  shift.tap('PO10-count-3');
  expect(shift.check().ok).toBe(true);
  const schedule = play(job('PO11'));
  schedule.bench.direct = true;
  schedule.tap('PO11-first-2');
  schedule.tap('PO11-second-1');
  expect(schedule.check().ok).toBe(true);
  const rest = play(job('PO12'));
  rest.bench.direct = true;
  rest.tap('PO12-rest-2');
  rest.tap('PO12-bank');
  expect(rest.check().ok).toBe(true);
});

it('each later problem has at least one feasible whole-piece plan without another place or linked save', () => {
  for (const level of [1, 2, 3]) {
    for (const round of [0, 1, 2]) {
      const cs = chargeSpec(round, level),
        rs = rideSpec(round, level),
        bs = beltSpec(round, level);
      const possible: Record<string, Plan[]> = { PO07: [], PO08: [], PO09: [], PO10: [], PO11: [], PO12: [] };
      for (let charge = 0; charge <= cs.production - cs.house; charge++) {
        for (const fountain of [0, cs.fountain]) possible.PO07!.push({ charge, fountain });
      }
      for (let reserve = 0; reserve <= rs.start; reserve++) {
        for (let rides = 0; rides <= 6; rides++) possible.PO08!.push({ reserve, rides });
      }
      for (const north of [1, 2])
        for (const south of [1, 2])
          for (const shortcut of [0, 1])
            for (const order of [0, 1]) possible.PO09!.push({ north, south, shortcut, order });
      for (let rings = 0; rings <= shiftSpec(round, level).sockets; rings++) possible.PO10!.push({ rings });
      for (let first = 1; first < bs.hours; first++)
        for (let second = 1; second < bs.hours; second++) possible.PO11!.push({ first, second });
      for (const rest of [1, 2]) for (const connected of [0, 1]) possible.PO12!.push({ rest, connected });
      for (const [id, candidates] of Object.entries(possible)) {
        expect(
          candidates.some((p) => job(id).check(p, round, level).ok),
          `${id}: level ${level}, round ${round}`,
        ).toBe(true);
      }
    }
  }
});

it('keeps tapped fusion sockets distinct and falls back to an older saved count', () => {
  const game = play(job('PO10'));
  const selected = () => game.view(f => f.actions.map(a => a.selected));
  game.tap('PO10-ring-3');
  expect(selected()).toEqual([false, false, true]);
  game.tap('PO10-ring-1');
  expect(selected()).toEqual([true, false, true]);
  game.tap('PO10-ring-3');
  expect(game.bench.plan).toEqual({ rings: 1, sockets: 1 });
  game.bench.plan = { rings: 2 };
  expect(selected()).toEqual([true, true, false]);
  game.bench.plan = { rings: 2, sockets: 7 };
  expect(selected()).toEqual([true, true, false]);
  game.bench.direct = true;
  game.tap('PO10-count-3');
  expect(game.check().ok).toBe(true);
});

it.each([[0, 1, 3], [2, 2, 4]])('stamps then transports the same hubs in shift %i', (round, level, hours) => {
  const game = play(job('PO10'));
  Object.assign(game.bench, { round, level, complete: true, plan: { rings: 3 } });
  game.tap('PO10-stamp');
  game.view(frame => {
    const die = frame.scene.getObjectByName('Hub die')!;
    const part = frame.scene.getObjectByName('Shift hub ' + hours)!;
    const box = (o: typeof die) => new Box3().setFromObject(o, true);
    frame.scene.updateMatrixWorld(true);
    const shaft = frame.scene.getObjectByName('Hub piston')!;
    let highest = 0;
    let smallest = Infinity;
    for (let i = 0; i <= 100; i++) {
      frame.animate!(i / 60);
      const gap = box(die).min.y - box(part).max.y;
      expect(gap).toBeGreaterThan(-.00001);
      expect(box(shaft).min.y).toBeCloseTo(die.position.y, 5);
      expect(box(shaft).max.y).toBeCloseTo(2.26, 5);
      highest = Math.max(gap, highest);
      smallest = Math.min(gap, smallest);
    }
    expect(highest).toBeGreaterThan(.75);
    expect(smallest).toBeCloseTo(0, 5);
  });
  game.tap('PO10-collect');
  game.view(frame => {
    const cart = frame.scene.getObjectByName('Hub cart')!;
    const parts = frame.scene.children.filter(o => o.name.startsWith('Shift hub'));
    const parked = parts.map(p => p.position.clone());
    expect(parts).toHaveLength(hours);
    expect(parked.every(p => p.z === cart.position.z)).toBe(true);
    frame.animate!(0);
    expect(parts.every(p => p.position.z === 0)).toBe(true);
    expect(cart.position.x).toBe(0);
    for (let i = 1; i <= 240; i++) {
      const prev = parts.map(p => p.position.clone());
      frame.animate!(i / 60);
      parts.forEach((part, j) => {
        expect(part.position.distanceTo(prev[j]!)).toBeLessThan(.055);
        if (cart.position.x > 0) {
          expect(part.position.z).toBe(cart.position.z);
          expect(part.position.x - cart.position.x).toBeCloseTo(parked[j]!.x - 2.53, 5);
        }
      });
    }
    expect(parts.map(p => p.position)).toEqual(parked);
  });
});

it('makes a stalled rest and a successful bank draw visible without counting a failed spend', () => {
  const game = play(job('PO12'));
  game.tap('PO12-rest-1');
  game.tap('PO12-bank');
  game.bench.tested = true;
  game.view(frame => {
    expect(frame.scene.getObjectByName('Short 1')?.visible).toBe(true);
    expect(frame.scene.getObjectByName('Hour 2 pending')).toBeDefined();
    expect(frame.scene.getObjectByName('Bank level 1')?.visible).toBe(true);
    expect(frame.scene.getObjectByName('Rest shutter')?.visible).toBe(true);
  });
  game.tap('PO12-rest-2');
  game.bench.complete = true;
  game.view(frame => {
    const shutter = frame.scene.getObjectByName('Rest shutter')!;
    const zero = frame.scene.getObjectByName('Bank level 0')!;
    expect(shutter.visible).toBe(false);
    expect(zero.visible).toBe(false);
    frame.animate!(0);
    expect(shutter.visible).toBe(false);
    frame.animate!(1.6);
    expect(shutter.visible).toBe(true);
    frame.animate!(3.1);
    expect(shutter.visible).toBe(false);
    expect(zero.visible).toBe(true);
    frame.animate!(4.6);
    expect(frame.scene.getObjectByName('Bank level 1')!.visible).toBe(true);
  });
});

it('keeps the service trolley in its aisle and preserves the completed bank during an extra hour', () => {
  const game = play(job('PO12'));
  game.tap('PO12-rest-2');
  game.tap('PO12-bank');
  game.bench.complete = true;
  game.tap('PO12-maintenance-cart');
  game.view(frame => {
    const cart = frame.scene.getObjectByName('Service trolley')!;
    const parked = cart.position.clone();
    const shutter = frame.scene.getObjectByName('Rest shutter')!;
    expect(shutter.visible).toBe(true);
    frame.animate!(0);
    expect(cart.position.x - parked.x).toBeGreaterThan(5);
    for (let i = 1; i <= 240; i++) {
      const x = cart.position.x;
      frame.animate!(i / 60);
      expect(Math.abs(cart.position.x - x)).toBeLessThan(.07);
      expect(shutter.visible).toBe(true);
      expect(cart.position.z).toEqual(parked.z);
    }
    expect(cart.position.distanceTo(parked)).toBeLessThan(.0001);
  });
  const outputs = new Set<string>();
  for (let i = 0; i < 3; i++) {
    game.tap('PO12-extra-hour');
    game.view(frame => {
      outputs.add(frame.message!);
      expect(frame.scene.getObjectByName('Bank level 1')!.visible).toBe(true);
      expect(frame.scene.getObjectByName('Rest shutter')!.visible).toBe(false);
    });
  }
  expect(outputs.size).toBe(3);
});

it('keeps planned cells separate from stored energy until the roof is tested', () => {
  const game = play(job('PO07'));
  const charge = () => game.view(frame => Array.from({ length: 6 }, (_, i) =>
    frame.scene.getObjectByName('Charge ' + (i + 1))!.visible));
  expect(charge()).toEqual([true, true, true, true, false, false]);
  game.tap('PO07-charge');
  game.tap('PO07-charge');
  game.tap('PO07-fountain');
  expect(charge().filter(Boolean)).toHaveLength(4);
  game.bench.tested = true;
  expect(charge().filter(Boolean)).toHaveLength(6);
});

it('explains the belt shortage and changes the clue as the starts move', () => {
  const brief = job('PO11');
  const { bench, tap } = play(brief);
  expect(brief.hint(bench)).toMatch(/each belt/);
  tap('PO11-first-1');
  tap('PO11-second-1');
  bench.tested = true;
  const error = brief.check(bench.plan, 0, 1);
  expect(error.feedback).toMatch(/hour 1.*6.*4/i);
  expect((error.feedback + brief.hint(bench)).length).toBeLessThan(90);
  expect(brief.hint(bench)).toMatch(/drying/);
  tap('PO11-first-2');
  expect(brief.hint(bench)).toMatch(/add/i);
  expect(brief.check(bench.plan, 0, 1).ok).toBe(true);
});

it.each([
  ['PO10', 'PO10-collect'], ['PO11', 'PO11-moulds'], ['PO12', 'PO12-maintenance-cart'],
])('follows the moving load on %s only during free play', (id, action) => {
  const game = play(job(id));
  game.view(frame => expect(frame.ride).toBeUndefined());
  game.bench.plan = id === 'PO10' ? { rings: 3 } : id === 'PO11' ? { first: 1, second: 2 } : { rest: 2, connected: 1 };
  game.bench.complete = true;
  game.tap(action);
  game.view(frame => {
    expect(frame.ride!.width).toBeLessThan(frame.focus![2]);
    frame.animate!(0);
    const start = frame.ride!.subject.position.clone();
    frame.animate!(frame.ride!.seconds - .25);
    const travel = frame.ride!.subject.position.distanceTo(start);
    if (id === 'PO12') {
      expect(start.x).toBeGreaterThan(0);
      expect(frame.ride!.subject.position.x).toBeLessThan(0);
      // Check the actual subject and width wired to the moving camera.
      for (let i = 0; i <= 43; i++) {
        const time = i / 10;
        frame.animate!(time);
        const t = Math.min(1, time / .946, (4.3 - time) / .946);
        const r = t * t * (3 - 2 * t);
        const pitch = .83 - .26 * r;
        const width = 10.35 + (frame.ride!.width - 10.35) * r;
        const focal = 844 * .89;
        const distance = width / 298 * focal + 6.15 * width / 10.35 * Math.cos(pitch) + .37;
        const depth = distance - (4.67 - .75 + .37 * r) * Math.cos(pitch) - .16 * Math.sin(pitch);
        const edge = 4.975 + Math.abs(frame.ride!.subject.position.x * r);
        expect(edge * focal / depth).toBeLessThanOrEqual(155);
      }
    } else expect(travel).toBeGreaterThan(2);
  });
});
