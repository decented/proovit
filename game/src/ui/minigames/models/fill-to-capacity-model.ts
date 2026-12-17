/**
 * fill-to-capacity model (trough mechanics retargeted at number bonds,
 * brief D1/D5). Action: add discrete unit scoops toward a marked capacity.
 * Invariant: one scoop = exactly one unit; the fill level is a PURE FUNCTION
 * of the stored quantity (never a free visual tween); intervals — not marks —
 * are counted. The unknown is the missing addend.
 */

import type { CommitClassification, MoveOutcome, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import { History } from './history';
import type { ManipulativeErrorCode } from '@core/types';

export interface FillToCapacityConfig {
  capacity: number;
  startLevel: number;
  targetLevel: number;
}

export interface FillToCapacityState {
  scoops: number;
}

export type SerializedFillToCapacity = SerializedModel<FillToCapacityConfig, FillToCapacityState>;

const GAME = 'fill-to-capacity';

/** The one-scoop-one-unit law: level is a pure function of the quantity. */
export function fillLevel(startLevel: number, scoops: number): number {
  return startLevel + scoops;
}

export class FillToCapacityModel {
  private readonly history = new History<FillToCapacityState>();
  private st: FillToCapacityState;

  constructor(readonly config: FillToCapacityConfig, state?: FillToCapacityState) {
    this.st = state ?? { scoops: 0 };
  }

  state(): Readonly<FillToCapacityState> {
    return this.st;
  }

  level(): number {
    return fillLevel(this.config.startLevel, this.st.scoops);
  }

  /** Add one scoop. A full trough rejects the scoop (structural, no error). */
  addScoop(): MoveOutcome {
    if (this.level() >= this.config.capacity) return { accepted: false };
    this.history.remember(this.st);
    this.st.scoops++;
    return { accepted: true };
  }

  /** Take one scoop back out (down to the starting level only). */
  removeScoop(): MoveOutcome {
    if (this.st.scoops <= 0) return { accepted: false };
    this.history.remember(this.st);
    this.st.scoops--;
    return { accepted: true };
  }

  /** Stepper alternative (accessibility D12): +/- one unit per press. */
  adjust(delta: number): MoveOutcome {
    if (delta > 0) return this.addScoop();
    if (delta < 0) return this.removeScoop();
    return { accepted: false };
  }

  canCommit(): boolean {
    return true;
  }

  classifyCommit(): CommitClassification {
    const level = this.level();
    const snapshot = {
      game: GAME,
      level,
      scoops: this.st.scoops,
      startLevel: this.config.startLevel,
      capacity: this.config.capacity,
      targetLevel: this.config.targetLevel,
    };
    const errorCodes: ManipulativeErrorCode[] = [];
    const correct = level === this.config.targetLevel;
    if (!correct) errorCodes.push('TOTAL_MISMATCH');
    return {
      commitable: true,
      correct,
      errorCodes,
      producedValue: this.st.scoops,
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

  serialize(): SerializedFillToCapacity {
    return {
      v: 1,
      game: GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: this.history.undoCount,
    };
  }

  static restore(data: SerializedFillToCapacity): FillToCapacityModel {
    const model = new FillToCapacityModel(cloneState(data.config), cloneState(data.state));
    model.history.setUndoCount(data.undoCount);
    return model;
  }
}
