/**
 * The evening's screen wash (N-78). The camera looks down at the farm and
 * seldom shows sky, so colouring the sky alone never reads as a sunset. This
 * is a gradient laid over the world's canvas ONLY (never over the buttons or
 * cards: it sits in the play view between the canvas and the UI layer) that
 * does the telling at a glance: golden-peach at the top fading to rose at the
 * bottom for the sunset, then a deep blue with a gentle vignette for night.
 *
 * It is a layer of light, not a signal: no numbers, no bar, nothing that can
 * be read as a timer. It takes the same evening level the world's light
 * takes (0 the day, `feel.evening.sunsetGlowShare` the full sunset, 1 night),
 * so it can never disagree with the light. Under less motion the level
 * already steps, and the wash then changes without a fade.
 */

import { feel } from '@tuning/index';

export interface WashAmounts {
  /** 0..1 of the sunset wash. */
  sunset: number;
  /** 0..1 of the night wash. */
  night: number;
}

/**
 * How much of each wash an evening level shows. The sunset builds up to the
 * full sunset, then gives way to night over the last leg. Pure.
 */
export function washAmounts(level: number): WashAmounts {
  const split = feel.evening.sunsetGlowShare;
  const l = Math.min(1, Math.max(0, Number.isFinite(level) ? level : 0));
  if (l <= split) return { sunset: split > 0 ? l / split : 1, night: 0 };
  const t = (l - split) / (1 - split);
  return { sunset: 1 - t, night: t };
}

export interface EveningWashApi {
  el: HTMLElement;
  /** `reducedMotion` steps the change instead of fading it. */
  setLevel(level: number, reducedMotion: boolean): void;
  destroy(): void;
}

export function createEveningWash(): EveningWashApi {
  const w = feel.lighting.wash;
  const el = document.createElement('div');
  el.className = 'la-evening-wash';
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;';

  const layer = (background: string, blend: string): HTMLElement => {
    const d = document.createElement('div');
    d.style.cssText =
      `position:absolute;inset:0;pointer-events:none;opacity:0;background:${background};mix-blend-mode:${blend};`;
    el.appendChild(d);
    return d;
  };
  const sunset = layer(`linear-gradient(180deg, ${w.sunsetTop} 0%, ${w.sunsetBottom} 100%)`, w.sunsetBlend);
  sunset.classList.add('la-evening-wash__sunset');
  const night = layer(
    `radial-gradient(ellipse at 50% 45%, rgb(0 0 0 / 0) 45%, ${w.nightVignette} 100%), ` +
      `linear-gradient(180deg, ${w.nightTop} 0%, ${w.nightBottom} 100%)`,
    w.nightBlend,
  );
  night.classList.add('la-evening-wash__night');

  let last = -1;
  let lastMotion: boolean | null = null;
  return {
    el,
    setLevel(level, reducedMotion) {
      if (level === last && reducedMotion === lastMotion) return;
      last = level;
      if (reducedMotion !== lastMotion) {
        lastMotion = reducedMotion;
        const tr = reducedMotion ? 'none' : 'opacity 1.4s linear';
        sunset.style.transition = tr;
        night.style.transition = tr;
      }
      const a = washAmounts(level);
      sunset.style.opacity = String(a.sunset * w.sunsetOpacity);
      night.style.opacity = String(a.night * w.nightOpacity);
      el.style.display = a.sunset === 0 && a.night === 0 ? 'none' : '';
    },
    destroy() {
      el.remove();
    },
  };
}
