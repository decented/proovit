/**
 * Chore-stage vocabulary.
 *
 * This module — and everything under `src/world/stage/` — must never reference
 * a mathematical concept. No group size, no correctness, no task, no learner
 * model. The stage knows units, containers with a capacity, latches and a
 * lever. The maths lives in the minigame model, which drives the stage through
 * these types.
 *
 * If a mathematical concept appears here, the boundary is wrong.
 */

export interface StageUnitSpec {
  id: string;
  kind: string;
}

export interface StageContainerSpec {
  id: string;
  capacity: number;
}

/**
 * How the room dresses itself. The maths is identical across these — what
 * changes is what the child is holding and what they are filling, which is
 * what makes a chore feel like that chore rather than a reskin.
 */
export type StagePropStyle =
  | 'crates' // wooden crates on a bench, packed to a capacity
  | 'bowls' // open bowls in front of animals, shared out with no capacity
  | 'trays' // egg trays with moulded rows
  | 'buckets'; // open pails, packed to a capacity — the water chore's grouping

/** The world action that commits. Never a submit button. */
export type StageCommitStyle = 'lever' | 'bell';

export interface StageLayout {
  sourceId: string;
  leverId: string;
  units: readonly StageUnitSpec[];
  containers: readonly StageContainerSpec[];
  propStyle?: StagePropStyle;
  /** The vessel the child draws units from ('basket' | 'barrow' | 'bin' |
   *  'barrel') — a prop kind, chosen by the minigame from its fiction. */
  sourceStyle?: string;
  commitStyle?: StageCommitStyle;
  /** Names shown under each container, e.g. the animal it belongs to. */
  containerLabels?: readonly string[];
}

export type StageIntent =
  | { kind: 'grab'; unitId: string }
  | { kind: 'drop'; unitId: string; targetId: string }
  | { kind: 'cancelGrab'; unitId: string }
  | { kind: 'latch'; containerId: string }
  | { kind: 'unlatch'; containerId: string }
  | { kind: 'pullLever' };

export type StageRejectReason =
  | 'unknown-unit'
  | 'unknown-target'
  | 'container-full'
  | 'container-latched'
  | 'not-full'
  | 'not-latched'
  | 'already-grabbed'
  | 'not-grabbed';

export interface StageOutcome {
  accepted: boolean;
  reason?: StageRejectReason;
}

export interface StageSnapshot {
  /** containerId → unit ids, in placement order. */
  contents: Record<string, readonly string[]>;
  source: readonly string[];
  latched: readonly string[];
  grabbed: string | null;
}

/**
 * How much the container tells the child. Driven by `ScaffoldProfile` through
 * `affordancesFor()` — a crate moulded with exactly N depressions announces
 * the group size, so no capacity cue may bypass that mapping.
 */
export interface StageAffordanceProfile {
  capacityCue: 'slots' | 'walls' | 'none';
  snap: 'hard' | 'soft' | 'free';
  showFillCount: boolean;
}

export type StageEventName = 'placed' | 'rejected' | 'latched' | 'unlatched' | 'lever' | 'stable';

export interface StageEventPayload {
  intent?: StageIntent;
  outcome?: StageOutcome;
  snapshot: StageSnapshot;
  /**
   * Which route produced this. 'pointer' means the stage's own drag handling;
   * 'external' means something else applied the intent — the focus proxies, or
   * a worked-solution demonstration — and reports its own route.
   */
  via?: 'pointer' | 'external';
}

/**
 * A finish the room can play once its work is done. Described in actors,
 * containers and units only: the stage never learns why the view asks for one.
 * Sound ids are the view's to choose and are passed through untouched.
 */
export type StagePayoff =
  /** One animal per container comes over, eats (or drinks, or settles on a nest), and finishes happy. */
  | { kind: 'visit'; modelId: string; mode?: 'eat' | 'drink' | 'nest'; voice?: string; chew?: string }
  /** The containers' units shrink away and a fluffed bed takes their place. */
  | { kind: 'bedding'; sound?: string }
  /** These containers get their lids, gather on a cart and roll off. */
  | { kind: 'cart'; loadIds: readonly string[]; lidSound?: string; rollSound?: string };

export interface CloseUpTarget {
  id: string;
  kind: string;
  number?: number;
  name?: string;
}

export interface StageInspection {
  setWorkInsets(top: number, bottom: number): void;
  closeUpTargets(): CloseUpTarget[];
  lookCloser(id: string | null): void;
}

export interface ChoreStage {
  inspection?: StageInspection;
  setLayout(layout: StageLayout, restored?: Pick<StageSnapshot, 'contents' | 'latched'>): void;
  setAffordances(profile: StageAffordanceProfile): void;
  apply(intent: StageIntent, via?: 'pointer' | 'external'): StageOutcome;
  on(event: StageEventName, fn: (p: StageEventPayload) => void): () => void;
  snapshot(): StageSnapshot;
  /** Ids in tab order, for the focus-proxy layer. */
  focusOrder(): readonly string[];
  /** Screen-space rect of an object, for positioning its focus proxy. */
  rectOf(id: string): { x: number; y: number; w: number; h: number } | null;
  /** True while objects are still moving; focus proxies track them per frame. */
  isAnimating(): boolean;
  /** How the last pointer gesture was made — evidence only. */
  readonly pointerVia?: 'drag' | 'tapToPlace';
  setReducedMotion(on: boolean): void;
  /**
   * Play a finish in the room. Resolves when it is over, skipped, cancelled or
   * could not be built; it never rejects. Optional so simple stages and test
   * doubles need not provide one.
   */
  playOutcome?(spec: StagePayoff): Promise<void>;
  /** Jump a playing finish to its end state at once. */
  skipOutcome?(): void;
  destroy(): void;
}
