/**
 * balance-scale — model property tests + template sanity. Headless: the model imports no DOM.
 */

import { describe, expect, it } from 'vitest';
import { createRng } from '@core/rng';
import { BalanceScaleModel } from '@ui/minigames/models/balance-scale-model';
import type { SerializedBalanceScale } from '@ui/minigames/models/balance-scale-model';
import { balanceScaleTemplates } from '@content/templates-ext/balance-scale';
import { templateServesAtom } from '@core/generator/authoring';
import { mgBalanceScale } from '@content/strings/en-GB/mg-balance-scale';
import { lintCatalogue } from '@core/session/stringLint';
import { learning } from '@tuning/index';
import type { ChoreId } from '@core/types';

const SWEEPS = 60;
const CHORES: readonly ChoreId[] = ['feeding', 'water', 'mucking-out', 'egg-collection'];

describe('BalanceScaleModel — compare mode', () => {
  it('trueRelation reflects the fixed loads', () => {
    expect(new BalanceScaleModel({ mode: 'compare', leftCount: 9, rightCount: 5 }).trueRelation()).toBe(
      'left',
    );
    expect(new BalanceScaleModel({ mode: 'compare', leftCount: 3, rightCount: 8 }).trueRelation()).toBe(
      'right',
    );
    expect(new BalanceScaleModel({ mode: 'compare', leftCount: 6, rightCount: 6 }).trueRelation()).toBe(
      'equal',
    );
  });

  it('cannot commit until a side is picked', () => {
    const model = new BalanceScaleModel({ mode: 'compare', leftCount: 9, rightCount: 5 });
    expect(model.canCommit()).toBe(false);
    const cls = model.classifyCommit();
    expect(cls.commitable).toBe(false);
    expect(cls.errorCodes).toEqual(['INCOMPLETE']);
  });

  it('is correct exactly when the picked side matches the true relation', () => {
    const model = new BalanceScaleModel({ mode: 'compare', leftCount: 9, rightCount: 5 });
    model.pickSide('left');
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(true);
    expect(cls.errorCodes).toEqual([]);
    expect(cls.producedValue).toBe(1); // encoded: left = 1
  });

  it('a wrong side is TOTAL_MISMATCH and classification never mutates', () => {
    const model = new BalanceScaleModel({ mode: 'compare', leftCount: 9, rightCount: 5 });
    model.pickSide('right');
    const before = JSON.stringify(model.state());
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(false);
    expect(cls.errorCodes).toEqual(['TOTAL_MISMATCH']);
    expect(JSON.stringify(model.state())).toBe(before);
  });

  it('the equal case is only correct when tapped for equal loads', () => {
    const model = new BalanceScaleModel({ mode: 'compare', leftCount: 6, rightCount: 6 });
    model.pickSide('equal');
    expect(model.classifyCommit().correct).toBe(true);
    model.pickSide('left');
    expect(model.classifyCommit().correct).toBe(false);
  });

  it.each([[5,3], [4,4], [2,6]])('matching off %i and %i preserves the answer and can be undone', (leftCount, rightCount) => {
    const model = new BalanceScaleModel({ mode:'compare', leftCount, rightCount });
    const expected = model.trueRelation();
    const pairs = Math.min(leftCount, rightCount);
    for (let i = 0; i < pairs; i++) expect(model.takePair().accepted).toBe(true);
    expect(model.takePair().accepted).toBe(false);
    expect(model.undo()).toBe(true);
    expect(model.leftLoad()).toBe(leftCount - pairs + 1);
    expect(model.rightLoad()).toBe(rightCount - pairs + 1);
    const restored = BalanceScaleModel.restore(model.serialize());
    expect(restored.takePair().accepted).toBe(true);
    expect(restored.leftLoad()).toBe(leftCount - pairs);
    expect(restored.rightLoad()).toBe(rightCount - pairs);
    restored.pickSide(expected);
    expect(restored.classifyCommit()).toMatchObject({ correct:true, snapshot:{leftCount,rightCount,paired:pairs} });
  });

  it('addBag/removeBag are no-ops in compare mode', () => {
    const model = new BalanceScaleModel({ mode: 'compare', leftCount: 9, rightCount: 5 });
    expect(model.addBag().accepted).toBe(false);
    expect(model.removeBag().accepted).toBe(false);
  });
});

describe('BalanceScaleModel — make-equal mode', () => {
  it('starts at the given starting load and can always commit', () => {
    const model = new BalanceScaleModel({ mode: 'make-equal', leftCount: 5, rightCount: 9 });
    expect(model.leftLoad()).toBe(5);
    expect(model.canCommit()).toBe(true); // always commitable — the world answers for it
    expect(model.classifyCommit().correct).toBe(false);
  });

  it('addBag increments the left load and is capped at the right pan', () => {
    const model = new BalanceScaleModel({ mode: 'make-equal', leftCount: 5, rightCount: 9 });
    for (let i = 0; i < 4; i++) expect(model.addBag().accepted).toBe(true);
    expect(model.leftLoad()).toBe(9);
    expect(model.addBag().accepted).toBe(false); // structurally capped, never overshoots
    expect(model.leftLoad()).toBe(9);
  });

  it('is correct exactly when the left load reaches the right pan', () => {
    const model = new BalanceScaleModel({ mode: 'make-equal', leftCount: 5, rightCount: 9 });
    for (let i = 0; i < 4; i++) model.addBag();
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(true);
    expect(cls.errorCodes).toEqual([]);
    expect(cls.producedValue).toBe(4);
  });

  it('too few bags is TOTAL_MISMATCH', () => {
    const model = new BalanceScaleModel({ mode: 'make-equal', leftCount: 5, rightCount: 9 });
    model.addBag();
    model.addBag();
    expect(model.classifyCommit().errorCodes).toEqual(['TOTAL_MISMATCH']);
  });

  it('removeBag takes back down to the starting load, and no further', () => {
    const model = new BalanceScaleModel({ mode: 'make-equal', leftCount: 5, rightCount: 9 });
    model.addBag();
    expect(model.removeBag().accepted).toBe(true);
    expect(model.leftLoad()).toBe(5);
    expect(model.removeBag().accepted).toBe(false);
  });

  it('undo restores exact prior state and counts; silentRestore does not count', () => {
    const model = new BalanceScaleModel({ mode: 'make-equal', leftCount: 5, rightCount: 9 });
    model.addBag();
    model.addBag();
    expect(model.undoCount).toBe(0);
    expect(model.undo()).toBe(true);
    expect(model.leftLoad()).toBe(6);
    expect(model.undoCount).toBe(1);
    model.addBag();
    expect(model.silentRestore()).toBe(true);
    expect(model.leftLoad()).toBe(6);
    expect(model.undoCount).toBe(1); // silent restore is not a child undo
  });

  it('pickSide is a no-op in make-equal mode', () => {
    const model = new BalanceScaleModel({ mode: 'make-equal', leftCount: 5, rightCount: 9 });
    expect(model.pickSide('left').accepted).toBe(false);
  });
});

describe('BalanceScaleModel — serialize', () => {
  it('serialize/restore round-trips config, state and undo count exactly', () => {
    const model = new BalanceScaleModel({ mode: 'make-equal', leftCount: 5, rightCount: 9 });
    model.addBag();
    model.addBag();
    model.undo();
    const data: SerializedBalanceScale = model.serialize();
    const restored = BalanceScaleModel.restore(data);
    expect(restored.config).toEqual(model.config);
    expect(restored.state()).toEqual(model.state());
    expect(restored.undoCount).toBe(model.undoCount);
  });

  it('property sweep: left load never leaves [leftCount, rightCount] under any sequence of moves', () => {
    const rng = createRng('balance-scale-conservation');
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      const leftCount = rng.int(2, 8);
      const rightCount = leftCount + rng.int(1, 8);
      const model = new BalanceScaleModel({ mode: 'make-equal', leftCount, rightCount });
      for (let move = 0; move < 40; move++) {
        const roll = rng.next();
        if (roll < 0.5) model.addBag();
        else if (roll < 0.85) model.removeBag();
        else model.undo();
        expect(model.leftLoad()).toBeGreaterThanOrEqual(leftCount);
        expect(model.leftLoad()).toBeLessThanOrEqual(rightCount);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Template sanity — compare family + make-equal family, four chore fictions
// each.
// ---------------------------------------------------------------------------

describe('balance-scale templates', () => {
  it('serves a compare template and a make-equal template per chore, all live', () => {
    expect(balanceScaleTemplates.length).toBe(8);
    for (const t of balanceScaleTemplates) {
      expect(t.minigameId).toBe('balance-scale');
      expect(t.status).toBe('live');
    }
    for (const chore of CHORES) {
      const own = balanceScaleTemplates.filter((t) => t.scenarioTags.includes(chore));
      expect(own.length, `${chore} has exactly two balance-scale templates`).toBe(2);
      expect(own.some((t) => t.unknownSlots.includes('moreSide'))).toBe(true);
      expect(own.some((t) => t.unknownSlots.includes('needed'))).toBe(true);
    }
  });

  it('the compare family serves counting.compare and the make-equal family serves sub.fact', () => {
    for (const chore of CHORES) {
      const own = balanceScaleTemplates.filter((t) => t.scenarioTags.includes(chore));
      const compare = own.find((t) => t.unknownSlots.includes('moreSide'))!;
      const makeEqual = own.find((t) => t.unknownSlots.includes('needed'))!;
      expect(templateServesAtom(compare, 'counting.compare.to10')).toBe(true);
      expect(templateServesAtom(makeEqual, 'sub.fact.10minus6')).toBe(true);
    }
  });

  it('every curated fallback satisfies its family law and its own declared ranges', () => {
    for (const t of balanceScaleTemplates) {
      expect(t.curatedFallbacks.length).toBeGreaterThanOrEqual(
        learning.generator.curatedFallbacksPerTemplate,
      );
      const isCompare = t.unknownSlots.includes('moreSide');
      for (const fb of t.curatedFallbacks) {
        if (isCompare) {
          expect(fb.moreSide).toBe((fb.leftCount ?? NaN) - (fb.rightCount ?? NaN));
        } else {
          expect(fb.heavierAmount).toBe((fb.startAmount ?? NaN) + (fb.needed ?? NaN));
        }
        for (const v of t.variables) {
          const value = fb[v.name];
          expect(value, `${t.templateId} fallback missing ${v.name}`).toBeDefined();
          expect(value ?? NaN).toBeGreaterThanOrEqual(v.min);
          expect(value ?? NaN).toBeLessThanOrEqual(v.max);
        }
      }
    }
  });

  it('the compare family includes at least one equal-loads fallback (the "same" case is taught too)', () => {
    for (const t of balanceScaleTemplates.filter((t) => t.unknownSlots.includes('moreSide'))) {
      expect(t.curatedFallbacks.some((fb) => fb.leftCount === fb.rightCount)).toBe(true);
    }
  });

  it('the solution formulas match the declared constraint', () => {
    for (const t of balanceScaleTemplates) {
      if (t.unknownSlots.includes('moreSide')) {
        expect(t.solution.moreSide).toBe('leftCount - rightCount');
      } else {
        expect(t.solution.needed).toBe('heavierAmount - startAmount');
        expect(t.operandBinding).toEqual({ a: 'heavierAmount', b: 'startAmount', result: 'needed' });
      }
    }
  });

  it('shares one representation set across all four chores per family (parity by construction)', () => {
    const compareModes = balanceScaleTemplates
      .filter((t) => t.unknownSlots.includes('moreSide'))
      .map((t) => [...t.representationModes].sort().join(','));
    const makeEqualModes = balanceScaleTemplates
      .filter((t) => t.unknownSlots.includes('needed'))
      .map((t) => [...t.representationModes].sort().join(','));
    expect(new Set(compareModes).size).toBe(1);
    expect(new Set(makeEqualModes).size).toBe(1);
  });

  it('every prompt pattern key resolves in the catalogue, carries an icon and leaks no numeral', () => {
    for (const t of balanceScaleTemplates) {
      for (const [unknownSlot, pattern] of Object.entries(t.promptPatterns)) {
        const entry = mgBalanceScale[pattern.textKey];
        expect(entry, `${t.templateId}: ${pattern.textKey} in catalogue`).toBeDefined();
        expect(pattern.iconId).toBeTruthy();
        expect(entry!.text).not.toMatch(/[0-9]/);
        expect(entry!.text).not.toContain(`{${unknownSlot}}`);
      }
    }
  });
});

describe('mg-balance-scale string catalogue', () => {
  it('passes the voice lint (no banned lexemes, no school register, actions carry an iconId)', () => {
    const issues = lintCatalogue(mgBalanceScale);
    expect(issues).toEqual([]);
  });
});
