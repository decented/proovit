/**
 * water-scene view — filling the trough, deliberately in 2D.
 *
 * Not everything belongs in 3D. A water level is a height you compare against a
 * line, and side-on is simply the clearest way to show that: no perspective
 * foreshortening, no occlusion, no camera angle to get wrong. Choosing flat
 * here is the same judgement as choosing a room for the others — pick what
 * shows the maths best.
 *
 * It is still a place rather than a worksheet: a painted yard, barn or coop, a
 * real vessel standing on the ground with its front cut away so you can see
 * what is in it, and a tap you turn off when you think it is right. No submit
 * button.
 *
 * Eggs are the one countable group: the vessel is a tiered nest rack with one
 * nest hollow per egg of capacity, in rows of five like a ten-frame, and
 * exactly `level` big eggs sitting in the first hollows.
 *
 * FillToCapacityModel is untouched. This file only translates.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { FillToCapacityModel } from '../models/fill-to-capacity-model';
import type { SerializedFillToCapacity } from '../models/fill-to-capacity-model';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import type { BridgeSpec } from '../shared/equation-bridge';
import { fillSetup } from '../shared/task-config';
import { itemArt } from '../shared/item-art';
import { applyScene, type ScenePlace } from '../shared/scene-art';
import { mixHex } from '../shared/mix-hex';
import { wheelArt, handlesArt, legArt } from '../shared/prop-art';
import { MASS_BELOW_PX, createCueGate, createSloshDriver, pourCss } from '../shared/pour-fx';
import {
  resolvePromptKey,
  isNeutralRung,
  piecesWord,
  containerKindFor,
} from '../shared/view-common';
import { pictureUrl } from '../art/pictures';
import { isMeasureKind } from '../shared/measure-vessel';
import { feel } from '@tuning/index';
import { pillPrimary, pillSecondary } from '../shared/chrome-css';

/**
 * Direct-answer route (P2): add `n` scoops from wherever the trough
 * currently stands. `addScoop` already rejects once the trough is full, so a
 * stated number beyond what is left simply stops there — the same clamp the
 * manual tap uses.
 */
export function applyDirectAnswer(model: FillToCapacityModel, n: number): void {
  for (let i = 0; i < n; i++) {
    if (!model.addScoop().accepted) return;
  }
}

const STYLE_ID = 'water-scene-styles';

/** The egg picture's drawn bounds inside its 24-unit box (stroke included), so one egg fills its hollow. */
const EGG_VIEW = { x: 4, y: 4.2, w: 16, h: 18.4 };
/** The plain counter's bounds (neutral rung). */
const COUNTER_VIEW = { x: 4.6, y: 4.6, w: 14.8, h: 14.8 };

/** Hollows to a row, like a ten-frame. */
export const RACK_COLS = 5;

/**
 * Where each of `capacity` nest hollows sits in the rack: 1-based row and
 * column, first row on top, filled left to right (the order a ten-frame is
 * read). Place `i` (1-based) is where the i-th egg goes.
 */
export function rackPlaces(capacity: number): Array<{ row: number; col: number }> {
  return Array.from({ length: Math.max(0, capacity) }, (_, i) => ({
    row: Math.floor(i / RACK_COLS) + 1,
    col: (i % RACK_COLS) + 1,
  }));
}

/** Which backdrop a fill job happens in. */
function placeFor(group: string): ScenePlace {
  if (group === 'egg') return 'coop';
  if (group === 'feed') return 'barn';
  return 'paddock';
}

type VesselStyle = 'trough' | 'bowl' | 'bin' | 'barrow' | 'rack';

function vesselStyleFor(container: string, group: string): VesselStyle {
  if (group === 'egg') return 'rack';
  if (container === 'bowl' || container === 'bin' || container === 'barrow') return container;
  return 'trough';
}

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const metalLight = mixHex(p.scoopMetal, '#ffffff', 0.45);
  const wallMetal = mixHex(p.scoopMetal, p.skyHorizon, 0.5);
  const woodDeep = mixHex(p.woodDark, '#000000', 0.38);
  const rackWall = mixHex(p.woodDark, '#000000', 0.42);
  const binInside = mixHex(p.woodDark, '#000000', 0.2);
  const barrowInside = mixHex(p.barnRed, '#000000', 0.32);
  const barrowDark = mixHex(p.barnRed, '#000000', 0.22);
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.water-scene {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; gap: 10px; box-sizing: border-box;
  padding: 10px 12px 10px; pointer-events: auto;
}
/* Room above the rim for the item that tips in, and for the sign. */
.mg-tray:has(.water-stage) .mg-caption-chip {
  top: 4px; bottom: auto; width: max-content; max-width: 94%; padding: 5px 10px; pointer-events: none;
}
.water-stage {
  position: relative; flex: 1 1 0; min-height: 0; width: 100%;
  display: flex; justify-content: center; align-items: flex-end;
  padding-top: 52px; box-sizing: border-box;
}
@media (min-width: 600px) { .water-stage { padding-top: 66px; } }
.water-vessel {
  position: relative; flex-direction: column; min-height: 0; max-width: 100%;
  height: 100%; max-height: 400px; padding-bottom: 20px; box-sizing: border-box;
  width: min(340px, 72%);
}
.water-vessel--bowl { width: min(300px, 64%); max-height: 270px; }
.water-vessel--bin { width: min(270px, 60%); }
.water-vessel--barrow { width: min(300px, 56%); max-height: 330px; }
.water-vessel--rack { width: calc(var(--cell, 64px) * ${RACK_COLS} + 12px); height: auto; max-height: none; padding-bottom: 22px; }
.water-trough {
  position: relative; flex: 1 1 0; min-height: 0; width: 100%;
  background: ${wallMetal}; overflow: hidden;
  box-shadow: 0 8px 14px rgb(0 0 0 / 0.14);
}
/* The tag: the count hangs on the vessel's corner on its string, a straw
   paper tag with a punched hole and a large numeral (N-80, the N-75 tags). */
.water-count {
  position: absolute; left: -10px; bottom: calc(100% - 18px); z-index: 6;
  display: flex; flex-direction: column; align-items: center; transform: rotate(-5deg);
  padding: 12px 12px 5px; border-radius: 7px 7px 9px 9px; background: ${p.straw};
  border: 2px solid ${p.woodDark}; box-shadow: 0 3px 0 ${p.woodDark};
  color: ${p.uiInk}; white-space: nowrap; line-height: 1;
}
.water-count::before {
  content: ''; position: absolute; left: 50%; top: 4px; width: 7px; height: 7px; margin-left: -3.5px;
  border-radius: 50%; background: ${woodDeep};
}
.water-count-n { font-size: 34px; font-weight: 800; font-variant-numeric: tabular-nums; }
.water-count-w { font-size: 13px; font-weight: 700; margin-top: 2px; }
.water-btn-tool { display: inline-block; width: 30px; height: 30px; margin: -6px 6px -6px -6px; vertical-align: middle; }
.water-btn-tool svg { width: 100%; height: 100%; }
/* The fill is the logical level (its height IS the level, set on the tap).
   The mass inside it is what is drawn: oversized so a tilt never shows a gap,
   and it is the thing that sloshes. */
.water-fill {
  position: absolute; left: 0; right: 0; bottom: 0;
  transition: height var(--lvl-ms, ${feel.interaction.snapMs}ms) cubic-bezier(0.2,0.8,0.2,1) var(--lvl-delay, 0ms);
}
.water-mass {
  position: absolute; left: -15%; right: -15%; top: 0; height: calc(100% + ${MASS_BELOW_PX}px);
  transform-origin: 50% calc(100% - ${MASS_BELOW_PX}px);
}
/* What rises in the vessel is the stuff itself (G-15 container art). */
.water-fill--water .water-mass {
  transform-origin: 50% 0;
  background: linear-gradient(180deg, ${p.water} 0%, ${p.water} 18%, ${p.waterDeep} 100%);
}
/* Feed, grain and straw: the stuff itself, photographed from above and laid edge to edge. */
.water-fill--feed .water-mass { background: ${pictureUrl('fill-feed')} 0 0 / 128px ${p.feedPellet}; }
.water-fill--grain .water-mass { background: ${pictureUrl('fill-grain')} 0 0 / 128px ${p.grain}; }
.water-fill--straw .water-mass { background: ${pictureUrl('fill-straw')} 0 0 / 128px ${p.straw}; }
/* Eggs live in the rack's hollows, not in a heap: nothing is drawn by the fill. */
.water-fill--egg { display: none; }
/* The surface: a lighter band and a highlight on water; a plain edge on a heap. */
.water-surface { position: absolute; left: 0; right: 0; top: 0; height: 5px; background: rgb(255 255 255 / 0.4); }
.water-fill--water .water-surface {
  height: 10px;
  background: linear-gradient(180deg, ${p.waterLight} 0%, rgb(196 233 244 / 0) 100%);
  border-top: 2px solid rgb(255 255 255 / 0.7);
}
.water-fill--water .water-surface::after {
  content: ''; position: absolute; left: 24%; top: 3px; width: 18%; height: 3px;
  border-radius: 2px; background: rgb(255 255 255 / 0.65);
}
/* Water seen through the vessel front: a glint down one side, a soft shade down the other. */
.water-scene--water .water-trough::after {
  content: ''; position: absolute; inset: 0; pointer-events: none; z-index: 2;
  background:
    linear-gradient(90deg, rgb(255 255 255 / 0.34) 0, rgb(255 255 255 / 0.34) 5%, rgb(255 255 255 / 0) 16%),
    linear-gradient(270deg, rgb(20 60 90 / 0.1) 0, rgb(20 60 90 / 0) 14%);
}

/* ---- The vessels. Each is the real thing with its front cut away. ---- */
/* Galvanised trough: ribbed zinc walls, a rolled rim, two feet. */
.water-trough--trough, .water-trough--bucket, .water-trough--pail {
  border: 9px solid ${p.scoopMetalDark}; border-top: none; border-bottom-width: 12px; border-radius: 0 0 16px 16px;
  box-shadow: inset 0 0 0 2px ${p.scoopMetal}, 0 8px 14px rgb(0 0 0 / 0.14);
  background: linear-gradient(180deg, ${mixHex(wallMetal, '#ffffff', 0.2)} 0%, ${wallMetal} 100%);
}
.water-rim {
  position: absolute; left: -9px; right: -9px; top: -8px; height: 15px; z-index: 5;
  border-radius: 8px; pointer-events: none;
  background: linear-gradient(180deg, ${metalLight} 0%, ${p.scoopMetal} 45%, ${p.scoopMetalDark} 100%);
  box-shadow: 0 3px 4px rgb(0 0 0 / 0.22);
}
.water-foot {
  position: absolute; bottom: 0; width: 26px; height: 22px; z-index: 0;
  background: linear-gradient(90deg, ${p.scoopMetal}, ${p.scoopMetalDark});
  clip-path: polygon(14% 0, 86% 0, 100% 100%, 0 100%); border-radius: 3px;
}
.water-foot--l { left: 10%; } .water-foot--r { right: 10%; }
/* Enamel bowl: a deep curve, a coloured rim, a foot ring. */
.water-trough--bowl {
  border: 7px solid ${p.bowlEnamelDark}; border-top: none; border-radius: 0 0 50% 50% / 0 0 78% 78%;
  background: linear-gradient(180deg, ${mixHex(p.enamel, p.skyHorizon, 0.4)}, ${p.enamel});
  box-shadow: inset 0 0 0 3px ${p.bowlEnamel}, 0 8px 12px rgb(0 0 0 / 0.14);
}
.water-vessel--bowl .water-rim {
  left: -12px; right: -12px; height: 18px; border-radius: 10px;
  background: linear-gradient(180deg, ${mixHex(p.bowlEnamel, '#ffffff', 0.35)}, ${p.bowlEnamel} 50%, ${p.bowlEnamelDark});
}
.water-vessel--bowl .water-foot {
  left: 34%; right: 34%; width: auto; height: 20px; border-radius: 0 0 8px 8px;
  background: linear-gradient(180deg, ${p.bowlEnamelDark}, ${mixHex(p.bowlEnamelDark, '#000000', 0.2)});
  clip-path: none;
}
.water-vessel--bowl .water-foot--r { display: none; }
/* Wooden feed bin: thick boards, iron straps, a plinth. */
.water-trough--bin {
  border: 11px solid ${p.woodDark}; border-top: 8px solid ${p.woodDark}; border-radius: 4px 4px 6px 6px;
  background: linear-gradient(180deg, ${binInside}, ${woodDeep});
  box-shadow: inset 0 0 0 3px ${mixHex(p.woodDark, '#000000', 0.25)}, 0 8px 14px rgb(0 0 0 / 0.16);
}
.water-vessel--bin .water-rim {
  left: -6px; right: -6px; top: -6px; height: 16px; border-radius: 3px;
  background: linear-gradient(180deg, ${p.woodLight}, ${p.woodDark});
  box-shadow: 0 3px 4px rgb(0 0 0 / 0.22), inset 0 -2px 0 ${woodDeep};
}
.water-strap {
  position: absolute; z-index: 5; width: 18px; background: ${p.scoopMetalDark}; pointer-events: none;
  box-shadow: inset 2px 0 0 ${p.scoopMetal}, 0 2px 3px rgb(0 0 0 / 0.25); top: 8px; bottom: 28px; border-radius: 2px;
}
.water-strap--l { left: -3px; } .water-strap--r { right: -3px; }
.water-vessel--bin .water-foot {
  left: 4%; right: 4%; width: auto; height: 20px; border-radius: 2px;
  background: linear-gradient(180deg, ${p.woodDark}, ${woodDeep}); clip-path: none;
}
.water-vessel--bin .water-foot--r { display: none; }
/* Wheelbarrow: a red tub seen side-on with the side cut away, a wheel, handles and a leg. */
.water-vessel--barrow .water-body {
  position: absolute; left: 0; right: 0; top: 0; bottom: 20px; z-index: 0;
  clip-path: polygon(0 0, 100% 0, 84% 100%, 16% 100%);
  background: linear-gradient(90deg, ${barrowDark}, ${p.barnRed} 30%, ${p.barnRed} 70%, ${barrowDark});
}
.water-trough--barrow {
  margin: 0 8px 7px; width: auto; flex: 1 1 0;
  clip-path: polygon(0 0, 100% 0, 85.500% 100%, 14.500% 100%);
  box-shadow: none; background: ${barrowInside};
}
.water-vessel--barrow .water-rim {
  left: -8px; right: -8px; top: -7px; height: 14px; background: linear-gradient(180deg, ${mixHex(p.barnRed, '#ffffff', 0.25)}, ${p.barnRed} 50%, ${barrowDark});
}
.water-wheel { position: absolute; left: -14px; bottom: -6px; width: 70px; height: 70px; z-index: 6; pointer-events: none; }
.water-wheel svg, .water-handles svg, .water-leg svg { display: block; width: 100%; height: 100%; }
.water-handles { position: absolute; right: -78px; top: 30%; width: 118px; height: 38px; z-index: 0; pointer-events: none; transform: rotate(14deg); transform-origin: 0 30%; }
.water-leg { position: absolute; right: 12%; bottom: 0; width: 26px; height: 46px; z-index: 0; pointer-events: none; }

/* The egg rack: posts, a header board, and a shelf under every row. */
.water-trough--rack {
  display: grid; overflow: visible; flex: 0 0 auto;
  width: calc(var(--cell, 64px) * ${RACK_COLS} + 12px); height: calc(var(--cell, 64px) * var(--rows, 2));
  grid-template-columns: repeat(${RACK_COLS}, 1fr); grid-template-rows: repeat(var(--rows, 2), 1fr);
  border: solid ${p.woodDark}; border-width: 0 6px 0 6px; border-radius: 3px 3px 0 0;
  background:
    linear-gradient(180deg, transparent 0 82%, ${p.woodLight} 82% 86%, ${p.woodDark} 86% 100%) 0 0 / 100% calc(100% / var(--rows, 2)) repeat-y,
    ${rackWall};
  box-shadow: 0 8px 14px rgb(0 0 0 / 0.18);
}
.water-vessel--rack .water-rim {
  left: -12px; right: -12px; top: -12px; height: 18px; border-radius: 4px 4px 2px 2px;
  background: linear-gradient(180deg, ${p.woodLight}, ${p.woodDark});
  box-shadow: 0 3px 4px rgb(0 0 0 / 0.25), inset 0 -2px 0 ${woodDeep};
}
.water-vessel--rack .water-foot { width: 14px; height: 18px; background: ${p.woodDark}; clip-path: none; border-radius: 0 0 3px 3px; }
.water-vessel--rack .water-foot--l { left: 3%; } .water-vessel--rack .water-foot--r { right: 3%; }
/* A nest hollow: a dished ring of straw. Empty ones are plainly empty. */
.water-nest {
  grid-row: var(--nr); grid-column: var(--nc); place-self: end center; margin-bottom: 11%;
  width: 82%; height: 34%; position: relative;
  background: ${pictureUrl('hollow-back')} center bottom / 100% auto no-repeat;
}
.water-egg {
  grid-row: var(--nr); grid-column: var(--nc); place-self: end center; margin-bottom: 15%;
  position: relative; z-index: 1; width: 66%; height: 76%;
}
.water-egg svg { display: block; width: 100%; height: 100%; }
/* The hollow's front lip rides in front of the egg so it sits IN the nest. */
.water-egg::after {
  content: ''; position: absolute; left: -16%; right: -16%; bottom: -9%; height: 40%;
  background: ${pictureUrl('hollow-front')} center bottom / 100% auto no-repeat;
}
.water-trough--rack .water-tick { display: none !important; }
.water-trough--rack .water-target {
  position: relative; left: auto; right: auto; bottom: auto !important; width: 94%; height: 58%;
  place-self: end center; margin-bottom: 9%; grid-row: var(--nr); grid-column: var(--nc);
  border: 3px dashed ${p.uiGentle}; border-radius: 50%; pointer-events: none;
}

/* The target line is the whole point — it is the thing you aim at, and it is
   never a correctness signal, just a mark on the vessel. */
.water-target {
  position: absolute; left: 0; right: 0; height: 0;
  border-top: 4px dashed ${p.uiGentle}; z-index: 3;
}
.water-tick { position: absolute; left: 0; width: 12px; border-top: 2px solid ${p.uiInk}; opacity: 0.6; z-index: 3; }
.water-tick--5 { width: 20px; opacity: 0.75; }
.water-tick--10 { width: 30px; border-top-width: 3px; opacity: 0.9; }
.water-controls {
  display: flex; align-items: center; justify-content: center;
  gap: 12px; flex-wrap: wrap; max-width: 94vw; flex: 0 0 auto;
}
@media (max-width: 599px) {
  .water-controls { display: grid; grid-template-columns: 1fr 1fr; width: 100%; gap: 8px; }
  .water-controls .water-btn { padding: 8px 10px; font-size: 17px; }
  .water-controls .water-btn--tap { grid-column: 1 / -1; }
}
.water-btn {
  min-width: ${feel.interaction.proxyMinTargetPx}px;
  min-height: ${feel.interaction.proxyMinTargetPx}px;
  padding: 10px 22px; font: inherit; font-weight: 700;
  font-size: 18px; cursor: pointer; ${pillSecondary(p)}
}
.water-btn--tap { ${pillPrimary(p)} }
.water-btn:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; }
.water-reduced .water-fill { transition: none; }
${pourCss()}`;
  document.head.appendChild(style);
}

function mount(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  resumeState?: unknown,
): MinigameHandle {
  ensureStyles();
  const setup = fillSetup(task);
  const model = resumeState
    ? FillToCapacityModel.restore(resumeState as SerializedFillToCapacity)
    : new FillToCapacityModel(setup);
  const cfg = model.config;

  const shell = createMinigameShell({
    task,
    host,
    cb,
    chrome: true,
    commitKey: 'minigame.fill.commit',
    promptKey: resolvePromptKey(task, 'minigame.fill.prompt.missing'),
    promptSlots: {
      capacity: cfg.capacity,
      target: cfg.targetLevel,
      start: cfg.startLevel,
      current: cfg.startLevel,
      ...task.promptSlots,
    },
    // The level IS this view's neutral token — a uniform unit standing for
    // the item. At the neutral rung, say so (G-15 bridge line).
    ...(isNeutralRung(task)
      ? { bridgeKey: 'minigame.fading.level' as const, bridgeSlots: { pieces: piecesWord(host, task) } }
      : {}),
  });

  let firstStableState: unknown | null = null;
  let revisionsBeforeCommit = 0;
  let stableTimer: ReturnType<typeof setTimeout> | null = null;

  const scene = document.createElement('div');
  scene.className = host.reducedMotion ? 'water-scene water-reduced' : 'water-scene';
  scene.style.position = 'absolute';

  // The vessel is the fiction's own (G-15 container art): the bowl for a
  // feed fill, the barrow for mucking, the nest rack for eggs — and what rises
  // inside it is the stuff itself, never water-blue for straw.
  const container = containerKindFor(task);
  const itemKind = task.scenarioBinding.itemKind ?? '';
  const fillGroup =
    itemKind === 'water-scoop' || itemKind === 'jug'
      ? 'water'
      : itemKind === 'straw-bundle' || itemKind === 'bedding-bale' || itemKind === 'dropping'
        ? 'straw'
        : itemKind === 'egg'
          ? 'egg'
          : 'feed';
  const grainFeed = itemKind === 'grain-handful';
  const vstyle = vesselStyleFor(container, fillGroup);
  const stage = document.createElement('div');
  stage.className = 'water-stage';
  const vessel = document.createElement('div');
  vessel.className = `water-vessel water-vessel--${vstyle}`;
  const trough = document.createElement('div');
  trough.className = `water-trough water-trough--${vstyle === 'rack' ? 'rack' : container}${vstyle === 'trough' && container !== 'trough' ? ' water-trough--trough' : ''}`;
  trough.dataset.container = container;
  trough.style.setProperty('--cap', String(cfg.capacity));
  const fill = document.createElement('div');
  fill.className = `water-fill water-fill--${fillGroup}${grainFeed ? ' water-fill--grain' : ''}`;
  const mass = document.createElement('div');
  mass.className = 'water-mass';
  const surface = document.createElement('div');
  surface.className = 'water-surface';
  mass.appendChild(surface);
  fill.appendChild(mass);
  trough.appendChild(fill);

  // The vessel's body: everything round the contents window. Decoration only,
  // outside the window so the window holds nothing but what the child counts.
  const deco = (cls: string, html = ''): HTMLElement => {
    const el = document.createElement('div');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    if (html) el.innerHTML = html;
    return el;
  };
  if (vstyle === 'barrow') vessel.append(deco('water-body'), deco('water-handles', handlesArt()), deco('water-leg', legArt()));
  vessel.appendChild(trough);
  vessel.append(deco('water-rim'), deco('water-foot water-foot--l'), deco('water-foot water-foot--r'));
  if (vstyle === 'bin') vessel.append(deco('water-strap water-strap--l'), deco('water-strap water-strap--r'));
  if (vstyle === 'barrow') vessel.appendChild(deco('water-wheel', wheelArt()));
  stage.appendChild(vessel);
  if (fillGroup === 'water') scene.classList.add('water-scene--water');

  // Eggs: one nest hollow per unit of capacity, in rows of five, first row on top.
  const places = rackPlaces(cfg.capacity);
  const rackRows = Math.max(1, Math.ceil(cfg.capacity / RACK_COLS));
  if (fillGroup === 'egg') {
    trough.style.setProperty('--rows', String(rackRows));
    places.forEach((pl, i) => {
      const nest = document.createElement('div');
      nest.className = 'water-nest';
      nest.dataset.place = String(i + 1);
      nest.style.setProperty('--nr', String(pl.row));
      nest.style.setProperty('--nc', String(pl.col));
      nest.setAttribute('aria-hidden', 'true');
      trough.appendChild(nest);
    });
  }

  // Graduation marks, one per unit (N-80): a longer one at every five and the
  // strongest at ten, so 14 reads as a full ten and four more.
  for (let i = 1; i < cfg.capacity; i++) {
    const tick = document.createElement('div');
    tick.className = `water-tick${i % 10 === 0 ? ' water-tick--10' : i % 5 === 0 ? ' water-tick--5' : ''}`;
    tick.style.bottom = `${(i / cfg.capacity) * 100}%`;
    trough.appendChild(tick);
  }

  const targetLine = document.createElement('div');
  targetLine.className = 'water-target';
  if (fillGroup === 'egg') {
    // On the rack the line is a ring round the hollow the level must reach.
    const pl = places[Math.max(0, Math.min(places.length, cfg.targetLevel) - 1)];
    if (pl) {
      targetLine.style.setProperty('--nr', String(pl.row));
      targetLine.style.setProperty('--nc', String(pl.col));
    }
    if (cfg.targetLevel <= 0) targetLine.style.display = 'none';
  } else targetLine.style.bottom = `${(cfg.targetLevel / cfg.capacity) * 100}%`;
  trough.appendChild(targetLine);

  const controls = document.createElement('div');
  controls.className = 'water-controls';
  const pourBack = document.createElement('button');
  pourBack.type = 'button';
  pourBack.className = 'water-btn';
  pourBack.textContent = host.t('minigame.fill.less');
  const count = document.createElement('div');
  count.className = 'water-count';
  const addScoop = document.createElement('button');
  addScoop.type = 'button';
  addScoop.className = 'water-btn';
  addScoop.textContent = host.t('minigame.fill.more');
  // A measure is a tool, shown once (N-80): the scoop or dipper is in the hand that adds one.
  if (isMeasureKind(itemKind) && !isNeutralRung(task)) {
    const toolIcon = document.createElement('span');
    toolIcon.className = 'water-btn-tool';
    toolIcon.setAttribute('aria-hidden', 'true');
    toolIcon.innerHTML = itemArt(itemKind);
    addScoop.prepend(toolIcon);
  }
  const fillDone = document.createElement('button');
  fillDone.type = 'button';
  fillDone.className = 'water-btn water-btn--tap';
  fillDone.textContent = host.t('minigame.fill.enough');
  controls.append(pourBack, addScoop, fillDone);
  vessel.appendChild(count);

  scene.append(stage, controls);
  shell.scene.appendChild(scene);
  applyScene(scene, placeFor(fillGroup));

  // The rack is sized in whole cells so every hollow is square and the rows
  // fit the room the screen gives it (a phone has far less than a desktop).
  function fitRack(): void {
    if (fillGroup !== 'egg') return;
    const w = stage.clientWidth;
    const h = stage.clientHeight - (parseFloat(getComputedStyle(stage).paddingTop) || 0) - 26;
    if (!w || !h) return;
    const cell = Math.max(36, Math.min(104, Math.floor((w - 24) / RACK_COLS), Math.floor(h / rackRows)));
    vessel.style.setProperty('--cell', `${cell}px`);
    trough.style.setProperty('--cell', `${cell}px`);
  }
  fitRack();
  const sizeWatch =
    typeof ResizeObserver === 'function' && fillGroup === 'egg' ? new ResizeObserver(() => fitRack()) : null;
  sizeWatch?.observe(stage);

  // ---- The pour: cosmetic, interruptible, never the source of truth ----
  const pf = feel.pour;
  const neutral = isNeutralRung(task);
  const driver = createSloshDriver(mass);
  const cueGate = createCueGate(pf.cueMinGapMs);
  let layer: HTMLElement | null = null;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;

  /** Reduced motion and the neutral rung keep today's plain stepped level. */
  function motionOn(): boolean {
    return !neutral && !host.reducedMotion && scene.closest('.mg-reduced-motion') === null;
  }

  // Eggs are the one group drawn as countable pictures, so the basket holds
  // exactly `level` of them: one per unit, egg i on step i, never a texture.
  const eggEls: HTMLElement[] = [];
  function makeEgg(i: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'water-egg';
    const v = neutral ? COUNTER_VIEW : EGG_VIEW;
    el.innerHTML = itemArt('egg', { neutral }).replace(
      'viewBox="0 0 24 24"',
      `viewBox="${v.x} ${v.y} ${v.w} ${v.h}"`,
    );
    // Egg i sits in hollow i.
    const pl = places[i - 1];
    if (pl) {
      el.style.setProperty('--nr', String(pl.row));
      el.style.setProperty('--nc', String(pl.col));
    }
    el.dataset.place = String(i);
    return el;
  }
  function syncEggs(): void {
    if (fillGroup !== 'egg') return;
    const level = model.level();
    while (eggEls.length > level) eggEls.pop()!.remove();
    while (eggEls.length < level) {
      const egg = makeEgg(eggEls.length + 1);
      eggEls.push(egg);
      trough.appendChild(egg);
    }
  }

  function settle(): void {
    settleTimer = null;
    for (const egg of eggEls) egg.classList.remove('water-egg--in');
    layer?.remove();
    layer = null;
    driver.clear();
  }

  // Where each item art keeps its lip (the point it tips about), as a fraction of its box.
  const LIP: Record<string, [number, number]> = {
    jug: [0.06, 0.36],
    'water-scoop': [0.07, 0.52],
    scoop: [0.16, 0.86],
    'grain-handful': [0.08, 0.78],
  };
  const dim = (): { w: number; h: number } => ({
    w: trough.offsetWidth || 352,
    h: trough.clientHeight || 300,
  });
  const surfaceY = (level: number): number => dim().h * (1 - level / cfg.capacity);
  /** A phone leaves little room above the vessel: the tipping item is smaller and hangs closer. */
  const compact = (): boolean => (scene.clientHeight || 9999) < 520;
  const itemSize = (): number => (compact() ? Math.round(pf.itemPx * 0.78) : pf.itemPx);
  const lipRise = (): number => (compact() ? Math.round(pf.lipRisePx * 0.5) : pf.lipRisePx);

  function makeActor(
    kind: string,
    motion: 'tip' | 'dip' | 'drop' | 'lower' | 'lift',
    ax: number,
    ay: number,
    anchor: [number, number],
    px: number = itemSize(),
  ): HTMLElement {
    const actor = document.createElement('div');
    actor.className = `pour-actor pour-actor--${motion}`;
    actor.dataset.itemKind = kind;
    actor.dataset.motion = motion;
    actor.style.left = `${ax}px`;
    actor.style.top = `${ay}px`;
    const art = document.createElement('div');
    art.className = 'pour-art';
    art.style.left = `${-anchor[0] * px}px`;
    art.style.top = `${-anchor[1] * px}px`;
    art.innerHTML = itemArt(kind, { size: px });
    actor.appendChild(art);
    return actor;
  }

  function makeStream(ax: number, ay: number, h: number): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const w = 40;
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'pour-stream');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.setAttribute('width', String(w));
    svg.setAttribute('height', String(h));
    svg.setAttribute('aria-hidden', 'true');
    svg.style.left = `${ax - w + 6}px`;
    svg.style.top = `${ay}px`;
    const d = `M${w - 6} 1 C ${w - 24} 1 6 ${h * 0.3} 6 ${h}`;
    for (const [cls, width] of [
      ['pour-stream-body', pf.streamPx],
      ['pour-stream-core', Math.max(2, pf.streamPx * 0.35)],
    ] as const) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('class', cls);
      path.setAttribute('d', d);
      path.setAttribute('pathLength', '1');
      path.setAttribute('stroke-width', String(width));
      svg.appendChild(path);
    }
    return svg;
  }

  function makeBits(ax: number, ay: number, fall: number): HTMLElement[] {
    const bits: HTMLElement[] = [];
    for (let i = 0; i < pf.bitCount; i++) {
      const bit = document.createElement('span');
      // Crumbs, never copies of the item: a few falling pictures would read as a count.
      bit.className = `pour-bit ${grainFeed ? 'pour-bit--kernel' : 'pour-bit--pellet'}`;
      bit.style.left = `${ax - 8 + ((i * 5) % 4) * 3}px`;
      bit.style.top = `${ay}px`;
      bit.style.setProperty('--dx', `${-(8 + ((i * 7) % 5) * 5)}px`);
      bit.style.setProperty('--fall', `${fall - ((i * 3) % 4) * 2}px`);
      bit.style.setProperty('--rot', `${((i * 53) % 140) - 40}deg`);
      bit.style.animationDelay = `${Math.round(pf.gestureMs * 0.34 + i * pf.bitStaggerMs)}ms`;
      bits.push(bit);
    }
    return bits;
  }

  /** Dress a one-unit change that has already happened. Replaces any gesture still running. */
  function gesture(dir: 'more' | 'less', before: number, after: number): void {
    if (!motionOn()) return;
    if (fillGroup === 'egg') {
      // The new egg itself lowers into its step; taking one out just removes the top egg.
      const egg = eggEls[eggEls.length - 1];
      if (dir === 'more' && egg) {
        egg.style.setProperty('--drop', `${Math.round((trough.clientHeight || 128) / rackRows)}px`);
        egg.classList.remove('water-egg--in');
        void egg.getBoundingClientRect(); // restart the lowering if it was mid-way
        egg.classList.add('water-egg--in');
      }
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, pf.settleMs);
      return;
    }
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'pour-layer';
      layer.dataset.material = fillGroup;
      vessel.appendChild(layer);
    }
    layer.replaceChildren();
    const { w } = dim();
    const lipX = w * pf.lipXFrac;
    const dropX = w * (pf.dropXFrac + ((after % 3) - 1) * 0.1);
    const rise = lipRise();

    if (dir === 'less') {
      const y = surfaceY(before);
      if (fillGroup === 'water') {
        // Clipped at the old surface, so what dips below the line is under the water.
        const ox = 90;
        const oy = 160;
        const clip = document.createElement('div');
        clip.className = 'pour-clip';
        clip.style.cssText = `left:${-ox}px;top:${-oy}px;width:${w + 2 * ox}px;height:${oy + y}px;`;
        clip.appendChild(makeActor('water-scoop', 'dip', dropX + ox, y + oy, [0.33, 0.56]));
        layer.appendChild(clip);
      } else {
        layer.appendChild(makeActor(itemKind, 'lift', dropX, y - itemSize() * 0.3, [0.5, 0.5]));
      }
    } else if (fillGroup === 'water') {
      layer.appendChild(makeStream(lipX, -rise, rise + surfaceY(after)));
      layer.appendChild(makeActor(itemKind, 'tip', lipX, -rise, LIP[itemKind] ?? [0.15, 0.23]));
    } else if (fillGroup === 'feed') {
      const actor = makeActor(itemKind, 'tip', lipX, -rise, LIP[itemKind] ?? [0.5, 0.5]);
      layer.appendChild(actor);
      for (const bit of makeBits(lipX, -rise, rise + surfaceY(after) - pf.bitPx)) layer.appendChild(bit);
    } else {
      const fall = rise + surfaceY(after) - itemSize() * 0.4;
      const actor = makeActor(itemKind, 'drop', dropX, -rise, [0.5, 0.5]);
      actor.style.setProperty('--fall', `${fall}px`);
      layer.appendChild(actor);
    }

    // The surface answers: water sloshes (a little less on the way out), a
    // feed heap squashes once, straw springs, eggs just sit.
    if (after <= 0) driver.clear();
    else if (fillGroup === 'water') {
      driver.kick('tilt', dir === 'more' ? pf.sloshMoreDeg : -pf.sloshLessDeg, pf.sloshDelayMs);
    } else if (dir === 'more' && fillGroup === 'feed') driver.kick('squash', pf.squashFeed, pf.sloshDelayMs);
    else if (dir === 'more' && fillGroup === 'straw') driver.kick('spring', pf.springStraw, pf.sloshDelayMs);

    if (settleTimer) clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, pf.settleMs);
  }

  /** One soft cue per unit, in the voice of what is being poured; never a drone. */
  function cue(dir: 'more' | 'less'): void {
    if (!cueGate()) return;
    const id =
      fillGroup === 'water'
        ? dir === 'more' ? 'mg.pour' : 'mg.dip'
        : fillGroup === 'egg'
          ? 'stage.place.shell'
          : fillGroup === 'straw' || grainFeed
            ? 'stage.place.soft'
            : 'stage.place.metal';
    host.cues.animal(id);
  }

  /** The level and everything read from it: synchronous, motion or not. */
  function render(dir?: 'more' | 'less'): void {
    const level = model.level();
    const pct = (level / cfg.capacity) * 100;
    if (dir && motionOn()) {
      fill.style.setProperty('--lvl-ms', `${dir === 'more' ? pf.riseMs : pf.dropMs}ms`);
      fill.style.setProperty('--lvl-delay', `${dir === 'more' ? pf.riseDelayMs : pf.dropDelayMs}ms`);
    } else {
      fill.style.removeProperty('--lvl-ms');
      fill.style.removeProperty('--lvl-delay');
    }
    fill.style.height = `${pct}%`;
    syncEggs();
    surface.style.display = level > 0 ? '' : 'none';
    const countN = document.createElement('span');
    countN.className = 'water-count-n';
    countN.textContent = String(level);
    const countW = document.createElement('span');
    countW.className = 'water-count-w';
    // Numeral and word as one line for a screen reader, the numeral large on the tag.
    countW.textContent = ` ${piecesWord(host, task, level)}`;
    count.replaceChildren(countN, countW);
    // Never disable the tap: a control that only works when the answer is right
    // announces the answer.
    pourBack.disabled = level <= 0;
    addScoop.disabled = level >= cfg.capacity;
    shell.setCommitEnabled(model.canCommit());
  }

  /** A unit moved: the logical level first, then the dressing. */
  function step(dir: 'more' | 'less', before: number): void {
    host.root.querySelector('[data-mg-caption]')?.remove();
    render(dir);
    gesture(dir, before, model.level());
    cue(dir);
  }

  function changed(): void {
    revisionsBeforeCommit++;
    shell.markActivity();
    if (stableTimer) clearTimeout(stableTimer);
    stableTimer = setTimeout(() => {
      if (firstStableState === null) firstStableState = model.level();
    }, feel.interaction.stableStateMs);
  }

  addScoop.addEventListener('click', () => {
    shell.interaction.noteMode('tapToPlace');
    const before = model.level();
    if (model.addScoop().accepted) {
      changed();
      step('more', before);
    } else shell.recordRejection();
  });
  pourBack.addEventListener('click', () => {
    shell.interaction.noteMode('tapToPlace');
    const before = model.level();
    if (model.removeScoop().accepted) {
      changed();
      step('less', before);
    } else shell.recordRejection();
  });
  fillDone.addEventListener('click', () => shell.requestCommit());

  shell.onUndo(() => {
    if (!model.undo()) return;
    shell.noteUndo();
    render();
  });
  shell.setSerializer(() => model.serialize());

  function makeBridgeSpec(): BridgeSpec {
    const added = model.level() - cfg.startLevel;
    return {
      groups: [{ size: cfg.startLevel }, { size: Math.max(0, added) }],
      remainder: 0,
      captionKey: 'minigame.bridge.add',
      captionSlots: { a: cfg.startLevel, b: added, c: model.level() },
      equationKey: 'minigame.bridge.add',
      equationSlots: { a: cfg.startLevel, b: added, c: model.level() },
    };
  }

  function compareLevels() {
    const level = model.level();
    shell.promptCaption(level < cfg.targetLevel ? 'minigame.water.notThere' : 'minigame.water.tooMuch', {
      current: level,
      target: cfg.targetLevel,
    });
  }

  attachCommitFlow({
    *complete() {
      while (model.level() !== cfg.targetLevel) {
        const before = model.level();
        const dir = before < cfg.targetLevel ? 'more' : 'less';
        const move = dir === 'more' ? model.addScoop() : model.removeScoop();
        if (!move.accepted) break;
        step(dir, before);
        yield;
      }
    },
    shell,
    host,
    classify: () => model.classifyCommit(),
    onIncorrectFirst: compareLevels,
    onIncomplete: compareLevels,
    bridge: () => ({ spec: makeBridgeSpec(), sceneGroupEls: [] }),
    extras: () => ({
      undoCount: model.undoCount,
      firstStableState,
      commitmentType: 'tap-off',
      revisionsBeforeCommit,
    }),
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: () => targetLine.classList.add('mg-highlight'),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      const before = model.level();
      if (before < cfg.targetLevel) {
        model.addScoop();
        step('more', before);
      } else if (before > cfg.targetLevel) {
        model.removeScoop();
        step('less', before);
      }
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      let guard = cfg.capacity * 2;
      while (model.level() < cfg.targetLevel - 1 && guard-- > 0) model.addScoop();
      while (model.level() > cfg.targetLevel + 1 && guard-- > 0) model.removeScoop();
      render();
    },
    setScaffolds: (p) => {
      // The graduation marks stay at every scaffold level (N-80): the tag
      // already states the count, so hiding them never hid the number, and a
      // countable picture must show exactly the number it holds.
      shell.applyScaffolds(p);
    },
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
      if (stableTimer) clearTimeout(stableTimer);
      if (settleTimer) clearTimeout(settleTimer);
      driver.clear();
      sizeWatch?.disconnect();
      scene.remove();
      shell.destroy();
    },
    serialize: () => model.serialize(),
  };
}

export const waterSceneMinigame: MinigameModule = {
  id: 'fill-to-capacity',
  // Deliberately not a 3D room: a level reads better flat.
  mount,
};
