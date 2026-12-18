/**
 * egg-room view — collecting eggs, in the coop.
 *
 * An egg tray with rows and places. Unlike packing or sharing, there is nothing
 * to carry: the child sets eggs down where they want them, and the shape of
 * what they build IS the answer. That is why arrays get their own stage rather
 * than being forced through containers-with-a-capacity.
 *
 * The model owns the arrangement and checks the quantity named in the prompt.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { ArrayBuilderModel } from '../models/array-builder-model';
import type { SerializedArrayBuilder } from '../models/array-builder-model';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { groupingEquation, sharingEquation, type BridgeSpec } from '../shared/equation-bridge';
import { arraySetup } from '../shared/task-config';
import {
  resolvePromptKey,
  pieceLabelKey,
  piecesWord,
  isNeutralRung,
  stageKindFor,
} from '../shared/view-common';
import { cellId, parseCell } from '@world/stage/gridStage';
import { mountGridProxies } from '@ui/stage-a11y/gridProxies';
import { mountActionLabel } from '../shared/action-label';

const LID_ID = 'lid';

/**
 * Direct-answer route (P2): place `n` eggs in reading order, starting from
 * wherever the tray currently stands. Cells already filled are left alone;
 * only empty ones are added, in row-major order, until the tray holds `n`
 * or the grid runs out of room — the same reading order `demonstrateAll`
 * uses to show the worked solution.
 */
export function applyDirectAnswer(model: ArrayBuilderModel, n: number): void {
  const cfg = model.config;
  let total = model.totalCount();
  for (let r = 0; r < cfg.gridRows && total < n; r++) {
    for (let c = 0; c < cfg.gridCols && total < n; c++) {
      if (!model.isFilled(r, c) && model.setCell(r, c, true).accepted) total++;
    }
  }
}

function mount(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  resumeState?: unknown,
): MinigameHandle {
  const setup = arraySetup(task);
  // The tray is bigger than the answer needs, so its size never announces the
  // rectangle the child is meant to build.
  const gridRows = Math.max(setup.rows, 4) + 1;
  const gridCols = Math.max(setup.cols, 4) + 1;
  // The saved task names the unknown even when the tray predates that field.
  // Keep all the child's cells when resuming it.
  const question = { asked: setup.asked, orientationFixed: setup.orientationFixed };
  const model = resumeState
    ? ArrayBuilderModel.restore({
        ...(resumeState as SerializedArrayBuilder),
        config: { ...(resumeState as SerializedArrayBuilder).config, ...question },
      })
    : new ArrayBuilderModel({
        targetTotal: setup.total,
        targetRows: setup.rows,
        targetCols: setup.cols,
        gridRows,
        gridCols,
        ...question,
      });
  const grid = host.grid;

  const promptKey = resolvePromptKey(
    task,
    task.unknownSlot === 'total' ? 'minigame.array.prompt.total' : 'minigame.array.prompt.build',
  );
  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    commitKey: 'minigame.array.commit',
    promptKey,
    promptSlots: {
      total: setup.total,
      rows: setup.rows,
      cols: setup.cols,
      ...task.promptSlots,
    },
    // Neutral tokens in the tray carry the bridge line with them (G-15).
    ...(isNeutralRung(task)
      ? { bridgeKey: 'minigame.fading.standFor' as const, bridgeSlots: { pieces: piecesWord(host, task) } }
      : {}),
  });

  let firstStableState: unknown | null = null;
  let revisionsBeforeCommit = 0;

  const cfg = model.config;
  grid?.setLayout({
    rows: cfg.gridRows,
    cols: cfg.gridCols,
    lidId: LID_ID,
    // The moulded cups say how long a row is, so they are scaffold-gated
    // exactly like the crate slots.
    showCups: shell.scaffolds.ghostSlots === 'full',
    // The props follow the words (decision N-10): a feed-tray or water-rack
    // array must not build up out of white eggs. At the neutral rung the
    // cells build plain tokens instead, owned by the bridge line (G-15).
    kind: stageKindFor(task),
  });

  function syncCells(): void {
    grid?.setCells(model.state().cells);
  }

  const proxies = grid
    ? mountGridProxies({
        grid,
        root: shell.scene,
        label: (id) => labelFor(id),
        noteMode: (via) => shell.interaction.noteMode(via),
      })
    : null;

  // "How do I finish?" — the lid is a plain board in front of the tray.
  const actionLabel = grid
    ? mountActionLabel({
        host,
        root: shell.scene,
        rectOf: () => grid.rectOf(LID_ID),
        labelKey: 'minigame.stage.action.lid',
      })
    : null;

  function labelFor(id: string): string {
    if (id === LID_ID) return host.t('minigame.stage.trayLid');
    const cell = parseCell(id);
    if (!cell) return id;
    // Speaks the task's own item word rather than always announcing an egg
    // (decision N-10) — a water-rack cell says what it actually holds.
    const filled = model.isFilled(cell.row, cell.col)
      ? host.t('minigame.stage.trayCellFilled', { item: host.t(pieceLabelKey(task)) })
      : '';
    return host.t('minigame.stage.trayCell', {
      row: cell.row + 1,
      col: cell.col + 1,
      filled,
    });
  }

  if (grid) {
    grid.on('toggled', ({ row, col, via }) => {
      // The canvas can still receive taps while the DOM controls are inert.
      if (shell.scene.inert) return;
      if (row === undefined || col === undefined) return;
      if (via === 'pointer') shell.interaction.noteMode('tapToPlace');
      if (!model.toggle(row, col).accepted) {
        shell.recordRejection();
        return;
      }
      revisionsBeforeCommit++;
      shell.markActivity();
      syncCells();
      proxies?.refresh();
      shell.setCommitEnabled(model.canCommit());
    });

    grid.on('stable', () => {
      if (firstStableState === null) firstStableState = model.state().cells.map((r) => [...r]);
    });

    grid.on('lid', () => shell.requestCommit());
  }

  syncCells();

  shell.onUndo(() => {
    if (!model.undo()) return;
    shell.noteUndo();
    syncCells();
    proxies?.refresh();
    shell.setCommitEnabled(model.canCommit());
  });
  shell.setSerializer(() => model.serialize());
  shell.onScaffoldsApplied((p) => grid?.setShowCups(p.ghostSlots === 'full'));

  function makeBridgeSpec(): BridgeSpec {
    const rect = model.rectangle();
    const rows = rect?.rows ?? 0;
    const cols = rect?.cols ?? 0;
    return {
      groups: Array.from({ length: rows }, () => ({ size: cols })),
      remainder: 0,
      captionKey: 'minigame.bridge.rowsOf',
      captionSlots: { rows, cols },
      ...(setup.asked === 'cols'
        ? sharingEquation(setup.asked, rows * cols, rows, cols)
        : groupingEquation(setup.asked, rows, cols)),
    };
  }

  // Play-out and help both need to remove stray pieces. The worked example
  // leaves one place for the keeper even if they already filled that cell.
  function* trayChanges(leaveLast: boolean) {
    for (let r = 0; r < cfg.gridRows; r++) {
      for (let c = 0; c < cfg.gridCols; c++) {
        const last = r === setup.rows - 1 && c === setup.cols - 1;
        const filled = r < setup.rows && c < setup.cols && !(leaveLast && last);
        if (model.isFilled(r, c) !== filled) yield [r, c, filled] as const;
      }
    }
  }

  attachCommitFlow({
    *complete() {
      for (const change of trayChanges(false)) {
        model.setCell(...change);
        syncCells();
        yield;
      }
      proxies?.refresh();
    },
    shell,
    host,
    classify: () => model.classifyCommit(),
    onIncorrectFirst() {
      // Point back to a given quantity without naming the missing one.
      const rect = model.rectangle();
      if (!rect) shell.promptCaption('minigame.stage.trayGaps');
      else if (setup.asked !== 'rows' && rect.rows !== setup.rows)
        shell.promptCaption('minigame.stage.trayRows', { rows: setup.rows });
      else if (setup.asked !== 'cols' && rect.cols !== setup.cols)
        shell.promptCaption('minigame.stage.trayEach', { cols: setup.cols });
      else shell.promptCaption('minigame.stage.trayWhole', { total: setup.total });
    },
    onIncomplete: () => shell.promptCaption('minigame.stage.trayNotReady'),
    bridge: () => ({ spec: makeBridgeSpec(), sceneGroupEls: [] }),
    // The lid is shut, the tray gives one proud bounce and a hen pops up behind
    // it. At the neutral rung the tokens keep their plain look to the end, so
    // no hen comes.
    payoff: () => {
      if (!grid?.playOutcome || stageKindFor(task) !== 'egg') return null;
      if (host.reducedMotion) grid.setReducedMotion(true);
      return {
        play: () => grid.playOutcome!({ kind: 'hen', modelId: 'chicken', voice: 'chicken-cluck' }),
        skip: () => grid.skipOutcome?.(),
      };
    },
    extras: () => ({
      undoCount: model.undoCount,
      firstStableState,
      commitmentType: 'tray-lid',
      revisionsBeforeCommit,
    }),
  });

  function demonstrate(all: boolean): void {
    for (const change of trayChanges(all)) {
      model.setCell(...change);
      if (!all) break;
    }
    syncCells();
    proxies?.refresh();
  }

  const feedback: MinigameFeedbackHooks = {
    highlight: (ids) => shell.highlight(ids),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      demonstrate(false);
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      demonstrate(true);
    },
    setScaffolds: (p) => {
      shell.applyScaffolds(p);
      grid?.setShowCups(p.ghostSlots === 'full');
    },
    restoreState: () => {
      if (model.silentRestore()) {
        syncCells();
        proxies?.refresh();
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
      grid?.destroy();
      shell.destroy();
    },
    serialize: () => model.serialize(),
  };
}

export const eggRoomMinigame: MinigameModule = {
  id: 'array-builder',
  usesGrid: true,
  mount,
};

export { cellId };
