import type { AccessibilityPreferences } from '@core/types'

export function allowMotion(prefs: AccessibilityPreferences) {
  return !prefs.reducedMotion && !prefs.lowStressMode && prefs.visualQuality !== 'simple'
}

const illustration = /* css */ `
.dx-board {
  --dx-ink: #184e43; --dx-stain: #aa3e1b; --dx-pad: 18px; --dx-paper: 121px;
  position: relative; isolation: isolate; padding: 8px var(--dx-pad); overflow: hidden;
  background: #fff9df; border-radius: 12px; border: 2px solid #89562e; box-shadow: inset 0 -4px #dfb875;
}
.dx-board .dx-sheet {
  position: relative; height: var(--dx-paper);
  background: repeating-linear-gradient(0deg, #9bb79859 0 1px, transparent 1px 15px);
}
.dx-board .dx-bone { position: absolute; top: 55px; transform: translateY(-50%); aspect-ratio: 3.25; max-height: 64px; min-height: 20px; }
.dx-board .dx-bone svg { width: 100%; height: 100%; display: block; }
.dx-board .dx-units { position: absolute; display: flex; inset: auto 0 0; height: 23px; }
.dx-board .dx-units > span { flex: 1; border-right: 1px solid #c6cdab; position: relative; }
.dx-board .dx-units .dx-unit { background: #ffcb6b; box-shadow: inset 1px 0 #825230, inset 0 1px #825230, inset 0 -4px #a06636; }
.dx-board .dx-units .dx-unit::after {
  content: ""; position: absolute; width: 4px; height: 4px; background: #824328;
  top: 8px; left: calc(50% - 1px); border-radius: 50%;
}
.dx-board .dx-units .dx-striped, .dx-board .dx-stripes {
  background: repeating-linear-gradient(-55deg, #154938a8 0 3px, transparent 3px 8px), #b4d486;
}
.dx-board .dx-stripes { position: absolute; top: 19px; bottom: 24px; opacity: .65; }
.dx-board .dx-projection, .dx-board .dx-cursor {
  display: flex; justify-content: center; align-items: flex-start; position: absolute;
  width: 0; height: 100%; top: 0; z-index: 1;
}
.dx-board .dx-projection::after, .dx-board .dx-cursor::after {
  content: ""; position: absolute; border-left: 2px dashed var(--dx-ink); height: 100%;
}
.dx-board .dx-cursor::after { border-style: solid; border-width: 0 0 0 3px; }
.dx-marker { position: relative; width: 18px; height: 18px; background: #164d41; flex: none; z-index: 1; }
.dx-square { border-radius: 3px; }
.dx-triangle { clip-path: polygon(50% 0, 100% 100%, 0 100%); background: #982e12; }
.dx-board :is(.dx-projection,.dx-cursor):has(.dx-triangle)::after { border-color: var(--dx-stain); }
.dx-board .dx-rule { height: 44px; position: relative; margin-inline: calc(-1 * var(--dx-pad)); }
.dx-board .dx-goals { position: absolute; top: 8px; inset-inline: 0; height: var(--dx-paper); }
.dx-board :is(.dx-rule,.dx-goals) > * { left: calc(var(--dx-pad) + (100% - 2 * var(--dx-pad)) * var(--dx-pos)); }
.dx-board .dx-rule .dx-cursor { align-items: flex-end; }
.dx-board .dx-scale {
  position: absolute; top: 4px; height: 20px; width: calc((100% - 2 * var(--dx-pad)) * var(--dx-width));
  background: repeating-linear-gradient(90deg, #53381a 0 1px, transparent 1px var(--dx-unit)) 0 0 / 100% 10px no-repeat, #ffbf43;
  border-bottom: 2px solid #a36127;
}
.dx-board.dx-aligned .dx-scale { background-color: #98d4a1; border-color: #16573f; }
.dx-board .dx-zero { z-index: 2; position: absolute; transform: translateX(-50%); color: white; bottom: 0; font: 700 15px / 18px sans-serif; }
.dx-board .dx-touching .dx-zero { margin-left: -9px; }
.dx-board .dx-touching .dx-square { transform: translateX(-50%); }
.dx-board .dx-touching .dx-triangle { transform: translateX(50%); }
`

export const mapStyle = /* css */ `
${illustration}
.dx-valley { display: grid; gap: 8px; width: 100%; color: #1c4235; }
.dx-valley .dx-map {
  aspect-ratio: 960 / 432; width: 100%; position: relative; isolation: isolate;
  container-type: inline-size; border-radius: 20px; overflow: hidden; background: #b6ead4;
}
.dx-map > svg { position: absolute; display: block; inset: 0; }
.dx-valley button {
  display: grid; align-items: center; justify-items: center; min-width: 48px; min-height: 48px;
  cursor: pointer; color: #103a2b; touch-action: manipulation; font: inherit; font-weight: 700;
}
.dx-valley .dx-pin {
  position: absolute; background: transparent; transform: translate(-50%, -50%);
  border: none; padding: 0; width: 20%; height: 32%; border-radius: 24px;
}
.dx-pin > svg {
  border: 3px solid #153f30; border-radius: 50%; padding: 2px;
  box-sizing: content-box; background: #fff4bf; box-shadow: 0 2px #102b1f;
}
.dx-pin > span { display: none; }
.dx-valley button:is(:hover, :focus-visible) {
  outline: 3px solid #fff4bf; outline-offset: 0; box-shadow: 0 0 0 6px #153f30; z-index: 1;
}
@container (min-width: 600px) {
  .dx-pin:is(:focus-visible, :hover) > span {
    display: block; position: absolute; bottom: 100%; font-size: .95em;
    border-radius: 12px; color: white; background: #154433; padding: 5px 10px; white-space: nowrap;
  }
}
@container (max-width: 500px) {
  .dx-pin > svg { height: 15px; width: 15px; padding: 1px; border-width: 2px; }
}
.dx-valley .dx-drawer {
  display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; align-items: center;
  border-radius: 16px; padding: 8px; color: white; background: #22503b;
}
.dx-valley .dx-drawer > strong { padding: 0 6px; }
.dx-valley .dx-find {
  border: 2px solid #ffe6ad; border-radius: 10px; padding: 2px;
  background: linear-gradient(170deg, #dd9d55, #ad662f); box-shadow: 0 2px #4d3426;
}
.dx-valley .dx-find > svg { width: 39px; height: 39px; }
.dx-valley .dx-find[aria-expanded=true] { background: #fff9dd; border-color: #f9b43b; }
.dx-valley .dx-note { display: flex; align-items: center; gap: 16px; background: #fff9dd; border-radius: 16px; padding: 12px; }
.dx-valley .dx-note:empty { display: none; }
.dx-valley .dx-plate { min-width: 50px; width: 18%; max-width: 112px; flex: none; }
.dx-valley .dx-plate > svg { width: 100%; }
.dx-valley .dx-note p { margin: 0; }
.dx-guide {
  border: 2px solid #8b562d; background: #fbf2c9; border-radius: 15px; text-align: left;
  box-shadow: inset 0 -4px #d4a760; color: #163d33; overflow-wrap: anywhere;
}
.dx-guide summary {
  min-height: 48px; padding: 10px 20px; cursor: pointer; touch-action: manipulation;
  display: list-item; font-weight: 700;
}
.dx-guide summary svg { display: inline-block; vertical-align: middle; margin: 0 7px; }
.dx-guide summary:focus-visible { outline: 3px solid #175440; border-radius: 12px; }
.dx-guide .dx-pages { display: flex; flex-wrap: wrap; padding: 2px 10px 12px; gap: 12px; }
.dx-guide section { box-sizing: border-box; display: grid; flex: 1 1 242px; min-width: 0; padding: 12px; gap: 10px; border-radius: 10px; background: #fff9e3; align-content: start; }
.dx-guide .dx-study { flex-basis: 100%; text-align: center; }
.dx-guide .dx-entry { display: flex; align-items: center; gap: 10px; }
.dx-guide .dx-entry svg { display: block; width: 43px; height: 43px; }
.dx-guide p { margin: 0; }
`

export const fieldStyle = /* css */ `
${illustration}
.dx-field {
  --dx-forest: #174f3d; --dx-rust: #874627; --dx-cream: #fff9df;
  width: 100%; display: grid; gap: 12px; padding: 12px; border-radius: 20px; isolation: isolate;
  background: radial-gradient(#9c67271c .8px, transparent 1.1px) 2px 3px / 8px 8px, #f3dfb5;
  border: 2px solid #a36b37; box-shadow: inset 0 3px #fff7d4, inset 0 -5px #c79350;
  font-size: 1rem; line-height: 1.3; font-variant-numeric: tabular-nums; color: #203e31;
  user-select: none; -webkit-user-select: none; text-align: center;
}
.dx-field, .dx-field * { min-width: 0; box-sizing: border-box; }
.dx-field .dx-work { display: grid; gap: 10px; }
.dx-field button {
  display: flex; justify-content: center; align-items: center; gap: 6px; padding: 6px 10px;
  color: #143929; background: var(--dx-cream); border: 2px solid var(--dx-forest);
  box-shadow: 0 3px #133729; border-radius: 13px; cursor: pointer;
  font: inherit; font-weight: 750; min-width: 48px; min-height: 48px;
  touch-action: manipulation; overflow-wrap: anywhere;
}
.dx-field button > svg { flex: none; }
.dx-field button[aria-disabled=true] { box-shadow: none; cursor: default; }
.dx-field .dx-tool[aria-disabled=true] { color: #645334; border-color: #806741; background: #e7d5ae; }
.dx-field button:not([aria-disabled=true]):hover { box-shadow: 0 3px #123b29, 0 0 0 3px #ffb530; }
.dx-field button:not([aria-disabled=true]):active { transform: translateY(2px); }
.dx-field :is(button,input):focus-visible {
  outline: 3px solid #fcf4bf; outline-offset: 0; box-shadow: 0 0 0 6px #143b30; z-index: 2;
}
.dx-field .dx-tools { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.dx-field .dx-tools:empty, .dx-field .dx-pieces:empty, .dx-field .dx-shelves:empty { display: none; }
.dx-field .dx-tool { flex: 1 1 auto; }
.dx-field .dx-commit { background: var(--dx-forest); color: white; }
.dx-field .dx-meter {
  display: flex; gap: 12px; align-items: center; justify-content: center; flex-wrap: wrap;
  border-radius: 13px; border: 2px dashed #b67c38; padding: 4px 8px; background: var(--dx-cream);
}
.dx-field .dx-amount {
  font-size: 1.65rem; line-height: 1.2; padding: 0 8px; background: #ffce64; color: #442e1e;
  border-radius: 10px; min-width: 1.9em;
}
.dx-field .dx-hint { display: flex; gap: 8px; align-items: center; justify-content: center; font-weight: 700; }
.dx-field .dx-piece { display: block; width: 40px; flex: none; }
.dx-field .dx-piece > svg, .dx-field .dx-stone > svg { width: 100%; height: auto; display: block; }
.dx-field .dx-pit {
  display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 8px; justify-content: center;
  background:
    radial-gradient(2px 2px at 22px 12px, #f8c174 90%, transparent) 0 0 / 47px 54px,
    radial-gradient(1px 1px at 15px 17px, #7e452d 95%, transparent) 0 0 / 20px 23px,
    linear-gradient(140deg, #df9c58, #a75f34);
  border-radius: 22px 10px 28px 13px; box-shadow: inset 0 5px #934b29, inset 0 -3px #fae1a1;
}
.dx-field .dx-stone {
  width: 49px; height: 49px; padding: 3px; position: relative; background: #683f2e;
  border: 2px solid #9a5831; border-radius: 46% 34% 42% 31%; box-shadow: 0 2px #7e442b;
}
.dx-field .dx-stone:nth-child(odd) { border-radius: 27% 43% 34% 45%; }
.dx-field .dx-dust { background: #dd9e56; border-style: dashed; border-color: #784427; }
.dx-field .dx-dust > svg { fill: #ffc978; }
.dx-field .dx-dust::after {
  content: ""; position: absolute; inset: 15% -1% 1%;
  background: linear-gradient(160deg, transparent 52%, #d58c4ae0 53%);
  clip-path: polygon(0% 42%, 30% 25%, 38% 49%, 70% 30%, 100% 5%, 100% 100%, 0% 100%);
  border-radius: 35%;
}
.dx-field .dx-packed { border-style: dashed; background: #97502e; border-color: #5f3c26; }
.dx-field .dx-packed > svg { display: none; }
.dx-field .dx-sand {
  display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); padding-top: 14px;
  row-gap: 18px; margin: 2px 0;
}
.dx-field .dx-tile {
  aspect-ratio: 2 / 3; position: relative; display: grid; align-items: center;
  background: #e6ae62; border: solid #976032; border-width: 1px 1px 5px 0;
}
.dx-field .dx-tile:nth-child(10n+1) { border-left-width: 1px; }
.dx-field .dx-tile .dx-piece { width: 100%; }
.dx-field .dx-tile svg { fill: #7c4223; stroke: none; }
.dx-field .dx-tile:nth-child(odd) svg { transform: translateY(-12%); }
.dx-field .dx-tile:nth-child(even) svg { transform: translateY(12%); }
.dx-field .dx-measured { background: #ffe28b; border-bottom-color: #156c4f; }
.dx-field .dx-initial { background: #daf1c1; border-bottom-color: #244d3d; }
.dx-field .dx-flag::after {
  content: ""; position: absolute; right: -1px; top: -17px; width: 15px; height: 25px;
  clip-path: polygon(100% 0,100% 100%,80% 100%,80% 50%,0 21%); background: #ab3018;
}
.dx-field .dx-tape {
  margin: 0; width: 100%; height: 48px; border-radius: 12px; accent-color: var(--dx-forest);
  background: repeating-linear-gradient(90deg, #683820 0 2px, transparent 2px var(--dx-step)) center top / calc(100% - 44px) 10px no-repeat, #ffc34f;
  border: 2px solid #784526; cursor: ew-resize; appearance: none; touch-action: pan-y;
}
.dx-field .dx-tape::-webkit-slider-thumb {
  appearance: none; width: 44px; height: 44px; border-radius: 10px; border: 3px solid #123827;
  background: repeating-linear-gradient(90deg, white 0 2px, transparent 2px 6px) center / 14px 18px no-repeat, var(--dx-forest);
}
.dx-field .dx-tape::-moz-range-thumb {
  width: 37px; height: 37px; border-radius: 10px; border: 3px solid #123827; background: var(--dx-forest);
}
.dx-field .dx-frame {
  display: flex; justify-content: center; border-radius: 15px; padding: 4px;
  background: radial-gradient(ellipse at 50% 40%, #367661, #123c35);
  border: 4px solid #936331; box-shadow: inset 0 0 0 2px #dda653;
}
.dx-field .dx-frame > svg { display: block; width: min(100%, 350px); }
.dx-field .dx-pieces { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; padding: 2px 0; }
.dx-field .dx-single, .dx-field .dx-batch {
  padding: 3px; border-radius: 10px; background: #fff4d2; border: 2px solid #af784a;
}
.dx-field .dx-batch { display: grid; gap: 1px; }
.dx-field .dx-batch > svg { width: clamp(12px, 3.5vw, 20px); height: auto; }
.dx-field .dx-single .dx-piece { width: 32px; }
.dx-field .dx-current { box-shadow: 0 0 0 3px #0b543d; border-color: #ffbd36; }
.dx-field .dx-fitted { background: #246954; border-color: #164a39; }
.dx-field .dx-shape {
  display: grid; justify-items: center; flex: 1 1 4em; min-width: min-content;
  padding: 6px 4px; overflow-wrap: normal;
}
.dx-field .dx-shape > svg { width: 42px; height: auto; }
.dx-field .dx-shape > span { min-width: min-content; }
.dx-field .dx-shelves { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 117px), 1fr)); gap: 8px; }
.dx-field .dx-stock {
  display: flex; flex-wrap: wrap; justify-content: center; gap: 2px; padding: 8px 6px;
  background: #bc783b; border-radius: 12px; box-shadow: inset 0 3px #93552a;
}
.dx-field .dx-stock:empty { display: none; }
.dx-field .dx-stock svg { display: block; width: 24px; height: auto; }
.dx-field .dx-stock.dx-many svg { width: 14px; }
.dx-field .dx-display {
  display: grid; min-height: 53px; gap: 1px; align-content: center; justify-content: center;
  background: #265645; box-shadow: inset 0 3px #143528, 0 2px #59301a;
  border: 4px solid #c68747; padding: 5px; border-radius: 8px;
}
.dx-field .dx-display svg { width: 100%; height: auto; display: block; }
.dx-field .dx-samples {
  padding: 13px 10px; border-radius: 18px; background: linear-gradient(165deg, #317361, #153f34);
  border: 4px solid #a56c39; box-shadow: inset 0 3px #133d2d;
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px;
}
.dx-field .dx-samples:empty, .dx-field .dx-lab-clue:empty { display: none; }
.dx-field .dx-samples .dx-piece { width: 34px; border: 1px solid #b5dbb6; border-radius: 7px; }
.dx-field .dx-samples .dx-under-lens {
  width: 64px; border: 4px solid #fff9df; padding: 2px; border-radius: 50%; background: #f5bd62;
  box-shadow: 0 0 0 2px #67412a, 0 0 0 5px #f6b954; margin: 5px;
}
.dx-field .dx-identify { display: grid; gap: 3px; }
.dx-field .dx-identify span:first-child { font-size: 1.1em; color: #854121; }
.dx-field .dx-lab-clue { background: #fff9df; border-radius: 10px; padding: 6px 12px; }
.dx-field .dx-cases { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%, 5.8em),1fr)); }
.dx-field .dx-case { display: grid; grid-template-rows: auto 1fr auto; gap: 4px; padding: 7px; }
.dx-field .dx-case > span { font-weight: 500; }
.dx-field .dx-case-shelf {
  display: flex; justify-content: center; flex-wrap: wrap; align-items: center; gap: 3px;
  background: #235846; box-shadow: inset 0 3px #153e31; padding: 5px; min-height: 38px;
  border-radius: 9px; align-self: stretch;
}
.dx-field .dx-case-shelf .dx-piece { width: 25px; }
.dx-field .dx-adjust { display: grid; grid-template-columns: 48px minmax(0,1fr) 48px; gap: 5px 9px; }
.dx-field .dx-legend { grid-column: 1/-1; display: flex; align-items: center; gap: 8px; justify-content: center; }
.dx-field .dx-shift[aria-disabled=true] { color: #756445; background: #f1dfbb; }
.dx-field.dx-finished .dx-meter { background: #c2edb9; border-color: var(--dx-forest); border-style: solid; }
.dx-field.dx-contrast { background: white; border-color: black; color: black; --dx-forest: black; --dx-cream: white; }
.dx-field.dx-contrast .dx-dust { background: white; border: 2px dashed black; }
.dx-field.dx-contrast .dx-dust::after { display: none; }
@media (prefers-reduced-motion: no-preference) {
  .dx-field.dx-motion .dx-brushed > svg { animation: dx-discover .28s ease-out; }
  .dx-field.dx-motion .dx-under-lens { animation: dx-discover .25s ease-out; }
  .dx-field.dx-motion.dx-finished .dx-amount { animation: dx-discover .35s ease-out; }
}
@keyframes dx-discover { 0% { opacity: .3; transform: scale(.75) rotate(-10deg); } 75% { transform: scale(1.12); } }
`
