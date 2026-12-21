import type { AudioPromptService } from '@core/ports';
import type { AccessibilityPreferences, StringKey } from '@core/types';

/** Each world supplies its own scenes and manipulatives. The shared host owns
 * the question, answer entry, hints, evidence, persistence and navigation. */
export type Relation = 'missing-part' | 'equal-groups' | 'equal-sharing' | 'grouping' |
  'count' | 'addition' | 'subtraction';
export type WorldId = 'starbase' | 'dragon-academy' | 'railway-island' | 'dinosaur-expedition' | 'monster-hotel' | 'robot-factory';

export interface Mission {
  /** Different stories that reuse an action share this id. */
  actions?: Partial<Record<Relation, string>>;
  id: string;
  nameKey: StringKey;
  summaryKey: StringKey;
  successKey: StringKey;
  iconId?: string;
  itemKind: string;
  containerKind?: string;
  /** Each prompt names only known quantities. */
  prompts: Partial<Record<Relation, StringKey>>;
  hints?: Partial<Record<Relation, StringKey>>;
}

export interface AdventureProgress {
  /** Number of finished missions in this world, including repeats. */
  completed: number;
  /** Completions by mission id, so the scene can reflect actual decisions. */
  visits: Readonly<Record<string, number>>;
  lastMission?: string;
  /** World-owned route and load state, committed with the activity. */
  network?: Readonly<Record<string, number>>;
}

export interface SceneContext {
  progress: AdventureProgress;
  prefs: AccessibilityPreferences;
  audio: AudioPromptService;
  /** A hotspot can offer the same action as the host's accessible list. */
  open(missionId: string): void;
}

export type PlacementMode = 'tapToPlace' | 'drag' | 'keyboard' | 'undo';
export interface BenchContext extends Omit<SceneContext, 'open'> {
  mission: Mission;
  relation: Relation;
  values: Record<string, number>;
  saved: readonly number[] | undefined;
  change(next: readonly number[], mode?: PlacementMode): void;
  answer(value: number | null): void;
}

export interface Workbench {
  el: HTMLElement;
  /** Resolve the physical task after either answer route succeeds. */
  solve(): void;
  destroy(): void;
}

export interface Adventure {
  id: WorldId;
  /** A contextual job has its own checkpoint alongside the ordinary mission. */
  orderId?: string;
  nameKey: StringKey;
  introKey: StringKey;
  colour: string;
  background: string;
  missions: readonly Mission[];
  postcard(completed?: number, motion?: boolean, visits?: Readonly<Record<string, number>>): string;
  scene(ctx: SceneContext): HTMLElement;
  bench(ctx: BenchContext): Workbench;
  /** Pure transition over the old save, including the last physical move. */
  advance?(ctx: Pick<BenchContext, 'progress' | 'mission' | 'relation' | 'values' | 'saved'> & { physical?: boolean }): Readonly<Record<string, number>>;
}
