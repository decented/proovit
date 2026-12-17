/**
 * muck-clearing models (brief: mucking-out, "scoop the poo into the
 * wheelbarrow"). Two mechanics, two classes — the families are not variants
 * of one shape (manipulatives brief D1/D5 pattern already used by
 * equal-sharing vs group-making):
 *
 *  - MuckScoopModel — count / left families. The child scoops poos one at a
 *    time (tap) or states the count directly (keypad); both routes feed the
 *    same produced value. Reuses `countErrorCode` exactly as counting-bench
 *    does: an under/over count is not a new error class, it is this one
 *    again in a different scene.
 *  - MuckTripsModel — trips family (division, quotative: the barrow holds
 *    `perTrip` poos; how many trips clears the lot?). Direct-answer: the
 *    child states the trip count and never handles a poo directly, then
 *    watches the barrow do that many trips. `planTrips` is the pure
 *    schedule the view animates from — mathematics never lives in the
 *    animation (brief D11).
 *
 * HEADLESS: no DOM, no Math.random, no Date.
 */

import type { CommitClassification, MoveOutcome, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import { History } from './history';
import { countErrorCode } from './counting';
import type { ManipulativeErrorCode } from '@core/types';

// ---------------------------------------------------------------------------
// Scoop (count / left families)
// ---------------------------------------------------------------------------

export interface MuckScoopConfig {
  /** Poos the child can act on — the target count (the task's unknown). */
  activeCount: number;
}

export interface MuckScoopState {
  /** Piece indices scooped by tapping, in [0, activeCount). */
  scoopedIds: number[];
  /** A keypad-stated count overrides the tap count while set (mutually
   *  exclusive with tapping — whichever route the child used last wins). */
  statedValue: number | null;
}

export type SerializedMuckScoop = SerializedModel<MuckScoopConfig, MuckScoopState>;

const SCOOP_GAME = 'muck-clearing-scoop';

export class MuckScoopModel {
  private readonly history = new History<MuckScoopState>();
  private st: MuckScoopState;

  constructor(
    readonly config: MuckScoopConfig,
    state?: MuckScoopState,
  ) {
    this.st = state ?? { scoopedIds: [], statedValue: null };
  }

  state(): Readonly<MuckScoopState> {
    return this.st;
  }

  isScooped(pieceIndex: number): boolean {
    return this.st.scoopedIds.includes(pieceIndex);
  }

  /** Tap path: scoop one poo. Clears any keypad override. */
  scoop(pieceIndex: number): MoveOutcome {
    if (pieceIndex < 0 || pieceIndex >= this.config.activeCount) return { accepted: false };
    if (this.isScooped(pieceIndex)) return { accepted: false };
    this.history.remember(this.st);
    this.st.scoopedIds = [...this.st.scoopedIds, pieceIndex];
    this.st.statedValue = null;
    return { accepted: true };
  }

  /** Return a scooped poo to the floor (undo support). */
  unscoop(pieceIndex: number): MoveOutcome {
    if (!this.isScooped(pieceIndex)) return { accepted: false };
    this.history.remember(this.st);
    this.st.scoopedIds = this.st.scoopedIds.filter((p) => p !== pieceIndex);
    return { accepted: true };
  }

  /** Keypad path: state the count directly. Clears the tap set. */
  setStated(n: number): MoveOutcome {
    const clamped = Math.max(0, Math.min(99, Math.floor(n)));
    if (clamped === this.st.statedValue && this.st.scoopedIds.length === 0) {
      return { accepted: false };
    }
    this.history.remember(this.st);
    this.st.statedValue = clamped;
    this.st.scoopedIds = [];
    return { accepted: true };
  }

  producedValue(): number {
    return this.st.statedValue ?? this.st.scoopedIds.length;
  }

  canCommit(): boolean {
    return true;
  }

  classifyCommit(): CommitClassification {
    const produced = this.producedValue();
    const snapshot = {
      game: SCOOP_GAME,
      produced,
      target: this.config.activeCount,
      viaKeypad: this.st.statedValue !== null,
    };
    const correct = produced === this.config.activeCount;
    const errorCodes: ManipulativeErrorCode[] = [];
    if (!correct) {
      errorCodes.push(countErrorCode(produced, this.config.activeCount) ?? 'TOTAL_MISMATCH');
    }
    return { commitable: true, correct, errorCodes, producedValue: produced, snapshot };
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

  serialize(): SerializedMuckScoop {
    return {
      v: 1,
      game: SCOOP_GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: this.history.undoCount,
    };
  }

  static restore(data: SerializedMuckScoop): MuckScoopModel {
    const model = new MuckScoopModel(cloneState(data.config), cloneState(data.state));
    model.history.setUndoCount(data.undoCount);
    return model;
  }
}

// ---------------------------------------------------------------------------
// Trips (division, quotative)
// ---------------------------------------------------------------------------

export interface MuckTripsConfig {
  total: number;
  perTrip: number;
  expectedTrips: number;
}

export interface MuckTripsState {
  statedTrips: number;
}

export type SerializedMuckTrips = SerializedModel<MuckTripsConfig, MuckTripsState>;

const TRIPS_GAME = 'muck-clearing-trips';

/** One barrow-load per trip, capped at `perTrip`, until the pen empties. */
export function planTrips(
  total: number,
  perTrip: number,
  trips: number,
): { loads: readonly number[]; leftover: number } {
  const loads: number[] = [];
  let remaining = Math.max(0, total);
  for (let i = 0; i < trips; i++) {
    const load = Math.max(0, Math.min(perTrip, remaining));
    loads.push(load);
    remaining -= load;
  }
  return { loads, leftover: Math.max(0, remaining) };
}

export class MuckTripsModel {
  private readonly history = new History<MuckTripsState>();
  private st: MuckTripsState;

  constructor(
    readonly config: MuckTripsConfig,
    state?: MuckTripsState,
  ) {
    this.st = state ?? { statedTrips: 0 };
  }

  state(): Readonly<MuckTripsState> {
    return this.st;
  }

  setTrips(n: number): MoveOutcome {
    const clamped = Math.max(0, Math.min(99, Math.floor(n)));
    if (clamped === this.st.statedTrips) return { accepted: false };
    this.history.remember(this.st);
    this.st.statedTrips = clamped;
    return { accepted: true };
  }

  adjust(delta: number): MoveOutcome {
    return this.setTrips(this.st.statedTrips + delta);
  }

  /** The pure schedule the view animates the "wheel it away" sequence from. */
  plan(): { loads: readonly number[]; leftover: number } {
    return planTrips(this.config.total, this.config.perTrip, this.st.statedTrips);
  }

  canCommit(): boolean {
    return this.st.statedTrips > 0;
  }

  classifyCommit(): CommitClassification {
    const stated = this.st.statedTrips;
    const snapshot = {
      game: TRIPS_GAME,
      stated,
      expected: this.config.expectedTrips,
      total: this.config.total,
      perTrip: this.config.perTrip,
    };
    if (!this.canCommit()) {
      return { commitable: false, correct: false, errorCodes: ['INCOMPLETE'], producedValue: null, snapshot };
    }
    const correct = stated === this.config.expectedTrips;
    const errorCodes: ManipulativeErrorCode[] = [];
    if (!correct) {
      errorCodes.push(countErrorCode(stated, this.config.expectedTrips) ?? 'TOTAL_MISMATCH');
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

  serialize(): SerializedMuckTrips {
    return {
      v: 1,
      game: TRIPS_GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: this.history.undoCount,
    };
  }

  static restore(data: SerializedMuckTrips): MuckTripsModel {
    const model = new MuckTripsModel(cloneState(data.config), cloneState(data.state));
    model.history.setUndoCount(data.undoCount);
    return model;
  }
}
