/**
 * pack-shelf model (progression slice 3, N-70): a times-table fact told as
 * identical packs — `packs` of them, each holding `perPack`.
 *
 * The child answers with a number (the shell's answer box, the direct route)
 * and may first handle the packs as they count them: a tray clicks into the
 * rack, a box's lid closes, a bag is opened and poured. Handling is the
 * working route (moving what has been counted aside), never a total: the
 * model counts packs handled, and nothing here or in the view ever shows the
 * running number of items before the answer is in.
 *
 * Pure state: no DOM, no randomness, no clock (models/model-types.ts).
 */

import type { CommitClassification, MoveOutcome, SerializedModel } from './model-types';
import { cloneState } from './model-types';
import { History } from './history';

export interface PackShelfConfig {
  packs: number;
  perPack: number;
}

export interface PackShelfState {
  /** One flag per pack: handled (counted and moved aside) or still waiting. */
  handled: boolean[];
}

export type SerializedPackShelf = SerializedModel<PackShelfConfig, PackShelfState>;

const GAME = 'pack-shelf';

export class PackShelfModel {
  private readonly history = new History<PackShelfState>();
  private st: PackShelfState;

  constructor(readonly config: PackShelfConfig, state?: PackShelfState) {
    if (!Number.isInteger(config.packs) || config.packs < 1) throw new Error(`bad pack count ${config.packs}`);
    if (!Number.isInteger(config.perPack) || config.perPack < 1) throw new Error(`bad pack size ${config.perPack}`);
    this.st = state && state.handled.length === config.packs
      ? cloneState(state)
      : { handled: Array.from({ length: config.packs }, () => false) };
  }

  state(): Readonly<PackShelfState> {
    return this.st;
  }

  get total(): number {
    return this.config.packs * this.config.perPack;
  }

  handledCount(): number {
    return this.st.handled.filter(Boolean).length;
  }

  /** The next pack still waiting, or -1 when all are handled. */
  nextWaiting(): number {
    return this.st.handled.indexOf(false);
  }

  /** Handle pack `i` (tap). Handling a handled pack does nothing. */
  handle(i: number): MoveOutcome {
    if (!Number.isInteger(i) || i < 0 || i >= this.config.packs) return { accepted: false };
    if (this.st.handled[i]) return { accepted: false };
    this.history.remember(this.st);
    const handled = [...this.st.handled];
    handled[i] = true;
    this.st = { handled };
    return { accepted: true };
  }

  /**
   * The working route has no number of its own: the answer is always stated.
   * Classify reports the arrangement as not yet an answer, so the shell asks
   * for the number rather than marking anything.
   */
  classifyCommit(): CommitClassification {
    return {
      commitable: false,
      correct: false,
      errorCodes: ['INCOMPLETE'],
      producedValue: null,
      snapshot: { game: GAME, packs: this.config.packs, perPack: this.config.perPack, handled: this.handledCount() },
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

  serialize(): SerializedPackShelf {
    return { v: 1, game: GAME, config: { ...this.config }, state: cloneState(this.st), undoCount: this.history.undoCount };
  }

  static restore(s: SerializedPackShelf): PackShelfModel {
    return new PackShelfModel(s.config, s.state);
  }
}
