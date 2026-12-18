/**
 * group-making model ("Crate the Feed", brief D1/D5).
 *
 * Action: pack a fixed number per crate; a crate completes at group size.
 * Invariant: group size fixed; group COUNT emerges; leftovers stay visible.
 * The question may ask for the groups, the total or what stays behind.
 */

import type { CommitClassification, MoveOutcome, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import { History } from './history';
import { countErrorCode } from './counting';
import type { ManipulativeErrorCode } from '@core/types';

export interface GroupMakingConfig {
  total: number;
  groupSize: number;
  expectedGroups: number;
  expectedLeftover: number;
  allowRemainder: boolean;
}

export interface GroupMakingState {
  /** Piece indices per open crate (a crate holds at most groupSize). */
  crates: number[][];
}

export type SerializedGroupMaking = SerializedModel<GroupMakingConfig, GroupMakingState>;

const GAME = 'group-making';

export class GroupMakingModel {
  private readonly history = new History<GroupMakingState>();
  private st: GroupMakingState;

  constructor(readonly config: GroupMakingConfig, state?: GroupMakingState) {
    this.st = state ?? { crates: [] };
  }

  state(): Readonly<GroupMakingState> {
    return this.st;
  }

  private crateOf(pieceIndex: number): number | null {
    for (let c = 0; c < this.st.crates.length; c++) {
      if ((this.st.crates[c] ?? []).includes(pieceIndex)) return c;
    }
    return null;
  }

  poolPieces(): number[] {
    const placed = new Set(this.st.crates.flat());
    const pool: number[] = [];
    for (let i = 0; i < this.config.total; i++) {
      if (!placed.has(i)) pool.push(i);
    }
    return pool;
  }

  poolCount(): number {
    return this.poolPieces().length;
  }

  /**
   * Place a piece into crate `crateIndex`; `crateIndex === crates.length`
   * opens a new crate. A full crate rejects the move — the fixed group size
   * is structural, never a penalty (the rejection feeds random-search
   * detection at the shell, not an error code).
   */
  placeInCrate(pieceIndex: number, crateIndex: number): MoveOutcome {
    if (pieceIndex < 0 || pieceIndex >= this.config.total) return { accepted: false };
    if (crateIndex < 0 || crateIndex > this.st.crates.length) return { accepted: false };
    const from = this.crateOf(pieceIndex);
    if (from === crateIndex) return { accepted: false };
    const target = this.st.crates[crateIndex];
    if (target && target.length >= this.config.groupSize) return { accepted: false };
    this.history.remember(this.st);
    if (from !== null) {
      const crate = this.st.crates[from];
      if (crate) this.st.crates[from] = crate.filter((p) => p !== pieceIndex);
    }
    if (crateIndex === this.st.crates.length) this.st.crates.push([]);
    this.st.crates[crateIndex]?.push(pieceIndex);
    return { accepted: true };
  }

  /** Return a crated piece to the visible pool. */
  returnToPool(pieceIndex: number): MoveOutcome {
    const from = this.crateOf(pieceIndex);
    if (from === null) return { accepted: false };
    this.history.remember(this.st);
    const crate = this.st.crates[from];
    if (crate) this.st.crates[from] = crate.filter((p) => p !== pieceIndex);
    return { accepted: true };
  }

  fullCrateCount(): number {
    return this.st.crates.filter((c) => c.length === this.config.groupSize).length;
  }

  canCommit(): boolean {
    if (this.config.allowRemainder) return this.st.crates.some((c) => c.length > 0);
    return this.poolCount() === 0;
  }

  classifyCommit(unknownSlot = 'groupCount'): CommitClassification {
    const crateFills = this.st.crates.map((c) => c.length).filter((n) => n > 0);
    const leftover = this.poolCount();
    const snapshot = {
      game: GAME,
      crateFills,
      leftover,
      groupSize: this.config.groupSize,
      total: this.config.total,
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
    const partial = crateFills.some((n) => n !== this.config.groupSize);
    if (partial) errorCodes.push('GROUP_SIZE_WRONG');
    const expectedLeftover = this.config.allowRemainder ? this.config.expectedLeftover : 0;
    if (!partial && leftover !== expectedLeftover) errorCodes.push('TOTAL_MISMATCH');
    const correct =
      !partial && leftover === expectedLeftover && this.fullCrateCount() === this.config.expectedGroups;
    return {
      commitable: true,
      correct,
      errorCodes,
      producedValue: partial ? null
        : unknownSlot === 'remainder' ? leftover
        : unknownSlot === 'total' ? this.config.total - leftover
        : this.fullCrateCount(),
      snapshot,
    };
  }

  /** Classify a stated emergent group count (COUNT_SKIP / COUNT_DOUBLE). */
  classifyStatedGroupCount(stated: number): ManipulativeErrorCode | null {
    return countErrorCode(stated, this.fullCrateCount());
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

  serialize(): SerializedGroupMaking {
    return {
      v: 1,
      game: GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: this.history.undoCount,
    };
  }

  static restore(data: SerializedGroupMaking): GroupMakingModel {
    const model = new GroupMakingModel(cloneState(data.config), cloneState(data.state));
    model.history.setUndoCount(data.undoCount);
    return model;
  }
}
