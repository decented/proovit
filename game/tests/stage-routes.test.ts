/**
 * Route adapter tests, including the construct-validity guarantee: drag and
 * keyboard must produce IDENTICAL intent sequences for the same logical
 * action, so the mathematics can never differ by input route (design §6.3).
 *
 * The pointer route takes an injected hit-test, so it needs no renderer and
 * tests headlessly like everything else in this codebase.
 */

import { describe, expect, it } from 'vitest';
import { createKeyboardRoute, createPointerRoute } from '@world/stage/routes';
import type { StageIntent } from '@world/stage/types';
import { feel } from '@tuning/index';

const CONTAINERS = ['c0', 'c1'];
const common = { sourceId: 'pile', leverId: 'lever', containerIds: CONTAINERS };

const pointer = (hits: Record<string, string | null>) =>
  createPointerRoute({ ...common, hitTest: (x, y) => hits[`${x},${y}`] ?? null });

const keyboard = () =>
  createKeyboardRoute({ ...common, order: ['u0', 'u1', 'u2', 'pile', 'c0', 'c1', 'lever'] });

describe('pointer route', () => {
  it('emits grab then drop for a completed drag', () => {
    const r = pointer({ '0,0': 'u0', '50,50': 'c0' });
    const out: StageIntent[] = [
      ...r.handle({ type: 'down', x: 0, y: 0 }),
      ...r.handle({ type: 'move', x: 50, y: 50 }),
      ...r.handle({ type: 'up', x: 50, y: 50 }),
    ];
    expect(out).toEqual([
      { kind: 'grab', unitId: 'u0' },
      { kind: 'drop', unitId: 'u0', targetId: 'c0' },
    ]);
  });

  it('does not grab until the drag slop is exceeded', () => {
    const r = pointer({ '0,0': 'u0' });
    expect(r.handle({ type: 'down', x: 0, y: 0 })).toEqual([]);
    const under = feel.interaction.dragSlopPx - 1;
    expect(r.handle({ type: 'move', x: under, y: 0 })).toEqual([]);
  });

  it('grabs once the drag slop is exceeded', () => {
    const r = pointer({ '0,0': 'u0' });
    r.handle({ type: 'down', x: 0, y: 0 });
    const over = feel.interaction.dragSlopPx + 1;
    expect(r.handle({ type: 'move', x: over, y: 0 })).toEqual([{ kind: 'grab', unitId: 'u0' }]);
  });

  it('only grabs once across a long drag', () => {
    const r = pointer({ '0,0': 'u0', '80,0': 'c0' });
    r.handle({ type: 'down', x: 0, y: 0 });
    r.handle({ type: 'move', x: 40, y: 0 });
    expect(r.handle({ type: 'move', x: 80, y: 0 })).toEqual([]);
  });

  it('cancels the grab when the pointer is cancelled', () => {
    const r = pointer({ '0,0': 'u0' });
    r.handle({ type: 'down', x: 0, y: 0 });
    r.handle({ type: 'move', x: 50, y: 0 });
    expect(r.handle({ type: 'cancel' })).toEqual([{ kind: 'cancelGrab', unitId: 'u0' }]);
  });

  it('cancels the grab when released over nothing', () => {
    const r = pointer({ '0,0': 'u0', '50,50': null });
    r.handle({ type: 'down', x: 0, y: 0 });
    r.handle({ type: 'move', x: 50, y: 50 });
    expect(r.handle({ type: 'up', x: 50, y: 50 })).toEqual([{ kind: 'cancelGrab', unitId: 'u0' }]);
  });

  it('emits a lever pull on a tap, with no grab', () => {
    const r = pointer({ '9,9': 'lever' });
    r.handle({ type: 'down', x: 9, y: 9 });
    expect(r.handle({ type: 'up', x: 9, y: 9 })).toEqual([{ kind: 'pullLever' }]);
  });

  it('does not pull the lever when the press started elsewhere', () => {
    const r = pointer({ '0,0': 'u0', '9,9': 'lever' });
    r.handle({ type: 'down', x: 0, y: 0 });
    expect(r.handle({ type: 'up', x: 9, y: 9 })).toEqual([]);
  });

  it('never drags the lever', () => {
    const r = pointer({ '9,9': 'lever' });
    r.handle({ type: 'down', x: 9, y: 9 });
    expect(r.handle({ type: 'move', x: 90, y: 90 })).toEqual([]);
  });
});

describe('pointer route — tap-to-place', () => {
  // Tap-to-place lives in the pointer route so the canvas can own all
  // pointing. The accessibility proxies are focus targets only and must never
  // swallow a pointer event — that was what made the first build stop
  // responding after one move.
  const tap = (r: ReturnType<typeof pointer>, x: number, y: number) => [
    ...r.handle({ type: 'down', x, y }),
    ...r.handle({ type: 'up', x, y }),
  ];

  it('picks a unit up on a tap, without a drag', () => {
    const r = pointer({ '0,0': 'u0' });
    expect(tap(r, 0, 0)).toEqual([{ kind: 'grab', unitId: 'u0' }]);
  });

  it('puts it down on a second tap on a container', () => {
    const r = pointer({ '0,0': 'u0', '50,50': 'c0' });
    tap(r, 0, 0);
    expect(tap(r, 50, 50)).toEqual([{ kind: 'drop', unitId: 'u0', targetId: 'c0' }]);
  });

  it('puts a carried unit back down when tapped again', () => {
    const r = pointer({ '0,0': 'u0' });
    tap(r, 0, 0);
    expect(tap(r, 0, 0)).toEqual([{ kind: 'cancelGrab', unitId: 'u0' }]);
  });

  it('keeps working after the first placement', () => {
    // The regression: one move worked, then nothing responded.
    const r = pointer({ '0,0': 'u0', '10,10': 'u1', '50,50': 'c0' });
    tap(r, 0, 0);
    tap(r, 50, 50);
    expect(tap(r, 10, 10)).toEqual([{ kind: 'grab', unitId: 'u1' }]);
    expect(tap(r, 50, 50)).toEqual([{ kind: 'drop', unitId: 'u1', targetId: 'c0' }]);
  });

  it('reports the gesture without changing the intents', () => {
    const dragR = pointer({ '0,0': 'u0', '50,50': 'c0' });
    dragR.handle({ type: 'down', x: 0, y: 0 });
    dragR.handle({ type: 'move', x: 50, y: 50 });
    expect(dragR.lastVia?.()).toBe('drag');

    const tapR = pointer({ '0,0': 'u0' });
    tap(tapR, 0, 0);
    expect(tapR.lastVia?.()).toBe('tapToPlace');
  });

  it('asks for drop targets only while carrying, so a part-filled crate accepts more', () => {
    // Regression: with a unit in hand, tapping a crate that already held units
    // hit one of those units and pulled it back out. Every crate stalled at
    // two. While carrying, only places you can put something down are pickable.
    const asked: boolean[] = [];
    const r = createPointerRoute({
      ...common,
      hitTest: (_x, _y, targetsOnly) => {
        asked.push(targetsOnly === true);
        return targetsOnly ? 'c0' : 'u0';
      },
    });
    tap(r, 0, 0); // nothing carried yet → picks the unit
    const out = tap(r, 50, 50); // carrying → asks for targets only
    expect(asked).toContain(true);
    expect(out).toEqual([{ kind: 'drop', unitId: 'u0', targetId: 'c0' }]);
  });

  it('produces the same intents by tap as by drag', () => {
    const dragR = pointer({ '0,0': 'u0', '50,50': 'c0' });
    const dragIntents = [
      ...dragR.handle({ type: 'down', x: 0, y: 0 }),
      ...dragR.handle({ type: 'move', x: 50, y: 50 }),
      ...dragR.handle({ type: 'up', x: 50, y: 50 }),
    ];
    const tapR = pointer({ '0,0': 'u0', '50,50': 'c0' });
    const tapIntents = [...tap(tapR, 0, 0), ...tap(tapR, 50, 50)];
    expect(tapIntents).toEqual(dragIntents);
  });
});

describe('keyboard route', () => {
  it('emits grab then drop for select-move-confirm', () => {
    const r = keyboard();
    const out: StageIntent[] = [
      ...r.handle({ type: 'focus', id: 'u0' }),
      ...r.handle({ type: 'confirm' }),
      ...r.handle({ type: 'focus', id: 'c0' }),
      ...r.handle({ type: 'confirm' }),
    ];
    expect(out).toEqual([
      { kind: 'grab', unitId: 'u0' },
      { kind: 'drop', unitId: 'u0', targetId: 'c0' },
    ]);
  });

  it('cancels a selection on escape', () => {
    const r = keyboard();
    r.handle({ type: 'focus', id: 'u0' });
    r.handle({ type: 'confirm' });
    expect(r.handle({ type: 'cancel' })).toEqual([{ kind: 'cancelGrab', unitId: 'u0' }]);
  });

  it('returns a unit to the source', () => {
    const r = keyboard();
    r.handle({ type: 'focus', id: 'u0' });
    r.handle({ type: 'confirm' });
    r.handle({ type: 'focus', id: 'pile' });
    expect(r.handle({ type: 'confirm' })).toEqual([
      { kind: 'drop', unitId: 'u0', targetId: 'pile' },
    ]);
  });

  it('emits a lever pull when the lever is confirmed with nothing held', () => {
    const r = keyboard();
    r.handle({ type: 'focus', id: 'lever' });
    expect(r.handle({ type: 'confirm' })).toEqual([{ kind: 'pullLever' }]);
  });

  it('ignores a lever confirm while holding a unit, rather than dropping it there', () => {
    const r = keyboard();
    r.handle({ type: 'focus', id: 'u0' });
    r.handle({ type: 'confirm' });
    r.handle({ type: 'focus', id: 'lever' });
    expect(r.handle({ type: 'confirm' })).toEqual([]);
  });

  it('ignores a confirm with nothing focused', () => {
    expect(keyboard().handle({ type: 'confirm' })).toEqual([]);
  });
});

describe('route equivalence — the construct-validity guarantee', () => {
  // Design §6.3. If these ever diverge, the input route has become part of the
  // construct being measured, and the learner model is reading motor skill as
  // mathematics.
  it('produces the same intents for the same logical placement', () => {
    const p = pointer({ '0,0': 'u0', '50,50': 'c0' });
    const dragIntents = [
      ...p.handle({ type: 'down', x: 0, y: 0 }),
      ...p.handle({ type: 'move', x: 50, y: 50 }),
      ...p.handle({ type: 'up', x: 50, y: 50 }),
    ];

    const k = keyboard();
    const keyIntents = [
      ...k.handle({ type: 'focus', id: 'u0' }),
      ...k.handle({ type: 'confirm' }),
      ...k.handle({ type: 'focus', id: 'c0' }),
      ...k.handle({ type: 'confirm' }),
    ];

    expect(keyIntents).toEqual(dragIntents);
  });

  it('produces the same intents for the same return to source', () => {
    const p = pointer({ '0,0': 'u0', '40,40': 'pile' });
    const dragIntents = [
      ...p.handle({ type: 'down', x: 0, y: 0 }),
      ...p.handle({ type: 'move', x: 40, y: 40 }),
      ...p.handle({ type: 'up', x: 40, y: 40 }),
    ];

    const k = keyboard();
    const keyIntents = [
      ...k.handle({ type: 'focus', id: 'u0' }),
      ...k.handle({ type: 'confirm' }),
      ...k.handle({ type: 'focus', id: 'pile' }),
      ...k.handle({ type: 'confirm' }),
    ];

    expect(keyIntents).toEqual(dragIntents);
  });

  it('produces the same intents for the same lever pull', () => {
    const p = pointer({ '9,9': 'lever' });
    p.handle({ type: 'down', x: 9, y: 9 });
    const dragIntents = p.handle({ type: 'up', x: 9, y: 9 });

    const k = keyboard();
    k.handle({ type: 'focus', id: 'lever' });
    const keyIntents = k.handle({ type: 'confirm' });

    expect(keyIntents).toEqual(dragIntents);
  });

  it('produces the same intents for the same abandoned interaction', () => {
    const p = pointer({ '0,0': 'u0' });
    p.handle({ type: 'down', x: 0, y: 0 });
    p.handle({ type: 'move', x: 50, y: 0 });
    const dragIntents = p.handle({ type: 'cancel' });

    const k = keyboard();
    k.handle({ type: 'focus', id: 'u0' });
    k.handle({ type: 'confirm' });
    const keyIntents = k.handle({ type: 'cancel' });

    expect(keyIntents).toEqual(dragIntents);
  });
});
