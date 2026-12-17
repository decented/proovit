/**
 * order-counter view — the feed merchant's counter, in 2D.
 *
 * Sacks on the shelf in whatever sizes the merchant stocks, and an order tray
 * on the counter. The child builds the order out of what is there; the running
 * total is the weight on the tray, not a marked answer. Handing the order over
 * is the commitment.
 *
 * Flat rather than a room on purpose: this is a counter you stand at and a set
 * of sacks you compare by size, and side-on shows relative size honestly. A
 * pack of five should LOOK like five singles, which is the whole point — and
 * perspective would undermine exactly that comparison.
 *
 * FeedOrderModel is untouched. This file only translates.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { FeedOrderModel } from '../models/feed-order-model';
import type { SerializedFeedOrder } from '../models/feed-order-model';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { orderSetup } from '../shared/task-config';
import { piecesWord, resolvePromptKey } from '../shared/view-common';
import { mixHex } from '../shared/mix-hex';
import { createLeapFx, hopFrames } from '../shared/leap-fx';
import { framedIn, picture, pictureUrl } from '../art/pictures';
import { feel } from '@tuning/index';
import { pillPrimary } from '../shared/chrome-css';

const STYLE_ID = 'order-counter-styles';

/**
 * The shop behind the counter: a plank wall, two shelves with tins and jars,
 * and the floor. Scenery only (nothing here looks like a sack or anything
 * else the child counts), and the middle stays calm.
 */
function shopBackdrop(): string {
  return (
    `<svg class="oc-wall" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" style="position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none">` +
    `<rect width="1000" height="560" fill="${mixHex(feel.palette.woodLight, '#ffffff', 0.2)}"/><image href="${picture('feed-shop')}" width="1000" height="560"/></svg>`
  );
}

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.oc-scene { position: absolute; inset: 0; pointer-events: auto; overflow: hidden; isolation: isolate; }
.oc-body {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: safe center; gap: 10px; padding: 12px 12px 14px;
  box-sizing: border-box; overflow-x: hidden; overflow-y: auto;
}
.oc-body > * { flex: 0 0 auto; }
.oc-note {
  padding: 10px 20px; border-radius: 10px; background: ${p.uiPanel};
  border: 2px solid ${p.woodDark}; font-weight: 700; font-size: 20px;
  color: ${p.uiInk}; box-shadow: 0 3px 0 ${p.woodDark}, 0 6px 12px rgb(0 0 0 / 0.12);
}
/* The stock on the counter, and the tray the order is built on: side by side where there is room. */
.oc-work { display: flex; flex-direction: column; align-items: center; gap: 22px; max-width: 100%; }
@media (min-width: 760px) { .oc-work { flex-direction: row; align-items: flex-end; gap: 44px; } }
.oc-stock, .oc-traywrap { display: flex; flex-direction: column; align-items: center; gap: 8px; max-width: 100%; }
/* The counter: sacks stand on its top board; below it, a panelled front. */
.oc-shelf {
  position: relative; display: flex; flex-wrap: wrap; gap: 12px; justify-content: center;
  align-items: flex-end; width: max-content; min-width: min(300px, 92vw); max-width: min(460px, 94vw);
  padding: 22px 18px 0; min-height: 124px; margin-bottom: 44px;
}
.oc-shelf::after {
  content: ''; position: absolute; left: -12px; right: -12px; top: 100%; height: 16px; z-index: 1;
  border: 3px solid transparent; box-sizing: border-box; ${framedIn('plank-edge', 7)}
}
.oc-shelf::before {
  content: ''; position: absolute; left: -4px; right: -4px; top: calc(100% + 16px); height: 30px;
  border: 3px solid transparent; box-sizing: border-box; ${framedIn('bench-edge', 8)} filter: drop-shadow(0 6px 6px rgb(0 0 0 / 0.3));
}
.oc-tray {
  position: relative; display: flex; flex-wrap: wrap; gap: 10px; justify-content: center;
  align-items: flex-end; width: max-content; min-width: min(280px, 92vw); max-width: min(520px, 94vw); min-height: 128px;
  padding: 14px 16px 10px; box-sizing: border-box;
  border: 6px solid transparent; ${framedIn('panel-wood', 20, 16)} filter: drop-shadow(0 8px 8px rgb(40 24 8 / 0.4));
}
/* A sack's height shows its size, so five singles and a pack of five read as
   the same amount of feed. That comparison is the task. */
.oc-sack {
  position: relative; isolation: isolate;
  display: flex; align-items: flex-end; justify-content: center;
  width: 66px; border: 0; padding: 0 0 8px; background: transparent;
  color: ${p.uiInk}; font-weight: 800; font-size: 22px; cursor: pointer;
  filter: drop-shadow(0 3px 2px rgb(0 0 0 / 0.28));
}
/* The sack itself: one of three, whichever is nearest the height the button has been given. */
.oc-sack::after {
  content: ''; position: absolute; z-index: -1; inset: -6px -2px 0; background: ${pictureUrl('sack-middle')} bottom / 100% 100% no-repeat;
}
.oc-sack[data-sack='small']::after { background-image: ${pictureUrl('sack-small')}; }
.oc-sack[data-sack='tall']::after { background-image: ${pictureUrl('sack-tall')}; }
.oc-sack:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 3px; }
.oc-label {
  padding: 3px 12px; border-radius: 10px; background: ${p.uiPanel}; border: 2px solid ${p.woodDark};
  box-shadow: 0 3px 0 ${p.woodDark}; font-weight: 700; color: ${p.uiInk};
}
.oc-total {
  padding: 0 18px; border-radius: 12px; background: ${p.uiPanel}; border: 2px solid ${p.woodDark};
  box-shadow: 0 3px 0 ${p.woodDark}; font-size: 28px; font-weight: 800; color: ${p.uiInk};
}
.oc-hand {
  min-height: ${feel.interaction.proxyMinTargetPx}px; padding: 12px 26px;
  font: inherit; ${pillPrimary(p)}
  font-size: 18px; cursor: pointer;
}
`;
  document.head.appendChild(style);
}

/** Sacks are drawn to scale, within sensible bounds for a touch target. */
function sackHeight(size: number, maxSize: number): number {
  const min = 52;
  const max = 104;
  if (maxSize <= 1) return min;
  return Math.round(min + ((max - min) * (size - 1)) / (maxSize - 1));
}

/** Gives a sack its height, and the picture that is right for it. */
function fillSack(b: HTMLElement, height: number): void {
  b.style.height = `${height}px`;
  b.dataset.sack = height < 70 ? 'small' : height < 92 ? 'middle' : 'tall';
}

function mount(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  resumeState?: unknown,
): MinigameHandle {
  ensureStyles();
  const setup = orderSetup(task);
  const model = resumeState
    ? FeedOrderModel.restore(resumeState as SerializedFeedOrder)
    : new FeedOrderModel({ requiredTotal: setup.requiredTotal, tileSizes: setup.tileSizes });
  const cfg = model.config;
  const maxSize = Math.max(...cfg.tileSizes, 1);

  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    commitKey: 'minigame.order.commit',
    promptKey: resolvePromptKey(task, 'minigame.order.prompt.total'),
    promptSlots: { total: cfg.requiredTotal, pieces: piecesWord(host, task), ...task.promptSlots },
  });

  let firstStableState: unknown | null = null;
  let revisions = 0;
  let stableTimer: ReturnType<typeof setTimeout> | null = null;

  const scene = document.createElement('div');
  scene.className = 'oc-scene';
  scene.style.position = 'absolute';
  scene.insertAdjacentHTML('afterbegin', shopBackdrop());
  const body = document.createElement('div');
  body.className = 'oc-body';
  scene.appendChild(body);
  const fx = createLeapFx();
  const motionOn = (): boolean => !host.reducedMotion && scene.closest('.mg-reduced-motion') === null;

  const note = document.createElement('div');
  note.className = 'oc-note';
  // N-81: the label names the order, never the amount it needs. The words
  // ask the question; the counter only shows what is on the tray.
  note.textContent = host.t('minigame.order.yourOrder');

  const shelfLabel = document.createElement('div');
  shelfLabel.className = 'oc-label';
  shelfLabel.textContent = host.t('minigame.order.shelf');
  const shelf = document.createElement('div');
  shelf.className = 'oc-shelf';

  const trayLabel = document.createElement('div');
  trayLabel.className = 'oc-label';
  trayLabel.textContent = host.t('minigame.order.tray');
  const tray = document.createElement('div');
  tray.className = 'oc-tray';

  const total = document.createElement('div');
  total.className = 'oc-total';

  const hand = document.createElement('button');
  hand.type = 'button';
  hand.className = 'oc-hand';
  hand.textContent = host.t('minigame.order.hand');
  hand.addEventListener('click', () => shell.requestCommit());

  const stock = document.createElement('div');
  stock.className = 'oc-stock';
  stock.append(shelfLabel, shelf);
  const trayWrap = document.createElement('div');
  trayWrap.className = 'oc-traywrap';
  trayWrap.append(trayLabel, tray);
  const work = document.createElement('div');
  work.className = 'oc-work';
  work.append(stock, trayWrap);
  body.append(note, work, total, hand);
  shell.scene.appendChild(scene);

  function noteChange(): void {
    revisions++;
    shell.markActivity();
    if (stableTimer) clearTimeout(stableTimer);
    stableTimer = setTimeout(() => {
      if (firstStableState === null) firstStableState = [...model.state().tray];
    }, feel.interaction.stableStateMs);
  }

  function buildShelf(): void {
    shelf.replaceChildren();
    for (const size of cfg.tileSizes) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'oc-sack';
      fillSack(b, sackHeight(size, maxSize));
      b.textContent = String(size);
      b.setAttribute(
        'aria-label',
        size === 1
          ? host.t('minigame.order.unitTile', { piece: piecesWord(host, task) })
          : host.t('minigame.order.packTile', { size }),
      );
      b.addEventListener('click', () => {
        shell.interaction.noteMode('tapToPlace');
        if (!model.addTile(size).accepted) {
          shell.recordRejection();
          return;
        }
        render(b.getBoundingClientRect());
        noteChange();
      });
      shelf.appendChild(b);
    }
  }

  /** The sack just added hops from the shelf to the tray and lands with a squash. The same element, moved, then animated from where it was. */
  function hopToTray(from: DOMRect): void {
    const sack = tray.lastElementChild;
    if (!sack || !motionOn()) return;
    const to = sack.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height - (to.top + to.height);
    fx.play(sack, hopFrames(dx, dy, feel.leap.sackPeakPx), feel.leap.hopMs, { easing: 'ease-in-out' });
  }

  function render(hopFrom?: DOMRect): void {
    tray.replaceChildren();
    model.state().tray.forEach((size, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'oc-sack';
      fillSack(b, sackHeight(size, maxSize));
      b.textContent = String(size);
      b.setAttribute('aria-label', host.t('minigame.order.takeBack'));
      b.addEventListener('click', () => {
        shell.interaction.noteMode('tapToPlace');
        if (!model.removeTileAt(i).accepted) return;
        render();
        noteChange();
      });
      tray.appendChild(b);
    });
    if (hopFrom) hopToTray(hopFrom);
    total.textContent = host.t('minigame.order.onTray', { n: model.trayTotal() });
    shell.setCommitEnabled(model.canCommit());
    // N-81: no "packs won't land on the total" nudge while the order is
    // being made up: it told the child the target and that they had passed
    // it before anything was handed over. The commit snapshot still records
    // whether the tray went over with packs on it.
  }

  shell.onUndo(() => {
    if (!model.undo()) return;
    shell.noteUndo();
    render();
  });
  shell.setSerializer(() => model.serialize());

  attachCommitFlow({
    *complete() {
      while (model.trayTotal() > cfg.requiredTotal) model.removeTileAt(model.state().tray.length - 1);
      const sizes = [...cfg.tileSizes].sort((a, b) => b - a);
      while (model.trayTotal() < cfg.requiredTotal) {
        const gap = cfg.requiredTotal - model.trayTotal();
        const size = sizes.find(s => s <= gap);
        if (!size) break;
        model.addTile(size);
        render();
        yield;
      }
      render();
    },
    shell,
    host,
    classify: () => model.classifyCommit(),
    onIncorrectFirst: () => shell.promptCaption('minigame.order.notRight'),
    onIncomplete: () => shell.promptCaption('minigame.order.nothingOnTray'),
    bridge: () => null, // composing a total has no group structure to morph
    extras: () => ({
      undoCount: model.undoCount,
      firstStableState,
      commitmentType: 'order-handed',
      revisionsBeforeCommit: revisions,
    }),
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: () => shelf.classList.add('mg-highlight'),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      const gap = cfg.requiredTotal - model.trayTotal();
      const best = [...cfg.tileSizes].filter((s) => s <= gap).sort((a, b) => b - a)[0];
      if (best !== undefined) model.addTile(best);
      render();
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      let guard = cfg.requiredTotal * 2;
      // Leave the last step for the child.
      while (model.trayTotal() < cfg.requiredTotal - 1 && guard-- > 0) {
        const gap = cfg.requiredTotal - 1 - model.trayTotal();
        const best = [...cfg.tileSizes].filter((s) => s <= gap).sort((a, b) => b - a)[0];
        if (best === undefined) break;
        model.addTile(best);
      }
      render();
    },
    setScaffolds: (p) => shell.applyScaffolds(p),
    restoreState: () => {
      if (model.silentRestore()) render();
    },
  };

  buildShelf();
  render();

  return {
    feedback,
    pause: () => shell.pause(),
    resume: () => shell.resume(),
    destroy: () => {
      if (stableTimer) clearTimeout(stableTimer);
      fx.clear();
      scene.remove();
      shell.destroy();
    },
    serialize: () => model.serialize(),
  };
}

export const orderCounterMinigame: MinigameModule = { id: 'feed-order', mount };
