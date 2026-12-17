/**
 * tray-tens view — the packing bench, in trays of ten.
 *
 * Two directions, one bench:
 *
 *   decompose — a raw total is given (spoken in the prompt bar). The child
 *     fills full trays and sets the loose count with two steppers, then
 *     packs it up — both numbers are read together at commit.
 *   compose   — trays and loose are given (one crate, or two side by side
 *     for a compare task). The child types the total on a keypad.
 *
 * TrayTensModel is untouched. This file only translates.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { TrayTensModel } from '../models/tray-tens-model';
import type { SerializedTrayTens, TrayTensDirection } from '../models/tray-tens-model';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { itemArt, hasItemArt } from '../shared/item-art';
import { resolvePromptKey, isNeutralRung, piecesWord } from '../shared/view-common';
import { applyScene } from '../shared/scene-art';
import { placeForItem, availableWidth } from '../shared/vessel-art';
import { hopFrom, createHopCues } from '../shared/hop-fx';
import { framedIn, picture, pictureUrl } from '../art/pictures';
import { feel } from '@tuning/index';
import { pillPrimary, pillSecondary, woodRim } from '../shared/chrome-css';

const STYLE_ID = 'tray-tens-styles';

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.tt-scene { position: absolute; inset: 0; pointer-events: auto; box-sizing: border-box; overflow: hidden; }
.tt-stage {
  position: absolute; inset: 0; overflow-x: hidden; overflow-y: auto; box-sizing: border-box;
  display: flex; flex-direction: column; align-items: center; justify-content: safe center;
  gap: 12px; padding: 12px 12px 16px;
}
/* The packing floor: the market van's load on one side, the trays on the other. */
.tt-floor { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 14px 26px; max-width: 100%; }
.tt-floor--side { flex-wrap: nowrap; width: 100%; }
.tt-floor--side > .tt-piles { flex: 1 1 0; min-width: 0; }
.tt-right { flex: none; display: flex; flex-direction: column; align-items: center; gap: 14px; }
.tt-commitrow { display: flex; justify-content: center; flex: none; position: sticky; bottom: -4px; z-index: 6; pointer-events: none; }
.tt-commitrow .mg-foot { pointer-events: auto; position: static; }
.tt-van { position: relative; flex: none; width: 200px; height: 112px; }
.tt-van svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.tt-given {
  font-weight: 800; color: ${p.uiInk}; text-align: center; font-size: 19px; line-height: 1.15;
}
.tt-van .tt-given {
  position: absolute; left: 12px; top: 22px; width: 118px; height: 52px; display: flex; align-items: center;
  justify-content: center; font-size: 22px; padding: 0 4px;
}
.tt-floor > .tt-given.mg-sign { align-self: center; }
/* Trays stand tidily side by side, a full one dropped in at a time, plus the
   one still being filled. Never interactive; the steppers/keypad are. */
.tt-piles { display: flex; gap: 26px; flex-wrap: wrap; justify-content: center; align-items: flex-end; max-width: 100%; }
.tt-pile { display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; justify-content: center; max-width: 100%; }
/* Two crates to compare: each on its own mat, one above the other, so which is which is plain. */
.tt-piles--compare { flex-direction: column; gap: 10px; align-items: center; }
.tt-piles--compare .tt-pile {
  width: 100%;
  padding: 8px 12px 12px; border-radius: 14px; background: rgb(255 255 255 / 0.4);
  border: 3px solid rgb(255 255 255 / 0.55); box-shadow: 0 3px 10px rgb(40 24 8 / 0.18);
}
.tt-tray {
  position: relative; padding: 8px; flex: none; border: 3px solid transparent; ${framedIn('panel-pulp', 14, 12)}
  display: grid; grid-template-columns: repeat(5, var(--tt-cell, 36px)); grid-template-rows: repeat(2, var(--tt-cell, 36px));
  gap: 4px; filter: drop-shadow(0 5px 5px rgb(40 24 8 / 0.38));
}
.tt-tray--crate { ${framedIn('panel-blue', 24, 13)} }
.tt-tray--metal { ${framedIn('panel-metal', 28, 15)} }
.tt-tray--wood { ${framedIn('panel-wood', 20, 11)} }
.tt-cell {
  border-radius: 50%; position: relative; background: ${pictureUrl('cell-pulp')} center / 100% 100% no-repeat;
  display: flex; align-items: center; justify-content: center;
}
.tt-tray--crate .tt-cell { border-radius: 5px; background-image: ${pictureUrl('cell-blue')}; }
.tt-tray--metal .tt-cell { background-image: ${pictureUrl('cell-metal')}; }
.tt-tray--wood .tt-cell { border-radius: 3px; background-image: ${pictureUrl('cell-rack')}; }
/* A filled cell shows the item itself in its well; an empty well stays an empty well. */
.tt-cell svg { width: 112%; height: 112%; flex: none; display: block; filter: drop-shadow(0 1px 1px rgb(30 16 4 / 0.4)); }
.tt-tray--current { box-shadow: 0 0 0 3px rgb(255 255 255 / 0.75); border-radius: 12px; }
/* The steppers/keypad sit on a wooden panel, not floating over the yard. */
.tt-panel {
  padding: 12px 18px; border-radius: 14px;
  border: 4px solid transparent; ${framedIn('panel-wood', 20, 14)} filter: drop-shadow(0 6px 8px rgb(40 24 8 / 0.4));
}
.tt-steppers { display: flex; flex-wrap: wrap; gap: 22px; justify-content: center; }
.tt-stepper { display: flex; flex-direction: column; align-items: center; gap: 8px; }
.tt-stepper-row { display: flex; align-items: center; gap: 10px; }
.tt-stepper-btn {
  min-width: ${feel.interaction.proxyMinTargetPx}px;
  min-height: ${feel.interaction.proxyMinTargetPx}px;
  ${pillSecondary(p)} font-size: 22px; font-weight: 700; cursor: pointer;
}
.tt-stepper-btn:disabled { opacity: 0.4; cursor: default; }
.tt-stepper-btn:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; }
.tt-stepper-value {
  min-width: 9ch; text-align: center; font-size: 28px; font-weight: 800; color: ${p.uiInk};
}
.tt-slate {
  padding: 6px 22px; border-radius: 6px; color: #f2efe6; width: 100%;
  border: 8px solid transparent; ${framedIn('slate', 14, 9)}
  font-size: 32px; font-weight: 700; min-width: 4ch; text-align: center;
}
.tt-keyboard { display: flex; flex-direction: column; align-items: center; gap: 10px; }
.tt-keys { display: grid; grid-template-columns: repeat(6, ${feel.interaction.proxyMinTargetPx}px); gap: 8px; justify-content: center; }
@media (max-width: 560px) { .tt-keys { grid-template-columns: repeat(4, ${feel.interaction.proxyMinTargetPx}px); } }
.tt-key {
  min-width: ${feel.interaction.proxyMinTargetPx}px;
  min-height: ${feel.interaction.proxyMinTargetPx}px;
  font-size: 22px; font-weight: 700;
  ${pillSecondary(p)} cursor: pointer;
}
.tt-key:active { transform: translateY(2px); box-shadow: 0 1px 0 ${woodRim(p)}; }
.tt-key:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; }
.tt-commit {
  min-height: ${feel.interaction.proxyMinTargetPx}px; padding: 12px 26px;
  font: inherit; ${pillPrimary(p)}
  font-size: 18px; cursor: pointer;
}
`;
  document.head.appendChild(style);
}

const TRAY_CAP = 10;

/**
 * What fills a cell: the item itself (shared item-art), or the plain counter
 * at the neutral rung. A kind with no picture keeps the old straw dot.
 */
type CellFill = string | null;

/** The tray each job packs into: an egg carton, a bottle crate, a feed tray, a slatted straw tray. */
type TrayStyle = 'carton' | 'crate' | 'metal' | 'wood';
function trayStyleFor(itemKind: string | undefined): TrayStyle {
  switch (itemKind) {
    case 'jug':
    case 'water-scoop':
      return 'crate';
    case 'scoop':
    case 'grain-handful':
    case 'carrot-piece':
      return 'metal';
    case 'straw-bundle':
    case 'bedding-bale':
    case 'bale':
      return 'wood';
    default:
      return 'carton';
  }
}

function buildTray(filled: number, current: boolean, fill: CellFill, style: TrayStyle): HTMLElement {
  const tray = document.createElement('div');
  tray.className = `tt-tray${style === 'carton' ? '' : ` tt-tray--${style}`}${current ? ' tt-tray--current' : ''}`;
  tray.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < TRAY_CAP; i++) {
    const cell = document.createElement('div');
    if (i < filled && fill !== null) {
      cell.className = 'tt-cell tt-cell--filled tt-cell--item';
      cell.innerHTML = fill;
    } else {
      cell.className = i < filled ? 'tt-cell tt-cell--filled' : 'tt-cell';
    }
    tray.appendChild(cell);
  }
  return tray;
}

/** Full trays side by side (a new one dropped in at the end of the row), plus,
 *  after them, the one tray still being filled. Purely presentational: the
 *  counts it draws come straight from whatever the caller already knows. */
function renderTrayPile(
  host: HTMLElement,
  fullCount: number,
  partialFilled: number | null,
  fill: CellFill,
  style: TrayStyle,
): HTMLElement[] {
  host.replaceChildren();
  const made: HTMLElement[] = [];
  for (let i = 0; i < fullCount; i++) {
    const tray = buildTray(TRAY_CAP, false, fill, style);
    made.push(tray);
    host.appendChild(tray);
  }
  if (partialFilled !== null) {
    const loose = buildTray(partialFilled, true, fill, style);
    made.push(loose);
    host.appendChild(loose);
  }
  return made;
}

/** The biggest cell (px) at which `cards` trays fit `availW` x `budgetH`. */
function fitCell(cards: number, availW: number, budgetH: number): number {
  for (let c = 52; c >= 24; c -= 2) {
    const tw = 5 * c + 16 + 16 + 6;
    const th = 2 * c + 4 + 16 + 6 + 4;
    const perRow = Math.max(1, Math.floor((availW + 12) / (tw + 12)));
    const rows = Math.ceil(Math.max(1, cards) / perRow);
    if (rows * th + (rows - 1) * 12 <= budgetH) return c;
  }
  return 24;
}

/** The market van that brought the supply: its load is a number on its side, never a heap of pictures. */
/** The market van. Its side board is where the order is written. */
function vanSvg(): string {
  const p = feel.palette;
  return (
    `<svg viewBox="0 0 200 112" aria-hidden="true" focusable="false">` +
    `<ellipse cx="100" cy="107" rx="94" ry="5" fill="rgb(0 0 0 / 0.22)"/><rect x="20" y="26" width="120" height="44" fill="${p.uiPanel}"/>` +
    `<image href="${picture('market-van')}" width="200" height="112" preserveAspectRatio="none"/></svg>`
  );
}

interface TrayTensSetup {
  direction: TrayTensDirection;
  trays: number;
  loose: number;
  total: number;
  maxTrays: number;
  /** A second, given-only crate — compare tasks only. */
  compareWith: { trays: number; loose: number } | null;
  /** Compare tasks: the asked crate is the far one, drawn second. */
  askedIsFar?: boolean;
  /** Decompose tasks: the number the question asks for. */
  asked?: 'trays' | 'loose';
}

function trayTensSetup(task: ValidatedTaskInstance): TrayTensSetup {
  const v = task.variables;
  if (typeof v.bTotal === 'number') {
    const num = (x: number | undefined): number => (typeof x === 'number' ? x : 0);
    // The near crate (a) is always drawn first, as the words name it first.
    // N-81: the far crate is sometimes the bigger one, and then it is the
    // crate whose total is asked.
    const near = { trays: num(v.aTrays), loose: num(v.aLoose), total: num(v.aTotal) };
    const far = { trays: num(v.bTrays), loose: num(v.bLoose), total: num(v.bTotal) };
    const asked = task.unknownSlot === 'bTotal' ? far : near;
    const other = asked === far ? near : far;
    return {
      direction: 'compose',
      trays: asked.trays,
      loose: asked.loose,
      total: asked.total || asked.trays * 10 + asked.loose,
      maxTrays: Math.max(near.trays, far.trays) + 3,
      compareWith: { trays: other.trays, loose: other.loose },
      askedIsFar: asked === far,
    };
  }
  const direction: TrayTensDirection = task.unknownSlot === 'total' ? 'compose' : 'decompose';
  const trays = typeof v.trays === 'number' ? v.trays : 0;
  const loose = typeof v.loose === 'number' ? v.loose : 0;
  const total = typeof v.total === 'number' ? v.total : trays * 10 + loose;
  const asked = task.unknownSlot === 'loose' ? 'loose' : 'trays';
  return { direction, trays, loose, total, maxTrays: Math.max(trays + 3, 9), compareWith: null, ...(direction === 'decompose' ? { asked } : {}) };
}

function mount(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  resumeState?: unknown,
): MinigameHandle {
  ensureStyles();
  const setup = trayTensSetup(task);
  // The asked number comes from the task, so a state saved before N-81
  // records the asked number too.
  const model = resumeState
    ? TrayTensModel.restore({
        ...(resumeState as SerializedTrayTens),
        config: { ...(resumeState as SerializedTrayTens).config, ...(setup.asked ? { asked: setup.asked } : {}) },
      })
    : new TrayTensModel({
        direction: setup.direction,
        trays: setup.trays,
        loose: setup.loose,
        total: setup.total,
        maxTrays: setup.maxTrays,
        ...(setup.asked ? { asked: setup.asked } : {}),
      });
  const cfg = model.config;
  const decompose = cfg.direction === 'decompose';

  const fallbackKey = decompose ? 'minigame.trayTens.prompt.decompose' : 'minigame.trayTens.prompt.compose';
  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    workingGroupSize: decompose ? undefined : 10,
    commitKey: 'minigame.trayTens.commit',
    promptKey: resolvePromptKey(task, fallbackKey),
    promptSlots: { trays: cfg.trays, loose: cfg.loose, total: cfg.total, ...task.promptSlots },
    // The tray dots are already uniform counters; at the neutral rung the
    // bridge line owns them out loud (G-15).
    ...(isNeutralRung(task)
      ? { bridgeKey: 'minigame.fading.standFor' as const, bridgeSlots: { pieces: piecesWord(host, task) } }
      : {}),
  });

  const trayKind = isNeutralRung(task) ? 'neutral' : task.scenarioBinding.itemKind;
  const cellFill: CellFill =
    trayKind === 'neutral' || hasItemArt(trayKind) ? itemArt(trayKind) : null;

  let firstStableState: unknown | null = null;
  let revisionsBeforeCommit = 0;
  let stableTimer: ReturnType<typeof setTimeout> | null = null;
  let entry = '';

  const scene = document.createElement('div');
  scene.className = 'tt-scene';
  scene.style.position = 'absolute'; // applyScene would otherwise make it relative
  // A place, not a worksheet: eggs are packed in the coop, the rest in the barn.
  applyScene(scene, placeForItem(task.scenarioBinding.itemKind));
  const stage = document.createElement('div');
  stage.className = 'tt-stage';
  scene.appendChild(stage);
  const hopCues = createHopCues(host);
  const trayStyle = trayStyleFor(task.scenarioBinding.itemKind);

  const given = document.createElement('div');
  given.className = 'tt-given';

  // ---- the pile: trays stacked, plus the one still being filled ------------
  const piles = document.createElement('div');
  piles.className = 'tt-piles';
  const pile = document.createElement('div');
  pile.className = 'tt-pile';
  piles.appendChild(pile);
  let comparePile: HTMLElement | null = null;
  if (setup.compareWith) {
    comparePile = document.createElement('div');
    comparePile.className = 'tt-pile';
    // The near crate stays first in the picture, as it is first in the words.
    if (setup.askedIsFar) piles.insertBefore(comparePile, pile);
    else piles.appendChild(comparePile);
    piles.classList.add('tt-piles--compare');
  }

  const roomW = availableWidth(shell.scene, 28);
  const compact = roomW < 520;
  let shownTrays = -1;
  let shownLoose = -1;
  /** Draws the trays as big as the count allows; a full tray that has just
   *  been added drops in, a loose item that has just been added pops (cosmetic). */
  function drawPiles(a: { trays: number; loose: number | null }, b: { trays: number; loose: number | null } | null): void {
    const cards = (x: { trays: number; loose: number | null }): number => x.trays + (x.loose === null ? 0 : 1);
    const stageH = shell.scene.clientHeight || 520;
    const budget = compact ? 330 : Math.max(130, stageH - (decompose ? 300 : 320));
    const side = !decompose && roomW >= 860 ? 400 : 0;
    const pileW = (b ? roomW - 40 : decompose ? roomW - 226 : roomW) - side;
    const half = b ? Math.max(100, (budget - 10) / 2) : budget;
    const cell = Math.min(fitCell(cards(a), pileW, half), b ? fitCell(cards(b), pileW, half) : 52);
    scene.style.setProperty('--tt-cell', `${cell}px`);
    const made = renderTrayPile(pile, a.trays, a.loose, cellFill, trayStyle);
    if (b && comparePile) renderTrayPile(comparePile, b.trays, b.loose, cellFill, trayStyle);
    if (!decompose) return;
    const first = shownTrays < 0;
    if (!first && a.trays > shownTrays) {
      const tray = made[a.trays - 1];
      if (tray) {
        const r = tray.getBoundingClientRect();
        hopFrom(tray, new DOMRect(r.left, r.top - feel.hop.dropFromPx, r.width, r.height), { reduced: host.reducedMotion, arcPx: 0, durationMs: feel.hop.dropMs });
      }
    } else if (!first && a.trays === shownTrays && (a.loose ?? 0) > shownLoose) {
      const looseTray = made[made.length - 1];
      const cellEl = looseTray?.children[(a.loose ?? 1) - 1] as HTMLElement | undefined;
      if (cellEl) {
        const r = cellEl.getBoundingClientRect();
        hopFrom(cellEl, new DOMRect(r.left + r.width * 0.2, r.top - r.height * 1.2, r.width * 0.6, r.height * 0.6), {
          reduced: host.reducedMotion,
          arcPx: 0,
          durationMs: feel.hop.popMs,
        });
      }
    }
    shownTrays = a.trays;
    shownLoose = a.loose ?? 0;
  }

  // ---- decompose: two steppers, read together ------------------------------
  const traysValue = document.createElement('div');
  const looseValue = document.createElement('div');
  const steppers = document.createElement('div');
  steppers.className = 'tt-steppers';
  let traysMinus: HTMLButtonElement | null = null;
  let traysPlus: HTMLButtonElement | null = null;
  let looseMinus: HTMLButtonElement | null = null;
  let loosePlus: HTMLButtonElement | null = null;

  if (decompose) {
    given.textContent = host.t('minigame.trayTens.given.total', { n: setup.total });

    const traysStepper = document.createElement('div');
    traysStepper.className = 'tt-stepper';
    const traysRow = document.createElement('div');
    traysRow.className = 'tt-stepper-row';
    traysMinus = document.createElement('button');
    traysMinus.type = 'button';
    traysMinus.className = 'tt-stepper-btn';
    traysMinus.textContent = '−';
    traysMinus.setAttribute('aria-label', host.t('minigame.trayTens.emptyTray'));
    traysMinus.addEventListener('click', () => {
      shell.interaction.noteMode('tapToPlace');
      if (model.adjustTrays(-1).accepted) changed();
      else shell.recordRejection();
    });
    traysValue.className = 'tt-stepper-value';
    traysPlus = document.createElement('button');
    traysPlus.type = 'button';
    traysPlus.className = 'tt-stepper-btn';
    traysPlus.textContent = '+';
    traysPlus.setAttribute('aria-label', host.t('minigame.trayTens.fillTray'));
    traysPlus.addEventListener('click', () => {
      shell.interaction.noteMode('tapToPlace');
      if (model.adjustTrays(1).accepted) {
        // Ten at once: the quick rising triplet marks a full tray packed.
        hopCues.named('mg.tray');
        changed();
      } else shell.recordRejection();
    });
    traysRow.append(traysMinus, traysValue, traysPlus);
    traysStepper.appendChild(traysRow);
    steppers.appendChild(traysStepper);

    const looseStepper = document.createElement('div');
    looseStepper.className = 'tt-stepper';
    const looseRow = document.createElement('div');
    looseRow.className = 'tt-stepper-row';
    looseMinus = document.createElement('button');
    looseMinus.type = 'button';
    looseMinus.className = 'tt-stepper-btn';
    looseMinus.textContent = '−';
    looseMinus.setAttribute('aria-label', host.t('minigame.trayTens.takeLoose'));
    looseMinus.addEventListener('click', () => {
      shell.interaction.noteMode('tapToPlace');
      if (model.adjustLoose(-1).accepted) changed();
      else shell.recordRejection();
    });
    looseValue.className = 'tt-stepper-value';
    loosePlus = document.createElement('button');
    loosePlus.type = 'button';
    loosePlus.className = 'tt-stepper-btn';
    loosePlus.textContent = '+';
    loosePlus.setAttribute('aria-label', host.t('minigame.trayTens.addLoose'));
    loosePlus.addEventListener('click', () => {
      shell.interaction.noteMode('tapToPlace');
      if (model.adjustLoose(1).accepted) changed();
      else shell.recordRejection();
    });
    looseRow.append(looseMinus, looseValue, loosePlus);
    looseStepper.appendChild(looseRow);
    steppers.appendChild(looseStepper);
  } else {
    const lines = [host.t('minigame.trayTens.given.pack', { trays: cfg.trays, loose: cfg.loose })];
    if (setup.compareWith) {
      lines.push(
        host.t('minigame.trayTens.given.pack', {
          trays: setup.compareWith.trays,
          loose: setup.compareWith.loose,
        }),
      );
    }
    if (setup.askedIsFar) lines.reverse();
    given.textContent = lines.join(' — ');
    // (drawn once the scene is in the page, below)
  }

  // ---- compose: keypad, always the direct-answer path for a total ---------
  const slate = document.createElement('div');
  slate.className = 'tt-slate';
  const keys = document.createElement('div');
  keys.className = 'tt-keys';
  if (!decompose) {
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '⌫']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tt-key';
      b.textContent = k;
      b.setAttribute('aria-label', k === '⌫' ? host.t('minigame.trayTens.delete') : k);
      b.addEventListener('click', () => {
        shell.interaction.noteMode('tapToPlace');
        if (k === '⌫') entry = entry.slice(0, -1);
        else if (entry.length < 3) entry += k;
        const typed = entry === '' ? null : Number(entry);
        if (model.setTyped(typed).accepted) changed();
        renderSlate();
      });
      keys.appendChild(b);
    }
  }

  const commit = document.createElement('button');
  commit.type = 'button';
  commit.className = 'tt-commit';
  commit.textContent = host.t('minigame.trayTens.commit');
  commit.addEventListener('click', () => shell.requestCommit());

  const panel = document.createElement('div');
  panel.className = 'tt-panel';

  const floor = document.createElement('div');
  floor.className = 'tt-floor';
  if (decompose) {
    // The supply arrives in the market van: its number is painted on its side.
    const van = document.createElement('div');
    van.className = 'tt-van';
    van.insertAdjacentHTML('beforeend', vanSvg());
    van.appendChild(given);
    floor.append(van, piles);
    panel.appendChild(steppers);
    stage.append(floor, panel);
  } else {
    given.classList.add('mg-sign');
    const keyboard = document.createElement('div');
    keyboard.className = 'tt-keyboard';
    keyboard.append(slate, keys);
    panel.appendChild(keyboard);
    floor.append(piles);
    // Beside the trays when the room allows, so the whole job is on one screen.
    if (roomW >= 860) {
      floor.classList.add('tt-floor--side');
      const right = document.createElement('div');
      right.className = 'tt-right';
      right.append(panel, commit);
      floor.append(right);
      stage.append(given, floor);
    } else {
      stage.append(given, floor, panel);
    }
  }
  if (decompose || roomW < 860) {
    const commitRow = document.createElement('div');
    commitRow.className = 'tt-commitrow';
    const commitFoot = document.createElement('div');
    commitFoot.className = 'mg-foot';
    commitFoot.appendChild(commit);
    commitRow.appendChild(commitFoot);
    stage.append(commitRow);
  }
  shell.scene.appendChild(scene);
  if (!decompose) {
    drawPiles(
      { trays: cfg.trays, loose: cfg.loose },
      setup.compareWith ? { trays: setup.compareWith.trays, loose: setup.compareWith.loose } : null,
    );
  }

  function render(): void {
    const st = model.state();
    if (decompose) {
      traysValue.textContent = host.t('minigame.trayTens.trays', { n: st.trays });
      looseValue.textContent = host.t('minigame.trayTens.loose', { n: st.loose });
      if (traysMinus) traysMinus.disabled = st.trays <= 0;
      if (traysPlus) traysPlus.disabled = st.trays >= cfg.maxTrays;
      if (looseMinus) looseMinus.disabled = st.loose <= 0;
      if (loosePlus) loosePlus.disabled = st.loose >= 9;
      drawPiles({ trays: st.trays, loose: st.loose }, null);
    }
    shell.setCommitEnabled(model.canCommit());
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
      if (firstStableState === null) {
        const st = model.state();
        firstStableState = decompose ? { trays: st.trays, loose: st.loose } : st.typed;
      }
    }, feel.interaction.stableStateMs);
  }

  shell.onUndo(() => {
    if (!model.undo()) return;
    shell.noteUndo();
    entry = model.state().typed === null ? '' : String(model.state().typed);
    renderSlate();
    render();
  });
  shell.setSerializer(() => model.serialize());

  attachCommitFlow({
    *complete() {
      if (decompose) {
        while (model.state().trays !== cfg.trays) {
          model.adjustTrays(Math.sign(cfg.trays - model.state().trays));
          render();
          yield;
        }
        while (model.state().loose !== cfg.loose) {
          model.adjustLoose(Math.sign(cfg.loose - model.state().loose));
          render();
          yield;
        }
      } else {
        model.setTyped(cfg.total);
        entry = String(cfg.total);
        renderSlate();
        render();
      }
    },
    shell,
    host,
    classify: () => model.classifyCommit(),
    onIncorrectFirst: () => shell.promptCaption('minigame.trayTens.notPacked'),
    onIncomplete: () => shell.promptCaption('minigame.trayTens.nothingYet'),
    bridge: () => null, // steppers/keypad have no manipulative to morph
    extras: () => ({
      firstStableState,
      commitmentType: decompose ? 'trays-set' : 'slate-pinned',
      revisionsBeforeCommit,
    }),
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: () => given.classList.add('mg-highlight'),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      if (decompose) {
        const st = model.state();
        if (st.trays < cfg.trays) model.adjustTrays(1);
        else if (st.loose < cfg.loose) model.adjustLoose(1);
        changed();
        return;
      }
      entry = String(cfg.total).slice(0, 1);
      if (model.setTyped(Number(entry)).accepted) changed();
      renderSlate();
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      if (decompose) {
        let guard = cfg.maxTrays + 12;
        while (model.state().trays < cfg.trays && guard-- > 0) model.adjustTrays(1);
        while (model.state().loose < Math.max(0, cfg.loose - 1) && guard-- > 0) model.adjustLoose(1);
        changed();
        return;
      }
      const target = Math.max(0, cfg.total - 1);
      entry = String(target);
      if (model.setTyped(target).accepted) changed();
      renderSlate();
    },
    setScaffolds: (p) => shell.applyScaffolds(p),
    restoreState: () => {
      if (model.silentRestore()) {
        entry = model.state().typed === null ? '' : String(model.state().typed);
        renderSlate();
        render();
      }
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

export const trayTensMinigame: MinigameModule = { id: 'tray-tens', mount };
