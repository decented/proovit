import type { AccessibilityPreferences } from '@core/types'

export function motionAllowed(prefs: AccessibilityPreferences) {
  return !prefs.reducedMotion && !prefs.lowStressMode && prefs.visualQuality !== 'simple' &&
    !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

export const mapStyle = /* css */ `
.sb-valley {
  width: 100%; aspect-ratio: 960 / 432; position: relative; border-radius: 22px;
  background: #101b43; overflow: hidden; isolation: isolate; container-type: inline-size;
}
.sb-valley > svg { display: block; position: absolute; inset: 0; }
.sb-valley .sb-spot {
  display: flex; align-items: flex-end; justify-content: end; transform: translate(-50%, -50%);
  position: absolute; width: 16%; height: 32%; min-width: 48px; min-height: 48px;
  border: 0; padding: 0; border-radius: 50%; background: transparent; color: #163456;
  font: inherit; cursor: pointer; touch-action: manipulation;
}
.sb-valley .sb-spot > svg {
  box-sizing: content-box; padding: 2px; border: 2px solid #162445; border-radius: 50%;
  background: #acffef; box-shadow: 0 2px 0 #112240;
}
.sb-valley .sb-label {
  position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%);
  background: #10274c; color: white; padding: 3px 12px; border-radius: 10px;
  font-weight: bold; white-space: nowrap; display: none;
}
.sb-valley .sb-spot:hover, .sb-valley .sb-spot:focus-visible {
  z-index: 1; outline: 3px solid #fff6a9; box-shadow: 0 0 0 6px #182857; outline-offset: 0;
}
.sb-valley .sb-spot:is(:hover, :focus-visible) > svg { background: #fff6a9; }
@container (min-width: 540px) {
  .sb-valley .sb-spot:is(:hover, :focus-visible) .sb-label { display: block; }
}
@container (max-width: 460px) {
  .sb-valley .sb-spot > svg { width: 14px; height: 14px; padding: 1px; }
}
`

export const benchStyle = /* css */ `
.sb-console {
  --sb-light: #8af8db; --sb-ink: #112847; --sb-deep: #0c1d36; --sb-brim: #6f9eca;
  display: grid; gap: 10px; background: linear-gradient(135deg, #204573, #132743);
  border: 2px solid #132542; border-radius: 22px; color: #fff; padding: 10px;
  box-shadow: inset 0 2px #719cc9; font-size: 1rem; line-height: 1.25;
  font-variant-numeric: tabular-nums; user-select: none; -webkit-user-select: none;
  width: 100%; container-type: inline-size; text-align: center;
}
.sb-console, .sb-console * { box-sizing: border-box; min-width: 0; }
.sb-console button {
  border-radius: 14px; min-height: 48px; min-width: 48px; margin: 0;
  font: inherit; font-weight: 700; cursor: pointer; touch-action: manipulation;
  display: flex; align-items: center; justify-content: center; gap: 6px;
  padding: 6px 9px; box-shadow: 0 3px #08172c; overflow-wrap: anywhere;
}
.sb-console .la-icon { flex: none; }
.sb-console button[aria-disabled=true] { cursor: default; box-shadow: none; }
.sb-console button[aria-disabled=false]:hover, .sb-console button:not([aria-disabled]):hover {
  border-color: #fff5bf; box-shadow: 0 2px #08172c, 0 0 0 2px #f5b13a;
}
.sb-console button:not([aria-disabled=true]):active { transform: translateY(2px); }
.sb-console button:focus-visible {
  outline: 3px solid #fff78a; outline-offset: 2px; z-index: 1;
  box-shadow: 0 0 0 3px var(--sb-deep);
}
.sb-console .sb-head {
  display: flex; align-items: center; justify-content: space-evenly;
  flex-wrap: wrap; gap: 5px 12px; border-radius: 14px; padding: 5px 10px;
  border: 1px solid #729fce; overflow: hidden;
  background:
    radial-gradient(ellipse at 19% 124%, #a064a7, transparent 49%),
    radial-gradient(1px 1px at 14px 32px, #fff 95%, transparent) 0 0 / 59px 53px,
    radial-gradient(1.4px 1.4px at 6px 8px, #abceff 90%, transparent) 0 0 / 107px 64px,
    linear-gradient(100deg, #243879, #0e1a3e);
}
.sb-console .sb-machine { width: 132px; flex: 0 1 132px; }
.sb-console .sb-machine svg { width: 100%; height: auto; display: block; }
.sb-console .sb-machine * { transition-property: none; }
.sb-console .sb-tank { transform: scaleY(var(--sb-level, 0)); }
.sb-console .sb-sprouts { transform: scaleY(calc(.8 * var(--sb-level, 0))); }
.sb-console :is(.sb-light-panel,.sb-load-line) { transform: scaleX(var(--sb-level, 0)); }
.sb-console .sb-supply { stroke-dashoffset: calc(100 - 100 * var(--sb-level, 0)); }
.sb-console .sb-meter {
  display: grid; grid-template-columns: auto auto; align-items: center;
  font-weight: 700; gap: 6px 12px; overflow-wrap: anywhere; text-shadow: 0 2px var(--sb-deep);
}
.sb-console .sb-number {
  color: var(--sb-light); background: var(--sb-deep); border-radius: 10px;
  border: 1px solid var(--sb-brim); font-size: 1.65rem; line-height: 1.25;
  min-width: 2.1em; padding: 4px 9px; box-shadow: inset 0 3px #061221;
}
.sb-console .sb-work { display: grid; gap: 8px; }
.sb-console .sb-help, .sb-console .sb-count { font-size: 1rem; line-height: 1.35; margin: 0; color: #fff; }
.sb-console .sb-count { font-weight: bold; }
.sb-console .sb-tray, .sb-console .sb-actions {
  display: flex; flex-wrap: wrap; justify-content: center; gap: 8px;
}
.sb-console .sb-actions:empty { display: none; }
.sb-console .sb-action { background: #d8efff; border: 2px solid white; color: var(--sb-ink); flex: 1 1 auto; }
.sb-console .sb-action[aria-disabled=true] { background: #193552; color: #bbd0e8; border-color: #749abc; }
.sb-console .sb-undo { background: var(--sb-deep); color: white; border-color: #91b3d5; }
.sb-console .sb-commit { background: var(--sb-light); border-color: #dbfff5; }
.sb-console .sb-slot {
  padding: 3px; width: 48px; height: 48px; border-radius: 10px; position: relative;
  background: var(--sb-deep); border: 2px solid var(--sb-brim);
}
.sb-console .sb-slot svg { height: 100%; width: 100%; display: block; }
.sb-console .sb-slot.sb-empty { border-style: dashed; border-color: #b3d4f8; }
.sb-console .sb-slot.sb-empty svg { visibility: hidden; }
.sb-console .sb-slot.sb-lit { background: #286863; border-color: var(--sb-light); }
.sb-console .sb-slot.sb-lit::after {
  content: ""; position: absolute; right: 2px; bottom: 2px; width: 11px; height: 6px;
  border: solid var(--sb-light); border-width: 0 0 4px 4px; transform: rotate(-45deg);
  filter: drop-shadow(0 1px 1px var(--sb-deep));
}
.sb-console .sb-loader { gap: 4px; padding: 4px; border-bottom: 4px solid #ffbb71; }
.sb-console .sb-loader .sb-slot { width: 34px; height: 34px; padding: 0; border-radius: 7px; }
.sb-console .sb-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 119px), 1fr)); gap: 8px;
}
.sb-console .sb-bank, .sb-console .sb-valve {
  padding: 6px; border: 2px solid var(--sb-brim); color: white; background: var(--sb-deep);
  position: relative; min-height: 62px;
}
.sb-console .sb-letter { line-height: 1; min-width: 0.8em; }
.sb-console .sb-bank > svg {
  display: none; position: absolute; bottom: 0; right: 0; color: var(--sb-ink);
  background: var(--sb-light); border-radius: 50%;
}
.sb-console .sb-bank[aria-pressed=true] { border-color: var(--sb-light); }
.sb-console .sb-bank[aria-pressed=true] > svg { display: block; }
.sb-console .sb-tiles { display: grid; width: 100%; justify-content: center; gap: 3px; }
.sb-console .sb-panel {
  border: 1px solid #96b9ff; height: 19px; border-radius: 2px;
  background: linear-gradient(150deg, #709bf3 28%, #275bad 30%, #263789);
}
.sb-console .sb-bank[aria-pressed=true] .sb-panel {
  border-color: #dafff8; background: linear-gradient(150deg, white 28%, var(--sb-light) 30%, #158883);
}
.sb-console .sb-dome {
  display: block; font-size: 1.22rem; padding: 5px 4px 1px; min-width: 1.85em;
  border-radius: 2em 2em 6px 6px; background: #275684; border: 2px solid #d3fcff;
  box-shadow: 0 3px #6f9eca; line-height: 1.15;
}
.sb-console .sb-filled .sb-dome {
  background: linear-gradient(#cbfffc, #54e2d4); color: var(--sb-ink); box-shadow: 0 3px #238bc2;
}
.sb-console .sb-valve > svg { color: var(--sb-light); }
.sb-console.sb-done .sb-head { border-color: var(--sb-light); box-shadow: inset 0 0 12px #58dacb77; }
.sb-console.sb-contrast {
  --sb-deep: black; --sb-ink: black; --sb-light: #fff98d; --sb-brim: white;
  border-color: white; background: black;
}
.sb-console.sb-contrast .sb-head { background: black; border-color: white; }
.sb-console.sb-contrast .sb-action[aria-disabled=true] { background: black; color: white; border-style: dashed; }
@container (max-width: 480px) {
  .sb-console .sb-meter { grid-template-columns: auto; justify-items: center; max-width: 100%; }
  .sb-console .sb-machine { flex-basis: 94px; }
  .sb-console .sb-head { padding: 6px; gap: 7px; }
  .sb-console .sb-action { padding: 6px; }
  .sb-console .sb-action .la-icon { width: 21px; }
}
@media (prefers-reduced-motion: no-preference) {
  .sb-console.sb-motion .sb-lit svg { animation: sb-load .22s ease-out; }
  .sb-console.sb-motion.sb-done .sb-machine { animation: sb-go .48s ease-out; }
  .sb-console.sb-motion :is(.sb-tank,.sb-sprouts,.sb-light-panel,.sb-load-line) { transition: transform .24s ease-out; }
  .sb-console.sb-motion .sb-supply { transition: stroke-dashoffset .28s ease-out; }
  .sb-console.sb-motion .sb-boulder { animation: sb-land .2s ease-out; }
}
@keyframes sb-load { from { transform: scale(.6); } }
@keyframes sb-land { from { opacity: .4; transform: translateY(-24px); } }
@keyframes sb-go { 25% { transform: translateY(-4px); } 50% { transform: translateY(2px); } }
`
