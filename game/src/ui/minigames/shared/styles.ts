/**
 * Minigame stylesheet — injected once. All colours come from `feel.palette`
 * and all sizes from the tuning registry (style guide §2/§6): cream paper
 * panels in wooden frames, barn red only for interactive elements (N-77),
 * pieces >= pieceSizePx, targets >= the accessibility floor, no motion
 * during reasoning.
 *
 * TODO(feel): spacing, radii and the exact panel shadow are functional defaults
 * here; final polish is left to a later screenshot review.
 */

import { feel, floors, learning } from '@tuning/index';
import { framedIn } from '../art/pictures';
import { vesselCss } from './vessel-art';
import { pillPrimary, pillSecondary, woodRim } from './chrome-css';

const STYLE_ID = 'mg-styles';

export function ensureMinigameStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const piece = learning.manipulatives.pieceSizePx;
  const target = learning.accessibility.defaultTargetPx;
  const minTarget = floors.minTargetPx;
  const gap = learning.accessibility.targetSpacingPx;
  const transition = feel.animation.uiTransitionMs;
  // Paper in a wooden frame (N-76's sign), a size down for the minigames' chrome.
  const frame = `border: 3px solid ${p.woodLight};
  box-shadow: inset 0 0 0 1px ${p.uiPanelEdge}, 0 3px 0 ${p.woodDark}, 0 8px 16px rgb(0 0 0 / 0.14);`;
  const frameThin = `border: 2px solid ${p.woodLight};
  box-shadow: inset 0 0 0 1px ${p.uiPanelEdge}, 0 2px 0 ${p.woodDark}, 0 6px 12px rgb(0 0 0 / 0.12);`;
  // The ring is barn roof, and over a busy scene it stands on a paper halo so it keeps 3:1.
  const halo = `0 0 0 8px ${p.uiPanel}`;

  const css = `
.mg-shell {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  gap: ${gap}px; padding: 12px; box-sizing: border-box;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif;
  font-size: ${learning.accessibility.textBasePx}px; line-height: 1.5;
  color: ${p.uiInk};
}
.mg-shell *, .mg-shell *::before, .mg-shell *::after { box-sizing: border-box; }

/* Chrome mode — in-world stage chores. The shell keeps its evidence
   bookkeeping but stops being a panel: the world stays visible and clickable
   behind it, and only the controls themselves take pointer events. */
.mg-shell--chrome { pointer-events: none; background: none; }
.mg-shell--chrome .mg-top,
.mg-shell--chrome .mg-bottom { pointer-events: auto; }
.mg-shell--chrome .mg-tray {
  background: none; border: 0; box-shadow: none; overflow: visible;
  pointer-events: none; padding: 0;
}
/* The equation bridge still needs an opaque backdrop when it runs. */
.mg-shell--chrome .mg-bridge-layer { pointer-events: auto; }
.mg-shell.mg-inspecting > :not(.mg-close-up) { opacity:0; pointer-events:none; }
.mg-close-up[open] { position:fixed; inset:0; margin:0; padding:0; width:100%; height:100%;
  max-width:none; max-height:none; border:0; background:transparent; pointer-events:auto; }
.mg-close-up::backdrop { background:transparent; }
.mg-inspect-controls { display:flex; gap:8px; align-items:center; justify-content:center; width:fit-content;
  max-width:calc(100% - 16px); margin:8px auto; padding:4px 8px; border-radius:12px;
  background:${p.uiPanel}; color:${p.uiInk}; }
.mg-inspect-controls select { min-width:0; max-width:55vw; min-height:44px; font:inherit; }
.mg-top { display: flex; align-items: flex-start; gap: ${gap}px; }
.mg-answer { align-self: center; max-width: 100%; display:flex; align-items:center; flex-wrap:wrap;
  pointer-events:auto; gap:8px; padding:6px 12px; border-radius:16px; background:${p.uiPanel}; ${frameThin} }
.mg-working { align-self:center; max-width:100%; pointer-events:auto; background:${p.uiPanel};
  border-radius:16px; padding:5px 12px; ${frameThin} }
.mg-working summary { cursor:pointer; font-weight:650; }
.mg-working button { margin:3px; }
.mg-working-groups { display:flex; gap:4px; flex-wrap:wrap; max-height:65px; overflow:auto; }
.mg-working-groups span { padding:1px 8px; background:${p.woodLight}; border-radius:8px; }
.mg-answer label { display:flex; align-items:center; gap:8px; font-weight:650; }
.mg-answer input { width:5ch; min-height:44px; font:inherit; text-align:center; border:2px solid ${p.woodDark}; border-radius:14px; background:#ffffff; color:${p.uiInk}; }
.mg-retry-clue { flex-basis:100%; line-height:1.35; }
.mg-retry-clue:not([hidden]) { display:flex; align-items:center; flex-wrap:wrap; gap:6px 10px; }
.mg-clue-group:not(:empty) { display:inline-grid; grid-template-columns:repeat(4, 10px); gap:4px;
  padding:6px; border:1px solid currentColor; border-radius:6px; }
.mg-clue-group:empty { display:none; }
.mg-clue-group i { height:10px; width:10px; border-radius:50%; background:currentColor; }
.mg-answer-hint { font-size:.88em; }
.mg-answer[data-result="correct"] strong { color:#235934; }
.mg-answer[data-result="retry"] strong { color:#803d16; }
@media (max-width:650px) {
  .mg-top { flex-wrap:wrap; }
  .mg-top .mg-prompt { order:-1; flex:1 1 100%; padding:6px 10px; }
  .mg-answer { gap:4px; }
  .mg-answer-hint { flex-basis:100%; }
}
/* On a phone the words and the answer stay compact, so the job itself gets
   most of the screen. "Say it again" keeps its name for a screen reader and
   shows its loudspeaker. */
@media (max-width:480px) {
  .mg-top { gap:6px; }
  .mg-top .mg-prompt { gap:8px; padding:4px 6px 4px 10px; line-height:1.3; }
  .mg-prompt .mg-btn { width:48px; min-width:48px; padding:0; justify-content:center; }
  .mg-prompt .mg-btn .mg-iconlabel { flex:none; }
  .mg-prompt .mg-btn .mg-iconlabel > span { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
  .mg-top > .mg-btn { flex:1; min-height:48px; padding:4px 8px; justify-content:center; font-size:.85em; white-space:nowrap; }
  .mg-answer { padding:4px 8px; }
  .mg-answer label { gap:6px; font-size:.88em; line-height:1.2; }
  .mg-answer input { width:4ch; }
  .mg-answer .mg-btn { min-height:48px; padding:4px 12px; }
  .mg-answer-hint { font-size:.8em; line-height:1.2; }
}
.mg-prompt {
  flex: 1; display: flex; align-items: center; gap: 12px;
  background: ${p.uiPanel}; ${frameThin}
  border-radius: 18px;
  padding: 8px 12px;
}
.mg-prompt .mg-iconlabel { flex: 1; }
/* The music switch (N-84): an icon-only square beside "Say it again", the
   same size at every width so it never squeezes the words. */
.mg-prompt .mg-btn.mg-music { flex: 0 0 auto; width: 48px; min-width: 48px; padding: 0; justify-content: center; }
.mg-prompt .mg-btn.mg-music .mg-iconlabel { flex: none; }
.mg-prompt .mg-btn.mg-music[aria-pressed="true"] { opacity: 0.8; }
/* The pills keep the words' room: a little less side padding where the bar is crowded. */
@media (min-width: 481px) { .mg-top > .mg-btn, .mg-prompt .mg-btn { padding-inline: 10px; } }
/* A short landscape screen: the pills drop to 48 px (still above the 44 px floor) so the scene keeps its height. */
@media (max-height: 700px) and (min-width: 481px) {
  .mg-answer .mg-btn, .mg-bottom .mg-btn { min-height: 48px; padding-block: 4px; }
}
.mg-bridge {
  align-self: center; margin: 8px auto 0; padding: 6px 16px;
  background: ${p.uiPanel}; ${frameThin}
  border-radius: 14px; font-size: 15px; color: ${p.uiInk};
}
.mg-tray {
  position: relative; flex: 1; overflow: auto;
  background: ${p.uiPanel}; ${frame}
  border-radius: 18px;
  padding: 14px;
}
.mg-bottom { display: flex; align-items: center; gap: ${gap}px; }
.mg-bottom .mg-spacer { flex: 1; }
.mg-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-width: ${target}px; min-height: ${target}px; padding: 8px 20px;
  font: inherit; font-weight: 700; cursor: pointer;
  ${pillSecondary(p)}
  transition: transform ${transition}ms ease, background ${transition}ms ease;
}
.mg-btn:hover:not(:disabled) { background: color-mix(in srgb, ${p.straw} 22%, ${p.uiPanel}); }
.mg-btn:disabled { opacity: 0.45; cursor: default; }
/* The chunky barn-red pill, like every primary action since N-76. */
.mg-btn--primary { ${pillPrimary(p)} }
.mg-btn--primary:hover:not(:disabled) { background: color-mix(in srgb, ${p.uiDoorAction} 88%, #000000); }
.mg-btn--quiet { min-width: ${minTarget}px; min-height: ${minTarget}px; padding: 8px 14px; }
/* A button goes down into its edge when pressed; there is no timing to it. */
.mg-btn:active:not(:disabled), .mg-shell :is(.ft-commit, .tf-commit, .tt-commit, .cb-commit, .ss-commit, .oc-hand, .bs-commit, .water-btn, .ss-step, .ss-key, .mc-key, .bs-choice, .bs-add, .tt-stepper-btn):active:not(:disabled) {
  transform: translateY(2px);
}
.mg-btn:active:not(:disabled) { box-shadow: 0 1px 0 ${woodRim(p)}; }
.mg-btn--primary:active:not(:disabled) { box-shadow: 0 2px 0 ${p.uiDoorFocus}; }
.mg-reduced-motion .mg-btn { transition: none; }
.mg-shell :focus-visible {
  outline: 3px solid ${p.uiDoorFocus}; outline-offset: 2px; box-shadow: ${halo};
}
/* The halo layers over a button's pressed edge instead of replacing it. */
.mg-shell .mg-btn:focus-visible:active:not(:disabled) { box-shadow: 0 1px 0 ${woodRim(p)}, ${halo}; }
.mg-shell .mg-btn--primary:focus-visible:active:not(:disabled) { box-shadow: 0 2px 0 ${p.uiDoorFocus}, ${halo}; }
.mg-iconlabel { display: inline-flex; align-items: center; gap: 8px; }
.mg-iconlabel svg { width: 24px; height: 24px; flex: none; }

.mg-piece {
  display: inline-flex; align-items: center; justify-content: center;
  width: ${piece}px; height: ${piece}px; padding: 0;
  border: 1px solid ${p.uiPanelEdge}; border-radius: 12px;
  background: #ffffff; cursor: grab; touch-action: none;
  font: inherit;
}
.mg-piece svg { width: 70%; height: 70%; }
.mg-piece[aria-pressed='true'] { border: 3px solid ${p.uiDoorAction}; }
.mg-piece--dragging { opacity: 0.35; }
/* A themed piece is the thing itself, big, set on the bench with a soft contact
   shadow: no tile, no border. The button, its box, hit area and focus ring are
   unchanged. Hover and press lift and settle it. */
.mg-piece--item {
  position: relative; background: none; border-color: transparent; border-radius: 14px;
  transition: transform 110ms ease-out;
}
.mg-piece--item svg {
  position: relative; z-index: 1; width: 100%; height: 100%;
  filter: drop-shadow(0 1.5px 1px rgb(40 24 8 / 0.32));
}
.mg-piece--item::after {
  content: ''; position: absolute; left: 16%; right: 16%; bottom: 2px; height: 10px; z-index: 0;
  border-radius: 50%; background: radial-gradient(ellipse at center, rgb(40 24 8 / 0.34), rgb(40 24 8 / 0) 72%);
}
@media (hover: hover) { .mg-piece--item:hover:not(:disabled):not([aria-disabled='true']) { transform: translateY(-3px); } }
.mg-piece--item:active:not(:disabled):not([aria-disabled='true']) { transform: translateY(0) scale(0.95); }
.mg-piece--item[aria-pressed='true'] { border: 0; }
.mg-piece--item[aria-pressed='true']:not(.cb-item) { box-shadow: 0 0 0 3px ${p.uiDoorAction}, 0 0 0 6px ${p.uiPanel}; }
.mg-piece--item[aria-pressed='true']:not(.cb-item):focus-visible { box-shadow: 0 0 0 3px ${p.uiDoorAction}, 0 0 0 12px ${p.uiPanel}; outline-offset: 6px; }
.mg-reduced-motion .mg-piece--item { transition: none; }
.vsl-load .mg-piece--item::after { display: none; }

/* The row that holds a job's finishing control stays in reach when a short
   screen makes the scene scroll; it sits on its own small panel so nothing
   shows through behind it. */
.mg-foot {
  position: sticky; bottom: -4px; z-index: 6; width: fit-content; max-width: 100%; margin-inline: auto;
  padding: 4px 6px; border-radius: 28px; background: ${p.uiPanel}; ${frameThin}
}
/* On a phone the scene is short and scrolls: the row sits at the end of the
   content instead of floating over the things the child is working with. */
@media (max-width: 650px) {
  .mg-foot, .tf-commitrow, .tt-commitrow { position: static !important; }
}

/* A small wooden sign: the label that hangs over a painted place so it stays readable. */
.mg-sign {
  display: inline-block; padding: 6px 18px; border-radius: 9px; text-align: center;
  background: none; border: 3px solid transparent; color: ${p.uiInk}; font-weight: 800; line-height: 1.25;
  ${framedIn('sign-board', 12, 10)}
  filter: drop-shadow(0 3px 3px rgb(40 24 8 / 0.35));
}
/* A solid workbench: plank top, thick front apron, a shadow on the floor. */
.mg-workbench {
  position: relative; border-radius: 10px 10px 3px 3px; padding: 14px 16px 12px;
  border: 3px solid transparent; border-bottom: 0; ${framedIn('bench-top', 14)}
  margin-bottom: 24px;
}
.mg-workbench::after {
  content: ''; position: absolute; left: -3px; right: -3px; top: 100%; height: 22px;
  border: 3px solid transparent; ${framedIn('bench-edge', 8)}
  box-shadow: 0 12px 14px rgb(40 24 8 / 0.38);
}
${vesselCss()}
.mg-drag-ghost {
  position: fixed; z-index: 40; pointer-events: none; opacity: 0.9;
  width: ${piece}px; height: ${piece}px;
}
.mg-target { min-width: ${minTarget}px; min-height: ${minTarget}px; }
.mg-zone {
  display: flex; flex-wrap: wrap; gap: ${gap}px; align-content: flex-start;
  min-height: ${piece + 16}px; padding: 8px;
  border: 2px solid ${p.uiPanelEdge}; border-radius: 12px;
  background: rgb(0 0 0 / 0.02);
}
.mg-zone--over { border-color: ${p.uiDoorAction}; }
.mg-ghost-slot {
  width: ${piece}px; height: ${piece}px; border-radius: 12px;
  border: 2px dashed ${p.uiPanelEdge}; opacity: 0.9;
}
.mg-scaffold-boundaries .mg-ghost-slot { visibility: hidden; }
.mg-scaffold-off .mg-ghost-slot { display: none; }
.mg-scaffold-off .mg-zone { border-color: transparent; background: none; }

.mg-highlight { outline: 4px solid ${p.uiGentle}; outline-offset: 2px; }
.mg-caption-chip {
  position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%);
  max-width: 90%; padding: 10px 16px; border-radius: 12px;
  background: ${p.uiPanel}; border: 1px solid ${p.uiGentle}; color: ${p.uiInk};
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.10); z-index: 30;
}
.mg-offer-chip {
  position: absolute; left: 12px; bottom: 12px; z-index: 30;
  /* Takes taps even inside a chrome-mode tray, which ignores them. */
  pointer-events: auto;
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  max-width: calc(100% - 24px); padding: 6px 10px; border-radius: 12px;
  background: ${p.uiPanel}; ${frameThin} color: ${p.uiInk};
}
.mg-offer-hide {
  display: flex; align-items: center; gap: 10px; min-height: 44px;
  padding: 0 8px; cursor: pointer; user-select: none;
}
.mg-offer-hide input { width: 26px; height: 26px; margin: 0; cursor: pointer; flex: none; }

/* The standing label over a chore's finishing control (lever / bell / lid).
   Fixed, because the stage reports viewport coordinates. Never intercepts a
   pointer event: the prop itself is what you press. */
.mg-action-label {
  position: fixed; z-index: 25; pointer-events: none;
  transform: translate(-50%, calc(-100% - 10px));
  padding: 8px 14px; border-radius: 999px; white-space: nowrap;
  background: ${p.uiPanel}; color: ${p.uiInk}; font-weight: 700; ${frameThin}
}
.mg-action-label--below { transform: translate(-50%, 10px); }
.mg-action-label[hidden] { display: none; }
/* While the explanation is up, the finishing control is not a control. */
.mg-dim .mg-action-label { display: none; }

.mg-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start; }
.mg-col { display: flex; flex-direction: column; gap: 8px; align-items: center; }
.mg-label { font-weight: 600; }
.mg-num { font-size: 28px; font-weight: 700; }

.mg-animal-card {
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  padding: 8px; border-radius: 12px; background: #ffffff;
  border: 1px solid ${p.uiPanelEdge}; min-width: ${piece + 24}px;
}
.mg-animal-card svg { width: 56px; height: 56px; }

.mg-crate { border-style: solid; }
.mg-crate--full { border-color: ${p.uiGood}; background: rgb(61 139 95 / 0.08); }

.mg-grid { display: grid; gap: ${gap}px; width: max-content; }
.mg-cell {
  width: ${piece}px; height: ${piece}px; border-radius: 12px;
  border: 2px dashed ${p.uiPanelEdge}; background: none; cursor: pointer; padding: 0;
}
.mg-cell--filled { border: 2px solid ${p.uiPanelEdge}; background: #ffffff; }
.mg-cell svg { width: 70%; height: 70%; }

.mg-trough-wrap { display: flex; gap: 24px; align-items: flex-end; }

.mg-numeric-wrap { display: flex; flex-direction: column; align-items: center; gap: 18px; width: 100%; }
.mg-numeric-field { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; max-width: 560px; }
.mg-numeric-field .mg-piece { cursor: default; }
.mg-numeric-display {
  min-width: 140px; min-height: 64px; padding: 6px 22px;
  border: 2px solid ${p.woodDark}; border-radius: 14px;
  background: #fff; font-size: 40px; font-weight: 700; text-align: center;
  color: var(--la-uiInk); line-height: 1.5;
}
.mg-numeric-pad { display: grid; grid-template-columns: repeat(6, minmax(64px, 1fr)); gap: 10px; max-width: 480px; }
.mg-numeric-key {
  min-width: var(--la-target-default, 64px); min-height: var(--la-target-default, 64px);
  font-size: 26px; font-weight: 700; ${pillSecondary(p)} cursor: pointer;
}
.mg-numeric-key:active { transform: translateY(1px); }
.mg-trough {
  position: relative; width: 120px; border: 3px solid ${p.woodDark};
  border-radius: 0 0 12px 12px; background: ${p.uiPanel}; overflow: hidden;
}
.mg-trough-fill {
  position: absolute; left: 0; right: 0; bottom: 0;
  background: ${p.water}; transition: height ${transition}ms ease;
}
.mg-trough-interval { position: absolute; left: 0; right: 0; border-top: 2px dashed ${p.woodDark}; opacity: 0.5; }
.mg-trough-target { position: absolute; left: 0; right: 0; border-top: 3px solid ${p.uiGood}; }

.mg-bridge-layer {
  position: absolute; inset: 0; z-index: 20; display: none;
  flex-direction: column; align-items: center; justify-content: center; gap: 16px;
  padding: 16px; background: rgb(253 249 239 / 0.92);
}
.mg-bridge-layer--active { display: flex; }
.mg-dim > :not(.mg-bridge-layer) { opacity: 0.25; }
.mg-bridge-groups { display: flex; gap: 16px; align-items: flex-end; flex-wrap: wrap; justify-content: center; }
.mg-bridge-group {
  display: flex; flex-direction: column; align-items: center; gap: 8px;
  padding: 12px; border: 3px solid ${p.woodLight}; border-radius: 16px; background: ${p.uiPanel};
  box-shadow: 0 3px 0 ${p.woodDark}; opacity: 0; transition: opacity ${transition}ms ease;
}
.mg-bridge-group--in { opacity: 1; }
.mg-bridge-dots { display: grid; grid-template-columns: repeat(5, 14px); gap: 6px; }
.mg-bridge-dot { width: 14px; height: 14px; border-radius: 50%; background: ${p.uiInk}; }
.mg-bridge-caption { font-weight: 600; }
.mg-bridge-equation {
  font-size: 32px; font-weight: 700; letter-spacing: 0.04em;
  opacity: 0; transition: opacity ${transition}ms ease;
}
.mg-bridge-equation--in { opacity: 1; }
/* The equation said in words, under the symbols it explains. */
.mg-bridge-explain {
  max-width: 30ch; text-align: center; font-weight: 600;
  color: ${p.uiInk}; opacity: 0.85;
}
.mg-bridge-done { display: flex; justify-content: center; margin-top: 8px; }
.mg-reduced-motion .mg-bridge-group,
.mg-reduced-motion .mg-bridge-equation,
.mg-reduced-motion .mg-trough-fill { transition: none; }

.mg-overlay-chips { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: 12px; }
.mg-overlay-chip {
  padding: 8px 14px; border-radius: 12px; background: #ffffff;
  border: 2px solid ${p.uiGentle}; font-weight: 600;
}
`;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  document.head.appendChild(style);
}
