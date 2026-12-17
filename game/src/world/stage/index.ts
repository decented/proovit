/**
 * Assembles the chore stage: pure model + pure routes + Three.js renderer.
 *
 * The model decides what is legal, the renderer reflects what was accepted,
 * and the routes translate raw input into the intents both of them speak. This
 * file is the only place the three meet.
 */

import { feel } from '@tuning/index'
import { StageModel } from './stageModel'
import { StageRenderer } from './stageRenderer'
import type { StageRendererDeps } from './stageRenderer'
import { createPointerRoute } from './routes'
import type { Route, PointerEventIn } from './routes'
import type {
  ChoreStage,
  StageAffordanceProfile,
  StageEventName,
  StageEventPayload,
  StageIntent,
  StageLayout,
  StageOutcome,
  StagePayoff,
  StageSnapshot,
} from './types'

export type ChoreStageDeps = StageRendererDeps

class Stage implements ChoreStage {
  private model: StageModel | null = null
  private route: Route<PointerEventIn> | null = null
  private readonly renderer: StageRenderer
  private layout: StageLayout | null = null
  private readonly listeners = new Map<StageEventName, Set<(p: StageEventPayload) => void>>()
  private msSinceChange = 0
  pointerVia: 'drag' | 'tapToPlace' = 'drag'
  private stableFired = true

  constructor(private readonly deps: ChoreStageDeps) {
    this.renderer = new StageRenderer(deps)
  }

  setLayout(layout: StageLayout, restored?: Pick<StageSnapshot, 'contents' | 'latched'>): void {
    this.layout = layout
    this.model = new StageModel(layout)
    // Rebuild the physical state silently. Replaying these as player actions
    // would change the learner model and give credit for a reload or an undo.
    if (restored) {
      for (const [containerId, items] of Object.entries(restored.contents)) {
        for (const unitId of items) {
          if (this.model.apply({kind:'grab', unitId}).accepted) {
            const drop = this.model.apply({kind:'drop', unitId, targetId:containerId})
            if (!drop.accepted) this.model.apply({kind:'cancelGrab', unitId})
          }
        }
      }
      for (const containerId of restored.latched) this.model.apply({kind:'latch', containerId})
    }
    this.renderer.setLayout(layout)
    this.renderer.sync(this.model.snapshot(), false)
    this.route = createPointerRoute({
      sourceId: layout.sourceId,
      leverId: layout.leverId,
      containerIds: layout.containers.map((c) => c.id),
      hitTest: (x, y, targetsOnly) => {
        const hit = this.renderer.hitTest(x, y, targetsOnly)
        // Tapping the source with empty hands takes one out of it. A basket is
        // a heap, not a row of individually addressable objects — asking a
        // child to hit one particular scoop among fifteen overlapping ones is
        // a motor test, not a maths one.
        if (!targetsOnly && hit === layout.sourceId) {
          const top = this.model?.snapshot().source.at(-1)
          if (top !== undefined) return top
        }
        return hit
      },
    })
  }

  get inspection() { return this.renderer }

  setAffordances(profile: StageAffordanceProfile): void {
    this.renderer.setAffordances(profile)
  }

  apply(intent: StageIntent, via: 'pointer' | 'external' = 'external'): StageOutcome {
    if (!this.model) return { accepted: false, reason: 'unknown-unit' }
    const outcome = this.model.apply(intent)
    const snapshot = this.model.snapshot()

    if (!outcome.accepted) {
      if (intent.kind === 'drop') this.renderer.onRejected(intent.unitId)
      this.emit('rejected', { intent, outcome, snapshot, via })
      return outcome
    }

    this.msSinceChange = 0
    this.stableFired = false

    switch (intent.kind) {
      case 'grab':
        this.renderer.onGrabbed(intent.unitId)
        break
      case 'drop':
        this.renderer.onPlaced(intent.unitId)
        this.renderer.sync(snapshot)
        this.emit('placed', { intent, outcome, snapshot, via })
        break
      case 'cancelGrab':
        this.renderer.onPlaced(intent.unitId)
        this.renderer.sync(snapshot)
        break
      case 'latch':
        this.renderer.sync(snapshot)
        this.renderer.onLatched()
        this.emit('latched', { intent, outcome, snapshot, via })
        break
      case 'unlatch':
        this.renderer.sync(snapshot)
        this.emit('unlatched', { intent, outcome, snapshot, via })
        break
      case 'pullLever':
        this.renderer.onLever()
        this.emit('lever', { intent, outcome, snapshot, via })
        break
    }
    return outcome
  }

  /** Raw pointer input from the world's canvas, routed through the shared adapter. */
  handlePointer(e: PointerEventIn): void {
    if (!this.route) return
    // While the room is playing its finish, a press is "skip": the pieces being
    // eaten are not the child's to pick up any more.
    if (this.renderer.payoffActive) {
      if (e.type === 'down') this.renderer.skipOutcome()
      return
    }
    const intents = this.route.handle(e)
    this.pointerVia = this.route.lastVia?.() ?? 'drag'
    for (const intent of intents) this.apply(intent, 'pointer')
    if (e.type === 'move') this.renderer.dragTo(e.x, e.y)
  }

  tick(dtSeconds: number): void {
    this.renderer.tick(dtSeconds)
    if (this.stableFired || !this.model) return
    this.msSinceChange += dtSeconds * 1000
    if (this.msSinceChange >= feel.interaction.stableStateMs) {
      this.stableFired = true
      this.emit('stable', { snapshot: this.model.snapshot() })
    }
  }

  on(event: StageEventName, fn: (p: StageEventPayload) => void): () => void {
    let set = this.listeners.get(event)
    if (!set) {
      set = new Set()
      this.listeners.set(event, set)
    }
    set.add(fn)
    return () => set!.delete(fn)
  }

  private emit(event: StageEventName, payload: StageEventPayload): void {
    for (const fn of this.listeners.get(event) ?? []) fn(payload)
  }

  isAnimating(): boolean {
    return this.renderer.isAnimating()
  }

  /** Rebuild for a new screen shape — a tablet turned on its side. */
  relayout(): void {
    if (!this.layout || !this.model || !this.renderer.needsRelayout()) return
    this.renderer.setLayout(this.layout)
    this.renderer.sync(this.model.snapshot(), false)
  }

  snapshot(): StageSnapshot {
    return this.model?.snapshot() ?? { contents: {}, source: [], latched: [], grabbed: null }
  }

  focusOrder(): readonly string[] {
    if (!this.layout) return []
    return [
      ...this.layout.units.map((u) => u.id),
      this.layout.sourceId,
      ...this.layout.containers.map((c) => c.id),
      this.layout.leverId,
    ]
  }

  rectOf(id: string): { x: number; y: number; w: number; h: number } | null {
    return this.renderer.rectOf(id)
  }

  setReducedMotion(on: boolean): void {
    this.renderer.setReducedMotion(on)
  }

  playOutcome(spec: StagePayoff): Promise<void> {
    return this.renderer.playOutcome(spec)
  }

  skipOutcome(): void {
    this.renderer.skipOutcome()
  }

  destroy(): void {
    this.listeners.clear()
    this.renderer.destroy()
    this.model = null
    this.route = null
  }
}

export type LiveChoreStage = ChoreStage & {
  handlePointer(e: PointerEventIn): void
  tick(dtSeconds: number): void
  relayout(): void
}

export function createChoreStage(deps: ChoreStageDeps): LiveChoreStage {
  return new Stage(deps)
}
