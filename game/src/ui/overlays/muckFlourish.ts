/**
 * Mucking-out flourish — the two-act chore's NON-maths act.
 *
 * Mucking out is always two acts: scoop the poo into the barrow first, then
 * lay fresh straw. The maths task lives in whichever act the generated
 * template targets (a muck-clearing task IS the scooping; a bedding-share
 * task IS the straw), and this overlay plays the other act as a short,
 * satisfying piece of farm work — every poo goes in the barrow, every stall
 * gets its straw, nothing is counted and nothing can be got wrong.
 *
 * Kept deliberately brief (a few taps), declinable ("Skip this bit"), and
 * calm under reduced motion (state changes, no arcs).
 */

import type { AudioPromptService } from '@core/ports';
import { h, svgIcon, iconLabel, overlay } from './dom';
import { injectUiStyles } from './styles';
import { feel } from '@tuning/index';

const STYLE_ID = 'muck-flourish-styles';

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.mf-floor {
  position: relative; display: flex; flex-wrap: wrap; gap: 14px;
  justify-content: center; align-items: center; min-height: 150px;
  padding: 18px; border-radius: 16px;
  background: linear-gradient(${p.soil} 0%, ${p.meadowDark} 130%);
  border: 3px solid ${p.woodDark};
}
.mf-poo {
  width: 56px; height: 56px; border: 0; padding: 0; cursor: pointer;
  border-radius: 46% 54% 50% 50% / 62% 58% 42% 38%;
  background: #7a5a3a; box-shadow: inset 0 -5px 0 rgb(0 0 0 / 0.18);
  transition: transform ${feel.minigamesExt.scoopMs}ms ease, opacity ${feel.minigamesExt.scoopMs}ms ease;
}
.mf-poo::after { content: ''; display: block; width: 16px; height: 10px;
  margin: 8px auto 0; border-radius: 50%; background: rgb(255 255 255 / 0.15); }
.mf-poo:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 3px; }
.mf-poo--scooped { transform: translateY(-46px) scale(0.4); opacity: 0; pointer-events: none; }
.mf-spot {
  width: 74px; height: 56px; border: 2px dashed ${p.woodLight}; cursor: pointer;
  border-radius: 12px; background: rgb(0 0 0 / 0.08); padding: 0;
}
.mf-spot:focus-visible { outline: 3px solid ${p.uiDoorFocus}; outline-offset: 3px; }
.mf-spot--laid {
  border-style: solid; border-color: ${p.straw}; cursor: default;
  background:
    repeating-linear-gradient(115deg, ${p.straw} 0 6px, #d9bd74 6px 10px);
}
.mf-barrow {
  display: flex; align-items: center; gap: 8px; padding: 10px 16px;
  border-radius: 12px; background: ${p.woodLight}; border: 3px solid ${p.woodDark};
  color: ${p.uiInk}; font-weight: 700;
}
.mf-row { display: flex; justify-content: center; gap: 16px; align-items: center; margin-top: 12px; }
@media (prefers-reduced-motion: reduce) { .mf-poo { transition: none; } }
`;
  document.head.appendChild(style);
}

export interface MuckFlourishDeps {
  kind: 'scoop' | 'straw';
  audio: AudioPromptService;
  reducedMotion: boolean;
  /** Soft placement cue per tap; completion cue on the last one. */
  onTapCue?: () => void;
  onDone: () => void;
}

export interface MuckFlourishApi {
  el: HTMLElement;
  destroy(): void;
}

export function createMuckFlourish(deps: MuckFlourishDeps): MuckFlourishApi {
  injectUiStyles();
  ensureStyles();
  const isScoop = deps.kind === 'scoop';
  const parts = overlay({
    titleKey: isScoop ? 'care.muck.scoop.title' : 'care.muck.straw.title',
    audio: deps.audio,
    onExit: deps.onDone,
    exitKey: 'care.muck.skip',
  });

  parts.body.appendChild(
    iconLabel({
      key: isScoop ? 'care.muck.scoop.prompt' : 'care.muck.straw.prompt',
      audio: deps.audio,
      tag: 'p',
    }),
  );

  const floor = h('div', 'mf-floor');
  parts.body.appendChild(floor);

  let remaining = isScoop ? feel.minigamesExt.flourishPooCount : feel.minigamesExt.strawSpots;
  let finished = false;

  function noteOne(): void {
    remaining -= 1;
    deps.onTapCue?.();
    if (remaining > 0 || finished) return;
    finished = true;
    const doneLine = iconLabel({
      key: isScoop ? 'care.muck.scoop.done' : 'care.muck.straw.done',
      iconId: 'tick-circle',
      audio: deps.audio,
      tag: 'p',
      className: 'la-card__done',
    });
    parts.body.appendChild(doneLine);
    // Causal closure, not a ceremony: a beat to see the state, then on.
    setTimeout(deps.onDone, deps.reducedMotion ? feel.animation.reducedMotionTransitionMs : feel.interaction.resolveMs);
  }

  if (isScoop) {
    for (let i = 0; i < feel.minigamesExt.flourishPooCount; i++) {
      const poo = h('button', 'mf-poo');
      poo.type = 'button';
      poo.setAttribute('aria-label', `${i + 1}`);
      poo.addEventListener('click', () => {
        if (poo.dataset.done === '1') return;
        poo.dataset.done = '1';
        poo.classList.add('mf-poo--scooped');
        noteOne();
      });
      floor.appendChild(poo);
    }
    const row = h('div', 'mf-row');
    const barrow = h('div', 'mf-barrow');
    barrow.appendChild(svgIcon('broom', 22));
    barrow.appendChild(iconLabel({ key: 'care.muck.scoop.barrow', audio: deps.audio }));
    row.appendChild(barrow);
    parts.body.appendChild(row);
  } else {
    for (let i = 0; i < feel.minigamesExt.strawSpots; i++) {
      const spot = h('button', 'mf-spot');
      spot.type = 'button';
      spot.setAttribute('aria-label', `${i + 1}`);
      spot.addEventListener('click', () => {
        if (spot.dataset.done === '1') return;
        spot.dataset.done = '1';
        spot.classList.add('mf-spot--laid');
        spot.setAttribute('aria-pressed', 'true');
        noteOne();
      });
      floor.appendChild(spot);
    }
  }

  return {
    el: parts.root,
    destroy() {
      parts.root.remove();
    },
  };
}
