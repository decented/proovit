/**
 * basket-planner — model property tests + template sanity. Headless: models import no DOM.
 */

import { describe, expect, it } from 'vitest';
import { createRng } from '@core/rng';
import {
  BasketPlannerModel,
  planDeal,
  type SerializedBasketPlanner,
} from '@ui/minigames/models/basket-planner-model';
import { countErrorCode } from '@ui/minigames/models/counting';
import { basketPlannerTemplates } from '@content/templates-ext/basket-planner';
import { mgBasketPlanner } from '@content/strings/en-GB/mg-basket-planner';
import { catalogue } from '@content/strings/index';
import { lintCatalogue } from '@core/session/stringLint';
import { evalBool, evalNumber } from '@core/generator/expression';

const SWEEPS = 60;

// ---------------------------------------------------------------------------
// planDeal
// ---------------------------------------------------------------------------

describe('planDeal', () => {
  it('fills each basket to capacity in order with zero leftover on an exact multiple', () => {
    const { perBasket, leftoverOnBench } = planDeal(12, 4, 3);
    expect(perBasket).toEqual([3, 3, 3, 3]);
    expect(leftoverOnBench).toBe(0);
  });

  it('too few baskets leaves items on the bench', () => {
    const { perBasket, leftoverOnBench } = planDeal(12, 2, 3);
    expect(perBasket).toEqual([3, 3]);
    expect(leftoverOnBench).toBe(6);
  });

  it('too many baskets leaves the extras empty', () => {
    const { perBasket, leftoverOnBench } = planDeal(12, 5, 3);
    expect(perBasket).toEqual([3, 3, 3, 3, 0]);
    expect(leftoverOnBench).toBe(0);
  });

  it('zero baskets deals nothing', () => {
    const { perBasket, leftoverOnBench } = planDeal(8, 0, 4);
    expect(perBasket).toEqual([]);
    expect(leftoverOnBench).toBe(8);
  });

  it('conserves total = dealt + leftover across a random sweep', () => {
    const rng = createRng('deal-plan-sweep');
    for (let i = 0; i < SWEEPS; i++) {
      const total = rng.int(0, 30);
      const baskets = rng.int(0, 10);
      const cap = rng.int(1, 8);
      const { perBasket, leftoverOnBench } = planDeal(total, baskets, cap);
      expect(perBasket.length).toBe(baskets);
      expect(perBasket.every((n) => n >= 0 && n <= cap)).toBe(true);
      expect(perBasket.reduce((a, b) => a + b, 0) + leftoverOnBench).toBe(total);
    }
  });
});

// ---------------------------------------------------------------------------
// BasketPlannerModel
// ---------------------------------------------------------------------------

describe('BasketPlannerModel — unknownSlot "groups"', () => {
  const cfg = { total: 18, unknownSlot: 'groups' as const, known: 3, expected: 6 };

  it('is incomplete until at least one basket is set', () => {
    const model = new BasketPlannerModel(cfg);
    expect(model.canCommit()).toBe(false);
    expect(model.classifyCommit()).toMatchObject({ commitable: false, errorCodes: ['INCOMPLETE'] });
  });

  it('classifies the exact basket count as correct', () => {
    const model = new BasketPlannerModel(cfg);
    model.setStated(6);
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(true);
    expect(cls.errorCodes).toEqual([]);
    expect(cls.producedValue).toBe(6);
  });

  it('too few baskets -> COUNT_SKIP; too many -> COUNT_DOUBLE (design note mapping)', () => {
    const few = new BasketPlannerModel(cfg);
    few.setStated(4);
    expect(few.classifyCommit().errorCodes).toEqual([countErrorCode(4, 6)]);
    expect(few.classifyCommit().errorCodes).toEqual(['COUNT_SKIP']);

    const many = new BasketPlannerModel(cfg);
    many.setStated(9);
    expect(many.classifyCommit().errorCodes).toEqual(['COUNT_DOUBLE']);
  });

  it('plan() deals total across the stated basket count at the fixed per-basket cap', () => {
    const model = new BasketPlannerModel(cfg);
    model.setStated(4); // too few: 4 * 3 = 12 < 18
    expect(model.plan()).toEqual(planDeal(18, 4, 3));
    expect(model.plan().leftoverOnBench).toBe(6);
  });
});

describe('BasketPlannerModel — unknownSlot "perGroup"', () => {
  const cfg = { total: 18, unknownSlot: 'perGroup' as const, known: 6, expected: 3 };

  it('classifies the exact per-basket amount as correct', () => {
    const model = new BasketPlannerModel(cfg);
    model.setStated(3);
    expect(model.classifyCommit().correct).toBe(true);
  });

  it('plan() deals total across the fixed basket count at the stated per-basket amount', () => {
    const model = new BasketPlannerModel(cfg);
    model.setStated(2); // too few each: 6 * 2 = 12 < 18
    expect(model.plan()).toEqual(planDeal(18, 6, 2));
    expect(model.plan().leftoverOnBench).toBe(6);
  });
});

describe('BasketPlannerModel — mechanics', () => {
  it('adjust clamps to [0, 99] and setStated no-ops on the same value', () => {
    const model = new BasketPlannerModel({ total: 10, unknownSlot: 'groups', known: 2, expected: 5 });
    expect(model.adjust(-3).accepted).toBe(false); // 0 -> clamped 0, no change
    model.setStated(5);
    expect(model.setStated(5).accepted).toBe(false);
    model.setStated(500);
    expect(model.state().stated).toBe(99);
  });

  it('undo restores the previous stated value; silentRestore does not count as a child undo', () => {
    const model = new BasketPlannerModel({ total: 10, unknownSlot: 'groups', known: 2, expected: 5 });
    model.setStated(3);
    model.setStated(5);
    expect(model.undo()).toBe(true);
    expect(model.state().stated).toBe(3);
    expect(model.undoCount).toBe(1);
    model.setStated(4);
    expect(model.silentRestore()).toBe(true);
    expect(model.state().stated).toBe(3);
    expect(model.undoCount).toBe(1);
  });

  it('undo/silentRestore on an empty history is a no-op', () => {
    const model = new BasketPlannerModel({ total: 10, unknownSlot: 'groups', known: 2, expected: 5 });
    expect(model.undo()).toBe(false);
    expect(model.silentRestore()).toBe(false);
  });

  it('serialize/restore round-trips exact semantic state', () => {
    const model = new BasketPlannerModel({ total: 18, unknownSlot: 'perGroup', known: 6, expected: 3 });
    model.setStated(2);
    model.adjust(1);
    model.undo();
    const restored = BasketPlannerModel.restore(model.serialize() as SerializedBasketPlanner);
    expect(restored.state()).toEqual(model.state());
    expect(restored.config).toEqual(model.config);
    expect(restored.undoCount).toBe(model.undoCount);
  });

  it('never desyncs stated vs. plan() total under a random sweep of adjustments', () => {
    const rng = createRng('basket-model-sweep');
    for (let i = 0; i < SWEEPS; i++) {
      const total = rng.int(4, 30);
      const known = rng.int(1, 8);
      const unknownSlot = rng.next() < 0.5 ? ('groups' as const) : ('perGroup' as const);
      const model = new BasketPlannerModel({ total, unknownSlot, known, expected: 1 });
      for (let step = 0; step < 20; step++) {
        model.adjust(rng.next() < 0.5 ? 1 : -1);
      }
      const { perBasket, leftoverOnBench } = model.plan();
      const basketsCount = unknownSlot === 'groups' ? model.state().stated : known;
      expect(perBasket.length).toBe(basketsCount);
      expect(perBasket.reduce((a, b) => a + b, 0) + leftoverOnBench).toBe(total);
    }
  });
});

// ---------------------------------------------------------------------------
// Template sanity
// ---------------------------------------------------------------------------

const CARE_CHORES = ['feeding', 'water', 'mucking-out', 'egg-collection'];

describe('basketPlannerTemplates', () => {
  it('ships a sharing and a grouping template per care chore (N-81)', () => {
    for (const chore of CARE_CHORES) {
      const mine = basketPlannerTemplates.filter((t) => t.scenarioTags.includes(chore));
      expect(mine.map((t) => t.unknownSlots[0]).sort(), `basket-planner templates tagged ${chore}`).toEqual(['groups', 'perGroup']);
    }
    for (const t of basketPlannerTemplates) {
      expect(t.status).toBe('live');
      expect(String(t.minigameId)).toBe('basket-planner');
      expect(t.unknownSlots).toHaveLength(1);
    }
  });

  it('every template carries >= 2 curatedFallbacks consistent with its constraints and both solutions', () => {
    for (const t of basketPlannerTemplates) {
      expect(t.curatedFallbacks.length).toBeGreaterThanOrEqual(2);
      for (const binding of t.curatedFallbacks) {
        for (const c of t.constraints) {
          expect(evalBool(c, binding), `${t.templateId}: ${c}`).toBe(true);
        }
        for (const slot of t.unknownSlots) {
          const solution = t.solution[slot];
          expect(solution, `${t.templateId}: no solution for ${slot}`).toBeTruthy();
          expect(evalNumber(solution!, binding)).toBe(binding[slot]);
        }
      }
    }
  });

  it('every promptPattern textKey resolves in the merged string catalogue and does not leak its own unknown', () => {
    for (const t of basketPlannerTemplates) {
      for (const slot of t.unknownSlots) {
        const pattern = t.promptPatterns[slot];
        expect(pattern, `${t.templateId}: no promptPattern for ${slot}`).toBeTruthy();
        const entry = catalogue[pattern!.textKey];
        expect(entry, `${t.templateId}: missing ${pattern!.textKey}`).toBeTruthy();
        expect(entry!.text.includes(`{${slot}}`)).toBe(false);
      }
    }
  });

  it('each half declares its division: how many in each is sharing, how many baskets is grouping (N-81)', () => {
    for (const t of basketPlannerTemplates) {
      expect(t.divisionSemantics).toBe(t.unknownSlots[0] === 'perGroup' ? 'sharing' : 'grouping');
    }
  });
});

describe('mg-basket-planner string catalogue', () => {
  it('passes the voice lint (no banned lexemes, no school register, actions carry an iconId)', () => {
    const issues = lintCatalogue(mgBasketPlanner);
    expect(issues).toEqual([]);
  });
});
