/**
 * DOM-free commit gating shared by the minigame shell (overlay-shell.ts):
 *
 *  - a press debounce so an accidental double-tap can never count as the
 *    deliberate "stands by it" repeat commit — a repeat must be a second
 *    press made after the feedback moment, not a motor artefact;
 *  - the resolution latch that covers the async equation bridge: once a
 *    correct commit is classified but finalize is deferred, further commit
 *    presses are inert until the shell reaches a terminal state.
 *
 * Pure logic, no DOM — unit-tested in tests/minigame-chrome.test.ts.
 */

export interface CommitGate {
  /**
   * A commit press arrived at `nowMs`. Returns true when the press should be
   * handled; false when it is a debounce echo of the previous press or the
   * gate is latched for resolution. Accepted presses are recorded.
   */
  acceptPress(nowMs: number): boolean;
  /**
   * Latch: a correct commit is resolving (equation bridge in flight).
   * All further presses are rejected; the latch never re-opens — the shell
   * finalizes exactly once and is then torn down.
   */
  beginResolution(): void;
  readonly resolving: boolean;
}

export function createCommitGate(debounceMs: number): CommitGate {
  let lastPressMs: number | null = null;
  let resolving = false;
  return {
    acceptPress(nowMs: number): boolean {
      if (resolving) return false;
      if (lastPressMs !== null && nowMs - lastPressMs < debounceMs) return false;
      lastPressMs = nowMs;
      return true;
    },
    beginResolution(): void {
      resolving = true;
    },
    get resolving(): boolean {
      return resolving;
    },
  };
}
