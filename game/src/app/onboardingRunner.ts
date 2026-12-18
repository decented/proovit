/**
 * Onboarding runner — the loop between the beat machine (core, pure), the
 * world (Pip's walk and orientation) and the bubble (what gets read).
 *
 * `game.ts` is already the single largest file in the app; this module exists
 * so it does not also have to hold the tour's own control flow. The runner
 * owns NO tour state of its own — every read and write goes through
 * `getState`/`setState`, which `game.ts` backs with `save.onboarding` so the
 * tour survives a reload mid-beat exactly where it left off.
 *
 * Two triggers wait on an external event before showing anything ('arrive',
 * 'interact'); a third waits on the day phase ('phase'). The other two show
 * as soon as they become current ('immediate', 'afterBeat'). A generation
 * counter guards the async gap in `world.guideLeadTo` — skipping or
 * restarting mid-walk must not let a superseded walk present a beat that is
 * no longer current (style guide §3.6: refusal is always fine, and it must
 * stick immediately, not once a stale walk happens to resolve).
 */

import type { DayPhase, OnboardingState, StringKey } from '@core/types';
import { advance, currentBeat, isUnlocked, type Beat, type BeatId } from '@core/session/onboarding';
import type { InteractableId } from '@world/contract';

/** The one line the beats array does not carry — skipping isn't a beat. */
const SKIPPED_LINE: StringKey = 'onboarding.skipped.line1';

/**
 * Spec §4.5: the very first beat presents a real choice — "Show me round" /
 * "I'll look round myself" — not the generic "Go on"/"I can manage". The
 * two mechanisms underneath are unchanged (advance vs. skip); only the
 * FIRST beat's labels differ, so this is applied positionally (`beats[0]`)
 * rather than by adding a field to every beat.
 */
const FIRST_BEAT_NEXT_KEY: StringKey = 'onboarding.action.showMeRound';
const FIRST_BEAT_SKIP_KEY: StringKey = 'onboarding.action.lookMyself';

export interface OnboardingRunnerWorld {
  setGuideVisible(visible: boolean): void;
  guideLeadTo(target: InteractableId): Promise<boolean>;
  guideGoHome(): Promise<boolean>;
  guideFaceKeeper(): void;
}

export interface OnboardingRunnerBubble {
  show(
    lines: readonly StringKey[],
    opts: { onDone: () => void; hideSkip?: boolean; nextKey?: StringKey; skipKey?: StringKey },
  ): void;
  hide(): void;
}

export interface OnboardingRunnerDeps {
  beats: readonly Beat[];
  world: OnboardingRunnerWorld;
  bubble: OnboardingRunnerBubble;
  getState(): OnboardingState;
  setState(next: OnboardingState): void;
  /**
   * The keeper's CURRENT proximity target, same value `game.ts`'s own
   * `currentInteractable` holds — read once, synchronously, right after
   * `guideLeadTo` resolves (see `present`'s 'arrive'/'interact' case). Exists
   * because `world.events.onProximity` is edge-triggered: it fires once, on
   * the transition into range, not on every frame the keeper spends there.
   * If the child reached the anchor before Pip's walk resolved, that edge
   * already fired while `readyBeatId` was still null (too early to act on),
   * and no later proximity event will ever come to retrigger it — the tour
   * would otherwise dead-end waiting for an arrival that already happened.
   */
  getProximity(): InteractableId | null;
}

export interface OnboardingRunnerApi {
  start(): void;
  skip(): void;
  onArrive(target: InteractableId): void;
  onInteract(target: InteractableId): void;
  onPhase(phase: DayPhase): void;
  choresUnlocked(): boolean;
  /** True while a beat is actually being presented (not before start, not skipped/complete). */
  isRunning(): boolean;
  restart(): void;
  destroy(): void;
}

export function createOnboardingRunner(deps: OnboardingRunnerDeps): OnboardingRunnerApi {
  const { beats } = deps;

  // Bumped on every start()/skip()/restart() — an "epoch" id. A guideLeadTo
  // promise that resolves after its epoch has moved on is a superseded walk
  // and must not present anything.
  let generation = 0;
  let destroyed = false;
  // Set once world.guideLeadTo resolves true for the CURRENT beat: onArrive/
  // onInteract before that point are premature (Pip hasn't arrived yet).
  let readyBeatId: BeatId | null = null;

  const state = (): OnboardingState => deps.getState();
  const setState = (next: OnboardingState): void => deps.setState(next);

  function displayBeat(beat: Beat, gen: number): void {
    const isFirstBeat = beats[0] === beat;
    deps.bubble.show(beat.lines, {
      onDone: () => {
        if (destroyed || gen !== generation) return;
        setState(advance(state(), { kind: 'beatComplete', beatId: beat.id }, beats));
        deps.bubble.hide();
        present(gen);
      },
      ...(isFirstBeat ? { nextKey: FIRST_BEAT_NEXT_KEY, skipKey: FIRST_BEAT_SKIP_KEY } : {}),
    });
  }

  function present(gen: number): void {
    if (destroyed || gen !== generation) return;
    readyBeatId = null;
    const st = state();
    if (st.status === 'complete') {
      // The handover beat (last in the array) already showed its own lines
      // on the way here — reaching 'complete' just means Pip stands down.
      void deps.world.guideGoHome();
      return;
    }
    const beat = currentBeat(st, beats);
    if (!beat) return;
    switch (beat.trigger) {
      case 'immediate':
      case 'afterBeat':
        deps.world.guideFaceKeeper();
        displayBeat(beat, gen);
        return;
      case 'arrive':
      case 'interact': {
        const anchor = beat.anchor as InteractableId | undefined;
        if (!anchor) {
          // No anchor to walk to — nothing to wait on, so show it directly.
          displayBeat(beat, gen);
          return;
        }
        void deps.world.guideLeadTo(anchor).then((arrived) => {
          if (destroyed || gen !== generation) return;
          if (!arrived) return; // superseded — a newer epoch is already current
          readyBeatId = beat.id;
          // The child may already have been standing at the anchor before
          // Pip's walk resolved — onProximity already fired that edge, too
          // early to act on it, and will not fire again. Only 'arrive' beats
          // present on presence alone; 'interact' beats still wait for a real
          // interact event even when the keeper happens to already be there.
          if (beat.trigger === 'arrive' && deps.getProximity() === anchor) {
            displayBeat(beat, gen);
          }
        });
        return;
      }
      case 'phase':
        // The keeper has finished at the barn. Release its priority while
        // Pip waits for the gate to open.
        deps.world.guideFaceKeeper();
        return; // shown by onPhase when the day reaches it
      default:
        return;
    }
  }

  return {
    start() {
      generation += 1;
      deps.world.setGuideVisible(true);
      setState(advance(state(), { kind: 'start' }, beats));
      present(generation);
    },

    skip() {
      generation += 1;
      setState(advance(state(), { kind: 'skip' }, beats));
      readyBeatId = null;
      deps.bubble.hide();
      deps.bubble.show([SKIPPED_LINE], {
        onDone: () => deps.bubble.hide(),
        hideSkip: true,
      });
      void deps.world.guideGoHome();
    },

    onArrive(target) {
      if (destroyed) return;
      const beat = currentBeat(state(), beats);
      if (!beat || beat.trigger !== 'arrive' || beat.anchor !== target) return;
      if (readyBeatId !== beat.id) return; // Pip hasn't arrived yet
      displayBeat(beat, generation);
    },

    onInteract(target) {
      if (destroyed) return;
      const beat = currentBeat(state(), beats);
      if (!beat || beat.trigger !== 'interact' || beat.anchor !== target) return;
      if (readyBeatId !== beat.id) return; // Pip hasn't arrived yet
      displayBeat(beat, generation);
    },

    onPhase(phase) {
      if (destroyed) return;
      const beat = currentBeat(state(), beats);
      if (!beat || beat.trigger !== 'phase' || beat.phase !== phase) return;
      displayBeat(beat, generation);
    },

    choresUnlocked() {
      return isUnlocked(state(), beats, 'chores');
    },

    isRunning() {
      return state().status === 'running';
    },

    restart() {
      generation += 1;
      setState(advance(state(), { kind: 'restart' }, beats));
      deps.bubble.hide();
      present(generation);
    },

    destroy() {
      destroyed = true;
      generation += 1;
    },
  };
}
