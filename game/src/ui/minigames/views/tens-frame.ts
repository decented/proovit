/**
 * tens-frame view — nest-box bonds, in a farmyard frame.
 *
 * A frame of `capacity` cells (2 rows, laid out 2x5 for bonds-to-10 or 2x10
 * for bonds-to-20): `have` are already filled and fixed — the child never
 * touches those — the rest are empty and waiting. Two commit paths, both
 * always open: tap the empty cells to fill them
 * one by one (count-on, order-independent — the beads-rail pattern), or
 * state the missing count directly on the keypad. Neither path is gated
 * behind the other.
 *
 * TensFrameModel is untouched. This file only translates.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { TensFrameModel } from '../models/tens-frame-model';
import type { SerializedTensFrame } from '../models/tens-frame-model';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { itemArt, hasItemArt } from '../shared/item-art';
import { applyScene } from '../shared/scene-art';
import { placeForItem, availableWidth } from '../shared/vessel-art';
import { hopFrom, createHopCues } from '../shared/hop-fx';
import {
  resolvePromptKey,
  isNeutralRung,
  piecesWord,
  stageKindFor,
} from '../shared/view-common';
import { framedIn, pictureUrl } from '../art/pictures';
import { feel } from '@tuning/index';
import { pillPrimary, pillSecondary, woodRim } from '../shared/chrome-css';

const STYLE_ID = 'tens-frame-styles';

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.tf-scene { position: absolute; inset: 0; pointer-events: auto; box-sizing: border-box; overflow: hidden; }
.tf-stage {
  position: absolute; inset: 0; overflow-x: hidden; overflow-y: auto; box-sizing: border-box;
  display: flex; flex-wrap: wrap; align-content: safe center; align-items: center; justify-content: center;
  gap: 14px 30px; padding: 14px 12px 18px;
}
.tf-board { position: relative; display: flex; flex-direction: column; align-items: center; gap: 12px; padding-top: 22px; max-width: 100%; }
.tf-commitrow { flex: 1 0 100%; display: flex; justify-content: center; position: sticky; bottom: -4px; z-index: 6; pointer-events: none; }
.tf-commitrow .mg-foot { pointer-events: auto; position: static; }
.tf-panel { display: flex; flex-direction: column; align-items: center; gap: 12px; max-width: 100%; }
/* The prompt count hangs on the box like a hand-painted sign. */
.tf-sign { position: absolute; top: 0; left: 50%; transform: translateX(-50%); z-index: 4; white-space: nowrap; }
/* The box: a big, handsome piece of the farm's own kit, in cells of --tf-cell. */
.tf-frame {
  --tf-wood: ${p.woodDark};
  position: relative; display: grid; gap: 6px; padding: 14px; border-radius: 14px; max-width: 100%;
  grid-template-columns: repeat(var(--tf-cols, 5), var(--tf-cell, 64px));
  border: 6px solid transparent; filter: drop-shadow(0 8px 8px rgb(40 24 8 / 0.4));
}
.tf-cell {
  width: var(--tf-cell, 64px); height: var(--tf-cell, 64px); padding: 0; cursor: pointer; position: relative;
  border-radius: 8px; border: 0; background: center / 100% 100% no-repeat;
  touch-action: manipulation; transition: transform 100ms ease-out;
}
.tf-cell--have { cursor: default; }
@media (hover: hover) { .tf-cell:not(.tf-cell--have):hover { transform: translateY(-2px); } }
.tf-cell:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; }
/* The item sitting in its cell: the thing itself, large. An empty cell stays an empty compartment. */
.tf-cell-icon {
  position: absolute; inset: 2px; display: none; align-items: center; justify-content: center;
}
.tf-cell-icon svg { width: 100%; height: 100%; filter: drop-shadow(0 1.5px 1px rgb(30 16 4 / 0.4)); }
.tf-cell--have .tf-cell-icon, .tf-cell--filled .tf-cell-icon { display: flex; }

/* The nest box: a timber frame of straw-bedded cubbyholes. */
.tf-frame--nest { ${framedIn('panel-wood', 20)} }
.tf-frame--nest .tf-cell { background-image: ${pictureUrl('cell-nest')}; }
/* The feed tray: galvanised, with a round well for every portion. */
.tf-frame--tray { ${framedIn('panel-metal', 28)} }
.tf-frame--tray .tf-cell { border-radius: 50%; background-image: ${pictureUrl('cell-metal')}; }
/* The bottle crate: moulded blue plastic, a bay for each bottle. */
.tf-frame--crate { ${framedIn('panel-blue', 24)} }
.tf-frame--crate .tf-cell { background-image: ${pictureUrl('cell-blue')}; }
/* The straw rack: slatted bays of timber, a bundle to a bay. */
.tf-frame--rack { ${framedIn('panel-wood', 20)} }
.tf-frame--rack .tf-cell { border-radius: 2px; background-image: ${pictureUrl('cell-rack')}; }
.tf-pop { animation: none; }
.tf-count {
  font-size: 24px; font-weight: 800; color: ${p.uiInk}; min-width: 3ch; text-align: center;
  padding: 2px 16px; border-radius: 12px; background: ${p.uiPanel}; border: 2px solid ${p.woodLight};
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.14);
}
/* The keypad: a chalk slate over a wooden board of keys. */
.tf-keyboard {
  display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 12px;
  border: 4px solid transparent; ${framedIn('panel-wood', 20, 14)} filter: drop-shadow(0 6px 8px rgb(40 24 8 / 0.4));
}
.tf-keys { display: grid; grid-template-columns: repeat(4, ${feel.interaction.proxyMinTargetPx}px); gap: 8px; justify-content: center; }
.tf-keys--wide { grid-template-columns: repeat(6, ${feel.interaction.proxyMinTargetPx}px); }
.tf-key {
  min-width: ${feel.interaction.proxyMinTargetPx}px;
  min-height: ${feel.interaction.proxyMinTargetPx}px;
  font-size: 22px; font-weight: 700;
  ${pillSecondary(p)} cursor: pointer;
}
.tf-key:active { transform: translateY(2px); box-shadow: 0 1px 0 ${woodRim(p)}; }
.tf-key:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; }
.tf-slate {
  padding: 6px 18px; border-radius: 6px; color: #f2efe6; width: 100%;
  border: 8px solid transparent; ${framedIn('slate', 14, 9)}
  font-size: 28px; font-weight: 700; min-width: 3ch; text-align: center;
}
.tf-commit {
  min-height: ${feel.interaction.proxyMinTargetPx}px; padding: 12px 26px;
  font: inherit; ${pillPrimary(p)}
  font-size: 18px; cursor: pointer;
}
`;
  document.head.appendChild(style);
}

/**
 * Item art for a filled cell — the props follow the words (decision N-10):
 * a real carrot, egg, jug, scoop of feed, straw bale or heap of grain,
 * whichever the task's own item kind actually is. The pictures come from the
 * shared item-art source so they match the bench and the scale exactly.
 */
function cellItemSvg(itemKind: string | undefined): string {
  const p = feel.palette;
  if (itemKind === 'token') {
    // The neutral rung (fading ladder): a plain counter, matching the shared
    // piece factory's neutral disc — the bridge line says what it stands for.
    return itemArt('neutral');
  }
  if (hasItemArt(itemKind)) return itemArt(itemKind);
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18c0-7 4-12 8-12s8 5 8 12z" fill="${p.woodDark}" opacity="0.85"/></svg>`;
}

/** The kit each job counts into: a nest box, a feed tray, a bottle crate, a straw rack. */
function frameStyleFor(itemKind: string | undefined): 'nest' | 'tray' | 'crate' | 'rack' {
  switch (itemKind) {
    case 'egg':
    case 'chick':
      return 'nest';
    case 'jug':
    case 'water-scoop':
      return 'crate';
    case 'straw-bundle':
    case 'bedding-bale':
    case 'bale':
      return 'rack';
    default:
      return 'tray';
  }
}

/**
 * The frame's own words, where the story asks in words of its own. The
 * headcount says "I can see 8 under the lamp. How many are still out?", so
 * its sign and its answer question say the same, not "8 already in" and
 * "How many more are needed?", and its button and nudge are about chicks, not
 * a box to fill. Every other kind keeps the frame's wording.
 */
const STORY_WORDS: Readonly<Record<string, { given: string; question: string; commit: string; notFull: string }>> = {
  chick: {
    given: 'minigame.tensFrame.given.chick',
    question: 'minigame.tensFrame.question.chick',
    commit: 'minigame.tensFrame.commit.chick',
    notFull: 'minigame.tensFrame.notFull.chick',
  },
};

interface TensFrameSetup {
  capacity: number;
  have: number;
}

function tensFrameSetup(task: ValidatedTaskInstance): TensFrameSetup {
  const v = task.variables;
  const capacity = typeof v.capacity === 'number' ? v.capacity : 10;
  const have = typeof v.have === 'number' ? v.have : 0;
  return { capacity, have };
}

function mount(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  resumeState?: unknown,
): MinigameHandle {
  ensureStyles();
  const setup = tensFrameSetup(task);
  const model = resumeState
    ? TensFrameModel.restore(resumeState as SerializedTensFrame)
    : new TensFrameModel({ capacity: setup.capacity, have: setup.have });
  const cfg = model.config;
  const words = STORY_WORDS[task.scenarioBinding.itemKind ?? ''];

  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    commitKey: words?.commit ?? 'minigame.tensFrame.commit',
    promptKey: resolvePromptKey(task, 'minigame.tensFrame.prompt.missing'),
    promptSlots: { capacity: cfg.capacity, have: cfg.have, ...task.promptSlots },
    ...(words ? { questionKey: words.question } : {}),
    // Neutral counters in the frame carry the bridge line with them (G-15).
    ...(isNeutralRung(task)
      ? { bridgeKey: 'minigame.fading.standFor' as const, bridgeSlots: { pieces: piecesWord(host, task) } }
      : {}),
  });

  let firstStableState: unknown | null = null;
  let revisionsBeforeCommit = 0;
  let stableTimer: ReturnType<typeof setTimeout> | null = null;
  let entry = '';

  const scene = document.createElement('div');
  scene.className = 'tf-scene';
  scene.style.position = 'absolute'; // applyScene would otherwise make it relative
  // A place, not a worksheet: the egg box is in the coop, the rest in the barn.
  const jobKind = task.scenarioBinding.itemKind;
  applyScene(scene, placeForItem(jobKind));
  const stage = document.createElement('div');
  stage.className = 'tf-stage';
  scene.appendChild(stage);
  const hopCues = createHopCues(host);

  const given = document.createElement('div');
  given.className = 'tf-sign mg-sign';
  given.textContent = host.t(words?.given ?? 'minigame.tensFrame.given', { n: cfg.have });

  // ---- the frame: `have` fixed cells + `missing` tappable cells -----------
  // Two rows by default (2x5 for bonds-to-10, 2x10 for bonds-to-20). Where the
  // room is too narrow for cells a child can press, five to a row and more rows.
  const roomW = availableWidth(shell.scene, 24);
  const frameChrome = 2 * (14 + 6) + 6;
  let cols = Math.max(1, Math.ceil(cfg.capacity / 2));
  const cellFor = (n: number): number => Math.floor((roomW - frameChrome - (n - 1) * 6) / n);
  if (cellFor(cols) < 48) cols = 5;
  // Beside the keypad when the cells can still be pressed comfortably (48 px
  // or more); otherwise the cells take the full width and the keypad stacks below.
  const sideCell = Math.floor((roomW - 330 - frameChrome - (cols - 1) * 6) / cols);
  const sideBySide = sideCell >= 48;
  const cell = Math.max(48, Math.min(64, sideBySide ? sideCell : cellFor(cols)));
  const frame = document.createElement('div');
  frame.className = `tf-frame tf-frame--${frameStyleFor(jobKind)}`;
  frame.style.setProperty('--tf-cols', String(cols));
  frame.style.setProperty('--tf-cell', `${cell}px`);
  // Bonds-to-20 reads as two five-a-side nest boxes rather than one long row.
  const split = cols === 10;
  frame.classList.toggle('tf-frame--split', split);
  if (split) frame.style.gridTemplateColumns = `repeat(5, var(--tf-cell)) 14px repeat(5, var(--tf-cell))`;

  const itemKind = stageKindFor(task);
  const emptyCells: HTMLButtonElement[] = [];
  for (let i = 0; i < cfg.capacity; i++) {
    const cellIndex = i - cfg.have; // index within the EMPTY region, or negative for `have`
    const b = document.createElement('button');
    b.type = 'button';
    if (i < cfg.have) {
      b.className = 'tf-cell tf-cell--have';
      b.disabled = true;
      b.setAttribute('aria-hidden', 'true');
    } else {
      b.className = 'tf-cell';
      b.setAttribute('aria-label', host.t('minigame.tensFrame.cell', { n: cellIndex + 1 }));
      b.addEventListener('click', () => {
        shell.interaction.noteMode('tapToPlace');
        if (model.tapCell(cellIndex).accepted) changed();
        else shell.recordRejection();
      });
      emptyCells.push(b);
    }
    if (split) b.style.gridColumn = String((i % 10) + 1 + (i % 10 >= 5 ? 1 : 0));
    const icon = document.createElement('span');
    icon.className = 'tf-cell-icon';
    icon.innerHTML = cellItemSvg(itemKind);
    b.appendChild(icon);
    frame.appendChild(b);
  }

  const count = document.createElement('div');
  count.className = 'tf-count';

  // ---- keypad: always open, never gated behind the cells ------------------
  const slate = document.createElement('div');
  slate.className = 'tf-slate';
  const keys = document.createElement('div');
  keys.className = 'tf-keys';
  if (!sideBySide && roomW >= 560) keys.classList.add('tf-keys--wide');
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '⌫']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tf-key';
    b.textContent = k;
    b.setAttribute('aria-label', k === '⌫' ? host.t('minigame.tensFrame.delete') : k);
    b.addEventListener('click', () => {
      shell.interaction.noteMode('tapToPlace');
      if (k === '⌫') entry = entry.slice(0, -1);
      else if (entry.length < 2) entry += k;
      const typed = entry === '' ? null : Number(entry);
      if (typed !== null && model.setTyped(typed).accepted) changed();
      renderSlate();
    });
    keys.appendChild(b);
  }

  const commit = document.createElement('button');
  commit.type = 'button';
  commit.className = 'tf-commit';
  commit.textContent = host.t(words?.commit ?? 'minigame.tensFrame.commit');
  commit.addEventListener('click', () => shell.requestCommit());

  const board = document.createElement('div');
  board.className = 'tf-board';
  board.append(given, frame, count);
  const keyboard = document.createElement('div');
  keyboard.className = 'tf-keyboard';
  keyboard.append(slate, keys);
  const panel = document.createElement('div');
  panel.className = 'tf-panel';
  panel.append(keyboard);
  const commitRow = document.createElement('div');
  commitRow.className = 'tf-commitrow';
  const commitFoot = document.createElement('div');
  commitFoot.className = 'mg-foot';
  commitFoot.appendChild(commit);
  commitRow.appendChild(commitFoot);
  stage.append(board, panel, commitRow);
  shell.scene.appendChild(scene);

  let shownFilled = model.state().filled;
  function render(): void {
    const filled = model.state().filled;
    emptyCells.forEach((b, i) => {
      b.classList.toggle('tf-cell--filled', i < filled);
      b.setAttribute('aria-pressed', String(i < filled));
    });
    count.textContent = host.t('minigame.tensFrame.count', { n: filled });
    shell.setCommitEnabled(model.canCommit());
    // An item pops into each cell that has just been filled (cosmetic).
    if (filled > shownFilled) {
      for (let i = shownFilled; i < filled; i++) {
        const icon = emptyCells[i]?.querySelector<HTMLElement>('.tf-cell-icon');
        if (!icon) continue;
        const r = icon.getBoundingClientRect();
        hopFrom(icon, new DOMRect(r.left + r.width * 0.2, r.top - r.height * 0.7, r.width * 0.6, r.height * 0.6), {
          reduced: host.reducedMotion,
          arcPx: 0,
          durationMs: feel.hop.popMs,
        });
      }
      hopCues.land(jobKind);
    }
    shownFilled = filled;
  }

  function renderSlate(): void {
    slate.textContent = entry === '' ? '—' : entry;
  }

  function changed(): void {
    revisionsBeforeCommit++;
    shell.markActivity();
    render();
    if (stableTimer) clearTimeout(stableTimer);
    stableTimer = setTimeout(() => {
      if (firstStableState === null) firstStableState = model.state().filled;
    }, feel.interaction.stableStateMs);
  }

  shell.onUndo(() => {
    if (!model.undo()) return;
    shell.noteUndo();
    entry = '';
    renderSlate();
    render();
  });
  shell.setSerializer(() => model.serialize());

  attachCommitFlow({
    *complete() {
      while (model.state().filled < model.missing) {
        model.setTyped(model.state().filled + 1);
        render();
        yield;
      }
      entry = String(model.missing);
      renderSlate();
    },
    shell,
    host,
    classify: () => model.classifyCommit(),
    onIncorrectFirst: () => shell.promptCaption(words?.notFull ?? 'minigame.tensFrame.notFull'),
    onIncomplete: () => shell.promptCaption(words?.notFull ?? 'minigame.tensFrame.notFull'),
    bridge: () => null, // a stated/tapped count has no manipulative to morph
    extras: () => ({
      firstStableState,
      commitmentType: entry !== '' ? 'slate-pinned' : 'cells-tapped',
      revisionsBeforeCommit,
    }),
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: () => count.classList.add('mg-highlight'),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      const next = emptyCells.find((_, i) => i >= model.state().filled);
      next?.click();
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      const target = Math.max(0, model.missing - 1);
      if (model.setTyped(target).accepted) changed();
    },
    setScaffolds: (p) => shell.applyScaffolds(p),
    restoreState: () => {
      if (model.silentRestore()) render();
    },
  };

  render();
  renderSlate();

  return {
    feedback,
    pause: () => shell.pause(),
    resume: () => shell.resume(),
    destroy: () => {
      if (stableTimer) clearTimeout(stableTimer);
      scene.remove();
      shell.destroy();
    },
    serialize: () => model.serialize(),
  };
}

export const tensFrameMinigame: MinigameModule = { id: 'tens-frame', mount };
