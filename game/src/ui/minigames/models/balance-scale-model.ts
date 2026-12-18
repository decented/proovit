/**
 * balance-scale model (two pans on a beam: compare, and make-equal).
 *
 * Two forms sharing one config/state shape:
 *
 *   'compare'    — the child can match off pairs and names which pan
 *                  holds more (or 'equal'). Serves counting.compare / order.
 *   'make-equal' — the left pan starts lighter than the right; the child
 *                  adds bags to the left pan until the beam balances. Serves
 *                  addsub difference (the missing addend that closes the gap).
 *
 * `leftCount`/`rightCount` are the two pans' STARTING loads either way; in
 * make-equal mode moves only ever add to (or take back from) the left pan,
 * which the template always seeds as the lighter side — the fiction ("add to
 * the lighter side") is a view/template convention, not something the model
 * assumes about which literal side is lighter.
 *
 * Headless: no DOM, no Math.random, no Date.now.
 */

import type { CommitClassification, MoveOutcome, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import { History } from './history';
import type { ManipulativeErrorCode } from '@core/types';

export type BalanceScaleMode = 'compare' | 'make-equal';

/** compare mode's stated choice — encoded as a number for CommitClassification
 *  (0 = equal, 1 = left holds more, 2 = right holds more). */
export type CompareChoice = 'left' | 'right' | 'equal';
const CHOICE_CODE: Record<CompareChoice, number> = { equal: 0, left: 1, right: 2 };

export interface BalanceScaleConfig {
  mode: BalanceScaleMode;
  /** The left pan's starting load. */
  leftCount: number;
  /** The right pan's starting load, also the target in make-equal. */
  rightCount: number;
}

export interface BalanceScaleState {
  /** compare mode only. */
  choice: CompareChoice | null;
  /** Optional so earlier saves still start with both pans untouched. */
  paired?: number;
  /** make-equal mode only: bags added to the left pan so far. */
  added: number;
}

export type SerializedBalanceScale = SerializedModel<BalanceScaleConfig, BalanceScaleState>;

const GAME = 'balance-scale';

export class BalanceScaleModel {
  private readonly history = new History<BalanceScaleState>();
  private st: BalanceScaleState;

  constructor(
    readonly config: BalanceScaleConfig,
    state?: BalanceScaleState,
  ) {
    this.st = state ?? { choice: null, added: 0 };
  }

  state(): Readonly<BalanceScaleState> {
    return this.st;
  }

  /** Matching off pairs never changes this relationship. */
  trueRelation(): CompareChoice {
    if (this.config.leftCount > this.config.rightCount) return 'left';
    if (this.config.leftCount < this.config.rightCount) return 'right';
    return 'equal';
  }

  pickSide(choice: CompareChoice): MoveOutcome {
    if (this.config.mode !== 'compare') return { accepted: false };
    this.st = { ...this.st, choice };
    return { accepted: true };
  }

  leftLoad(): number {
    return this.config.mode === 'make-equal'
      ? this.config.leftCount + this.st.added
      : this.config.leftCount - (this.st.paired ?? 0);
  }

  rightLoad(): number {
    return this.config.rightCount - (this.st.paired ?? 0);
  }

  takePair(): MoveOutcome {
    if (this.config.mode !== 'compare' || this.leftLoad() < 1 || this.rightLoad() < 1) return { accepted: false };
    this.history.remember(this.st);
    this.st = { ...this.st, paired: (this.st.paired ?? 0) + 1 };
    return { accepted: true };
  }

  /**
   * Add one bag to the left pan. Structurally capped at the right pan's
   * load — the target is visible, so overshooting is never a possible move
   * (the same structural-cap shape as fill-to-capacity's addScoop).
   */
  addBag(): MoveOutcome {
    if (this.config.mode !== 'make-equal') return { accepted: false };
    if (this.leftLoad() >= this.config.rightCount) return { accepted: false };
    this.history.remember(this.st);
    this.st = { ...this.st, added: this.st.added + 1 };
    return { accepted: true };
  }

  /** Take one bag back off the left pan (down to its starting load). */
  removeBag(): MoveOutcome {
    if (this.config.mode !== 'make-equal') return { accepted: false };
    if (this.st.added <= 0) return { accepted: false };
    this.history.remember(this.st);
    this.st = { ...this.st, added: this.st.added - 1 };
    return { accepted: true };
  }

  canCommit(): boolean {
    return this.config.mode === 'compare' ? this.st.choice !== null : true;
  }

  classifyCommit(): CommitClassification {
    if (this.config.mode === 'compare') {
      const snapshot = {
        game: GAME,
        mode: this.config.mode,
        choice: this.st.choice,
        ...(this.st.paired ? { paired: this.st.paired } : {}),
        leftCount: this.config.leftCount,
        rightCount: this.config.rightCount,
      };
      if (this.st.choice === null) {
        return {
          commitable: false,
          correct: false,
          errorCodes: ['INCOMPLETE'],
          producedValue: null,
          snapshot,
        };
      }
      const correct = this.st.choice === this.trueRelation();
      const errorCodes: ManipulativeErrorCode[] = correct ? [] : ['TOTAL_MISMATCH'];
      return {
        commitable: true,
        correct,
        errorCodes,
        producedValue: CHOICE_CODE[this.st.choice],
        snapshot,
      };
    }
    const leftLoad = this.leftLoad();
    const snapshot = {
      game: GAME,
      mode: this.config.mode,
      added: this.st.added,
      leftLoad,
      leftCount: this.config.leftCount,
      rightCount: this.config.rightCount,
    };
    const correct = leftLoad === this.config.rightCount;
    const errorCodes: ManipulativeErrorCode[] = correct ? [] : ['TOTAL_MISMATCH'];
    return { commitable: true, correct, errorCodes, producedValue: this.st.added, snapshot };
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

  serialize(): SerializedBalanceScale {
    return {
      v: 1,
      game: GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: this.history.undoCount,
    };
  }

  static restore(data: SerializedBalanceScale): BalanceScaleModel {
    const model = new BalanceScaleModel(cloneState(data.config), cloneState(data.state));
    model.history.setUndoCount(data.undoCount);
    return model;
  }
}
