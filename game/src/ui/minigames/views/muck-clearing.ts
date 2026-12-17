/**
 * muck-clearing view — the pen floor has poos; scoop them into the
 * wheelbarrow Three families share this
 * one view, chosen from the task's unknown slot exactly as counting-bench
 * chooses its form from the task shape:
 *
 *   scoop (count/left families) — poos on the floor; tap each one to scoop
 *     it (it flies into the barrow) or state the count directly on a small
 *     keypad. The `left` family additionally shows some poos already gone
 *     (faded, not tappable) — pure scene dressing, the mechanic underneath
 *     is identical, so one model (`MuckScoopModel`) serves both.
 *   trips (division, quotative) — the child never touches a poo directly:
 *     they set the trip count on a stepper, then press "Wheel it away" and
 *     watch the barrow do that many trips, `perTrip` at a time.
 *
 * All mathematics stays in the models; this file only translates state <->
 * DOM, exactly as the style guide's shell + commit-flow pattern requires.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  FarmMuckAccess,
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { mgButton } from '../shared/icon-label';
import type { BridgeSpec } from '../shared/equation-bridge';
import { resolvePromptKey } from '../shared/view-common';
import { applyScene } from '../shared/scene-art';
import { mixHex } from '../shared/mix-hex';
import { pooArt, wheelArt, handlesArt, legArt } from '../shared/prop-art';
import { createLeapFx, hopFrames } from '../shared/leap-fx';
import {
  MuckScoopModel,
  MuckTripsModel,
  type SerializedMuckScoop,
  type SerializedMuckTrips,
} from '../models/muck-clearing-model';
import { pictureUrl } from '../art/pictures';
import { feel } from '@tuning/index';
import { pillSecondary } from '../shared/chrome-css';

const STYLE_ID = 'muck-clearing-styles';


function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const barrowInside = mixHex(p.barnRed, '#000000', 0.42);
  const barrowDark = mixHex(p.barnRed, '#000000', 0.22);
  const earth = mixHex(p.soil, p.straw, 0.3);
  const earthEdge = mixHex(p.soil, p.meadow, 0.35);
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.mc-scene { position: absolute; inset: 0; pointer-events: auto; }
/* The body scrolls on a short screen; the painted paddock behind it never does. */
.mc-body {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: safe center; gap: 12px; padding: 12px;
  box-sizing: border-box; overflow-x: hidden; overflow-y: auto;
}
.mc-content {
  position: relative; z-index: 1; display: flex; flex-direction: column;
  align-items: center; gap: 12px; width: 100%;
}
.mc-content > * { flex: 0 0 auto; }
/* The pen floor and the barrow, side by side where there is room. */
.mc-field, .mc-carry { display: flex; flex-direction: column; align-items: center; gap: 8px; max-width: 100%; }
.mc-stage { display: flex; flex-direction: column; align-items: center; gap: 12px; max-width: 100%; }
@media (min-width: 760px) {
  .mc-stage { display: flex; flex-direction: row; align-items: flex-end; justify-content: center; gap: 28px; }
}
/* Labels and the count sit on signs, never straight on the scenery. */
.mc-label, .mc-tally {
  background: ${p.uiPanel}; border: 2px solid ${p.woodDark}; border-radius: 10px; box-shadow: 0 3px 0 ${p.woodDark};
}
.mc-label { padding: 3px 12px; font-weight: 700; color: ${p.uiInk}; }
.mc-tally { padding: 0 18px; font-size: 30px; font-weight: 800; color: ${p.uiInk}; min-width: 3ch; text-align: center; }
/* The pen floor: a patch of trodden earth with straw strewn over it, soft at the edges. */
.mc-floor {
  position: relative; display: flex; flex-wrap: wrap; gap: 6px 12px; justify-content: center;
  align-items: center; width: min(400px, 92vw); min-height: 112px; box-sizing: border-box;
  padding: 18px 26px; border-radius: 48% 52% 46% 54% / 62% 58% 42% 38%;
  background:
    radial-gradient(ellipse at 50% 55%, transparent 0 56%, ${mixHex(earthEdge, '#000000', 0.1)}cc 88%, ${earthEdge} 100%),
    ${pictureUrl('fill-straw')} 0 0 / 128px ${earth};
}
.mc-spot { display: block; flex: 0 0 auto; width: ${feel.interaction.proxyMinTargetPx}px; height: ${feel.interaction.proxyMinTargetPx}px; }
/* The wheelbarrow: a red tub, a wheel at the front, wooden handles and a leg behind. */
.mc-barrow-wrap { position: relative; display: block; padding: 0 92px 26px 44px; }
.mc-barrow-shell {
  position: absolute; left: 44px; right: 92px; top: -7px; bottom: 19px; pointer-events: none;
  clip-path: polygon(0 0, 100% 0, 87% 100%, 13% 100%);
  background: linear-gradient(90deg, ${barrowDark}, ${p.barnRed} 28%, ${p.barnRed} 72%, ${barrowDark});
}
.mc-barrow-rim {
  position: absolute; left: 36px; right: 84px; top: -11px; height: 12px; border-radius: 6px; pointer-events: none; z-index: 2;
  background: linear-gradient(180deg, ${mixHex(p.barnRed, '#ffffff', 0.25)}, ${p.barnRed} 55%, ${barrowDark});
  box-shadow: 0 2px 3px rgb(0 0 0 / 0.25);
}
.mc-barrow-wheel { position: absolute; left: 0; bottom: 0; width: 68px; height: 68px; z-index: 3; pointer-events: none; }
.mc-barrow-handles { position: absolute; right: 0; top: 34%; width: 118px; height: 38px; z-index: 0; pointer-events: none; transform: rotate(13deg); transform-origin: 0 30%; }
.mc-barrow-leg { position: absolute; right: 84px; bottom: 0; width: 24px; height: 44px; z-index: 0; pointer-events: none; }
.mc-barrow-wheel svg, .mc-barrow-handles svg, .mc-barrow-leg svg { display: block; width: 100%; height: 100%; }
.mc-barrow {
  display: flex; flex-wrap: wrap; gap: 4px; justify-content: center;
  align-content: flex-end; align-items: flex-end; width: min(230px, 50vw); min-height: 76px;
  padding: 10px 24px 8px; position: relative; overflow: visible; margin-bottom: 0;
  background: ${barrowInside};
  clip-path: polygon(0 0, 100% 0, 85.500% 100%, 14.500% 100%);
}
/* The mound of muck: grows to fill the tub as poos land in it. */
.mc-mound {
  position: absolute; left: 12%; right: 12%; bottom: 0; height: 0%;
  background: ${mixHex(p.soil, '#3a2410', 0.5)}; border-radius: 40% 40% 0 0 / 70% 70% 0 0;
  transition: height ${feel.interaction.snapMs}ms ease-out; pointer-events: none;
}
.mg-reduced-motion .mc-mound { transition: none; }
.mc-poo {
  width: ${feel.interaction.proxyMinTargetPx}px; height: ${feel.interaction.proxyMinTargetPx}px;
  border: 0; padding: 0; cursor: pointer; background: transparent; display: block; flex: 0 0 auto;
  filter: drop-shadow(0 3px 2px rgb(0 0 0 / 0.28));
}
.mc-poo svg { display: block; width: 100%; height: 100%; }
.mc-poo:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 3px; border-radius: 12px; }
/* Where one was scooped from: a dark patch of floor, nothing countable. */
.mc-poo--gone {
  cursor: default; filter: none; background: radial-gradient(ellipse 50% 32% at 50% 62%, rgb(0 0 0 / 0.22) 0 70%, transparent 100%);
  height: ${feel.interaction.proxyMinTargetPx}px;
}
.mc-poo--placed { cursor: default; width: 30px; height: 30px; position: relative; z-index: 1; }
.mc-keys { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; max-width: min(360px, 92vw); }
.mc-key {
  min-width: ${feel.interaction.proxyMinTargetPx}px; min-height: ${feel.interaction.proxyMinTargetPx}px;
  font-size: 22px; font-weight: 700;
  ${pillSecondary(p)} cursor: pointer;
}
.mc-key:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; }
.mc-trips-row { display: flex; align-items: center; gap: 14px; }
.mc-trips-value {
  font-size: 28px; font-weight: 800; color: ${p.uiInk}; min-width: 3ch; text-align: center;
  background: ${p.uiPanel}; border: 2px solid ${p.woodDark}; border-radius: 10px; padding: 0 12px;
}
.mc-barrow-trip {
  transition: transform ${feel.minigamesExt.barrowTripMs}ms ease-in-out;
}
.mg-reduced-motion .mc-barrow-trip { transition: none; }
.mc-barrow-trip--out { transform: translateX(36px); }
/* Farm mode (physical mucking): the world is the
   scene, so the view is one small paper panel — tally, keypad when the
   family offers the stated route, and the finish. */
.mc-farm {
  position: absolute; left: 50%; bottom: 86px; transform: translateX(-50%);
  display: flex; flex-direction: column; align-items: center; gap: 10px;
  max-width: min(420px, 92vw); padding: 12px 18px; border-radius: 16px;
  background: ${p.uiPanel}; border: 3px solid ${p.woodLight};
  box-shadow: inset 0 0 0 1px ${p.uiPanelEdge}, 0 3px 0 ${p.woodDark}, 0 8px 16px rgb(0 0 0 / 0.14); pointer-events: auto;
}
`;
  document.head.appendChild(style);
}

type Mode = 'scoop' | 'trips';

function pooId(i: number): number {
  return i;
}

/** The barrow's wheel, handles, leg and the tub's rim: decoration round the functional tub. `trough` is the
 *  drop target / trip icon; this only adds the rest of the barrow. */
function wrapBarrow(trough: HTMLElement): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'mc-barrow-wrap';
  const deco = (cls: string, html = ''): HTMLElement => {
    const el = document.createElement('div');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    if (html) el.innerHTML = html;
    return el;
  };
  wrap.append(
    deco('mc-barrow-handles', handlesArt()),
    deco('mc-barrow-leg', legArt()),
    deco('mc-barrow-shell'),
    trough,
    deco('mc-barrow-rim'),
    deco('mc-barrow-wheel', wheelArt()),
  );
  return wrap;
}

/**
 * Farm mode: the scoop/left families played in the
 * live world. The same MuckScoopModel does the mathematics — a world scoop
 * IS a tap; the keypad stays the stated route for the left family; the
 * view's whole surface is one small panel over the shell's chrome.
 */
function mountFarmScoop(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  farm: FarmMuckAccess,
  resumeState?: unknown,
): MinigameHandle {
  ensureStyles();
  const answer = task.canonicalAnswer;

  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    commitKey: 'minigame.muckClearing.world.done',
    promptKey: resolvePromptKey(task, 'minigame.muckClearing.prompt'),
    promptSlots: { ...task.promptSlots },
  });

  let scoopModel =
    resumeState && (resumeState as { game?: string }).game === 'muck-clearing-scoop'
      ? MuckScoopModel.restore(resumeState as SerializedMuckScoop)
      : new MuckScoopModel({ activeCount: answer });

  let firstStableState: unknown | null = null;
  let revisions = 0;
  let stableTimer: ReturnType<typeof setTimeout> | null = null;
  function noteChange(snapshotState: unknown): void {
    revisions++;
    shell.markActivity();
    if (stableTimer) clearTimeout(stableTimer);
    stableTimer = setTimeout(() => {
      if (firstStableState === null) firstStableState = snapshotState;
    }, feel.interaction.stableStateMs);
  }

  const panel = document.createElement('div');
  panel.className = 'mc-farm';
  shell.scene.appendChild(panel);
  const tallyEl = document.createElement('div');
  tallyEl.className = 'mc-tally';
  panel.appendChild(tallyEl);

  const farmApi = farm.begin({
    count: answer,
    events: {
      onShovelTaken: () => shell.markActivity(),
      onPileScooped: (i) => {
        if (!scoopModel.scoop(i).accepted) return;
        shell.interaction.noteMode('tapToPlace');
        // One soft plop as it leaves the floor — a noise, not a judgement.
        host.cues.animal('mg.scoop');
        renderScoop();
        noteChange(scoopModel.state());
      },
    },
  });
  // A resumed task re-lays the pen exactly as it was left.
  for (const i of scoopModel.state().scoopedIds) farmApi?.scoopVisual(i);

  const slateEntry = { value: '' as string };
  const fadedCount =
    typeof task.variables.scooped === 'number' ? Math.max(0, task.variables.scooped) : 0;
  if (fadedCount > 0) {
    const keys = document.createElement('div');
    keys.className = 'mc-keys';
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '⌫']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mc-key';
      b.textContent = k;
      b.setAttribute('aria-label', k === '⌫' ? host.t('minigame.numeric.delete') : k);
      b.addEventListener('click', () => {
        shell.interaction.noteMode('tapToPlace');
        if (k === '⌫') slateEntry.value = slateEntry.value.slice(0, -1);
        else if (slateEntry.value.length < 2) slateEntry.value += k;
        const n = slateEntry.value === '' ? 0 : Number(slateEntry.value);
        scoopModel.setStated(n);
        renderScoop();
        noteChange(scoopModel.state());
      });
      keys.appendChild(b);
    }
    panel.appendChild(keys);
  }

  const commitBtn = mgButton(host, 'minigame.muckClearing.world.done', {
    primary: true,
    onPress: () => shell.requestCommit(),
  });
  panel.appendChild(commitBtn);

  function renderScoop(): void {
    tallyEl.textContent = host.t('minigame.muckClearing.world.tally', {
      n: scoopModel.producedValue(),
    });
    shell.setCommitEnabled(true);
  }

  shell.setSerializer(() => scoopModel.serialize());

  attachCommitFlow({
    finishAfterManual: () => scoopModel.state().scoopedIds.length < answer,
    *complete() {
      for (let i = 0; i < answer; i++) {
        if (!scoopModel.scoop(i).accepted) continue;
        farmApi?.scoopVisual(i);
        renderScoop();
        yield;
      }
      renderScoop();
    },
    shell,
    host,
    classify: () => scoopModel.classifyCommit(),
    onIncorrectFirst: () => shell.promptCaption('minigame.muckClearing.world.notYet'),
    onIncomplete: () => shell.promptCaption('minigame.muckClearing.world.notYet'),
    bridge: () => null,
    extras: () => ({
      firstStableState,
      commitmentType: 'world-scoop',
      revisionsBeforeCommit: revisions,
    }),
  });

  function nextUnscooped(): number | null {
    for (let i = 0; i < answer; i++) {
      if (!scoopModel.isScooped(i)) return i;
    }
    return null;
  }

  const feedback: MinigameFeedbackHooks = {
    highlight: () => tallyEl.classList.add('mg-highlight'),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      const i = nextUnscooped();
      if (i === null) return;
      if (!scoopModel.scoop(i).accepted) return;
      farmApi?.scoopVisual(i);
      host.cues.animal('mg.scoop');
      renderScoop();
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      while (scoopModel.state().scoopedIds.length < Math.max(0, answer - 1)) {
        const i = nextUnscooped();
        if (i === null) break;
        scoopModel.scoop(i);
        farmApi?.scoopVisual(i);
      }
      renderScoop();
    },
    setScaffolds: (p) => shell.applyScaffolds(p),
    restoreState: () => {
      if (farmApi) for (const i of farmApi.gone()) farmApi.restore(i);
      scoopModel = new MuckScoopModel({ activeCount: answer });
      slateEntry.value = '';
      renderScoop();
    },
  };

  renderScoop();

  return {
    feedback,
    pause: () => shell.pause(),
    resume: () => shell.resume(),
    destroy: () => {
      if (stableTimer) clearTimeout(stableTimer);
      farmApi?.end();
      shell.destroy();
    },
    serialize: () => scoopModel.serialize(),
  };
}

/**
 * The trip counts the play-out steps through: one trip per step, counted up
 * from the trips already set (from none when too many were set).
 */
export function tripsPlayOut(stated: number, expected: number): number[] {
  const from = stated > expected ? 0 : stated;
  return Array.from({ length: Math.max(0, expected - from) }, (_, i) => from + i + 1);
}

function mount(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  resumeState?: unknown,
): MinigameHandle {
  ensureStyles();
  const mode: Mode = task.unknownSlot === 'trips' ? 'trips' : 'scoop';
  // The live farm carries the scoop/left families whenever the orchestrator
  // offers it (chore context); the painted pen stays the fallback and the
  // trips family's home (its barrow lives there — N-16).
  if (host.farm && mode === 'scoop') {
    return mountFarmScoop(task, host, cb, host.farm, resumeState);
  }
  const answer = task.canonicalAnswer;

  const shell = createMinigameShell({
    task,
    host,
    cb,
    // A place, not a worksheet (N-16): full-bleed painted pen like its
    // siblings — the card border and the shell's spare commit button both
    // stand down; "Barrow loaded"/"Wheel it away" are the only finish.
    chrome: true,
    commitKey: 'minigame.muckClearing.commit',
    promptKey: resolvePromptKey(task, 'minigame.muckClearing.prompt'),
    promptSlots: { ...task.promptSlots },
  });

  const scene = document.createElement('div');
  scene.className = 'mc-scene';
  scene.style.position = 'absolute';
  const sceneBody = document.createElement('div');
  sceneBody.className = 'mc-body';
  scene.appendChild(sceneBody);
  const content = document.createElement('div');
  content.className = 'mc-content';
  sceneBody.appendChild(content);
  shell.scene.appendChild(scene);
  applyScene(scene, 'paddock');

  const fx = createLeapFx();
  const motionOn = (): boolean => !host.reducedMotion && scene.closest('.mg-reduced-motion') === null;
  const group = (cls: string, ...kids: HTMLElement[]): HTMLElement => {
    const el = document.createElement('div');
    el.className = cls;
    el.append(...kids);
    return el;
  };
  const pooEl = (tag: 'button' | 'div'): HTMLElement => {
    const el = document.createElement(tag);
    el.className = 'mc-poo';
    el.innerHTML = pooArt();
    return el;
  };
  /** A poo lifts off the floor and lands in the tub with a squash: the same element, moved, then animated from where it was. */
  function scoopInto(b: HTMLElement, into: HTMLElement): void {
    const from = b.getBoundingClientRect();
    into.appendChild(b);
    if (!motionOn()) return;
    const to = b.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    fx.play(b, hopFrames(dx, dy, feel.leap.scoopPeakPx), feel.leap.dropMs, { easing: 'ease-in-out' });
  }

  let firstStableState: unknown | null = null;
  let revisions = 0;
  let stableTimer: ReturnType<typeof setTimeout> | null = null;

  function noteChange(snapshotState: unknown): void {
    revisions++;
    shell.markActivity();
    if (stableTimer) clearTimeout(stableTimer);
    stableTimer = setTimeout(() => {
      if (firstStableState === null) firstStableState = snapshotState;
    }, feel.interaction.stableStateMs);
  }

  // ===========================================================================
  // scoop mode (count / left families)
  // ===========================================================================
  let scoopModel: MuckScoopModel | null = null;
  const scoopButtons: HTMLButtonElement[] = [];
  const scoopSpots: HTMLElement[] = [];
  const barrowEl = document.createElement('div');
  const mound = document.createElement('div');
  mound.className = 'mc-mound';
  mound.setAttribute('aria-hidden', 'true');
  const tallyEl = document.createElement('div');
  tallyEl.className = 'mc-tally';
  const slateEntry = { value: '' as string };

  if (mode === 'scoop') {
    scoopModel =
      resumeState && (resumeState as { game?: string }).game === 'muck-clearing-scoop'
        ? MuckScoopModel.restore(resumeState as SerializedMuckScoop)
        : new MuckScoopModel({ activeCount: answer });

    const fadedCount =
      typeof task.variables.scooped === 'number' ? Math.max(0, task.variables.scooped) : 0;
    const showKeypad = fadedCount > 0;

    const floor = document.createElement('div');
    floor.className = 'mc-floor';
    barrowEl.className = 'mc-barrow';
    barrowEl.appendChild(mound);

    for (let i = 0; i < fadedCount; i++) {
      const gone = document.createElement('div');
      gone.className = 'mc-poo mc-poo--gone';
      gone.setAttribute('aria-hidden', 'true');
      floor.appendChild(gone);
    }
    for (let i = 0; i < answer; i++) {
      const b = pooEl('button') as HTMLButtonElement;
      b.type = 'button';
      b.setAttribute('aria-label', host.t('minigame.muckClearing.poo', { n: i + 1 }));
      b.addEventListener('click', () => {
        if (!scoopModel || b.dataset.scooped === '1') return;
        const outcome = scoopModel.scoop(pooId(i));
        if (!outcome.accepted) return;
        b.dataset.scooped = '1';
        b.classList.add('mc-poo--placed', 'mc-poo--fly');
        scoopInto(b, barrowEl);
        shell.interaction.noteMode('tapToPlace');
        // One soft plop as it lands in the barrow — a noise, not a judgement.
        host.cues.animal('mg.scoop');
        renderScoop();
        noteChange(scoopModel.state());
      });
      scoopButtons.push(b);
      // Its own spot on the floor, which stays when it is scooped: the ones
      // still to count must not slide along under the child's finger.
      const spot = document.createElement('span');
      spot.className = 'mc-spot';
      spot.appendChild(b);
      scoopSpots.push(spot);
      floor.appendChild(spot);
    }

    const floorLabel = document.createElement('div');
    floorLabel.className = 'mc-label';
    floorLabel.textContent = host.t('minigame.muckClearing.floor');
    const barrowLabel = document.createElement('div');
    barrowLabel.className = 'mc-label';
    barrowLabel.textContent = host.t('minigame.muckClearing.barrow');
    content.append(
      group('mc-stage', group('mc-field', floorLabel, floor), group('mc-carry', barrowLabel, wrapBarrow(barrowEl))),
      tallyEl,
    );

    if (showKeypad) {
      const keys = document.createElement('div');
      keys.className = 'mc-keys';
      for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '⌫']) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mc-key';
        b.textContent = k;
        b.setAttribute('aria-label', k === '⌫' ? host.t('minigame.numeric.delete') : k);
        b.addEventListener('click', () => {
          shell.interaction.noteMode('tapToPlace');
          if (k === '⌫') slateEntry.value = slateEntry.value.slice(0, -1);
          else if (slateEntry.value.length < 2) slateEntry.value += k;
          if (!scoopModel) return;
          const n = slateEntry.value === '' ? 0 : Number(slateEntry.value);
          scoopModel.setStated(n);
          renderScoop();
          noteChange(scoopModel.state());
        });
        keys.appendChild(b);
      }
      content.appendChild(keys);
    }

    const commitBtn = mgButton(host, 'minigame.muckClearing.scoopedUp', {
      primary: true,
      onPress: () => shell.requestCommit(),
    });
    content.appendChild(commitBtn);
  }

  function renderScoop(): void {
    if (!scoopModel) return;
    tallyEl.textContent = host.t('minigame.muckClearing.tally', { n: scoopModel.producedValue() });
    mound.style.height = `${Math.min(100, (scoopModel.producedValue() / Math.max(1, answer)) * 100)}%`;
    shell.setCommitEnabled(true);
  }

  // ===========================================================================
  // trips mode (division, quotative)
  // ===========================================================================
  let tripsModel: MuckTripsModel | null = null;
  const tripsValueEl = document.createElement('div');
  tripsValueEl.className = 'mc-trips-value';
  const barrowIconEl = document.createElement('div');
  barrowIconEl.className = 'mc-barrow';
  const tripsMound = document.createElement('div');
  tripsMound.className = 'mc-mound';
  tripsMound.setAttribute('aria-hidden', 'true');
  barrowIconEl.appendChild(tripsMound);
  const barrowIconWrap = wrapBarrow(barrowIconEl);
  barrowIconWrap.classList.add('mc-barrow-trip');

  if (mode === 'trips') {
    const total = typeof task.variables.total === 'number' ? task.variables.total : 0;
    const perTrip = typeof task.variables.perTrip === 'number' ? task.variables.perTrip : 1;
    tripsModel =
      resumeState && (resumeState as { game?: string }).game === 'muck-clearing-trips'
        ? MuckTripsModel.restore(resumeState as SerializedMuckTrips)
        : new MuckTripsModel({ total, perTrip, expectedTrips: answer });

    const floor = document.createElement('div');
    floor.className = 'mc-floor';
    for (let i = 0; i < total; i++) {
      const poo = pooEl('div');
      poo.setAttribute('aria-hidden', 'true');
      floor.appendChild(poo);
    }
    const floorLabel = document.createElement('div');
    floorLabel.className = 'mc-label';
    floorLabel.textContent = host.t('minigame.muckClearing.floor');

    const row = document.createElement('div');
    row.className = 'mc-trips-row';
    const fewer = mgButton(host, 'minigame.muckClearing.trips.fewer', {
      quiet: true,
      onPress: () => {
        if (!tripsModel) return;
        shell.interaction.noteMode('tapToPlace');
        if (tripsModel.adjust(-1).accepted) {
          renderTrips();
          noteChange(tripsModel.state());
        }
      },
    });
    const more = mgButton(host, 'minigame.muckClearing.trips.more', {
      quiet: true,
      onPress: () => {
        if (!tripsModel) return;
        shell.interaction.noteMode('tapToPlace');
        if (tripsModel.adjust(1).accepted) {
          renderTrips();
          noteChange(tripsModel.state());
        }
      },
    });
    row.append(fewer, tripsValueEl, more);

    const tripsLabel = document.createElement('div');
    tripsLabel.className = 'mc-label';
    tripsLabel.textContent = host.t('minigame.muckClearing.trips.label');

    const go = mgButton(host, 'minigame.muckClearing.trips.go', {
      primary: true,
      onPress: () => {
        void runTripsAndCommit();
      },
    });

    content.append(
      group('mc-stage', group('mc-field', floorLabel, floor), group('mc-carry', barrowIconWrap)),
      tripsLabel,
      row,
      go,
    );
  }

  async function runTripsAndCommit(): Promise<void> {
    if (!tripsModel) return;
    if (!tripsModel.canCommit()) {
      shell.requestCommit();
      return;
    }
    const { loads } = tripsModel.plan();
    if (!host.reducedMotion) {
      for (let i = 0; i < loads.length; i++) {
        barrowIconWrap.classList.add('mc-barrow-trip--out');
        await new Promise((r) => setTimeout(r, feel.minigamesExt.barrowTripMs / 2));
        barrowIconWrap.classList.remove('mc-barrow-trip--out');
        await new Promise((r) => setTimeout(r, feel.minigamesExt.barrowTripMs / 2));
      }
    }
    shell.requestCommit();
  }

  function renderTrips(): void {
    if (!tripsModel) return;
    tripsValueEl.textContent = host.t('minigame.muckClearing.trips.value', {
      n: tripsModel.state().statedTrips,
    });
    tripsMound.style.height = `${Math.min(100, (tripsModel.state().statedTrips / Math.max(1, tripsModel.config.expectedTrips)) * 100)}%`;
    shell.setCommitEnabled(tripsModel.canCommit());
  }

  function makeTripsBridgeSpec(): BridgeSpec {
    if (!tripsModel) {
      return {
        groups: [],
        captionKey: 'minigame.bridge.groupsOf',
        equationKey: 'minigame.bridge.divGrouping',
      };
    }
    const { config } = tripsModel;
    return {
      groups: Array.from({ length: config.expectedTrips }, () => ({ size: config.perTrip })),
      captionKey: 'minigame.bridge.groupsOf',
      captionSlots: { groups: config.expectedTrips, size: config.perTrip },
      equationKey: 'minigame.bridge.divGrouping',
      equationSlots: { a: config.total, b: config.perTrip, c: config.expectedTrips },
    };
  }

  shell.setSerializer(() =>
    mode === 'scoop' ? (scoopModel?.serialize() ?? null) : (tripsModel?.serialize() ?? null),
  );

  attachCommitFlow({
    finishAfterManual: () => !!scoopModel && scoopModel.state().scoopedIds.length < answer,
    *complete() {
      if (tripsModel) {
        for (const n of tripsPlayOut(tripsModel.state().statedTrips, tripsModel.config.expectedTrips)) {
          tripsModel.setTrips(n);
          renderTrips();
          yield;
        }
      } else if (scoopModel) {
        for (const [i, b] of scoopButtons.entries()) {
          if (!scoopModel.scoop(i).accepted) continue;
          b.dataset.scooped = '1';
          b.classList.add('mc-poo--placed', 'mc-poo--fly');
          scoopInto(b, barrowEl);
          renderScoop();
          yield;
        }
        renderScoop();
      }
    },
    shell,
    host,
    classify: () => (mode === 'scoop' ? scoopModel!.classifyCommit() : tripsModel!.classifyCommit()),
    onIncorrectFirst: () => shell.promptCaption('minigame.muckClearing.notYet'),
    onIncomplete: () => shell.promptCaption('minigame.muckClearing.trips.label'),
    bridge: () => (mode === 'trips' ? { spec: makeTripsBridgeSpec(), sceneGroupEls: [] } : null),
    extras: () => ({
      firstStableState,
      commitmentType: mode === 'scoop' ? 'barrow-tally' : 'barrow-trips',
      revisionsBeforeCommit: revisions,
    }),
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: () => tallyEl.classList.add('mg-highlight'),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      if (mode === 'scoop') {
        const next = scoopButtons.find((b) => b.dataset.scooped !== '1');
        next?.click();
        return;
      }
      if (tripsModel) {
        tripsModel.adjust(1);
        renderTrips();
      }
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      if (mode === 'scoop') {
        for (const b of scoopButtons.slice(0, Math.max(0, answer - 1))) b.click();
        return;
      }
      if (tripsModel) {
        tripsModel.setTrips(Math.max(0, tripsModel.config.expectedTrips - 1));
        renderTrips();
      }
    },
    setScaffolds: (p) => shell.applyScaffolds(p),
    restoreState: () => {
      if (mode === 'scoop' && scoopModel) {
        scoopButtons.forEach((b) => {
          delete b.dataset.scooped;
          b.classList.remove('mc-poo--placed', 'mc-poo--fly');
          scoopSpots[scoopButtons.indexOf(b)]?.appendChild(b);
        });
        fx.clear();
        scoopModel = new MuckScoopModel({ activeCount: answer });
        renderScoop();
      } else if (tripsModel) {
        tripsModel.setTrips(0);
        renderTrips();
      }
    },
  };

  if (mode === 'scoop') renderScoop();
  else renderTrips();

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
    serialize: () =>
      mode === 'scoop' ? (scoopModel?.serialize() ?? null) : (tripsModel?.serialize() ?? null),
  };
}

export const muckClearingMinigame: MinigameModule = { id: 'muck-clearing', usesFarm: true, mount };
