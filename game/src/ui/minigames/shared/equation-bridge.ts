/**
 * EquationBridge (brief D3) — the one shared component through which symbolic
 * notation ever appears. Sequence on a correct commit at stages M0-R0:
 * freeze -> outline groups -> dim themed art (pieces stay visible) -> pieces
 * morph to uniform dots in plain boxes -> quantity labels -> the equation
 * appears WHILE the visual groups remain on screen, aligned with its numbers.
 * Never an abrupt cut to symbols.
 *
 * Reduced motion: the same states as a stepped cross-fade (mapping intact,
 * animation removed). At S0 the equation is the prompt and this component's
 * `reveal` path shows the dot/box representation; every reveal is counted by
 * the caller as representationReveal evidence.
 */

import type { StringKey } from '@core/types';
import { feel } from '@tuning/index';
import { audioTextFor } from '@content/strings/index';
import type { MinigameHost } from '../contract';

export interface BridgeGroup {
  /** Dot count in the group box. */
  size: number;
  /** Small caption under the box (e.g. an animal name); plain data. */
  label?: string;
}

export interface BridgeSpec {
  groups: readonly BridgeGroup[];
  remainder?: number;
  captionKey: StringKey;
  captionSlots?: Record<string, string | number>;
  equationKey: StringKey;
  equationSlots?: Record<string, string | number>;
}

// ---------------------------------------------------------------------------
// Equation direction (decision N-10) — the debrief states the SAME
// relationship the child's hands just built, in the SAME direction, and never
// leads with a quantity the question did not state. Each helper takes the
// task's unknown slot and its knowns and returns the one honest equation.
// ---------------------------------------------------------------------------

export interface EquationChoice {
  equationKey: StringKey;
  equationSlots: Record<string, number>;
}

/** Group-making: `groups` crates were filled with `groupSize` in each. */
export function groupingEquation(
  unknownSlot: string,
  groups: number,
  groupSize: number,
  remainder = 0,
): EquationChoice {
  const total = groups * groupSize;
  if (remainder > 0) {
    return { equationKey: 'minigame.bridge.divRemainder', equationSlots: { a: total + remainder, b: groupSize, c: groups, r: remainder } };
  }
  return unknownSlot === 'total'
    ? // The action BUILT the total out of groups — say so: "3 groups of 6
      // makes 18", never "18 ÷ 6 = 3" with an 18 the question never stated.
      { equationKey: 'minigame.bridge.mult', equationSlots: { a: groups, b: groupSize, c: total } }
    : { equationKey: 'minigame.bridge.divGrouping', equationSlots: { a: total, b: groupSize, c: groups } };
}

/** Equal-sharing: `total` dealt between `recipients`, `each` apiece. */
export function sharingEquation(
  unknownSlot: string,
  total: number,
  recipients: number,
  each: number,
): EquationChoice {
  return unknownSlot === 'total'
    ? { equationKey: 'minigame.bridge.mult', equationSlots: { a: recipients, b: each, c: total } }
    : { equationKey: 'minigame.bridge.div', equationSlots: { a: total, b: recipients, c: each } };
}

/** Basket planner: `total` packed into `groups` baskets of `size`. */
export function basketEquation(
  unknownSlot: string,
  total: number,
  groups: number,
  size: number,
): EquationChoice {
  return unknownSlot === 'perGroup'
    ? // Sharing a stated total between stated baskets — divide by the
      // basket count the child was given, not by the size they found.
      { equationKey: 'minigame.bridge.div', equationSlots: { a: total, b: groups, c: size } }
    : { equationKey: 'minigame.bridge.divGrouping', equationSlots: { a: total, b: size, c: groups } };
}

/** Fact triangle: the equation solves FOR the blank corner from the knowns. */
export function triangleEquation(
  unknown: 'a' | 'b' | 'product',
  a: number,
  b: number,
  product: number,
): EquationChoice {
  if (unknown === 'product') {
    return { equationKey: 'minigame.bridge.mult', equationSlots: { a, b, c: product } };
  }
  if (unknown === 'b') {
    return { equationKey: 'minigame.bridge.div', equationSlots: { a: product, b: a, c: b } };
  }
  return { equationKey: 'minigame.bridge.div', equationSlots: { a: product, b, c: a } };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Render the dot/box representation (used by the morph and by S0 reveals). */
function renderGroups(host: MinigameHost, layer: HTMLElement, spec: BridgeSpec): HTMLElement[] {
  const groupsRow = document.createElement('div');
  groupsRow.className = 'mg-bridge-groups';
  const groupEls: HTMLElement[] = [];
  for (const g of spec.groups) {
    const box = document.createElement('div');
    box.className = 'mg-bridge-group';
    const dots = document.createElement('div');
    dots.className = 'mg-bridge-dots';
    for (let i = 0; i < g.size; i++) {
      const dot = document.createElement('span');
      dot.className = 'mg-bridge-dot';
      dots.appendChild(dot);
    }
    box.appendChild(dots);
    const count = document.createElement('span');
    count.className = 'mg-num';
    count.textContent = String(g.size);
    box.appendChild(count);
    if (g.label) {
      const label = document.createElement('span');
      label.className = 'mg-label';
      label.textContent = g.label;
      box.appendChild(label);
    }
    groupsRow.appendChild(box);
    groupEls.push(box);
  }
  if (spec.remainder && spec.remainder > 0) {
    const box = document.createElement('div');
    box.className = 'mg-bridge-group';
    const dots = document.createElement('div');
    dots.className = 'mg-bridge-dots';
    for (let i = 0; i < spec.remainder; i++) {
      const dot = document.createElement('span');
      dot.className = 'mg-bridge-dot';
      dots.appendChild(dot);
    }
    box.appendChild(dots);
    const label = document.createElement('span');
    label.className = 'mg-label';
    label.textContent = host.t('minigame.bridge.leftOver', { n: spec.remainder });
    box.appendChild(label);
    groupsRow.appendChild(box);
    groupEls.push(box);
  }
  layer.appendChild(groupsRow);
  return groupEls;
}

export interface BridgeRunOptions {
  host: MinigameHost;
  /** The overlay layer inside the tray (shell provides `.mg-bridge-layer`). */
  layer: HTMLElement;
  /** The tray content that dims while pieces stay visible. */
  scene: HTMLElement;
  /** Group elements in the live scene to outline before the morph. */
  sceneGroupEls: readonly HTMLElement[];
  spec: BridgeSpec;
  /** Show the equation line (false at R0 when only the visual bridge runs). */
  withEquation: boolean;
}

/** Run the full bridge sequence. Resolves when the equation is on screen. */
export async function runEquationBridge(opts: BridgeRunOptions): Promise<void> {
  const { host, layer, scene, spec } = opts;
  const stepMs = Math.max(1, Math.round(feel.animation.bridgeMorphMs / 5));
  const step = (): Promise<void> => wait(stepMs);

  // 1. Freeze + outline the live groups (no motion during reasoning anyway).
  for (const el of opts.sceneGroupEls) el.classList.add('mg-highlight');
  await step();

  // 2. Dim the themed scene — pieces stay fully visible inside the layer.
  scene.classList.add('mg-dim');
  layer.classList.add('mg-bridge-layer--active');
  await step();

  // 3. Morph: uniform dots in plain boxes (stepped cross-fade — same states
  //    with transitions disabled under reduced motion via .mg-reduced-motion).
  const groupEls = renderGroups(host, layer, spec);
  await step();
  for (const el of groupEls) el.classList.add('mg-bridge-group--in');

  // 4. Quantity labels are part of the boxes; speak/show the caption. Some
  //    games caption with the same key they use for the equation (the trough's
  //    "2 + 8 = 10" is both), and printing it twice above itself reads as a
  //    mistake — so the caption stands down when the equation will say it.
  if (!(opts.withEquation && spec.captionKey === spec.equationKey)) {
    const caption = document.createElement('div');
    caption.className = 'mg-bridge-caption';
    caption.textContent = host.t(spec.captionKey, spec.captionSlots);
    host.audio.attachHoldToHear(caption, spec.captionKey, spec.captionSlots);
    layer.appendChild(caption);
  }
  await step();

  // 5. The equation appears alongside the visuals, aligned beneath them.
  if (opts.withEquation) {
    const eq = document.createElement('div');
    eq.className = 'mg-bridge-equation';
    eq.textContent = host.t(spec.equationKey, spec.equationSlots);
    host.audio.attachHoldToHear(eq, spec.equationKey, spec.equationSlots);
    layer.appendChild(eq);
    await step();
    eq.classList.add('mg-bridge-equation--in');

    // …and then the same thing said in words. The symbols are the shorthand;
    // this line is what the shorthand MEANS, and it is the sentence the audio
    // has always spoken (`audioText`) — now visible too, because the bridge
    // used to be gone in under three seconds and a child who could not yet
    // read the notation had nothing left to look at.
    const said = audioTextFor(spec.equationKey, spec.equationSlots);
    if (said) {
      const explain = document.createElement('div');
      explain.className = 'mg-bridge-explain';
      explain.textContent = said;
      host.audio.attachHoldToHear(explain, spec.equationKey, spec.equationSlots);
      layer.appendChild(explain);
      void host.audio.speak(spec.equationKey, spec.equationSlots);
    }
  }
  for (const el of opts.sceneGroupEls) el.classList.remove('mg-highlight');
}

/** S0 "show me" reveal: dots/boxes only — the equation is already the prompt. */
export function revealRepresentation(
  host: MinigameHost,
  layer: HTMLElement,
  spec: BridgeSpec,
): void {
  layer.replaceChildren();
  layer.classList.add('mg-bridge-layer--active');
  const els = renderGroups(host, layer, spec);
  for (const el of els) el.classList.add('mg-bridge-group--in');
}
