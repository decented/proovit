/**
 * sharing-room view — feeding, in a pen you step into.
 *
 * A bowl per animal, a basket of feed, and a bell. Sharing has no "full": the
 * bowls take whatever you give them, so nothing about the props tells the child
 * how much each should get. Ringing the bell brings the animals over, and the
 * answer is whether they all get the same.
 *
 * EqualSharingModel is untouched. This file only translates.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { EqualSharingModel } from '../models/equal-sharing-model';
import type { SerializedEqualSharing } from '../models/equal-sharing-model';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { sharingEquation, type BridgeSpec } from '../shared/equation-bridge';
import { sharingSetup } from '../shared/task-config';
import { isNeutralRung, resolvePromptKey, sourceVesselFor } from '../shared/view-common';
import { affordancesFor } from '@world/stage/affordances';
import type { StageLayout, StagePayoff } from '@world/stage/types';
import { worldFeel } from '@world/worldFeel';
import { mountFocusProxies } from '@ui/stage-a11y/focusProxies';
import { mountActionLabel } from '../shared/action-label';

/**
 * What the room does once the sharing is done, chosen from what was being
 * shared out (the props follow the words): feed, carrots and grain are eaten, water
 * is drunk, straw becomes a bed, eggs go to hens on their nests. Null when the
 * pieces are the plain counters of the neutral rung, which keep their plain look
 * all the way to the end.
 */
export function sharingPayoffFor(task: ValidatedTaskInstance): StagePayoff | null {
  if (isNeutralRung(task)) return null;
  const kind = task.scenarioBinding.itemKind ?? 'feed';
  const species = task.scenarioBinding.animalSpecies ?? 'goat';
  const voice = (id: string): string | undefined => worldFeel.soundPatchBySpecies[id];
  if (kind === 'straw-bundle' || kind === 'bedding-bale') return { kind: 'bedding', sound: 'mg.straw' };
  if (kind === 'egg') return { kind: 'visit', mode: 'nest', modelId: 'chicken', voice: voice('chicken') };
  if (kind === 'water-scoop' || kind === 'jug') {
    return { kind: 'visit', mode: 'drink', modelId: species, voice: voice(species), chew: 'stage.sip' };
  }
  return { kind: 'visit', mode: 'eat', modelId: species, voice: voice(species), chew: 'stage.munch' };
}

const SOURCE_ID = 'basket';
const BELL_ID = 'bell';
const unitId = (i: number): string => `u${i}`;
const unitIndex = (id: string): number => Number(id.slice(1));
const bowlId = (i: number): string => `c${i}`;
const bowlIndex = (id: string): number => Number(id.slice(1));

/** Index of the next pool piece (undealt), or null once the pool is empty. */
function nextPoolPiece(model: EqualSharingModel): number | null {
  const idx = model.state().placements.findIndex((p) => p === null);
  return idx === -1 ? null : idx;
}

/**
 * Direct-answer route (P2): unknownSlot 'amountEach' (or its 'each' alias —
 * see sharingSetup) means `n` is per recipient, so pieces are dealt
 * round-robin until every bowl holds `n`; any other unknown (typically
 * 'total') deals `n` items round-robin from the pool, full stop. Dealing
 * round-robin either way means a pool too small to go round still lands as
 * evenly as it can, rather than draining into the first bowl. `place`
 * performs each single move — the default drives EqualSharingModel
 * directly, so this is unit-testable against the model alone; the view
 * instead supplies a version that moves the stage prop, which updates the
 * model through the stage's own 'placed' event (the same route
 * `demonstrateAll` already uses).
 */
export function applyDirectAnswer(
  model: EqualSharingModel,
  n: number,
  unknownSlot: string,
  place: (piece: number, recipient: number) => void = (piece, recipient) =>
    void model.place(piece, recipient),
): void {
  const perRecipient = unknownSlot === 'amountEach' || unknownSlot === 'each';
  if (perRecipient) {
    let dealtThisPass = true;
    while (dealtThisPass) {
      dealtThisPass = false;
      for (let r = 0; r < model.config.recipients; r++) {
        if ((model.countsPerRecipient()[r] ?? 0) >= n) continue;
        const piece = nextPoolPiece(model);
        if (piece === null) return;
        place(piece, r);
        dealtThisPass = true;
      }
    }
    return;
  }
  let dealt = 0;
  let r = 0;
  while (dealt < n) {
    const piece = nextPoolPiece(model);
    if (piece === null) return;
    place(piece, r % model.config.recipients);
    r++;
    dealt++;
  }
}

/**
 * The order the play-out fills the bowls in: bowl by bowl, `each` pieces to a
 * bowl, pieces taken from the pool in turn. Leftovers are never placed.
 */
export function sharingPlayOut(recipients: number, each: number): Array<{ piece: number; target: number }> {
  const out: Array<{ piece: number; target: number }> = [];
  for (let target = 0; target < recipients; target++) {
    for (let k = 0; k < each; k++) out.push({ piece: target * each + k, target });
  }
  return out;
}

function mount(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  resumeState?: unknown,
): MinigameHandle {
  const setup = sharingSetup(task);
  const model = resumeState
    ? EqualSharingModel.restore(resumeState as SerializedEqualSharing)
    : new EqualSharingModel(setup);
  const cfg = model.config;
  const stage = host.stage;

  const animalNames = task.scenarioBinding.animalNames ?? [];

  const promptKey = resolvePromptKey(
    task,
    task.unknownSlot === 'total' ? 'minigame.sharing.prompt.total' : 'minigame.sharing.prompt.each',
  );
  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    commitKey: 'minigame.sharing.commit',
    promptKey,
    promptSlots: {
      total: cfg.total,
      recipients: cfg.recipients,
      each: cfg.expectedEach,
      ...task.promptSlots,
    },
  });

  const layout: StageLayout = {
    sourceId: SOURCE_ID,
    leverId: BELL_ID,
    propStyle: 'bowls',
    // The source vessel follows the chore (G-15 container art): straw comes
    // off a barrow, feed out of the bin, water from the rain barrel.
    sourceStyle: sourceVesselFor(task.scenarioBinding.itemKind),
    commitStyle: 'bell',
    // The props follow the words (decision N-10, mirrored from crate-packing):
    // the task's own item kind decides what the child is dishing out, so
    // sharing water does not look like handing round feed.
    units: Array.from({ length: cfg.total }, (_, i) => ({
      id: unitId(i),
      kind: task.scenarioBinding.itemKind ?? 'feed',
    })),
    // A bowl has no capacity: it takes whatever it is given. Capping it would
    // hand the child the answer through the shape of the props.
    containers: Array.from({ length: cfg.recipients }, (_, i) => ({
      id: bowlId(i),
      capacity: cfg.total,
    })),
    containerLabels: animalNames.slice(0, cfg.recipients),
  };

  let firstStableState: unknown | null = null;
  let revisionsBeforeCommit = 0;

  function reflectBowls(): void {
    if (!stage) return;
    const contents: Record<string,string[]> = {};
    model.state().placements.forEach((recipient, piece) => {
      if (recipient !== null) (contents[bowlId(recipient)] ??= []).push(unitId(piece));
    });
    stage.setLayout(layout,{contents,latched:[]});
  }
  reflectBowls();

  const proxies = stage
    ? mountFocusProxies({
        stage,
        layout,
        root: shell.scene,
        label: (id) => labelFor(id),
        noteMode: (via) => shell.interaction.noteMode(via),
      })
    : null;

  // "How do I finish?" — the bell is a small post at the side of the pen.
  const actionLabel = stage
    ? mountActionLabel({
        host,
        root: shell.scene,
        rectOf: () => stage.rectOf(BELL_ID),
        labelKey: 'minigame.stage.action.bell',
      })
    : null;

  function labelFor(id: string): string {
    if (id === SOURCE_ID) return host.t('minigame.stage.basket');
    if (id === BELL_ID) return host.t('minigame.stage.bell');
    if (id.startsWith('c')) {
      const i = bowlIndex(id);
      const held = model.countsPerRecipient()[i] ?? 0;
      const name = animalNames[i];
      return name
        ? host.t('minigame.stage.namedBowl', { name, held })
        : host.t('minigame.stage.bowl', { n: i + 1, held });
    }
    return host.t('minigame.stage.handful', { n: unitIndex(id) + 1, total: cfg.total });
  }

  if (stage) {
    stage.setAffordances(affordancesFor(shell.scaffolds));

    stage.on('placed', ({ intent, via }) => {
      if (intent?.kind !== 'drop') return;
      if (via === 'pointer') shell.interaction.noteMode(stage.pointerVia ?? 'drag');
      const piece = unitIndex(intent.unitId);
      const accepted =
        intent.targetId === SOURCE_ID
          ? model.returnToPool(piece).accepted
          : model.place(piece, bowlIndex(intent.targetId)).accepted;
      if (!accepted) {
        shell.recordRejection();
        return;
      }
      revisionsBeforeCommit++;
      shell.markActivity();
      proxies?.refresh();
      shell.setCommitEnabled(model.canCommit());
    });

    stage.on('stable', ({ snapshot }) => {
      if (firstStableState === null) firstStableState = snapshot;
    });

    stage.on('lever', () => shell.requestCommit());
  }

  shell.onUndo(() => {
    if (!model.undo()) return;
    reflectBowls();
    shell.noteUndo();
    proxies?.refresh();
    shell.setCommitEnabled(model.canCommit());
  });
  shell.setSerializer(() => model.serialize());
  shell.onScaffoldsApplied((p) => stage?.setAffordances(affordancesFor(p)));

  function makeBridgeSpec(): BridgeSpec {
    const counts = model.countsPerRecipient();
    return {
      groups: counts.map((size) => ({ size })),
      remainder: model.poolCount(),
      captionKey: 'minigame.bridge.each',
      captionSlots: { each: cfg.expectedEach },
      // Direction follows the unknown (decision N-10): giving each animal a
      // stated portion builds the total (multiply); sharing a stated total
      // finds the portion (divide).
      ...sharingEquation(task.unknownSlot, cfg.total, cfg.recipients, cfg.expectedEach),
    };
  }

  attachCommitFlow({
    *complete() {
      stage?.setLayout(layout);
      for (let piece = 0; piece < cfg.total; piece++) {
        model.returnToPool(piece);
      }
      // Bowl by bowl: each bowl gets its whole share before the next one is
      // started, so the play-out reads as the stated answer, a group at a
      // time. Anything left over stays in the pool, as the task says.
      for (const { piece, target } of sharingPlayOut(cfg.recipients, cfg.expectedEach)) {
        if (stage) {
          stage.apply({ kind: 'grab', unitId: unitId(piece) });
          stage.apply({ kind: 'drop', unitId: unitId(piece), targetId: bowlId(target) });
        } else model.place(piece, target);
        yield;
      }
      proxies?.refresh();
    },
    shell,
    host,
    classify: () => model.classifyCommit(),
    onIncorrectFirst: () => {
      // The animals look between the bowls. Nobody is upset with the child.
      shell.promptCaption('minigame.stage.bowlsDiffer');
    },
    onIncomplete: () => {
      shell.promptCaption('minigame.stage.feedLeft', { n: model.poolCount() });
    },
    bridge: () => ({ spec: makeBridgeSpec(), sceneGroupEls: [] }),
    // Ringing the bell brings the animals: one to each bowl, once the child's
    // answer has been shown. Only ever asked for after a correct commit.
    payoff: () => {
      const spec = sharingPayoffFor(task);
      if (!stage?.playOutcome || !spec) return null;
      if (host.reducedMotion) stage.setReducedMotion(true);
      return { play: () => stage.playOutcome!(spec), skip: () => stage.skipOutcome?.() };
    },
    extras: () => ({
      undoCount: model.undoCount,
      strategyObservations: model.strategyObservations(),
      firstStableState,
      commitmentType: 'feed-bell',
      revisionsBeforeCommit,
    }),
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: (ids) => shell.highlight(ids),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      if (!stage) return;
      const piece = model.state().placements.findIndex((p) => p === null);
      if (piece < 0) return;
      const counts = model.countsPerRecipient();
      const target = counts.indexOf(Math.min(...counts));
      stage.apply({ kind: 'grab', unitId: unitId(piece) });
      stage.apply({ kind: 'drop', unitId: unitId(piece), targetId: bowlId(target) });
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      if (!stage) return;
      let guard = cfg.total * 2;
      while (model.poolCount() > 1 && guard-- > 0) {
        const piece = model.state().placements.findIndex((p) => p === null);
        if (piece < 0) break;
        const counts = model.countsPerRecipient();
        const target = counts.indexOf(Math.min(...counts));
        stage.apply({ kind: 'grab', unitId: unitId(piece) });
        stage.apply({ kind: 'drop', unitId: unitId(piece), targetId: bowlId(target) });
      }
    },
    setScaffolds: (p) => {
      shell.applyScaffolds(p);
      stage?.setAffordances(affordancesFor(p));
    },
    restoreState: () => {
      if (model.silentRestore()) {
        reflectBowls();
        proxies?.refresh();
        shell.setCommitEnabled(model.canCommit());
      }
    },
  };

  shell.setCommitEnabled(model.canCommit());

  return {
    feedback,
    pause: () => shell.pause(),
    resume: () => shell.resume(),
    destroy: () => {
      actionLabel?.destroy();
      proxies?.destroy();
      stage?.destroy();
      shell.destroy();
    },
    serialize: () => model.serialize(),
  };
}

export const sharingRoomMinigame: MinigameModule = {
  id: 'equal-sharing',
  usesStage: true,
  mount,
};
