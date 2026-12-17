/**
 * tray-tens model (place value: trays of ten, brief D1/D5 — the new `place`
 * domain). Packing bench fiction, two directions sharing one shape:
 *
 *   decompose — a raw total is GIVEN; the child states how many full trays
 *     and how many loose, via two steppers ("fill a tray" / "add one loose").
 *     Both numbers are read together at commit — trays*10 + loose must equal
 *     the given total.
 *   compose   — trays and loose are GIVEN (one crate, or two for a compare
 *     task); the child states the total on a keypad.
 *
 * Invariant: a tray is exactly ten, always; the config always carries the
 * CORRECT trays/loose/total triple internally (never rendered before
 * commit — the leak rule lives in the view/prompt, not here), so
 * classification never needs the task's abstract unknownSlot bookkeeping.
 */

import type { CommitClassification, MoveOutcome, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import { History } from './history';
import type { ManipulativeErrorCode } from '@core/types';

export type TrayTensDirection = 'decompose' | 'compose';

export interface TrayTensConfig {
  direction: TrayTensDirection;
  /** The correct trays/loose/total triple. */
  trays: number;
  loose: number;
  total: number;
  /** Stepper ceiling — a plausible farm quantity, not the answer in disguise. */
  maxTrays: number;
  /**
   * N-81: what a decompose question asks for — the full trays or the loose
   * ones. The packing is recorded as that number, as a typed answer would
   * be. Absent (a state saved before this) records both as trays × 100 +
   * loose, as it always did.
   */
  asked?: 'trays' | 'loose';
}

export interface TrayTensState {
  /** decompose steppers. */
  trays: number;
  loose: number;
  /** compose keypad entry; null = nothing typed yet. */
  typed: number | null;
}

export type SerializedTrayTens = SerializedModel<TrayTensConfig, TrayTensState>;

const GAME = 'tray-tens';

export class TrayTensModel {
  private readonly history = new History<TrayTensState>();
  private st: TrayTensState;

  constructor(readonly config: TrayTensConfig, state?: TrayTensState) {
    this.st = state ?? { trays: 0, loose: 0, typed: null };
  }

  state(): Readonly<TrayTensState> {
    return this.st;
  }

  // ---- decompose: two steppers -------------------------------------------

  /** +1/-1 a full tray ("fill a tray" / "empty a tray"). */
  adjustTrays(delta: number): MoveOutcome {
    if (this.config.direction !== 'decompose') return { accepted: false };
    const next = this.st.trays + delta;
    if (next < 0 || next > this.config.maxTrays) return { accepted: false };
    this.history.remember(this.st);
    this.st = { ...this.st, trays: next };
    return { accepted: true };
  }

  /** +1/-1 a loose item. */
  adjustLoose(delta: number): MoveOutcome {
    if (this.config.direction !== 'decompose') return { accepted: false };
    const next = this.st.loose + delta;
    if (next < 0 || next > 9) return { accepted: false };
    this.history.remember(this.st);
    this.st = { ...this.st, loose: next };
    return { accepted: true };
  }

  // ---- compose: keypad ----------------------------------------------------

  setTyped(n: number | null): MoveOutcome {
    if (this.config.direction !== 'compose') return { accepted: false };
    if (n === this.st.typed) return { accepted: false };
    this.history.remember(this.st);
    this.st = { ...this.st, typed: n };
    return { accepted: true };
  }

  canCommit(): boolean {
    return this.config.direction === 'decompose' ? true : this.st.typed !== null;
  }

  classifyCommit(): CommitClassification {
    const decompose = this.config.direction === 'decompose';
    const snapshot = {
      game: GAME,
      direction: this.config.direction,
      trays: this.st.trays,
      loose: this.st.loose,
      typed: this.st.typed,
      expectedTrays: this.config.trays,
      expectedLoose: this.config.loose,
      expectedTotal: this.config.total,
    };
    if (!decompose && this.st.typed === null) {
      return {
        commitable: false,
        correct: false,
        errorCodes: ['INCOMPLETE'],
        producedValue: null,
        snapshot,
      };
    }
    const correct = decompose
      ? this.st.trays === this.config.trays && this.st.loose === this.config.loose
      : this.st.typed === this.config.total;
    const errorCodes: ManipulativeErrorCode[] = correct ? [] : ['TOTAL_MISMATCH'];
    const producedValue = !decompose
      ? this.st.typed
      : this.config.asked === 'trays'
        ? this.st.trays
        : this.config.asked === 'loose'
          ? this.st.loose
          : this.st.trays * 100 + this.st.loose;
    return { commitable: true, correct, errorCodes, producedValue, snapshot };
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

  serialize(): SerializedTrayTens {
    return {
      v: 1,
      game: GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: this.history.undoCount,
    };
  }

  static restore(data: SerializedTrayTens): TrayTensModel {
    const model = new TrayTensModel(cloneState(data.config), cloneState(data.state));
    model.history.setUndoCount(data.undoCount);
    return model;
  }
}
