import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { lunar } from '../src/worlds/valley/moon/lunar';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';
import type { PlaceFrame } from '../src/worlds/valley/contract';
import { disposeScene } from '../src/worlds/valley/stage';

const brief = lunar.MO08!;
const DRIVE = 'MO08-drive-crossing';
const SHUTTLE = 'MO08-sample-shuttle';
const bridge = { round: 0, plan: { route: 2, out: 30, home: 20 }, n: 2 };
const ordinary = { round: 1, plan: { route: 1, out: 30, home: 40 }, n: 4 };
// Three bridge sections span the same crater, so each is drawn shorter.
const longer = { round: 2, plan: { route: 2, out: 40, home: 30 }, n: 3 };
const spacing = (c: { round: number }) => 5.3 / (c.round === 2 ? 3 : 2);
const routes = [bridge, ordinary, longer];
type Save = { use: number; plays: number; supplies?: Plan };

/** Behaves like the host: a supplies-bearing frame only animates straight after its own play. */
function open(c: (typeof routes)[number], start: Partial<Save> = {}) {
  const save: Save = { use: 0, plays: 1, ...start };
  let fresh = false, clock = 100;
  let frame!: PlaceFrame, rover!: T.Object3D, cargo!: T.Object3D;
  const build = () => {
    if (frame) disposeScene(frame.scene);
    const bench: Bench = {
      plan: c.plan, round: c.round, level: 1, direct: false, tested: false, helped: false,
      complete: true, ...save, edit() {},
      play(use, supplies) {
        save.use = use;
        save.plays++;
        if (supplies) save.supplies = { ...supplies };
        fresh = true;
      },
    };
    frame = brief.frame(bench);
    if (save.supplies && !fresh) frame.animate = undefined;
    fresh = false;
    rover = frame.scene.getObjectByName('MO08-rover')!;
    cargo = frame.scene.getObjectByName('MO08-cargo')!;
    clock += 1000;
  };
  build();
  let elapsed = 0;
  const snap = () => ({
    x: rover.position.x, z: rover.position.z, yaw: rover.rotation.y,
    cargo: cargo.position.clone(), shown: cargo.visible,
  });
  const show = (t: number) => { elapsed = t; frame.animate?.(clock + t); return snap(); };
  return {
    save,
    snap,
    show,
    get frame() { return frame; },
    ids: () => frame.actions.map((a) => a.id),
    waiting: () => frame.scene.getObjectByName('MO08-wait')!.visible,
    /** Returns whether the tap was accepted. */
    tap(id: string) {
      const plays = save.plays;
      frame.actions.find((a) => a.id === id)!.run();
      if (save.plays === plays) return false;
      build();
      elapsed = 0;
      return true;
    },
    reload() { build(); elapsed = 0; },
    /** Plays on for `seconds`, checking there are no jumps in rover or visible load. */
    run(seconds: number) {
      let last = show(elapsed);
      const end = elapsed + seconds;
      while (elapsed < end - 1e-9) {
        const next = show(Math.min(end, elapsed + 0.02));
        expect(Math.hypot(next.x - last.x, next.z - last.z)).toBeLessThan(0.11);
        expect(Math.abs(Math.atan2(Math.sin(next.yaw - last.yaw), Math.cos(next.yaw - last.yaw)))).toBeLessThan(0.16);
        if (next.shown && last.shown) expect(next.cargo.distanceTo(last.cargo)).toBeLessThan(0.12);
        last = next;
      }
      return last;
    },
  };
}
type Game = ReturnType<typeof open>;
const same = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.02);
const home = { x: -2.65, z: -0.12 };
/** Tap, then confirm the new picture starts exactly where the old one was. */
function carryOn(game: Game, id: string) {
  const before = game.snap();
  expect(game.tap(id)).toBe(true);
  const after = game.show(0);
  same(before, after);
  if (before.shown && after.shown) expect(after.cargo.distanceTo(before.cargo)).toBeLessThan(0.05);
}

describe('MO08 manual drive', () => {
  for (const c of routes) {
    it(`drives one section per tap, out and back, then parks (${c.n} sections, round ${c.round})`, () => {
      const game = open(c);
      expect(game.ids()).toEqual([DRIVE, SHUTTLE]);
      game.show(0);
      game.run(20);
      const stops = [game.snap()];
      same(stops[0]!, home);
      for (let i = 1; i <= c.n * 2; i++) {
        carryOn(game, DRIVE);
        const parked = game.run(5);
        same(parked, game.run(20));
        expect(Math.hypot(parked.x - stops.at(-1)!.x, parked.z - stops.at(-1)!.z)).toBeCloseTo(spacing(c));
        expect(parked.shown).toBe(true);
        stops.push(parked);
        expect(game.save.supplies!.driven).toBe(i);
      }
      same(stops[c.n]!, { x: 2.65, z: -0.12 });
      same(stops.at(-1)!, home);
      expect(game.frame.message).toContain(`${c.n * 20} m`);
    });
  }

  it('rests on the same spot after reload, offline or with reduced motion, without blocking taps', () => {
    const moving = open(ordinary), still = open(ordinary);
    for (let i = 0; i < 11; i++) {
      moving.tap(DRIVE);
      moving.run(5);
      expect(still.tap(DRIVE)).toBe(true);
      same(still.snap(), moving.snap());
      expect(still.snap().cargo.distanceTo(moving.snap().cargo)).toBeLessThan(0.02);
    }
    moving.reload();
    expect(moving.frame.animate).toBeUndefined();
    same(moving.snap(), still.snap());
  });

  it('ignores taps while a section is being driven', () => {
    const game = open(bridge);
    game.tap(DRIVE);
    game.show(0);
    game.run(0.4);
    expect(game.tap(DRIVE)).toBe(false);
    expect(game.tap(SHUTTLE)).toBe(false);
    game.run(5);
    expect(game.tap(DRIVE)).toBe(true);
  });

  it('rolls the trip meter over after 99 sections', () => {
    const game = open(bridge, { use: 1, supplies: { at: 0, driven: 99 } });
    expect(game.frame.message).toContain('990 m');
    game.tap(DRIVE);
    expect(game.save.supplies!.driven).toBe(0);
    expect(game.frame.message).toContain('Trip meter: 0 m');
  });

  it('falls back to home for untrusted data and only ever saves small whole numbers', () => {
    const untrusted: Plan[] = [{}, { at: -1 }, { at: 99 }, { at: 1.5 }, { at: NaN, driven: Infinity, from: 9, t: -5 }, { at: '2' as unknown as number }];
    for (const bad of untrusted) {
      const game = open(bridge, { use: 1, supplies: bad });
      same(game.snap(), home);
      expect(game.tap(DRIVE)).toBe(true);
      for (const v of Object.values(game.save.supplies!)) {
        expect(Number.isSafeInteger(v) && v >= 0 && v <= 1440).toBe(true);
      }
      same(game.snap(), { x: 0, z: -0.12 });
    }
  });
});

/** Plays a takeover to its end, tapping repeatedly; returns the seconds waited. */
function waitOut(game: Game) {
  const supplies = { ...game.save.supplies }, plays = game.save.plays;
  let waited = 0;
  game.show(0);
  while (game.waiting() && waited < 20) {
    if (Math.round(waited * 10) % 5 === 0) {
      expect(game.tap(DRIVE)).toBe(false);
      expect(game.tap(SHUTTLE)).toBe(false);
    }
    game.run(0.1);
    waited += 0.1;
  }
  expect(game.save.plays).toBe(plays);
  expect(game.save.supplies).toEqual(supplies);
  return waited;
}

describe('MO08 takeover wait', () => {
  it('catches up within a bounded time, says so, and counts one section', () => {
    let longest = 0;
    for (const c of routes)
      for (const plays of [1, 0])
        for (let when = 0.05; when < 17; when += 0.85) {
          const game = open(c, { plays });
          if (plays) game.tap(SHUTTLE);
          game.show(0);
          game.run(when);
          carryOn(game, DRIVE);
          if (!game.waiting()) continue;
          expect(game.frame.message).toContain('Taking over');
          longest = Math.max(longest, waitOut(game));
          const parked = game.snap();
          same(parked, game.run(3));
          expect(game.save.supplies!.driven).toBe(1);
          expect(game.tap(DRIVE)).toBe(true);
          expect(game.save.supplies!.driven).toBe(2);
          expect(game.frame.message).not.toContain('Taking over');
        }
    expect(longest).toBeLessThan(9);
  }, 60_000);

  it('brings a parked rover home briskly before shuttling', () => {
    let longest = 0;
    for (const c of routes)
      for (let stop = 1; stop < c.n * 2; stop++) {
        const game = open(c, { use: 1, supplies: { at: stop, driven: stop } });
        carryOn(game, SHUTTLE);
        expect(game.waiting()).toBe(true);
        longest = Math.max(longest, waitOut(game));
        same(game.snap(), home);
      }
    expect(longest).toBeLessThan(7);
  }, 60_000);

  it('shows no wait for ordinary drives or older parked saves', () => {
    const game = open(bridge, { use: 1, supplies: { at: 2, driven: 5 } });
    game.show(0);
    expect(game.waiting()).toBe(false);
    carryOn(game, DRIVE);
    expect(game.waiting()).toBe(false);
    expect(game.save.supplies!.driven).toBe(6);
  });
});

describe('MO08 compact controls', () => {
  const compact = (game: Game) => {
    expect(game.frame.actions.map((a) => [a.id, a.label])).toEqual([[DRIVE, 'Drive 10 m'], [SHUTTLE, 'Auto shuttle']]);
    for (const a of game.frame.actions) expect([a.pin, a.pinHeight, a.pinLeaderHeight]).toEqual([true, 4, 0.4]);
    expect(game.frame.message.length).toBeLessThanOrEqual(90);
  };

  it('keeps short captions, with direction and meter in the status, live and after reload', () => {
    const game = open(bridge);
    compact(game);
    expect(game.frame.message).toContain('toward the sample');
    expect(game.frame.message).toContain('Trip meter: 0 m');
    for (let i = 1; i <= bridge.n * 2; i++) {
      expect(game.tap(DRIVE)).toBe(true);
      for (const reload of [false, true]) {
        if (reload) game.reload();
        compact(game);
        const toward = i % (bridge.n * 2) < bridge.n ? 'the sample' : 'home';
        expect(game.frame.message).toContain(`toward ${toward}`);
        expect(game.frame.message).toContain(`Trip meter: ${i * 10} m`);
      }
    }
    expect(game.tap(SHUTTLE)).toBe(true);
    compact(game);
    expect(game.frame.message).toContain(`Trip meter: ${bridge.n * 20} m`);
  });

  it('keeps takeover cues short and says the meter is for when parked', () => {
    const game = open(bridge);
    game.tap(SHUTTLE);
    game.show(0);
    game.run(4);
    game.tap(DRIVE);
    compact(game);
    expect(game.frame.message).toContain('Wait while the sign is up');
    expect(game.frame.message).toContain('Trip meter when parked: 10 m');

    const parked = open(bridge, { use: 1, supplies: { at: 1, driven: 1 } });
    parked.tap(SHUTTLE);
    compact(parked);
    expect(parked.frame.message).toContain('Wait while the sign is up');
    expect(parked.frame.message).toContain('Trip meter: 10 m');
  });
});

describe('MO08 shuttle and switching', () => {
  for (const c of routes) {
    it(`eases home from every part-way stop before shuttling (${c.n} sections)`, () => {
      for (let stop = 1; stop < c.n * 2; stop++) {
        const game = open(c);
        for (let i = 0; i < stop; i++) {
          game.tap(DRIVE);
          game.run(5);
        }
        carryOn(game, SHUTTLE);
        game.run(45);
        expect(game.tap(SHUTTLE)).toBe(false);
        expect(game.save.supplies!.driven).toBe(stop);
        game.reload();
        same(game.snap(), home);
        expect(game.snap().shown).toBe(true);
      }
    });
  }

  it('lets Drive take over from any moment of a shuttle run', () => {
    for (const c of routes)
      for (let when = 0.1; when < 17; when += 0.55) {
        const game = open(c);
        game.tap(SHUTTLE);
        game.show(0);
        game.run(when);
        carryOn(game, DRIVE);
        const parked = game.run(30);
        same(parked, game.run(5));
        expect(Math.hypot(parked.x - home.x, parked.z - home.z)).toBeCloseTo(spacing(c));
        expect(parked.shown).toBe(true);
        expect(game.save.supplies!.at).toBe(1);
      }
  }, 40_000);

  it('takes over smoothly from the first arrival drive and from old looping saves', () => {
    for (const start of [{ plays: 0 }, { use: 1 }, { use: 2 }])
      for (const id of [DRIVE, SHUTTLE])
        for (let when = 0.1; when < 17; when += 1.3) {
          const game = open(ordinary, start);
          game.show(0);
          game.run(when);
          const before = game.snap();
          // An old shuttle save is already shuttling, so asking again changes nothing.
          const already = 'use' in start && start.use === 2 && id === SHUTTLE;
          expect(game.tap(id)).toBe(!already);
          if (already) continue;
          same(before, game.show(0));
          game.run(30);
          if (id === DRIVE) same(game.snap(), game.show(100));
        }
  }, 40_000);

  it('keeps old saves without supplies looping', () => {
    for (const use of [1, 2]) {
      const game = open(bridge, { use });
      const first = game.show(0);
      const later = game.show(3);
      expect(Math.hypot(later.x - first.x, later.z - first.z)).toBeGreaterThan(0.5);
    }
  });
});
