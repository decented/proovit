/**
 * balance-scale view — two pans on a beam. BalanceScaleModel is untouched;
 * this file only draws the beam, the pans and their controls.
 *
 * Mode is read off the task's unknown slot: 'moreSide' is the compare form
 * (tap the side that holds more, or 'the same'); 'needed' is the make-equal
 * form (add bags to the lighter pan until the beam levels). The beam's tilt
 * is a pure function of the two pans' current loads (never a free tween —
 * brief D11), stepped rather than animated under reduced motion.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { BalanceScaleModel } from '../models/balance-scale-model';
import type { BalanceScaleConfig, CompareChoice, SerializedBalanceScale } from '../models/balance-scale-model';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { hasItemArt } from '../shared/item-art';
import { croppedItemArt } from '../shared/prop-art';
import { resolvePromptKey } from '../shared/view-common';
import { iconSvg } from '../shared/icons';
import { applyScene } from '../shared/scene-art';
import { mixHex } from '../shared/mix-hex';
import { createLeapFx, dropFrames, settleFrames } from '../shared/leap-fx';
import { pictureUrl } from '../art/pictures';
import { feel } from '@tuning/index';
import { pillPrimary, pillSecondary } from '../shared/chrome-css';
import { createMeasureRow, isMeasureKind, materialFor, type MeasureRow } from '../shared/measure-vessel';
import { itemArt } from '../shared/item-art';

const STYLE_ID = 'balance-scale-styles';
const TILT_REFERENCE_GAP = 10;

/** The scale is drawn at one design size and scaled to the room the scene has. */
const DESIGN = { w: 560, h: 332 };
/** Inside a pan: the room the pile of items has, and the biggest and smallest an item is drawn. */
const PILE = { w: 200, h: 112, maxItem: 56, gap: 3 };
/** The beam's pivot, and how far each hook hangs from it. */
const PIVOT = { x: 280, y: 70 };
const HOOK_DX = 165;

/**
 * One item size for the whole task, so identical items stay identical and no
 * item changes size when a bag is added: the biggest that lets the larger of
 * the two loads fit in a pan, every item drawn, none overlapping.
 */
export function pickItemSize(maxLoad: number): { size: number; cols: number } {
  const n = Math.max(1, maxLoad);
  let best = { size: 0, cols: 1 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const size = Math.min(
      PILE.maxItem,
      Math.floor(PILE.w / cols) - PILE.gap,
      Math.floor(PILE.h / rows) - PILE.gap,
    );
    if (size >= best.size) best = { size, cols };
  }
  best.cols = Math.max(1, Math.floor((PILE.w + PILE.gap) / (best.size + PILE.gap)));
  return best;
}

/**
 * Where each of `n` items sits in a pan: a heap on the pan floor. Rows fill
 * from the bottom, each row centred, the top row the part-full one. Never
 * overlapping, never more than `n` places.
 */
export function pilePlaces(n: number, size: number, cols: number): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  const step = size + PILE.gap;
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    const col = i % cols;
    out.push({
      x: Math.round((PILE.w - inRow * step + PILE.gap) / 2 + col * step),
      y: Math.round(PILE.h - (row + 1) * step + PILE.gap),
    });
  }
  return out;
}

/** The beam's tilt: a pure function of the two loads (never a free tween). */
export function beamTiltDeg(leftLoad: number, rightLoad: number): number {
  const fraction = Math.max(-1, Math.min(1, (rightLoad - leftLoad) / TILT_REFERENCE_GAP));
  return fraction * feel.minigamesExt.beamMaxTiltDeg;
}

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const woodDeep = mixHex(p.woodDark, '#000000', 0.35);
  const brass = p.grain;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.bs-scene {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 10px; padding: 10px;
  pointer-events: auto; box-sizing: border-box;
}
/* The stage holds the scaled rig; its size is set from the scale. */
.bs-stage { position: relative; flex: 0 0 auto; width: ${DESIGN.w}px; height: ${DESIGN.h}px; }
.bs-rig { position: absolute; left: 0; top: 0; width: ${DESIGN.w}px; height: ${DESIGN.h}px; transform-origin: 0 0; }
.bs-shadow {
  position: absolute; left: 150px; top: ${DESIGN.h - 22}px; width: 260px; height: 22px; border-radius: 50%;
  background: rgb(40 28 12 / 0.3); filter: blur(3px);
}
/* The scale stands on the ground: a wide plinth, a post, then the pivot ball. */
.bs-base, .bs-pivot, .bs-beam, .bs-bowl { background: center / 100% 100% no-repeat; }
.bs-base { position: absolute; left: ${PIVOT.x - 101}px; top: ${DESIGN.h - 16 - 269}px; width: 202px; height: 269px; background-image: ${pictureUrl('scale-stand')}; }
.bs-pivot {
  position: absolute; left: ${PIVOT.x - 20}px; top: ${PIVOT.y - 20}px; width: 40px; height: 40px; z-index: 3; transform: none;
  background-image: ${pictureUrl('scale-boss')}; filter: drop-shadow(0 2px 2px rgb(0 0 0 / 0.35));
}
/* The beam, its cords and the pans: the beam and hangers tilt as one body about the pivot; each hanger
   (cord and pan together) then counter-rotates about its own hook so the pan always hangs level. */
.bs-assembly {
  position: absolute; left: ${PIVOT.x}px; top: ${PIVOT.y}px; width: 0; height: 0;
  transform-origin: 0 0; transform: rotate(0deg);
}
.bs-beam {
  position: absolute; left: -242px; top: -12px; width: 485px; height: 24px;
  background-image: ${pictureUrl('scale-beam')}; filter: drop-shadow(0 3px 3px rgb(0 0 0 / 0.3));
}
.bs-hanger { position: absolute; top: 0; width: 0; height: 0; transform-origin: 0 0; }
.bs-hanger--left { left: -${HOOK_DX}px; } .bs-hanger--right { left: ${HOOK_DX}px; }
.bs-hook {
  position: absolute; left: -9px; top: -9px; width: 18px; height: 18px; border-radius: 50%;
  border: 4px solid ${brass}; box-sizing: border-box; background: ${woodDeep}; z-index: 1;
}
.bs-cord { position: absolute; left: -95px; top: 0; width: 190px; height: 124px; overflow: visible; }
.bs-pan { position: absolute; left: -106px; top: 112px; width: 212px; height: 46px; }
.bs-bowl { position: absolute; left: -1px; top: -9px; width: 214px; height: 55px; background-image: ${pictureUrl('scale-pan')}; filter: drop-shadow(0 5px 4px rgb(0 0 0 / 0.28)); }
.bs-pan-buckets { position: absolute; left: 0; right: 0; bottom: 0; gap: 8px; flex-wrap: nowrap; }
.bs-add-tool { display: inline-block; width: 28px; height: 28px; margin: -6px 6px -6px -4px; vertical-align: middle; }
.bs-add-tool svg { width: 100%; height: 100%; }
.bs-pan-bags { position: absolute; left: 6px; bottom: calc(100% - 10px); width: ${PILE.w}px; height: ${PILE.h}px; }
.bs-bag { position: absolute; display: block; }
.bs-bag svg { display: block; width: 100%; height: 100%; }
/* The number sits on a plate on the pan's front. */
.bs-pan-count {
  position: absolute; left: 50%; top: 13px; transform: translateX(-50%); z-index: 2; min-width: 58px;
  padding: 0 12px; border-radius: 9px; background: ${p.uiPanel}; border: 3px solid ${woodDeep};
  font-size: 32px; line-height: 38px; font-weight: 800; color: ${p.uiInk}; text-align: center;
  box-shadow: 0 3px 0 ${woodDeep};
}
.bs-pan--chosen .bs-bowl {
  filter: drop-shadow(0 3px 0 ${p.uiDoorAction}) drop-shadow(0 -3px 0 ${p.uiDoorAction}) drop-shadow(3px 0 0 ${p.uiDoorAction}) drop-shadow(-3px 0 0 ${p.uiDoorAction});
}
.bs-choices { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
.bs-choice, .bs-add, .bs-commit {
  min-height: ${feel.interaction.proxyMinTargetPx}px; padding: 10px 20px;
  font: inherit; font-weight: 700; font-size: 16px; cursor: pointer;
  ${pillSecondary(p)}
}
.bs-choice--chosen { border-color: ${p.uiDoorFocus}; background: ${p.uiDoorAction}; color: #fff; }
.bs-commit { ${pillPrimary(p)} }
.bs-choice:focus-visible, .bs-add:focus-visible, .bs-commit:focus-visible {
  outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px;
}
.bs-add-row { display: flex; gap: 12px; align-items: center; }
.bs-choice:disabled, .bs-add:disabled { opacity: 0.55; cursor: default; }
@media (max-height: 900px) and (max-width: 599px) {
  .bs-scene { gap: 8px; padding: 8px; }
  .bs-choices { gap: 6px; flex-wrap: nowrap; }
  .bs-choice, .bs-add, .bs-commit { padding: 6px 8px; font-size: 14px; white-space: nowrap; }
}
`;
  document.head.appendChild(style);
}

function setupFromTask(task: ValidatedTaskInstance): BalanceScaleConfig {
  const v = task.variables;
  if (task.unknownSlot === 'needed') {
    const leftCount = typeof v.startAmount === 'number' ? v.startAmount : 2;
    const rightCount = typeof v.heavierAmount === 'number' ? v.heavierAmount : leftCount + 1;
    return { mode: 'make-equal', leftCount, rightCount };
  }
  const leftCount = typeof v.leftCount === 'number' ? v.leftCount : 2;
  const rightCount = typeof v.rightCount === 'number' ? v.rightCount : 2;
  return { mode: 'compare', leftCount, rightCount };
}

/**
 * What a bag on a pan looks like — the real item the chore handles (egg,
 * carrot, scoop of feed, jug, straw bale), drawn from the shared item-art
 * source so it matches the bench. A task with no item kind of its own keeps
 * the plain bag outline.
 */
function bagIcon(itemKind: string | undefined): string {
  return hasItemArt(itemKind) ? croppedItemArt(itemKind) : iconSvg('bag');
}

function mount(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  resumeState?: unknown,
): MinigameHandle {
  ensureStyles();
  const setup = setupFromTask(task);
  const model = resumeState
    ? BalanceScaleModel.restore(resumeState as SerializedBalanceScale)
    : new BalanceScaleModel(setup);
  const cfg = model.config;
  const canPair = cfg.mode === 'compare' && task.representation === 'animal-manipulative';

  const promptKey =
    cfg.mode === 'compare'
      ? resolvePromptKey(task, 'minigame.balanceScale.prompt.compare')
      : resolvePromptKey(task, 'minigame.balanceScale.prompt.makeEqual');

  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    commitKey: 'minigame.balanceScale.commit',
    promptKey,
    promptSlots: { ...task.promptSlots },
  });

  const scene = document.createElement('div');
  scene.className = 'bs-scene';
  scene.style.position = 'absolute';

  const itemKind = task.scenarioBinding.itemKind;
  const maxLoad = Math.max(cfg.leftCount, cfg.rightCount);
  const { size: itemSize, cols: pileCols } = pickItemSize(maxLoad);
  const icon = bagIcon(itemKind);
  const fx = createLeapFx();
  const motionOn = (): boolean => !host.reducedMotion && scene.closest('.mg-reduced-motion') === null;

  const stage = document.createElement('div');
  stage.className = 'bs-stage';
  const rig = document.createElement('div');
  rig.className = 'bs-rig';
  const decor = (cls: string): HTMLElement => {
    const el = document.createElement('div');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    return el;
  };
  // The beam, its cords and both pans tilt together as one assembly; each
  // hanger (cord and pan) then counter-rotates about its own hook (in render())
  // so the pan hangs level regardless.
  const assembly = document.createElement('div');
  assembly.className = 'bs-assembly';
  const beam = decor('bs-beam');
  const makeHanger = (side: 'left' | 'right'): { hanger: HTMLElement; pan: HTMLElement; bags: HTMLElement; countEl: HTMLElement } => {
    const hanger = document.createElement('div');
    hanger.className = `bs-hanger bs-hanger--${side}`;
    const hook = decor('bs-hook');
    const cord = decor('bs-cord');
    cord.innerHTML =
      `<svg viewBox="0 0 190 124" width="190" height="124" aria-hidden="true" focusable="false">` +
      `<path d="M95 0L5 120M95 0L185 120" fill="none" stroke="${feel.palette.twine}" stroke-width="4.5" stroke-linecap="round"/>` +
      `<path d="M95 0L5 120M95 0L185 120" fill="none" stroke="${feel.palette.woodLight}" stroke-width="1.2" stroke-dasharray="3 5" stroke-linecap="round"/></svg>`;
    const pan = document.createElement('div');
    pan.className = `bs-pan bs-pan--${side}`;
    const bowl = decor('bs-bowl');
    const bags = document.createElement('div');
    bags.className = 'bs-pan-bags';
    const countEl = document.createElement('div');
    countEl.className = 'bs-pan-count';
    pan.append(bowl, bags, countEl);
    hanger.append(cord, pan, hook);
    return { hanger, pan, bags, countEl };
  };
  const L = makeHanger('left');
  const R = makeHanger('right');
  const leftPan = L.pan;
  const rightPan = R.pan;
  const leftBags = L.bags;
  const rightBags = R.bags;
  const leftCountEl = L.countEl;
  const rightCountEl = R.countEl;
  assembly.append(beam, L.hanger, R.hanger);
  rig.append(decor('bs-shadow'), decor('bs-base'), assembly, decor('bs-pivot'));
  stage.appendChild(rig);

  const choices = document.createElement('div');
  choices.className = 'bs-choices';
  const choiceButtons = new Map<CompareChoice, HTMLButtonElement>();
  if (cfg.mode === 'compare') {
    for (const choice of ['left', 'right', 'equal'] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bs-choice';
      b.textContent = host.t(`minigame.balanceScale.choice.${choice}`);
      b.addEventListener('click', () => {
        shell.interaction.noteMode('tapToPlace');
        model.pickSide(choice);
        render();
        shell.markActivity();
      });
      choiceButtons.set(choice, b);
      choices.appendChild(b);
    }
  }

  const addRow = document.createElement('div');
  addRow.className = 'bs-add-row';
  const takeBtn = document.createElement('button');
  const addBtn = document.createElement('button');
  if (cfg.mode === 'make-equal') {
    takeBtn.type = 'button';
    takeBtn.className = 'bs-add';
    takeBtn.textContent = host.t('minigame.balanceScale.takeBag');
    takeBtn.addEventListener('click', () => {
      shell.interaction.noteMode('tapToPlace');
      if (model.removeBag().accepted) {
        shell.noteUndo();
        render();
      }
    });
    addBtn.type = 'button';
    addBtn.className = 'bs-add';
    addBtn.textContent = host.t('minigame.balanceScale.addBag');
    addBtn.addEventListener('click', () => {
      shell.interaction.noteMode('tapToPlace');
      if (!model.addBag().accepted) {
        shell.recordRejection();
        return;
      }
      render(true);
      // The beam settling under the new weight — a low wooden lean.
      host.cues.animal('mg.creak');
      shell.markActivity();
    });
    addRow.append(takeBtn, addBtn);
  } else if (canPair) {
    takeBtn.type = 'button';
    takeBtn.className = 'bs-add';
    takeBtn.textContent = host.t('minigame.balanceScale.takePair');
    takeBtn.addEventListener('click', () => {
      if (!model.takePair().accepted) return;
      shell.interaction.noteMode('tapToPlace');
      shell.markActivity();
      render();
    });
    addRow.append(takeBtn);
  }

  const commit = document.createElement('button');
  commit.type = 'button';
  commit.className = 'bs-commit';
  commit.textContent = host.t('minigame.balanceScale.commit');
  commit.addEventListener('click', () => shell.requestCommit());

  scene.append(stage, choices, addRow, commit);
  shell.scene.appendChild(scene);
  applyScene(scene, itemKind === 'egg' ? 'coop' : 'barn');

  /** Scale the rig so it is about half the scene's height, as wide as the room allows. */
  function fit(): void {
    const w = scene.clientWidth;
    const h = scene.clientHeight;
    if (!w || !h) return;
    const below = [choices, addRow, commit].reduce((sum, el) => sum + (el.offsetHeight ? el.offsetHeight + 10 : 0), 0);
    const room = Math.max(80, h - 20 - below);
    const k = Math.max(0.28, Math.min(1.5, (w - 20) / DESIGN.w, Math.min(room, h * 0.62) / DESIGN.h));
    rig.style.transform = `scale(${k.toFixed(4)})`;
    stage.style.width = `${Math.round(DESIGN.w * k)}px`;
    stage.style.height = `${Math.round(DESIGN.h * k)}px`;
  }
  const sizeWatch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => fit()) : null;
  sizeWatch?.observe(scene);

  const bagEls: Record<'left' | 'right', HTMLElement[]> = { left: [], right: [] };
  // A measure is a tool, not a load (N-80): each pan holds buckets of the
  // stuff itself, ten to a bucket, each with its level and its hung tag.
  const measure = isMeasureKind(itemKind) && task.representation !== 'neutral-manipulative';
  const panRows: Partial<Record<'left' | 'right', MeasureRow>> = {};
  if (measure && cfg.mode !== 'compare') {
    const toolIcon = document.createElement('span');
    toolIcon.className = 'bs-add-tool';
    toolIcon.setAttribute('aria-hidden', 'true');
    toolIcon.innerHTML = itemArt(itemKind);
    addBtn.prepend(toolIcon);
  }
  /** Exactly `count` pictures in a pan: add or remove at the end, then set every place. */
  function showBags(side: 'left' | 'right', el: HTMLElement, count: number, pour = false): HTMLElement | null {
    if (measure) {
      let row = panRows[side];
      if (!row) {
        row = createMeasureRow({ shape: 'bucket', material: materialFor(itemKind), px: 92, reduced: !motionOn() });
        row.root.classList.add('bs-pan-buckets');
        el.appendChild(row.root);
        panRows[side] = row;
      }
      row.setCount(count, pour);
      return null;
    }
    const list = bagEls[side];
    while (list.length > count) list.pop()!.remove();
    let added: HTMLElement | null = null;
    while (list.length < count) {
      const bag = document.createElement('span');
      bag.className = 'bs-bag';
      bag.innerHTML = icon;
      el.appendChild(bag);
      list.push(bag);
      added = bag;
    }
    const spots = pilePlaces(count, itemSize, pileCols);
    list.forEach((bag, i) => {
      bag.style.left = `${spots[i]!.x}px`;
      bag.style.top = `${spots[i]!.y}px`;
      bag.style.width = `${itemSize}px`;
      bag.style.height = `${itemSize}px`;
    });
    return added;
  }

  let shownDeg: number | null = null;
  function render(dropped = false): void {
    const leftLoad = model.leftLoad();
    const rightLoad = model.rightLoad();
    leftCountEl.textContent = String(leftLoad);
    rightCountEl.textContent = String(rightLoad);
    const newBag = showBags('left', leftBags, leftLoad, dropped);
    showBags('right', rightBags, rightLoad);

    // The heavier pan sits lower: the assembly (beam + hangers) tilts as one
    // rigid body about the pivot, then each hanger counter-rotates about its
    // hook so the pan (and what is in it) always hangs level.
    const deg = beamTiltDeg(leftLoad, rightLoad);
    assembly.style.transform = `rotate(${deg}deg)`;
    L.hanger.style.transform = `rotate(${-deg}deg)`;
    R.hanger.style.transform = `rotate(${-deg}deg)`;
    // Cosmetic only: a new bag falls into its pan, and the beam finds its angle with a small overshoot.
    if (motionOn() && shownDeg !== null) {
      if (dropped && newBag) fx.play(newBag, dropFrames(feel.leap.bagFallPx), feel.leap.dropMs);
      if (deg !== shownDeg) {
        const ms = feel.leap.beamSettleMs;
        const o = '0px 0px';
        fx.play(assembly, settleFrames(shownDeg, deg, o), ms, { easing: 'ease-out' });
        fx.play(L.hanger, settleFrames(-shownDeg, -deg, o), ms, { easing: 'ease-out' });
        fx.play(R.hanger, settleFrames(-shownDeg, -deg, o), ms, { easing: 'ease-out' });
      }
    }
    shownDeg = deg;

    if (cfg.mode === 'compare') {
      takeBtn.disabled = !leftLoad || !rightLoad;
      const chosen = model.state().choice;
      for (const [choice, btn] of choiceButtons) {
        btn.classList.toggle('bs-choice--chosen', chosen === choice);
      }
      leftPan.classList.toggle('bs-pan--chosen', chosen === 'left');
      rightPan.classList.toggle('bs-pan--chosen', chosen === 'right');
    } else {
      takeBtn.disabled = model.state().added <= 0;
      addBtn.disabled = leftLoad >= rightLoad;
    }
    shell.setCommitEnabled(model.canCommit());
  }

  shell.onUndo(() => {
    if (!model.undo()) return;
    shell.noteUndo();
    render();
  });
  shell.setSerializer(() => model.serialize());

  attachCommitFlow({
    *complete() {
      if (cfg.mode === 'compare') model.pickSide(model.trueRelation());
      else while (model.addBag().accepted) {
        render();
        yield;
      }
      render();
    },
    shell,
    host,
    classify: () => model.classifyCommit(),
    onIncorrectFirst: () =>
      shell.promptCaption(
        cfg.mode === 'compare' ? 'minigame.balanceScale.notThatSide' : 'minigame.balanceScale.notBalanced',
      ),
    onIncomplete: () => shell.promptCaption('minigame.balanceScale.pickASide'),
    bridge: () => null, // a stated comparison/added count has no group structure to morph
    extras: () => ({
      undoCount: model.undoCount,
      commitmentType: cfg.mode === 'compare' ? 'side-tapped' : 'bags-added',
    }),
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: () => stage.classList.add('mg-highlight'),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      if (canPair) {
        model.takePair();
      } else if (cfg.mode === 'compare') {
        model.pickSide(model.trueRelation());
      } else if (model.leftLoad() < cfg.rightCount) {
        model.addBag();
      }
      render();
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      if (cfg.mode === 'compare') {
        model.pickSide(model.trueRelation());
      } else {
        // Leave the last bag for the child.
        while (model.leftLoad() < cfg.rightCount - 1) {
          if (!model.addBag().accepted) break;
        }
      }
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
      fx.clear();
      sizeWatch?.disconnect();
      scene.remove();
      shell.destroy();
    },
    serialize: () => model.serialize(),
  };
}

export const balanceScaleMinigame: MinigameModule = { id: 'balance-scale', mount };
