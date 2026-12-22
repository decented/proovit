/**
 * Injected stylesheet for the DOM shell/HUD/overlays.
 * All colours come from `feel.palette`; all sizes from tuning — nothing here
 * invents feel values beyond mechanism. // TODO(feel): visual polish pass
 * (shadows, exact radii rhythm, transitions) happens against style guide §2/§6.
 */

import { feel, floors, learning } from '@tuning/index';

const STYLE_ID = 'la-ui-styles';

export function injectUiStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const a = learning.accessibility;
  const target = a.defaultTargetPx;
  const minTarget = floors.minTargetPx;
  const gap = a.targetSpacingPx;
  const transition = feel.animation.uiTransitionMs;
  // The farm's own action colours (N-75, N-76): barn red to press, barn roof
  // for focus. Indigo is left to the minigames until they are restyled.
  const action = p.uiDoorAction;
  const focus = p.uiDoorFocus;
  const rim = `color-mix(in srgb, ${p.woodLight} 70%, ${p.woodDark})`;

  const css = `
:root { --la-text-scale: 1; }
.la-ui, .la-overlay {
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif;
  font-size: calc(${a.textBasePx}px * var(--la-text-scale));
  line-height: 1.5;
  color: ${p.uiInk};
  text-align: left;
}
.la-ui *, .la-overlay * { box-sizing: border-box; }
.la-easier-reading .la-ui, .la-easier-reading .la-overlay {
  line-height: ${a.easierReadingLineHeight};
  letter-spacing: ${a.easierReadingLetterSpacingEm}em;
  word-spacing: ${a.easierReadingWordSpacingEm}em;
}

/* ——— Panels (warm paper, style guide §2) ——— */
.la-panel {
  background: ${p.uiPanel};
  border: 1px solid ${p.uiPanelEdge};
  border-radius: 16px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.10);
  padding: 20px;
  max-width: 720px;
}

/* ——— Buttons (N-76): the front door's shapes. Primary is the chunky
   barn-red pill; secondary is the cream pill of the HUD, with a wooden edge. */
.la-btn {
  display: inline-flex; align-items: center; gap: 10px;
  min-height: ${target}px; min-width: ${target}px;
  padding: 10px 22px; margin: ${gap / 2}px;
  border-radius: 999px; border: 2px solid ${p.woodLight};
  background: ${p.uiPanel}; color: ${p.uiInk};
  box-shadow: 0 3px 0 ${rim};
  font: inherit; font-weight: 700; cursor: pointer;
  transition: transform ${transition}ms ease, background ${transition}ms ease;
}
.la-btn:hover { background: color-mix(in srgb, ${p.straw} 22%, ${p.uiPanel}); }
.la-btn:active { transform: translateY(2px); box-shadow: 0 1px 0 ${rim}; }
.la-reduced-motion .la-btn { transition-duration: ${feel.animation.reducedMotionTransitionMs}ms; }
.la-btn:focus-visible, .la-toggle:focus-visible, .la-card:focus-visible,
.la-coin:focus-visible, .la-input:focus-visible, .la-range:focus-visible {
  outline: 3px solid ${focus}; outline-offset: 2px;
}
.la-btn--primary {
  background: ${action}; border-color: ${action}; color: #ffffff; font-weight: 800;
  box-shadow: 0 4px 0 ${focus}, 0 8px 16px rgb(0 0 0 / 0.14);
}
.la-btn--primary:hover { background: color-mix(in srgb, ${action} 88%, #000000); }
.la-btn--primary:active { box-shadow: 0 2px 0 ${focus}; }
.la-btn--equal { background: ${p.uiPanel}; border: 2px solid ${action}; color: ${p.uiInk}; }
.la-btn--quiet { background: transparent; border-color: transparent; box-shadow: none; min-height: ${minTarget}px; }
.la-btn--quiet:active { box-shadow: none; }
.la-btn:disabled { opacity: 0.5; cursor: default; }
.la-btn .la-icon { flex: 0 0 auto; }

/* ——— IconLabel ——— */
.la-iconlabel { display: inline-flex; align-items: center; gap: 8px; }
h1.la-iconlabel, h2.la-iconlabel, h3.la-iconlabel { font-weight: 700; margin: 0; }
h2.la-iconlabel { font-size: 1.4em; }
h2.la-iconlabel, h3.la-iconlabel { font-weight: 800; }

/* ——— Overlay scaffold (over the blurred world) ——— */
.la-overlay {
  position: absolute; inset: 0; z-index: 40;
  display: flex; align-items: center; justify-content: center;
  background: rgb(47 58 52 / 0.35); padding: 16px;
}
/* Every dialog is the front door's sign: cream paper in a wooden frame. */
.la-overlay__panel {
  width: 100%; max-height: 92vh; overflow-y: auto;
  border: 6px solid ${p.woodLight}; border-radius: 20px;
  box-shadow: inset 0 0 0 1px ${p.uiPanelEdge}, 0 6px 0 ${p.woodDark}, 0 18px 36px rgb(0 0 0 / 0.24);
}
.la-overlay__panel--wide { max-width: 900px; }
.la-overlay__header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 14px; }
/* The title is a small name board, like the one over the gate. */
.la-overlay__title {
  flex: 0 1 auto; margin-inline-end: auto; padding: 4px 16px; border-radius: 12px;
  background: ${action}; color: ${p.uiPanel}; font-size: 1.3em; line-height: 1.3;
  box-shadow: 0 3px 0 ${focus}; text-shadow: 0 1px 0 ${focus};
}
.la-overlay__body > * + * { margin-top: 14px; }
.la-plan .la-overlay__body { display: grid; grid-template-columns: 1.22fr 1fr; gap: 18px; align-items: center; }
.la-plan-map { position: relative; aspect-ratio: 1; background: radial-gradient(ellipse, #cce69b, #a1ce7d);
  box-shadow: inset 0 0 0 2px #64934a44; border-radius: 18px; overflow: hidden; }
.la-plan-map > svg { width: 100%; height: 100%; position: absolute; }
.la-plan-map polyline { stroke: #ffdf9f; stroke-width: 1.7; stroke-linejoin: round; fill: none; }
.la-plan-map rect { fill: #95c175; stroke: #755331; stroke-width: .35; }
.la-plan-map circle { fill: #6dad54; stroke: #529348; stroke-width: .22; }
.la-plan-map .pond { fill: #82d9ed; }
.la-plan-map .preview { fill: #fff1a6; stroke: ${action}; stroke-dasharray: 1 .5; }
.la-plan-map .pond.preview { fill: #88dbf8; }
.la-plan-map .new-path { stroke: #fff1a6; }
.la-plan-map .entrance { fill: ${action}; stroke: ${p.uiPanel}; stroke-width: .75; stroke-linejoin: round; paint-order: stroke; }
.la-plan-controls { display: grid; gap: 14px; }
.la-plan-controls p { margin: 0; }
.la-plan-controls [role=status] { font-weight: 700; }
.la-plan-choices { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; }
.la-plan-choices .la-btn { padding: 6px 12px; margin: 0; min-height: 48px; line-height: 1.25; }
.la-plan .la-btn[aria-pressed=true] { background: ${p.uiGood}; color: white; outline: 3px solid ${p.uiPanel}; }
.la-plan .la-btn:focus-visible { outline: 4px solid ${focus}; }
.la-plan-symbol, .la-plan .la-plan-pin { position: absolute; transform: translate(-50%, -50%); }
.la-plan-symbol { color: #493826; pointer-events: none; }
.la-btn[hidden] { display: none; }
.la-crates { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }
.la-crates > div { display: flex; gap: 9px; align-items: end; padding: 16px 10px 8px; background: #e5cb95;
  border-radius: 12px; border: 2px solid ${rim}; border-bottom-width: 9px; }
.la-crates span { height: 60px; width: 42px; border: 3px dashed #88663c; border-radius: 16px 16px 8px 8px; }
.la-crates .la-milk::before { content: ''; display: block; width: 22px; height: 9px; margin: -11px auto 0;
  background: #54769a; border-radius: 4px; }
.la-crates .la-milk.packed { background: linear-gradient(#fffefa 36%, #82bad2 37% 76%, #fffefa 77%); border: 3px solid #54769a; }
.la-crates .la-wool { height: 52px; width: 52px; border-radius: 50%; }
.la-crates .la-wool.packed { border: 3px solid #91664d; background:
  radial-gradient(ellipse at 60% 40%, transparent 35%, #fff9 38%, transparent 46%, #fff8 49%, transparent 56%),
  repeating-linear-gradient(40deg, #fffcef 0 6px, #d6be96 7px 9px); }
.la-plan .la-plan-pin { justify-content: center; gap: 2px; width: 48px; height: 48px; min-height: 48px; min-width: 0; padding: 0; border-radius: 50%; }
.la-plan .la-plan-pin { margin: 0; background: transparent; border: 0; box-shadow: none; }
.la-plan .la-plan-pin[aria-pressed=true] { background: transparent; outline: 0; }
.la-plan .la-plan-pin b { display: grid; place-items: center; background: ${p.uiPanel}; color: ${p.uiInk};
  box-shadow: 0 3px 0 #79553955; border: 2px solid ${rim}; border-radius: 50%; width: 34px; height: 34px; }
.la-plan .la-plan-pin[aria-pressed=true] b { background: ${p.uiGood}; color: white; border-color: white; }
.la-plan .la-plan-pin:focus-visible { outline: 4px solid ${focus}; }
.la-plan .la-plan-pin:hover { transform: translate(-50%, -50%); }
@media (max-width: 730px) {
  .la-plan .la-overlay__body { grid-template-columns: 1fr; gap: 0; }
  .la-plan-map { width: min(100%, 370px); justify-self: center; }
  .la-plan-controls { gap: 8px; margin-top: 8px; }
  .la-plan-choices { order: 1; }
  .la-plan-choices .la-btn { padding-inline: 9px; font-size: .95em; }
  .la-plan .la-overlay__header { margin-bottom: 8px; gap: 4px; }
  .la-plan .la-overlay__title { font-size: 1.08em; padding-inline: 8px; }
  .la-plan .la-overlay__panel { padding: 10px; }
  .la-plan .la-plan-pin b { width: 27px; height: 27px; }
  .la-plan { padding: 8px; }
  .la-plan-symbol .la-icon { width: 19px; height: 19px; }
}

.la-pet-picker { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.la-pet-picker select, .la-pet-picker input { font: inherit; max-width: 100%; min-height: 48px;
  border-radius: 14px; border: 2px solid ${p.woodLight}; padding: 4px 12px; background: #ffffff; color: ${p.uiInk}; }
.la-turns-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:4px 22px; padding-inline-start:24px; }
.la-turns-form { display:flex; align-items:end; flex-wrap:wrap; gap:8px; }
.la-turns-form input { width:5em; }
.la-pet-surface {
  position: relative; width: min(100%, 58svh, 500px); aspect-ratio: 3 / 2;
  margin-inline: auto; overflow: hidden; border-radius: 16px;
  touch-action: none; user-select: none; -webkit-user-select: none;
  background: radial-gradient(ellipse 24% 4% at 50% 94%, ${p.meadowDark}48, transparent),
    linear-gradient(165deg, ${p.uiPanel}, ${p.meadow}88);
}
.la-pet-animal { display: block; width: 100%; height: 100%; }
.la-pet-animal path { cursor: grab; }
.la-pet-touching .la-pet-animal path { cursor: none; }
.la-pet-hand { pointer-events: none; position: absolute; z-index: 1; width: clamp(32px, 10%, 48px);
  transform-origin: 30% 20%; transform: translate(-24%, -14%) rotate(-22deg);
  filter: drop-shadow(0 2px 2px rgb(40 35 20 / .25)); }
.la-pet-hand svg { width: 100%; display: block; }
.la-pet-heart { pointer-events: none; position: absolute; top: 9%; right: 12%; visibility: hidden;
  color: ${p.chickenComb}; fill: ${p.chickenComb}; }
.la-pet-heart path { fill: currentColor; }
.la-pet-happy .la-pet-heart { visibility: visible; }
.la-pet-status p { margin: 0; }

/* ——— Egg stall: the basket stays countable, never just a numeral ——— */
.la-stall-basket {
  display: flex; flex-wrap: wrap; justify-content: center; gap: ${gap}px;
  padding: 12px; border-radius: 16px;
  background: ${p.uiPanelEdge}22; border: 1px solid ${p.uiPanelEdge};
}

.la-stall-carton, .la-stall-loose {
  display: grid; grid-template-columns: repeat(3, 30px); align-content: center; gap: 2px;
}
.la-stall-carton {
  padding: 5px; border-radius: 12px; background: ${p.woodLight}77;
  border: 2px solid ${p.uiPanelEdge}; box-shadow: 0 3px 0 ${p.woodDark}66;
}
.la-stall-carton svg { background: ${p.woodDark}26; border-radius: 50%; }

.la-jobs-board .la-overlay__header { flex-wrap: wrap; gap: 6px 12px; }
.la-jobs-progress { font-size: .9em; font-variant-numeric: tabular-nums; }
.la-jobs-scroll { overflow-x: auto; padding-block: 3px; }
.la-jobs-table { width: 100%; table-layout: fixed; border-spacing: 0; text-align: center; }
.la-jobs-table th:first-child { width: 24%; }
.la-jobs-table thead th { font-weight: 650; font-size: .92em; padding: 5px 2px; }
.la-jobs-table th, .la-jobs-table td { border-bottom: 1px solid ${p.uiPanelEdge}; }
.la-jobs-table tbody th { text-align: left; font-size: .94em; line-height: 1.2; }
.la-jobs-table tbody th svg { display: block; margin-bottom: 3px; }
.la-jobs-pen { display: inline-block; }
.la-jobs-pen::first-letter { text-transform: uppercase; }
.la-jobs-table td { padding: 4px 2px; }
.la-job-start, .la-jobs-done, .la-jobs-empty { display: inline-grid; place-items: center;
  width: 100%; min-height: ${minTarget}px; border-radius: 9px; }
.la-job-start { border: 2px solid ${p.woodLight}; background: ${p.uiPanel}; color: ${focus}; cursor: pointer; box-shadow: 0 2px 0 ${rim}; }
.la-job-start:hover { background: color-mix(in srgb, ${p.straw} 22%, ${p.uiPanel}); }
.la-job-start:focus-visible { outline: 3px solid ${focus}; outline-offset: -4px; }
.la-jobs-done { background: ${p.meadow}44; color: ${p.uiInk}; }
.la-jobs-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.la-jobs-board .la-quiet-line:empty { display: none; }
@media (max-width: 500px) {
  .la-jobs-board { padding: 8px; }
  .la-jobs-board .la-overlay__panel { padding: 12px; }
  .la-jobs-board .la-overlay__exit { padding-inline: 4px; }
  .la-jobs-table { min-width: 274px; }
  .la-jobs-table th:first-child { width: 25%; }
  .la-jobs-table thead th { font-size: .83em; }
  .la-jobs-table tbody th { font-size: .86em; }
}

/* ——— Cards (profiles, chores, catalogue) ——— */
.la-card-grid { display: grid; grid-template-columns: repeat(2, minmax(220px, 1fr)); gap: ${gap * 2}px; }
@media (max-width: 640px) { .la-card-grid { grid-template-columns: 1fr; } }

/* ——— The fitting room (shop + wardrobe) ———
   Character fixed on the left, only the right column scrolls. The panel
   takes a fixed height so the split can own its own scrolling. */
.la-overlay__panel--fit { height: 92vh; display: flex; flex-direction: column; overflow: hidden; }
.la-overlay__panel--fit .la-overlay__body {
  flex: 1; min-height: 0; display: flex; flex-direction: column;
}
.la-fit { display: flex; gap: 16px; flex: 1; min-height: 0; }
.la-fit__left {
  flex: 0 0 auto; display: flex; flex-direction: column;
  align-items: center; gap: 8px;
}
.la-fit__right {
  flex: 1; min-width: 0; overflow-y: auto; padding: 2px 6px 2px 2px;
  display: flex; flex-direction: column; gap: 12px;
}
.la-fitlist { display: flex; flex-direction: column; gap: 8px; }
.la-fitrow {
  display: flex; align-items: center; gap: 12px; width: 100%;
  min-height: ${target}px; padding: 6px 12px; border-radius: 14px;
  background: color-mix(in srgb, ${p.straw} 14%, #ffffff);
  border: 2px solid color-mix(in srgb, ${p.straw} 70%, ${p.uiPanelEdge});
  font: inherit; color: ${p.uiInk}; text-align: left;
}
.la-shop-clothing { cursor: pointer; }
.la-shop-column {
  flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 8px;
}
.la-shop-column .la-fit__right { min-height: 0; padding-block: 6px; scroll-padding-block: 6px; }
.la-shop-sections {
  flex: none; width: 100%;
  min-height: 44px; padding: 6px 12px; border-radius: 12px;
  color: ${p.uiInk}; background: ${p.uiPanel}; border: 2px solid ${p.woodLight};
  font: inherit; font-weight: 700;
}
.la-shop-heading { margin: 4px 0 0; padding: 4px; color: ${p.uiInk}; }
.la-shop-mirror { display: grid; justify-items: center; gap: 6px; min-width: 0; }
.la-shop-mirror [hidden] { display: none; }
.la-fit__left { max-width: ${feel.preview.fitSizePx}px; overflow-y: auto; }
.la-fit__left .la-quiet-line { margin: 0; text-align: center; overflow-wrap: anywhere; }
.la-fit__right { scroll-padding-block-start: 58px; }
.la-fitrow .la-price-chip { align-self: flex-start; }
.la-fitrow .la-btn, .la-fit__left .la-btn { padding: 6px 10px; gap: 4px; margin: 0; font-size: .93em; }
.la-fitrow__actions .la-btn { justify-content: center; }
.la-fitrow__actions .la-btn svg { width: 20px; height: 20px; }
.la-fitrow--trying { background: color-mix(in srgb, ${p.straw} 32%, white); }
.la-fit__right .la-shop-pay:empty { display:none; }
.la-fit__right .la-fitrow { scroll-margin-top: 4px; }
.la-fitrow__name { overflow-wrap: anywhere; }
.la-fit__right { container-type: inline-size; }
@container (max-width: 455px) {
  .la-fitlist .la-fitrow { display:grid; grid-template-columns:auto minmax(0,1fr); gap: 6px 10px; padding: 9px; }
  .la-fitlist .la-fitrow__actions { grid-column:1/-1; justify-content: flex-start; }
  .la-fitlist .la-fitrow__actions:empty { display:none; }
  .la-fitlist .la-fitrow__actions .la-btn { flex: 1 1 auto; }
}
.la-fitrow--detail { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 12px; padding-block: 12px; }
.la-fitrow--detail .la-fitrow__actions { grid-column: 1 / -1; }
.la-fitrow--detail .la-price-chip { align-self: flex-start; }
.la-fitrow--detail small { font-weight: 500; }
.la-fitrow--trying { outline: 3px solid ${action}; outline-offset: 2px; }
.la-fitrow__thumb {
  flex: 0 0 auto; width: ${feel.preview.thumbPx}px; height: ${feel.preview.thumbPx}px;
  border-radius: 10px; background: ${p.uiPanel}; overflow: hidden;
  display: flex; align-items: center; justify-content: center;
}
.la-fitrow__thumb img { width: 100%; height: 100%; display: block; }
.la-fitrow__name { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; font-weight: 700; }
.la-fitrow__actions { flex: 0 1 auto; min-width: 0; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
/* Narrow/portrait: the split stacks; the character shrinks into a pinned
   strip and the list scrolls beneath — it never scrolls away anywhere. */
@media (max-width: 640px) {
  .la-fit { flex-direction: column; }
  .la-fit__left { flex-direction: row; justify-content: center; flex-wrap: wrap; max-width:100%; max-height: 34vh; }
  .la-fit__left .la-keeper-preview { order:-2; }
  .la-fit__left .la-row { order:1; justify-content:center; gap:6px; }
  .la-fit__left .la-quiet-line { font-size:.88em; }
  .la-shop-mirror { flex:1 1 110px; }
  .la-shop-mirror .la-price-chip { padding: 3px 6px; font-size:.85em; }
  .la-overlay__panel--fit { padding: 10px; }
  .la-overlay__panel--fit .la-overlay__header { margin-bottom: 8px; gap: 4px; }
  .la-overlay__panel--fit .la-overlay__header .la-btn { margin: 0; padding: 6px; }
  .la-fit { gap: 8px; }
  .la-fit__left .la-keeper-preview {
    width: ${feel.preview.fitSizeNarrowPx}px !important;
    height: ${feel.preview.fitSizeNarrowPx}px !important;
  }
  .la-fit__left .la-keeper-preview canvas { width: 100% !important; height: 100% !important; }
}
@media (max-width: 640px) {
  .la-fit__left .la-btn { font-size: .85em; min-height: 44px; padding: 5px 8px; }
  .la-shop-mirror { gap:4px; }
  .la-fit__left .la-quiet-line { line-height:1.22; }
  .la-fit__left .la-row .la-btn svg { display:none; }
  .la-fit__left .la-row { flex-basis:100%; }
}
@media (max-width: 365px), (max-width: 640px) and (max-height: 730px) {
  .la-fit__left .la-keeper-preview { width: 94px !important; height: 94px !important; }
  .la-fit__left { max-height: 38vh; }
  .la-fit__left .la-btn svg, .la-fitrow__actions .la-btn svg { display:none; }
  .la-fit__left .la-btn, .la-fitrow .la-btn { font-size: 14px; min-height:44px; padding: 4px 7px; }
  .la-fit__left .la-quiet-line { font-size: 14px; }
  .la-fitrow__actions { gap:4px; }
  .la-shop-mirror .la-price-chip { font-size: 14px; }
}
.la-card {
  display: flex; flex-direction: column; align-items: center; gap: 10px;
  min-width: 132px; min-height: ${target}px; padding: 16px;
  background: ${p.uiPanel}; border: 1px solid ${p.uiPanelEdge};
  border-radius: 16px; cursor: pointer; font: inherit; color: inherit;
}
.la-card--selected { border: 2px solid ${action}; }
.la-card--trying { outline: 3px solid ${action}; outline-offset: 2px; }
.la-card__done { color: ${p.uiInk}; }
.la-card__done .la-icon { color: ${p.uiGood}; }
/* The keeper stands on a little patch of the farm: sky, then meadow. */
.la-keeper-preview {
  border-radius: 16px; align-self: center; border: 2px solid ${p.woodLight};
  background: linear-gradient(180deg, ${p.skyHorizon} 0, ${p.sky} 62%, ${p.meadow} 62%, ${p.meadowDark} 100%);
}

/* ——— Settings rows ——— */
.la-setting-row {
  display: flex; align-items: center; justify-content: space-between;
  gap: 16px; min-height: ${target}px; padding: 4px 0;
}
.la-toggle {
  display: inline-flex; align-items: center; gap: 8px;
  min-height: ${minTarget}px; min-width: ${target + 20}px;
  padding: 8px 16px; border-radius: 999px; font: inherit; font-weight: 600;
  border: 2px solid ${p.uiPanelEdge}; background: ${p.uiPanel}; color: ${p.uiInk};
  cursor: pointer;
}
.la-toggle--on { border-color: ${p.uiGood}; background: color-mix(in srgb, ${p.uiGood} 12%, ${p.uiPanel}); }
.la-toggle--on .la-icon { color: ${p.uiGood}; }
.la-range { width: 180px; min-height: ${minTarget}px; accent-color: ${action}; }
.la-input {
  font: inherit; min-height: ${minTarget}px; padding: 8px 14px;
  border: 2px solid ${p.woodLight}; border-radius: 14px; background: #ffffff;
  color: ${p.uiInk}; width: 100%; max-width: 320px;
}
.la-segment { display: inline-flex; gap: ${gap}px; flex-wrap: wrap; }
/* Plain form controls wear the same paper and wooden edge as .la-input (N-76). */
.la-ui select, .la-overlay select, .la-turns-form input {
  font: inherit; min-height: ${minTarget}px; padding: 6px 12px; color: ${p.uiInk};
  border: 2px solid ${p.woodLight}; border-radius: 14px; background: #ffffff;
}
.la-ui select:focus-visible, .la-overlay select:focus-visible, .la-turns-form input:focus-visible {
  outline: 3px solid ${focus}; outline-offset: 2px;
}
.la-ui input[type="checkbox"], .la-overlay input[type="checkbox"] {
  width: 22px; height: 22px; margin: 0 10px 0 0; accent-color: ${action};
}
.la-ui summary, .la-overlay summary { cursor: pointer; font-weight: 700; padding: 0.65em 0; }
.la-ui fieldset, .la-overlay fieldset { border: 2px solid ${p.uiPanelEdge}; border-radius: 12px; }
.la-ui summary::marker, .la-overlay summary::marker { color: ${p.barnRoof}; }

/* ——— HUD (sparse, style guide §6) ——— */
.la-hud { position: absolute; inset: 0; z-index: 20; pointer-events: none; }
.la-hud[inert] { visibility: hidden; }
.la-hud > * { pointer-events: auto; }
.la-hud__chip {
  position: absolute; display: inline-flex; align-items: center; gap: 8px;
  min-height: ${minTarget}px; padding: 8px 14px;
  background: ${p.uiPanel}; border: 1px solid ${p.uiPanelEdge};
  border-radius: 999px; box-shadow: 0 4px 16px rgb(0 0 0 / 0.10);
  font-weight: 700;
}
.la-hud__wallet { top: 12px; left: 12px; }
/* The wallet chip is a real button when it opens the shop, so it has to look
   pressable and meet the target floor like every other control. */
.la-hud__wallet--open {
  min-height: ${target}px; padding: 8px 18px; cursor: pointer;
  font: inherit; font-weight: 700; color: ${p.uiInk};
  border: 2px solid ${p.woodLight};
}
.la-hud__centre {
  position: absolute; top: 12px; left: 50%; transform: translateX(-50%);
  display: flex; gap: 8px; align-items: stretch;
}
/* Chips are absolute by default; inside the centre cluster they flow. */
.la-hud__centre .la-hud__chip { position: static; white-space: nowrap; }
/* The today's-jobs button is a real button beside the phase chip, so it has
   to look pressable and meet the target floor like the wallet does. */
.la-hud__chores {
  min-height: ${target}px; padding: 8px 18px; cursor: pointer;
  font: inherit; font-weight: 700; color: ${p.uiInk};
  border: 2px solid ${p.woodLight};
}
/* Over the meadow the barn-roof ring alone is too faint (2.7:1), so a HUD
   control in focus stands on a paper halo and the ring sits on paper. */
.la-hud :focus-visible { outline: 3px solid ${focus}; outline-offset: 2px; box-shadow: 0 0 0 8px ${p.uiPanel}; }
.la-hud__stars { top: 12px; right: 12px; color: ${p.uiStar}; }
.la-hud .la-hud__arrange {
  position: absolute; top: calc(24px + ${minTarget}px); right: 12px;
  min-height: ${minTarget}px; padding: 6px 14px; gap: 6px;
}
.la-hud:has(.la-hud__arrange) .la-hud__fullscreen { top: calc(36px + ${minTarget * 2}px); }
@media (max-width: 680px) {
  .la-hud .la-hud__arrange {
    top: 12px; margin: 0; padding: 0; width: ${minTarget}px;
    min-width: ${minTarget}px; justify-content: center;
  }
  .la-hud__arrange .la-btn__label { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); }
  .la-hud:has(.la-hud__arrange) .la-hud__stars { right: calc(20px + ${minTarget}px); gap: 2px; padding: 5px 9px; }
  .la-hud:has(.la-hud__arrange) .la-hud__stars .la-icon { width: 16px; }
  .la-hud .la-hud__centre { max-width: calc(100% - 12px); }
  .la-hud .la-hud__centre .la-hud__chip { padding-inline: 9px; gap: 4px; font-size: .92em; }
}
@media (max-width: 370px) {
  .la-hud__centre .la-hud__phase .la-icon { display: none; }
  .la-hud .la-hud__centre .la-hud__chip { white-space: normal; }
  .la-hud .la-hud__wallet { padding-inline: 10px; gap: 4px; }
}
.la-hud__pause { position: absolute; bottom: 12px; right: 12px; }
/* Music and sounds buttons: one row with the Farm menu button, which keeps its
   corner (the row is anchored there and the pair grows to its left). */
.la-hud__corner { position: absolute; bottom: 12px; right: 12px; display: flex; align-items: center; gap: 4px; }
.la-hud__corner .la-hud__pause { position: static; }
.la-hud__navigation { display: flex; gap: 4px; }
.la-hud__sounds { display: flex; align-items: center; gap: 4px; }
.la-hud__sound {
  justify-content: center; width: ${target}px; height: ${target}px;
  padding: 0; border-radius: 50%;
}
.la-hud__hint { bottom: 12px; left: 50%; transform: translateX(-50%); font-weight: 600; }
.la-hud__offer { top: calc(24px + ${target}px); left: 12px; }
/* On tablet widths the centred hint runs into the music, sound and Farm menu
   row in the bottom-right corner (its "Got it" button ended up beneath the
   sound buttons), so it stands above that row, as it does on a phone. */
@media (min-width: 681px) and (max-width: 1180px) {
  .la-hud__hint { bottom: calc(24px + ${target}px); width: max-content; max-width: calc(100% - 24px); }
}
/* The extra overview control makes the corner wider even on desktop. */
.la-hud:has(.la-hud__navigation) .la-hud__hint { bottom: calc(32px + ${target}px); width: max-content; max-width: calc(100% - 24px); }
@media (min-width: 841px) {
  .la-hud:has(.la-hud__navigation):has(.la-hud__joystick:not([hidden])) .la-hud__hint { bottom: ${target * 2 + 32}px; }
}
@media (max-width: 680px) {
  .la-hud__centre { top: calc(24px + ${target}px); }
  .la-hud__offer { top: calc(36px + ${target * 2}px); left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100% - 24px); }
  .la-hud__hint { bottom: calc(24px + ${target}px); width: max-content; max-width: calc(100% - 24px); }
  /* The bottom row is too tight here (joystick bottom-left, hint chip above):
     the sound buttons stand as a vertical pair on the right edge instead, and
     the Farm menu button goes back to its own corner. */
  .la-hud__corner { display: contents; }
  .la-hud__corner .la-hud__pause { position: absolute; bottom: 12px; right: 12px; }
  .la-hud__sounds { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); flex-direction: column; gap: 8px; }
  .la-hud__sound { width: ${minTarget}px; height: ${minTarget}px; min-width: ${minTarget}px; min-height: ${minTarget}px; }
}
/* Countryside navigation needs a little more space at tablet widths too. */
@media (max-width: 840px) {
  .la-hud:has(.la-hud__navigation) .la-hud__corner { display: contents; }
  .la-hud:has(.la-hud__navigation) .la-hud__sounds { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); flex-direction: column; gap: 8px; }
  .la-hud:has(.la-hud__navigation) .la-hud__sound { width: ${minTarget}px; height: ${minTarget}px; min-width: ${minTarget}px; min-height: ${minTarget}px; }
  .la-hud__navigation { position: absolute; bottom: 12px; right: 12px; }
  .la-hud__navigation .la-hud__pause { position: static; }
  .la-hud__navigation .la-btn { padding: 6px 8px; margin: 0; justify-content: center; text-align: center; line-height: 1.15; }
  .la-hud__navigation .la-icon { display: none; }
  .la-hud:has(.la-hud__joystick:not([hidden])) .la-hud__navigation { max-width: calc(100% - ${target * 2 + 48}px); }
  .la-hud:has(.la-hud__navigation):has(.la-hud__sounds) .la-hud__hint { left: 12px; transform: none; max-width: calc(100% - ${minTarget + 40}px); }
}
@media (max-width: 840px) and (orientation: portrait) {
  .la-hud:has(.la-hud__navigation):has(.la-hud__joystick:not([hidden])) .la-hud__hint { bottom: ${target * 2 + 32}px; }
}
@media (max-width: 840px) and (orientation: landscape) {
  .la-hud:has(.la-hud__navigation):has(.la-hud__joystick:not([hidden])) .la-hud__hint { left: ${target * 2 + 32}px; transform: none; max-width: calc(100% - ${target * 2 + 32 + minTarget + 40}px); }
}
@media (max-width: 370px) {
  .la-hud:has(.la-hud__navigation) .la-hud__joystick { width: ${minTarget * 2}px; height: ${minTarget * 2}px; }
  .la-hud:has(.la-hud__navigation) .la-hud__joystick-knob { width: ${minTarget}px; height: ${minTarget}px; }
  .la-hud:has(.la-hud__joystick:not([hidden])) .la-hud__navigation { max-width: calc(100% - ${minTarget * 2 + 48}px); }
  .la-hud:has(.la-hud__navigation):has(.la-hud__joystick:not([hidden])) .la-hud__hint { bottom: ${minTarget * 2 + 32}px; }
}
.la-hud__fullscreen { top: 68px; right: 12px; }
.la-hud__interact {
  position: absolute; left: 0; top: 0;
  /* Sized by its own label, never by the room left to its right: a short label
     wraps on spaces only. HUD code places it inside the safe area. */
  width: max-content;
  max-width: calc(100% - 16px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px));
  white-space: normal; overflow-wrap: normal; word-break: normal; text-align: start;
  display: inline-flex; align-items: center; gap: 10px;
  min-height: ${target}px; padding: 12px 22px;
  background: ${action}; color: #ffffff; border: 2px solid ${action};
  border-radius: 999px; font: inherit; font-weight: 800; cursor: pointer;
  box-shadow: 0 4px 0 ${focus}, 0 8px 16px rgb(0 0 0 / 0.18);
}
.la-hud > .la-hud__safe {
  position: absolute; inset: 0; visibility: hidden; pointer-events: none;
  padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
}
.la-hud__joystick {
  position: absolute; bottom: 24px; left: 24px;
  width: ${target * 2}px; height: ${target * 2}px; border-radius: 50%;
  background: rgb(253 249 239 / 0.55); border: 2px solid ${p.uiPanelEdge};
  touch-action: none;
}
.la-hud__joystick-knob {
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: ${target}px; height: ${target}px; border-radius: 50%;
  background: ${p.uiPanel}; border: 2px solid ${p.woodDark};
}

/* ——— HUD during an in-world chore ———
   The chore room fills the screen and owns both bars: its prompt sits where
   the wallet/phase/stars are, and its hint and undo sit where the objective
   chip and pause are. Every HUD control therefore stands down for the
   duration — the chore's own "Come back later" (top-left, alone) is the way
   out, so there is exactly ONE thing to press in each corner. */
.la-hud--chore .la-hud__arrange,
.la-hud--chore .la-hud__wallet,
.la-hud--chore .la-hud__centre,
.la-hud--chore .la-hud__stars,
.la-hud--chore .la-hud__hint,
.la-hud--chore .la-hud__offer,
.la-hud--chore .la-hud__pause,
.la-hud--chore .la-hud__navigation,
.la-hud--chore .la-hud__sounds,
.la-hud--chore .la-hud__fullscreen,
.la-hud--chore .la-hud__interact,
.la-hud--chore .la-hud__joystick { display: none; }

/* ——— HUD during a farm-scene task (physical mucking) ———
   The world IS the working surface, so the contextual button and the
   joystick stay — they are how the child scoops — while every chip stands
   down for the task's own chrome (prompt bar, keypad, finish). */
.la-hud--farm .la-hud__arrange,
.la-hud--farm .la-hud__wallet,
.la-hud--farm .la-hud__centre,
.la-hud--farm .la-hud__stars,
.la-hud--farm .la-hud__hint,
.la-hud--farm .la-hud__offer,
.la-hud--farm .la-hud__pause,
.la-hud--farm .la-hud__navigation,
.la-hud--farm .la-hud__sounds,
.la-hud--farm .la-hud__fullscreen { display: none; }

.la-sweep { position: absolute; inset: 0; z-index: 40; }
.la-sweep > .la-btn { position: absolute; left: 12px; top: 12px; }
.la-sweep-guide { position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%);
  background: ${p.uiPanel}; padding: 7px 14px; border-radius: 14px; width: max-content;
  max-width: calc(100% - 24px); text-align: center; pointer-events: none; }
.la-sweep-area { position: absolute; inset: 0; touch-action: none; user-select: none; cursor: grab; }
.la-sweep-area:active { cursor: grabbing; }
.la-sweep-target { position: absolute; transform: translate(-50%,-50%); width: 48px; height: 48px;
  border-radius: 50%; border: 0; background: transparent; cursor: inherit; }
.la-sweep-target:focus-visible, .la-sweep-target[aria-pressed="true"] { outline: 3px solid ${focus}; }
/* Over the meadow the ring stands on the same paper halo as the HUD's. */
.la-sweep-target:focus-visible, .la-petworld__bar .la-btn:focus-visible { outline-offset: 2px; box-shadow: 0 0 0 8px ${p.uiPanel}; }
.la-sweep-target:disabled { visibility: hidden; }
/* ——— Petting in the farm view (N-52): small HUD buttons, the farm stays the picture ——— */
.la-petworld.la-overlay { background: transparent; padding: 0; flex-direction: column; align-items: stretch; justify-content: flex-start; }
.la-petworld:focus { outline: none; }
.la-petworld__top { align-self: center; display: flex; flex-direction: column; align-items: center; gap: 4px;
  margin: 8px 8px 0; max-width: calc(100% - 16px); }
.la-petworld__title { margin: 0; font-size: 1.05rem; background: ${p.uiPanel}; padding: 2px 12px; border-radius: 12px; }
.la-petworld__status { background: ${p.uiPanel}; padding: 3px 12px; border-radius: 10px; text-align: center; }
.la-petworld__status:empty { display: none; }
.la-petworld__status p { margin: 0; }
.la-petworld__area { flex: 1; min-height: 96px; touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab; }
.la-petworld__area:active { cursor: grabbing; }
.la-petworld__card { align-self: center; width: auto; max-width: min(460px, calc(100% - 16px)); margin: 0 8px 8px; padding: 12px; }
.la-petworld__card[hidden] { display: none; }
.la-petworld__card form { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 8px; }
.la-petworld__card form p { flex-basis: 100%; margin: 0; }
.la-petworld__bar { align-self: center; display: flex; flex-wrap: wrap; justify-content: center; gap: 8px;
  margin: 0 8px 10px; max-width: calc(100% - 16px); }
.la-petworld__bar .la-btn { min-height: 48px; padding: 5px 14px; margin: 0; box-shadow: 0 2px 8px rgb(0 0 0 / 0.12); }
.la-petworld__bar .la-btn--secondary { background: ${p.uiPanel}; }
.la-petworld__naming:empty { display: none; }

.la-home-row { border-bottom: 1px solid ${p.uiPanelEdge}; padding: 4px 0 12px; }
.la-home-row:last-child { border: 0; }
.la-home-row h3, .la-home-row p { display: flex; margin: 3px 0; }

/* ——— Coin tray ——— */
.la-cointray { display: flex; flex-direction: column; gap: 14px; }
.la-cointray__bank, .la-cointray__tray {
  display: flex; flex-wrap: wrap; gap: ${gap}px; align-items: center;
  min-height: ${target + 16}px; padding: 8px; border-radius: 12px;
}
.la-cointray__tray { background: rgb(217 164 65 / 0.12); border: 2px dashed ${p.uiPanelEdge}; }
.la-coin {
  position: relative;
  display: inline-flex; align-items: center; justify-content: center;
  width: ${target}px; height: ${target}px; border-radius: 50%;
  background: ${p.uiCoin}; color: ${p.uiInk}; border: 2px solid ${p.woodDark};
  font: inherit; font-weight: 700; cursor: pointer;
}
/* Hit-target extender: even when the visual disc is smaller than the floor,
   the button keeps a >= ${minTarget}px pressable area. */
.la-coin::after {
  content: ''; position: absolute; left: 50%; top: 50%;
  width: max(100%, ${minTarget}px); height: max(100%, ${minTarget}px);
  transform: translate(-50%, -50%); border-radius: inherit;
}
/* Denomination bands (set by coinTray.ts) — size/tone read like the money
   does: coppers small, silvers mid, golds large, £5+ as paper notes. Money-
   material tones are deliberately literal (the palette has no metals). */
.la-coin--copper { width: 44px; height: 44px; background: #a4602f; border-color: #7c4623; color: #ffffff; }
.la-coin--silver { width: 52px; height: 52px; background: #c9ccd1; border-color: #969ca6; }
.la-coin--gold { width: 60px; height: 60px; }
.la-coin--ring { box-shadow: inset 0 0 0 5px #c9ccd1; }
.la-coin--note {
  width: 76px; height: 46px; border-radius: 8px;
  background: #8fbcb5; border-color: #6f9c95;
}
.la-coin--note-warm { background: #d9a06b; border-color: #b47f4e; }
.la-coin--counted { background: ${p.uiGood}; color: #ffffff; }
.la-coin--ghost { position: fixed; z-index: 60; pointer-events: none; opacity: 0.85; }
.la-cointray__total { font-size: 1.6em; font-weight: 700; }

/* ——— Misc ——— */
.la-caption-layer {
  position: absolute; bottom: 84px; left: 50%; transform: translateX(-50%);
  z-index: 50; display: flex; flex-direction: column; gap: 8px; align-items: center;
  pointer-events: none;
}
/* The till receipt can land beside the lower edge of the rack. Keep
   the coin sound above the fitting room, clear of Undo and Wear this. */
:root:has(.la-shop-pay) .la-caption-layer { top: 1px; bottom: auto; gap: 2px; width: 100%; flex-flow: row wrap; justify-content: center; }
:root:has(.la-shop-pay) .la-caption-chip { padding: 1px 6px; font-size: 14px; }
/* In a job the captions sit in the bottom bar's empty middle, clear of the
   pieces and of every button. A phone's bar has no middle, so there they
   shrink into the gap above it. */
:root:has(.mg-shell) .la-caption-layer { bottom: 22px; max-width: calc(100vw - 520px); }
@media (max-width: 800px) {
  :root:has(.mg-shell) .la-caption-layer { bottom: 70px; max-width: calc(100vw - 32px); }
  :root:has(.mg-shell) .la-caption-chip { padding: 1px 10px; font-size: 0.8em; }
}
.la-caption-chip {
  background: ${p.uiPanel}; border: 1px solid ${p.uiPanelEdge}; color: ${p.uiInk};
  border-radius: 999px; padding: 8px 16px; box-shadow: 0 4px 16px rgb(0 0 0 / 0.10);
  display: inline-flex; align-items: center; gap: 8px;
}
.la-maths-map summary { cursor:pointer; padding:.65em 0; font-weight:700; }
.la-maths-map .la-map-controls { display:flex; flex-wrap:wrap; gap:.75em 1.25em; }
.la-map-select { display:grid; gap:.2em; font-weight:600; }
.la-map-select select { min-height:48px; padding:0 .6em; font:inherit; }
.la-map-areas { margin:0; }
.la-map-areas dt { font-weight:700; }
.la-map-areas dd { margin:0 0 .65em; }
.la-maths-map table { width:100%; table-layout:fixed; border-collapse:collapse; }
.la-maths-map caption { text-align:left; font-size:1.15em; font-weight:700; padding:.5em 0; }
.la-maths-map th, .la-maths-map td { padding:.5em; text-align:left; vertical-align:top; border-bottom:1px solid currentColor; }
.la-maths-map td small { display:block; line-height:1.4; }
.la-quiet-line { opacity: 0.85; }
.la-numeral { font-size: 28px; font-weight: 700; }
.la-price-chip {
  display: inline-flex; align-items: center; gap: 6px; font-weight: 700;
  background: rgb(217 164 65 / 0.18); border-radius: 999px; padding: 4px 12px;
}
.la-avatar { border-radius: 50%; flex: 0 0 auto; }
.la-screen {
  position: absolute; inset: 0; z-index: 30; overflow-y: auto;
  display: flex; flex-direction: column; align-items: center; gap: 20px;
  padding: 32px 16px; background: ${p.skyHorizon};
}
.la-row { display: flex; flex-wrap: wrap; gap: ${gap * 2}px; align-items: center; }
.la-stack > * + * { margin-top: 14px; }

.la-lobby-hero { max-width: 340px; margin: 0 auto; }
.la-lobby-hero svg { width: 100%; height: auto; display: block; border-radius: 16px; }

/* Segmented options: the pressed choice wears the barn-red edge (style guide §2). */
.btn[aria-pressed="true"], .la-segment [aria-pressed="true"] {
  border-color: var(--la-uiDoorAction);
  border-width: 2px;
  background: color-mix(in srgb, var(--la-uiDoorAction) 10%, var(--la-uiPanel));
  box-shadow: inset 0 0 0 1px var(--la-uiDoorAction);
  font-weight: 800;
}

/* Form fields: label always stacked above its input, consistent rhythm. */
.la-field { display: flex; flex-direction: column; gap: 6px; margin-block: 14px; }
.la-field .icon-label { align-self: flex-start; padding-left: 0; }
.la-field input {
  font: inherit; padding: 12px 14px; border-radius: 14px;
  border: 2px solid var(--la-woodLight); background: #fff; color: var(--la-uiInk);
  min-height: var(--la-target-min);
}
.la-stack { display: block; }
.la-stack h1, .la-stack p { display: block; text-align: center; }
.la-stack h1 .icon-label, .la-stack p .icon-label { justify-content: center; }
.la-pinpad { display: grid; grid-template-columns: repeat(3, ${target + 8}px); gap: ${gap}px; justify-content: center; }
/* The digits are round keys, like a phone's; Clear stays a word. */
.la-pinpad .la-btn { margin: 0; }
.la-pinpad .la-btn--secondary {
  justify-content: center; width: ${target + 8}px; height: ${target + 8}px; padding: 0;
  border-radius: 50%; font-size: 1.3em; font-weight: 700;
}
.la-pindots {
  display: flex; justify-content: center; gap: 10px; font-size: 1.8em; min-height: 1.6em;
  letter-spacing: 6px; margin-inline: auto; width: min(100%, 220px);
  border-bottom: 2px dashed ${p.woodLight};
}
.la-overlay__body > .la-panel:has(.la-pinpad) { background: transparent; border: 0; box-shadow: none; padding: 0; margin-inline: auto; }
.la-motion-sample {
  width: 20px; height: 20px; border-radius: 50%; background: ${action};
  animation: la-bob 1.6s ease-in-out infinite;
}

/* ——— The grown-ups' area (N-76): the same paper and wood, quieter. No
   name board, no chunky shadows; panels share one width and text reads left. */
.la-grownups {
  gap: 16px; padding: 24px 16px 40px;
  background: linear-gradient(180deg, color-mix(in srgb, ${p.woodLight} 26%, ${p.uiPanel}) 0,
    color-mix(in srgb, ${p.meadow} 14%, ${p.uiPanel}) 100%);
}
.la-grownups > * { width: 100%; max-width: 720px; flex: 0 0 auto; }
.la-grownups > header {
  justify-content: space-between; gap: 8px 16px; padding: 8px 10px 8px 18px; border-radius: 16px;
  background: ${p.woodLight};
  box-shadow: inset 0 -3px 0 ${rim}, 0 4px 0 ${p.woodDark}, 0 10px 20px rgb(0 0 0 / 0.10);
}
.la-grownups > header h2 { font-size: 1.3em; }
.la-grownups > header h2:first-child { margin-right: auto; }
@media (max-width: 419px) {
  .la-grownups > header { padding-inline: 10px; gap: 8px; }
  .la-grownups > header h2:first-child { width: 100%; }
  .la-grownups > header .la-btn { padding-inline: 10px; margin: 0; }
}
.la-grownups .la-sections:not([hidden]) {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(185px, 100%), 1fr));
  padding: 8px; border-radius: 14px; background: ${p.uiPanel}; gap: 4px;
}
.la-grownups .la-sections button { justify-content: flex-start; min-height: 48px; font-size: .96em; }
@media (min-width: 720px) and (min-height: 640px) {
  .la-grownups { scroll-padding-block-start: 8em; }
  .la-grownups > header { position: sticky; top: 0; z-index: 4; }
}
.la-grownups .la-setting-row { flex-wrap: wrap; gap: 8px 16px; }
.la-grownups .la-setting-row > .la-input { flex: 1 1 8em; min-width: 0; }
.la-grownups .la-setting-row > .la-btn { flex: 0 0 auto; }
.la-grownups .la-btn { max-width: calc(100% - 8px); overflow-wrap: anywhere; }
.la-grownups > header .la-btn { background: ${p.uiPanel}; border-color: ${p.uiPanelEdge}; }
.la-grownups .la-panel {
  max-width: 720px; padding: 20px 22px; border-radius: 14px;
  box-shadow: 0 2px 0 ${p.uiPanelEdge}, 0 6px 16px rgb(0 0 0 / 0.06);
}
.la-grownups .la-stack h1, .la-grownups .la-stack p { text-align: left; }
.la-grownups .la-stack h1 .icon-label, .la-grownups .la-stack p .icon-label { justify-content: flex-start; }
.la-grownups h3 .la-icon, .la-overlay--grownup h3 .la-icon { color: ${p.barnRoof}; }
.la-grownups .la-btn, .la-overlay--grownup .la-btn:not(.la-btn--primary) { box-shadow: none; }
.la-overlay--grownup .la-overlay__title {
  background: none; color: ${p.uiInk}; box-shadow: none; text-shadow: none; padding: 0;
}
.la-overlay--grownup .la-overlay__title .la-icon { color: ${p.barnRoof}; }
.la-ui a, .la-overlay a { color: ${focus}; text-underline-offset: 3px; }

/* ——— Guide bubble (Pip) — anchored over the world, one line at a time ——— */
.la-guide-bubble {
  position: absolute;
  top: 0;
  left: 0;
  box-sizing: border-box;
  width: min(22rem, calc(100vw - 16px));
  max-height: calc(100dvh - 16px);
  overflow-y: auto;
  transform: translate(
    clamp(8px, calc(var(--guide-x, 50vw) - 50%), calc(100vw - 100% - 8px)),
    clamp(8px, calc(var(--guide-y, 100dvh) - 100%), calc(100dvh - 100% - 8px))
  );
  z-index: 25;
  background: ${p.uiPanel};
  border: 3px solid ${p.woodLight};
  border-radius: 18px;
  box-shadow: 0 4px 0 ${rim}, 0 10px 24px rgb(0 0 0 / 0.16);
  padding: 12px 14px;
}
.la-guide-bubble[hidden], .la-guide-bubble[inert] { display: none; }
.la-guide-bubble__controls { margin-top: 8px; }
.la-reduced-motion .la-motion-sample, .la-motion-sample--still { animation: none; }
@keyframes la-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }
@media (prefers-reduced-motion: reduce) {
  .la-btn, .la-motion-sample { transition: none; animation: none; }
}
`;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  document.head.appendChild(style);
}
