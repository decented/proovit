/**
 * basket-planner model (brief: the direct-answer group game — "P eggs, k to
 * a basket — how many baskets?", and its reverse "N baskets, P eggs — how
 * many in each?"). The child never moves an item by hand: they set the
 * unknown side on a stepper/dial and press "Share them out"; the deal is a
 * pure schedule (`planDeal`) the view animates from, so a too-few/too-many
 * guess is read off the same schedule that decides whether the deal
 * actually clears the bench (mathematics never lives in the animation,
 * manipulatives brief D11).
 *
 * Error codes: an emergent-count mismatch (too few baskets set, too many
 * set, too few/many per basket) is the same shape as counting-bench's and
 * group-making's stated-count check — COUNT_SKIP under, COUNT_DOUBLE over.
 * The design note's GROUPS_TOO_FEW / GROUPS_TOO_MANY map onto exactly these
 * two existing codes; no new code is needed.
 *
 * HEADLESS: no DOM, no Math.random, no Date.
 */

import type { CommitClassification, MoveOutcome, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import { History } from './history';
import { countErrorCode } from './counting';
import type { ManipulativeErrorCode } from '@core/types';

export type BasketPlannerUnknown = 'groups' | 'perGroup';

export interface BasketPlannerConfig {
  total: number;
  unknownSlot: BasketPlannerUnknown;
  /**
   * The GIVEN side of the division: the fixed amount per basket when
   * `unknownSlot` is 'groups', or the fixed basket count when it is
   * 'perGroup'.
   */
  known: number;
  /** Canonical value for the unknown side (total / known). */
  expected: number;
}

export interface BasketPlannerState {
  /** The child's stepper/dial value for whichever side is unknown. */
  stated: number;
}

export type SerializedBasketPlanner = SerializedModel<BasketPlannerConfig, BasketPlannerState>;

const GAME = 'basket-planner';

/** One basket filled to `capPerBasket` at a time, until the bench empties. */
export function planDeal(
  total: number,
  basketsCount: number,
  capPerBasket: number,
): { perBasket: readonly number[]; leftoverOnBench: number } {
  const perBasket: number[] = [];
  let remaining = Math.max(0, total);
  for (let i = 0; i < basketsCount; i++) {
    const load = Math.max(0, Math.min(capPerBasket, remaining));
    perBasket.push(load);
    remaining -= load;
  }
  return { perBasket, leftoverOnBench: Math.max(0, remaining) };
}

export class BasketPlannerModel {
  private readonly history = new History<BasketPlannerState>();
  private st: BasketPlannerState;

  constructor(
    readonly config: BasketPlannerConfig,
    state?: BasketPlannerState,
  ) {
    this.st = state ?? { stated: 0 };
  }

  state(): Readonly<BasketPlannerState> {
    return this.st;
  }

  setStated(n: number): MoveOutcome {
    const clamped = Math.max(0, Math.min(99, Math.floor(n)));
    if (clamped === this.st.stated) return { accepted: false };
    this.history.remember(this.st);
    this.st.stated = clamped;
    return { accepted: true };
  }

  adjust(delta: number): MoveOutcome {
    return this.setStated(this.st.stated + delta);
  }

  /** The shelf-and-bench schedule the view animates the "deal" from. */
  plan(): { perBasket: readonly number[]; leftoverOnBench: number } {
    const basketsCount = this.config.unknownSlot === 'groups' ? this.st.stated : this.config.known;
    const capPerBasket = this.config.unknownSlot === 'groups' ? this.config.known : this.st.stated;
    return planDeal(this.config.total, basketsCount, capPerBasket);
  }

  canCommit(): boolean {
    return this.st.stated > 0;
  }

  classifyCommit(): CommitClassification {
    const stated = this.st.stated;
    const snapshot = {
      game: GAME,
      unknownSlot: this.config.unknownSlot,
      stated,
      expected: this.config.expected,
      total: this.config.total,
      known: this.config.known,
    };
    if (!this.canCommit()) {
      return { commitable: false, correct: false, errorCodes: ['INCOMPLETE'], producedValue: null, snapshot };
    }
    const correct = stated === this.config.expected;
    const errorCodes: ManipulativeErrorCode[] = [];
    if (!correct) {
      errorCodes.push(countErrorCode(stated, this.config.expected) ?? 'TOTAL_MISMATCH');
    }
    return { commitable: true, correct, errorCodes, producedValue: stated, snapshot };
  }

  undo(): boolean {
    const prev = this.history.undo();
    if (!prev) return false;
    this.st = prev;
    return true;
  }

  silentRestore(): boolean {
    const prev = this.history.silentRestore();
    if (!prev) return false;
    this.st = prev;
    return true;
  }

  get undoCount(): number {
    return this.history.undoCount;
  }

  serialize(): SerializedBasketPlanner {
    return {
      v: 1,
      game: GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: this.history.undoCount,
    };
  }

  static restore(data: SerializedBasketPlanner): BasketPlannerModel {
    const model = new BasketPlannerModel(cloneState(data.config), cloneState(data.state));
    model.history.setUndoCount(data.undoCount);
    return model;
  }
}
