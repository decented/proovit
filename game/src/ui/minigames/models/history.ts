/**
 * Undo history for minigame models. Restores exact semantic state; the views
 * re-render from the restored state so the visual state matches exactly
 * (brief D10: persistent undo restores exact semantic and visual state).
 * Headless — no DOM.
 */

import { cloneState } from './model-types';

export class History<S> {
  private past: S[] = [];
  private undos = 0;

  /** Snapshot the state BEFORE a mutating move is applied. */
  remember(state: S): void {
    this.past.push(cloneState(state));
  }

  /** Pop the most recent snapshot, counting the undo. Null when empty. */
  undo(): S | null {
    const prev = this.past.pop();
    if (prev === undefined) return null;
    this.undos++;
    return prev;
  }

  /** Pop the most recent snapshot WITHOUT counting it as a child undo
   *  (slip handling: silent restore, brief/misconceptions D12). */
  silentRestore(): S | null {
    const prev = this.past.pop();
    return prev === undefined ? null : prev;
  }

  get undoCount(): number {
    return this.undos;
  }

  get depth(): number {
    return this.past.length;
  }

  /** Rehydrate the counter after deserialize. */
  setUndoCount(n: number): void {
    this.undos = n;
  }
}
