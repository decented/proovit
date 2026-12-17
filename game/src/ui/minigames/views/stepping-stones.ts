/**
 * stepping-stones view — a number track across water (pond skin) or along the
 * fence line (field skin, the default). SteppingStonesModel is untouched;
 * this file only translates it into stones, a hopping marker, and a keypad.
 *
 * Mode is read straight off the task's unknown slot — 'landing' is the
 * land-on-a-stone form (mult.fact / skip-count), 'jumps' is the how-many-hops
 * form (div.fact measurement division) — so no extra template plumbing is
 * needed to tell the view which one it is mounting.
 *
 * Skin is data-driven from scenarioBinding.itemKind (design brief: "skin
 * chosen by scenarioBinding/itemKind, default posts"): itemKind 'stone' pulls
 * the pond skin with a hopping duck; anything else gets fence posts and the
 * keeper's boots. Nothing here hardcodes a chore.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { SteppingStonesModel } from '../models/stepping-stones-model';
import type { SerializedSteppingStones, SteppingStonesConfig } from '../models/stepping-stones-model';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { resolvePromptKey } from '../shared/view-common';
import { applyScene } from '../shared/scene-art';
import { duckArt, bootsArt } from '../shared/prop-art';
import { createLeapFx, hopFrames, ringFrames } from '../shared/leap-fx';
import { pictureUrl } from '../art/pictures';
import { feel } from '@tuning/index';
import { pillPrimary, pillSecondary } from '../shared/chrome-css';

const STYLE_ID = 'stepping-stones-styles';
const MAX_ENTRY_DIGITS = 3;
/** A stone's width and the gap between stones (px): the track's own arithmetic. */
const STONE_W = 64;
const STONE_GAP = 14;

/**
 * Where the track should scroll so the marker stays in view, or null when it
 * already is (or everything fits). Clamped to the ends, so the first and the
 * last stone can always be brought fully into view.
 */
export function trackScrollFor(
  centre: number,
  view: number,
  content: number,
  current: number,
  margin = STONE_W * 1.25,
): number | null {
  if (view <= 0 || content <= view) return null;
  if (centre - margin >= current && centre + margin <= current + view) return null;
  const max = content - view;
  return Math.max(0, Math.min(max, Math.round(centre - view / 2)));
}

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.ss-scene { position: absolute; inset: 0; pointer-events: auto; }
/* The body scrolls on a short screen; the painted place behind it never does. */
.ss-body {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: safe center; gap: 12px; padding: 12px 12px 14px;
  box-sizing: border-box; overflow-x: hidden; overflow-y: auto;
}
.ss-body > * { flex: 0 0 auto; }
/* The track runs the whole width of the scene and scrolls to follow the marker. */
.ss-trackwrap { position: relative; width: 100%; flex: 0 0 auto; }
.ss-track {
  width: 100%; overflow-x: auto; overflow-y: hidden; scrollbar-width: none;
}
.ss-track::-webkit-scrollbar { display: none; }
/* A sign at an edge says the track goes on that way. */
.ss-more {
  position: absolute; top: 34%; z-index: 4; width: 38px; height: 54px; display: grid; place-items: center;
  border-radius: 10px; background: ${p.uiPanel}; border: 3px solid ${p.woodDark}; box-shadow: 0 3px 0 ${p.woodDark};
  color: ${p.uiInk}; font-size: 30px; font-weight: 800; line-height: 1; cursor: pointer;
}
.ss-more[hidden] { display: none; }
.ss-more--l { left: 2px; } .ss-more--r { right: 2px; }
.ss-course { position: relative; width: max-content; padding: var(--ss-pad) 18px var(--ss-below); --ss-h: 56px; --ss-below: 30px; --ss-pad: 98px; }
.ss-scene--field .ss-course { --ss-h: 100px; }
.ss-stones { display: flex; gap: ${STONE_GAP}px; position: relative; z-index: 1; }
/* The pond behind is the water the stones stand in. Where the picture shows the bank instead (the scene can be
   any shape) a soft patch of water lies under them, and a thin film covers their feet. */
.ss-water {
  position: absolute; left: 0; right: 0; bottom: 0; top: calc(var(--ss-pad) + 10px); z-index: 0; pointer-events: none;
  background: linear-gradient(180deg, rgb(124 196 217 / 0), ${p.water} 34%, ${p.water} 62%, rgb(124 196 217 / 0));
}
.ss-water--front {
  z-index: 2; top: auto; height: calc(var(--ss-below) + 8px);
  background: linear-gradient(180deg, rgb(124 196 217 / 0), rgb(110 187 212 / 0.75) 36%, rgb(124 196 217 / 0));
}
.ss-scene--field .ss-water { display: none; }
.ss-scene--pond .ss-stone::before {
  content: ''; position: absolute; left: -8%; right: -8%; bottom: -5px; height: 14px; border-radius: 50%;
  border: 2px solid rgb(255 255 255 / 0.7); border-top-color: transparent; box-sizing: border-box; z-index: 3; pointer-events: none;
}
/* The shade at the foot of the fence, on the paddock's own grass. */
.ss-ground {
  position: absolute; left: 0; right: 0; bottom: calc(var(--ss-below) - 10px); height: 20px; z-index: 0; pointer-events: none;
  background: linear-gradient(180deg, transparent, rgb(38 66 30 / 0.45) 50%, transparent);
}
.ss-scene--pond .ss-ground { display: none; }
/* Fence rails run behind the posts. */
.ss-rails {
  position: absolute; left: 0; right: 0; bottom: calc(var(--ss-below) + 18px); height: 62px; z-index: 0; pointer-events: none;
  background: ${pictureUrl('field-rail')} 0 4px / 321px 16px repeat-x, ${pictureUrl('field-rail')} 120px 38px / 321px 16px repeat-x;
}
.ss-scene--pond .ss-rails { display: none; }
.ss-marker {
  position: absolute; bottom: calc(var(--ss-below) + var(--ss-h) - 6px); z-index: 3;
  width: 64px; height: 64px; transform: translateX(-50%); pointer-events: none;
  transition: left ${feel.minigamesExt.stoneFlightMs}ms ease-in-out;
  display: grid; place-items: end center; filter: drop-shadow(0 3px 2px rgb(0 0 0 / 0.28));
}
.ss-scene--field .ss-marker { width: 80px; }
.ss-marker svg { width: 100%; height: 100%; display: block; }
.mg-reduced-motion .ss-marker { transition: none; }
.ss-ripple {
  position: absolute; z-index: 3; width: 78px; height: 22px; border-radius: 50%; opacity: 0; pointer-events: none;
  border: 3px solid rgb(255 255 255 / 0.9); box-sizing: border-box;
}
.ss-scene--playing .ss-controls, .ss-scene--playing .ss-keys, .ss-scene--playing .ss-commit { display: none; }
.ss-count { margin: 0; padding: 4px 12px; border-radius: 8px; font-weight: 700; background: ${p.uiPanel}; }
/* Pond skin: a river stone, worn smooth where the number goes. */
.ss-stone {
  position: relative; width: ${STONE_W}px; min-width: ${feel.interaction.proxyMinTargetPx}px; height: var(--ss-h); min-height: ${feel.interaction.proxyMinTargetPx}px;
  padding: 0 0 6px; border: none; flex: 0 0 auto; cursor: pointer; isolation: isolate;
  border-radius: 46% 46% 44% 44% / 56% 56% 44% 44%;
  background: ${pictureUrl('stone')} center / 100% 100% no-repeat;
  color: ${p.uiInk}; font-weight: 800; font-size: 24px; display: grid; place-items: center;
}
/* Field skin: a sturdy fence post with a cap, the number on its face. */
.ss-scene--field .ss-stone {
  border-radius: 5px 5px 3px 3px; align-items: start; padding: 22px 0 0; background: none;
  color: ${p.uiPanel}; text-shadow: 0 2px 0 rgb(0 0 0 / 0.55), 0 0 3px rgb(0 0 0 / 0.5);
}
.ss-scene--field .ss-stone::before {
  content: ''; position: absolute; left: -6px; right: -6px; top: -10px; bottom: 0; z-index: -1;
  background: ${pictureUrl('post')} center / 100% 100% no-repeat;
}
.ss-stone:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 4px; }
.ss-stone--visited { box-shadow: 0 0 0 4px ${p.uiDoorAction}; }
.ss-stone--target { box-shadow: 0 0 0 4px ${p.uiGentle}; }
/* Keyboard focus keeps the state ring and adds the paper halo around it. */
.mg-shell .ss-stone--visited:focus-visible { outline-offset: 5px; box-shadow: 0 0 0 4px ${p.uiDoorAction}, 0 0 0 8px ${p.uiPanel}; }
.mg-shell .ss-stone--target:focus-visible { outline-offset: 5px; box-shadow: 0 0 0 4px ${p.uiGentle}, 0 0 0 8px ${p.uiPanel}; }
.ss-stone--target::after {
  content: ''; position: absolute; left: 50%; bottom: calc(100% - 2px); width: 3px; height: 40px; background: ${p.woodDark};
  box-shadow: 14px -12px 0 -1px ${p.barnRed}; transform: translateX(-50%);
}
.ss-stone--current { background-image: ${pictureUrl('stone-here')}; color: #fff; }
.ss-scene--field .ss-stone--current { text-shadow: none; }
.ss-scene--field .ss-stone--current::before { background-image: ${pictureUrl('post-here')}; }
.ss-stone--readonly { cursor: default; }
.ss-controls {
  display: flex; align-items: center; gap: 14px; padding: 10px 18px;
  border-radius: 16px; background: ${p.uiPanel}; border: 2px solid ${p.woodLight};
}
.ss-step {
  min-width: ${feel.interaction.proxyMinTargetPx}px; min-height: ${feel.interaction.proxyMinTargetPx}px;
  ${pillPrimary(p)} font-size: 22px; cursor: pointer;
}
.ss-step:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; }
.ss-value { font-size: 24px; font-weight: 800; color: ${p.uiInk}; min-width: 3ch; text-align: center; }
.ss-keys { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; max-width: min(660px, 94vw); }
.ss-key {
  min-width: ${feel.interaction.proxyMinTargetPx}px; min-height: ${feel.interaction.proxyMinTargetPx}px;
  font-size: 20px; font-weight: 700;
  ${pillSecondary(p)} cursor: pointer;
}
.ss-key:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; }
.ss-commit {
  min-height: ${feel.interaction.proxyMinTargetPx}px; padding: 12px 26px;
  font: inherit; ${pillPrimary(p)}
  font-size: 18px; cursor: pointer;
}
`;
  document.head.appendChild(style);
}

/** The duck crosses the pond; the keeper's boots walk the fence line. */
function markerSvg(skin: 'pond' | 'field'): string {
  return skin === 'pond' ? duckArt() : bootsArt();
}

function setupFromTask(task: ValidatedTaskInstance): SteppingStonesConfig {
  const v = task.variables;
  const step = typeof v.step === 'number' && v.step > 0 ? v.step : 2;
  const start = typeof v.start === 'number' ? v.start : 0;
  if (task.unknownSlot === 'jumps') {
    const target = typeof v.target === 'number' ? v.target : step;
    const answer =
      typeof v.jumps === 'number' ? v.jumps : Math.round(Math.max(0, target - start) / step);
    return { mode: 'jumps', step, start, target, answer };
  }
  const jumpCount = typeof v.jumps === 'number' ? v.jumps : 1;
  const answer = typeof v.landing === 'number' ? v.landing : start + step * jumpCount;
  return { mode: 'land', step, start, jumpCount, answer };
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
    ? SteppingStonesModel.restore(resumeState as SerializedSteppingStones)
    : new SteppingStonesModel(setup);
  const cfg = model.config;
  const skin: 'pond' | 'field' = task.scenarioBinding.itemKind === 'stone' ? 'pond' : 'field';

  // One extra hop of stones past the answer, so the destination is never
  // simply "the last stone on the track".
  const boundary = cfg.mode === 'land' ? cfg.answer : (cfg.target ?? cfg.answer * cfg.step);
  const trackMax = boundary + cfg.step;

  const promptKey =
    cfg.mode === 'land'
      ? resolvePromptKey(task, 'minigame.steppingStones.prompt.land')
      : resolvePromptKey(task, 'minigame.steppingStones.prompt.jumps');

  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    commitKey: 'minigame.steppingStones.commit',
    promptKey,
    promptSlots: { ...task.promptSlots },
  });

  const scene = document.createElement('div');
  scene.className = `ss-scene ${skin === 'pond' ? 'ss-scene--pond' : 'ss-scene--field'}`;
  scene.style.position = 'absolute';
  const body = document.createElement('div');
  body.className = 'ss-body';
  scene.appendChild(body);
  const fx = createLeapFx();
  const motionOn = (): boolean => !host.reducedMotion && scene.closest('.mg-reduced-motion') === null;

  const course = document.createElement('div');
  course.className = 'ss-course';
  const deco = (cls: string): HTMLElement => {
    const el = document.createElement('div');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    return el;
  };
  const marker = document.createElement('div');
  marker.className = 'ss-marker';
  marker.innerHTML = markerSvg(skin);
  const stones = document.createElement('div');
  stones.className = 'ss-stones';
  course.append(deco('ss-ground'), deco('ss-rails'), deco('ss-water'), stones, deco('ss-water ss-water--front'), marker);

  const track = document.createElement('div');
  track.className = 'ss-track';
  track.append(course);
  const trackWrap = document.createElement('div');
  trackWrap.className = 'ss-trackwrap';
  const moreLeft = deco('ss-more ss-more--l');
  moreLeft.textContent = '\u2039';
  const moreRight = deco('ss-more ss-more--r');
  moreRight.textContent = '\u203A';
  moreLeft.hidden = true;
  moreRight.hidden = true;
  trackWrap.append(track, moreLeft, moreRight);
  const count = document.createElement('p');
  count.className = 'ss-count';
  count.hidden = true;
  const stoneButtons: HTMLButtonElement[] = [];
  for (let n = cfg.start; n <= trackMax; n++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ss-stone';
    b.textContent = String(n);
    if (cfg.mode === 'land') {
      b.setAttribute('aria-label', host.t('minigame.steppingStones.stone', { n }));
      b.addEventListener('click', () => {
        shell.interaction.noteMode('tapToPlace');
        setEntry(String(n));
      });
    } else {
      // 'jumps' mode: stones are context, not a placement target — the child
      // states a jump COUNT, not a position.
      b.classList.add('ss-stone--readonly');
      b.tabIndex = -1;
      b.disabled = true;
      if (n === cfg.target) b.classList.add('ss-stone--target');
    }
    stoneButtons.push(b);
    stones.appendChild(b);
  }

  const controls = document.createElement('div');
  controls.className = 'ss-controls';
  const minus = document.createElement('button');
  minus.type = 'button';
  minus.className = 'ss-step';
  minus.textContent = '−';
  minus.setAttribute('aria-label', host.t('minigame.steppingStones.fewer'));
  const valueEl = document.createElement('div');
  valueEl.className = 'ss-value';
  const plus = document.createElement('button');
  plus.type = 'button';
  plus.className = 'ss-step';
  plus.textContent = '+';
  plus.setAttribute('aria-label', host.t('minigame.steppingStones.more'));
  controls.append(minus, valueEl, plus);

  const keys = document.createElement('div');
  keys.className = 'ss-keys';
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '⌫']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ss-key';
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
  commit.className = 'ss-commit';
  commit.textContent = host.t('minigame.steppingStones.commit');
  commit.addEventListener('click', () => shell.requestCommit());

  body.append(trackWrap, count, controls, keys, commit);
  shell.scene.appendChild(scene);
  applyScene(scene, skin === 'pond' ? 'pond' : 'paddock');

  let entry = typeof model.state().value === 'number' ? String(model.state().value) : '';

  function noteChange(): void {
    shell.markActivity();
  }

  function setEntry(next: string): void {
    entry = next;
    const n = entry === '' ? null : Number(entry);
    if (n === null) model.clear();
    else model.setValue(n);
    render();
    noteChange();
  }

  function markerPosition(): number {
    const v = model.state().value;
    if (cfg.mode === 'land') return v ?? cfg.start;
    return cfg.start + cfg.step * Math.min(v ?? 0, Math.ceil((trackMax - cfg.start) / cfg.step));
  }

  /**
   * One hop: an arc over the water that lands with a squash, and a small ring
   * spreading from the stone it lands on. Cosmetic, over by the time the next
   * beat comes, and it leaves nothing behind.
   */
  function hop(stone: HTMLElement): void {
    const art = marker.firstElementChild;
    if (art) fx.play(art, hopFrames(0, 0, feel.leap.stonePeakPx), feel.minigamesExt.stoneFlightMs, { easing: 'ease-in-out' });
    const ring = document.createElement('div');
    ring.className = 'ss-ripple';
    ring.setAttribute('aria-hidden', 'true');
    ring.style.left = `${stone.offsetLeft + stone.offsetWidth / 2 + stones.offsetLeft}px`;
    ring.style.top = `${stones.offsetTop + stone.offsetTop + stone.offsetHeight - 8}px`;
    course.appendChild(ring);
    const started = fx.play(ring, ringFrames(), feel.leap.ringMs, {
      delay: Math.round(feel.minigamesExt.stoneFlightMs * 0.62),
      easing: 'ease-out',
      onDone: () => ring.remove(),
    });
    if (!started) ring.remove();
  }

  /** The signs at the track's ends show only while the track goes on that way. */
  function updateMore(): void {
    const max = track.scrollWidth - track.clientWidth;
    moreLeft.hidden = !(max > 4 && track.scrollLeft > 4);
    moreRight.hidden = !(max > 4 && track.scrollLeft < max - 4);
  }
  track.addEventListener('scroll', updateMore);
  const sizeWatch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => updateMore()) : null;
  sizeWatch?.observe(track);
  const nudge = (dir: 1 | -1) => () => {
    const left = track.scrollLeft + dir * track.clientWidth * 0.7;
    if (motionOn() && typeof track.scrollTo === 'function') track.scrollTo({ left, behavior: 'smooth' });
    else track.scrollLeft = left;
  };
  moreLeft.addEventListener('click', nudge(-1));
  moreRight.addEventListener('click', nudge(1));

  let lastMarkerIndex: number | null = null;
  function render(): void {
    const v = model.state().value;
    valueEl.textContent = v === null ? host.t('minigame.steppingStones.noneYet') : String(v);
    const stoneIndex = Math.max(0, Math.min(stoneButtons.length - 1, markerPosition() - cfg.start));
    stoneButtons.forEach((b, i) => b.classList.toggle('ss-stone--current', i === stoneIndex));
    const stone = stoneButtons[stoneIndex]!;
    const centre = stones.offsetLeft + stone.offsetLeft + stone.offsetWidth / 2;
    marker.style.left = `${centre}px`;
    // The track follows the marker, clamped to its ends; never waits on the scroll.
    const want = trackScrollFor(centre, track.clientWidth, track.scrollWidth, track.scrollLeft);
    if (want !== null) {
      if (motionOn() && typeof track.scrollTo === 'function') track.scrollTo({ left: want, behavior: 'smooth' });
      else track.scrollLeft = want;
    }
    if (lastMarkerIndex !== null && stoneIndex !== lastMarkerIndex) {
      host.cues.animal('mg.hop');
      if (motionOn()) hop(stone);
    }
    lastMarkerIndex = stoneIndex;
    updateMore();
    shell.setCommitEnabled(model.canCommit());
  }

  minus.addEventListener('click', () => {
    shell.interaction.noteMode('tapToPlace');
    const v = model.state().value ?? 0;
    setEntry(String(Math.max(0, v - 1)));
  });
  plus.addEventListener('click', () => {
    shell.interaction.noteMode('tapToPlace');
    const v = model.state().value ?? 0;
    setEntry(String(v + 1));
  });

  const onKeyDown = (e: KeyboardEvent): void => {
    if (shell.scene.inert) return;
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
    stepIntervalMs: feel.minigamesExt.stoneBeatMs,
    finishAfterManual: () => true,
    *complete() {
      scene.classList.add('ss-scene--playing');
      count.hidden = false;
      const hops = cfg.mode === 'land' ? cfg.jumpCount! : cfg.answer;
      for (let hop = 0; hop <= hops; hop++) {
        const landing = cfg.start + hop * cfg.step;
        setEntry(String(cfg.mode === 'land' ? landing : hop));
        stoneButtons[landing - cfg.start]?.classList.add('ss-stone--visited');
        count.textContent = host.t('minigame.steppingStones.progress', { hop, hops, landing });
        if (hop < hops) yield;
      }
    },
    shell,
    host,
    classify: () => model.classifyCommit(),
    onIncorrectFirst: () => shell.promptCaption('minigame.steppingStones.notThere'),
    onIncomplete: () => shell.promptCaption('minigame.steppingStones.noneYet'),
    bridge: () => null, // a stated hop count/landing has no manipulative to morph
    extras: () => ({
      commitmentType: cfg.mode === 'land' ? 'stone-tapped' : 'hops-stated',
    }),
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: () => track.classList.add('mg-highlight'),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      const v = model.state().value ?? cfg.start;
      setEntry(String(v + (cfg.mode === 'land' ? cfg.step : 1)));
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      const oneShort = Math.max(0, cfg.answer - (cfg.mode === 'land' ? cfg.step : 1));
      setEntry(String(oneShort));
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
      sizeWatch?.disconnect();
      scene.remove();
      shell.destroy();
    },
    serialize: () => model.serialize(),
  };
}

export const steppingStonesMinigame: MinigameModule = { id: 'stepping-stones', mount };
