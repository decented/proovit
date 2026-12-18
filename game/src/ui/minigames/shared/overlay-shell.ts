/**
 * The shared minigame shell every view mounts into (style guide §6): flat
 * work tray over the blurred world — exit top-left, prompt bar top with
 * IconLabel + replay-audio, hint bottom-left, commit bottom-right (disabled
 * until the state is commitable), undo alongside. The shell owns:
 *
 *  - the single input pipeline (drag + tap-tap + keyboard, interaction.ts),
 *  - private latency capture (render-ready after mount AND narration;
 *    visibilitychange-aware; no visible timers of any kind),
 *  - the inactivity hint OFFER (dismissible chip — paused during drags,
 *    narration and pause; never forced, never visible as time),
 *  - random-search detection (rejections; flags pause acceptance and ask
 *    for a prediction, brief D8),
 *  - scaffold application (ghost slots / snap mode / overlay gating),
 *  - the "never symbol-first" gate: at stages M0/M1 no equation element may
 *    render before commit — `equationAllowedBeforeCommit()` is the single
 *    truth the views and the bridge consult,
 *  - assembling the ActivityResult (exactly one onCommit).
 */

import { attachCloseUp } from './close-up';
import { retryClue, moneyRetryClue } from './retry-clue';
import { createAnswerEntry } from './answer-entry';
import type {
  ActivityResult,
  HintEvent,
  ManipulativeErrorCode,
  RepresentationStage,
  ScaffoldProfile,
  StringKey,
  ValidatedTaskInstance,
} from '@core/types';
import { learning } from '@tuning/index';
import type { MinigameCallbacks, MinigameHost, MinigameMusicSwitch } from '../contract';
import { catalogue } from '@content/strings/index';
import { svgIcon } from '@ui/overlays/dom';
import type { CommitClassification } from '../models/model-types';
import { createRandomSearchDetector } from '../models/random-search';
import { ensureMinigameStyles } from './styles';
import { iconLabel, mgButton } from './icon-label';
import { LatencyRecorder } from './latency';
import { InactivityMonitor } from './inactivity';
import type { InteractionController, PlacementEvent, PlacementVia } from './interaction';
import { createInteraction } from './interaction';
import { createCommitGate } from './commit-gate';

export interface ShellOptions {
  task: ValidatedTaskInstance;
  host: MinigameHost;
  cb: MinigameCallbacks;
  /** Per-game commit label key (e.g. 'minigame.sharing.commit'). */
  /** A slate-only scene can also build a running total in groups of this size. */
  workingGroupSize?: number;
  commitKey: StringKey;
  promptKey: StringKey;
  promptSlots?: Record<string, string | number>;
  /**
   * The fading bridge line (G-15): shown and spoken with the prompt when the
   * view is rendering neutral tokens, saying plainly what they stand for.
   * A view passes it exactly when it renders the neutral rung — tokens and
   * the line arrive together, or not at all.
   */
  bridgeKey?: StringKey;
  bridgeSlots?: Record<string, string | number>;
  /**
   * The direct answer's question, when the view's story asks it in words of
   * its own (the chicks: "How many are still out?"). Without it the question
   * follows the unknown slot ("How many more are needed?").
   */
  questionKey?: StringKey;
  /**
   * Chrome mode for in-world stage minigames: the shell keeps all of its
   * evidence bookkeeping but stops being a full-screen panel. The tray goes
   * transparent and click-through, and the commit button is dropped — a stage
   * chore commits through a world action, not a button.
   */
  chrome?: boolean;
}

/** Default scaffold profile by stage until the orchestrator calls
 *  setScaffolds (the StageEngine owns the real profile — brief D6/D7). */
export function defaultScaffolds(stage: RepresentationStage): ScaffoldProfile {
  switch (stage) {
    case 'M0':
      return {
        ghostSlots: 'full',
        snapMode: 'hard',
        overlay: 'on_commit',
        progressiveAffordance: true,
        goalPrompt: 'text_audio',
        workedActionAvailable: true,
      };
    case 'M1':
      return {
        ghostSlots: 'boundaries',
        snapMode: 'soft',
        overlay: 'on_commit',
        progressiveAffordance: true,
        goalPrompt: 'text_audio',
        workedActionAvailable: false,
      };
    case 'R0':
    case 'R1':
      return {
        ghostSlots: 'off',
        snapMode: 'soft',
        overlay: 'on_commit',
        progressiveAffordance: false,
        goalPrompt: 'text_audio',
        workedActionAvailable: false,
      };
    case 'S0':
    case 'S1':
    default:
      return {
        ghostSlots: 'off',
        snapMode: 'free',
        overlay: 'off',
        progressiveAffordance: false,
        goalPrompt: 'text_audio',
        workedActionAvailable: false,
      };
  }
}

/**
 * View-supplied evidence merged into the ActivityResult at commit. The three
 * embedded-assessment fields come from in-world chores, which have no explicit
 * answer button to mark.
 */
export interface ShellCommitExtras {
  strategyObservations?: readonly string[];
  undoCount?: number;
  firstStableState?: unknown | null;
  commitmentType?: string;
  revisionsBeforeCommit?: number;
}

export interface MinigameShell {
  /** The scene container the view renders into (dims under the bridge). */
  scene: HTMLElement;
  bridgeLayer: HTMLElement;
  tray: HTMLElement;
  interaction: InteractionController;
  readonly scaffolds: ScaffoldProfile;
  readonly stage: RepresentationStage;
  applyScaffolds(p: ScaffoldProfile): void;
  onScaffoldsApplied(fn: (p: ScaffoldProfile) => void): void;

  setCommitEnabled(enabled: boolean): void;
  onCommit(fn: () => void): void;
  onDirectAnswer(fn: (value: number) => void): void;
  readonly expectedAnswer: number;
  readonly misses: number;
  readonly active: boolean;
  showAnswerFeedback(key: StringKey, correct: boolean): void;
  showRetryStep(submitted?: number): void;
  /**
   * Fire the commit handler from a world action instead of a button, through
   * the same double-tap gate. Chrome-mode minigames use this for their natural
   * commitment; it is always available, so an unready arrangement classifies as
   * INCOMPLETE rather than being blocked by a disabled control.
   */
  requestCommit(): void;
  onUndo(fn: () => void): void;
  setSerializer(fn: () => unknown): void;
  onPlacement(fn: (e: PlacementEvent) => void): void;
  onTargetActivate(fn: (targetId: string, via: PlacementVia) => void): void;

  /** Rejected placement — feeds random-search detection. */
  recordRejection(): void;
  /** Motor-snap accommodation — logged, emitted, never a maths error. */
  recordMotorAssist(semanticState: unknown): void;
  recordError(code: ManipulativeErrorCode, semanticState: unknown): void;
  recordHintEvent(requested: boolean, kind: string): void;
  noteUndo(): void;
  noteInstructionReplay(): void;
  addRepresentationReveal(): void;
  setWorkedSolutionShown(): void;
  markActivity(): void;

  /** Gentle caption chip + speech (feedback hook `prompt`). */
  promptCaption(key: StringKey, slots?: Record<string, string | number>): void;
  highlight(targetIds: readonly string[]): void;
  speak(key: StringKey, slots?: Record<string, string | number>): Promise<void>;

  /** The never-symbol-first gate (brief D2, enforced here). */
  equationAllowedBeforeCommit(): boolean;
  readonly randomSearchFlagged: boolean;

  recordAttempt(cls: CommitClassification): void;
  /**
   * A correct commit has been classified but finalize is deferred (equation
   * bridge in flight): commit/undo go inert for the duration, and an exit
   * request during the bridge delivers the committed result via finalize —
   * a correct answer is never dropped and onCommit still fires exactly once.
   */
  beginCommitResolution(
    cls: CommitClassification,
    extras?: ShellCommitExtras,
  ): void;
  /** Build the ActivityResult and fire cb.onCommit exactly once. */
  finalize(
    cls: CommitClassification,
    extras?: ShellCommitExtras,
  ): void;
  exitNow(): void;

  pause(): void;
  resume(): void;
  destroy(): void;
}

/**
 * The music switch (N-84), the HUD's own button in the shell: icon only, its
 * action as its name, the slashed icon and aria-pressed when off. Rebuilt on
 * each press so hold-to-hear speaks the current action.
 */
function musicSwitch(host: MinigameHost, music: MinigameMusicSwitch): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mg-btn mg-btn--quiet mg-music';
  const render = (): void => {
    const muted = music.muted();
    const key: StringKey = `hud.music.${muted ? 'turnOn' : 'turnOff'}`;
    btn.setAttribute('aria-pressed', String(muted));
    btn.setAttribute('aria-label', host.t(key));
    const label = document.createElement('span');
    label.className = 'mg-iconlabel';
    label.append(svgIcon(catalogue[key]?.iconId ?? 'music', 24));
    btn.replaceChildren(label);
    host.audio.attachHoldToHear(label, key);
  };
  btn.addEventListener('click', () => {
    music.toggle();
    render();
  });
  render();
  return btn;
}

export function createMinigameShell(opts: ShellOptions): MinigameShell {
  const { task, host, cb } = opts;
  ensureMinigameStyles();
  const man = learning.manipulatives;

  const now = (): number => performance.now();
  const latency = new LatencyRecorder(now, task.interactionDemand);

  // ---- chrome -------------------------------------------------------------
  const shellEl = document.createElement('div');
  shellEl.className = opts.chrome ? 'mg-shell mg-shell--chrome' : 'mg-shell';
  if (host.reducedMotion) shellEl.classList.add('mg-reduced-motion');

  const top = document.createElement('div');
  top.className = 'mg-top';
  const exitBtn = mgButton(host, 'minigame.shared.exit', {
    quiet: true,
    onPress: () => exitNow(),
  });
  top.appendChild(exitBtn);
  // "Not today" (G-13): putting the task down for good, as evidence — not a
  // pause. Quiet on purpose; declining should feel unremarkable, not like a
  // second kind of failure.
  const notTodayBtn = mgButton(host, 'minigame.shared.notToday', {
    quiet: true,
    onPress: () => declineNow(),
  });
  top.appendChild(notTodayBtn);

  const promptBar = document.createElement('div');
  promptBar.className = 'mg-prompt';
  promptBar.appendChild(iconLabel(host, opts.promptKey, opts.promptSlots));
  const replayBtn = mgButton(host, 'minigame.shared.hear', {
    quiet: true,
    onPress: () => {
      noteInstructionReplay();
      void speak(opts.promptKey, opts.promptSlots);
    },
  });
  promptBar.appendChild(replayBtn);
  if (host.music) promptBar.appendChild(musicSwitch(host, host.music));
  top.appendChild(promptBar);
  shellEl.appendChild(top);

  if (opts.bridgeKey) {
    const bridge = document.createElement('div');
    bridge.className = 'mg-bridge';
    bridge.appendChild(iconLabel(host, opts.bridgeKey, opts.bridgeSlots));
    shellEl.appendChild(bridge);
  }

  const tray = document.createElement('div');
  tray.className = 'mg-tray';
  const scene = document.createElement('div');
  scene.dataset.mgScene = '1';
  tray.appendChild(scene);
  const bridgeLayer = document.createElement('div');
  bridgeLayer.className = 'mg-bridge-layer';
  tray.appendChild(bridgeLayer);
  shellEl.appendChild(tray);

  const bottom = document.createElement('div');
  bottom.className = 'mg-bottom';
  const hintBtn = mgButton(host, 'minigame.shared.hint', {
    onPress: () => {
      recordHintEvent(true, 'requested');
      cb.onHintRequested(true);
    },
  });
  bottom.appendChild(hintBtn);
  const compare = task.unknownSlot === 'moreSide';
  const questionKeys: Record<string, string> = {
    total: 'total', amountEach: 'amountEach', perGroup: 'amountEach', groupCount: 'groupCount',
    groups: 'groupCount', needed: 'needed', missing: 'needed', trays: 'trays', loose: 'loose',
    rows: 'rows', cols: 'cols', moreSide: 'moreSide', change: 'money',
  };
  let lastDirectValue: number | null = null;
  let directHandler: ((value: number) => void) | null = null;
  const answer = createAnswerEntry({
    currency: host.answerCurrency,
    t: key => host.t(key),
    question: opts.questionKey ?? (task.unknownSlot === 'change' || (/^(money-tray|settle-|stall-eggs)/.test(task.templateId)
      && ['total', 'difference'].includes(task.unknownSlot))
      ? 'minigame.direct.money' : 'minigame.direct.' + (questionKeys[task.unknownSlot] ?? 'answer')),
    choices: compare ? [
      { label: 'minigame.balanceScale.choice.left', value: 1 },
      { label: 'minigame.balanceScale.choice.equal', value: 0 },
      { label: 'minigame.balanceScale.choice.right', value: 2 },
    ] : undefined,
    onEdit: () => markActivity(),
    onSubmit(value, via) {
      if (committed || exited || destroyed || gate.resolving) return;
      if (!gate.acceptPress(now()) && value === lastDirectValue) return;
      lastDirectValue = value;
      directModes.add(via);
      directUsed = true;
      markActivity();
      directHandler?.(value);
    },
  });
  let retryClueAnswer = host.answerProgress?.retryClueAnswer;
  const clueLine = document.createElement('div');
  clueLine.className = 'mg-retry-clue';
  clueLine.hidden = true;
  const clueText = document.createElement('span');
  clueText.setAttribute('aria-live', 'polite');
  const dots = document.createElement('span');
  dots.className = 'mg-clue-group';
  dots.setAttribute('aria-hidden', 'true');
  let currentClue: ReturnType<typeof retryClue> = null;
  const hearClue = mgButton(host, 'minigame.clue.listen', {quiet:true, onPress() {
    if (currentClue) void speak(currentClue.key, currentClue.slots);
  }});
  clueLine.append(clueText, dots, hearClue);
  function revealClue() {
    const clue: ReturnType<typeof retryClue> = host.answerCurrency
      ? moneyRetryClue(task)
      : retryClue(task, retryClueAnswer);
    if (!clue || currentClue?.key === clue.key && host.t(clue.key, clue.slots) === clueText.textContent) return;
    currentClue = clue;
    clueText.replaceChildren(iconLabel(host, clue.key, clue.slots));
    dots.replaceChildren();
    if (clue.exampleGroupSize && clue.exampleGroupSize <= 12) {
      for (let i = 0; i < clue.exampleGroupSize; i++) dots.append(document.createElement('i'));
    }
    clueLine.hidden = false;
  }
  answer.el.append(clueLine);
  answer.input.value = host.answerProgress?.draft ?? '';
  if (host.answerProgress?.misses) {
    if (host.answerProgress.misses > 1) revealClue();
    answer.feedback(host.answerProgress.misses > 1 ? 'minigame.direct.help' : 'minigame.direct.retry', false);
  }
  top.after(answer.el);

  if (opts.workingGroupSize) {
    const groups = [...(host.answerProgress?.workingGroups ?? [])];
    const work = document.createElement('details');
    work.className = 'mg-working';
    work.open = groups.length > 0;
    const toggle = document.createElement('summary');
    toggle.textContent = host.t('minigame.working.open');
    const counters = document.createElement('div');
    counters.className = 'mg-working-groups';
    const tally = document.createElement('output');
    const refresh = () => {
      counters.replaceChildren(...groups.map(size => {
        const chip = document.createElement('span');
        chip.textContent = String(size);
        return chip;
      }));
      tally.textContent = host.t('minigame.working.tally', {
        groups: groups.length, total: groups.reduce((sum, size) => sum + size, 0),
      });
      undo.disabled = groups.length === 0;
    };
    const change = (size: number, event: MouseEvent) => {
      if (size === 0) groups.pop();
      else groups.push(size);
      interaction.noteMode(event.detail === 0 ? 'keyboard' : 'tapToPlace');
      if (host.answerProgress) host.answerProgress.workingGroups = [...groups];
      refresh();
      markActivity();
    };
    const control = (key: StringKey, size: number) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mg-btn mg-btn--quiet';
      btn.textContent = host.t(key, { size });
      btn.onclick = event => change(size, event);
      return btn;
    };
    const undo = control('minigame.shared.undo', 0);
    work.append(toggle, control('minigame.working.add', opts.workingGroupSize));
    if (opts.workingGroupSize !== 1) work.append(control('minigame.working.add', 1));
    work.append(undo, tally, counters);
    work.addEventListener('keydown', event => event.stopPropagation());
    answer.el.after(work);
    refresh();
  }

  const spacer = document.createElement('div');
  spacer.className = 'mg-spacer';
  bottom.appendChild(spacer);
  const undoBtn = mgButton(host, 'minigame.shared.undo', {
    quiet: true,
    onPress: () => {
      if (gate.resolving) return; // inert while a correct commit resolves
      undoHandler?.();
    },
  });
  bottom.appendChild(undoBtn);
  const commitBtn = mgButton(host, opts.commitKey, {
    primary: true,
    onPress: () => {
      // Double-tap guard: a repeat commit must be a deliberate second press
      // after the feedback moment, never a motor echo of the first press.
      if (!gate.acceptPress(now())) return;
      commitHandler?.();
    },
  });
  commitBtn.disabled = true;
  // A stage chore commits through a world action (the cart lever), so there is
  // no button to press and nothing that could look like handing in an answer.
  if (!opts.chrome) bottom.appendChild(commitBtn);
  shellEl.appendChild(bottom);

  host.root.appendChild(shellEl);
  if (window.matchMedia?.('(pointer: fine)').matches && answer.input.isConnected) {
    answer.input.focus({ preventScroll: true });
  }

  // ---- state --------------------------------------------------------------
  let scaffolds = defaultScaffolds(task.intent.stage);
  let scaffoldListener: ((p: ScaffoldProfile) => void) | null = null;
  let commitHandler: (() => void) | null = null;
  let undoHandler: (() => void) | null = null;
  let serializer: (() => unknown) | null = null;
  let placementHandler: ((e: PlacementEvent) => void) | null = null;
  let targetActivateHandler: ((targetId: string, via: PlacementVia) => void) | null = null;

  const hints: HintEvent[] = [...(host.answerProgress?.hints ?? [])];
  const errorCodes = new Set<ManipulativeErrorCode>(host.answerProgress?.errors);
  const snapshots: unknown[] = [];
  let assistLevel = hints.reduce((level, event) => Math.max(level, event.stage), 0);
  let workedSolutionShown = host.answerProgress?.workedSolutionShown ?? false;
  let representationReveals = host.answerProgress?.representationReveals ?? 0;
  let misdropCount = 0;
  let dragCancellations = 0;
  let instructionReplays = 0;
  let undoCounter = 0;
  let misses = host.answerProgress?.misses ?? 0;
  let firstResponse: number | string | null = host.answerProgress?.firstResponse ?? null;
  const directModes = new Set<'keyboard' | 'tapToPlace'>(host.answerProgress?.directModes);
  let directUsed = host.answerProgress?.directUsed ?? false; // the P2 route: the child stated the answer
  let committed = false;
  let exited = false;
  let destroyed = false;
  let randomSearchAnnounced = errorCodes.has('RANDOM_SEARCH');
  const gate = createCommitGate(man.commitDebounceMs);
  /** Correct commit awaiting its deferred finalize (equation bridge). */
  let pendingResolution: {
    cls: CommitClassification;
    extras?: ShellCommitExtras;
  } | null = null;

  const detector = createRandomSearchDetector(
    man.rapidPlacementCount,
    man.rapidPlacementWindowMs,
  );

  // ---- inactivity offer (dismissible chip; nothing visible counts down) ---
  // First offer after the goal-prompt base; repeat offers use the feedback
  // ladder's hint-offer timing (both tunable in the registry).
  let offersShown = 0;
  const inactivity = new InactivityMonitor(man.inactivityPromptBaseMs, () => {
    showOfferChip();
    offersShown += 1;
    inactivity.setThreshold(
      offersShown > 0 ? learning.feedback.hintOfferInactivityMs : man.inactivityPromptBaseMs,
    );
  });

  const inspection = host.stage?.inspection ?? host.grid?.inspection;
  const removeCloseUp = inspection && attachCloseUp(host, inspection, shellEl, bottom,
    () => !gate.resolving && !destroyed && !exited,
    () => { inactivity.pause(); latency.pause(); },
    () => { inactivity.resume(); latency.resume(); });

  function showOfferChip(): void {
    if (committed || exited || host.hideHintOffers) return;
    if (tray.querySelector('[data-mg-offer]')) return;
    const chip = document.createElement('div');
    chip.className = 'mg-offer-chip';
    chip.dataset.mgOffer = '1';
    const accept = mgButton(host, 'minigame.shared.hintOffer', {
      onPress: () => {
        chip.remove();
        recordHintEvent(false, 'offered');
        cb.onHintRequested(false);
      },
    });
    const dismiss = mgButton(host, 'minigame.shared.hintOffer.decline', {
      quiet: true,
      onPress: () => chip.remove(),
    });
    chip.append(accept, dismiss);
    if (host.suppressHintOffers) {
      const label = document.createElement('label');
      label.className = 'mg-offer-hide';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.onchange = () => {
        host.hideHintOffers = true;
        host.suppressHintOffers?.();
        chip.remove();
      };
      label.append(box, host.t('common.reminder.hide'));
      chip.append(label);
    }
    tray.appendChild(chip);
  }

  // ---- speech & latency ---------------------------------------------------
  async function speak(key: StringKey, slots?: Record<string, string | number>): Promise<void> {
    const start = now();
    inactivity.pause();
    try {
      await host.audio.speak(key, slots);
    } finally {
      inactivity.resume();
      latency.addExcluded(now() - start);
    }
  }

  function onVisibility(): void {
    if (document.visibilityState === 'hidden') {
      latency.onHidden();
      inactivity.pause();
    } else {
      latency.onVisible();
      inactivity.resume();
    }
  }
  document.addEventListener('visibilitychange', onVisibility);

  // Render-ready = mounted AND initial narration finished (goalPrompt mode).
  void (async () => {
    if (scaffolds.goalPrompt !== 'off') {
      inactivity.pause();
      try {
        await host.audio.speak(opts.promptKey, opts.promptSlots);
        if (opts.bridgeKey) await host.audio.speak(opts.bridgeKey, opts.bridgeSlots);
      } finally {
        inactivity.resume();
      }
    }
    latency.markRenderReady();
    inactivity.poke();
  })();

  // ---- interaction pipeline ----------------------------------------------
  const interaction = createInteraction({
    tray,
    motorSnapRadiusPx: man.motorSnapRadiusPx,
    onPlace: (e) => {
      markActivity();
      placementHandler?.(e);
    },
    onTargetActivate: (id, via) => {
      markActivity();
      targetActivateHandler?.(id, via);
    },
    onActivity: () => markActivity(),
    onDragStart: () => inactivity.pause(),
    onDragEnd: () => inactivity.resume(),
    onDragCancel: () => {
      dragCancellations++;
    },
  });
  for (const mode of host.answerProgress?.placementModes ?? []) interaction.noteMode(mode);

  function checkpoint(): void {
    if (gate.resolving) return;
    if (host.answerProgress) Object.assign(host.answerProgress, {
      directModes: [...directModes], placementModes: interaction.modesUsed(),
      draft: answer.input.value, misses, firstResponse, directUsed, retryClueAnswer, hints: [...hints], errors: [...errorCodes],
      representationReveals, workedSolutionShown,
    });
    cb.onProgress?.();
  }

  function markActivity(): void {
    if (gate.resolving) return;
    checkpoint();
    latency.markFirstAction();
    inactivity.poke();
  }

  // ---- evidence helpers ---------------------------------------------------
  function recordHintEvent(requested: boolean, kind: string): void {
    // The feedback subsystem owns the ladder; the shell records use. Stage is
    // approximated as the next ladder step; the orchestrator may refine it.
    const stage = Math.min(6, assistLevel + 1);
    assistLevel = stage;
    hints.push({ stage, atMs: now(), requested, kind });
    checkpoint();
  }

  function noteInstructionReplay(): void {
    instructionReplays++;
    // Replays are excluded time (latency contract, spec §5.4): hearing the
    // prompt again is not a meaningful action, so it must not stop the
    // decision-latency clock. Only the inactivity monitor is poked.
    inactivity.poke();
  }

  function applyScaffolds(p: ScaffoldProfile): void {
    scaffolds = p;
    tray.classList.remove('mg-scaffold-boundaries', 'mg-scaffold-off');
    if (p.ghostSlots === 'boundaries') tray.classList.add('mg-scaffold-boundaries');
    if (p.ghostSlots === 'off') tray.classList.add('mg-scaffold-off');
    interaction.setSnapMode(p.snapMode);
    scaffoldListener?.(p);
  }
  applyScaffolds(scaffolds);

  function buildResult(
    cls: CommitClassification,
    completionState: ActivityResult['completionState'],
    extras?: ShellCommitExtras,
  ): ActivityResult {
    const randomSearch = randomSearchAnnounced;
    const finalResponse = cls.producedValue;
    const correct = cls.correct;
    const selfCorrected = correct && misses > 0;
    const independentlyCorrect =
      correct &&
      !selfCorrected &&
      assistLevel <= man.independentMaxAssistLevel &&
      !randomSearch &&
      !workedSolutionShown;
    const placements = interaction.modesUsed();
    const timing = latency.build();
    // A pure number entry belongs in the same timing baseline in every
    // world. Keep the physical demand for mixed attempts and choice buttons.
    const numericOnly = directUsed && !compare && !placements.length;
    return {
      taskInstanceId: task.instanceId,
      minigameId: task.minigameId,
      firstResponse,
      finalResponse,
      mathematicallyCorrect: correct,
      selfCorrected,
      independentlyCorrect,
      assistLevel,
      hints: [...hints],
      errorCodes: [...errorCodes],
      misconceptionCode: null, // classified by the feedback subsystem
      repaired: selfCorrected && !workedSolutionShown,
      workedSolutionShown,
      randomSearch,
      representationRevealCount: representationReveals,
      latency: numericOnly ? { ...timing, interactionDemand: 'number-entry' } : timing,
      misdropCount,
      undoCount: extras?.undoCount ?? undoCounter,
      instructionReplays,
      dragCancellations,
      nearMissCount: misdropCount, // derived from snap events; coordinates discarded
      inputModesUsed: [...new Set([...placements, ...directModes])],
      strategyObservations: [
        ...(extras?.strategyObservations ?? []),
        ...(directUsed ? ['direct-answer'] : []),
      ],
      usedManipulative: !directUsed || placements.length > 0,
      stateSnapshots: [...snapshots, cls.snapshot],
      completionState,
      firstStableState: extras?.firstStableState ?? null,
      commitmentType: extras?.commitmentType,
      revisionsBeforeCommit: extras?.revisionsBeforeCommit,
    };
  }

  function finalize(
    cls: CommitClassification,
    extras?: ShellCommitExtras,
  ): void {
    if (committed || exited || destroyed) return;
    committed = true;
    pendingResolution = null;
    inactivity.stop();
    cb.onCommit(buildResult(cls, 'completed', extras));
  }

  function beginCommitResolution(
    cls: CommitClassification,
    extras?: ShellCommitExtras,
  ): void {
    if (committed || exited || destroyed || pendingResolution) return;
    pendingResolution = { cls, ...(extras !== undefined ? { extras } : {}) };
    // The answer is in: latency stops here, before any play-out (N-82).
    latency.markCommitted();
    gate.beginResolution();
    commitBtn.disabled = true;
    undoBtn.disabled = true;
    // Keep the completed arrangement still while the child sees the result.
    const working = shellEl.querySelector<HTMLElement>('.mg-working');
    if (working) working.inert = true;
    scene.inert = true;
    hintBtn.disabled = true;
    inactivity.stop();
    tray.querySelector('[data-mg-offer]')?.remove();
  }

  function exitNow(): void {
    if (committed || exited || destroyed) return;
    if (pendingResolution) {
      // Exit during the equation bridge: the child already answered
      // correctly — deliver the committed result instead of discarding it.
      const pending = pendingResolution;
      finalize(pending.cls, pending.extras);
      return;
    }
    exited = true;
    cb.onExit(serializer ? serializer() : null);
  }

  function declineNow(): void {
    if (committed || exited || destroyed) return;
    if (pendingResolution) {
      // Declining during the equation bridge: the answer already landed —
      // a correct commit is never discarded.
      const pending = pendingResolution;
      finalize(pending.cls, pending.extras);
      return;
    }
    exited = true;
    inactivity.stop();
    cb.onDecline(
      buildResult(
        { commitable: false, correct: false, errorCodes: [], producedValue: null, snapshot: null },
        'declined',
      ),
    );
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    removeCloseUp?.();
    inactivity.stop();
    interaction.destroy();
    document.removeEventListener('visibilitychange', onVisibility);
    shellEl.remove();
  }

  return {
    scene,
    bridgeLayer,
    tray,
    interaction,
    get scaffolds() {
      return scaffolds;
    },
    stage: task.intent.stage,
    applyScaffolds,
    onScaffoldsApplied(fn) {
      scaffoldListener = fn;
    },
    setCommitEnabled(enabled) {
      // Stays inert while a correct commit is resolving (equation bridge).
      commitBtn.disabled = gate.resolving || !enabled;
    },
    onCommit(fn) {
      commitHandler = fn;
    },
    onDirectAnswer(fn) { directHandler = fn; },
    expectedAnswer: compare ? (task.canonicalAnswer === 0 ? 0 : task.canonicalAnswer > 0 ? 1 : 2) : task.canonicalAnswer,
    get misses() { return misses; },
    get active() { return !committed && !exited && !destroyed; },
    showAnswerFeedback(key, correct) {
      if (!correct) {
        misses++;
        markActivity();
      }
      if (correct) clueLine.hidden = true;
      answer.feedback(key, correct);
      void speak(key);
    },
    showRetryStep(submitted) {
      retryClueAnswer = submitted;
      revealClue();
      assistLevel = Math.max(5, assistLevel);
      hints.push({ stage: 5, atMs: now(), requested: false, kind: 'demonstrate-step' });
      markActivity();
      cb.onRetryHelp?.();
    },
    requestCommit() {
      if (gate.resolving) return;
      if (!gate.acceptPress(now())) return;
      commitHandler?.();
    },
    onUndo(fn) {
      undoHandler = fn;
    },
    setSerializer(fn) {
      serializer = fn;
    },
    onPlacement(fn) {
      placementHandler = fn;
    },
    onTargetActivate(fn) {
      targetActivateHandler = fn;
    },
    recordRejection() {
      const flagged = detector.recordRejection(now());
      if (flagged && !randomSearchAnnounced) {
        randomSearchAnnounced = true;
        errorCodes.add('RANDOM_SEARCH');
        checkpoint();
        cb.onErrorClassified('RANDOM_SEARCH', null);
        // Acceptance pauses: ask for a prediction before continuing (D8).
        promptCaption('minigame.shared.pause');
      }
    },
    recordMotorAssist(semanticState) {
      misdropCount++;
      errorCodes.add('MOTOR_MISDROP');
      cb.onErrorClassified('MOTOR_MISDROP', semanticState);
    },
    recordError(code, semanticState) {
      errorCodes.add(code);
      snapshots.push(semanticState);
      cb.onErrorClassified(code, semanticState);
    },
    recordHintEvent,
    noteUndo() {
      undoCounter++;
      markActivity();
    },
    noteInstructionReplay,
    addRepresentationReveal() {
      representationReveals++;
      checkpoint();
    },
    setWorkedSolutionShown() {
      workedSolutionShown = true;
      checkpoint();
    },
    markActivity,
    promptCaption,
    highlight(targetIds) {
      for (const id of targetIds) {
        const el =
          tray.querySelector<HTMLElement>(`[data-mg-target="${CSS.escape(id)}"]`) ??
          tray.querySelector<HTMLElement>(`[data-mg-piece="${CSS.escape(id)}"]`);
        el?.classList.add('mg-highlight');
        // TODO(feel): highlight fade timing is a feel decision; static until then.
        setTimeout(() => el?.classList.remove('mg-highlight'), 2400);
      }
    },
    speak,
    equationAllowedBeforeCommit() {
      // The never-symbol-first rule: M0/M1 render no equation before commit.
      return task.intent.stage === 'S0' || task.intent.stage === 'S1';
    },
    get randomSearchFlagged() {
      return randomSearchAnnounced;
    },
    recordAttempt(cls) {
      // An unequal share has no single number. Keep that null on retry and
      // resume instead of silently replacing it with the eventual answer.
      if (misses === 0) firstResponse = cls.producedValue;
    },
    beginCommitResolution,
    finalize,
    exitNow,
    pause() {
      latency.pause();
      inactivity.pause();
    },
    resume() {
      latency.resume();
      inactivity.resume();
    },
    destroy,
  };

  function promptCaption(key: StringKey, slots?: Record<string, string | number>): void {
    tray.querySelector('[data-mg-caption]')?.remove();
    const chip = document.createElement('div');
    chip.className = 'mg-caption-chip';
    chip.dataset.mgCaption = '1';
    chip.appendChild(iconLabel(host, key, slots));
    tray.appendChild(chip);
    void speak(key, slots);
    // TODO(feel): caption dwell time is a feel decision; generous default.
    setTimeout(() => chip.remove(), 6000);
  }
}
