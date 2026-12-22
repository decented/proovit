import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { sources } from '../src/worlds/valley/power/sources';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';

function setup(id: string, round = 0, level = 1) {
  const brief = sources[id]!;
  const history: string[] = [];
  const bench: Bench = {
    plan: brief.initial(round, level),
    round,
    level,
    direct: false,
    tested: false,
    helped: false,
    complete: false,
    use: 0,
    plays: 0,
    edit(patch: Plan, tool?: string) {
      Object.assign(this.plan, patch);
      if (tool) history.push(tool);
    },
    play(use) {
      this.use = use;
      this.plays++;
    },
  };
  function view<T>(read: (frame: ReturnType<typeof brief.frame>) => T): T {
    const frame = brief.frame(bench);
    try {
      return read(frame);
    } finally {
      disposeScene(frame.scene);
    }
  }
  return {
    brief,
    bench,
    view,
    history,
    label: (id: string) => view(frame => frame.actions.find(a => a.id === id)?.label),
    check: () => brief.check(bench.plan, round, level),
    take(id: string) {
      view((frame) => {
        const action = frame.actions.find((action) => action.id === id);
        expect(action, id).toBeDefined();
        expect(action?.object).toBeDefined();
        expect(action?.disabled).toBeFalsy();
        action!.run();
      });
    },
    uses() {
      bench.complete = true;
      return view((frame) => frame.actions.map((action) => action.id));
    },
  };
}

describe('Solar and wind source jobs', () => {
  it('tests joined wash and rinse hours individually, keeping time evidence distinct', () => {
    const game = setup('PO01');
    game.take('PO01-start-9');
    expect(game.check()).toMatchObject({
      ok: false,
      skills: { time: true, energy: false },
      feedback: expect.stringContaining('9 am'),
    });
    game.take('PO01-start-12');
    expect(game.check()).toMatchObject({ ok: false, skills: { time: false, energy: false } });
    game.bench.direct = true;
    game.take('PO01-timer-less');
    game.take('PO01-timer-less');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('12 pm') });
    expect(game.history).toEqual(['drums', 'drums', 'digital timer', 'digital timer']);
    expect(game.uses()).toEqual(['PO01-hang-flags', 'PO01-send-flags']);
    game.take('PO01-hang-flags');
    game.take('PO01-send-flags');
    expect(game.bench.plays).toBe(2);
  });

  it('reads both roof hours and accepts a different pair on the later roof', () => {
    const game = setup('PO02');
    game.take('PO02-face-0');
    game.take('PO02-face-1');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('afternoon') });
    game.take('PO02-face-2');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('exactly two') });
    game.bench.direct = true;
    game.take('PO02-print-1');
    expect(game.check()).toMatchObject({ ok: true, skills: { data: true } });
    expect(game.uses()).toEqual(['PO02-dry-seeds', 'PO02-winter-sun']);
    const later = setup('PO02', 1);
    later.take('PO02-face-0');
    later.take('PO02-face-1');
    expect(later.check().ok).toBe(true);
  });

  it('subtracts the change in battery charge, not the final stored amount', () => {
    const game = setup('PO03');
    game.take('PO03-plug-2');
    expect(game.check()).toMatchObject({
      ok: false,
      feedback: expect.stringContaining('1 energy unit is loose'),
    });
    game.take('PO03-plug-4');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('1 more') });
    game.bench.direct = true;
    game.take('PO03-ledger-less');
    expect(game.check()).toMatchObject({ ok: true, skills: { sums: true, energy: true } });
    expect(game.uses()).toEqual(['PO03-stitch', 'PO03-rewire']);
  });

  it('keeps whole strokes, individual hour supply and deadline independent', () => {
    const game = setup('PO04');
    game.take('PO04-hour-9');
    game.take('PO04-hour-11');
    expect(game.check()).toMatchObject({
      ok: false,
      skills: { groups: true, time: true, energy: false },
      feedback: expect.stringContaining('9 am the piston has only 1 energy unit.'),
    });
    game.bench.tested = true;
    expect(game.label('PO04-hour-11')).toContain('Skip');
    game.bench.direct = true;
    expect(game.label('PO04-energy-1')).toContain('stopped');
    expect(game.label('PO04-energy-3')).toContain('skipped');
    game.bench.direct = false;
    game.bench.tested = false;
    game.take('PO04-hour-9');
    game.take('PO04-hour-12');
    expect(game.check()).toMatchObject({ ok: false, skills: { groups: true, time: false, energy: false } });
    game.take('PO04-hour-12');
    game.bench.direct = true;
    game.take('PO04-energy-2');
    expect(game.check()).toMatchObject({ ok: true, skills: { groups: true, time: true, energy: true } });
    expect(game.uses()).toEqual(['PO04-float-leaf', 'PO04-move-trough']);
  });

  it('predicts room for the incoming stroke with both over- and under-release feedback', () => {
    const game = setup('PO05');
    game.take('PO05-release-1');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('1 litre spills') });
    game.take('PO05-release-3');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('5 of 6') });
    game.bench.direct = true;
    game.take('PO05-level-more');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('Pond: 2 litres') });
    expect(game.uses()).toEqual(['PO05-raft-pond', 'PO05-water-beds']);
    game.take('PO05-raft-pond');
    game.take('PO05-water-beds');
    expect(game.bench.plays).toBe(2);
  });

  it('keeps the correct large-head forecast distinct from selecting a head that fills the tank', () => {
    const game = setup('PO06');
    game.take('PO06-head-2');
    game.take('PO06-stroke-11');
    expect(game.check()).toMatchObject({
      ok: false,
      skills: { data: false, groups: true },
      feedback: expect.stringContaining('5 litres'),
    });
    game.take('PO06-head-1');
    expect(game.check()).toMatchObject({ ok: false, skills: { groups: false } });
    game.take('PO06-stroke-9');
    game.take('PO06-stroke-10');
    expect(game.check()).toMatchObject({ ok: true, feedback: '3 strokes × 2 litres = 6 litres.' });
    expect(game.uses()).toEqual(['PO06-race-left-wheel', 'PO06-race-right-wheel']);

    // The next forecast reverses the useful head.
    const later = setup('PO06', 1);
    later.take('PO06-head-1');
    later.take('PO06-stroke-9');
    later.take('PO06-stroke-10');
    expect(later.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('4 litres') });
    later.bench.direct = true;
    later.take('PO06-head-2');
    later.take('PO06-energy-3');
    expect(later.check().ok).toBe(false);
    later.take('PO06-energy-3');
    expect(later.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('10 litres') });
  });

  it('keeps noon separate when energy matches the morning and groups equal head readings', () => {
    const trough = setup('PO04', 1);
    trough.bench.direct = true;
    trough.take('PO04-energy-3');
    expect(trough.bench.plan.hours).toBe(1);
    trough.take('PO04-energy-3-late');
    expect(trough.check().skills.time).toBe(false);
    trough.bench.tested = true;
    expect(trough.label('PO04-energy-3-late')).toContain('stopped');
    expect(trough.label('PO04-energy-3')).not.toContain('stopped');
    trough.bench.tested = false;
    trough.take('PO04-energy-3-late');
    trough.take('PO04-energy-2');
    expect(trough.check().ok).toBe(true);
    const pump = setup('PO06');
    pump.bench.direct = true;
    pump.take('PO06-head-1');
    pump.take('PO06-energy-1');
    expect(pump.bench.plan.strokes).toBe(3);
    pump.take('PO06-head-2');
    pump.bench.tested = true;
    expect(pump.label('PO06-energy-1')).toContain('stopped');
    pump.bench.tested = false;
    pump.take('PO06-head-1');
    expect(pump.check().ok).toBe(false);
    pump.take('PO06-energy-3');
    expect(pump.check().ok).toBe(true);
    pump.take('PO06-energy-1');
    expect(pump.bench.plan.strokes).toBe(4);
  });

  it('has a feasible plan at every round and level without borrowing another place’s resources', () => {
    const plans: Record<string, Plan[]> = {
      PO01: [9, 10, 11, 12].map((start) => ({ start })),
      PO02: Array.from({ length: 8 }, (_, faces) => ({ faces })),
      PO03: Array.from({ length: 10 }, (_, draw) => ({ draw })),
      PO04: Array.from({ length: 16 }, (_, hours) => ({ hours })),
      PO05: Array.from({ length: 8 }, (_, release) => ({ release })),
      PO06: [1, 2].flatMap((head) => Array.from({ length: 8 }, (_, strokes) => ({ head, strokes }))),
    };
    for (const [id, brief] of Object.entries(sources)) {
      for (let round = 0; round < 6; round++) {
        for (let level = 1; level <= 3; level++) {
          expect(
            plans[id]!.some((plan) => brief.check(plan, round, level).ok),
            id + ' round ' + round + ' level ' + level,
          ).toBe(true);
        }
      }
    }
  });
});

it('floats the duck inside the trough and brings its bill to the surface before lifting', () => {
  const game = setup('PO04');
  game.take('PO04-hour-10');
  game.take('PO04-hour-11');
  game.bench.complete = true;
  game.take('PO04-move-trough');
  game.view(frame => {
    const pool = frame.actions.find(a => a.id === 'PO04-float-leaf')!.object!;
    expect(frame.actions.find(a => a.id === 'PO04-float-leaf')!.pinHeight).toBeGreaterThan(1.5);
    const duck = pool.getObjectByName('Trough duckling')!;
    const bill = duck.getObjectByName('Duckling bill') as T.Mesh;
    const bounds = new T.Box3();
    const contact: number[] = [];
    let high = 0;
    for (let i = 0; i < 342; i++) {
      frame.animate!(i / 60);
      duck.updateWorldMatrix(true, true);
      bounds.setFromObject(duck, true);
      expect(bounds.min.x - pool.position.x).toBeGreaterThan(-.95);
      expect(bounds.max.x - pool.position.x).toBeLessThan(.95);
      expect(bounds.min.z - pool.position.z).toBeGreaterThan(-.52);
      expect(bounds.max.z - pool.position.z).toBeLessThan(.52);
      const gap = bounds.setFromObject(bill, true).min.y - .455;
      expect(gap).toBeGreaterThan(-.04);
      if (gap <= 0) contact.push(i);
      if (i > 165) high = Math.max(high, gap);
    }
    expect(contact.length).toBeGreaterThan(15);
    expect(contact.at(-1)).toBeLessThan(160);
    expect(high).toBeGreaterThan(.4);
    expect(frame.actions.find(a => a.id === 'PO04-move-trough')).toMatchObject({ pinBelow: true });
  });
});

it('changes sip intervals and idle glances across successive visits while keeping contact continuous', () => {
  const game = setup('PO04');
  game.take('PO04-hour-10');
  game.take('PO04-hour-11');
  game.bench.complete = true;
  const observe = () => game.view(frame => {
    const pool = frame.actions.find(a => a.id === 'PO04-float-leaf')!.object!;
    const duck = pool.getObjectByName('Trough duckling')!;
    const bill = duck.getObjectByName('Duckling bill') as T.Mesh;
    const neck = bill.parent!;
    const ripple = pool.getObjectByName('Duckling sip ripple')!;
    const bounds = new T.Box3();
    const times: number[] = [];
    const glances: number[] = [];
    let continued = false;
    let previous = 0;
    for (let i = 0; i <= 36 * 30; i++) {
      const t = i / 30;
      frame.animate!(t);
      duck.updateWorldMatrix(true, true);
      const gap = bounds.setFromObject(bill, true).min.y - .455;
      expect(gap).toBeGreaterThan(-.04);
      if (i % 5 === 0) {
        bounds.setFromObject(duck, true);
        expect(bounds.min.x - pool.position.x).toBeGreaterThan(-.95);
        expect(bounds.max.x - pool.position.x).toBeLessThan(.95);
        expect(bounds.min.z - pool.position.z).toBeGreaterThan(-.52);
        expect(bounds.max.z - pool.position.z).toBeLessThan(.52);
      }
      if (gap <= 0) {
        if (!continued) times.push(t);
        expect(ripple.visible, 'contact at ' + t).toBe(true);
      }
      continued = gap <= 0;
      if (i) expect(Math.abs(neck.rotation.z - previous)).toBeLessThan(.13);
      previous = neck.rotation.z;
      glances.push(neck.rotation.y);
    }
    expect(times[0]).toBeLessThan(2.1);
    expect(times.length).toBeGreaterThanOrEqual(5);
    const waits = times.slice(1).map((t, i) => t - times[i]!);
    expect(Math.max(...waits) - Math.min(...waits)).toBeGreaterThan(1.5);
    expect(Math.min(...glances)).toBeLessThan(-.3);
    expect(Math.max(...glances)).toBeGreaterThan(.3);
    return times;
  });
  game.take('PO04-move-trough');
  const first = observe();
  // The same saved use is reproducible. A fresh interaction starts a different routine.
  expect(observe()).toEqual(first);
  game.take('PO04-move-trough');
  const again = observe();
  expect(again[0]).not.toBe(first[0]);
  expect(again.slice(1)).not.toEqual(first.slice(1));
});

it.each(['PO04', 'PO06'])('%s rotor tracks forecast time even if the display skips frames', id => {
  const game = setup(id);
  const angle = (times: number[]) => game.view(frame => {
    for (const t of times) frame.animate!(t);
    return frame.scene.getObjectByName('Forecast rotor')!.rotation.z;
  });
  const times = Array.from({ length: 301 }, (_, i) => 10 + i / 60);
  const sparse = angle([10, 10.9, 13.4, 15]);
  expect(sparse).toBeLessThan(-2);
  expect(angle(times)).toBeCloseTo(sparse, 7);
  expect(angle([10, 15, 15])).toBeCloseTo(sparse, 7);
  if (id === 'PO04') expect(angle([10, 14])).toBeCloseTo(sparse, 7); // calm at noon
});

it('directs water over the inside paddles of just the chosen runner, including still views', () => {
  const game = setup('PO06');
  game.uses();
  for (const use of [0, 1]) {
    if (use) game.take(use === 1 ? 'PO06-race-left-wheel' : 'PO06-race-right-wheel');
    game.view(frame => {
      const runners = ['Green runner', 'Red runner'].map(name => frame.scene.getObjectByName(name)!);
      for (const [i, runner] of runners.entries()) {
        expect(frame.scene.getObjectByName(runner.name + ' flow')!.visible).toBe(use === i + 1);
        expect(new T.Box3().setFromObject(runner).getSize(new T.Vector3()).x).toBeGreaterThan(2);
      }
      frame.animate!(9);
      frame.animate!(9.1);
      const initial = runners.map(wheel => wheel.rotation.z);
      frame.animate!(10);
      for (const [i, runner] of runners.entries()) {
        if (use !== i + 1) expect(runner.rotation.z).toBe(0);
        else {
          expect(runner.rotation.z * (i ? 1 : -1)).toBeGreaterThan(1);
          expect(Math.abs(initial[i]!)).toBeLessThan(Math.abs(runner.rotation.z) / 10);
        }
      }
    });
  }
});

it('coasts after diversion and keeps both angles on redraw without writing motion to the plan', () => {
  const game = setup('PO06');
  const [green, red] = game.uses();
  const original = { ...game.bench.plan };
  const sample = (times: number[]) => game.view(frame => {
    for (const t of times) frame.animate!(t);
    return ['Green runner', 'Red runner'].map(name => frame.scene.getObjectByName(name)!.rotation.z);
  });
  game.take(green!);
  const left = sample([0, 1]);
  game.take(red!);
  expect(sample([])).toEqual(left);
  const moving = sample([0, 1]);
  expect(moving[0]).toBeLessThan(left[0]!);
  expect(moving[1]).toBeGreaterThan(1);
  game.take(red!);
  expect(sample([])).toEqual(moving);
  const settled = sample([0, 2]);
  expect(settled[0]).toBeCloseTo(moving[0]!, 1);
  expect(settled[1]! - moving[1]!).toBeCloseTo(3.64, 1);
  game.take(green!);
  expect(sample([])).toEqual(settled);
  expect(game.bench.plan).toEqual(original);
  game.bench.plan = { ...original };
  expect(sample([])).toEqual([0, 0]);
});

it('shows one legible tank reading after every stroke, including static and failed outcomes', () => {
  const game = setup('PO06');
  for (const head of [1, 2]) {
    game.take('PO06-head-' + head);
    game.bench.tested = true;
    game.view(frame => {
      const reading = () => frame.scene.children.filter(o => o.visible && o.name.startsWith('Gauge ')).map(o => o.name);
      expect(reading()).toEqual([head === 1 ? 'Gauge 6' : 'Gauge 5']);
      for (const [i, litres] of (head === 1 ? [0, 2, 4, 6] : [0, 0, 0, 5]).entries()) {
        frame.animate!(i * 1.36);
        expect(reading()).toEqual(['Gauge ' + litres]);
      }
    });
  }
});

it('keeps rotating paddles clear of the chute and supports while passing through the stream', () => {
  const game = setup('PO06');
  for (const use of game.uses()) {
    game.take(use);
    game.view(frame => {
      const wheel = frame.scene.getObjectByName(game.bench.use === 1 ? 'Green runner' : 'Red runner')!;
      const box = (obj: T.Object3D) => new T.Box3().setFromObject(obj, true);
      const sweep = new T.Box3();
      frame.scene.updateMatrixWorld(true);
      // A conservative envelope includes the protruding cream marker at all angles.
      for (let i = 0; i <= 360; i++) {
        wheel.rotation.z = i * Math.PI / 180;
        sweep.union(box(wheel));
      }
      const jet = frame.scene.getObjectByName(wheel.name + ' jet')!;
      const chute = frame.scene.getObjectByName(wheel.name + ' chute')!;
      expect(sweep.intersectsBox(box(jet))).toBe(true);
      expect(box(chute).max.z).toBeLessThan(sweep.min.z);
      const supports = wheel.parent!.children.filter(obj => obj instanceof T.Mesh && obj.geometry instanceof T.BoxGeometry);
      expect(supports).toHaveLength(4);
      for (const support of supports) expect(sweep.intersectsBox(box(support))).toBe(false);
    });
  }
});

it.each(['PO04', 'PO05', 'PO06'])('%s feeds the pump from the tower and clears the spinning blade tips', id => {
  const game = setup(id);
  if (id === 'PO06') game.take('PO06-head-1');
  game.view(frame => {
    frame.scene.updateMatrixWorld(true);
    const rotor = frame.scene.getObjectByName('Forecast rotor')!;
    const tower = rotor.parent!;
    const bounds = (obj: T.Object3D) => new T.Box3().setFromObject(obj, true);
    const foundation = tower.children.find(o => o.position.y === .12)!;
    const mast = tower.children.find(o => o.position.y === 1.37)!;
    const sock = tower.children.find(o => o instanceof T.Group && o !== rotor)!;
    const arms = rotor.children.filter(o => o instanceof T.Group);
    expect(arms).toHaveLength(3);
    const hub = bounds(rotor.children[0]!);
    const sweep = new T.Box3();
    for (let i = 0; i <= 360; i++) {
      rotor.rotation.z = i * Math.PI / 180;
      rotor.updateMatrixWorld(true);
      for (const arm of arms) {
        const blade = bounds(arm);
        if (i % 30 === 0) expect(blade.intersectsBox(hub)).toBe(true);
        sweep.union(blade);
      }
    }
    expect(sweep.min.z).toBeGreaterThan(bounds(mast).max.z);
    for (const angle of [-.4, 0, .4]) {
      sock.rotation.z = angle;
      expect(sweep.max.z).toBeLessThan(bounds(sock).min.z);
    }
    const cables = frame.scene.children.filter(o => o instanceof T.Mesh && o.position.y === .116 &&
      o.geometry.parameters.depth === .06).map(bounds);
    expect(cables.length).toBeGreaterThanOrEqual(2);
    expect(cables[0]!.intersectsBox(bounds(foundation))).toBe(true);
    for (let i = 1; i < cables.length; i++) expect(cables[i]!.intersectsBox(cables[i - 1]!)).toBe(true);
    const pump = frame.scene.children.find(o => o instanceof T.Group && o.children.some(
      c => c instanceof T.Mesh && c.geometry.parameters.width === 1.27));
    expect(cables.at(-1)!.intersectsBox(bounds(pump!.children[0]!))).toBe(true);
    expect(sweep.min.y).toBeGreaterThan(cables[0]!.max.y);
  });
});

it.each([[0, 5, 6, 3, 4], [1, 4, 6, 3, 4], [2, 7, 8, 4, 5]])(
  'shows litres before, during and after the gust and keeps the raft afloat in round %i',
  (round, start, max, gust, pond) => {
    const game = setup('PO05', round);
    const needed = start + gust - max;
    for (const n of [needed - 1, needed]) {
      game.take('PO05-release-' + n);
      game.bench.tested = true;
      game.view(frame => {
        function read(amount: number, saved: number, lost: number) {
          expect(frame.scene.getObjectByName('Spillway')!.visible).toBe(lost > 0);
          for (const caption of [amount + ' / ' + max + ' L', 'Pond ' + saved + '/' + pond + ' L', 'Spill ' + lost + ' L']) {
            expect(frame.scene.getObjectByName(caption)?.visible, caption).toBe(true);
          }
        }
        read(max, n, needed - n);
        frame.animate!(0);
        read(start, 0, 0);
        frame.animate!(1.1);
        read(start - n, n, 0);
        frame.animate!(2.41);
        read(max, n, needed - n);
      });
    }
    const [sail, irrigate] = game.uses();
    game.take(sail!);
    game.view(frame => {
      const raft = frame.scene.getObjectByName('Reed raft')!;
      const fluid = raft.parent!.children.find(o => o instanceof T.Mesh && o.geometry.parameters.height === .09)!;
      const box = (obj: T.Object3D) => new T.Box3().setFromObject(obj, true);
      frame.scene.updateMatrixWorld(true);
      const water = box(fluid);
      for (let i = 0; i <= 120; i++) {
        frame.animate!(i / 15);
        const hull = box(raft);
        expect(hull.min.y).toBeLessThan(water.max.y);
        expect(hull.min.y).toBeGreaterThan(water.min.y);
        expect(hull.min.x >= water.min.x && hull.max.x <= water.max.x).toBe(true);
        expect(hull.min.z >= water.min.z && hull.max.z <= water.max.z).toBe(true);
      }
    });
    game.take(irrigate!);
    game.view(frame => {
      expect(frame.scene.getObjectByName('Reed raft')!.visible).toBe(false);
      const current = frame.scene.getObjectByName('Watering current')!;
      const returning = frame.scene.getObjectByName('Return current')!;
      expect(current.parent!.visible).toBe(true);
      frame.animate!(0);
      const a = current.position.x, b = returning.position.x;
      frame.animate!(.5);
      expect(current.position.x).toBeGreaterThan(a);
      expect(returning.position.x).toBeLessThan(b);
    });
  },
);

it('always shows a full chevron in each direction and hides the wrap at the channel edge', () => {
  const game = setup('PO05');
  game.take('PO05-release-2');
  game.take(game.uses()[1]!);
  game.view(frame => {
    for (const [name, sign] of [['Watering current', 1], ['Return current', -1]] as const) {
      frame.animate!(0);
      const marks = ['', ' second'].map(s => frame.scene.getObjectByName(name + s)!);
      expect(Math.max(...marks.map(m => m.scale.x))).toBe(1);
      const arm = marks[0]!.children[1]!;
      expect(Math.sign(arm.rotation.y)).toBe(sign);
      for (let i = 0; i <= 300; i++) {
        const previous = marks.map(m => m.position.x);
        frame.animate!(i / 60);
        expect(Math.max(...marks.map(m => m.scale.x))).toBe(1);
        marks.forEach((mark, j) => {
          const delta = sign * (mark.position.x - previous[j]!);
          if (delta < 0) expect(mark.scale.x).toBeLessThan(.05);
          else expect(delta).toBeLessThan(.016);
        });
      }
    }
  });
});
