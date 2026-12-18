/**
 * array-builder model ("Build the Feed Grid", brief D1/D5).
 *
 * Action: construct equal rows and columns; rotate to show commutativity.
 * Invariant: no ragged/incomplete arrays accepted; rows × cols = total;
 * rotation preserves the total (commutativity is enacted, not told).
 */

import type { CommitClassification, MoveOutcome, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import { History } from './history';
import { countErrorCode } from './counting';
import type { ManipulativeErrorCode } from '@core/types';

export interface ArrayBuilderConfig {
  targetTotal: number;
  targetRows: number | null;
  targetCols: number | null;
  gridRows: number;
  gridCols: number;
  /** The quantity a completed rectangle states. Older trays default to total. */
  asked?: 'rows' | 'cols' | 'total';
  /**
   * N-81: the words fix which way round the array goes ("rows of three"),
   * so a turned array is not the one asked for. Absent or false: either way
   * round is right (commutativity).
   */
  orientationFixed?: boolean;
}

export interface ArrayBuilderState {
  gridRows: number;
  gridCols: number;
  /** cells[r][c] — true = filled. */
  cells: boolean[][];
  rotations: number;
}

export type SerializedArrayBuilder = SerializedModel<ArrayBuilderConfig, ArrayBuilderState>;

const GAME = 'array-builder';

function emptyCells(rows: number, cols: number): boolean[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => false));
}

export class ArrayBuilderModel {
  private readonly history = new History<ArrayBuilderState>();
  private st: ArrayBuilderState;

  constructor(readonly config: ArrayBuilderConfig, state?: ArrayBuilderState) {
    this.st =
      state ??
      ({
        gridRows: config.gridRows,
        gridCols: config.gridCols,
        cells: emptyCells(config.gridRows, config.gridCols),
        rotations: 0,
      } satisfies ArrayBuilderState);
  }

  state(): Readonly<ArrayBuilderState> {
    return this.st;
  }

  isFilled(r: number, c: number): boolean {
    return this.st.cells[r]?.[c] === true;
  }

  setCell(r: number, c: number, filled: boolean): MoveOutcome {
    if (r < 0 || r >= this.st.gridRows || c < 0 || c >= this.st.gridCols) {
      return { accepted: false };
    }
    if (this.isFilled(r, c) === filled) return { accepted: false };
    this.history.remember(this.st);
    const row = this.st.cells[r];
    if (row) row[c] = filled;
    return { accepted: true };
  }

  toggle(r: number, c: number): MoveOutcome {
    return this.setCell(r, c, !this.isFilled(r, c));
  }

  /** Transpose the occupied pattern — rows become columns. Total preserved. */
  rotate(): MoveOutcome {
    this.history.remember(this.st);
    const next = emptyCells(this.st.gridCols, this.st.gridRows);
    for (let r = 0; r < this.st.gridRows; r++) {
      for (let c = 0; c < this.st.gridCols; c++) {
        if (this.isFilled(r, c)) {
          const row = next[c];
          if (row) row[r] = true;
        }
      }
    }
    this.st = {
      gridRows: this.st.gridCols,
      gridCols: this.st.gridRows,
      cells: next,
      rotations: this.st.rotations + 1,
    };
    return { accepted: true };
  }

  totalCount(): number {
    let n = 0;
    for (const row of this.st.cells) for (const cell of row) if (cell) n++;
    return n;
  }

  /** Bounding box of filled cells, or null when empty. */
  private box(): { r0: number; r1: number; c0: number; c1: number } | null {
    let r0 = Infinity;
    let r1 = -1;
    let c0 = Infinity;
    let c1 = -1;
    for (let r = 0; r < this.st.gridRows; r++) {
      for (let c = 0; c < this.st.gridCols; c++) {
        if (this.isFilled(r, c)) {
          r0 = Math.min(r0, r);
          r1 = Math.max(r1, r);
          c0 = Math.min(c0, c);
          c1 = Math.max(c1, c);
        }
      }
    }
    return r1 < 0 ? null : { r0, r1, c0, c1 };
  }

  /** Filled dims when the arrangement is a complete rectangle; else null. */
  rectangle(): { rows: number; cols: number } | null {
    const b = this.box();
    if (!b) return null;
    const rows = b.r1 - b.r0 + 1;
    const cols = b.c1 - b.c0 + 1;
    return this.totalCount() === rows * cols ? { rows, cols } : null;
  }

  canCommit(): boolean {
    return this.totalCount() > 0;
  }

  classifyCommit(): CommitClassification {
    const total = this.totalCount();
    const rect = this.rectangle();
    // A ragged tray has a count, but no rectangle to read a dimension from.
    // Keep the full arrangement in the snapshot even on a turned first try.
    const { asked = 'total' } = this.config;
    const producedValue = asked === 'total' ? total : rect?.[asked] ?? null;
    const snapshot = {
      game: GAME,
      total,
      rectangle: rect,
      rotations: this.st.rotations,
    };
    if (total === 0) {
      return {
        commitable: false,
        correct: false,
        errorCodes: ['INCOMPLETE'],
        producedValue: null,
        snapshot,
      };
    }
    const errorCodes: ManipulativeErrorCode[] = [];
    if (!rect) {
      // Ragged / holed arrays are rejected as a structure error (D5).
      errorCodes.push('GAP_OVERLAP');
      return { commitable: true, correct: false, errorCodes, producedValue, snapshot };
    }
    const { targetRows, targetCols, targetTotal, orientationFixed } = this.config;
    const asAsked = rect.rows === targetRows && rect.cols === targetCols;
    const turned = rect.rows === targetCols && rect.cols === targetRows;
    const dimsOk =
      targetRows === null ||
      targetCols === null ||
      asAsked ||
      (turned && !orientationFixed); // commutativity, when the words allow it
    const totalOk = total === targetTotal;
    // The right number in rows of the wrong size: the groups are wrong.
    if (totalOk && !dimsOk) errorCodes.push('GROUP_SIZE_WRONG');
    else if (!totalOk || !dimsOk) errorCodes.push('TOTAL_MISMATCH');
    return {
      commitable: true,
      correct: totalOk && dimsOk,
      errorCodes,
      producedValue,
      snapshot,
    };
  }

  /** Classify a stated emergent total (COUNT_SKIP / COUNT_DOUBLE). */
  classifyStatedTotal(stated: number): ManipulativeErrorCode | null {
    return countErrorCode(stated, this.totalCount());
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

  serialize(): SerializedArrayBuilder {
    return {
      v: 1,
      game: GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: this.history.undoCount,
    };
  }

  static restore(data: SerializedArrayBuilder): ArrayBuilderModel {
    const model = new ArrayBuilderModel(cloneState(data.config), cloneState(data.state));
    model.history.setUndoCount(data.undoCount);
    return model;
  }
}
