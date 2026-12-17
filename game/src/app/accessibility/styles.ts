/**
 * Global stylesheet — injected once by the shell at boot. Single source of
 * the DOM base classes every UI module uses (shared class names):
 *
 *   .panel .btn .btn-primary .btn-quiet .card .chip .tray .icon-label
 *   .focusable .overlay .caption-chip
 *
 * Root-level accessibility classes (toggled by PreferencesStore):
 *   .easier-reading .high-contrast .reduced-motion
 *
 * All colour comes from `feel.palette` as CSS custom properties (--la-*);
 * target sizes come from the tuning floors. No literals that exist in tuning.
 */

import { feel, floors, learning } from '@tuning/index'

const STYLE_ID = 'la-global-styles'

function paletteVars(): string {
  return Object.entries(feel.palette)
    .map(([name, value]) => `  --la-${name}: ${value};`)
    .join('\n')
}

export function globalCss(): string {
  const p = feel.palette
  const a = learning.accessibility
  return `
[hidden] { display: none !important; }

/* App layout: the world fills the viewport; UI layers float above it. */
html, body, #app { height: 100%; margin: 0; overflow: hidden; }
.app-root, .screen-host { height: 100%; }
.screen-host { background: linear-gradient(var(--la-skyHorizon, #e8f6fb), var(--la-sky, #bfe3f2)); }
.screen-host { display: flex; flex-direction: column; overflow-y: auto; }
.play-view { position: relative; flex: 1; height: 100%; overflow: hidden; }
.world-host { position: absolute; inset: 0; }
.world-host canvas { display: block; width: 100%; height: 100%; }
.ui-layer { position: absolute; inset: 0; pointer-events: none; }
.ui-layer > * { pointer-events: auto; }

:root {
${paletteVars()}
  --la-target-min: ${floors.minTargetPx}px;
  --la-target-default: ${a.defaultTargetPx}px;
  --la-target-gap: ${a.targetSpacingPx}px;
  --la-transition-ms: ${feel.animation.uiTransitionMs}ms;
  font-size: ${a.textBasePx}px;
}

/* ---- Base typography (style guide §2: ordinary legible sans, 18px, 1.5) */
body {
  margin: 0;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif;
  font-size: 1rem;
  line-height: 1.5;
  color: var(--la-uiInk);
  text-align: left;
}
h1, h2, h3 {
  font-family: inherit;
  font-weight: 700;
  line-height: 1.3;
  margin: 0 0 0.5em;
}
h1 { font-size: 1.6rem; }
h2 { font-size: 1.45rem; }
h3 { font-size: 1.3rem; }

/* Numerals in maths moments: large and high-contrast (style guide §2). */
.maths-figure {
  font-size: 1.6rem;
  font-weight: 700;
  color: var(--la-uiInk);
  font-variant-numeric: tabular-nums;
}

/* ---- Focus (visible everywhere; barn-roof ring, N-76) */
:focus-visible,
.focusable:focus-visible {
  outline: 3px solid var(--la-uiDoorFocus);
  outline-offset: 2px;
  border-radius: 8px;
}

/* ---- Panels & cards (warm paper, radius 16, soft shadow) */
.panel {
  background: var(--la-uiPanel);
  border: 1px solid var(--la-uiPanelEdge);
  border-radius: 16px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.10);
  padding: 1rem 1.25rem;
  max-width: 720px;
  box-sizing: border-box;
}
.card {
  background: var(--la-uiPanel);
  border: 1px solid var(--la-uiPanelEdge);
  border-radius: 16px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.10);
  padding: 0.75rem 1rem;
  box-sizing: border-box;
}

/* ---- Buttons (min 48px floor, 64px default, icon + label, radius 12) */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-width: var(--la-target-min);
  min-height: var(--la-target-default);
  padding: 0.5rem 1.25rem;
  margin: calc(var(--la-target-gap) / 2);
  border-radius: 12px;
  border: 1px solid var(--la-uiPanelEdge);
  background: var(--la-uiPanel);
  color: var(--la-uiInk);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  touch-action: manipulation;
  transition: background-color var(--la-transition-ms), transform var(--la-transition-ms);
}
.btn:active { transform: scale(0.98); }
.btn-primary {
  background: var(--la-uiDoorAction);
  border-color: var(--la-uiDoorFocus);
  color: #ffffff;
}
.btn-primary:hover { background: var(--la-uiDoorFocus); }
.btn-quiet {
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}
.btn:disabled {
  opacity: 0.55;
  cursor: default;
}

/* ---- Chips (wallet, day phase, captions, quiet notices) */
.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: var(--la-target-min);
  padding: 0.25rem 0.85rem;
  border-radius: 999px;
  background: var(--la-uiPanel);
  border: 1px solid var(--la-uiPanelEdge);
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.10);
  font-size: 0.95rem;
}
.caption-chip {
  position: fixed;
  bottom: 1rem;
  left: 50%;
  transform: translateX(-50%);
  max-width: min(90vw, 40rem);
  z-index: 60;
}

/* ---- Minigame tray (flat, uncluttered; pieces ≥64px handled per-minigame) */
.tray {
  background: var(--la-uiPanel);
  border: 1px solid var(--la-uiPanelEdge);
  border-radius: 16px;
  padding: 1rem;
  box-sizing: border-box;
  width: 100%;
}

/* ---- Overlay scrim (minigames/settlement/shop over the dimmed world) */
.overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgb(47 58 52 / 0.35);
  z-index: 50;
  box-sizing: border-box;
}

/* ---- Chrome host (in-world chores). No scrim and no pointer capture: the
   farm stays visible and playable, and only the controls themselves take
   input. Children re-enable pointer events via .mg-shell--chrome. */
.minigame-host.chrome {
  position: fixed;
  inset: 0;
  padding: 1rem;
  z-index: 50;
  background: none;
  pointer-events: none;
  box-sizing: border-box;
}

/* ---- IconLabel (icon + text, never icon-only) */
.icon-label {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: var(--la-target-min);
  min-width: var(--la-target-min);
  padding: 0.25rem 0.5rem;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  touch-action: manipulation;
}
.icon-label .la-icon { flex: none; }
.icon-label-text { display: inline-block; }

/* Feedback tones: confirmation green, gentle amber — never red (style §2). */
.tone-good { color: var(--la-uiGood); }
.tone-gentle { color: var(--la-uiGentle); }

/* ---- Easier reading (brief D6: WCAG 1.4.12 spacing set) */
.easier-reading body,
.easier-reading .panel,
.easier-reading .card,
.easier-reading .tray,
.easier-reading .btn,
.easier-reading .chip {
  line-height: ${a.easierReadingLineHeight};
  letter-spacing: ${a.easierReadingLetterSpacingEm}em;
  word-spacing: ${a.easierReadingWordSpacingEm}em;
}
.easier-reading p { margin-block: 1.5em; }

/* ---- High contrast */
.high-contrast body { color: #000000; }
.high-contrast .panel,
.high-contrast .card,
.high-contrast .tray,
.high-contrast .chip {
  background: #ffffff;
  border-color: #000000;
  color: #000000;
}
.high-contrast .btn {
  background: #ffffff;
  border: 2px solid #000000;
  color: #000000;
}
.high-contrast .btn-primary {
  background: ${p.uiDoorFocus};
  border-color: #000000;
  color: #ffffff;
}
.high-contrast :focus-visible {
  outline-color: #000000;
}

/* ---- Reduced motion (brief D10: meaning kept, animation dropped) */
.reduced-motion *,
.reduced-motion *::before,
.reduced-motion *::after {
  transition-duration: ${feel.animation.reducedMotionTransitionMs}ms !important;
  animation-duration: 0.001s !important;
  animation-iteration-count: 1 !important;
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    transition-duration: ${feel.animation.reducedMotionTransitionMs}ms !important;
  }
}
`
}

/** Idempotent injection — the shell calls this once at boot. */
export function injectGlobalStyles(doc: Document = document): void {
  if (doc.getElementById(STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = STYLE_ID
  style.textContent = globalCss()
  doc.head.appendChild(style)
}
