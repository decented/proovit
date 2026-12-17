/**
 * equal-sharing model ("Fair Feed", brief D1/D5).
 *
 * Action: distribute items among recipients (singly or in rounds).
 * Invariant: total conserved; recipient counts equal at commit.
 * Division semantics: 'sharing' — the unknown is "how many each?".
 * Leftovers stay visible in the pool; they never disappear.
 */

import type { CommitClassification, MoveOutcome, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import { History } from './history';

export interface EqualSharingConfig {
  total: number;
  recipients: number;
  expectedEach: number;
  expectedRemainder: number;
  /** True only when the task explicitly teaches remainders. */
  allowRemainder: boolean;
}

export interface EqualSharingState {
  /** Per piece index: recipient index, or null while in the shared pool. */
  placements: (number | null)[];
  /** Recipient index of each accepted placement, in order (strategy trace). */
  placementSequence: number[];
}

export type SerializedEqualSharing = SerializedModel<EqualSharingConfig, EqualSharingState>;

const GAME = 'equal-sharing';

export class EqualSharingModel {
  private readonly history = new History<EqualSharingState>();
  private st: EqualSharingState;

  constructor(readonly config: EqualSharingConfig, state?: EqualSharingState) {
    this.st =
      state ??
      ({
        placements: Array.from({ length: config.total }, () => null),
        placementSequence: [],
      } satisfies EqualSharingState);
  }

  state(): Readonly<EqualSharingState> {
    return this.st;
  }

  /** Place a pool piece (or move a placed piece) onto a recipient. */
  place(pieceIndex: number, recipient: number): MoveOutcome {
    if (
      pieceIndex < 0 ||
      pieceIndex >= this.config.total ||
      recipient < 0 ||
      recipient >= this.config.recipients
    ) {
      return { accepted: false };
    }
    if (this.st.placements[pieceIndex] === recipient) return { accepted: false };
    this.history.remember(this.st);
    this.st.placements[pieceIndex] = recipient;
    this.st.placementSequence.push(recipient);
    return { accepted: true };
  }

  /** Return a placed piece to the pool. */
  returnToPool(pieceIndex: number): MoveOutcome {
    if (pieceIndex < 0 || pieceIndex >= this.config.total) return { accepted: false };
    if (this.st.placements[pieceIndex] === null) return { accepted: false };
    this.history.remember(this.st);
    this.st.placements[pieceIndex] = null;
    return { accepted: true };
  }

  countsPerRecipient(): number[] {
    const counts = Array.from({ length: this.config.recipients }, () => 0);
    for (const p of this.st.placements) {
      if (p !== null) counts[p] = (counts[p] ?? 0) + 1;
    }
    return counts;
  }

  poolCount(): number {
    return this.st.placements.filter((p) => p === null).length;
  }

  placedCount(): number {
    return this.config.total - this.poolCount();
  }

  canCommit(): boolean {
    return this.config.allowRemainder ? this.placedCount() > 0 : this.poolCount() === 0;
  }

  classifyCommit(): CommitClassification {
    const counts = this.countsPerRecipient();
    const remainder = this.poolCount();
    const snapshot = { game: GAME, counts, remainder, total: this.config.total };
    const errorCodes: CommitClassification['errorCodes'][number][] = [];

    if (!this.canCommit()) {
      return {
        commitable: false,
        correct: false,
        errorCodes: ['INCOMPLETE'],
        producedValue: null,
        snapshot,
      };
    }

    const first = counts[0] ?? 0;
    const equal = counts.every((c) => c === first);
    if (!equal) errorCodes.push('UNEQUAL_SHARE');
    if (this.config.allowRemainder && equal && remainder !== this.config.expectedRemainder) {
      errorCodes.push('TOTAL_MISMATCH');
    }

    const correct =
      equal &&
      first === this.config.expectedEach &&
      remainder === (this.config.allowRemainder ? this.config.expectedRemainder : 0);

    return {
      commitable: true,
      correct,
      errorCodes,
      producedValue: equal ? first : null,
      snapshot,
    };
  }

  /** Dealing-strategy descriptor for evidence (misconceptions brief D14). */
  strategyObservations(): string[] {
    const seq = this.st.placementSequence;
    if (seq.length < this.config.recipients) return [];
    let switches = 0;
    for (let i = 1; i < seq.length; i++) {
      if (seq[i] !== seq[i - 1]) switches++;
    }
    const ratio = switches / (seq.length - 1);
    // A full cyclic deal switches recipient on (nearly) every placement; a
    // block deal switches at most once per recipient. Bands are heuristics —
    // the descriptor is evidence colour, never a judgement.
    if (ratio >= 0.75) return ['cyclic-dealing'];
    if (ratio <= 0.5) return ['one-group-at-a-time'];
    return [];
  }

  undo(): boolean {
    const prev = this.history.undo();
    if (!prev) return false;
    this.st = prev;
    return true;
  }

  /** Silent restore for slip handling — not counted as a child undo. */
  silentRestore(): boolean {
    const prev = this.history.silentRestore();
    if (!prev) return false;
    this.st = prev;
    return true;
  }

  get undoCount(): number {
    return this.history.undoCount;
  }

  serialize(): SerializedEqualSharing {
    return {
      v: 1,
      game: GAME,
      config: cloneState(this.config),
      state: cloneState(this.st),
      undoCount: this.history.undoCount,
    };
  }

  static restore(data: SerializedEqualSharing): EqualSharingModel {
    const model = new EqualSharingModel(cloneState(data.config), cloneState(data.state));
    model.history.setUndoCount(data.undoCount);
    return model;
  }
}
