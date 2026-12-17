/**
 * Inactivity hint-offer monitor (brief D5 escalation / manipulatives
 * `inactivityPromptBaseMs`). NEVER visible: no countdown, no clock element —
 * it only fires a callback that shows a dismissible offer chip. Pauses while
 * the child is mid-drag, while narration plays, and while the game is paused
 * (slow is not confused — the monitor waits with the child).
 */

export class InactivityMonitor {
  private handle: ReturnType<typeof setTimeout> | null = null;
  private pauseDepth = 0;
  private stopped = false;

  constructor(
    private baseMs: number,
    private readonly onIdle: () => void,
  ) {}

  /** Adjust the idle threshold (e.g. repeat offers come sooner than the first). */
  setThreshold(ms: number): void {
    this.baseMs = ms;
  }

  /** (Re)start the countdown after any meaningful activity. */
  poke(): void {
    if (this.stopped || this.pauseDepth > 0) return;
    this.clear();
    this.handle = setTimeout(() => this.onIdle(), this.baseMs);
  }

  pause(): void {
    this.pauseDepth++;
    this.clear();
  }

  resume(): void {
    this.pauseDepth = Math.max(0, this.pauseDepth - 1);
    if (this.pauseDepth === 0) this.poke();
  }

  stop(): void {
    this.stopped = true;
    this.clear();
  }

  private clear(): void {
    if (this.handle !== null) {
      clearTimeout(this.handle);
      this.handle = null;
    }
  }
}
