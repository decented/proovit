/**
 * pack-shelf view — a times-table fact as identical packs (progression
 * slice 3, N-70). "How many eggs in 7 dozen boxes?" shows seven open boxes of
 * twelve on the packing shelf; "Goat ration: 4 scoops a day. How many for 6
 * days?" shows six dishes of four scoops. The child counts packs, not a heap.
 *
 * Two routes, as everywhere (answer-shortcut rule):
 *   - say it: the shell's answer box takes the number straight away;
 *   - work it: tap each pack as you count it, and it handles like itself —
 *     a tray clicks down into the rack, an egg box's lid closes over its
 *     printed count, a feed bag is opened and its scoops show. The shell's
 *     "count in groups" box counts in packs if the child wants it.
 * Nothing on the shelf ever shows a running number of items; the answer is
 * only ever the child's own.
 *
 * Every pack is drawn from the same function with the same size, so identical
 * packs are identical. Reduced motion gives the same end states with no
 * movement. Rows of five keep twelve packs countable on a phone (pack-layout).
 *
 * PackShelfModel is the state; this file only translates.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { PackShelfModel, type SerializedPackShelf } from '../models/pack-shelf-model';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { groupingEquation, type BridgeSpec } from '../shared/equation-bridge';
import { itemArt } from '../shared/item-art';
import { resolvePromptKey, isNeutralRung, piecesWord } from '../shared/view-common';
import { applyScene } from '../shared/scene-art';
import { placeForItem, availableWidth } from '../shared/vessel-art';
import { createHopCues, hopFrom } from '../shared/hop-fx';
import { bridgeDotPx, packLayout, type PackLayout } from '../shared/pack-layout';
import { framedIn, pictureUrl } from '../art/pictures';
import { packForTemplate, packGrid, type PackStyle } from '@content/packs';
import { feel } from '@tuning/index';
import { createMeasureVessel, isMeasureKind, materialFor as measureMaterial } from '../shared/measure-vessel';

const STYLE_ID = 'pack-shelf-styles';

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const L = feel.packs;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.ps-scene { position: absolute; inset: 0; pointer-events: auto; box-sizing: border-box; overflow: hidden; }
.ps-stage {
  position: absolute; inset: 0; overflow-x: hidden; overflow-y: auto; box-sizing: border-box;
  display: flex; flex-direction: column; align-items: center; justify-content: safe center;
  gap: 10px; padding: 10px 8px 16px;
}
.ps-shelf { display: flex; flex-direction: column; align-items: center; gap: ${L.gapYPx}px; }
/* One row of up to five packs, standing on a plank ledge. */
.ps-row {
  display: flex; gap: ${L.gapXPx}px; align-items: flex-end; justify-content: center;
  padding: 0 6px 6px; position: relative;
}
.ps-row::after {
  content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 8px; border-radius: 3px;
  background: linear-gradient(${p.woodLight}, ${p.woodDark}); box-shadow: 0 3px 4px rgb(40 24 8 / 0.35);
}
.ps-pack {
  position: relative; box-sizing: border-box; flex: none; padding: 0; margin: 0; border: 0;
  width: var(--ps-w); height: var(--ps-h); background: none; cursor: pointer; font: inherit; color: inherit;
  filter: drop-shadow(0 5px 4px rgb(40 24 8 / 0.38));
  transition: transform ${L.settleMs}ms ease-out, filter ${L.settleMs}ms ease-out;
}
.ps-pack:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 3px; border-radius: 8px; }
/* Handled: down into the rack, its shadow tucked in. */
.ps-pack--done { transform: translateY(4px); filter: drop-shadow(0 1px 1px rgb(40 24 8 / 0.4)); cursor: default; }
.ps-reduced .ps-pack, .ps-reduced .ps-lid, .ps-reduced .ps-sack, .ps-reduced .ps-mouth { transition: none !important; }
/* The bridge after the answer: up to twelve groups of twelve dots, so the
   shared boxes shrink to fit a phone (dot size set per screen below). */
.ps-bridge .mg-bridge-groups { gap: var(--ps-bgap); max-width: min(100%, var(--ps-bmax)); }
.ps-bridge .mg-bridge-group { padding: calc(var(--ps-bdot) * 0.6); gap: calc(var(--ps-bdot) * 0.4); border-radius: 8px; }
.ps-bridge .mg-bridge-dots { grid-template-columns: repeat(5, var(--ps-bdot)); gap: calc(var(--ps-bdot) * 0.4); }
.ps-bridge .mg-bridge-dot { width: var(--ps-bdot); height: var(--ps-bdot); }
.ps-bridge .mg-bridge-group .mg-num { font-size: calc(var(--ps-bdot) * 1.6); }
/* The contents: a grid of identical wells, each holding one item. */
.ps-body {
  position: absolute; left: 0; right: 0; bottom: 0; height: var(--ps-body-h); box-sizing: border-box;
  border: 3px solid transparent; padding: var(--ps-pad);
  display: flex; align-items: center; justify-content: center; gap: var(--ps-pad);
}
.ps-grid {
  display: grid; gap: var(--ps-gap);
  grid-template-columns: repeat(var(--ps-cols), var(--ps-cell));
  grid-template-rows: repeat(var(--ps-rows), var(--ps-cell));
}
.ps-cell {
  width: var(--ps-cell); height: var(--ps-cell); border-radius: 50%; position: relative;
  display: flex; align-items: center; justify-content: center;
  background: ${pictureUrl('cell-pulp')} center / 100% 100% no-repeat;
}
.ps-cell svg { width: 112%; height: 112%; flex: none; display: block; filter: drop-shadow(0 1px 1px rgb(30 16 4 / 0.4)); }
.ps-pulp .ps-body { ${framedIn('panel-pulp', 14, 10)} }
.ps-crate .ps-body { ${framedIn('panel-blue', 24, 11)} }
.ps-crate .ps-cell { border-radius: 4px; background-image: ${pictureUrl('cell-blue')}; }
.ps-wood .ps-body { ${framedIn('panel-wood', 20, 10)} }
.ps-wood .ps-cell { border-radius: 3px; background-image: ${pictureUrl('cell-rack')}; }
.ps-metal .ps-body { ${framedIn('panel-metal', 28, 11)} }
.ps-metal .ps-cell { background-image: ${pictureUrl('cell-metal')}; }
/* An egg box: its lid stands open behind (a strip above the eggs); handled,
   it swings down on its hinge and covers them, its count printed on top. */
.ps-lid {
  position: absolute; left: 0; right: 0; bottom: 0; height: var(--ps-body-h); box-sizing: border-box; z-index: 2;
  border: 3px solid transparent; ${framedIn('panel-pulp', 14, 8)}
  transform-origin: 50% 0; transform: var(--ps-lid-open); filter: brightness(0.93);
  transition: transform ${L.lidMs}ms ease-in, filter ${L.lidMs}ms ease-in;
  display: flex; align-items: center; justify-content: center;
}
.ps-count {
  font-weight: 800; color: ${p.uiInk}; font-size: max(13px, calc(var(--ps-cell) * 0.62)); line-height: 1;
  padding: 2px 6px; border-radius: 6px; background: rgb(253 249 239 / 0.92); border: 2px solid ${p.woodDark};
  display: inline-flex; align-items: center; gap: 3px; white-space: nowrap;
}
.ps-count svg { width: 1.1em; height: 1.1em; }
.ps-lid .ps-count { visibility: hidden; }
.ps-pack--done .ps-lid { transform: none; filter: none; }
.ps-pack--done .ps-lid .ps-count { visibility: visible; }
/* A feed bag: closed, its number printed on the front; handled, it opens and pours. */
.ps-sack {
  position: absolute; inset: 0; background: ${pictureUrl('sack-tall')} center bottom / 100% 100% no-repeat;
  display: flex; align-items: center; justify-content: center; padding-top: 18%;
  transition: transform ${L.pourMs}ms ease-out; transform-origin: 50% 100%;
}
.ps-bag .ps-body { visibility: hidden; border-radius: 10px; background: rgb(110 80 40 / 0.28); border: 0; }
.ps-pack--done.ps-bag .ps-body { visibility: visible; }
.ps-pack--done.ps-bag .ps-sack { transform: scaleY(0.4); opacity: 0.85; }
.ps-pack--done.ps-bag .ps-sack .ps-count { display: none; }
/* A bunch of carrots: one row, tied round the tops with twine. */
.ps-bunch .ps-cell { background: none; transform: rotate(-35deg); }
.ps-bunch .ps-body::after {
  content: ''; position: absolute; left: 12%; right: 12%; top: 38%; height: 5px; border-radius: 3px;
  background: ${p.twine}; box-shadow: 0 1px 1px rgb(0 0 0 / 0.3);
}
/* A week: seven slots, the day over each. */
.ps-days {
  position: absolute; left: 0; right: 0; top: 0; height: var(--ps-day-h);
  display: grid; grid-template-columns: repeat(var(--ps-cols), var(--ps-cell)); gap: var(--ps-gap);
  justify-content: center; align-items: end; font-weight: 800; color: ${p.uiInk};
  font-size: max(10px, calc(var(--ps-cell) * 0.45)); text-align: center;
}
.ps-turned .ps-days { display: none; }
.ps-bowl .ps-body { border: 0; padding: 0; align-items: flex-end; }
.ps-ration-bowl { width: 100% !important; }
/* The tag hangs inside the pack's own width, so the last pack's is never cut off. */
.ps-ration-bowl .mv-tag { left: 72% !important; font-size: max(20px, calc(var(--ps-cell) * 0.6)); }
`;
  document.head.appendChild(style);
}

/** The material each kind of pack is made of (a tray of eggs is pulp; of jugs, a crate). */
function materialFor(style: PackStyle, itemKind: string | undefined): string {
  if (style === 'bag' || style === 'bunch') return style === 'bag' ? 'ps-bag' : 'ps-bunch';
  if (style === 'ration') return 'ps-metal';
  if (style === 'week') return 'ps-wood';
  if (itemKind === 'jug' || itemKind === 'water-scoop') return 'ps-crate';
  if (itemKind === 'straw-bundle' || itemKind === 'bedding-bale') return 'ps-wood';
  return 'ps-pulp';
}

const LABEL_KEYS: Record<PackStyle, string> = {
  tray: 'minigame.packs.pack.tray',
  box: 'minigame.packs.pack.box',
  bag: 'minigame.packs.pack.bag',
  ration: 'minigame.packs.pack.ration',
  bunch: 'minigame.packs.pack.bunch',
  week: 'minigame.packs.pack.week',
  trayAndOne: 'minigame.packs.pack.trayAndOne',
};

interface PackSetup {
  style: PackStyle;
  packs: number;
  perPack: number;
  grid: { rows: number; cols: number };
}

/** What to draw, from the task alone: the pack its template names, the numbers its story states. */
export function packSetup(task: ValidatedTaskInstance): PackSetup {
  const v = task.variables;
  const perPack = typeof v.perPack === 'number' ? v.perPack : 1;
  const packs = typeof v.packs === 'number' ? v.packs : 1;
  const style = packForTemplate(task.templateId)?.style ?? 'tray';
  // A tray and one more needs at least the one more; anything else draws its own size.
  const safe: PackStyle = style === 'trayAndOne' && perPack !== 11 ? 'tray' : style;
  return { style: safe, packs, perPack, grid: packGrid(safe, perPack) };
}

/**
 * One pack's markup. Every pack of a shelf comes from this one call with the
 * same arguments, so they are identical; only `--done` differs once handled.
 */
function buildPack(
  setup: PackSetup, fill: string, material: string, host: MinigameHost, ration?: () => HTMLElement,
): HTMLButtonElement {
  const { style, perPack } = setup;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ps-pack ${material}`;
  btn.setAttribute('aria-label', host.t(LABEL_KEYS[style]));
  btn.setAttribute('aria-pressed', 'false');
  const art = document.createElement('div');
  art.setAttribute('aria-hidden', 'true');
  art.style.display = 'contents';
  const body = document.createElement('div');
  body.className = 'ps-body';
  const grid = document.createElement('div');
  grid.className = 'ps-grid';
  const inGrid = style === 'trayAndOne' ? perPack - 1 : perPack;
  for (let i = 0; i < inGrid; i++) {
    const cell = document.createElement('span');
    cell.className = 'ps-cell ps-item';
    cell.innerHTML = fill;
    grid.appendChild(cell);
  }
  // A day's ration of a measure is a bowl filled to the ration, tagged with
  // its size (N-80): the scoops were tipped in, so none of them is drawn.
  if (style === 'ration' && ration) body.appendChild(ration());
  else body.appendChild(grid);
  if (style === 'trayAndOne') {
    // The one more sits in its own cup beside the tray.
    const extra = document.createElement('span');
    extra.className = 'ps-cell ps-item ps-extra';
    extra.innerHTML = fill;
    body.appendChild(extra);
  }
  if (style === 'box') {
    const lid = document.createElement('div');
    lid.className = 'ps-lid';
    lid.appendChild(countLabel(perPack, fill));
    art.appendChild(lid);
  }
  if (style === 'bag') {
    const sack = document.createElement('div');
    sack.className = 'ps-sack';
    sack.appendChild(countLabel(perPack, fill));
    art.appendChild(sack);
  }
  if (style === 'week') {
    const days = document.createElement('div');
    days.className = 'ps-days';
    for (const d of host.t('minigame.packs.days').split(',')) {
      const s = document.createElement('span');
      s.textContent = d;
      days.appendChild(s);
    }
    art.appendChild(days);
  }
  art.appendChild(body);
  btn.appendChild(art);
  return btn;
}

/** A pack's own count, printed on it (a box lid, a bag front): the size, never a total. */
function countLabel(perPack: number, fill: string): HTMLElement {
  const label = document.createElement('span');
  label.className = 'ps-count';
  label.innerHTML = `${perPack}${fill}`;
  return label;
}

function mount(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  resumeState?: unknown,
): MinigameHandle {
  ensureStyles();
  const setup = packSetup(task);
  const model = resumeState
    ? PackShelfModel.restore(resumeState as SerializedPackShelf)
    : new PackShelfModel({ packs: setup.packs, perPack: setup.perPack });
  const cfg = model.config;
  const neutral = isNeutralRung(task);

  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    // Counting in packs is the child's own aid, opened only if they want it.
    workingGroupSize: cfg.perPack,
    commitKey: 'minigame.packs.commit',
    promptKey: resolvePromptKey(task, 'minigame.packs.prompt'),
    promptSlots: { ...task.promptSlots },
    ...(neutral
      ? { bridgeKey: 'minigame.fading.standFor' as const, bridgeSlots: { pieces: piecesWord(host, task) } }
      : {}),
  });

  const itemKind = task.scenarioBinding.itemKind;
  const fill = itemArt(neutral ? 'neutral' : itemKind);
  const material = materialFor(setup.style, itemKind);
  const rationBowl = setup.style === 'ration' && isMeasureKind(itemKind) && !neutral
    ? (): HTMLElement => {
      const bowl = createMeasureVessel({
        shape: 'bowl', material: measureMaterial(itemKind), holds: feel.measure.perVessel,
        px: feel.measure.vesselMinPx, tagClass: 'ps-count', reduced: true,
      });
      bowl.set(cfg.perPack);
      bowl.root.classList.add('ps-ration-bowl');
      bowl.root.removeAttribute('role');
      return bowl.root;
    }
    : undefined;
  const cues = createHopCues(host);

  const scene = document.createElement('div');
  scene.className = `ps-scene${host.reducedMotion ? ' ps-reduced' : ''}`;
  scene.style.position = 'absolute';
  applyScene(scene, placeForItem(itemKind));
  const stage = document.createElement('div');
  stage.className = 'ps-stage';
  const shelf = document.createElement('div');
  shelf.className = 'ps-shelf';
  const hint = document.createElement('div');
  hint.className = 'mg-sign ps-hint';
  hint.textContent = host.t('minigame.packs.hint');
  stage.append(shelf, hint);
  scene.appendChild(stage);
  shell.scene.appendChild(scene);

  // ---- layout: as big as the room allows, rows of five ----------------------
  const roomW = availableWidth(shell.scene, 20);
  // The shelf shares the stage with its sign: whatever height is left is the shelf's.
  const stageH = stage.clientHeight || shell.scene.clientHeight || (typeof window !== 'undefined' ? window.innerHeight * 0.6 : 520);
  const roomH = Math.max(200, stageH - (hint.offsetHeight || 40) - 40);
  // A ration bowl stands in a square of the shelf, whatever its size: it is never turned.
  const lay = packLayout(setup.style, rationBowl ? { rows: 3, cols: 3 } : setup.grid, cfg.packs, roomW, roomH);
  applyLayoutVars(scene, setup.style, lay);
  if (lay.turned) scene.classList.add('ps-turned');

  const packEls: HTMLButtonElement[] = [];
  let row: HTMLElement | null = null;
  for (let i = 0; i < cfg.packs; i++) {
    if (i % lay.perRow === 0) {
      row = document.createElement('div');
      row.className = 'ps-row';
      shelf.appendChild(row);
    }
    const el = buildPack(setup, fill, rationBowl ? 'ps-bowl' : material, host, rationBowl);
    el.dataset.pack = String(i);
    el.addEventListener('click', (e) => {
      shell.interaction.noteMode(e.detail === 0 ? 'keyboard' : 'tapToPlace');
      handle(i);
    });
    packEls.push(el);
    row!.appendChild(el);
  }

  function handle(i: number): void {
    if (!model.handle(i).accepted) {
      shell.recordRejection();
      return;
    }
    shell.markActivity();
    render(i);
  }

  /** Draw every pack's state; the one just handled makes its own sound and move. */
  function render(just?: number): void {
    const st = model.state();
    packEls.forEach((el, i) => {
      const done = st.handled[i] === true;
      el.classList.toggle('ps-pack--done', done);
      el.setAttribute('aria-pressed', String(done));
    });
    if (just === undefined) return;
    const el = packEls[just];
    if (!el) return;
    // Set down: the same soft cue (and caption) as any item put in its place.
    cues.land(itemKind);
    if (setup.style === 'bag') {
      // The scoops tumble into the open mouth (cosmetic; reduced motion: none).
      el.querySelectorAll<HTMLElement>('.ps-item').forEach((item) => {
        const r = item.getBoundingClientRect();
        hopFrom(item, new DOMRect(r.left, r.top - lay.cell * 1.2, r.width, r.height), {
          reduced: host.reducedMotion, arcPx: 0, durationMs: feel.packs.pourMs,
        });
      });
    }
  }

  shell.onUndo(() => {
    if (!model.undo()) return;
    shell.noteUndo();
    render();
  });
  shell.setSerializer(() => model.serialize());

  const bridgeSpec = (): BridgeSpec => ({
    groups: Array.from({ length: cfg.packs }, () => ({ size: cfg.perPack })),
    captionKey: 'minigame.bridge.groupsOf',
    captionSlots: { groups: cfg.packs, size: cfg.perPack },
    ...groupingEquation('total', cfg.packs, cfg.perPack),
  });

  attachCommitFlow({
    *complete() {
      // The answer is in: the rest of the packs are handled, one at a time.
      for (let i = model.nextWaiting(); i >= 0; i = model.nextWaiting()) {
        model.handle(i);
        render(i);
        yield;
      }
    },
    stepIntervalMs: feel.minigamesExt.completionStepMs,
    shell,
    host,
    classify: () => model.classifyCommit(),
    onIncorrectFirst: () => undefined,
    onIncomplete: () => shell.promptCaption('minigame.packs.hint'),
    bridge: () => {
      // Twelve groups of twelve must fit a phone: shrink the shared boxes to suit.
      const layer = shell.bridgeLayer;
      // The layer is hidden until the bridge starts: measure the box it covers.
      const box = layer.parentElement ?? host.root;
      const w = (box.clientWidth || window.innerWidth) - 32;
      const h = (box.clientHeight || window.innerHeight) - 32;
      layer.classList.add('ps-bridge');
      const dot = bridgeDotPx(cfg.packs, cfg.perPack, w, h);
      layer.style.setProperty('--ps-bdot', `${dot}px`);
      // At most six groups a row (12 stands 6 and 6, never 11 and 1); a group is 7.8 dots wide.
      layer.style.setProperty('--ps-bmax', `${Math.ceil(6 * (7.8 * dot + 4) + 5 * feel.packs.bridgeGapPx) + 1}px`);
      layer.style.setProperty('--ps-bgap', `${feel.packs.bridgeGapPx}px`);
      return { spec: bridgeSpec(), sceneGroupEls: packEls };
    },
    extras: () => {
      const handled = model.handledCount();
      return {
        firstStableState: null,
        commitmentType: handled > 0 ? 'packs-handled' : 'stated',
        revisionsBeforeCommit: handled,
        strategyObservations: handled === cfg.packs ? ['handled-every-pack'] : handled > 0 ? ['handled-some-packs'] : [],
      };
    },
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: () => packEls.forEach((el) => el.classList.add('mg-highlight')),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      const i = model.nextWaiting();
      if (i >= 0) handle(i);
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      for (let i = model.nextWaiting(); i >= 0; i = model.nextWaiting()) model.handle(i);
      render();
    },
    setScaffolds: (p) => shell.applyScaffolds(p),
    restoreState: () => {
      if (model.silentRestore()) render();
    },
  };

  render();
  return {
    feedback,
    pause: () => shell.pause(),
    resume: () => shell.resume(),
    destroy: () => {
      scene.remove();
      shell.destroy();
    },
    serialize: () => model.serialize(),
  };
}

/** Sizes for one layout, as CSS variables on the scene (every pack reads the same ones). */
function applyLayoutVars(scene: HTMLElement, style: PackStyle, lay: PackLayout): void {
  const L = feel.packs;
  const gap = Math.max(2, Math.round(lay.cell * L.cellGapRatio));
  const pad = Math.max(L.minPadPx, Math.round(lay.cell * L.padRatio));
  let bodyH = lay.packH;
  if (style === 'box') bodyH -= Math.round(lay.cell * L.lidRatio);
  if (style === 'bag') bodyH -= Math.round(lay.cell * L.neckRatio);
  if (style === 'week') bodyH -= Math.round(lay.cell * L.dayLabelRatio);
  const set = (k: string, v: string | number): void => scene.style.setProperty(k, typeof v === 'number' ? `${v}px` : v);
  set('--ps-cell', lay.cell);
  set('--ps-gap', gap);
  set('--ps-pad', pad);
  set('--ps-w', lay.packW);
  set('--ps-h', lay.packH);
  set('--ps-body-h', bodyH);
  const lidH = Math.round(lay.cell * L.lidRatio);
  // Open, the lid is a strip standing behind the box: lifted and foreshortened.
  set('--ps-lid-open', `translateY(-${lidH}px) scaleY(${(lidH / Math.max(1, bodyH)).toFixed(3)})`);
  set('--ps-day-h', Math.round(lay.cell * L.dayLabelRatio));
  set('--ps-rows', String(lay.gridRows));
  set('--ps-cols', String(lay.gridCols));
}

export const packShelfMinigame: MinigameModule = { id: 'pack-shelf', mount };
