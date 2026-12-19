/**
 * World-layer contract — the seam between the Three.js world and the shell.
 * The world renders state and reports interactions; it owns no game state.
 * (The world layer implements it; the shell consumes it.)
 */

import type { DayPhase } from '@core/types';

export interface Vec2 {
  x: number;
  y: number;
}

export type InteractableId =
  | `animal:${string}` // animal instance id
  | `habitat:${string}` // pen/run/coop id (gate)
  | 'barn'
  | 'office'
  | 'guinea-bench'
  | 'rabbit-bench'
  | 'path-litter'
  | `scrap:${import('@core/session/paths').ScrapId}`
  | `visitor:${string}`
  | 'egg-counter'
  | 'picnic'
  | 'garden'
  | 'lunch'
  | 'valuebox'
  // Contract addition (see docs/decisions.md): the entrance gate is worked by
  // the keeper — opened and closed to admit visitors — so it needs its own
  // anchor rather than sharing the value box's on the post beside it.
  | 'gate'
  // Contract addition (see docs/decisions.md): the farm hand — walk up to
  // her and ask, exactly like any other interactable.
  | 'guide'
  | `decoration:${string}`
  | 'expansion-plot'
  // Contract addition (decisions.md, physical mucking): the leaning shovel
  // and each poo pile are interactables while a muck scene is live, so
  // walk-then-interact, proximity and the contextual button come for free.
  | 'muck-shovel'
  | `muck-pile:${number}`
  // Contract addition (decisions.md N-84): the farm radio, there once the
  // day's jobs are done.
  | 'radio';

export type FrameScene = 'farm' | 'room' | 'visitors';

export interface WorldEvents {
  onRobotSweep(id: import('@core/session/paths').ScrapId): void;
  onVolunteerWater(): void;
  onLitterBinned(id: import('@core/session/paths').ScrapId): void;
  onLitterDrop(id: import('@core/session/paths').ScrapId, site: import('@core/session/paths').DropSite): void;
  onScrapOwnerLeft(): void;
  onStallCollection(): void;
  /** Keeper arrived within interaction range of something (or left: null). */
  onProximity(target: InteractableId | null): void;
  /** Player tapped/clicked the contextual button's target directly. */
  onInteract(target: InteractableId): void;
  /** Direct keeper interaction that contributes to care. */
  onMomentEnjoyed(kind: 'petting'): void;
  onQualityTierChanged(tier: 'high' | 'low'): void;
  /** Opt-in for a single visit from the grown-ups' area. */
  onFrameInterval?(scene: FrameScene, tier: 'high' | 'low', ms: number): void;
}

export interface AnimalView {
  animalId: string;
  speciesId: string;
  name: string;
  /** The player chose this name, so it floats above the animal as a tag. */
  named?: boolean;
  mood: string; // registry mood id → drives idle animation + emote
  /**
   * How far the pen's jobs have lifted a 'mopey'/'perking'/'cheerful' mood,
   * 0 (none done) to 1 (all done), one step per job (N-53). Optional: a view
   * without it reads the mood alone.
   */
  lift?: number;
  fedToday: boolean;
  troughFilled?: boolean;
}

export interface WorldApi {
  mount(host: HTMLElement): void;
  destroy(): void;
  /** Resolved quality policy (G-4): pins the tier and switches the fps
   *  probe; callable before mount so no heavyweight frame ever renders on a
   *  device that has already proved it belongs on the low tier. */
  setQualityPolicy(tier: 'high' | 'low', probing: boolean): void;
  /** Day phase drives lighting, gates, visitor presence. */
  setDayPhase(phase: DayPhase, coopEggsCollected?: boolean): void;
  /** Playtime after the jobs (N-78): the evening over the day's light, 0 day … 1 night. Visitors head home once it is above 0. */
  setEvening(level: number): void;
  setAnimals(animals: readonly AnimalView[]): void;
  setVisitors(count: number, moodLevel: number /* 0..1 */, seed: number, handled?: readonly import('@core/session/paths').ScrapId[]): void;
  setCleanliness(byHabitat: Record<string, number>): void;
  setDecorations(placed: Record<string /* itemId */, string /* worldSlot */>): void;
  setKeeperCostume(costumeId: string | null): void;
  /** Feeding/water/mucking outcome made visible in the world. */
  showChoreOutcome(habitat: string, kind: 'fed' | 'watered' | 'cleaned' | 'eggs' | 'counted'): void;
  /** Blur + dim behind a 2D overlay (minigame/settlement/shop). */
  setOverlayActive(active: boolean): void;
  setReducedMotion(on: boolean): void;
  /** Screen-space anchor for the DOM contextual button (null → hidden). */
  getAnchorFor(target: InteractableId): Vec2 | null;
  /** Keeper walks to the interactable; resolves `true` on arrival, `false`
   *  when the walk was superseded or cancelled before reaching it. */
  walkTo(target: InteractableId): Promise<boolean>;
  events: Partial<WorldEvents>;
  /** Pause/resume the render loop (tab hidden, overlays, lobby). */
  setRunning(running: boolean): void;
}
