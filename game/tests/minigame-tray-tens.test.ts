/**
 * Property + sanity tests for the `tray-tens` minigame (place value — trays
 * of ten; the new `place` domain, src/content/atoms.ts §8). Headless — the
 * model imports no DOM. Randomised sweeps use the project's seeded RNG so
 * failures replay.
 */

import { describe, expect, it } from 'vitest';
import { createRng } from '@core/rng';
import { TrayTensModel } from '@ui/minigames/models/tray-tens-model';
import type { SerializedTrayTens } from '@ui/minigames/models/tray-tens-model';
import { trayTensTemplates } from '@content/templates-ext/tray-tens';
import { templateServesAtom } from '@core/generator/authoring';
import { mgTrayTens } from '@content/strings/en-GB/mg-tray-tens';
import { learning } from '@tuning/index';
import type { ChoreId } from '@core/types';

const SWEEPS = 60;

// ---------------------------------------------------------------------------
// Model — decompose direction (two steppers, read together)
// ---------------------------------------------------------------------------

describe('tray-tens model — decompose (steppers)', () => {
  function decomposeModel(trays = 3, loose = 4, maxTrays = 9) {
    return new TrayTensModel({ direction: 'decompose', trays, loose, total: trays * 10 + loose, maxTrays });
  }

  it('starts at zero and zero', () => {
    const model = decomposeModel();
    expect(model.state()).toEqual({ trays: 0, loose: 0, typed: null });
  });

  it('adjustTrays/adjustLoose move by one and refuse a step past either bound', () => {
    // The stepper buttons only ever call these with ±1; the model refuses a
    // step that would leave [0, maxTrays] / [0, 9] rather than clamping it,
    // so a rejected press can feed shell.recordRejection().
    const model = decomposeModel(3, 4, 2);
    expect(model.adjustTrays(1).accepted).toBe(true);
    expect(model.state().trays).toBe(1);
    expect(model.adjustTrays(-1).accepted).toBe(true);
    expect(model.state().trays).toBe(0);
    expect(model.adjustTrays(-1).accepted).toBe(false); // already at the floor
    expect(model.state().trays).toBe(0);
    expect(model.adjustTrays(1).accepted).toBe(true);
    expect(model.adjustTrays(1).accepted).toBe(true);
    expect(model.state().trays).toBe(2); // at maxTrays
    expect(model.adjustTrays(1).accepted).toBe(false); // already at the ceiling

    expect(model.adjustLoose(1).accepted).toBe(true);
    expect(model.state().loose).toBe(1);
    for (let i = 0; i < 8; i++) model.adjustLoose(1);
    expect(model.state().loose).toBe(9); // at the ceiling
    expect(model.adjustLoose(1).accepted).toBe(false);
    for (let i = 0; i < 9; i++) model.adjustLoose(-1);
    expect(model.state().loose).toBe(0);
    expect(model.adjustLoose(-1).accepted).toBe(false); // already at the floor
  });

  it('setTyped is refused in decompose direction', () => {
    const model = decomposeModel();
    expect(model.setTyped(34).accepted).toBe(false);
    expect(model.state().typed).toBe(null);
  });

  it('canCommit is always true (an unready arrangement still commits — the model answers)', () => {
    expect(decomposeModel().canCommit()).toBe(true);
  });

  it('classifyCommit requires BOTH trays and loose to match, never mutates on classify', () => {
    const model = decomposeModel(3, 4); // target: 3 trays, 4 loose
    for (let i = 0; i < 4; i++) model.adjustTrays(1); // trays now 4 — deliberately wrong
    for (let i = 0; i < 4; i++) model.adjustLoose(1); // loose now 4 — right
    const before = JSON.stringify(model.state());
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(false);
    expect(cls.errorCodes).toContain('TOTAL_MISMATCH');
    expect(cls.commitable).toBe(true);
    expect(JSON.stringify(model.state())).toBe(before); // classification never mutates

    // Correct trays back down to the target; loose is already right.
    model.adjustTrays(-1);
    const finalCls = model.classifyCommit();
    expect(model.state().trays).toBe(3);
    expect(model.state().loose).toBe(4);
    expect(finalCls.correct).toBe(true);
    expect(finalCls.errorCodes).toEqual([]);
    expect(finalCls.producedValue).toBe(3 * 100 + 4);
  });

  it('property sweep: trays/loose never leave their declared bounds', () => {
    const rng = createRng('tray-tens-decompose-conservation');
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      const maxTrays = rng.int(3, 9);
      const model = decomposeModel(rng.int(1, maxTrays), rng.int(0, 9), maxTrays);
      for (let step = 0; step < 60; step++) {
        const roll = rng.next();
        if (roll < 0.4) model.adjustTrays(rng.pick([-1, 1]));
        else if (roll < 0.8) model.adjustLoose(rng.pick([-1, 1]));
        else model.undo();
        expect(model.state().trays).toBeGreaterThanOrEqual(0);
        expect(model.state().trays).toBeLessThanOrEqual(maxTrays);
        expect(model.state().loose).toBeGreaterThanOrEqual(0);
        expect(model.state().loose).toBeLessThanOrEqual(9);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Model — compose direction (keypad)
// ---------------------------------------------------------------------------

describe('tray-tens model — compose (keypad)', () => {
  function composeModel(trays = 3, loose = 4) {
    return new TrayTensModel({ direction: 'compose', trays, loose, total: trays * 10 + loose, maxTrays: 9 });
  }

  it('starts with nothing typed and cannot commit until something is', () => {
    const model = composeModel();
    expect(model.state().typed).toBe(null);
    expect(model.canCommit()).toBe(false);
  });

  it('adjustTrays/adjustLoose are refused in compose direction', () => {
    const model = composeModel();
    expect(model.adjustTrays(1).accepted).toBe(false);
    expect(model.adjustLoose(1).accepted).toBe(false);
  });

  it('classifyCommit: nothing typed is INCOMPLETE, not incorrect', () => {
    const model = composeModel();
    const cls = model.classifyCommit();
    expect(cls.commitable).toBe(false);
    expect(cls.correct).toBe(false);
    expect(cls.errorCodes).toEqual(['INCOMPLETE']);
    expect(cls.producedValue).toBe(null);
  });

  it('classifyCommit is correct exactly when the typed total matches', () => {
    const model = composeModel(3, 4); // target total 34
    model.setTyped(30);
    expect(model.classifyCommit().correct).toBe(false);
    expect(model.classifyCommit().errorCodes).toContain('TOTAL_MISMATCH');
    model.setTyped(34);
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(true);
    expect(cls.errorCodes).toEqual([]);
    expect(cls.producedValue).toBe(34);
  });

  it('undo restores exact prior state; serialize/restore round-trips', () => {
    const model = composeModel(3, 4);
    model.setTyped(3);
    model.setTyped(34);
    expect(model.undo()).toBe(true);
    expect(model.state().typed).toBe(3);
    expect(model.undoCount).toBe(1);
    const data: SerializedTrayTens = model.serialize();
    const restored = TrayTensModel.restore(data);
    expect(restored.config).toEqual(model.config);
    expect(restored.state()).toEqual(model.state());
    expect(restored.undoCount).toBe(model.undoCount);
  });

  it('property sweep: typed value is always null or the last thing set', () => {
    const rng = createRng('tray-tens-compose-conservation');
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      const model = composeModel(rng.int(1, 9), rng.int(0, 9));
      let last: number | null = null;
      for (let step = 0; step < 40; step++) {
        const roll = rng.next();
        if (roll < 0.7) {
          const n = rng.int(0, 99);
          if (model.setTyped(n).accepted) last = n;
        } else if (model.undo()) {
          // history-dependent; just re-read rather than track precisely
          last = model.state().typed;
        }
        expect(model.state().typed).toBe(last);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Template sanity — three families (pack/teens/compare) x four chores; every
// place.* atom reachable from every chore (tests/chore-scenario.test.ts
// parity depends on this, and this is the fix for the curriculum-coverage
// gap the six new place.* atoms otherwise leave open).
// ---------------------------------------------------------------------------

describe('tray-tens templates', () => {
  const CHORES: readonly ChoreId[] = ['feeding', 'water', 'mucking-out', 'egg-collection'];
  const PLACE_ATOMS = [
    'place.tens.compose',
    'place.tens.decompose',
    'place.value.teens',
    'place.value.2digit',
    'place.partition.2digit',
    'place.compare.2digit',
  ];

  it('serves exactly four templates per chore (pack, teens, compare with the near or the far crate fuller), all tagged tray-tens', () => {
    expect(trayTensTemplates.length).toBe(16);
    for (const t of trayTensTemplates) {
      expect(t.minigameId).toBe('tray-tens');
      expect(t.status).toBe('live');
    }
    for (const chore of CHORES) {
      expect(trayTensTemplates.filter((t) => t.scenarioTags.includes(chore)).length).toBe(4);
    }
  });

  it('every place.* atom is served in every chore (closes the curriculum-coverage gap)', () => {
    for (const chore of CHORES) {
      const own = trayTensTemplates.filter((t) => t.scenarioTags.includes(chore));
      for (const atomId of PLACE_ATOMS) {
        expect(
          own.some((t) => templateServesAtom(t, atomId)),
          `${chore} serves ${atomId}`,
        ).toBe(true);
      }
    }
  });

  it('shares one representation set across every chore and family (parity by construction)', () => {
    const modeSets = trayTensTemplates.map((t) => [...t.representationModes].sort().join(','));
    expect(new Set(modeSets).size).toBe(1);
  });

  it('pack fallbacks satisfy total == trays*10+loose within their declared ranges', () => {
    for (const t of trayTensTemplates.filter((t) => t.templateId.endsWith('-pack'))) {
      expect(t.curatedFallbacks.length).toBeGreaterThanOrEqual(
        learning.generator.curatedFallbacksPerTemplate,
      );
      for (const fb of t.curatedFallbacks) {
        const trays = fb.trays ?? NaN;
        const loose = fb.loose ?? NaN;
        const total = fb.total ?? NaN;
        expect(total).toBe(trays * 10 + loose);
        for (const v of t.variables) {
          const value = fb[v.name] ?? NaN;
          expect(value).toBeGreaterThanOrEqual(v.min);
          expect(value).toBeLessThanOrEqual(v.max);
        }
      }
    }
  });

  it('teens fallbacks pin trays to one and satisfy total == 10 + loose', () => {
    for (const t of trayTensTemplates.filter((t) => t.templateId.endsWith('-teens'))) {
      expect(t.curatedFallbacks.length).toBeGreaterThanOrEqual(
        learning.generator.curatedFallbacksPerTemplate,
      );
      for (const fb of t.curatedFallbacks) {
        expect(fb.trays).toBe(1);
        expect(fb.total ?? NaN).toBe(10 + (fb.loose ?? NaN));
      }
    }
  });

  it('compare fallbacks satisfy both totals and aTotal > bTotal', () => {
    for (const t of trayTensTemplates.filter((t) => t.templateId.endsWith('-compare'))) {
      expect(t.curatedFallbacks.length).toBeGreaterThanOrEqual(
        learning.generator.curatedFallbacksPerTemplate,
      );
      for (const fb of t.curatedFallbacks) {
        const aTotal = fb.aTotal ?? NaN;
        const bTotal = fb.bTotal ?? NaN;
        expect(aTotal).toBe((fb.aTrays ?? NaN) * 10 + (fb.aLoose ?? NaN));
        expect(bTotal).toBe((fb.bTrays ?? NaN) * 10 + (fb.bLoose ?? NaN));
        expect(aTotal).toBeGreaterThan(bTotal);
      }
    }
  });

  it('every prompt pattern key resolves in the tray-tens catalogue with an icon and no hard-coded numeral', () => {
    for (const t of trayTensTemplates) {
      for (const pattern of Object.values(t.promptPatterns)) {
        const entry = mgTrayTens[pattern.textKey];
        expect(entry, `${t.templateId}: ${pattern.textKey} in catalogue`).toBeDefined();
        expect(pattern.iconId).toBeTruthy();
        expect(entry!.text).not.toMatch(/[0-9]/);
      }
    }
  });

  it('never interpolates its own unknown slot into the prompt text (leakage guard)', () => {
    for (const t of trayTensTemplates) {
      for (const [slot, pattern] of Object.entries(t.promptPatterns)) {
        const entry = mgTrayTens[pattern.textKey];
        expect(entry!.text).not.toContain(`{${slot}}`);
      }
    }
  });
});
