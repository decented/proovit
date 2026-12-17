/**
 * stepping-stones model (number track: skip-counting + measurement division).
 *
 * One state shape serves two forms, chosen by the task (brief-mirrors the
 * "one game, several tasks" shape of counting-bench rather than splitting
 * into two models):
 *
 *   'land'  — a fixed number of same-size jumps from a start; the child
 *             produces the landing stone. Serves mult.fact / skip-count.
 *   'jumps' — a fixed target stone, same-size jumps; the child produces the
 *             jump COUNT that reaches it. Serves div.fact measurement
 *             (quotative) division — "how many hops of this size get there".
 *
 * Headless: no DOM, no Math.random, no Date.now. The child's move is always
 * "produce a number" (tap a numbered stone, or key it) — the model just
 * remembers the number and classifies it against the config, exactly like
 * the counting-bench keypad but with a track-shaped wrongness signal: being
 * out by exactly one hop is the classic skip-count slip and gets its own
 * code (SCALE_INTERVAL) rather than the generic mismatch.
 */

import type { CommitClassification, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import type { ManipulativeErrorCode } from '@core/types';

export type SteppingStonesMode = 'land' | 'jumps';

export interface SteppingStonesConfig {
  mode: SteppingStonesMode;
  /** Jump size — the times-table step. */
  step: number;
  /** Starting stone (0 in v1; kept explicit rather than assumed). */
  start: number;
  /** 'land' only: the number of jumps taken (given). */
  jumpCount?: number;
  /** 'jumps' only: the stone the target sits on (given). */
  target?: number;
  /** The number the child must produce: the landing stone, or the jump count. */
  answer: number;
}

export interface SteppingStonesState {
  /** The stone tapped, or the number keyed/stepped — null until first input. */
  value: number | null;
}

export type SerializedSteppingStones = SerializedModel<SteppingStonesConfig, SteppingStonesState>;

const GAME = 'stepping-stones';

export class SteppingStonesModel {
  private st: SteppingStonesState;

  constructor(
    readonly config: SteppingStonesConfig,
    state?: SteppingStonesState,
  ) {
    this.st = state ?? { value: null };
  }

  state(): Readonly<SteppingStonesState> {
    return this.st;
  }

  /** Tap a numbered stone, or set the value from the keypad/stepper. */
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

  /** The size of a single "off by one hop" slip — the classic skip-count error. */
  private hopUnit(): number {
    return this.config.mode === 'land' ? this.config.step : 1;
  }

  classifyCommit(): CommitClassification {
    const value = this.st.value;
    const snapshot = {
      game: GAME,
      mode: this.config.mode,
      value,
      answer: this.config.answer,
      step: this.config.step,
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
    const correct = value === this.config.answer;
    const errorCodes: ManipulativeErrorCode[] = [];
    if (!correct) {
      const offByOneHop = Math.abs(value - this.config.answer) === this.hopUnit();
      errorCodes.push(offByOneHop ? 'SCALE_INTERVAL' : 'TOTAL_MISMATCH');
    }
    return { commitable: true, correct, errorCodes, producedValue: value, snapshot };
  }

  serialize(): SerializedSteppingStones {
    return {
      v: 1,
      game: GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: 0,
    };
  }

  static restore(data: SerializedSteppingStones): SteppingStonesModel {
    return new SteppingStonesModel(cloneState(data.config), cloneState(data.state));
  }
}
