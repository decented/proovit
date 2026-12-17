/**
 * fact-triangle view — the barn-door fact family. Product on top, the two
 * factors below; one corner is blank and the child keys it. FactTriangleModel
 * is untouched; this file only draws the triangle and the keypad.
 *
 * "One corner is blank" covers both directions of the same family: when the
 * PRODUCT is blank the child is retrieving a multiplication fact; when a
 * FACTOR is blank (the product and the other factor given) the child is
 * retrieving the matching division fact. Same triangle, same model — the
 * template decides which corner via task.unknownSlot, this view just reads it.
 *
 * On a correct commit the shared EquationBridge says the family both ways
 * (6 × 7 = 42, then 42 ÷ 7 = 6) — but only at stage R0 (attachCommitFlow's own
 * rule): the first time a fact is met as a diagram it gets said out loud both
 * ways once; once it is fluent enough to be purely symbolic the flourish
 * stops, which is the right shape for a fast-retrieval surface.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { FactTriangleModel } from '../models/fact-triangle-model';
import type { FactTriangleConfig, FactTriangleCorner, SerializedFactTriangle } from '../models/fact-triangle-model';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { triangleEquation, type BridgeSpec } from '../shared/equation-bridge';
import { resolvePromptKey } from '../shared/view-common';
import { isNeutralRung } from '../shared/view-common';
import { croppedItemArt, nailArt } from '../shared/prop-art';
import { mixHex } from '../shared/mix-hex';
import { createLeapFx, swingFrames } from '../shared/leap-fx';
import { pictureUrl } from '../art/pictures';
import { feel } from '@tuning/index';
import { pillPrimary, pillSecondary } from '../shared/chrome-css';

const STYLE_ID = 'fact-triangle-styles';
const MAX_ENTRY_DIGITS = 3;

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
/* The barn door, with the slates hanging on it from a nail. */
.ft-scene {
  position: absolute; inset: 0; pointer-events: auto; overflow: hidden; container-type: size;
  background: ${pictureUrl('barn-door')} center / 100% 100% no-repeat ${p.barnRed};
}
.ft-body {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: safe center; gap: 14px; padding: 22px 14px 14px;
  box-sizing: border-box; overflow-x: hidden; overflow-y: auto;
}
.ft-body > * { flex: 0 0 auto; }
/* Three framed chalk slates on rope: one hangs from a nail, the other two hang from it. */
.ft-triangle {
  --s: clamp(72px, 22cqh, 130px);
  position: relative; z-index: 1; width: calc(var(--s) * 3.2); height: calc(var(--s) * 2.55); flex: 0 0 auto;
}
.ft-ropes { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ft-top { position: absolute; left: calc(var(--s) * 1.1); top: 0; width: var(--s); height: calc(var(--s) * 1.27); transform-origin: 50% 0; }
.ft-nail { position: absolute; left: 50%; top: -4px; width: 14px; height: 34px; transform: translateX(-50%); z-index: 2; }
.ft-nail svg { display: block; width: 100%; height: 100%; }
.ft-vrope { position: absolute; left: 0; top: 0; width: 100%; height: calc(var(--s) * 0.4); overflow: visible; }
.ft-corner {
  position: absolute; width: var(--s); height: calc(var(--s) * 0.92); box-sizing: border-box;
  border-radius: 8px; border: calc(var(--s) * 0.07) solid transparent;
  border-image: ${pictureUrl('slate')} 28 fill / 1.15 stretch; filter: drop-shadow(0 6px 6px rgb(0 0 0 / 0.4));
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: calc(var(--s) * 0.02);
}
.ft-corner--top { left: 0; top: calc(var(--s) * 0.35); }
.ft-corner--left { left: 0; bottom: 0; }
.ft-corner--right { right: 0; bottom: 0; }
.ft-corner--blank { box-shadow: 0 0 0 4px ${mixHex(p.uiDoorAction, '#ffffff', 0.45)}; }
/* Chalk: a soft off-white with a faint halo, a touch off the level like a hand wrote it. */
.ft-num {
  font-family: 'Bradley Hand', 'Segoe Print', 'Chalkboard SE', 'Comic Neue', 'Comic Sans MS', cursive, sans-serif;
  font-size: calc(var(--s) * 0.42); line-height: 1; font-weight: 800; color: #f4f1e6; letter-spacing: 0.03em;
  text-shadow: 0 0 2px rgb(255 255 255 / 0.55), 1px 1px 0 rgb(0 0 0 / 0.3); transform: rotate(-2deg);
}
.ft-corner--blank .ft-num { color: #fff; }
.ft-icon { width: calc(var(--s) * 0.34); height: calc(var(--s) * 0.34); }
.ft-icon svg { display: block; width: 100%; height: 100%; }
.ft-keys { position: relative; z-index: 1; display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; max-width: min(660px, 94vw); }
.ft-key {
  min-width: ${feel.interaction.proxyMinTargetPx}px; min-height: ${feel.interaction.proxyMinTargetPx}px;
  font-size: 20px; font-weight: 700;
  ${pillSecondary(p)} cursor: pointer;
}
.ft-key:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; }
.ft-commit {
  position: relative; z-index: 1;
  min-height: ${feel.interaction.proxyMinTargetPx}px; padding: 12px 26px;
  font: inherit; ${pillPrimary(p)}
  /* It hangs on a red barn wall, so the pill keeps a paper edge to stand out. */
  border-color: ${p.uiPanel};
  font-size: 18px; cursor: pointer;
}
`;
  document.head.appendChild(style);
}

/** The item the chore handles, as the real picture (cropped to fill its place). */
function itemPicture(itemKind: string | undefined, neutral: boolean): string {
  return croppedItemArt(itemKind ?? 'basket', { neutral });
}

function setupFromTask(task: ValidatedTaskInstance): FactTriangleConfig {
  const v = task.variables;
  const a = typeof v.a === 'number' ? v.a : 1;
  const b = typeof v.b === 'number' ? v.b : 1;
  const product = typeof v.product === 'number' ? v.product : a * b;
  const unknown: FactTriangleCorner =
    task.unknownSlot === 'a' || task.unknownSlot === 'b' || task.unknownSlot === 'product'
      ? task.unknownSlot
      : 'product';
  return { a, b, product, unknown };
}

/** Dot-group visual for the bridge (brief D3) — capped so a big fact does not
 *  render a hundred-plus individual dots. The picture and caption state the
 *  relationship the question asked: with the first factor blank the prompt
 *  reads "{b} groups of what number?", so the picture is {b} groups of {a}
 *  (N-10). Otherwise it is {a} groups of {b}. */
export function familyBridgeSpec(cfg: FactTriangleConfig): BridgeSpec {
  const groupCount = cfg.unknown === 'a' ? cfg.b : cfg.a;
  const groupSize = cfg.unknown === 'a' ? cfg.a : cfg.b;
  const groups =
    cfg.a * cfg.b <= 60
      ? Array.from({ length: groupCount }, () => ({ size: groupSize }))
      : [{ size: cfg.a * cfg.b }];
  return {
    groups,
    captionKey: 'minigame.bridge.mult',
    captionSlots: { a: groupCount, b: groupSize, c: cfg.product },
    // The equation solves FOR the blank corner from the two knowns (decision
    // N-10) — never dividing by the very number the child just found.
    ...triangleEquation(cfg.unknown, cfg.a, cfg.b, cfg.product),
  };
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
    ? FactTriangleModel.restore(resumeState as SerializedFactTriangle)
    : new FactTriangleModel(setup);
  const cfg = model.config;
  const picture = itemPicture(task.scenarioBinding.itemKind, isNeutralRung(task));

  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    workingGroupSize: cfg.unknown === 'b' ? cfg.a : cfg.b,
    commitKey: 'minigame.factTriangle.commit',
    promptKey: resolvePromptKey(task, 'minigame.factTriangle.prompt'),
    promptSlots: { ...task.promptSlots },
  });

  const scene = document.createElement('div');
  scene.className = 'ft-scene';
  scene.style.position = 'absolute';
  const body = document.createElement('div');
  body.className = 'ft-body';
  const fx = createLeapFx();
  const motionOn = (): boolean => !host.reducedMotion && scene.closest('.mg-reduced-motion') === null;

  const rope = feel.palette.twine;
  const triangle = document.createElement('div');
  triangle.className = 'ft-triangle';
  // The two lower slates hang from the top slate's bottom corners on short V-ropes.
  const ropes = document.createElement('div');
  ropes.className = 'ft-ropes';
  ropes.setAttribute('aria-hidden', 'true');
  ropes.innerHTML =
    `<svg viewBox="0 0 320 255" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true" focusable="false">` +
    `<path d="M113 120L12 160M113 120L88 160M207 120L232 160M207 120L308 160" fill="none" stroke="${rope}" stroke-width="4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>` +
    `<circle cx="113" cy="120" r="5" fill="${feel.palette.scoopMetalDark}"/><circle cx="207" cy="120" r="5" fill="${feel.palette.scoopMetalDark}"/></svg>`;
  // The top slate and its nail and rope swing together, about the nail.
  const top = document.createElement('div');
  top.className = 'ft-top';
  const nail = document.createElement('div');
  nail.className = 'ft-nail';
  nail.setAttribute('aria-hidden', 'true');
  nail.innerHTML = nailArt();
  const vrope = document.createElement('div');
  vrope.className = 'ft-vrope';
  vrope.setAttribute('aria-hidden', 'true');
  vrope.innerHTML = `<svg viewBox="0 0 100 40" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true" focusable="false"><path d="M50 4L7 40M50 4L93 40" fill="none" stroke="${rope}" stroke-width="4" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  top.append(vrope, nail);

  function makeCorner(corner: FactTriangleCorner, place: 'top' | 'left' | 'right'): HTMLElement {
    const el = document.createElement('div');
    el.className = `ft-corner ft-corner--${place}`;
    if (corner === cfg.unknown) el.classList.add('ft-corner--blank');
    const num = document.createElement('div');
    num.className = 'ft-num';
    const icon = document.createElement('div');
    icon.className = 'ft-icon';
    icon.innerHTML = picture;
    el.append(num, icon);
    return el;
  }
  const topCorner = makeCorner('product', 'top');
  const leftCorner = makeCorner('a', 'left');
  const rightCorner = makeCorner('b', 'right');
  top.appendChild(topCorner);
  triangle.append(ropes, top, leftCorner, rightCorner);

  const keys = document.createElement('div');
  keys.className = 'ft-keys';
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '⌫']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ft-key';
    b.textContent = k;
    b.setAttribute('aria-label', k === '⌫' ? host.t('minigame.numeric.delete') : k);
    b.addEventListener('click', () => {
      shell.interaction.noteMode('tapToPlace');
      if (k === '⌫') setEntry(entry.slice(0, -1));
      else if (entry.length < MAX_ENTRY_DIGITS) setEntry(entry + k);
    });
    keys.appendChild(b);
  }

  const commit = document.createElement('button');
  commit.type = 'button';
  commit.className = 'ft-commit';
  commit.textContent = host.t('minigame.factTriangle.commit');
  commit.addEventListener('click', () => shell.requestCommit());

  body.append(triangle, keys, commit);
  scene.append(body);
  shell.scene.appendChild(scene);

  let entry = typeof model.state().value === 'number' ? String(model.state().value) : '';

  /** The top slate swings gently once when a number is written, then hangs still. */
  function swing(): void {
    if (motionOn()) fx.play(top, swingFrames(feel.leap.slateSwingDeg), feel.leap.slateSwingMs, { easing: 'ease-in-out' });
  }

  function setEntry(next: string): void {
    if (next !== '' && next !== entry) swing();
    entry = next;
    const n = entry === '' ? null : Number(entry);
    if (n === null) model.clear();
    else model.setValue(n);
    render();
    shell.markActivity();
  }

  function render(): void {
    const known: Record<FactTriangleCorner, HTMLElement> = {
      product: topCorner,
      a: leftCorner,
      b: rightCorner,
    };
    for (const corner of ['product', 'a', 'b'] as const) {
      const numEl = known[corner].querySelector('.ft-num')!;
      if (corner === cfg.unknown) {
        const v = model.state().value;
        numEl.textContent = v === null ? '?' : String(v);
      } else {
        numEl.textContent = String(cfg[corner]);
      }
    }
    shell.setCommitEnabled(model.canCommit());
  }

  const onKeyDown = (e: KeyboardEvent): void => {
    if (/^[0-9]$/.test(e.key) && entry.length < MAX_ENTRY_DIGITS) {
      shell.interaction.noteMode('keyboard');
      setEntry(entry + e.key);
    } else if (e.key === 'Backspace') {
      shell.interaction.noteMode('keyboard');
      setEntry(entry.slice(0, -1));
    }
  };
  shell.scene.ownerDocument.addEventListener('keydown', onKeyDown);

  shell.setSerializer(() => model.serialize());

  attachCommitFlow({
    *complete() {
      setEntry(String(model.answer()));
    },
    shell,
    host,
    classify: () => model.classifyCommit(),
    onIncorrectFirst: () => shell.promptCaption('minigame.factTriangle.notYet'),
    onIncomplete: () => shell.promptCaption('minigame.factTriangle.noneYet'),
    bridge: () => ({
      spec: familyBridgeSpec(cfg),
      sceneGroupEls: [topCorner, leftCorner, rightCorner],
    }),
    extras: () => ({ commitmentType: 'corner-keyed' }),
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: () => triangle.classList.add('mg-highlight'),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      // Reveal the first digit — enough of a nudge to keep going, not the answer.
      setEntry(String(model.answer()).slice(0, 1));
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      // All but the last digit, so the child still keys the final one.
      const digits = String(model.answer());
      setEntry(digits.length > 1 ? digits.slice(0, -1) : '');
    },
    setScaffolds: (p) => shell.applyScaffolds(p),
    restoreState: () => {
      model.clear();
      entry = '';
      render();
    },
  };

  render();

  return {
    feedback,
    pause: () => shell.pause(),
    resume: () => shell.resume(),
    destroy: () => {
      shell.scene.ownerDocument.removeEventListener('keydown', onKeyDown);
      fx.clear();
      scene.remove();
      shell.destroy();
    },
    serialize: () => model.serialize(),
  };
}

export const factTriangleMinigame: MinigameModule = { id: 'fact-triangle', mount };
