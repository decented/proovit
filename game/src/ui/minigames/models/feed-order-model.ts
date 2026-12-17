/**
 * feed-order model (vendor collection, brief D1/D5).
 *
 * Action: compose the required total from unit tiles and pack tiles.
 * Invariant: the order total must match the requirement; an impossible pack
 * choice prompts DECOMPOSITION (swap a pack for singles), never a bare
 * rejection. Distractor pack sizes come from named error models upstream —
 * the model only receives the available tile sizes.
 */

import type { CommitClassification, MoveOutcome, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import { History } from './history';
import type { ManipulativeErrorCode } from '@core/types';

export interface FeedOrderConfig {
  requiredTotal: number;
  /** Available tile sizes, e.g. [1, 5] plus distractor pack sizes. */
  tileSizes: readonly number[];
}

export interface FeedOrderState {
  /** Tile sizes on the order tray, in the order they were added. */
  tray: number[];
}

export type SerializedFeedOrder = SerializedModel<FeedOrderConfig, FeedOrderState>;

const GAME = 'feed-order';

export class FeedOrderModel {
  private readonly history = new History<FeedOrderState>();
  private st: FeedOrderState;

  constructor(readonly config: FeedOrderConfig, state?: FeedOrderState) {
    this.st = state ?? { tray: [] };
  }

  state(): Readonly<FeedOrderState> {
    return this.st;
  }

  trayTotal(): number {
    return this.st.tray.reduce((sum, s) => sum + s, 0);
  }

  addTile(size: number): MoveOutcome {
    if (!this.config.tileSizes.includes(size)) return { accepted: false };
    this.history.remember(this.st);
    this.st.tray.push(size);
    return { accepted: true };
  }

  /** Remove the tray item at `index` (tap a tray tile to take it back). */
  removeTileAt(index: number): MoveOutcome {
    if (index < 0 || index >= this.st.tray.length) return { accepted: false };
    this.history.remember(this.st);
    this.st.tray.splice(index, 1);
    return { accepted: true };
  }

  /**
   * True when the requirement cannot be landed on using only packs of `size`
   * — the decomposition moment ("a pack of 5 won't land on 13").
   */
  impossibleWithOnly(size: number): boolean {
    return size > 1 && this.config.requiredTotal % size !== 0;
  }

  /**
   * True when the tray overshoots and holds at least one pack — the feedback
   * hook should prompt decomposition (swap a pack for singles), not reject.
   */
  decompositionSuggested(): boolean {
    return this.trayTotal() > this.config.requiredTotal && this.st.tray.some((s) => s > 1);
  }

  canCommit(): boolean {
    return this.st.tray.length > 0;
  }

  classifyCommit(): CommitClassification {
    const total = this.trayTotal();
    const snapshot = {
      game: GAME,
      tray: [...this.st.tray],
      total,
      requiredTotal: this.config.requiredTotal,
      decompositionSuggested: this.decompositionSuggested(),
    };
    if (!this.canCommit()) {
      return {
        commitable: false,
        correct: false,
        errorCodes: ['INCOMPLETE'],
        producedValue: null,
        snapshot,
      };
    }
    const errorCodes: ManipulativeErrorCode[] = [];
    const correct = total === this.config.requiredTotal;
    if (!correct) errorCodes.push('TOTAL_MISMATCH');
    return { commitable: true, correct, errorCodes, producedValue: total, snapshot };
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

  serialize(): SerializedFeedOrder {
    return {
      v: 1,
      game: GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: this.history.undoCount,
    };
  }

  static restore(data: SerializedFeedOrder): FeedOrderModel {
    const model = new FeedOrderModel(cloneState(data.config), cloneState(data.state));
    model.history.setUndoCount(data.undoCount);
    return model;
  }
}
