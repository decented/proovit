/**
 * fact-triangle — model property tests + template sanity. Headless: the model imports no DOM.
 */

import { describe, expect, it } from 'vitest';
import { createRng } from '@core/rng';
import { FactTriangleModel } from '@ui/minigames/models/fact-triangle-model';
import type { SerializedFactTriangle } from '@ui/minigames/models/fact-triangle-model';
import { factTriangleTemplates } from '@content/templates-ext/fact-triangle';
import { templateServesAtom } from '@core/generator/authoring';
import { mgFactTriangle } from '@content/strings/en-GB/mg-fact-triangle';
import { lintCatalogue } from '@core/session/stringLint';
import { learning } from '@tuning/index';
import type { ChoreId } from '@core/types';

const SWEEPS = 60;
const CHORES: readonly ChoreId[] = ['feeding', 'water', 'mucking-out', 'egg-collection'];

describe('FactTriangleModel', () => {
  it('the answer is whichever corner is blank', () => {
    const product = new FactTriangleModel({ a: 6, b: 7, product: 42, unknown: 'product' });
    expect(product.answer()).toBe(42);
    const factorA = new FactTriangleModel({ a: 6, b: 7, product: 42, unknown: 'a' });
    expect(factorA.answer()).toBe(6);
    const factorB = new FactTriangleModel({ a: 6, b: 7, product: 42, unknown: 'b' });
    expect(factorB.answer()).toBe(7);
  });

  it('starts blank and cannot commit', () => {
    const model = new FactTriangleModel({ a: 6, b: 7, product: 42, unknown: 'product' });
    expect(model.state().value).toBeNull();
    expect(model.canCommit()).toBe(false);
    const cls = model.classifyCommit();
    expect(cls.commitable).toBe(false);
    expect(cls.errorCodes).toEqual(['INCOMPLETE']);
  });

  it('is correct exactly when the keyed value matches the blank corner', () => {
    const model = new FactTriangleModel({ a: 6, b: 7, product: 42, unknown: 'product' });
    model.setValue(42);
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(true);
    expect(cls.errorCodes).toEqual([]);
    expect(cls.producedValue).toBe(42);
  });

  it('a wrong entry is TOTAL_MISMATCH and never mutates on classification', () => {
    const model = new FactTriangleModel({ a: 6, b: 7, product: 42, unknown: 'product' });
    model.setValue(48); // 6 + 7 x something slip, plausible but wrong
    const before = JSON.stringify(model.state());
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(false);
    expect(cls.errorCodes).toEqual(['TOTAL_MISMATCH']);
    expect(JSON.stringify(model.state())).toBe(before);
  });

  it('rejects negative or non-integer keys', () => {
    const model = new FactTriangleModel({ a: 6, b: 7, product: 42, unknown: 'a' });
    expect(model.setValue(-1)).toBe(false);
    expect(model.setValue(2.5)).toBe(false);
  });

  it('clear() returns to blank', () => {
    const model = new FactTriangleModel({ a: 6, b: 7, product: 42, unknown: 'b' });
    model.setValue(7);
    model.clear();
    expect(model.state().value).toBeNull();
    expect(model.canCommit()).toBe(false);
  });

  it('serialize/restore round-trips config and state exactly', () => {
    const model = new FactTriangleModel({ a: 4, b: 8, product: 32, unknown: 'a' });
    model.setValue(4);
    const data: SerializedFactTriangle = model.serialize();
    const restored = FactTriangleModel.restore(data);
    expect(restored.config).toEqual(model.config);
    expect(restored.state()).toEqual(model.state());
  });

  it('property sweep: classification never mutates, and correctness always matches the blank corner', () => {
    const rng = createRng('fact-triangle-conservation');
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      const a = rng.int(2, 12);
      const b = rng.int(2, 12);
      const product = a * b;
      const unknown = rng.pick(['a', 'b', 'product'] as const);
      const model = new FactTriangleModel({ a, b, product, unknown });
      for (let move = 0; move < 15; move++) {
        const roll = rng.next();
        if (roll < 0.6) model.setValue(rng.int(0, product + 5));
        else model.clear();
        const before = JSON.stringify(model.state());
        const cls = model.classifyCommit();
        expect(JSON.stringify(model.state())).toBe(before);
        if (model.state().value !== null) {
          expect(cls.correct).toBe(model.state().value === model.answer());
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Template sanity — mult family (any corner blank) + div family (quotient
// blank), four chore fictions each.
// ---------------------------------------------------------------------------

describe('fact-triangle templates', () => {
  it('serves a mult template and a div template per chore, all live', () => {
    expect(factTriangleTemplates.length).toBe(8);
    for (const t of factTriangleTemplates) {
      expect(t.minigameId).toBe('fact-triangle');
      expect(t.status).toBe('live');
    }
    for (const chore of CHORES) {
      const own = factTriangleTemplates.filter((t) => t.scenarioTags.includes(chore));
      expect(own.length, `${chore} has exactly two fact-triangle templates`).toBe(2);
      const mult = own.find((t) => t.unknownSlots.length === 3)!;
      const div = own.find((t) => t.unknownSlots.length === 1)!;
      expect([...mult.unknownSlots].sort()).toEqual(['a', 'b', 'product']);
      expect(div.unknownSlots).toEqual(['a']);
    }
  });

  it('the mult family serves mult.fact and the div family serves div.fact', () => {
    for (const chore of CHORES) {
      const own = factTriangleTemplates.filter((t) => t.scenarioTags.includes(chore));
      const mult = own.find((t) => t.unknownSlots.length === 3)!;
      const div = own.find((t) => t.unknownSlots.length === 1)!;
      expect(templateServesAtom(mult, 'mult.fact.6x7')).toBe(true);
      expect(templateServesAtom(div, 'div.fact.42by7')).toBe(true);
    }
  });

  it('operandBinding pins the exact requested fact for both families', () => {
    for (const t of factTriangleTemplates) {
      expect(t.operandBinding).toBeDefined();
      if (t.unknownSlots.length === 3) {
        expect(t.operandBinding).toEqual({ a: 'a', b: 'b', result: 'product' });
      } else {
        expect(t.operandBinding).toEqual({ a: 'product', b: 'b', result: 'a' });
      }
    }
  });

  it('every curated fallback satisfies product = a * b and its own declared ranges', () => {
    for (const t of factTriangleTemplates) {
      expect(t.curatedFallbacks.length).toBeGreaterThanOrEqual(
        learning.generator.curatedFallbacksPerTemplate,
      );
      for (const fb of t.curatedFallbacks) {
        expect(fb.product).toBe((fb.a ?? NaN) * (fb.b ?? NaN));
        for (const v of t.variables) {
          const value = fb[v.name];
          expect(value, `${t.templateId} fallback missing ${v.name}`).toBeDefined();
          expect(value ?? NaN).toBeGreaterThanOrEqual(v.min);
          expect(value ?? NaN).toBeLessThanOrEqual(v.max);
        }
      }
    }
  });

  it('the solution formulas match the declared constraint', () => {
    for (const t of factTriangleTemplates) {
      if (t.unknownSlots.length === 3) {
        expect(t.solution).toEqual({ product: 'a * b', a: 'product / b', b: 'product / a' });
      } else {
        expect(t.solution).toEqual({ a: 'product / b' });
      }
    }
  });

  it('shares one representation set across all four chores per family (parity by construction)', () => {
    const multModes = factTriangleTemplates
      .filter((t) => t.unknownSlots.length === 3)
      .map((t) => [...t.representationModes].sort().join(','));
    const divModes = factTriangleTemplates
      .filter((t) => t.unknownSlots.length === 1)
      .map((t) => [...t.representationModes].sort().join(','));
    expect(new Set(multModes).size).toBe(1);
    expect(new Set(divModes).size).toBe(1);
  });

  it('every prompt pattern key resolves in the catalogue, carries an icon, references only given corners and leaks no numeral', () => {
    for (const t of factTriangleTemplates) {
      for (const [unknownSlot, pattern] of Object.entries(t.promptPatterns)) {
        const entry = mgFactTriangle[pattern.textKey];
        expect(entry, `${t.templateId}: ${pattern.textKey} in catalogue`).toBeDefined();
        expect(pattern.iconId).toBeTruthy();
        expect(entry!.text).not.toMatch(/[0-9]/);
        expect(entry!.text).not.toContain(`{${unknownSlot}}`);
      }
    }
  });
});

describe('mg-fact-triangle string catalogue', () => {
  it('passes the voice lint (no banned lexemes, no school register, actions carry an iconId)', () => {
    const issues = lintCatalogue(mgFactTriangle);
    expect(issues).toEqual([]);
  });
});
