/**
 * counting-bench view — what used to be the numeric keypad.
 *
 * This is the surface a child meets most often: counting, the leftover
 * arithmetic in the chores, and every money total. It was a digit pad on a
 * cream panel, which is the most test-like thing in the game, so it gets three
 * physical forms instead of one abstract one. Which form appears depends on the
 * task, because "how many eggs" and "how much change" are not the same act:
 *
 *   count — the objects are on the bench. Move them across as you count them.
 *           The number you have moved IS the answer; nothing is typed.
 *   beads — small answers with nothing to count. A bead rail: push beads over,
 *           read the row. Still no digits.
 *   slate — large answers, mostly money. A chalk slate, because 260 beads is
 *           absurd. Same digits as before, but chalk on a board rather than a
 *           calculator, and the commitment is pinning it up.
 *
 * There is no model to preserve here — the old view compared an entry against
 * task.canonicalAnswer, and so does this one.
 */

import { readCurrencyAmount } from '@content/currencies';
import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { countErrorCode } from '../models/counting';
import {
  resolvePromptKey,
  showsCountableScene,
  piecesWord,
  pieceClassFor,
  pieceKindFor,
  isNeutralRung,
  containerKindFor,
} from '../shared/view-common';
import { createPiece } from '../shared/piece-factory';
import { applyScene } from '../shared/scene-art';
import { buildVessel, vesselKindFor, placeForItem, availableWidth } from '../shared/vessel-art';
import { hopFrom, createHopCues } from '../shared/hop-fx';
import { framedIn, pictureUrl } from '../art/pictures';
import { feel } from '@tuning/index';
import { pillPrimary, pillSecondary, woodRim } from '../shared/chrome-css';
import {
  isMeasureKind, materialFor, vesselShapeFor, sourceShapeFor,
  createMeasureVessel, createMeasureRow, createMeasureTool,
  type MeasureVessel, type MeasureRow, type MeasureTool,
} from '../shared/measure-vessel';
import { createCueGate } from '../shared/pour-fx';

const STYLE_ID = 'counting-bench-styles';
const BEAD_LIMIT = 20;

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.cb-scene { position: absolute; inset: 0; pointer-events: auto; box-sizing: border-box; overflow: hidden; }
.cb-stage {
  position: absolute; inset: 0; overflow-x: hidden; overflow-y: auto; box-sizing: border-box;
  display: flex; flex-direction: column; align-items: center; justify-content: safe center;
  gap: 10px; padding: 12px 12px 16px;
}
.cb-label { font-weight: 800; color: ${p.uiInk}; flex: none; }
/* The workbench: the pieces stand in their own places on it. A piece that has
   gone into the vessel leaves its place empty, so nothing else moves. */
.cb-bench {
  display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; align-items: center;
  max-width: 100%; flex: none; margin-top: -6px; padding-top: 18px;
}
.cb-slot {
  display: inline-flex; width: var(--cb-item, 64px); height: var(--cb-item, 64px);
  align-items: center; justify-content: center; border-radius: 50%;
  background: radial-gradient(ellipse 42% 15% at 50% 88%, rgb(30 16 4 / 0.22), rgb(30 16 4 / 0) 100%);
}
.cb-slot > .mg-piece { width: 100%; height: 100%; }
.cb-basket .vsl-load .mg-piece { width: var(--cb-item, 64px); height: var(--cb-item, 64px); }
.cb-basket { margin-top: 2px; }
.cb-item { cursor: pointer; }
/* A counted piece is not 'selected': it keeps whatever look its rung gives it. */
.cb-scene .cb-item[aria-pressed='true'] { border: 1px solid ${p.uiPanelEdge}; }
.cb-scene .cb-item.mg-piece--item[aria-pressed='true'] { border-color: transparent; }
.cb-tally {
  font-size: 30px; font-weight: 800; color: ${p.uiInk}; min-width: 3ch; text-align: center;
  padding: 2px 16px; border-radius: 12px; background: ${p.uiPanel}; border: 2px solid ${p.woodLight};
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.14);
}
.cb-foot { display: flex; align-items: center; justify-content: center; gap: 16px; flex-wrap: wrap; flex: none; }

/* Bead rail — ten to a row (two rods of five), so a number has a shape. The
   beads that are counted slide to the left of their rod. */
.cb-rail {
  display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; flex: none; max-width: 100%;
  border: 5px solid transparent; ${framedIn('panel-wood', 20, 14)} filter: drop-shadow(0 6px 8px rgb(40 24 8 / 0.4));
}
.cb-row { display: flex; gap: 14px; padding: 4px 0; }
.cb-rod { position: relative; display: flex; align-items: center; width: 330px; max-width: 100%; }
.cb-rod::before {
  content: ''; position: absolute; left: -6px; right: -6px; top: 50%; height: 6px; margin-top: -3px;
  border-radius: 3px; background: linear-gradient(${p.scoopMetal}, ${p.scoopMetalDark}); z-index: 0;
}
.cb-bead {
  position: relative; z-index: 1; flex: none; width: 56px; height: 50px; margin: 0; padding: 0;
  border: 0; border-radius: 50%; cursor: pointer; background: none; touch-action: manipulation;
}
.cb-bead::before {
  content: ''; position: absolute; inset: 1px 1px; background: ${pictureUrl('bead-red')} center / contain no-repeat;
  filter: drop-shadow(0 3px 2px rgb(40 24 8 / 0.4));
}
.cb-rod--b .cb-bead::before { background-image: ${pictureUrl('bead-gold')}; }
.cb-bead--edge { margin-left: auto; }
.cb-bead--off::before { filter: saturate(0.8) brightness(0.96) drop-shadow(0 3px 2px rgb(40 24 8 / 0.4)); }
@media (hover: hover) { .cb-bead:hover::before { transform: translateY(-2px); } }
.cb-bead:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; }
@media (max-width: 640px) {
  .cb-row { flex-direction: column; gap: 4px; }
  .cb-row + .cb-row { margin-top: 6px; }
  .cb-rod { width: min(300px, 80vw); }
  .cb-bead { width: 52px; }
}

/* The chalk slate: a framed board hung on the wall by its string. */
.cb-slate-wrap { position: relative; flex: none; padding-top: 30px; }
.cb-slate-string { position: absolute; left: 0; right: 0; top: 0; width: 100%; height: 40px; pointer-events: none; }
.cb-slate {
  position: relative; padding: 16px 28px; border-radius: 6px; color: #f2efe6;
  border: 14px solid transparent; ${framedIn('slate', 14)} filter: drop-shadow(0 6px 8px rgb(40 24 8 / 0.4));
  font-size: 46px; font-weight: 700; letter-spacing: 0.06em; min-width: 5ch; text-align: center;
}
.cb-keys { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; max-width: min(420px, 92vw); }
.cb-key {
  min-width: ${feel.interaction.proxyMinTargetPx}px;
  min-height: ${feel.interaction.proxyMinTargetPx}px;
  font-size: 24px; font-weight: 700;
  ${pillSecondary(p)} cursor: pointer;
}
.cb-key:active { transform: translateY(2px); box-shadow: 0 1px 0 ${woodRim(p)}; }
.cb-key:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; }
/* Measures (N-80): the source with its one tool, and the vessels it tips into. */
.cb-measure { display: flex; align-items: flex-end; justify-content: center; gap: 14px 22px; flex-wrap: wrap; flex: none; max-width: 100%; }
.cb-measure-side { display: flex; flex-direction: column; align-items: center; gap: 8px; }
.cb-pour {
  display: inline-flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 14px 8px;
  min-height: ${feel.interaction.proxyMinTargetPx}px; font: inherit; font-weight: 700; font-size: 16px;
  ${pillSecondary(p)} border-radius: 18px; cursor: pointer;
}
.cb-pour:disabled { opacity: 0.55; cursor: default; }
.cb-pour:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; }
.cb-commit {
  min-height: ${feel.interaction.proxyMinTargetPx}px; padding: 12px 26px;
  font: inherit; ${pillPrimary(p)}
  font-size: 18px; cursor: pointer;
}
`;
  document.head.appendChild(style);
}

type Mode = 'count' | 'beads' | 'slate';

function mount(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  resumeState?: unknown,
): MinigameHandle {
  ensureStyles();
  const answer = task.canonicalAnswer;
  const countable = showsCountableScene(task);
  const total = typeof task.variables.total === 'number' ? task.variables.total : answer;
  const currency = host.answerCurrency;
  const mode: Mode = currency ? 'slate' : countable ? 'count' : answer <= BEAD_LIMIT ? 'beads' : 'slate';

  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    workingGroupSize: mode === 'slate' && !currency ? 10 : undefined,
    commitKey: 'minigame.numeric.commit',
    promptKey: resolvePromptKey(task, 'minigame.numeric.prompt'),
    promptSlots: { ...task.promptSlots },
    // The bridge line rides with the neutral counters (G-15): only when a
    // countable scene is actually drawn is there anything to stand for.
    ...(isNeutralRung(task) && showsCountableScene(task)
      ? { bridgeKey: 'minigame.fading.standFor' as const, bridgeSlots: { pieces: piecesWord(host, task) } }
      : {}),
  });

  const saved = resumeState as { value?: number; countedItems?: number[] } | null | undefined;
  let value: number | null =
    typeof saved?.value === 'number'
      ? saved.value
      : mode === 'slate'
        ? null
        : 0;
  const digitsFor = (minor: number) => currency?.decimalDisplay
    ? (minor / currency.minorPerMajor).toFixed(2) : String(minor);
  let entry = mode === 'slate' && value !== null ? digitsFor(value) : '';
  let firstStableState: unknown | null = null;
  let revisions = 0;
  let stableTimer: ReturnType<typeof setTimeout> | null = null;

  const scene = document.createElement('div');
  scene.className = 'cb-scene';
  // A place, not a worksheet: egg jobs happen in the coop, everything else in
  // the barn. The stage inside is what scrolls on a short screen.
  scene.style.position = 'absolute'; // applyScene would otherwise make it relative
  applyScene(scene, placeForItem(task.scenarioBinding.itemKind));
  const stage = document.createElement('div');
  stage.className = 'cb-stage';
  scene.appendChild(stage);
  const tally = document.createElement('div');
  tally.className = 'cb-tally';
  const hopCues = createHopCues(host);
  const hop = (el: HTMLElement, from: DOMRect, opts: { arcPx?: number; squash?: boolean; durationMs?: number } = {}): void => {
    hopFrom(el, from, { reduced: host.reducedMotion, ...opts });
  };

  function noteChange(): void {
    revisions++;
    shell.markActivity();
    shell.setCommitEnabled(value !== null);
    if (stableTimer) clearTimeout(stableTimer);
    stableTimer = setTimeout(() => {
      if (firstStableState === null) firstStableState = value;
    }, feel.interaction.stableStateMs);
  }

  // ---- count: move the objects across as you count them --------------------
  const bench = document.createElement('div');
  let basket: HTMLElement = document.createElement('div');
  let load: HTMLElement = basket;
  const itemButtons: HTMLButtonElement[] = [];
  const slots: HTMLElement[] = [];
  const itemKindOfTask = pieceKindFor(task);

  const counted = new Set<number>();
  // A measure is a tool, not a piece (N-80): one scoop or jug at the source,
  // and every count is a pour into the vessel the prompt names. The neutral
  // rung keeps its plain counters, which stand for the units themselves.
  const measure = mode === 'count' && isMeasureKind(task.scenarioBinding.itemKind) && !isNeutralRung(task);
  const material = materialFor(task.scenarioBinding.itemKind);
  let source: MeasureVessel | null = null;
  let poured: MeasureRow | null = null;
  let tool: MeasureTool | null = null;
  let pourBtn: HTMLButtonElement | null = null;
  const pourCue = createCueGate(feel.pour.cueMinGapMs);
  /** The next unit still in the source, by its place in the count. */
  const nextUncounted = (): number => {
    for (let i = 0; i < total; i++) if (!counted.has(i)) return i;
    return -1;
  };
  /** One unit poured from the source into the vessels: the count first, then the dressing. */
  function pourOne(index: number, animate = true): void {
    counted.add(index);
    value = counted.size;
    source?.set(total - counted.size, animate);
    poured?.setCount(counted.size, animate);
    if (pourBtn) pourBtn.disabled = counted.size >= total;
    if (animate && poured) {
      tool?.pour(poured.target());
      if (pourCue()) host.cues.animal(material === 'water' ? 'mg.pour' : material === 'grain' ? 'stage.place.soft' : 'stage.place.metal');
    }
  }
  /** Count unit `index` in, whichever way this scene shows it. */
  function countOne(index: number, animate = true): void {
    if (counted.has(index)) return;
    if (measure) pourOne(index, animate);
    else if (itemButtons[index]) moveToBasket(index, itemButtons[index]!, animate);
  }
  /**
   * Moves a piece into the vessel, and the logical count with it. A counted
   * piece stays counted when it is touched again: children count by touching,
   * so a touch in the vessel must never undo their work.
   */
  function moveToBasket(index: number, button: HTMLButtonElement, animate = true): void {
    const from = button.getBoundingClientRect();
    counted.add(index);
    load.appendChild(button);
    button.classList.add('cb-item--placed');
    button.setAttribute('aria-disabled', 'true');
    value = counted.size;
    if (animate) {
      hop(button, from);
      hopCues.land(itemKindOfTask);
    }
  }

  if (measure) {
    const restored = Array.isArray(saved?.countedItems)
      ? saved.countedItems : Array.from({ length: Math.min(total, value ?? 0) }, (_, index) => index);
    value = 0;
    const container = containerKindFor(task);
    const shape = vesselShapeFor(container);
    const narrow = availableWidth(shell.scene, 0) < 560;
    // Two vessels side by side must still fit a phone: never below the readable minimum.
    const vesselPx = narrow ? Math.max(feel.measure.vesselMinPx, Math.floor((availableWidth(shell.scene, 0) - 70) / 2)) : feel.measure.vesselPx;
    const pieces = piecesWord(host, task);
    source = createMeasureVessel({
      shape: sourceShapeFor(material), material, holds: total, tagged: false,
      reduced: host.reducedMotion, px: narrow ? feel.measure.vesselMinPx - 12 : vesselPx - 40,
      label: (n) => host.t('minigame.measure.inSource', { n, pieces }),
    });
    source.set(total);
    source.root.classList.add('cb-source-vessel');
    // A named trough keeps the size its job gives it; bowls and buckets hold ten.
    poured = createMeasureRow({
      shape, material, reduced: host.reducedMotion, px: vesselPx,
      holds: shape === 'trough' ? Math.max(feel.measure.perVessel, total) : feel.measure.perVessel,
      label: (n) => host.t('minigame.measure.inVessel', { n, pieces, container: host.t(`minigame.container.${container}`) }),
    });
    poured.root.classList.add('cb-basket', `cb-basket--${container}`);
    poured.root.dataset.container = container;
    const kind = task.scenarioBinding.itemKind ?? 'scoop';
    tool = createMeasureTool(kind, host.reducedMotion);
    pourBtn = document.createElement('button');
    pourBtn.type = 'button';
    pourBtn.className = 'cb-pour';
    const pourWords = document.createElement('span');
    pourWords.textContent = host.t(`minigame.measure.pour.${kind}`);
    pourBtn.append(tool.root, pourWords);
    pourBtn.addEventListener('click', (event) => {
      const index = nextUncounted();
      if (index < 0) return;
      pourOne(index);
      shell.interaction.noteMode(event.detail === 0 ? 'keyboard' : 'tapToPlace');
      renderTally();
      noteChange();
    });
    // Source, tool, vessel: left to right, the way the feed goes.
    const side = (labelText: string, body: HTMLElement): HTMLElement => {
      const col = document.createElement('div');
      col.className = 'cb-measure-side';
      const label = document.createElement('div');
      label.className = 'cb-label mg-sign';
      label.textContent = labelText;
      col.append(label, body);
      return col;
    };
    const row = document.createElement('div');
    row.className = 'cb-measure';
    row.append(
      side(host.t(`minigame.measure.source.${material}`), source.root),
      pourBtn,
      side(host.t('minigame.counting.basket'), poured.root),
    );
    stage.append(row);
    basket = poured.root;
    for (const i of restored) if (Number.isInteger(i) && i >= 0 && i < total) pourOne(i, false);
  } else if (mode === 'count') {
    // Older saves recorded only the tally. The scoops are interchangeable.
    const restored = new Set(Array.isArray(saved?.countedItems)
      ? saved.countedItems : Array.from({ length: Math.min(total, value ?? 0) }, (_, index) => index));
    value = 0;
    bench.className = 'cb-bench mg-workbench';
    // The counted-into vessel follows the task's fiction (G-15 container
    // art): the trough for water scoops, the barrow for old bedding.
    const container = containerKindFor(task);
    const itemPx = availableWidth(shell.scene, 0) < 560 ? 52 : total > 10 ? 56 : 64;
    scene.style.setProperty('--cb-item', `${itemPx}px`);
    const built = buildVessel(vesselKindFor(container, task.scenarioBinding.itemKind, true), total, itemPx, availableWidth(shell.scene, 44));
    basket = built.root;
    load = built.load;
    basket.classList.add('cb-basket', `cb-basket--${container}`);
    basket.dataset.container = container;
    // The props follow the words (decision N-10): the piece art comes from
    // the task's own item kind via the shared factory, so a bench of water
    // scoops does not render as the same plain disc as everything else.
    const cls = pieceClassFor(task);
    const kind = pieceKindFor(task);
    for (let i = 0; i < total; i++) {
      const b = createPiece({
        cls,
        kind,
        labelKey: 'minigame.numeric.countItem',
        labelSlots: { n: i + 1 },
        host,
      });
      b.classList.add('cb-item');
      const slot = document.createElement('span');
      slot.className = 'cb-slot';
      slots.push(slot);
      bench.appendChild(slot);
      slot.appendChild(b);
      b.addEventListener('click', (event) => {
        if (counted.has(i)) return;
        moveToBasket(i, b);
        shell.interaction.noteMode(event.detail === 0 ? 'keyboard' : 'tapToPlace');
        renderTally();
        noteChange();
        if (event.detail === 0) (bench.querySelector<HTMLElement>('button') ?? commit).focus();
      });
      itemButtons.push(b);
      if (restored.has(i)) moveToBasket(i, b, false);
    }
    const benchLabel = document.createElement('div');
    benchLabel.className = 'cb-label mg-sign';
    benchLabel.textContent = host.t('minigame.counting.bench', { pieces: piecesWord(host, task) });
    const basketLabel = document.createElement('div');
    basketLabel.className = 'cb-label mg-sign';
    basketLabel.textContent = host.t('minigame.counting.basket');
    stage.append(benchLabel, bench, basketLabel, basket);
  }

  // ---- beads: push beads over, read the row --------------------------------
  const beadButtons: HTMLButtonElement[] = [];
  const beadRods: HTMLElement[] = [];
  if (mode === 'beads') {
    const rail = document.createElement('div');
    rail.className = 'cb-rail';
    for (let r = 0; r < Math.ceil(BEAD_LIMIT / 10); r++) {
      const row = document.createElement('div');
      row.className = 'cb-row';
      for (let half = 0; half < 2; half++) {
        const rod = document.createElement('div');
        rod.className = `cb-rod cb-rod--${half === 0 ? 'a' : 'b'}`;
        beadRods.push(rod);
        for (let c = 0; c < 5; c++) {
          const idx = r * 10 + half * 5 + c;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'cb-bead';
          b.setAttribute('aria-label', host.t('minigame.counting.bead', { n: idx + 1 }));
          b.addEventListener('click', () => {
            // Beads fill from the left, so the row always reads as one number.
            const before = beadButtons.map((x) => x.getBoundingClientRect());
            const wasOn = beadButtons.map((x) => x.classList.contains('cb-bead--on'));
            value = idx + 1 === value ? idx : idx + 1;
            shell.interaction.noteMode('tapToPlace');
            renderBeads();
            renderTally();
            noteChange();
            // The beads that changed side slide along the rod (cosmetic).
            beadButtons.forEach((x, k) => {
              if (wasOn[k] !== x.classList.contains('cb-bead--on')) {
                hop(x, before[k]!, { arcPx: 0, squash: false, durationMs: feel.hop.slideMs });
              }
            });
          });
          beadButtons.push(b);
          rod.appendChild(b);
        }
        row.appendChild(rod);
      }
      rail.appendChild(row);
    }
    stage.append(rail);
  }

  // ---- slate: chalk digits, for amounts too big to bead --------------------
  const slate = document.createElement('div');
  if (mode === 'slate') {
    slate.className = 'cb-slate';
    const keys = document.createElement('div');
    keys.className = 'cb-keys';
    const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
    if (currency?.decimalDisplay) digits.push('.');
    for (const k of [...digits, '⌫']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cb-key';
      b.textContent = k;
      b.setAttribute('aria-label', k === '⌫' ? host.t('minigame.numeric.delete') : k);
      b.addEventListener('click', () => {
        shell.interaction.noteMode('tapToPlace');
        editSlate(k);
      });
      keys.appendChild(b);
    }
    // The slate hangs from a nail on its string, with the wooden key block below it.
    const wrap = document.createElement('div');
    wrap.className = 'cb-slate-wrap';
    wrap.insertAdjacentHTML(
      'beforeend',
      `<svg class="cb-slate-string" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">` +
        `<path d="M8 40L50 8L92 40" fill="none" stroke="${feel.palette.twine}" stroke-width="2.4" vector-effect="non-scaling-stroke"/>` +
        `<circle cx="50" cy="7" r="4.5" fill="${feel.palette.scoopMetalDark}"/></svg>`,
    );
    wrap.appendChild(slate);
    keys.classList.add('mg-workbench');
    stage.append(wrap, keys);
  }

  const commit = document.createElement('button');
  commit.type = 'button';
  commit.className = 'cb-commit';
  commit.textContent = host.t('minigame.counting.pinUp');
  commit.addEventListener('click', () => shell.requestCommit());
  if (mode === 'slate') {
    const foot = document.createElement('div');
    foot.className = 'cb-foot mg-foot';
    foot.appendChild(commit);
    stage.appendChild(foot);
  }
  else {
    const foot = document.createElement('div');
    foot.className = 'cb-foot mg-foot';
    foot.append(tally, commit);
    stage.appendChild(foot);
  }

  shell.scene.appendChild(scene);

  function renderTally(): void {
    tally.textContent = host.t('minigame.counting.tally', { n: value ?? 0 });
  }
  function renderBeads(): void {
    beadButtons.forEach((b, i) => {
      const on = i < (value ?? 0);
      b.classList.toggle('cb-bead--on', on);
      b.classList.toggle('cb-bead--off', !on);
      // The first bead left on the rod's free end carries the gap: counted
      // beads stand together at the left, the rest wait at the right.
      b.classList.toggle('cb-bead--edge', !on && (i % 5 === 0 || i - 1 < (value ?? 0)));
      b.setAttribute('aria-pressed', String(on));
    });
  }
  function renderSlate(): void {
    slate.textContent = entry === '' ? '—' : currency?.decimalDisplay ? currency.symbol + entry : entry;
  }
  function renderAll(): void {
    if (mode === 'beads') renderBeads();
    if (mode === 'slate') renderSlate();
    if (mode !== 'slate') renderTally();
    shell.setCommitEnabled(value !== null);
  }

  function editSlate(key: string): void {
    if (key === '⌫') entry = entry.slice(0, -1);
    else {
      const next = entry === '' && key === '.' ? '0.' : entry + key;
      if (currency ? readCurrencyAmount(next, currency) === null : next.length > 5) return;
      entry = next;
    }
    value = currency ? readCurrencyAmount(entry, currency) : entry === '' ? null : Number(entry);
    renderSlate();
    noteChange();
  }
  const onKeyDown = (e: KeyboardEvent): void => {
    if (mode !== 'slate' || shell.scene.inert) return;
    if (!/^[0-9]$/.test(e.key) && e.key !== 'Backspace' && !(e.key === '.' && currency?.decimalDisplay)) return;
    shell.interaction.noteMode('keyboard');
    editSlate(e.key === 'Backspace' ? '⌫' : e.key);
  };
  shell.scene.ownerDocument.addEventListener('keydown', onKeyDown);

  const serialize = () => mode === 'count' ? { value, countedItems: [...counted] } : { value };
  shell.setSerializer(serialize);

  attachCommitFlow({
    *complete() {
      if (mode === 'count') {
        // In the order they stand on the bench (or, for a measure, pour by pour).
        for (let i = 0; i < total; i++) {
          if (counted.has(i)) continue;
          countOne(i);
          renderTally();
          yield;
        }
      } else {
        value = answer;
        entry = digitsFor(answer);
        renderAll();
      }
    },
    shell,
    host,
    classify: () => {
      const produced = value;
      const correct = produced === answer;
      const countCode = mode === 'count' && produced !== null ? countErrorCode(produced, answer) : null;
      return {
        commitable: produced !== null,
        correct,
        errorCodes: correct ? [] : [countCode ?? 'TOTAL_MISMATCH'],
        producedValue: produced,
        snapshot: { value: produced, answer },
      };
    },
    onIncorrectFirst: () => {
      // The number stands; the ladder responds upstream.
    },
    onIncomplete: () => shell.promptCaption('minigame.counting.nothingYet'),
    bridge: () => null, // a stated number has no manipulative to morph
    extras: () => ({
      firstStableState,
      // Each form commits its own way, so the evidence says which one the
      // child actually used rather than lumping two together.
      commitmentType:
        mode === 'count' ? 'basket-handed' : mode === 'beads' ? 'beads-set' : 'slate-pinned',
      revisionsBeforeCommit: revisions,
    }),
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: () => tally.classList.add('mg-highlight'),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      if (mode === 'count') {
        const index = nextUncounted();
        if (index >= 0) {
          countOne(index);
          renderTally();
          noteChange();
        }
        return;
      }
      if (mode === 'beads') {
        value = Math.min(BEAD_LIMIT, (value ?? 0) + 1);
        renderAll();
        return;
      }
      entry = digitsFor(answer).slice(0, 1);
      value = currency ? readCurrencyAmount(entry, currency) : Number(entry);
      renderAll();
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      if (mode === 'count') {
        // All but the last, so the child still finishes the count.
        for (let i = 0; i < total && counted.size < answer - 1; i++) countOne(i);
        renderTally();
        noteChange();
        return;
      }
      value = Math.max(0, answer - 1);
      entry = digitsFor(value);
      renderAll();
    },
    setScaffolds: (p) => shell.applyScaffolds(p),
    restoreState: () => {
      if (measure) {
        counted.clear();
        source?.set(total);
        poured?.setCount(0);
        if (pourBtn) pourBtn.disabled = false;
      } else if (mode === 'count') {
        counted.clear();
        itemButtons.forEach((b, i) => {
          b.classList.remove('cb-item--placed');
          b.removeAttribute('aria-disabled');
          slots[i]?.appendChild(b);
        });
      }
      value = mode === 'slate' ? null : 0;
      entry = '';
      renderAll();
    },
  };

  renderAll();

  return {
    feedback,
    pause: () => shell.pause(),
    resume: () => shell.resume(),
    destroy: () => {
      if (stableTimer) clearTimeout(stableTimer);
      shell.scene.ownerDocument.removeEventListener('keydown', onKeyDown);
      scene.remove();
      shell.destroy();
    },
    serialize,
  };
}

export const countingBenchMinigame: MinigameModule = { id: 'numeric', mount };
