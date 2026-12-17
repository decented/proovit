/**
 * The crate-packing slice replaced the view, not the mathematics. These tests
 * document the model contract the in-world view depends on — above all that a
 * lever pull on an unready arrangement classifies as INCOMPLETE, because the
 * lever is always available and cannot be disabled to signal readiness.
 */

import { describe, expect, it } from 'vitest';
import { GroupMakingModel } from '@ui/minigames/models/group-making-model';
import type { GroupMakingConfig } from '@ui/minigames/models/group-making-model';

const cfg: GroupMakingConfig = {
  total: 12,
  groupSize: 3,
  expectedGroups: 4,
  expectedLeftover: 0,
  allowRemainder: false,
};

/** Pack `perCrate` pieces into each of `crates` crates, in order. */
function pack(m: GroupMakingModel, crates: number, perCrate: number): void {
  let piece = 0;
  for (let c = 0; c < crates; c++) {
    for (let i = 0; i < perCrate; i++) m.placeInCrate(piece++, c);
  }
}

describe('the lever is always pullable', () => {
  it('classifies a pull on an empty stage as INCOMPLETE, not as a blocked control', () => {
    const c = new GroupMakingModel(cfg).classifyCommit();
    expect(c.commitable).toBe(false);
    expect(c.errorCodes).toContain('INCOMPLETE');
  });

  it('classifies a pull with the basket half empty as INCOMPLETE', () => {
    const m = new GroupMakingModel(cfg);
    pack(m, 2, 3);
    expect(m.classifyCommit().errorCodes).toContain('INCOMPLETE');
  });
});

describe('an unready load is answered, not swallowed', () => {
  // Regression: attachCommitFlow used to return early on a non-commitable
  // classification, on the assumption that the commit button would be
  // disabled. An in-world lever cannot be disabled without announcing the
  // answer, so pulling it on a half-packed cart produced no response at all.
  it('gives the view something to say about an unready load', () => {
    const m = new GroupMakingModel(cfg);
    pack(m, 1, 3);
    const c = m.classifyCommit();
    expect(c.commitable).toBe(false);
    expect(c.errorCodes).toContain('INCOMPLETE');
    // The view reports what is still in the basket, so the message can be
    // about the farm rather than about the child.
    expect(m.poolCount()).toBe(cfg.total - 3);
  });
});

describe('classification is unchanged by the move in-world', () => {
  it('accepts a correct packing', () => {
    const m = new GroupMakingModel(cfg);
    pack(m, 4, 3);
    const c = m.classifyCommit();
    expect(c.commitable).toBe(true);
    expect(c.correct).toBe(true);
    expect(c.errorCodes).toEqual([]);
  });

  it('flags uneven crates once the basket is empty', () => {
    // A crate cannot be overfilled — capacity is physical, in the model and on
    // the stage alike. An uneven packing is what a child can actually build:
    // 3, 3, 3, 2, 1 empties the basket without making equal groups.
    const m = new GroupMakingModel(cfg);
    const fills = [3, 3, 3, 2, 1];
    let piece = 0;
    fills.forEach((n, crate) => {
      for (let i = 0; i < n; i++) m.placeInCrate(piece++, crate);
    });
    expect(m.poolCount()).toBe(0);
    const c = m.classifyCommit();
    expect(c.correct).toBe(false);
    expect(c.errorCodes).toContain('GROUP_SIZE_WRONG');
  });

  it('refuses to overfill a crate, so the pieces stay in the basket', () => {
    const m = new GroupMakingModel(cfg);
    for (let i = 0; i < 4; i++) m.placeInCrate(i, 0);
    expect(m.state().crates[0]).toHaveLength(cfg.groupSize);
    expect(m.poolCount()).toBe(cfg.total - cfg.groupSize);
  });
});

describe('crate allocation order does not change the mathematics', () => {
  // The stage stands every crate up at once, but the model creates them in
  // order, so the view allocates model indices lazily as crates are first
  // used. Whatever order the child works in, the classification must match.
  it('reaches the same verdict when crates are filled out of order', () => {
    const inOrder = new GroupMakingModel(cfg);
    pack(inOrder, 4, 3);

    const shuffled = new GroupMakingModel(cfg);
    // Child fills what the view allocates as crate 0, then 1, ... but starts
    // from a different physical crate each time — the model only ever sees a
    // dense, in-order sequence.
    const order = [2, 0, 3, 1];
    let piece = 0;
    order.forEach((_, allocated) => {
      for (let i = 0; i < 3; i++) shuffled.placeInCrate(piece++, allocated);
    });

    expect(shuffled.classifyCommit().correct).toBe(inOrder.classifyCommit().correct);
    expect(shuffled.fullCrateCount()).toBe(inOrder.fullCrateCount());
  });
});

describe('a remainder task keeps its leftovers in the basket', () => {
  const remCfg: GroupMakingConfig = {
    total: 14,
    groupSize: 3,
    expectedGroups: 4,
    expectedLeftover: 2,
    allowRemainder: true,
  };

  it('accepts four full crates with two left over', () => {
    const m = new GroupMakingModel(remCfg);
    pack(m, 4, 3);
    const c = m.classifyCommit();
    expect(c.correct).toBe(true);
    expect(m.poolCount()).toBe(2);
  });
});
