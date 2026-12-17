/**
 * Physical mucking scene state, headless. The
 * Three.js wrapper (muckScene.ts) renders this state and never owns any:
 * shovel-first gating, which piles are gone, and the child-interaction
 * events. View-driven changes (demonstrations, resume restores, undo) go
 * through markGone/restore, which never fire events — events mean "the
 * child did this", nothing else.
 */

export interface MuckSceneEvents {
  onShovelTaken?(): void
  onPileScooped?(index: number): void
}

export class MuckSceneLogic {
  private held: boolean
  private readonly goneSet = new Set<number>()
  ended = false

  constructor(
    readonly count: number,
    private readonly events: MuckSceneEvents,
    requireShovel = true,
  ) {
    this.held = !requireShovel
  }

  shovelHeld(): boolean {
    return this.held
  }

  gone(): readonly number[] {
    return [...this.goneSet].sort((a, b) => a - b)
  }

  remaining(): number {
    return this.count - this.goneSet.size
  }

  /** Child interaction: pick the shovel up. True when the world should react. */
  interactShovel(): boolean {
    if (this.ended || this.held) return false
    this.held = true
    this.events.onShovelTaken?.()
    return true
  }

  /** Child interaction: scoop pile `i`. True when the world should react. */
  interactPile(i: number): boolean {
    if (this.ended || !this.held) return false
    if (!this.markGone(i)) return false
    this.events.onPileScooped?.(i)
    return true
  }

  /** Quiet, view-driven: pile `i` leaves the floor (no event). */
  markGone(i: number): boolean {
    if (this.ended || i < 0 || i >= this.count || this.goneSet.has(i)) return false
    this.goneSet.add(i)
    return true
  }

  /** Quiet, view-driven: pile `i` returns to the floor (no event). */
  restore(i: number): boolean {
    if (this.ended || !this.goneSet.has(i)) return false
    this.goneSet.delete(i)
    return true
  }

  end(): void {
    this.ended = true
  }
}
