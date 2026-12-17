/**
 * Headless tests for the chore-stage state machine. No Three.js, no DOM, no
 * mathematics — the stage's whole job is knowing where units are, what is
 * full, and what is latched.
 */

import { describe, expect, it } from 'vitest';
import { StageModel } from '@world/stage/stageModel';
import type { StageLayout } from '@world/stage/types';

const layout: StageLayout = {
  sourceId: 'pile',
  leverId: 'lever',
  units: [
    { id: 'u0', kind: 'scoop' },
    { id: 'u1', kind: 'scoop' },
    { id: 'u2', kind: 'scoop' },
  ],
  containers: [
    { id: 'c0', capacity: 2 },
    { id: 'c1', capacity: 2 },
  ],
};

const fresh = () => new StageModel(layout);

/** Move a unit from wherever it is into `target`. */
function move(m: StageModel, unitId: string, targetId: string) {
  m.apply({ kind: 'grab', unitId });
  return m.apply({ kind: 'drop', unitId, targetId });
}

const fill = (m: StageModel, containerId: string, unitIds: string[]) => {
  for (const id of unitIds) move(m, id, containerId);
};

describe('stage model — placement', () => {
  it('starts with every unit at the source', () => {
    expect(fresh().snapshot().source).toEqual(['u0', 'u1', 'u2']);
  });

  it('moves a unit into a container', () => {
    const m = fresh();
    expect(m.apply({ kind: 'grab', unitId: 'u0' }).accepted).toBe(true);
    expect(m.apply({ kind: 'drop', unitId: 'u0', targetId: 'c0' }).accepted).toBe(true);
    expect(m.snapshot().contents.c0).toEqual(['u0']);
    expect(m.snapshot().source).toEqual(['u1', 'u2']);
  });

  it('rejects a drop into a full container', () => {
    const m = fresh();
    fill(m, 'c0', ['u0', 'u1']);
    m.apply({ kind: 'grab', unitId: 'u2' });
    expect(m.apply({ kind: 'drop', unitId: 'u2', targetId: 'c0' })).toEqual({
      accepted: false,
      reason: 'container-full',
    });
  });

  it('returns a unit to the source', () => {
    const m = fresh();
    move(m, 'u0', 'c0');
    expect(move(m, 'u0', 'pile').accepted).toBe(true);
    expect(m.snapshot().contents.c0).toEqual([]);
    expect(m.snapshot().source).toContain('u0');
  });

  it('moves a unit straight from one container to another', () => {
    const m = fresh();
    move(m, 'u0', 'c0');
    expect(move(m, 'u0', 'c1').accepted).toBe(true);
    expect(m.snapshot().contents.c0).toEqual([]);
    expect(m.snapshot().contents.c1).toEqual(['u0']);
  });

  it('rejects an unknown unit and an unknown target', () => {
    const m = fresh();
    expect(m.apply({ kind: 'grab', unitId: 'nope' }).reason).toBe('unknown-unit');
    m.apply({ kind: 'grab', unitId: 'u0' });
    expect(m.apply({ kind: 'drop', unitId: 'u0', targetId: 'nope' }).reason).toBe('unknown-target');
  });

  it('never loses or duplicates a unit', () => {
    const m = fresh();
    fill(m, 'c0', ['u0', 'u1']);
    move(m, 'u0', 'c1');
    move(m, 'u2', 'pile');
    const s = m.snapshot();
    const all = [...s.source, ...Object.values(s.contents).flat()];
    expect(all.sort()).toEqual(['u0', 'u1', 'u2']);
  });
});

describe('stage model — latching', () => {
  it('refuses to latch a container that is not physically full', () => {
    const m = fresh();
    move(m, 'u0', 'c0');
    expect(m.apply({ kind: 'latch', containerId: 'c0' })).toEqual({
      accepted: false,
      reason: 'not-full',
    });
  });

  it('latches a full container and then refuses further drops', () => {
    const m = fresh();
    fill(m, 'c0', ['u0', 'u1']);
    expect(m.apply({ kind: 'latch', containerId: 'c0' }).accepted).toBe(true);
    expect(m.snapshot().latched).toEqual(['c0']);
    m.apply({ kind: 'grab', unitId: 'u2' });
    expect(m.apply({ kind: 'drop', unitId: 'u2', targetId: 'c0' }).reason).toBe('container-latched');
  });

  it('unlatches, restoring the container', () => {
    const m = fresh();
    fill(m, 'c0', ['u0', 'u1']);
    m.apply({ kind: 'latch', containerId: 'c0' });
    expect(m.apply({ kind: 'unlatch', containerId: 'c0' }).accepted).toBe(true);
    expect(m.snapshot().latched).toEqual([]);
  });

  it('refuses to unlatch what was never latched', () => {
    expect(fresh().apply({ kind: 'unlatch', containerId: 'c0' }).reason).toBe('not-latched');
  });

  it('refuses to grab a unit out of a latched container', () => {
    const m = fresh();
    fill(m, 'c0', ['u0', 'u1']);
    m.apply({ kind: 'latch', containerId: 'c0' });
    expect(m.apply({ kind: 'grab', unitId: 'u0' }).reason).toBe('container-latched');
  });
});

describe('stage model — the lever is always pullable', () => {
  // Design §4.4: a lever that only works when the answer is right announces
  // the answer. It is always available; the maths model classifies the result.
  it('accepts a lever pull on an untouched stage', () => {
    expect(fresh().apply({ kind: 'pullLever' })).toEqual({ accepted: true });
  });

  it('accepts a lever pull with a half-filled container', () => {
    const m = fresh();
    move(m, 'u0', 'c0');
    expect(m.apply({ kind: 'pullLever' })).toEqual({ accepted: true });
  });

  it('accepts a lever pull with everything correctly packed', () => {
    const m = fresh();
    fill(m, 'c0', ['u0', 'u1']);
    m.apply({ kind: 'latch', containerId: 'c0' });
    expect(m.apply({ kind: 'pullLever' })).toEqual({ accepted: true });
  });
});

describe('stage model — grab discipline', () => {
  it('refuses a second grab while one is held', () => {
    const m = fresh();
    m.apply({ kind: 'grab', unitId: 'u0' });
    expect(m.apply({ kind: 'grab', unitId: 'u1' }).reason).toBe('already-grabbed');
  });

  it('cancels a grab, leaving the unit where it was', () => {
    const m = fresh();
    move(m, 'u0', 'c0');
    m.apply({ kind: 'grab', unitId: 'u0' });
    expect(m.apply({ kind: 'cancelGrab', unitId: 'u0' }).accepted).toBe(true);
    expect(m.snapshot().grabbed).toBeNull();
    expect(m.snapshot().contents.c0).toEqual(['u0']);
  });

  it('refuses a drop for a unit that is not held', () => {
    expect(fresh().apply({ kind: 'drop', unitId: 'u0', targetId: 'c0' }).reason).toBe('not-grabbed');
  });
});

describe('stage model — isFull', () => {
  it('reports fullness without revealing it to the child', () => {
    const m = fresh();
    expect(m.isFull('c0')).toBe(false);
    fill(m, 'c0', ['u0', 'u1']);
    expect(m.isFull('c0')).toBe(true);
  });
});
