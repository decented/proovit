/**
 * Property tests for the five minigame models (manipulatives brief,
 * acceptance checks 3/4/8/11 and D5/D8/D10). Headless — the models import
 * no DOM. Randomised sweeps use the project's seeded RNG so failures replay.
 */

import { describe, expect, it } from 'vitest';
import { createRng } from '@core/rng';
import { EqualSharingModel } from '@ui/minigames/models/equal-sharing-model';
import type { SerializedEqualSharing } from '@ui/minigames/models/equal-sharing-model';
import { GroupMakingModel } from '@ui/minigames/models/group-making-model';
import type { SerializedGroupMaking } from '@ui/minigames/models/group-making-model';
import { ArrayBuilderModel } from '@ui/minigames/models/array-builder-model';
import type { SerializedArrayBuilder } from '@ui/minigames/models/array-builder-model';
import {
  FillToCapacityModel,
  fillLevel,
} from '@ui/minigames/models/fill-to-capacity-model';
import type { SerializedFillToCapacity } from '@ui/minigames/models/fill-to-capacity-model';
import { FeedOrderModel } from '@ui/minigames/models/feed-order-model';
import type { SerializedFeedOrder } from '@ui/minigames/models/feed-order-model';
import { countErrorCode } from '@ui/minigames/models/counting';
import { createRandomSearchDetector } from '@ui/minigames/models/random-search';
import { learning } from '@tuning/index';
// Direct-answer route (P2): each helper is exported from its view file and
// exercised here against the real model only, per the view-file docstrings.
import { applyDirectAnswer as applyDirectAnswerSharing } from '@ui/minigames/views/sharing-room';
import { applyDirectAnswer as applyDirectAnswerGrouping } from '@ui/minigames/views/crate-packing';
import { applyDirectAnswer as applyDirectAnswerArray } from '@ui/minigames/views/egg-room';
import { applyDirectAnswer as applyDirectAnswerFill } from '@ui/minigames/views/water-scene';

const SWEEPS = 60;

describe('equal-sharing model', () => {
  it('conserves the total under any sequence of moves and undos', () => {
    const rng = createRng('sharing-conservation');
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      const recipients = rng.int(2, 5);
      const each = rng.int(1, 5);
      const remainder = rng.int(0, recipients - 1);
      const total = recipients * each + remainder;
      const model = new EqualSharingModel({
        total,
        recipients,
        expectedEach: each,
        expectedRemainder: remainder,
        allowRemainder: remainder > 0,
      });
      for (let step = 0; step < 80; step++) {
        const roll = rng.next();
        if (roll < 0.45) model.place(rng.int(0, total - 1), rng.int(0, recipients - 1));
        else if (roll < 0.7) model.returnToPool(rng.int(0, total - 1));
        else if (roll < 0.9) model.undo();
        else model.place(rng.int(-2, total + 2), rng.int(-1, recipients));
        const placed = model.countsPerRecipient().reduce((a, b) => a + b, 0);
        expect(placed + model.poolCount()).toBe(total);
        expect(model.state().placements.length).toBe(total);
      }
    }
  });

  it('validates by quantity, never by which pieces went where', () => {
    // Two different piece-to-recipient assignments with equal counts both pass.
    const cfg = {
      total: 6,
      recipients: 3,
      expectedEach: 2,
      expectedRemainder: 0,
      allowRemainder: false,
    };
    const a = new EqualSharingModel(cfg);
    [0, 1, 2, 3, 4, 5].forEach((p) => a.place(p, p % 3));
    const b = new EqualSharingModel(cfg);
    [5, 4, 3, 2, 1, 0].forEach((p, i) => b.place(p, Math.floor(i / 2)));
    expect(a.classifyCommit().correct).toBe(true);
    expect(b.classifyCommit().correct).toBe(true);
  });

  it('emits UNEQUAL_SHARE for unequal counts and keeps the state unchanged', () => {
    const model = new EqualSharingModel({
      total: 6,
      recipients: 2,
      expectedEach: 3,
      expectedRemainder: 0,
      allowRemainder: false,
    });
    [0, 1, 2, 3].forEach((p) => model.place(p, 0));
    [4, 5].forEach((p) => model.place(p, 1));
    const before = JSON.stringify(model.state());
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(false);
    expect(cls.errorCodes).toContain('UNEQUAL_SHARE');
    // Error safety (acceptance 11): classification never mutates the arrangement.
    expect(JSON.stringify(model.state())).toBe(before);
    expect(model.countsPerRecipient()).toEqual([4, 2]);
  });

  it('blocks commit as INCOMPLETE while pieces remain and remainders are not taught', () => {
    const model = new EqualSharingModel({
      total: 6,
      recipients: 3,
      expectedEach: 2,
      expectedRemainder: 0,
      allowRemainder: false,
    });
    model.place(0, 0);
    expect(model.canCommit()).toBe(false);
    const cls = model.classifyCommit();
    expect(cls.commitable).toBe(false);
    expect(cls.errorCodes).toContain('INCOMPLETE');
  });

  it('keeps remainders visible and validates them when the task teaches them', () => {
    const model = new EqualSharingModel({
      total: 7,
      recipients: 3,
      expectedEach: 2,
      expectedRemainder: 1,
      allowRemainder: true,
    });
    [0, 1, 2, 3, 4, 5].forEach((p) => model.place(p, p % 3));
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(true);
    // The leftover is still in the pool — it never disappears.
    expect(model.poolCount()).toBe(1);
    const snap = cls.snapshot as { remainder: number };
    expect(snap.remainder).toBe(1);
  });

  it('undo restores the exact prior semantic state', () => {
    const model = new EqualSharingModel({
      total: 4,
      recipients: 2,
      expectedEach: 2,
      expectedRemainder: 0,
      allowRemainder: false,
    });
    model.place(0, 0);
    const mid = JSON.stringify(model.state());
    model.place(1, 1);
    model.undo();
    expect(JSON.stringify(model.state())).toBe(mid);
    expect(model.undoCount).toBe(1);
  });

  it('observes dealing strategy from the placement sequence', () => {
    const cyclic = new EqualSharingModel({
      total: 6,
      recipients: 3,
      expectedEach: 2,
      expectedRemainder: 0,
      allowRemainder: false,
    });
    [0, 1, 2, 3, 4, 5].forEach((p) => cyclic.place(p, p % 3));
    expect(cyclic.strategyObservations()).toContain('cyclic-dealing');

    const blockwise = new EqualSharingModel({
      total: 6,
      recipients: 3,
      expectedEach: 2,
      expectedRemainder: 0,
      allowRemainder: false,
    });
    [0, 1, 2, 3, 4, 5].forEach((p) => blockwise.place(p, Math.floor(p / 2)));
    expect(blockwise.strategyObservations()).toContain('one-group-at-a-time');
  });

  it('serialize round-trips exactly', () => {
    const model = new EqualSharingModel({
      total: 7,
      recipients: 3,
      expectedEach: 2,
      expectedRemainder: 1,
      allowRemainder: true,
    });
    model.place(0, 0);
    model.place(1, 1);
    model.undo();
    const data: SerializedEqualSharing = model.serialize();
    const restored = EqualSharingModel.restore(JSON.parse(JSON.stringify(data)));
    expect(restored.serialize()).toEqual(data);
    expect(restored.undoCount).toBe(1);
  });

  describe('direct-answer route (P2)', () => {
    it("unknownSlot 'amountEach' deals from the pool until every recipient holds n", () => {
      const model = new EqualSharingModel({
        total: 6,
        recipients: 3,
        expectedEach: 2,
        expectedRemainder: 0,
        allowRemainder: false,
      });
      applyDirectAnswerSharing(model, 2, 'amountEach');
      expect(model.countsPerRecipient()).toEqual([2, 2, 2]);
      expect(model.poolCount()).toBe(0);
      expect(model.classifyCommit().correct).toBe(true);
    });

    it("treats the 'each' alias the same as 'amountEach' (matches sharingSetup)", () => {
      const model = new EqualSharingModel({
        total: 6,
        recipients: 3,
        expectedEach: 2,
        expectedRemainder: 0,
        allowRemainder: false,
      });
      applyDirectAnswerSharing(model, 2, 'each');
      expect(model.countsPerRecipient()).toEqual([2, 2, 2]);
    });

    it("any other unknownSlot (typically 'total') deals n items round-robin", () => {
      const model = new EqualSharingModel({
        total: 6,
        recipients: 3,
        expectedEach: 2,
        expectedRemainder: 0,
        allowRemainder: false,
      });
      applyDirectAnswerSharing(model, 5, 'total');
      expect(model.countsPerRecipient()).toEqual([2, 2, 1]);
      expect(model.poolCount()).toBe(1);
    });

    it('stops once the pool is exhausted rather than overdrawing it', () => {
      const model = new EqualSharingModel({
        total: 4,
        recipients: 2,
        expectedEach: 2,
        expectedRemainder: 0,
        allowRemainder: false,
      });
      applyDirectAnswerSharing(model, 10, 'amountEach');
      expect(model.countsPerRecipient()).toEqual([2, 2]);
      expect(model.poolCount()).toBe(0);
      expect(model.state().placements.every((p) => p !== null)).toBe(true);
    });

    it('the default placer drives EqualSharingModel.place directly (headless, no stage)', () => {
      const model = new EqualSharingModel({
        total: 4,
        recipients: 2,
        expectedEach: 2,
        expectedRemainder: 0,
        allowRemainder: false,
      });
      const seen: Array<[number, number]> = [];
      applyDirectAnswerSharing(model, 2, 'amountEach', (piece, recipient) => {
        seen.push([piece, recipient]);
        model.place(piece, recipient);
      });
      expect(seen).toEqual([
        [0, 0],
        [1, 1],
        [2, 0],
        [3, 1],
      ]);
      expect(model.countsPerRecipient()).toEqual([2, 2]);
    });
  });
});

describe('group-making model', () => {
  it('conserves pieces and never overfills a crate under random play', () => {
    const rng = createRng('grouping-conservation');
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      const groupSize = rng.int(2, 5);
      const groups = rng.int(1, 4);
      const leftover = rng.int(0, groupSize - 1);
      const total = groupSize * groups + leftover;
      const model = new GroupMakingModel({
        total,
        groupSize,
        expectedGroups: groups,
        expectedLeftover: leftover,
        allowRemainder: leftover > 0,
      });
      for (let step = 0; step < 80; step++) {
        const roll = rng.next();
        const crateCount = model.state().crates.length;
        if (roll < 0.5) model.placeInCrate(rng.int(0, total - 1), rng.int(0, crateCount));
        else if (roll < 0.7) model.returnToPool(rng.int(0, total - 1));
        else if (roll < 0.9) model.undo();
        else model.placeInCrate(rng.int(0, total - 1), crateCount + 2);
        const inCrates = model.state().crates.reduce((n, c) => n + c.length, 0);
        expect(inCrates + model.poolCount()).toBe(total);
        for (const crate of model.state().crates) {
          expect(crate.length).toBeLessThanOrEqual(groupSize);
        }
      }
    }
  });

  it('the group count emerges and validates; leftovers stay visible', () => {
    const model = new GroupMakingModel({
      total: 14,
      groupSize: 4,
      expectedGroups: 3,
      expectedLeftover: 2,
      allowRemainder: true,
    });
    for (let p = 0; p < 12; p++) model.placeInCrate(p, Math.floor(p / 4));
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(true);
    expect(cls.producedValue).toBe(3);
    expect(model.poolCount()).toBe(2); // remainder visible in the pool
    expect(model.classifyCommit('total').producedValue).toBe(12);
    expect(model.classifyCommit('remainder').producedValue).toBe(2);
  });

  it('emits GROUP_SIZE_WRONG when a partial crate is committed', () => {
    const model = new GroupMakingModel({
      total: 8,
      groupSize: 4,
      expectedGroups: 2,
      expectedLeftover: 0,
      allowRemainder: false,
    });
    for (let p = 0; p < 4; p++) model.placeInCrate(p, 0);
    for (let p = 4; p < 7; p++) model.placeInCrate(p, 1);
    model.placeInCrate(7, 2); // three crates: 4, 3, 1
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(false);
    expect(cls.errorCodes).toContain('GROUP_SIZE_WRONG');
  });

  it('classifies stated group counts as COUNT_SKIP / COUNT_DOUBLE', () => {
    const model = new GroupMakingModel({
      total: 8,
      groupSize: 4,
      expectedGroups: 2,
      expectedLeftover: 0,
      allowRemainder: false,
    });
    for (let p = 0; p < 8; p++) model.placeInCrate(p, Math.floor(p / 4));
    expect(model.classifyStatedGroupCount(1)).toBe('COUNT_SKIP');
    expect(model.classifyStatedGroupCount(3)).toBe('COUNT_DOUBLE');
    expect(model.classifyStatedGroupCount(2)).toBeNull();
  });

  it('serialize round-trips exactly', () => {
    const model = new GroupMakingModel({
      total: 9,
      groupSize: 3,
      expectedGroups: 3,
      expectedLeftover: 0,
      allowRemainder: false,
    });
    model.placeInCrate(0, 0);
    model.placeInCrate(1, 0);
    model.undo();
    const data: SerializedGroupMaking = model.serialize();
    const restored = GroupMakingModel.restore(JSON.parse(JSON.stringify(data)));
    expect(restored.serialize()).toEqual(data);
  });

  describe('direct-answer route (P2)', () => {
    it('total unknown: the stated number means pieces, group count emerging', () => {
      const model = new GroupMakingModel({
        total: 14,
        groupSize: 4,
        expectedGroups: 3,
        expectedLeftover: 2,
        allowRemainder: true,
      });
      applyDirectAnswerGrouping(model, 12, 'total');
      expect(model.state().crates).toEqual([
        [0, 1, 2, 3],
        [4, 5, 6, 7],
        [8, 9, 10, 11],
      ]);
      expect(model.poolCount()).toBe(2);
      const cls = model.classifyCommit();
      expect(cls.correct).toBe(true);
      expect(cls.producedValue).toBe(3);
    });

    it('leaves the stated remainder behind when a crate has already been started', () => {
      const model = new GroupMakingModel({
        total:14, groupSize:3, expectedGroups:4, expectedLeftover:2, allowRemainder:true,
      });
      model.placeInCrate(0, 0);
      expect(model.classifyCommit('remainder')).toMatchObject({correct:false, producedValue:null});
      applyDirectAnswerGrouping(model, 2, 'remainder');
      expect(model.classifyCommit('remainder')).toMatchObject({correct:true, producedValue:2});
      expect(model.poolPieces()).toEqual([12,13]);
    });

    it('group count unknown: the stated number means CRATES — the answer the question asked for', () => {
      // "12 handfuls, 2 per crate — how many crates?" The child says 6:
      // six crates fill, not six handfuls.
      const model = new GroupMakingModel({
        total: 12,
        groupSize: 2,
        expectedGroups: 6,
        expectedLeftover: 0,
        allowRemainder: false,
      });
      applyDirectAnswerGrouping(model, 6, 'groupCount');
      expect(model.fullCrateCount()).toBe(6);
      expect(model.poolCount()).toBe(0);
      expect(model.classifyCommit().correct).toBe(true);
    });

    it('tops up an already-open crate before opening the next one', () => {
      const model = new GroupMakingModel({
        total: 8,
        groupSize: 4,
        expectedGroups: 2,
        expectedLeftover: 0,
        allowRemainder: false,
      });
      model.placeInCrate(0, 0); // one piece already sitting in crate 0
      applyDirectAnswerGrouping(model, 3, 'total');
      expect(model.state().crates).toEqual([[0, 1, 2, 3]]);
    });

    it('stops once the pool is exhausted rather than overdrawing it', () => {
      const model = new GroupMakingModel({
        total: 5,
        groupSize: 4,
        expectedGroups: 1,
        expectedLeftover: 1,
        allowRemainder: true,
      });
      applyDirectAnswerGrouping(model, 10, 'total');
      expect(model.poolCount()).toBe(0);
      expect(model.state().crates.flat().length).toBe(5);
    });

    it('an injected placer overrides the default and is called once per piece', () => {
      const model = new GroupMakingModel({
        total: 4,
        groupSize: 2,
        expectedGroups: 2,
        expectedLeftover: 0,
        allowRemainder: false,
      });
      const seen: number[] = [];
      applyDirectAnswerGrouping(model, 4, 'total', (piece) => {
        seen.push(piece);
        model.placeInCrate(piece, seen.length - 1); // one fresh crate per piece
      });
      expect(seen).toEqual([0, 1, 2, 3]);
      expect(model.state().crates).toEqual([[0], [1], [2], [3]]);
    });
  });
});

describe('array-builder model', () => {
  it('rejects ragged arrays and accepts complete rectangles only', () => {
    const model = new ArrayBuilderModel({
      targetTotal: 6,
      targetRows: 2,
      targetCols: 3,
      gridRows: 5,
      gridCols: 5,
    });
    model.setCell(0, 0, true);
    model.setCell(0, 1, true);
    model.setCell(0, 2, true);
    model.setCell(1, 0, true);
    model.setCell(1, 1, true);
    // Ragged: second row short.
    let cls = model.classifyCommit();
    expect(cls.correct).toBe(false);
    expect(cls.errorCodes).toContain('GAP_OVERLAP');
    model.setCell(1, 2, true);
    cls = model.classifyCommit();
    expect(cls.correct).toBe(true);
    expect(cls.producedValue).toBe(6);
  });

  it('rotation preserves the total and either orientation validates (commutativity)', () => {
    const rng = createRng('array-rotation');
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      const rows = rng.int(1, 4);
      const cols = rng.int(1, 4);
      const model = new ArrayBuilderModel({
        targetTotal: rows * cols,
        targetRows: rows,
        targetCols: cols,
        gridRows: 6,
        gridCols: 6,
      });
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) model.setCell(r, c, true);
      const before = model.totalCount();
      expect(model.classifyCommit().correct).toBe(true);
      model.rotate();
      expect(model.totalCount()).toBe(before);
      expect(model.classifyCommit().correct).toBe(true); // transpose still valid
    }
  });

  it('a complete rectangle with the wrong total is TOTAL_MISMATCH, not structure', () => {
    const model = new ArrayBuilderModel({
      targetTotal: 12,
      targetRows: null,
      targetCols: null,
      gridRows: 6,
      gridCols: 6,
    });
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) model.setCell(r, c, true);
    const cls = model.classifyCommit();
    expect(cls.errorCodes).toContain('TOTAL_MISMATCH');
    expect(cls.errorCodes).not.toContain('GAP_OVERLAP');
  });

  it('classifies stated totals as COUNT_SKIP / COUNT_DOUBLE', () => {
    const model = new ArrayBuilderModel({
      targetTotal: 4,
      targetRows: 2,
      targetCols: 2,
      gridRows: 4,
      gridCols: 4,
    });
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) model.setCell(r, c, true);
    expect(model.classifyStatedTotal(3)).toBe('COUNT_SKIP');
    expect(model.classifyStatedTotal(5)).toBe('COUNT_DOUBLE');
    expect(model.classifyStatedTotal(4)).toBeNull();
  });

  it('undo and serialize round-trip through rotations', () => {
    const model = new ArrayBuilderModel({
      targetTotal: 6,
      targetRows: 2,
      targetCols: 3,
      gridRows: 5,
      gridCols: 4,
    });
    model.setCell(0, 0, true);
    model.rotate();
    model.setCell(1, 1, true);
    model.undo();
    const data: SerializedArrayBuilder = model.serialize();
    const restored = ArrayBuilderModel.restore(JSON.parse(JSON.stringify(data)));
    expect(restored.serialize()).toEqual(data);
    expect(restored.totalCount()).toBe(1);
  });

  describe('direct-answer route (P2)', () => {
    it('places n pieces in row-major order across the tray', () => {
      const model = new ArrayBuilderModel({
        targetTotal: 6,
        targetRows: 2,
        targetCols: 3,
        gridRows: 5,
        gridCols: 5,
      });
      applyDirectAnswerArray(model, 6);
      expect(model.totalCount()).toBe(6);
      for (let c = 0; c < 5; c++) expect(model.isFilled(0, c)).toBe(true);
      expect(model.isFilled(1, 0)).toBe(true);
      expect(model.isFilled(1, 1)).toBe(false);
    });

    it('leaves already-filled cells alone, only adding until the total reaches n', () => {
      const model = new ArrayBuilderModel({
        targetTotal: 6,
        targetRows: 2,
        targetCols: 3,
        gridRows: 5,
        gridCols: 5,
      });
      model.setCell(2, 2, true);
      applyDirectAnswerArray(model, 3);
      expect(model.totalCount()).toBe(3);
      expect(model.isFilled(2, 2)).toBe(true); // untouched
      expect(model.isFilled(0, 0)).toBe(true);
      expect(model.isFilled(0, 1)).toBe(true);
    });

    it('stops once the grid runs out of cells rather than overfilling it', () => {
      const model = new ArrayBuilderModel({
        targetTotal: 4,
        targetRows: 2,
        targetCols: 2,
        gridRows: 2,
        gridCols: 2,
      });
      applyDirectAnswerArray(model, 99);
      expect(model.totalCount()).toBe(4); // the whole grid, no more
    });
  });
});

describe('fill-to-capacity model', () => {
  it('level is a pure function of the stored quantity', () => {
    const rng = createRng('fill-purity');
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      const capacity = rng.int(5, 12);
      const start = rng.int(0, capacity - 1);
      const model = new FillToCapacityModel({
        capacity,
        startLevel: start,
        targetLevel: capacity,
      });
      for (let step = 0; step < 40; step++) {
        if (rng.next() < 0.6) model.adjust(1);
        else if (rng.next() < 0.5) model.adjust(-1);
        else model.undo();
        expect(model.level()).toBe(fillLevel(start, model.state().scoops));
        expect(model.level()).toBeGreaterThanOrEqual(start);
        expect(model.level()).toBeLessThanOrEqual(capacity);
      }
    }
  });

  it('no move sequence creates or destroys volume beyond one unit per scoop', () => {
    const model = new FillToCapacityModel({ capacity: 10, startLevel: 6, targetLevel: 10 });
    expect(model.addScoop().accepted).toBe(true);
    expect(model.level()).toBe(7);
    expect(model.removeScoop().accepted).toBe(true);
    expect(model.level()).toBe(6);
    expect(model.removeScoop().accepted).toBe(false); // never below the start
    for (let i = 0; i < 10; i++) model.addScoop();
    expect(model.level()).toBe(10); // full trough rejects further scoops
  });

  it('the missing addend validates; a short fill is TOTAL_MISMATCH', () => {
    const model = new FillToCapacityModel({ capacity: 10, startLevel: 6, targetLevel: 10 });
    model.addScoop();
    model.addScoop();
    model.addScoop();
    let cls = model.classifyCommit();
    expect(cls.correct).toBe(false);
    expect(cls.errorCodes).toContain('TOTAL_MISMATCH');
    model.addScoop();
    cls = model.classifyCommit();
    expect(cls.correct).toBe(true);
    expect(cls.producedValue).toBe(4); // the missing addend the child produced
  });

  it('serialize round-trips exactly', () => {
    const model = new FillToCapacityModel({ capacity: 8, startLevel: 3, targetLevel: 8 });
    model.addScoop();
    model.addScoop();
    model.undo();
    const data: SerializedFillToCapacity = model.serialize();
    const restored = FillToCapacityModel.restore(JSON.parse(JSON.stringify(data)));
    expect(restored.serialize()).toEqual(data);
    expect(restored.level()).toBe(4);
  });

  describe('direct-answer route (P2)', () => {
    it('adds n scoops from the current level', () => {
      const model = new FillToCapacityModel({ capacity: 10, startLevel: 6, targetLevel: 10 });
      applyDirectAnswerFill(model, 3);
      expect(model.level()).toBe(9);
    });

    it('clamps at the trough capacity rather than overfilling it', () => {
      const model = new FillToCapacityModel({ capacity: 10, startLevel: 6, targetLevel: 10 });
      applyDirectAnswerFill(model, 3);
      applyDirectAnswerFill(model, 5); // only 1 more fits
      expect(model.level()).toBe(10);
    });
  });
});

describe('feed-order model', () => {
  it('conserves the tray under adds, removals and undos', () => {
    const rng = createRng('order-conservation');
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      const pack = rng.int(2, 6);
      const required = rng.int(5, 20);
      const model = new FeedOrderModel({ requiredTotal: required, tileSizes: [1, pack] });
      // Shadow model: replay every accepted mutation against plain arrays so
      // undo must restore the exact prior tray, not merely a matching total.
      const shadow: number[][] = [[]];
      const current = (): number[] => shadow[shadow.length - 1] ?? [];
      for (let step = 0; step < 60; step++) {
        const roll = rng.next();
        if (roll < 0.5) {
          const size = rng.next() < 0.5 ? 1 : pack;
          if (model.addTile(size).accepted) shadow.push([...current(), size]);
        } else if (roll < 0.75) {
          const idx = rng.int(0, Math.max(0, model.state().tray.length - 1));
          if (model.removeTileAt(idx).accepted) {
            const next = [...current()];
            next.splice(idx, 1);
            shadow.push(next);
          }
        } else if (model.undo()) {
          if (shadow.length > 1) shadow.pop();
        }
        expect([...model.state().tray]).toEqual(current());
        expect(model.trayTotal()).toBe(current().reduce((a, b) => a + b, 0));
      }
    }
  });

  it('validates the composed total against the requirement', () => {
    const model = new FeedOrderModel({ requiredTotal: 13, tileSizes: [1, 5] });
    model.addTile(5);
    model.addTile(5);
    model.addTile(1);
    model.addTile(1);
    model.addTile(1);
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(true);
    expect(cls.producedValue).toBe(13);
  });

  it('an impossible pack-only choice suggests decomposition, never bare rejection', () => {
    const model = new FeedOrderModel({ requiredTotal: 13, tileSizes: [1, 5] });
    expect(model.impossibleWithOnly(5)).toBe(true);
    model.addTile(5);
    model.addTile(5);
    model.addTile(5); // 15 > 13 with packs on the tray
    const cls = model.classifyCommit();
    expect(cls.correct).toBe(false);
    expect(cls.errorCodes).toContain('TOTAL_MISMATCH');
    expect(model.decompositionSuggested()).toBe(true);
    const snap = cls.snapshot as { decompositionSuggested: boolean };
    expect(snap.decompositionSuggested).toBe(true);
  });

  it('rejects tiles that are not on offer and empty commits are INCOMPLETE', () => {
    const model = new FeedOrderModel({ requiredTotal: 6, tileSizes: [1, 3] });
    expect(model.addTile(4).accepted).toBe(false);
    const cls = model.classifyCommit();
    expect(cls.commitable).toBe(false);
    expect(cls.errorCodes).toContain('INCOMPLETE');
  });

  it('serialize round-trips exactly', () => {
    const model = new FeedOrderModel({ requiredTotal: 9, tileSizes: [1, 4] });
    model.addTile(4);
    model.addTile(1);
    model.undo();
    const data: SerializedFeedOrder = model.serialize();
    const restored = FeedOrderModel.restore(JSON.parse(JSON.stringify(data)));
    expect(restored.serialize()).toEqual(data);
  });
});

describe('interaction-level helpers', () => {
  it('countErrorCode maps under/over counts to COUNT_SKIP / COUNT_DOUBLE', () => {
    expect(countErrorCode(3, 4)).toBe('COUNT_SKIP');
    expect(countErrorCode(5, 4)).toBe('COUNT_DOUBLE');
    expect(countErrorCode(4, 4)).toBeNull();
  });

  it('random-search flags at the tuned rejection density and is sticky', () => {
    const { rapidPlacementCount, rapidPlacementWindowMs } = learning.manipulatives;
    const detector = createRandomSearchDetector(rapidPlacementCount, rapidPlacementWindowMs);
    let t = 0;
    for (let i = 0; i < rapidPlacementCount - 1; i++) {
      expect(detector.recordRejection(t)).toBe(false);
      t += 500;
    }
    expect(detector.recordRejection(t)).toBe(true);
    expect(detector.flagged).toBe(true);
    // Sticky for the trial even after a quiet spell.
    expect(detector.recordRejection(t + rapidPlacementWindowMs * 3)).toBe(true);
  });

  it('spread-out rejections never flag', () => {
    const { rapidPlacementCount, rapidPlacementWindowMs } = learning.manipulatives;
    const detector = createRandomSearchDetector(rapidPlacementCount, rapidPlacementWindowMs);
    let t = 0;
    for (let i = 0; i < rapidPlacementCount * 3; i++) {
      expect(detector.recordRejection(t)).toBe(false);
      t += rapidPlacementWindowMs; // exactly one per window — density stays below the bar
    }
    expect(detector.flagged).toBe(false);
  });
});
