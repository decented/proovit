/**
 * fact-triangle model (the barn-door fact family: symbolic-tier retrieval).
 *
 * One triangle: two factor corners `a`/`b` and the product corner, related by
 * `product = a * b`. Exactly one corner is blank — for a division fact the
 * blank is always a factor corner (the product and one factor are given, the
 * child produces the missing factor: the quotient). The child keys the
 * missing number; there is nothing to place or drag, so this is the plainest
 * of the three models — a single keyed value classified against the one
 * corner that is hidden.
 *
 * Headless: no DOM, no Math.random, no Date.now.
 */

import type { CommitClassification, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import type { ManipulativeErrorCode } from '@core/types';

export type FactTriangleCorner = 'a' | 'b' | 'product';

export interface FactTriangleConfig {
  a: number;
  b: number;
  product: number;
  /** Which corner is blank — the one the child must key. */
  unknown: FactTriangleCorner;
}

export interface FactTriangleState {
  value: number | null;
}

export type SerializedFactTriangle = SerializedModel<FactTriangleConfig, FactTriangleState>;

const GAME = 'fact-triangle';

export class FactTriangleModel {
  private st: FactTriangleState;

  constructor(
    readonly config: FactTriangleConfig,
    state?: FactTriangleState,
  ) {
    this.st = state ?? { value: null };
  }

  state(): Readonly<FactTriangleState> {
    return this.st;
  }

  /** The number the blank corner must hold. */
  answer(): number {
    return this.config[this.config.unknown];
  }

  setValue(n: number): boolean {
    if (!Number.isInteger(n) || n < 0) return false;
    this.st = { value: n };
    return true;
  }

  clear(): void {
    this.st = { value: null };
  }

  canCommit(): boolean {
    return this.st.value !== null;
  }

  classifyCommit(): CommitClassification {
    const value = this.st.value;
    const snapshot = {
      game: GAME,
      unknown: this.config.unknown,
      value,
      a: this.config.a,
      b: this.config.b,
      product: this.config.product,
    };
    if (value === null) {
      return {
        commitable: false,
        correct: false,
        errorCodes: ['INCOMPLETE'],
        producedValue: null,
        snapshot,
      };
    }
    const correct = value === this.answer();
    const errorCodes: ManipulativeErrorCode[] = correct ? [] : ['TOTAL_MISMATCH'];
    return { commitable: true, correct, errorCodes, producedValue: value, snapshot };
  }

  serialize(): SerializedFactTriangle {
    return {
      v: 1,
      game: GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: 0,
    };
  }

  static restore(data: SerializedFactTriangle): FactTriangleModel {
    return new FactTriangleModel(cloneState(data.config), cloneState(data.state));
  }
}
