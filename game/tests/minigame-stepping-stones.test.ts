/**
 * stepping-stones — model property tests + template sanity. Headless: the model imports no DOM.
 */

import { describe, expect, it } from 'vitest';
import { createRng } from '@core/rng';
import { SteppingStonesModel } from '@ui/minigames/models/stepping-stones-model';
import type { SerializedSteppingStones } from '@ui/minigames/models/stepping-stones-model';
import { steppingStonesTemplates } from '@content/templates-ext/stepping-stones';
import { templateServesAtom } from '@core/generator/authoring';
import { mgSteppingStones } from '@content/strings/en-GB/mg-stepping-stones';
import { lintCatalogue } from '@core/session/stringLint';
import { learning } from '@tuning/index';
import type { ChoreId } from '@core/types';

const SWEEPS = 60;
const CHORES: readonly ChoreId[] = ['feeding', 'water', 'mucking-out', 'egg-collection'];

describe('SteppingStonesModel — land mode', () => {
  it('starts with nothing chosen and cannot commit', () => {
    const model = new SteppingStonesModel({ mode: 'land', step: 3, start: 0, jumpCount: 4, answer: 12 });
    expect(model.state().value).toBeNull();
    expect(model.canCommit()).toBe(false);
  });

  it('classifies INCOMPLETE with no mutation while nothing is chosen', () => {
    const model = new SteppingStonesModel({ mode: 'land', step: 3, start: 0, jumpCount: 4, answer: 12 });
    const cls = model.classifyCommit();
    expect(cls.commitable).toBe(false);
    expect(cls.errorCodes).toEqual(['INCOMPLETE']);
    expect(cls.producedValue).toBeNull();
  });

  it('is correct exactly on the landing stone', () => {
    const model = new SteppingStonesModel({ mode: 'land', step: 3, start: 0, jumpCount: 4, answer: 12 });
    model.setValue(12);
    const cls = model.classifyCommit();
    expect(cls.commitable).toBe(true);
    expect(cls.correct).toBe(true);
    expect(cls.errorCodes).toEqual([]);
    expect(cls.producedValue).toBe(12);
  });

  it('flags a one-hop-off tap as SCALE_INTERVAL, never mutating state', () => {
    const model = new SteppingStonesModel({ mode: 'land', step: 3, start: 0, jumpCount: 4, answer: 12 });
    model.setValue(9); // one hop short (step = 3)
    const before = JSON.stringify(model.state());
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(false);
    expect(cls.errorCodes).toEqual(['SCALE_INTERVAL']);
    expect(JSON.stringify(model.state())).toBe(before);
    model.setValue(15); // one hop over
    expect(model.classifyCommit().errorCodes).toEqual(['SCALE_INTERVAL']);
  });

  it('flags anything else as TOTAL_MISMATCH', () => {
    const model = new SteppingStonesModel({ mode: 'land', step: 3, start: 0, jumpCount: 4, answer: 12 });
    model.setValue(1);
    expect(model.classifyCommit().errorCodes).toEqual(['TOTAL_MISMATCH']);
  });

  it('rejects negative or non-integer values', () => {
    const model = new SteppingStonesModel({ mode: 'land', step: 3, start: 0, jumpCount: 4, answer: 12 });
    expect(model.setValue(-1)).toBe(false);
    expect(model.setValue(1.5)).toBe(false);
    expect(model.state().value).toBeNull();
  });
});

describe('SteppingStonesModel — jumps mode', () => {
  it('the off-by-one-hop code fires for a single jump miscount (hop unit = 1)', () => {
    const model = new SteppingStonesModel({ mode: 'jumps', step: 4, start: 0, target: 20, answer: 5 });
    model.setValue(4);
    expect(model.classifyCommit().errorCodes).toEqual(['SCALE_INTERVAL']);
    model.setValue(6);
    expect(model.classifyCommit().errorCodes).toEqual(['SCALE_INTERVAL']);
    model.setValue(5);
    expect(model.classifyCommit().correct).toBe(true);
  });

  it('a wildly wrong jump count is TOTAL_MISMATCH, not SCALE_INTERVAL', () => {
    const model = new SteppingStonesModel({ mode: 'jumps', step: 4, start: 0, target: 20, answer: 5 });
    model.setValue(20); // way off — never mistaken for a single-hop slip
    expect(model.classifyCommit().errorCodes).toEqual(['TOTAL_MISMATCH']);
  });
});

describe('SteppingStonesModel — serialize / clear', () => {
  it('serialize/restore round-trips config and state exactly', () => {
    const model = new SteppingStonesModel({ mode: 'land', step: 2, start: 0, jumpCount: 6, answer: 12 });
    model.setValue(12);
    const data: SerializedSteppingStones = model.serialize();
    const restored = SteppingStonesModel.restore(data);
    expect(restored.config).toEqual(model.config);
    expect(restored.state()).toEqual(model.state());
  });

  it('clear() returns to null and cannot commit', () => {
    const model = new SteppingStonesModel({ mode: 'land', step: 2, start: 0, jumpCount: 6, answer: 12 });
    model.setValue(12);
    model.clear();
    expect(model.state().value).toBeNull();
    expect(model.canCommit()).toBe(false);
  });

  it('property sweep: classification never mutates state, in either mode', () => {
    const rng = createRng('stepping-stones-conservation');
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      const mode = rng.pick(['land', 'jumps'] as const);
      const step = rng.int(2, 6);
      const jumps = rng.int(2, 6);
      const answer = mode === 'land' ? step * jumps : jumps;
      const config =
        mode === 'land'
          ? { mode, step, start: 0, jumpCount: jumps, answer }
          : { mode, step, start: 0, target: step * jumps, answer };
      const model = new SteppingStonesModel(config);
      for (let move = 0; move < 20; move++) {
        const roll = rng.next();
        if (roll < 0.5) model.setValue(rng.int(0, step * jumps + 5));
        else if (roll < 0.8) model.clear();
        const before = JSON.stringify(model.state());
        model.classifyCommit();
        expect(JSON.stringify(model.state())).toBe(before);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Template sanity — two families, four chore fictions each.
// ---------------------------------------------------------------------------

describe('stepping-stones templates', () => {
  it('serves one land template and one jumps template per chore, all live', () => {
    expect(steppingStonesTemplates.length).toBe(8);
    for (const t of steppingStonesTemplates) {
      expect(t.minigameId).toBe('stepping-stones');
      expect(t.status).toBe('live');
    }
    for (const chore of CHORES) {
      const own = steppingStonesTemplates.filter((t) => t.scenarioTags.includes(chore));
      expect(own.length, `${chore} has exactly two stepping-stones templates`).toBe(2);
      expect(own.some((t) => t.unknownSlots.includes('landing'))).toBe(true);
      expect(own.some((t) => t.unknownSlots.includes('jumps'))).toBe(true);
    }
  });

  it('the land family serves mult.fact / skip-count and the jumps family serves div.fact', () => {
    for (const chore of CHORES) {
      const own = steppingStonesTemplates.filter((t) => t.scenarioTags.includes(chore));
      const land = own.find((t) => t.unknownSlots.includes('landing'))!;
      const jumps = own.find((t) => t.unknownSlots.includes('jumps'))!;
      expect(templateServesAtom(land, 'mult.fact.3x4')).toBe(true);
      expect(templateServesAtom(land, 'strategy.skip-count')).toBe(true);
      expect(templateServesAtom(jumps, 'div.fact.12by3')).toBe(true);
    }
  });

  it('water gets the pond skin (itemKind "stone"); the other three get posts', () => {
    for (const t of steppingStonesTemplates) {
      if (t.scenarioTags.includes('water')) expect(t.itemKind).toBe('stone');
      else expect(t.itemKind).not.toBe('stone');
    }
  });

  it('every curated fallback satisfies its family law and its own declared ranges', () => {
    for (const t of steppingStonesTemplates) {
      expect(t.curatedFallbacks.length).toBeGreaterThanOrEqual(
        learning.generator.curatedFallbacksPerTemplate,
      );
      const isLand = t.unknownSlots.includes('landing');
      for (const fb of t.curatedFallbacks) {
        if (isLand) {
          expect(fb.landing).toBe((fb.step ?? NaN) * (fb.jumps ?? NaN));
        } else {
          expect(fb.target).toBe((fb.step ?? NaN) * (fb.jumps ?? NaN));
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

  it('the solution formula matches the declared constraint', () => {
    for (const t of steppingStonesTemplates) {
      if (t.unknownSlots.includes('landing')) expect(t.solution.landing).toBe('step * jumps');
      else expect(t.solution.jumps).toBe('target / step');
    }
  });

  it('shares one representation set across all four chores per family (parity by construction)', () => {
    const landModes = steppingStonesTemplates
      .filter((t) => t.unknownSlots.includes('landing'))
      .map((t) => [...t.representationModes].sort().join(','));
    const jumpsModes = steppingStonesTemplates
      .filter((t) => t.unknownSlots.includes('jumps'))
      .map((t) => [...t.representationModes].sort().join(','));
    expect(new Set(landModes).size).toBe(1);
    expect(new Set(jumpsModes).size).toBe(1);
  });

  it('every prompt pattern key resolves in the catalogue, carries an icon and leaks no numeral', () => {
    for (const t of steppingStonesTemplates) {
      for (const pattern of Object.values(t.promptPatterns)) {
        const entry = mgSteppingStones[pattern.textKey];
        expect(entry, `${t.templateId}: ${pattern.textKey} in catalogue`).toBeDefined();
        expect(pattern.iconId).toBeTruthy();
        expect(entry!.text).not.toMatch(/[0-9]/);
      }
    }
  });
});

describe('mg-stepping-stones string catalogue', () => {
  it('passes the voice lint (no banned lexemes, no school register, actions carry an iconId)', () => {
    const issues = lintCatalogue(mgSteppingStones);
    expect(issues).toEqual([]);
  });
});
