/**
 * muck-clearing — model property tests + template sanity. Headless: models import no DOM.
 */

import { describe, expect, it } from 'vitest';
import { createRng } from '@core/rng';
import {
  MuckScoopModel,
  MuckTripsModel,
  planTrips,
  type SerializedMuckScoop,
  type SerializedMuckTrips,
} from '@ui/minigames/models/muck-clearing-model';
import { countErrorCode } from '@ui/minigames/models/counting';
import { muckClearingTemplates } from '@content/templates-ext/muck-clearing';
import { mgMuckClearing } from '@content/strings/en-GB/mg-muck-clearing';
import { catalogue } from '@content/strings/index';
import { lintCatalogue } from '@core/session/stringLint';
import { evalBool, evalNumber } from '@core/generator/expression';

const SWEEPS = 60;

// ---------------------------------------------------------------------------
// MuckScoopModel (count / left families)
// ---------------------------------------------------------------------------

describe('MuckScoopModel', () => {
  it('scoops in bounds, rejects out of bounds and repeats', () => {
    const model = new MuckScoopModel({ activeCount: 5 });
    expect(model.scoop(-1).accepted).toBe(false);
    expect(model.scoop(5).accepted).toBe(false);
    expect(model.scoop(0).accepted).toBe(true);
    expect(model.scoop(0).accepted).toBe(false); // already scooped
    expect(model.producedValue()).toBe(1);
  });

  it('conserves scoop count under any sequence of taps and undos', () => {
    const rng = createRng('scoop-conservation');
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      const activeCount = rng.int(3, 12);
      const model = new MuckScoopModel({ activeCount });
      const everScooped = new Set<number>();
      for (let step = 0; step < 40; step++) {
        const roll = rng.next();
        const id = rng.int(0, activeCount - 1);
        if (roll < 0.6) {
          if (model.scoop(id).accepted) everScooped.add(id);
        } else if (roll < 0.85) {
          if (model.unscoop(id).accepted) everScooped.delete(id);
        } else {
          model.undo();
        }
        expect(model.producedValue()).toBeGreaterThanOrEqual(0);
        expect(model.producedValue()).toBeLessThanOrEqual(activeCount);
      }
    }
  });

  it('keypad path (setStated) overrides the tap set and vice versa', () => {
    const model = new MuckScoopModel({ activeCount: 10 });
    model.scoop(0);
    model.scoop(1);
    expect(model.producedValue()).toBe(2);
    model.setStated(7);
    expect(model.producedValue()).toBe(7);
    expect(model.state().scoopedIds).toEqual([]);
    model.scoop(3);
    expect(model.producedValue()).toBe(1); // keypad override cleared by a tap
  });

  it('clamps keypad entry to [0, 99]', () => {
    const model = new MuckScoopModel({ activeCount: 10 });
    model.setStated(-5);
    expect(model.producedValue()).toBe(0);
    model.setStated(500);
    expect(model.producedValue()).toBe(99);
  });

  it('classifies an exact scoop as correct with no error codes', () => {
    const model = new MuckScoopModel({ activeCount: 4 });
    for (let i = 0; i < 4; i++) model.scoop(i);
    const cls = model.classifyCommit();
    expect(cls.commitable).toBe(true);
    expect(cls.correct).toBe(true);
    expect(cls.errorCodes).toEqual([]);
    expect(cls.producedValue).toBe(4);
  });

  it('reuses COUNT_SKIP/COUNT_DOUBLE for under/over counts (design note: no new codes)', () => {
    const under = new MuckScoopModel({ activeCount: 6 });
    under.setStated(4);
    expect(under.classifyCommit().errorCodes).toEqual(['COUNT_SKIP']);
    expect(under.classifyCommit().errorCodes[0]).toBe(countErrorCode(4, 6));

    const over = new MuckScoopModel({ activeCount: 6 });
    over.setStated(9);
    expect(over.classifyCommit().errorCodes).toEqual(['COUNT_DOUBLE']);
    expect(over.classifyCommit().errorCodes[0]).toBe(countErrorCode(9, 6));
  });

  it('is always commitable (overlay gates completeness via the disabled commit control)', () => {
    const model = new MuckScoopModel({ activeCount: 3 });
    expect(model.canCommit()).toBe(true);
    expect(model.classifyCommit().commitable).toBe(true);
  });

  it('undo restores the previous scoop set exactly', () => {
    const model = new MuckScoopModel({ activeCount: 5 });
    model.scoop(0);
    model.scoop(1);
    const before = model.state().scoopedIds;
    model.scoop(2);
    expect(model.undo()).toBe(true);
    expect(model.state().scoopedIds).toEqual(before);
    expect(model.undoCount).toBe(1);
  });

  it('undo on an empty history is a no-op', () => {
    const model = new MuckScoopModel({ activeCount: 5 });
    expect(model.undo()).toBe(false);
    expect(model.silentRestore()).toBe(false);
  });

  it('silentRestore restores state without counting as a child undo', () => {
    const model = new MuckScoopModel({ activeCount: 5 });
    model.scoop(0);
    model.scoop(1);
    expect(model.silentRestore()).toBe(true);
    expect(model.state().scoopedIds).toEqual([0]);
    expect(model.undoCount).toBe(0);
  });

  it('serialize/restore round-trips exact semantic state', () => {
    const model = new MuckScoopModel({ activeCount: 8 });
    model.scoop(0);
    model.scoop(3);
    model.undo();
    const serialized = model.serialize();
    const restored = MuckScoopModel.restore(serialized as SerializedMuckScoop);
    expect(restored.state()).toEqual(model.state());
    expect(restored.config).toEqual(model.config);
    expect(restored.undoCount).toBe(model.undoCount);
  });
});

// ---------------------------------------------------------------------------
// planTrips / MuckTripsModel
// ---------------------------------------------------------------------------

describe('planTrips', () => {
  it('splits the total into perTrip-sized loads with zero leftover on an exact multiple', () => {
    const { loads, leftover } = planTrips(12, 4, 3);
    expect(loads).toEqual([4, 4, 4]);
    expect(leftover).toBe(0);
  });

  it('leaves poos on the floor when too few trips are stated', () => {
    const { loads, leftover } = planTrips(12, 4, 2);
    expect(loads).toEqual([4, 4]);
    expect(leftover).toBe(4);
  });

  it('the extra trip carries nothing once the floor is already clear', () => {
    const { loads, leftover } = planTrips(12, 4, 5);
    expect(loads).toEqual([4, 4, 4, 0, 0]);
    expect(leftover).toBe(0);
  });

  it('zero trips carries nothing and leaves everything', () => {
    const { loads, leftover } = planTrips(9, 3, 0);
    expect(loads).toEqual([]);
    expect(leftover).toBe(9);
  });

  it('never produces a negative load or leftover across a random sweep', () => {
    const rng = createRng('trips-plan-sweep');
    for (let i = 0; i < SWEEPS; i++) {
      const total = rng.int(0, 30);
      const perTrip = rng.int(1, 8);
      const trips = rng.int(0, 10);
      const { loads, leftover } = planTrips(total, perTrip, trips);
      expect(loads.every((l) => l >= 0)).toBe(true);
      expect(leftover).toBeGreaterThanOrEqual(0);
      expect(loads.reduce((a, b) => a + b, 0) + leftover).toBe(total);
    }
  });
});

describe('MuckTripsModel', () => {
  it('is incomplete at zero trips, then commitable once a trip is set', () => {
    const model = new MuckTripsModel({ total: 12, perTrip: 4, expectedTrips: 3 });
    expect(model.canCommit()).toBe(false);
    expect(model.classifyCommit()).toMatchObject({ commitable: false, errorCodes: ['INCOMPLETE'] });
    model.adjust(1);
    expect(model.canCommit()).toBe(true);
  });

  it('classifies the exact trip count as correct', () => {
    const model = new MuckTripsModel({ total: 12, perTrip: 4, expectedTrips: 3 });
    model.setTrips(3);
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(true);
    expect(cls.errorCodes).toEqual([]);
    expect(cls.producedValue).toBe(3);
  });

  it('reuses COUNT_SKIP/COUNT_DOUBLE for a wrong trip count', () => {
    const under = new MuckTripsModel({ total: 12, perTrip: 4, expectedTrips: 3 });
    under.setTrips(2);
    expect(under.classifyCommit().errorCodes).toEqual(['COUNT_SKIP']);

    const over = new MuckTripsModel({ total: 12, perTrip: 4, expectedTrips: 3 });
    over.setTrips(5);
    expect(over.classifyCommit().errorCodes).toEqual(['COUNT_DOUBLE']);
  });

  it('adjust clamps to [0, 99] and setTrips no-ops on the same value', () => {
    const model = new MuckTripsModel({ total: 12, perTrip: 4, expectedTrips: 3 });
    expect(model.adjust(-5).accepted).toBe(false); // 0 -> clamped 0, no change
    model.setTrips(3);
    expect(model.setTrips(3).accepted).toBe(false);
    model.setTrips(500);
    expect(model.state().statedTrips).toBe(99);
  });

  it('plan() matches the pure planTrips helper', () => {
    const model = new MuckTripsModel({ total: 10, perTrip: 3, expectedTrips: 4 });
    model.setTrips(2);
    expect(model.plan()).toEqual(planTrips(10, 3, 2));
  });

  it('serialize/restore round-trips exact semantic state', () => {
    const model = new MuckTripsModel({ total: 12, perTrip: 4, expectedTrips: 3 });
    model.setTrips(2);
    model.adjust(1);
    model.undo();
    const restored = MuckTripsModel.restore(model.serialize() as SerializedMuckTrips);
    expect(restored.state()).toEqual(model.state());
    expect(restored.config).toEqual(model.config);
  });
});

// ---------------------------------------------------------------------------
// Template sanity
// ---------------------------------------------------------------------------

describe('muckClearingTemplates', () => {
  it('ships exactly the three designed families, tagged mucking-out', () => {
    expect(muckClearingTemplates.map((t) => t.templateId).sort()).toEqual([
      'muck-clear-count',
      'muck-clear-left',
      'muck-clear-trips',
    ]);
    for (const t of muckClearingTemplates) {
      expect(t.scenarioTags).toContain('mucking-out');
      expect(t.status).toBe('live');
      expect(String(t.minigameId)).toBe('muck-clearing');
    }
  });

  it('every template carries >= 2 curatedFallbacks consistent with its constraints and solution', () => {
    for (const t of muckClearingTemplates) {
      expect(t.curatedFallbacks.length).toBeGreaterThanOrEqual(2);
      for (const binding of t.curatedFallbacks) {
        for (const c of t.constraints) {
          expect(evalBool(c, binding as Record<string, number>), `${t.templateId}: ${c}`).toBe(true);
        }
        for (const slot of t.unknownSlots) {
          const solution = t.solution[slot];
          expect(solution, `${t.templateId}: no solution for ${slot}`).toBeTruthy();
          const expected = binding[slot];
          expect(expected, `${t.templateId}: fallback missing ${slot}`).toBeDefined();
          expect(evalNumber(solution!, binding as Record<string, number>)).toBe(expected);
        }
      }
    }
  });

  it('every promptPattern textKey resolves in the merged string catalogue', () => {
    for (const t of muckClearingTemplates) {
      for (const slot of t.unknownSlots) {
        const pattern = t.promptPatterns[slot];
        expect(pattern, `${t.templateId}: no promptPattern for ${slot}`).toBeTruthy();
        expect(catalogue[pattern!.textKey], `${t.templateId}: missing ${pattern!.textKey}`).toBeTruthy();
      }
    }
    expect(catalogue['tasks.item.dropping']).toBeTruthy();
    expect(catalogue['tasks.item.dropping.plural']).toBeTruthy();
  });

  it('the count family shows what it counts (countVisible) and the others do not leak the unknown', () => {
    const count = muckClearingTemplates.find((t) => t.templateId === 'muck-clear-count')!;
    expect(count.countVisible).toBe(true);
    const left = muckClearingTemplates.find((t) => t.templateId === 'muck-clear-left')!;
    // The 'left' prompt text itself must not reference {left} (leakage rule).
    const leftText = catalogue[left.promptPatterns['left']!.textKey]!.text;
    expect(leftText.includes('{left}')).toBe(false);
    const trips = muckClearingTemplates.find((t) => t.templateId === 'muck-clear-trips')!;
    const tripsText = catalogue[trips.promptPatterns['trips']!.textKey]!.text;
    expect(tripsText.includes('{trips}')).toBe(false);
  });
});

describe('mg-muck-clearing string catalogue', () => {
  it('passes the voice lint (no banned lexemes, no school register, actions carry an iconId)', () => {
    const issues = lintCatalogue(mgMuckClearing);
    expect(issues).toEqual([]);
  });
});
