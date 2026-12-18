/**
 * Property + sanity tests for the `tens-frame` minigame (nest-box bonds —
 * number bonds / missing addend to 10 or 20). Headless — the model imports
 * no DOM. Randomised sweeps use the project's seeded RNG so failures replay.
 */

import { describe, expect, it } from 'vitest';
import { createRng } from '@core/rng';
import {
  TensFrameModel,
  missingCount,
} from '@ui/minigames/models/tens-frame-model';
import type { SerializedTensFrame } from '@ui/minigames/models/tens-frame-model';
import { tensFrameTemplates } from '@content/templates-ext/tens-frame';
import { templateServesAtom } from '@core/generator/authoring';
import { mgTensFrame } from '@content/strings/en-GB/mg-tens-frame';
import { learning } from '@tuning/index';
import type { ChoreId } from '@core/types';

const SWEEPS = 60;

describe('tens-frame model', () => {
  it('missingCount is the fill-to-capacity law, clamped at zero', () => {
    expect(missingCount(10, 6)).toBe(4);
    expect(missingCount(20, 13)).toBe(7);
    expect(missingCount(10, 10)).toBe(0);
    expect(missingCount(10, 12)).toBe(0); // never negative
  });

  it('starts with nothing extra filled', () => {
    const model = new TensFrameModel({ capacity: 10, have: 6 });
    expect(model.state().filled).toBe(0);
    expect(model.missing).toBe(4);
  });

  it('tapCell fills like a beads rail: order-independent, always reads as one number', () => {
    const model = new TensFrameModel({ capacity: 10, have: 6 }); // missing = 4
    expect(model.tapCell(0).accepted).toBe(true);
    expect(model.state().filled).toBe(1);
    expect(model.tapCell(2).accepted).toBe(true); // jump ahead
    expect(model.state().filled).toBe(3);
    // Tapping the last filled cell again steps back one.
    expect(model.tapCell(2).accepted).toBe(true);
    expect(model.state().filled).toBe(2);
  });

  it('tapCell rejects indices outside the empty region', () => {
    const model = new TensFrameModel({ capacity: 10, have: 6 }); // missing = 4
    expect(model.tapCell(-1).accepted).toBe(false);
    expect(model.tapCell(4).accepted).toBe(false); // == missing, out of range
    expect(model.state().filled).toBe(0);
  });

  it('setTyped (the keypad path) is always open and clamps to the missing range', () => {
    const model = new TensFrameModel({ capacity: 10, have: 6 }); // missing = 4
    expect(model.setTyped(3).accepted).toBe(true);
    expect(model.state().filled).toBe(3);
    expect(model.setTyped(99).accepted).toBe(true);
    expect(model.state().filled).toBe(4); // clamped
    expect(model.setTyped(-5).accepted).toBe(true);
    expect(model.state().filled).toBe(0); // clamped
  });

  it('classifyCommit is correct exactly when the frame is exactly full, never mutates', () => {
    const model = new TensFrameModel({ capacity: 10, have: 6 });
    model.tapCell(0);
    model.tapCell(1);
    const before = JSON.stringify(model.state());
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(false);
    expect(cls.errorCodes.length).toBeGreaterThan(0);
    expect(cls.commitable).toBe(true);
    expect(JSON.stringify(model.state())).toBe(before); // classification never mutates
    model.setTyped(4);
    expect(model.classifyCommit().correct).toBe(true);
    expect(model.classifyCommit().errorCodes).toEqual([]);
  });

  it('undo restores exact prior state and counts; silentRestore does not count', () => {
    const model = new TensFrameModel({ capacity: 10, have: 6 });
    model.tapCell(0);
    model.tapCell(1);
    expect(model.undoCount).toBe(0);
    expect(model.undo()).toBe(true);
    expect(model.state().filled).toBe(1);
    expect(model.undoCount).toBe(1);
    model.tapCell(1);
    expect(model.silentRestore()).toBe(true);
    expect(model.state().filled).toBe(1);
    expect(model.undoCount).toBe(1); // silent restore is not a child undo
    expect(model.undo()).toBe(true); // one snapshot (the original tapCell(0)) remains
    expect(model.state().filled).toBe(0);
    expect(model.undo()).toBe(false); // history now exhausted
  });

  it('serialize/restore round-trips config, state and undo count exactly', () => {
    const model = new TensFrameModel({ capacity: 20, have: 13 });
    model.tapCell(0);
    model.tapCell(1);
    model.undo();
    const data: SerializedTensFrame = model.serialize();
    const restored = TensFrameModel.restore(data);
    expect(restored.config).toEqual(model.config);
    expect(restored.state()).toEqual(model.state());
    expect(restored.undoCount).toBe(model.undoCount);
  });

  it('property sweep: filled never leaves [0, missing] under any sequence of moves', () => {
    const rng = createRng('tens-frame-conservation');
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      const capacity = rng.pick([10, 20]);
      const have = rng.int(0, capacity - 1);
      const model = new TensFrameModel({ capacity, have });
      const missing = missingCount(capacity, have);
      for (let step = 0; step < 60; step++) {
        const roll = rng.next();
        if (roll < 0.4) model.tapCell(rng.int(-2, missing + 2));
        else if (roll < 0.75) model.setTyped(rng.int(-5, missing + 5));
        else model.undo();
        expect(model.state().filled).toBeGreaterThanOrEqual(0);
        expect(model.state().filled).toBeLessThanOrEqual(missing);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Template sanity — four chore fictions, one atom family, matched
// representations (tests/chore-scenario.test.ts parity depends on this).
// ---------------------------------------------------------------------------

describe('tens-frame templates', () => {
  const CHORES: readonly ChoreId[] = ['feeding', 'water', 'mucking-out', 'egg-collection'];

  it('serves exactly one template per chore, all tagged tens-frame', () => {
    expect(tensFrameTemplates.length).toBe(4);
    for (const t of tensFrameTemplates) {
      expect(t.minigameId).toBe('tens-frame');
      expect(t.status).toBe('live');
    }
    for (const chore of CHORES) {
      const owners = tensFrameTemplates.filter((t) => t.scenarioTags.includes(chore));
      expect(owners.length, `${chore} has a tens-frame template`).toBe(1);
    }
  });

  it('serves the bonds/missing-addend atom families in every chore', () => {
    const sampleAtoms = [
      'bonds.to10.3plus7',
      'bonds.to20.7plus13',
      'counting.compose.within10',
      'counting.cardinality.to10',
    ];
    for (const chore of CHORES) {
      const own = tensFrameTemplates.filter((t) => t.scenarioTags.includes(chore));
      expect(own.some((t) => templateServesAtom(t, 'strategy.bonds.derive-tens'))).toBe(false);
      for (const atomId of sampleAtoms) {
        expect(
          own.some((t) => templateServesAtom(t, atomId)),
          `${chore} serves ${atomId}`,
        ).toBe(true);
      }
    }
  });

  it('shares one representation set across all four chores (parity by construction)', () => {
    const modeSets = tensFrameTemplates.map((t) => [...t.representationModes].sort().join(','));
    expect(new Set(modeSets).size).toBe(1);
  });

  it('every curated fallback satisfies the missing-addend law and its own declared ranges', () => {
    for (const t of tensFrameTemplates) {
      expect(t.curatedFallbacks.length).toBeGreaterThanOrEqual(
        learning.generator.curatedFallbacksPerTemplate,
      );
      for (const fb of t.curatedFallbacks) {
        const capacity = fb.capacity ?? NaN;
        const have = fb.have ?? NaN;
        const missing = fb.missing ?? NaN;
        expect(missing).toBe(capacity - have);
        expect(have).toBeLessThan(capacity);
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
    for (const t of tensFrameTemplates) {
      expect(t.solution.missing).toBe('capacity - have');
      expect(t.unknownSlots).toEqual(['missing']);
    }
  });

  it('every prompt pattern key resolves in the tens-frame catalogue with an icon', () => {
    for (const t of tensFrameTemplates) {
      for (const pattern of Object.values(t.promptPatterns)) {
        const entry = mgTensFrame[pattern.textKey];
        expect(entry, `${t.templateId}: ${pattern.textKey} in catalogue`).toBeDefined();
        expect(pattern.iconId).toBeTruthy();
        // Answer-leakage guard (mirrors validator.ts leakageCheck): controlled
        // prompt text carries no hard-coded numeral.
        expect(entry!.text).not.toMatch(/[0-9]/);
      }
    }
  });
});
