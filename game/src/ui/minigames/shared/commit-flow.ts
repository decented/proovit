import { feel } from '@tuning/index';
import type { StringKey } from '@core/types';
import type { MinigameHost, MinigamePayoff } from '../contract';
import type { CommitClassification } from '../models/model-types';
import type { MinigameShell, ShellCommitExtras } from './overlay-shell';
import type { BridgeSpec } from './equation-bridge';
import { revealRepresentation, runEquationBridge } from './equation-bridge';
import { mgButton } from './icon-label';
import { playOutDelayMs } from './play-out';

export interface CommitFlowOptions {
  shell: MinigameShell;
  /** Finish the scene after the player states a correct answer. */
  complete(): Iterable<void>;
  /** A counted movement needs one full beat per step, even on long tracks. */
  stepIntervalMs?: number;
  finishAfterManual?(): boolean;
  classify(): CommitClassification;
  /** First incorrect commit: overlay/caption per scaffolds. State stands. */
  onIncorrectFirst(cls: CommitClassification): void;
  /**
   * The commitment happened but the arrangement is not finishable yet.
   *
   * Overlay minigames disable their commit button, so this never fires for
   * them. An in-world chore cannot do that — a lever that only worked on a
   * correct arrangement would announce the answer — so the commitment is
   * always available and the world has to answer for it. Without this the pull
   * would be silently swallowed and the child would get no response at all.
   */
  onIncomplete?(cls: CommitClassification): void;
  /** Bridge spec + scene group elements for a correct commit. */
  bridge(cls: CommitClassification): {
    spec: BridgeSpec;
    sceneGroupEls: readonly HTMLElement[];
  } | null;
  host: MinigameHost;
  extras?(): ShellCommitExtras;
  /**
   * The room's own finish, played after a correct commit (after the equation
   * bridge, when there is one). A press anywhere skips it. The result is
   * delivered whether it plays, fails, is skipped or never ends.
   */
  payoff?(): MinigamePayoff | null;
}

export function attachCommitFlow(o: CommitFlowOptions): void {
  const { shell } = o;
  const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

  async function submit(cls: CommitClassification, direct: boolean): Promise<void> {
    shell.recordAttempt(cls);
    if (!cls.correct) {
      const misses = shell.misses + 1;
      for (const code of cls.errorCodes) shell.recordError(code, cls.snapshot);
      if (!direct) {
        if (cls.commitable) o.onIncorrectFirst(cls);
        else o.onIncomplete?.(cls);
      }
      shell.showAnswerFeedback(misses < 2 ? 'minigame.direct.retry' : 'minigame.direct.help', false);
      if (misses >= 2) shell.showRetryStep(direct && typeof cls.producedValue === 'number' ? cls.producedValue : undefined);
      return;
    }
    const extras = o.extras?.();
    shell.beginCommitResolution(cls, extras);
    shell.showAnswerFeedback('minigame.direct.correct', true);
    if (direct || o.finishAfterManual?.()) {
      const steps = o.complete()[Symbol.iterator]();
      // One piece per step, always, in the order the view yields them. The
      // pause eases from calm to quick, so a long fill builds up piece by
      // piece; counted sequences keep their own steady beat.
      const reduced = o.host.reducedMotion;
      let step = 0;
      while (shell.active && !steps.next().done) {
        await wait(o.stepIntervalMs ?? (reduced ? feel.minigamesExt.playOut.floorMs : playOutDelayMs(step)));
        step++;
      }
    }
    if (!shell.active) return;
    await wait(feel.minigamesExt.completionHoldMs);
    if (!shell.active) return;
    const bridge = o.bridge(cls);
    if (bridge && ['M0', 'M1', 'R0'].includes(shell.stage)) {
      await runEquationBridge({
        host: o.host, layer: shell.bridgeLayer, scene: shell.scene,
        sceneGroupEls: bridge.sceneGroupEls, spec: bridge.spec, withEquation: true,
      });
      await wait(1000);
    }
    if (o.payoff && shell.active) await playPayoff();
    shell.finalize(cls, extras);
  }

  /**
   * Play the room's finish, and never let it hold the job up: a press anywhere
   * (or a key) skips it, a wall-clock cap ends it, and anything that throws is
   * dropped. Whatever happens here, the caller finalizes next.
   */
  async function playPayoff(): Promise<void> {
    let handle: MinigamePayoff | null = null;
    const cleanups: Array<() => void> = [];
    try {
      handle = o.payoff?.() ?? null;
      if (!handle) return;
      const payoff = handle;
      // The bridge's cover hides the room; the finish is for the room.
      shell.bridgeLayer.classList.remove('mg-bridge-layer--active');
      shell.scene.classList.remove('mg-dim');
      const skipped = new Promise<void>(resolve => {
        const skip = (): void => { try { payoff.skip(); } catch { /* the job goes on */ } resolve(); };
        window.addEventListener('pointerdown', skip, true);
        window.addEventListener('keydown', skip, true);
        cleanups.push(() => {
          window.removeEventListener('pointerdown', skip, true);
          window.removeEventListener('keydown', skip, true);
        });
      });
      let timer: ReturnType<typeof setTimeout> | undefined;
      const capped = new Promise<void>(resolve => { timer = setTimeout(resolve, feel.payoff.capMs); });
      cleanups.push(() => clearTimeout(timer));
      await Promise.race([Promise.resolve().then(() => payoff.play()).catch(() => undefined), skipped, capped]);
    } catch {
      /* a faulty finish is simply not shown */
    } finally {
      for (const fn of cleanups) fn();
      try { handle?.skip(); } catch { /* nothing left to do */ }
    }
  }
  shell.onCommit(() => { void submit(o.classify(), false); });
  shell.onDirectAnswer(value => {
    const correct = value === shell.expectedAnswer;
    void submit({
      commitable: true, correct, producedValue: value, snapshot: { answer: value },
      errorCodes: correct ? [] : ['TOTAL_MISMATCH'],
    }, true);
  });
}

/**
 * S0 only: the equation is the prompt; a "show me" control reveals the
 * dot/box representation. Every reveal is representationReveal evidence.
 */
export function attachShowMe(
  shell: MinigameShell,
  host: MinigameHost,
  makeSpec: () => BridgeSpec,
  container: HTMLElement,
): void {
  if (shell.stage !== 'S0') return;
  const key: StringKey = 'minigame.bridge.showMe';
  const btn = mgButton(host, key, {
    quiet: true,
    onPress: () => {
      shell.addRepresentationReveal();
      revealRepresentation(host, shell.bridgeLayer, makeSpec());
    },
  });
  container.appendChild(btn);
}
