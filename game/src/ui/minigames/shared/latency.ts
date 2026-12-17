/**
 * Private latency capture per the contract's LatencyComponents (brief D10,
 * accessibility D13). The clock starts only when the prompt is rendered AND
 * narration has finished; it stops at the first meaningful action; narration
 * replays, pauses and hidden-tab time are excluded. Nothing here ever
 * reaches the UI — no visible timers exist anywhere.
 */

import type { InteractionDemand, LatencyComponents } from '@core/types';

export class LatencyRecorder {
  private renderReadyAt: number | null = null;
  private firstActionAt: number | null = null;
  private excludedBeforeFirstAction = 0;
  private excludedAfterFirstAction = 0;
  private backgroundMs = 0;
  private interrupted = false;
  private hiddenSince: number | null = null;
  private pausedSince: number | null = null;
  /** The child's answer as it stood at the commit (N-82), or null before it. */
  private committed: LatencyComponents | null = null;

  constructor(
    private readonly now: () => number,
    private readonly demand: InteractionDemand,
  ) {}

  markRenderReady(): void {
    if (this.renderReadyAt === null) this.renderReadyAt = this.now();
  }

  markFirstAction(): void {
    if (this.firstActionAt === null && this.renderReadyAt !== null) {
      this.firstActionAt = this.now();
    }
  }

  get hasFirstAction(): boolean {
    return this.firstActionAt !== null;
  }

  /** Exclude a span (narration replay, demonstration playback). */
  addExcluded(ms: number): void {
    if (ms <= 0) return;
    if (this.firstActionAt === null) this.excludedBeforeFirstAction += ms;
    else this.excludedAfterFirstAction += ms;
  }

  onHidden(): void {
    if (this.hiddenSince === null) this.hiddenSince = this.now();
    this.interrupted = true;
  }

  onVisible(): void {
    if (this.hiddenSince !== null) {
      const span = this.now() - this.hiddenSince;
      this.backgroundMs += span;
      this.addExcluded(span);
      this.hiddenSince = null;
    }
  }

  pause(): void {
    if (this.pausedSince === null) this.pausedSince = this.now();
    this.interrupted = true;
  }

  resume(): void {
    if (this.pausedSince !== null) {
      this.addExcluded(this.now() - this.pausedSince);
      this.pausedSince = null;
    }
  }

  /**
   * The child has committed (N-82): latency stops here. The play-out, the
   * hold, the bridge and the payoff that follow are the game's time, not
   * the child's, so they never reach decision or execution time and the
   * same actions record the same latency whatever the pacing or reduced
   * motion. `build` books everything after this moment as excluded time,
   * once, so the whole activity still counts towards the pace sample.
   */
  markCommitted(): void {
    if (this.committed !== null) return;
    // A span still open at the commit is closed for the snapshot; the time
    // after it is excluded wholesale, so the span need not run on.
    this.committed = this.snapshot();
  }

  build(): LatencyComponents {
    if (this.committed !== null) {
      const at = this.committed;
      const afterCommitMs = Math.max(0, this.now() - at.submittedAt);
      return { ...at, excludedMs: at.excludedMs + afterCommitMs };
    }
    return this.snapshot();
  }

  private snapshot(): LatencyComponents {
    // Close any open spans first.
    this.onVisible();
    this.resume();
    const submittedAt = this.now();
    const ready = this.renderReadyAt ?? submittedAt;
    const first = this.firstActionAt;
    const decisionMs = Math.max(0, (first ?? submittedAt) - ready - this.excludedBeforeFirstAction);
    const executionMs =
      first === null ? 0 : Math.max(0, submittedAt - first - this.excludedAfterFirstAction);
    return {
      decisionMs,
      executionMs,
      excludedMs: this.excludedBeforeFirstAction + this.excludedAfterFirstAction,
      interactionDemand: this.demand,
      renderReadyAt: ready,
      firstActionAt: first,
      submittedAt,
      interrupted: this.interrupted,
      backgroundMs: this.backgroundMs,
    };
  }
}
