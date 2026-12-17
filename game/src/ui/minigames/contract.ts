/**
 * The common minigame interface — task in → evidence out
 * (docs/briefs/digital-manipulatives-and-transfer.md).
 *
 * Minigames are DOM overlays over the blurred 3D world. Each has a pure,
 * headless MODEL (in src/core or importable without DOM) and a DOM VIEW here.
 * Minigames never compute mastery, never choose difficulty, never talk to
 * persistence — they execute a ValidatedTaskInstance and report an
 * ActivityResult through the callbacks. Registering a new minigame is one
 * registry entry; no engine change.
 */

import type {
  ActivityResult,
  CurrencyDef,
  ManipulativeErrorCode,
  ScaffoldProfile,
  StringKey,
  ValidatedTaskInstance,
} from '@core/types';
import type { AudioPromptService, SoundCues } from '@core/ports';
import type { ChoreStage } from '@world/stage/types';
import type { GridStage } from '@world/stage/gridStage';
import type { MuckSceneApi } from '@world/muckScene';

/**
 * Farm-scene access for `usesFarm` modules (physical mucking): the live farm is the scene — the orchestrator binds the
 * chore's habitat and seed, the view says how many piles and listens.
 * The view still owns the model; the world owns nothing but props.
 */
export interface FarmMuckAccess {
  begin(opts: {
    count: number;
    events?: { onShovelTaken?(): void; onPileScooped?(index: number): void };
  }): MuckSceneApi | null;
}

export interface MinigameHost {
  /** Value-box input and working share the currency used to show visitor contributions. */
  answerCurrency?: CurrencyDef;
  answerProgress?: import('@core/types').ResumePoint['answerProgress'];
  hideHintOffers?: boolean;
  suppressHintOffers?(): void;
  /**
   * Container the view mounts into. For overlay modules this sits above the
   * blurred world; for stage modules it is screen-edge chrome over a live one.
   */
  root: HTMLElement;
  /**
   * The in-world stage. Present only for modules that declare `usesStage`;
   * overlay modules never receive one.
   */
  stage?: ChoreStage;
  /** Grid room — present only for modules that declare `usesGrid`. */
  grid?: GridStage;
  /**
   * The live farm as the scene — present only when a `usesFarm` module
   * mounts under a chore with a habitat. Absent (non-chore mount), the view
   * falls back to its own painted scene.
   */
  farm?: FarmMuckAccess;
  audio: AudioPromptService;
  cues: SoundCues;
  /** Resolve a string-catalogue key with slot values. */
  t(key: StringKey, slots?: Record<string, string | number>): string;
  reducedMotion: boolean;
  tapToPlace: boolean;
  /**
   * The music switch (N-84): the same on/off as the HUD's music button,
   * shown by the shell beside "Say it again". With it the chore mood plays
   * under the game; without it the music stays faded out (N-37).
   */
  music?: MinigameMusicSwitch;
}

export interface MinigameMusicSwitch {
  /** The music is switched off. */
  muted(): boolean;
  /** Flip it (the volume sliders are never touched). */
  toggle(): void;
}

/**
 * What a room does once its job is finished: a short scene played in the room.
 * Optional on every view; the evidence, the result and the return to the farm
 * never wait on it (see `attachCommitFlow`).
 */
export interface MinigamePayoff {
  /** Begin the scene. Resolves when it is over, skipped or cancelled; never rejects. */
  play(): Promise<void>;
  /** Jump to its end state at once. */
  skip(): void;
}

export interface MinigameCallbacks {
  /** A player action may have changed the working state. */
  onProgress?(): void;
  onRetryHelp?(): void;
  /** Exactly once, when the child commits a final answer state. */
  onCommit(result: ActivityResult): void;
  /** Interaction-level error classified by the model (feedback subsystem responds). */
  onErrorClassified(code: ManipulativeErrorCode, semanticState: unknown): void;
  /** Child pressed the hint control (feedback subsystem owns ladder + wording). */
  onHintRequested(requested?: boolean): void;
  /** Child exited without committing (silent save; no penalty). */
  onExit(serialized: unknown): void;
  /**
   * Child pressed "Not today" (G-13): the task is put down for good — no
   * resume point — and the put-down IS the result (completionState
   * 'declined', never scored). Distinct from onExit, which is a pause.
   */
  onDecline(result: ActivityResult): void;
}

export interface MinigameFeedbackHooks {
  /** Stage-2 attention cue. */
  highlight(targetIds: readonly string[]): void;
  /** Stages 1/3/4 — speak + show a feedback string. */
  prompt(key: StringKey, slots?: Record<string, string | number>): void;
  /** Stage 5 — demonstrate one step, then return control. */
  demonstrateStep(): Promise<void>;
  /** Stage 6 — demonstrate all but the final step, child completes it. */
  demonstrateAll(): Promise<void>;
  setScaffolds(profile: ScaffoldProfile): void;
  /** Slip handling — silently restore pre-error state. */
  restoreState(): void;
}

export interface MinigameHandle {
  feedback: MinigameFeedbackHooks;
  pause(): void;
  resume(): void;
  destroy(): void;
  serialize(): unknown; // mid-day quit/resume
}

export interface MinigameModule {
  id: string;
  /**
   * True for in-world modules. `mountMinigame` reads this to decide whether to
   * blur the world, hide the HUD, and size the DOM host as a full-screen panel.
   */
  usesStage?: boolean;
  /** True for in-world modules that build an array rather than fill containers. */
  usesGrid?: boolean;
  /**
   * True for modules that can play in the live farm itself (no room, no
   * blur — the pen is the tray). The orchestrator only honours it for tap
   * families mounted under a chore; everything else falls back to overlay.
   */
  usesFarm?: boolean;
  mount(
    task: ValidatedTaskInstance,
    host: MinigameHost,
    cb: MinigameCallbacks,
    resumeState?: unknown,
  ): MinigameHandle;
}

/** Data-driven registry — adding a minigame is adding an entry. */
export type MinigameRegistry = ReadonlyMap<string, MinigameModule>;
