/**
 * crate-packing view — the in-world successor to the group-making worksheet.
 *
 * The child drags real scoops into real crates beside the pen. There is no
 * full-screen panel, no dashed drop zone and no submit button: a full crate
 * latches, and the cart lever dispatches the load. The lever is always
 * available, so an unready arrangement classifies as INCOMPLETE rather than
 * being announced by a disabled control.
 *
 * All mathematics stays in GroupMakingModel. This file
 * only translates: model state → stage layout, stage events → model calls.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { GroupMakingModel } from '../models/group-making-model';
import type { SerializedGroupMaking } from '../models/group-making-model';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { groupingEquation, type BridgeSpec } from '../shared/equation-bridge';
import { groupingSetup } from '../shared/task-config';
import {
  pieceLabelKey,
  resolvePromptKey,
  containerKindFor,
  containerWord,
  propStyleForContainer,
  sourceVesselFor,
} from '../shared/view-common';
import { affordancesFor } from '@world/stage/affordances';
import type { StageLayout } from '@world/stage/types';
import { mountFocusProxies } from '@ui/stage-a11y/focusProxies';
import { mountActionLabel } from '../shared/action-label';

const SOURCE_ID = 'basket';
const LEVER_ID = 'lever';
const unitId = (i: number): string => `u${i}`;
const unitIndex = (id: string): number => Number(id.slice(1));
const containerId = (i: number): string => `c${i}`;
const containerIndex = (id: string): number => Number(id.slice(1));

/** Model-space crate that still has room, or a fresh one past the last used. */
function nextOpenCrateIndex(model: GroupMakingModel): number {
  const crates = model.state().crates;
  for (let i = 0; i < crates.length; i++) {
    if ((crates[i]?.length ?? 0) < model.config.groupSize) return i;
  }
  return crates.length;
}

/**
 * Direct-answer route (P2): the stated number means what the QUESTION asked
 * for — pieces when the total is unknown, whole CRATES when the group count
 * is unknown ("how many crates?" answered 6 fills six crates, not six
 * handfuls), or what stays behind for a remainder. Crates fill to
 * `groupSize` in order, the same packing order a
 * hand would use. `place` performs each single placement — the default
 * drives GroupMakingModel directly, so this is unit-testable against the
 * model alone; the view instead supplies a version that finds the matching
 * stage crate and moves the prop, which updates the model through the
 * stage's own 'placed' event (the same route `demonstrateAll` already uses).
 */
export function applyDirectAnswer(
  model: GroupMakingModel,
  n: number,
  unknownSlot: string,
  place: (piece: number) => void = (piece) =>
    void model.placeInCrate(piece, nextOpenCrateIndex(model)),
): void {
  const pieces = unknownSlot === 'total' ? n
    : unknownSlot === 'remainder' ? model.poolCount() - n
    : n * model.config.groupSize;
  for (let i = 0; i < pieces; i++) {
    const piece = model.poolPieces()[0];
    if (piece === undefined) return;
    place(piece);
  }
}

function mount(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  resumeState?: unknown,
): MinigameHandle {
  const setup = groupingSetup(task);
  const saved = resumeState as (SerializedGroupMaking & {stageIds?: string[], latched?: string[]}) | undefined;
  const model = resumeState
    ? GroupMakingModel.restore(resumeState as SerializedGroupMaking)
    : new GroupMakingModel(setup);
  const cfg = model.config;
  const stage = host.stage;

  const promptKey = resolvePromptKey(
    task,
    task.unknownSlot === 'total'
      ? 'minigame.grouping.prompt.total'
      : 'minigame.grouping.prompt.groups',
  );
  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    commitKey: 'minigame.grouping.commit',
    ...(task.unknownSlot === 'remainder' ? { questionKey: 'minigame.direct.remainder' } : {}),
    promptKey,
    promptSlots: {
      total: cfg.total,
      groupSize: cfg.groupSize,
      groups: cfg.expectedGroups,
      ...task.promptSlots,
    },
  });

  const itemKind = task.scenarioBinding.itemKind ?? 'scoop';

  // One crate per expected group plus a spare, so the count is never given
  // away by the number of crates standing there.
  const crateCount = cfg.expectedGroups + 1;
  const layout: StageLayout = {
    sourceId: SOURCE_ID,
    leverId: LEVER_ID,
    // The props follow the words: the task's own item kind decides what the
    // child is carrying, so clearing bedding does not look like handing out feed.
    // The containers and the source vessel follow the fiction too (G-15
    // container art): buckets for the water chore, the barrow or feed bin
    // behind whatever is being drawn from it.
    propStyle: propStyleForContainer(containerKindFor(task)),
    sourceStyle: sourceVesselFor(itemKind),
    units: Array.from({ length: cfg.total }, (_, i) => ({ id: unitId(i), kind: itemKind })),
    containers: Array.from({ length: crateCount }, (_, i) => ({
      id: containerId(i),
      capacity: cfg.groupSize,
    })),
  };

  /**
   * The model creates crates in order (placeInCrate accepts at most
   * crates.length), while the stage has all of them standing from the start.
   * Model crate indices are therefore allocated lazily, in the order the child
   * first uses each stage crate.
   */
  const modelCrateOf = new Map<string, number>();
  let allocated = 0;
  const modelCrateFor = (stageId: string): number => {
    let idx = modelCrateOf.get(stageId);
    if (idx === undefined) {
      idx = allocated++;
      modelCrateOf.set(stageId, idx);
    }
    return idx;
  };

  let firstStableState: unknown | null = null;
  let revisionsBeforeCommit = 0;
  let committed = false;

  // The stage must know its layout before the proxies ask for a focus order,
  // or there is nothing to build buttons for and the keyboard route silently
  // disappears.
  function reflectCrates(latched: readonly string[] = stage?.snapshot().latched ?? []): void {
    if (!stage) return;
    const crates = model.state().crates;
    const ids = [...modelCrateOf.keys()];
    const contents: Record<string,string[]> = {};
    modelCrateOf.clear();
    allocated = 0;
    crates.forEach((pieces, index) => {
      const id = ids[index] ?? containerId(index);
      modelCrateFor(id);
      contents[id] = pieces.map(unitId);
    });
    stage.setLayout(layout,{contents,latched});
  }
  for (const id of saved?.stageIds ?? []) modelCrateFor(id);
  reflectCrates(saved?.latched ?? []);
  function serialize() {
    return {...model.serialize(), stageIds:[...modelCrateOf.keys()], latched:stage?.snapshot().latched ?? []};
  }

  const proxies = stage
    ? mountFocusProxies({
        stage,
        layout,
        root: shell.scene,
        label: (id) => labelFor(id),
        noteMode: (via) => shell.interaction.noteMode(via),
      })
    : null;

  // "How do I finish?" — the lever is small and off to one side, so it says so.
  const actionLabel = stage
    ? mountActionLabel({
        host,
        root: shell.scene,
        rectOf: () => stage.rectOf(LEVER_ID),
        labelKey: 'minigame.stage.action.lever',
      })
    : null;

  function labelFor(id: string): string {
    if (id === SOURCE_ID) return host.t('minigame.stage.source', {
      source: host.t(`minigame.container.${sourceVesselFor(itemKind)}`),
    });
    if (id === LEVER_ID) return host.t('minigame.stage.lever');
    if (id.startsWith('c')) {
      const idx = modelCrateOf.get(id);
      const held = idx === undefined ? 0 : (model.state().crates[idx]?.length ?? 0);
      return host.t('minigame.stage.crate', {
        container: containerWord(host, task),
        n: containerIndex(id) + 1,
        held,
        size: cfg.groupSize,
      });
    }
    // Name the piece by what it actually is; "Scoop 3 of 18" was read out over
    // an armful of bedding.
    return host.t('minigame.stage.piece', {
      piece: host.t(pieceLabelKey(task)),
      n: unitIndex(id) + 1,
      total: cfg.total,
    });
  }

  function syncCommitAvailability(): void {
    // Chrome mode has no commit button; this only keeps the shell's internal
    // gate honest for the equation-bridge latch.
    shell.setCommitEnabled(model.canCommit());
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
          : model.placeInCrate(piece, modelCrateFor(intent.targetId)).accepted;
      if (!accepted) {
        shell.recordRejection();
        return;
      }
      revisionsBeforeCommit++;
      shell.markActivity();
      proxies?.refresh();
      syncCommitAvailability();
    });

    stage.on('rejected', ({ outcome }) => {
      // A near-miss inside the soft-target margin is a motor event, never a
      // maths error, so it must not climb the feedback ladder.
      if (outcome?.reason === 'container-full') shell.recordRejection();
    });

    stage.on('stable', ({ snapshot }) => {
      if (firstStableState === null) firstStableState = snapshot;
    });

    stage.on('lever', () => {
      shell.requestCommit();
    });

    stage.on('latched', () => proxies?.refresh());
    stage.on('unlatched', () => proxies?.refresh());
  }

  shell.onUndo(() => {
    if (!model.undo()) return;
    reflectCrates();
    shell.noteUndo();
    proxies?.refresh();
    syncCommitAvailability();
  });
  shell.setSerializer(serialize);
  shell.onScaffoldsApplied((p) => stage?.setAffordances(affordancesFor(p)));

  function makeBridgeSpec(): BridgeSpec {
    const groups = model.fullCrateCount();
    return {
      groups: Array.from({ length: groups }, () => ({ size: cfg.groupSize })),
      remainder: model.poolCount(),
      captionKey: 'minigame.bridge.groupsOf',
      captionSlots: { groups, size: cfg.groupSize },
      // Direction follows the unknown (decision N-10): building the total
      // out of groups multiplies; grouping a stated total divides.
      ...groupingEquation(task.unknownSlot, groups, cfg.groupSize, model.poolCount()),
    };
  }

  attachCommitFlow({
    *complete() {
      stage?.setLayout(layout);
      for (let piece = 0; piece < cfg.total; piece++) model.returnToPool(piece);
      for (let piece = 0; piece < cfg.expectedGroups * cfg.groupSize; piece++) {
        const crate = Math.floor(piece / cfg.groupSize);
        if (stage) {
          stage.apply({ kind: 'grab', unitId: unitId(piece) });
          stage.apply({ kind: 'drop', unitId: unitId(piece), targetId: containerId(crate) });
        } else model.placeInCrate(piece, crate);
        yield;
      }
      proxies?.refresh();
    },
    shell,
    host,
    classify: () => model.classifyCommit(task.unknownSlot),
    onIncorrectFirst: () => {
      // The consequence stays in the world: the cart does not roll. No red,
      // no cross, no disappointed animal.
      shell.promptCaption(cfg.allowRemainder ? 'minigame.grouping.fullOnly' : 'minigame.stage.cartWaits');
    },
    onIncomplete: () => {
      // The lever is always pullable, so a not-yet-finished load lands here.
      // It is a state of the farm, not a mistake: say what the cart is waiting
      // for and leave the child's arrangement exactly as it is.
      if (cfg.allowRemainder) shell.promptCaption('minigame.grouping.fullOnly');
      else shell.promptCaption('minigame.stage.cartNotLoaded', { n: model.poolCount() });
    },
    // The full crates (or pails) get their lids, gather on a cart and roll off.
    // A leftover in the source stays where it is.
    payoff: () => {
      if (!stage?.playOutcome) return null;
      const loadIds = [...modelCrateOf]
        .filter(([, index]) => (model.state().crates[index]?.length ?? 0) === cfg.groupSize)
        .map(([id]) => id);
      if (loadIds.length === 0) return null;
      if (host.reducedMotion) stage.setReducedMotion(true);
      return {
        play: () => stage.playOutcome!({ kind: 'cart', loadIds, lidSound: 'stage.latch', rollSound: 'stage.lever' }),
        skip: () => stage.skipOutcome?.(),
      };
    },
    bridge: () => {
      if (cfg.allowRemainder && model.poolCount() > 0) {
        shell.promptCaption('minigame.grouping.remainder.basket', { n: model.poolCount() });
      }
      return { spec: makeBridgeSpec(), sceneGroupEls: [] };
    },
    extras: () => ({
      undoCount: model.undoCount,
      firstStableState,
      commitmentType: 'cart-lever',
      revisionsBeforeCommit,
    }),
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: (ids) => shell.highlight(ids),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      if (cfg.allowRemainder && model.poolCount() <= cfg.expectedLeftover) return;
      const piece = model.poolPieces()[0];
      if (piece === undefined || !stage) return;
      const target = firstUnfilledStageCrate();
      stage.apply({ kind: 'grab', unitId: unitId(piece) });
      stage.apply({ kind: 'drop', unitId: unitId(piece), targetId: target });
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      if (!stage) return;
      const spare = cfg.allowRemainder ? cfg.expectedLeftover : 0;
      let guard = cfg.total * 2;
      while (model.poolCount() > spare + 1 && guard-- > 0) {
        const piece = model.poolPieces()[0];
        if (piece === undefined) break;
        const target = firstUnfilledStageCrate();
        stage.apply({ kind: 'grab', unitId: unitId(piece) });
        stage.apply({ kind: 'drop', unitId: unitId(piece), targetId: target });
      }
    },
    setScaffolds: (p) => {
      shell.applyScaffolds(p);
      stage?.setAffordances(affordancesFor(p));
    },
    restoreState: () => {
      if (model.silentRestore()) {
        reflectCrates();
        proxies?.refresh();
        syncCommitAvailability();
      }
    },
  };

  function firstUnfilledStageCrate(): string {
    const crates = model.state().crates;
    for (const [stageId, modelIdx] of modelCrateOf) {
      if ((crates[modelIdx]?.length ?? 0) < cfg.groupSize) return stageId;
    }
    for (let i = 0; i < crateCount; i++) {
      if (!modelCrateOf.has(containerId(i))) return containerId(i);
    }
    return containerId(0);
  }

  syncCommitAvailability();

  return {
    feedback,
    pause: () => shell.pause(),
    resume: () => shell.resume(),
    destroy: () => {
      if (committed) return;
      committed = true;
      actionLabel?.destroy();
      proxies?.destroy();
      stage?.destroy();
      shell.destroy();
    },
    serialize,
  };
}

export const cratePackingMinigame: MinigameModule = {
  id: 'group-making',
  usesStage: true,
  mount,
};
