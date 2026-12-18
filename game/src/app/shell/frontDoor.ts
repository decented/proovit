/**
 * The front door (N-75): the Little Acres gate on a golden morning, with the
 * welcome sign standing in the meadow in front of it. The lobby writes on the
 * sign's paper; the opening card shows the same place while the farm is set
 * out, then fades into the farm.
 *
 * The picture is a still photograph of the farm's own scene and models
 * (`art/hero.mjs`), so first paint is quick and works offline: Vite bundles
 * it and the service worker stores it with the rest.
 */

import type { AudioPromptService } from '@core/ports';
import type { StringKey } from '@core/types';
import { t } from '@content/strings/index';
import { placeNameKey } from '@content/worldNames';
import { feel, floors, learning } from '@tuning/index';
import { h, iconLabel } from '@ui/overlays/dom';
import heroPhone from './art/hero-phone.webp';
import heroWide from './art/hero-wide.webp';

const STYLE_ID = 'la-door-styles';
const D = feel.frontDoor;
/** The screens where the picture fills the screen and the sign stands at the side. */
const WIDE = `(min-width: ${D.wideMinWidthPx}px) and (min-aspect-ratio: 1/1)`;

export function injectFrontDoorStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const focusX = `${Math.round(D.wideFocusX * 100)}%`;
  const plank = `color-mix(in srgb, ${p.woodLight} 82%, ${p.woodDark})`;
  const css = `
.la-door {
  position: absolute; inset: 0; z-index: 30; overflow-x: hidden; overflow-y: auto;
  display: flex; flex-direction: column; align-items: stretch; padding: 0; gap: 0;
  background: linear-gradient(180deg, ${p.meadow} 0, ${p.meadowDark} 100%);
}
.la-door__scene { position: relative; flex: 0 0 auto; height: min(82vw, 46vh); overflow: hidden; }
/* Choosing a keeper needs more of the sign than welcoming a new one: a shorter picture on phones. */
.la-door--picker .la-door__scene { height: min(62vw, 34vh); }
.la-door--picker .la-door__scene img { object-position: 50% 45%; }
.la-door__scene picture, .la-door__scene img { display: block; width: 100%; height: 100%; }
.la-door__scene img {
  object-fit: cover; object-position: 50% 72%; transform-origin: 40% 70%;
  animation: la-door-breath ${D.heroBreathSeconds}s ease-in-out infinite alternate;
}
.la-door__scene::after {
  content: ''; position: absolute; inset: auto 0 0 0; height: 40%;
  background: linear-gradient(180deg, transparent, ${p.meadow}); opacity: 0.8; pointer-events: none;
}
.la-door__sign {
  position: relative; flex: 1 0 auto; width: min(${D.signMaxWidthPx}px, calc(100% - 24px));
  margin: -44px auto 0; padding-bottom: 28px;
}
.la-door__post {
  position: absolute; top: 24px; bottom: 0; width: 18px; border-radius: 6px 6px 0 0;
  background: linear-gradient(90deg, ${p.woodDark}, ${p.woodLight} 45%, ${p.woodDark});
}
.la-door__post--left { left: 16%; }
.la-door__post--right { right: 16%; }
.la-door__mark {
  position: relative; z-index: 1; width: 88%; margin: 0 auto -14px;
  display: flex; align-items: center; justify-content: center; gap: 12px;
  padding: 8px 14px; border-radius: 14px;
  background: ${p.uiDoorAction}; color: ${p.uiPanel};
  border-top: 6px solid ${p.uiPanel}; border-bottom: 6px solid ${p.uiPanel};
  box-shadow: 0 5px 0 ${p.barnRoof}, 0 10px 22px rgb(0 0 0 / 0.22);
}
.la-door__mark h1 {
  margin: 0; font-size: clamp(1.6em, 4.2vw, 2.2em); line-height: 1.1; font-weight: 800;
  letter-spacing: 0.01em; text-shadow: 0 2px 0 ${p.barnRoof};
}
.la-door__heart { flex: 0 0 auto; width: 18px; height: 16px; fill: ${p.uiPanel}; }
.la-door__board {
  position: relative; padding: 26px 14px 14px; border-radius: 18px;
  background:
    radial-gradient(circle at 14px 14px, ${p.woodDark} 0 3px, transparent 4px),
    radial-gradient(circle at calc(100% - 14px) 14px, ${p.woodDark} 0 3px, transparent 4px),
    radial-gradient(circle at 14px calc(100% - 14px), ${p.woodDark} 0 3px, transparent 4px),
    radial-gradient(circle at calc(100% - 14px) calc(100% - 14px), ${p.woodDark} 0 3px, transparent 4px),
    repeating-linear-gradient(180deg, ${p.woodLight} 0 52px, ${plank} 52px 54px);
  box-shadow: 0 6px 0 ${p.woodDark}, 0 18px 36px rgb(0 0 0 / 0.24);
}
.la-door__paper {
  border-radius: 12px; padding: 18px 20px 20px; background: ${p.uiPanel};
  box-shadow: inset 0 0 0 1px ${p.uiPanelEdge}, 0 2px 0 ${plank};
}
.la-door__paper > * + * { margin-top: 12px; }
.la-door__paper h2 { margin: 0; font-size: 1.35em; line-height: 1.25; font-weight: 800; }
.la-door__paper h2 .la-icon { color: ${p.barnRoof}; }
.la-door .la-field { margin-block: 14px 0; gap: 8px; font-weight: 600; }
.la-door .la-field input, .la-door .la-input {
  max-width: none; width: 100%; min-height: 56px; padding: 10px 16px; font-size: 1.1em;
  border: 2px solid ${p.woodLight}; border-radius: 14px; background: #ffffff; color: ${p.uiInk};
}
.la-door .la-btn:focus-visible, .la-door .la-input:focus-visible, .la-door .la-field input:focus-visible,
.la-door .la-tag:focus-visible {
  outline: 3px solid ${p.uiDoorFocus}; outline-offset: 3px;
}
.la-door .la-field input:focus-visible { border-color: ${p.uiDoorFocus}; outline-offset: 2px; }
.la-door .la-btn--primary {
  display: flex; width: 100%; justify-content: center; margin: 18px 0 0;
  min-height: ${learning.accessibility.defaultTargetPx}px; border-radius: 999px; border: 0;
  background: ${p.uiDoorAction}; color: #ffffff; font-size: 1.15em; font-weight: 800;
  box-shadow: 0 4px 0 ${p.uiDoorFocus}, 0 8px 16px rgb(0 0 0 / 0.16);
}
.la-door .la-btn--primary:hover { background: color-mix(in srgb, ${p.uiDoorAction} 88%, #000000); }
.la-door .la-btn--primary:active { transform: translateY(2px); box-shadow: 0 2px 0 ${p.uiDoorFocus}; }
.la-door .la-btn--secondary { border: 2px solid ${p.woodLight}; border-radius: 999px; }
.la-door .la-btn--quiet {
  min-height: ${floors.minTargetPx}px; padding: 8px 10px; border-radius: 999px;
  font-size: 0.92em; font-weight: 600; text-align: center; justify-content: center;
}
.la-door__quiet { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 4px; margin-top: 8px; }
.la-door__quiet .la-btn { margin: 0; }
.la-door__destinations { display: flex; flex-wrap: wrap; gap: 9px; align-items: center; }
.la-door .la-door__destinations .la-btn { justify-content: center; flex: 1 1 auto; width: auto; margin: 0; min-height: 50px; }
.la-door .la-panel {
  max-width: none; padding: 12px 14px; box-shadow: none; border-radius: 12px;
  background: color-mix(in srgb, ${p.straw} 22%, ${p.uiPanel}); border: 1px dashed ${p.uiPanelEdge};
}
.la-door .la-panel h3 { margin: 0 0 4px; }
.la-door .la-door__groups { max-width: 100%; min-width: 0; font: inherit; white-space: nowrap; text-overflow: ellipsis; }
.la-door__tags:has(> :nth-child(7)) { max-height: max(180px, 32vh); overflow: auto; padding: 6px; }
.la-door__tags { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; }
/* A name tag on its side: the hole and the face, then the name over the farm's. */
.la-tag {
  position: relative; display: grid; grid-template-columns: auto 1fr; column-gap: 8px; align-items: center;
  min-height: ${floors.minTargetPx}px; padding: 8px 8px 8px 24px; cursor: pointer;
  font: inherit; color: ${p.uiInk}; text-align: left;
  background: repeating-linear-gradient(180deg, ${p.straw} 0 30px, color-mix(in srgb, ${p.straw} 88%, ${p.woodDark}) 30px 31px);
  border: 2px solid color-mix(in srgb, ${p.straw} 60%, ${p.woodDark}); border-radius: 14px 14px 20px 20px;
  box-shadow: 0 3px 0 color-mix(in srgb, ${p.straw} 45%, ${p.woodDark});
}
.la-tag::before {
  content: ''; position: absolute; top: 50%; left: 8px; width: 10px; height: 10px; margin-top: -5px;
  border-radius: 50%; background: ${p.uiPanel}; box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.35);
}
.la-tag .la-avatar { grid-row: 1 / span 2; width: 48px; height: 48px; border: 3px solid ${p.uiPanel}; }
.la-tag__name { align-self: end; font-weight: 800; font-size: 1.05em; line-height: 1.2; overflow-wrap: anywhere; }
.la-tag__farm { align-self: start; font-size: 0.85em; line-height: 1.25; overflow-wrap: anywhere; }
.la-tag[aria-pressed="true"] {
  border-color: ${p.uiDoorAction};
  box-shadow: 0 0 0 3px ${p.uiDoorAction}, 0 3px 0 color-mix(in srgb, ${p.straw} 45%, ${p.woodDark});
}
.la-tag__tick {
  position: absolute; top: -10px; right: -10px; display: none; padding: 3px; border-radius: 50%;
  background: ${p.uiDoorAction}; color: #ffffff; box-shadow: 0 2px 0 ${p.uiDoorFocus};
}
.la-tag[aria-pressed="true"] .la-tag__tick { display: block; }
.la-tag__tick .la-icon { display: block; }
.la-tag--new {
  grid-column: 1 / -1; display: flex; justify-content: center; min-height: 52px; padding: 8px 12px;
  background: transparent; box-shadow: none; border: 2px dashed ${p.woodDark}; border-radius: 999px; font-weight: 700;
}
.la-tag--new::before { display: none; }
.la-door__steps { display: flex; gap: 8px; margin-top: 16px; }
.la-door__step { flex: 1 1 0; height: 12px; border-radius: 999px; background: ${p.uiPanelEdge}; }
.la-door__step--done { background: ${p.uiDoorAction}; }
.la-door__stepline { min-height: 1.5em; }
.la-door--opening { position: fixed; z-index: 900; transition: opacity ${D.openingFadeMs}ms ease; }
.la-door--opening .la-door__scene img {
  animation: la-door-lean 6s ease-out forwards; transform-origin: ${focusX} 66%;
}
.la-door--gone { opacity: 0; pointer-events: none; }
@media ${WIDE} {
  .la-door { display: block; background: ${p.meadow}; }
  .la-door__scene, .la-door--picker .la-door__scene { position: fixed; inset: 0; height: auto; }
  .la-door__scene img { object-position: ${focusX} 60%; transform-origin: ${focusX} 66%; }
  .la-door__scene::after { display: none; }
  .la-door__sign {
    min-height: 100%; width: min(${D.signMaxWidthPx}px, 44vw);
    margin: 0 max(24px, 4vw) 0 auto; padding: 24px 0;
    display: flex; flex-direction: column; justify-content: center;
  }
  .la-door__post { top: 50%; }
}
@media ${WIDE} and (max-height: 800px) {
  .la-door__sign { padding: 12px 0; }
  .la-door__mark h1 { font-size: 1.7em; }
  .la-door__board { padding-top: 22px; }
  .la-door__paper { padding: 14px 16px 14px; }
  .la-door__paper > * + * { margin-top: 10px; }
  .la-door__paper h2 { font-size: 1.2em; }
  .la-door .la-field { margin-top: 10px; }
  .la-door .la-btn--primary { margin-top: 12px; }
  .la-door .la-panel { padding: 8px 12px; }
  .la-door .la-panel h3 { font-size: 1.1em; }
  .la-door .la-panel .la-row { gap: 4px 14px; }
  .la-door__mark { padding: 4px 14px; }
  .la-tag .la-avatar { width: 44px; height: 44px; }
}
/* The optional look step for a new keeper (N-79): a small keeper held at the top, the choices scrolling beneath. */
.la-door__look { justify-content: center; margin-top: 12px; }
.la-door__lookstage { display: block; }
/* The keeper stays in view while the choices scroll beneath. */
.la-door__lookview {
  position: sticky; top: 0; z-index: 2; align-items: center; padding: 6px 0 10px; margin-bottom: 8px;
  background: ${p.uiPanel}; box-shadow: 0 8px 8px -6px ${p.uiPanel};
}
/* Use the destination's own still image for a direct link. Keep the
   centre of the picture clear of the wooden sign on wide screens. */
.la-door--visit {
  background: var(--place, #234775);
}
.la-door--visit .la-door__scene::after { background: linear-gradient(transparent, var(--place, #234775)); }
.la-door--visit .la-door__scene > svg { display: block; width: 100%; height: 100%; }
.la-door--visit .la-door__mark, .la-door--visit .la-btn--primary {
  background: var(--place, #234775);
  box-shadow: 0 4px 0 #0004, 0 8px 16px #0002;
  text-align: center;
}
.la-door--visit .la-door__mark h1 { font-size: clamp(1.21em, 3.2vw, 1.65em); text-shadow: none; }
.la-door--visit .la-btn--primary:hover { background: color-mix(in srgb, var(--place, #234775) 88%, black); }
@media ${WIDE} {
  .la-door--visit .la-door__scene { right: min(27vw, 320px); }
  /* Keep the rocket and the skeleton's head clear of the keeper sign. */
  .la-door--visit[data-place="starbase"] .la-door__scene { right: min(45vw, 458px); }
  .la-door--visit[data-place="starbase"] .la-door__scene::after { left: 88%; }
  .la-door--visit[data-place="dinosaur-expedition"] .la-door__scene { right: min(17vw, 180px); }
  .la-door--visit .la-door__scene::after {
    display: block; top: 0; left: 70%; height: auto;
    background: linear-gradient(90deg, transparent, var(--place, #234775)); opacity: 1;
  }
}
@media (max-width: 719px), (max-aspect-ratio: 1/1) and (max-width: 1023px) {
  .la-door:not(.la-door--opening) .la-door__scene { height: min(73vw, 32vh); }
  .la-door:not(.la-door--opening) .la-door__scene img { object-position: 50% 53%; }
  .la-door .la-door__paper { padding: 14px; }
  .la-door .la-door__paper h2 { font-size: 1.12em; }
  .la-door .la-field { margin-top: 10px; gap: 4px; }
  .la-door .la-field input { min-height: 50px; }
  .la-door .la-door__look .la-btn { min-height: 48px; padding: 6px 10px; }
  .la-door .la-door__paper > * + * { margin-top: 10px; }
}
@media (max-width: 365px) {
  .la-door .la-door__sign { width: calc(100% - 16px); }
  .la-door .la-door__paper { padding-inline: 10px; }
  .la-door .la-door__mark { padding: 5px 10px; gap: 6px; }
  .la-door .la-door__board { padding: 22px 9px 12px; }
}
/* Wardrobe and Settings, opened from the front door, stand in front of the
   same gate rather than a blank page (N-76). The farm's own view covers it. */
.screen-host { background: ${p.meadow} url("${heroPhone}") 50% 45% / cover no-repeat; }
.screen-host > .la-overlay { backdrop-filter: blur(3px); }
@media ${WIDE} { .screen-host { background-image: url("${heroWide}"); background-position: ${focusX} 60%; } }
@keyframes la-door-breath { from { transform: scale(1); } to { transform: scale(${D.heroBreathScale}); } }
@keyframes la-door-lean { from { transform: scale(1); } to { transform: scale(${D.openingLeanScale}); } }
@media (prefers-reduced-motion: reduce) {
  .la-door__scene img, .la-door--opening .la-door__scene img { animation: none; }
  .la-door--opening, .la-door .la-btn { transition: none; }
}
.reduced-motion .la-door__scene img, .reduced-motion .la-door--opening .la-door__scene img,
.la-door--still .la-door__scene img { animation: none; }
.reduced-motion .la-door--opening, .reduced-motion .la-door .la-btn, .la-door--still, .la-door--still .la-btn { transition: none; }
`;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  document.head.appendChild(style);
}

/** True when the player, or the device, has asked for stillness. */
export function prefersStillness(): boolean {
  return (
    document.documentElement.classList.contains('reduced-motion') ||
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
}

function heart(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 18 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('la-door__heart');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M9 15.5 1.8 8.4A4.4 4.4 0 0 1 9 2.6a4.4 4.4 0 0 1 7.2 5.8Z');
  svg.appendChild(path);
  return svg;
}

export interface DoorParts {
  /** The whole screen: the picture, and the sign standing in front of it. */
  el: HTMLElement;
  /** The sign's paper, where each screen writes. */
  paper: HTMLElement;
}

/** The gate picture and the welcome sign, ready for words. */
export function doorFrame(audio: AudioPromptService, className = '', destination?: string): DoorParts {
  injectFrontDoorStyles();
  const el = h('div', `la-ui la-door ${className}`.trim());

  const scene = h('div', 'la-door__scene');
  const picture = h('picture');
  const wide = h('source');
  wide.media = WIDE;
  wide.srcset = heroWide;
  const img = h('img');
  img.src = heroPhone;
  img.alt = '';
  img.decoding = 'async';
  picture.append(wide, img);
  const heading = destination && placeNameKey(destination);
  if (heading && destination !== 'little-acres') {
    el.classList.add('la-door--visit');
    // The destination's static artwork is already in the offline world
    // bundle. It can load after the form and never blocks keeper selection.
    void import('../../worlds').then(({ adventures }) => {
      const world = adventures.find(w => w.id === destination);
      if (!world) return;
      el.dataset.place = world.id;
      el.style.setProperty('--place', world.colour);
      scene.innerHTML = world.postcard(0, false, {});
      // The hotel host waves from the left side of the reception desk.
      const focus = world.id === 'monster-hotel' ? 'xMinYMin' : 'xMidYMid';
      scene.querySelector('svg')?.setAttribute('preserveAspectRatio', focus + ' slice');
    }).catch(() => { /* The sign works on its plain background too. */ });
  } else scene.appendChild(picture);

  const sign = h('div', 'la-door__sign');
  sign.append(h('span', 'la-door__post la-door__post--left'), h('span', 'la-door__post la-door__post--right'));
  const mark = h('div', 'la-door__mark');
  mark.append(heart(), iconLabel({ key: heading || 'common.brand', tag: 'h1', audio }), heart());
  const board = h('div', 'la-door__board');
  const paper = h('div', 'la-door__paper');
  board.appendChild(paper);
  sign.append(mark, board);

  el.append(scene, sign);
  // The page's own first picture (index.html) stays over everything until
  // this one is on screen, so there is never a blank moment between them.
  const handOver = (): void => {
    if (el.isConnected) document.getElementById('la-boot')?.remove();
    else requestAnimationFrame(handOver);
  };
  requestAnimationFrame(handOver);
  return { el, paper };
}

const STEP_KEYS: readonly StringKey[] = ['shell.door.stepFarm', 'shell.door.stepSetOut', 'shell.door.stepLook'];

export interface GateOpeningApi {
  /** A real step has finished: 1 the farm is found, 2 it is set out, 3 it has been drawn. */
  step(done: 1 | 2 | 3): void;
  /** The farm is on screen: show the last step, then fade into it. Safe to call twice. */
  close(): Promise<void>;
}

const nextFrame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));

/**
 * The gate opening onto the farm: the same picture and sign, saying what is
 * happening, over everything until the farm has been drawn. Each mark on
 * the sign is a step that has really finished; nothing is timed.
 */
export function openGate(host: HTMLElement, audio: AudioPromptService, still = false): GateOpeningApi {
  const { el, paper } = doorFrame(audio, still ? 'la-door--opening la-door--still' : 'la-door--opening', 'little-acres');
  el.setAttribute('aria-busy', 'true');
  paper.appendChild(iconLabel({ key: 'shell.door.opening', tag: 'h2', audio }));
  const bar = h('div', 'la-door__steps');
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', String(STEP_KEYS.length));
  bar.setAttribute('aria-label', t('shell.door.opening'));
  const marks = STEP_KEYS.map(() => bar.appendChild(h('span', 'la-door__step')));
  const line = h('p', 'la-door__stepline la-quiet-line');
  line.setAttribute('aria-live', 'polite');
  paper.append(bar, line);
  line.textContent = t(STEP_KEYS[0]!);
  bar.setAttribute('aria-valuenow', '0');
  bar.setAttribute('aria-valuetext', t(STEP_KEYS[0]!));
  host.appendChild(el);

  let reached = 0;
  const step = (done: number): void => {
    if (done <= reached) return;
    reached = done;
    marks.forEach((m, i) => m.classList.toggle('la-door__step--done', i < done));
    bar.setAttribute('aria-valuenow', String(done));
    // The line says what is happening now: the step after the last one done.
    const key = STEP_KEYS[Math.min(done, STEP_KEYS.length - 1)]!;
    bar.setAttribute('aria-valuetext', t(key));
    line.textContent = t(key);
  };
  let closing: Promise<void> | null = null;
  return {
    step,
    close() {
      closing ??= (async () => {
        // Two frames: the farm's own loop has drawn at least once beneath us.
        await nextFrame();
        await nextFrame();
        step(3);
        if (still || prefersStillness()) {
          el.remove();
          return;
        }
        el.classList.add('la-door--gone');
        await new Promise<void>((done) => setTimeout(done, D.openingFadeMs));
        el.remove();
      })();
      return closing;
    },
  };
}

/** Let the browser paint what was just put on screen before heavy work begins. */
export async function paintFirst(): Promise<void> {
  await nextFrame();
  await new Promise<void>((done) => setTimeout(done, 0));
}
