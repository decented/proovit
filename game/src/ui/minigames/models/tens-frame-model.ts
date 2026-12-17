/**
 * tens-frame model (nest-box bonds: number bonds / missing addend to 10 or
 * 20, brief D1/D5). Action: fill EMPTY frame cells toward a marked capacity,
 * one cell at a time, or state the missing count directly on a keypad —
 * both are commit paths, never a forced choice.
 * Invariant: `have` (already in the box) is fixed and structural — the child
 * never un-fills it, only the cells beyond it move. The unknown is always
 * the missing addend (capacity - have); the fill level is a PURE FUNCTION of
 * the stored quantity (never a free visual tween), mirroring the
 * fill-to-capacity law this reuses conceptually for a discrete frame.
 */

import type { CommitClassification, MoveOutcome, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import { History } from './history';
import { countErrorCode } from './counting';
import type { ManipulativeErrorCode } from '@core/types';

export interface TensFrameConfig {
  /** Frame size — 10 (2x5) or 20 (2x10). */
  capacity: number;
  /** Already-filled cells, fixed for the task; 0 <= have < capacity. */
  have: number;
}

export interface TensFrameState {
  /** Extra cells the child has set on top of `have`, 0..missing. */
  filled: number;
}

export type SerializedTensFrame = SerializedModel<TensFrameConfig, TensFrameState>;

const GAME = 'tens-frame';

/** The missing-addend law: how many more cells complete the frame. */
export function missingCount(capacity: number, have: number): number {
  return Math.max(0, capacity - have);
}

export class TensFrameModel {
  private readonly history = new History<TensFrameState>();
  private st: TensFrameState;

  constructor(readonly config: TensFrameConfig, state?: TensFrameState) {
    this.st = state ?? { filled: 0 };
  }

  state(): Readonly<TensFrameState> {
    return this.st;
  }

  /** How many empty cells stand between `have` and a full frame. */
  get missing(): number {
    return missingCount(this.config.capacity, this.config.have);
  }

  /**
   * Tap the empty cell at `index` (0-based among the empty cells only).
   * Fills from the left up to index+1, or steps back one when the last
   * filled cell is tapped again — order-independent, always reads as one
   * number (the beads-rail pattern).
   */
  tapCell(index: number): MoveOutcome {
    if (index < 0 || index >= this.missing) return { accepted: false };
    return this.setFilled(index + 1 === this.st.filled ? index : index + 1);
  }

  /** Keypad path: state the missing count directly. */
  setTyped(n: number): MoveOutcome {
    return this.setFilled(n);
  }

  private setFilled(n: number): MoveOutcome {
    const clamped = Math.max(0, Math.min(this.missing, n));
    if (clamped === this.st.filled) return { accepted: false };
    this.history.remember(this.st);
    this.st = { filled: clamped };
    return { accepted: true };
  }

  canCommit(): boolean {
    return true;
  }

  classifyCommit(): CommitClassification {
    const snapshot = {
      game: GAME,
      filled: this.st.filled,
      have: this.config.have,
      capacity: this.config.capacity,
      missing: this.missing,
    };
    const correct = this.st.filled === this.missing;
    const errorCodes: ManipulativeErrorCode[] = [];
    if (!correct) {
      errorCodes.push(countErrorCode(this.st.filled, this.missing) ?? 'TOTAL_MISMATCH');
    }
    return {
      commitable: true,
      correct,
      errorCodes,
      producedValue: this.st.filled,
      snapshot,
    };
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

  serialize(): SerializedTensFrame {
    return {
      v: 1,
      game: GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: this.history.undoCount,
    };
  }

  static restore(data: SerializedTensFrame): TensFrameModel {
    const model = new TensFrameModel(cloneState(data.config), cloneState(data.state));
    model.history.setUndoCount(data.undoCount);
    return model;
  }
}
