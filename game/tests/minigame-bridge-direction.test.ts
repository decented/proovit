/**
 * Bridge equation direction (decision N-10): the debrief equation states the
 * SAME relationship the child's hands just built, in the SAME direction, and
 * never leads with a quantity the question did not state.
 *
 * The playtest defect: "fill 3 crates with 6 armfuls each" (total unknown —
 * a multiplication-shaped action) debriefed as "18 ÷ 6 = 3", dividing a
 * never-stated 18 to "recover" the given 3. These helpers are the single
 * place the direction is decided; every grouped/shared/triangle view feeds
 * them its unknown slot and its knowns.
 */

import { describe, expect, it } from 'vitest';
import {
  basketEquation,
  groupingEquation,
  sharingEquation,
  triangleEquation,
} from '@ui/minigames/shared/equation-bridge';

describe('grouping (crate-packing): n per crate, k crates', () => {
  it('total unknown — the action built groups, so the equation multiplies', () => {
    expect(groupingEquation('total', 3, 6)).toEqual({
      equationKey: 'minigame.bridge.mult',
      equationSlots: { a: 3, b: 6, c: 18 },
    });
  });

  it('group-count unknown — the stated total was grouped, so it divides', () => {
    expect(groupingEquation('groupCount', 3, 6)).toEqual({
      equationKey: 'minigame.bridge.divGrouping',
      equationSlots: { a: 18, b: 6, c: 3 },
    });
  });
});

describe('sharing (equal-sharing): total dealt between recipients', () => {
  it('amount-each unknown — a stated total was shared, so it divides', () => {
    expect(sharingEquation('amountEach', 12, 3, 4)).toEqual({
      equationKey: 'minigame.bridge.div',
      equationSlots: { a: 12, b: 3, c: 4 },
    });
  });

  it('total unknown — each portion was given, so the equation multiplies', () => {
    expect(sharingEquation('total', 12, 3, 4)).toEqual({
      equationKey: 'minigame.bridge.mult',
      equationSlots: { a: 3, b: 4, c: 12 },
    });
  });
});

describe('basket planner: total packed into baskets', () => {
  it('basket-count unknown — grouping a stated total', () => {
    expect(basketEquation('groups', 18, 3, 6)).toEqual({
      equationKey: 'minigame.bridge.divGrouping',
      equationSlots: { a: 18, b: 6, c: 3 },
    });
  });

  it('per-basket unknown — sharing a stated total between stated baskets', () => {
    expect(basketEquation('perGroup', 18, 3, 6)).toEqual({
      equationKey: 'minigame.bridge.div',
      equationSlots: { a: 18, b: 3, c: 6 },
    });
  });
});

describe('fact triangle: the equation solves FOR the blank corner', () => {
  it('product blank — multiply the two known factors', () => {
    expect(triangleEquation('product', 4, 5, 20)).toEqual({
      equationKey: 'minigame.bridge.mult',
      equationSlots: { a: 4, b: 5, c: 20 },
    });
  });

  it('second factor blank — divide the known product by the KNOWN factor', () => {
    expect(triangleEquation('b', 4, 5, 20)).toEqual({
      equationKey: 'minigame.bridge.div',
      equationSlots: { a: 20, b: 4, c: 5 },
    });
  });

  it('first factor blank — divide the known product by the other known factor', () => {
    expect(triangleEquation('a', 4, 5, 20)).toEqual({
      equationKey: 'minigame.bridge.div',
      equationSlots: { a: 20, b: 5, c: 4 },
    });
  });
});
