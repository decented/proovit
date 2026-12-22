import * as T from 'three';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Bench, Brief, Plan } from '../src/worlds/valley/bay/glasshouse/types';
import type { PlaceFrame } from '../src/worlds/valley/contract';
import { platform } from '../src/worlds/railway-island/platform';
import { circuit, miniature } from '../src/worlds/railway-island/platform-art';
import {
  accessibleRun,
  bandRun,
  bandSpec,
  baySpec,
  loopRun,
  loopSpec,
  passingRun,
  passingSpec,
  placePerson,
  seatInitial,
  seatRun,
  seatSpec,
  tailRun,
  tailSpec,
} from '../src/worlds/railway-island/platform-model';

const job = (id: string) => platform[id]!;
function dispose(scene: T.Object3D) {
  scene.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    obj.geometry.dispose();
    for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) material.dispose();
  });
}
function harness(brief: Brief) {
  const bench: Bench = {
    plan: brief.initial(0, 1),
    round: 0,
    level: 1,
    direct: false,
    tested: false,
    helped: false,
    complete: false,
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
      dispose(frame.scene);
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
      const hash = createHash('sha256');
      frame.scene.updateMatrixWorld(true);
      frame.scene.traverseVisible((obj) => {
        if (!(obj instanceof T.Mesh)) return;
        hash.update(obj.geometry.type);
        hash.update(obj.matrixWorld.elements.map((n) => n.toFixed(3)).join(','));
        for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material])
          if ('color' in mat && mat.color instanceof T.Color) hash.update(mat.color.getHexString());
      });
      return hash.digest('hex');
    });
  }
  return { bench, tap, appearance, check: () => brief.check(bench.plan, bench.round, bench.level) };
}

describe('Signal box and moving reference', () => {
  it('chooses the local loop before the far loop and restores the same heading on a round trip', () => {
    expect(loopRun({ first: 2, second: 1, exit1: 1, exit2: 2 }, 0, 1)).toMatchObject({
      ok: false,
      firstWrong: 0,
    });
    expect(loopRun({ first: 1, second: 2, exit1: 2, exit2: 1 }, 0, 1)).toMatchObject({
      ok: false,
      firstWrong: 1,
    });
    expect(loopRun({ first: 1, second: 2, exit1: 1, exit2: 2 }, 0, 1).ok).toBe(true);
    expect(loopRun({ first: 2, second: 1, exit1: 2, exit2: 1 }, 1, 1).ok).toBe(true);
  });
  it('samples every car individually through a full continuous miniature circuit', () => {
    const scene = new T.Group(),
      line = circuit(),
      scale = 0.34;
    const train = miniature(scene, scale, true, 4);
    try {
      const start = line.start(1);
      train.pose(start, line.route);
      const first = train.engine.position.clone(),
        firstCoach = train.coach!.position.clone();
      let prev = train.engine.rotation.y,
        prevCar = train.coach!.rotation.y;
      const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      for (let d = start; d < start + line.total; d += 0.07) {
        train.pose(d, line.route);
        const expected = line.route
          .point(d - train.spacing + 0.95 * scale)
          .add(line.route.point(d - train.spacing - 0.95 * scale))
          .multiplyScalar(0.5);
        expect(
          Math.hypot(train.coach!.position.x - expected.x, train.coach!.position.z - expected.z),
        ).toBeLessThan(0.001);
        expect(angle(train.engine.rotation.y, prev)).toBeLessThan(0.25);
        expect(angle(train.coach!.rotation.y, prevCar)).toBeLessThan(0.25);
        prev = train.engine.rotation.y;
        prevCar = train.coach!.rotation.y;
      }
      train.pose(start + line.total, line.route);
      expect(train.engine.position.distanceTo(first)).toBeLessThan(0.001);
      expect(train.coach!.position.distanceTo(firstCoach)).toBeLessThan(0.001);
    } finally {
      dispose(scene);
    }
  });
  it('measures the remaining distance relative to the nose rather than the whole train', () => {
    const spec = tailSpec(0, 1);
    expect(spec).toEqual({ length: 12, nose: 8 });
    expect(tailRun({ advance: 3 }, spec)).toMatchObject({ clear: false, tail: -1, needed: 4, ok: false });
    expect(tailRun({ advance: 4 }, spec)).toMatchObject({ clear: true, tail: 0, ok: true });
    expect(tailRun({ advance: 5 }, spec)).toMatchObject({ clear: true, ok: false });
    expect(tailRun({ advance: 0 }, tailSpec(2, 1)).ok).toBe(true);
  });
  it('holds the earlier departure until the far block has cleared, accepting longer safe waits', () => {
    const spec = passingSpec(0, 1);
    expect(spec).toEqual({ farm: 15, mail: 20 });
    expect(passingRun({ farmTrack: 2, mailTrack: 1, release: 15 }, spec)).toMatchObject({
      direction: true,
      time: false,
      ok: false,
    });
    expect(passingRun({ farmTrack: 1, mailTrack: 1, release: 20 }, spec)).toMatchObject({
      direction: false,
      time: true,
      ok: false,
    });
    expect(passingRun({ farmTrack: 2, mailTrack: 1, release: 20 }, spec).ok).toBe(true);
    expect(passingRun({ farmTrack: 2, mailTrack: 1, release: 25 }, spec).ok).toBe(true);
    expect(passingRun({ farmTrack: 1, mailTrack: 2, release: 20 }, passingSpec(2, 1)).ok).toBe(true);
  });
});

describe('Passenger plans', () => {
  it('swaps occupied seats without dropping a traveller from the coach', () => {
    const spec = seatSpec(0, 1);
    let plan = seatInitial(0, 1);
    plan = { ...plan, ...placePerson(plan, 3, 1) };
    plan = { ...plan, ...placePerson(plan, 4, 3) };
    expect(seatRun(plan, spec)).toMatchObject({ seats: [1, 3, 2, 4], all: true, together: false, ok: false });
    plan = { ...plan, ...placePerson(plan, 2, 1) };
    expect(seatRun(plan, spec)).toMatchObject({ seats: [1, 2, 3, 4], all: true, together: true, ok: true });
    expect(seatRun({ s0: 3, s1: 1, s2: 4, s3: 2, selected: 0 }, seatSpec(2, 1)).ok).toBe(true);
  });
  it('counts the folded bench as one bay and requires the level plate', () => {
    const plan = { folded: 1, plate: 1, wheel: 1, companion: 1, other: 1, extra: 0 };
    expect(accessibleRun(plan, 0, 1)).toMatchObject({ travellers: 3, capacity: true, fit: true, ok: true });
    expect(accessibleRun({ ...plan, extra: 1 }, 0, 1)).toMatchObject({
      travellers: 4,
      capacity: false,
      fit: true,
      ok: false,
    });
    expect(accessibleRun({ ...plan, plate: 0 }, 0, 1)).toMatchObject({
      capacity: true,
      fit: false,
      ok: false,
    });
    expect(accessibleRun({ ...plan, other: 0, extra: 1 }, 0, 1).ok).toBe(true);
    expect(accessibleRun({ ...plan, folded: 2 }, 1, 1).ok).toBe(true);
  });
  it('balances whole groups across the smallest number of departures and detects the need for a third', () => {
    const spec = bandSpec(0, 1);
    expect(bandRun({ g0: 1, g1: 1, g2: 2 }, spec)).toMatchObject({ loads: [5, 2, 0], min: 2, ok: false });
    expect(bandRun({ g0: 1, g1: 2, g2: 2 }, spec)).toMatchObject({ loads: [3, 4, 0], min: 2, ok: true });
    expect(bandRun({ g0: 2, g1: 1, g2: 1 }, spec).ok).toBe(true);
    expect(bandRun({ g0: 1, g1: 2, g2: 3 }, spec).ok).toBe(false);
    expect(bandRun({ g0: 1, g1: 2, g2: 3 }, bandSpec(1, 1))).toMatchObject({
      loads: [3, 3, 2],
      min: 3,
      ok: true,
    });
  });
});

const actions = [
  {
    id: 'RA07',
    wrong: ['RA07-loop-2', 'RA07-loop-1'],
    repair: ['RA07-clear-route', 'RA07-loop-1', 'RA07-loop-2', 'RA07-exit-1', 'RA07-exit-2', 'RA07-exit-2'],
    free: ['RA07-ride', 'RA07-paint'],
  },
  { id: 'RA08', wrong: ['RA08-mark-3'], repair: ['RA08-mark-4'], free: ['RA08-mail', 'RA08-long-train'] },
  {
    id: 'RA09',
    wrong: ['RA09-farm-track', 'RA09-mail-track', 'RA09-release-15'],
    repair: ['RA09-farm-track', 'RA09-release-20'],
    free: ['RA09-watch', 'RA09-priority'],
  },
  {
    id: 'RA10',
    wrong: ['RA10-person-3', 'RA10-seat-2', 'RA10-person-4', 'RA10-seat-4'],
    repair: ['RA10-person-2', 'RA10-seat-2'],
    free: ['RA10-ride', 'RA10-picnic'],
  },
  {
    id: 'RA11',
    wrong: [
      'RA11-fold-1',
      'RA11-plate',
      'RA11-person-wheel',
      'RA11-person-companion',
      'RA11-person-other',
      'RA11-person-extra',
    ],
    repair: ['RA11-person-extra'],
    free: ['RA11-roll', 'RA11-permanent-bay'],
  },
  {
    id: 'RA12',
    wrong: ['RA12-group-0', 'RA12-trip-1', 'RA12-group-1', 'RA12-trip-1', 'RA12-group-2', 'RA12-trip-2'],
    repair: ['RA12-group-1', 'RA12-trip-2'],
    free: ['RA12-shuttle', 'RA12-rehearse'],
  },
] as const;

it.each(actions)(
  '$id allows a physically wrong plan, concrete repair and both distinct free uses',
  ({ id, wrong, repair, free }) => {
    const h = harness(job(id));
    for (const a of wrong) h.tap(a);
    expect(h.check().ok).toBe(false);
    h.bench.tested = true;
    const failed = h.appearance();
    for (const a of repair) h.tap(a);
    expect(h.check().ok).toBe(true);
    h.bench.complete = true;
    const done = h.appearance();
    expect(done).not.toBe(failed);
    h.tap(free[0]);
    const first = h.appearance();
    expect(first).not.toBe(done);
    h.tap(free[1]);
    expect(h.appearance()).not.toBe(first);
    expect(h.bench).toMatchObject({ use: 2, plays: 2 });
  },
);

it('offers labelled direct selections that edit the same arrangements', () => {
  const direct: Record<string, string[]> = {
    RA07: ['RA07-first-1', 'RA07-second-2', 'RA07-exit-1', 'RA07-exit-2', 'RA07-exit-2'],
    RA08: Array<string>(4).fill('RA08-advance-more'),
    RA09: ['RA09-farm-2', 'RA09-mail-1', 'RA09-release-20'],
    RA10: ['RA10-person-3', 'RA10-seat-4', 'RA10-person-4', 'RA10-seat-3', 'RA10-person-2', 'RA10-seat-2'],
    RA11: ['RA11-fold-1', 'RA11-plate', 'RA11-count-3'],
    RA12: ['RA12-group-0', 'RA12-trip-1', 'RA12-group-1', 'RA12-trip-2', 'RA12-group-2', 'RA12-trip-2'],
  };
  for (const [id, taps] of Object.entries(direct)) {
    const h = harness(job(id));
    h.bench.direct = true;
    for (const a of taps) h.tap(a);
    expect(h.check().ok, id).toBe(true);
  }
});

it('all rounds and levels have workable route, clearance, passing, seating, boarding and group solutions', () => {
  for (const level of [1, 2, 3])
    for (const round of [0, 1, 2]) {
      const loop = loopSpec(round, level),
        tail = tailSpec(round, level),
        pass = passingSpec(round, level),
        seat = seatSpec(round, level);
      expect(
        job('RA07').check(
          { first: loop.start, second: 3 - loop.start, exit1: loop.start, exit2: 3 - loop.start },
          round,
          level,
        ).ok,
      ).toBe(true);
      expect(job('RA08').check({ advance: Math.max(0, tail.length - tail.nose) }, round, level).ok).toBe(
        true,
      );
      expect(
        job('RA09').check(
          {
            farmTrack: pass.farm <= pass.mail ? 2 : 1,
            mailTrack: pass.mail < pass.farm ? 2 : 1,
            release: Math.max(pass.farm, pass.mail),
          },
          round,
          level,
        ).ok,
      ).toBe(true);
      const seating = seat.opposite
        ? { s0: 3, s1: 1, s2: 4, s3: 2, selected: 0 }
        : { s0: 3, s1: 4, s2: 1, s3: 2, selected: 0 };
      expect(job('RA10').check(seating, round, level).ok).toBe(true);
      expect(
        job('RA11').check(
          { folded: baySpec(round, level).side, plate: 1, wheel: 1, companion: 1, other: 1, extra: 0 },
          round,
          level,
        ).ok,
      ).toBe(true);
      let solution = false;
      for (const g0 of [1, 2, 3])
        for (const g1 of [1, 2, 3])
          for (const g2 of [1, 2, 3])
            solution ||= job('RA12').check({ selected: -1, g0, g1, g2 }, round, level).ok;
      expect(solution, `band level ${level} round ${round}`).toBe(true);
    }
});
