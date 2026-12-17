/**
 * basket-planner view — the direct-answer group game.
 * "{total} {items}, {known} to a basket — how many baskets?"
 * (unknownSlot 'groups'), and its reverse "{known} baskets, {total}
 * {items} — how many in each?" (unknownSlot 'perGroup'). The child never
 * moves an item by hand: they set the unknown side on a stepper, then press
 * "Share them out" and the items deal themselves in, a few at a time. If the
 * stepper is set too low or too high the deal still runs — it just leaves
 * items on the bench, or an empty basket — and the child adjusts and tries
 * again; the arrangement itself is the feedback, never a cross or a buzzer.
 *
 * All mathematics stays in `BasketPlannerModel`; this file only translates
 * state <-> DOM and runs the (purely presentational) deal animation from the
 * model's own `plan()` schedule.
 */

import type { ValidatedTaskInstance } from '@core/types';
import type {
  MinigameCallbacks,
  MinigameFeedbackHooks,
  MinigameHandle,
  MinigameHost,
  MinigameModule,
} from '../contract';
import { createMinigameShell } from '../shared/overlay-shell';
import { attachCommitFlow } from '../shared/commit-flow';
import { mgButton } from '../shared/icon-label';
import { basketEquation, type BridgeSpec } from '../shared/equation-bridge';
import {
  resolvePromptKey,
  pieceClassFor,
  pieceKindFor,
  pieceLabelKey,
  piecesWord,
  isNeutralRung,
  containerKindFor,
  containerWord,
  containersWord,
} from '../shared/view-common';
import { createPiece } from '../shared/piece-factory';
import { applyScene } from '../shared/scene-art';
import { buildVessel, vesselKindFor, placeForItem, availableWidth } from '../shared/vessel-art';
import { hopFrom, cancelHop, createHopCues } from '../shared/hop-fx';
import { BasketPlannerModel, type SerializedBasketPlanner } from '../models/basket-planner-model';
import { framedIn } from '../art/pictures';
import {
  isMeasureKind, materialFor, vesselShapeFor, sourceShapeFor,
  createMeasureVessel, createMeasureTool, type MeasureVessel,
} from '../shared/measure-vessel';
import { createCueGate } from '../shared/pour-fx';
import { feel } from '@tuning/index';

const STYLE_ID = 'basket-planner-styles';

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.bp-scene { position: absolute; inset: 0; pointer-events: auto; box-sizing: border-box; overflow: hidden; }
.bp-stage {
  position: absolute; inset: 0; overflow-x: hidden; overflow-y: auto; box-sizing: border-box;
  display: flex; flex-direction: column; align-items: center; justify-content: safe center;
  gap: 8px; padding: 12px 12px 16px;
}
/* A zone is a piece of furniture with its sign hanging on its top edge. */
.bp-zone { position: relative; display: flex; flex-direction: column; align-items: center; padding-top: 20px; max-width: 100%; flex: none; }
.bp-zone > .mg-sign { position: absolute; top: 0; left: 50%; transform: translateX(-50%); z-index: 4; white-space: nowrap; font-size: 15px; padding: 3px 14px; }
.bp-label { font-weight: 800; color: ${p.uiInk}; }
/* The bench: the supply stands in its own places. A piece that has been dealt
   out leaves its place empty, so nothing else moves. */
.bp-bench {
  display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; align-items: center;
  max-width: 100%; padding-top: 22px;
}
.bp-bench--measure { gap: 20px; align-items: flex-end; padding: 24px 18px 0; }
.bp-slot {
  display: inline-flex; width: var(--bp-item, 64px); height: var(--bp-item, 64px);
  align-items: center; justify-content: center;
  background: radial-gradient(ellipse 42% 15% at 50% 88%, rgb(30 16 4 / 0.22), rgb(30 16 4 / 0) 100%);
}
.bp-slot > .mg-piece { width: 100%; height: 100%; }
/* The shelf: a real plank on two chunky legs; baskets stand on it. */
.bp-shelf { display: flex; flex-direction: column; align-items: center; gap: 10px; min-height: 96px; justify-content: flex-end; max-width: 100%; }
.bp-tier {
  position: relative; display: flex; align-items: flex-end; justify-content: center; gap: 12px;
  min-width: min(360px, 90vw); min-height: 74px; padding: 0 26px; margin-bottom: 30px; max-width: 100%;
}
.bp-tier::after {
  content: ''; position: absolute; left: 0; right: 0; top: 100%; height: 16px; margin-top: -9px; z-index: 0;
  border: 3px solid transparent; ${framedIn('plank-edge', 7)} filter: drop-shadow(0 5px 5px rgb(40 24 8 / 0.35));
}
.bp-tier::before {
  content: ''; position: absolute; left: 22px; right: 22px; top: 100%; height: 24px; margin-top: 4px; z-index: 0;
  background:
    linear-gradient(${p.woodDark}, ${p.woodDark}) left / 14px 100% no-repeat,
    linear-gradient(${p.woodDark}, ${p.woodDark}) right / 14px 100% no-repeat;
}
/* A basket (or bucket, pail, barrow) is a vessel: back, pieces, front. */
.bp-basket { z-index: 1; }
/* On a phone the stepper is minus, number, plus on one line, so the shelf
   gets the room. The buttons keep their full names for a screen reader. */
@media (max-width: 650px) {
  .bp-stepper-row { flex-wrap: nowrap; }
  .bp-stepper-row .mg-btn { width: 52px; padding: 0; justify-content: center; }
  .bp-stepper-row .mg-btn .mg-iconlabel > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bp-stage .bp-controls .mg-btn { min-height: 48px; }
}
.bp-basket-items .mg-piece { width: var(--bp-in, 48px); height: var(--bp-in, 48px); }
.bp-basket-count {
  position: absolute; z-index: 4; left: 50%; bottom: 8px; transform: translateX(-50%);
  min-width: 26px; padding: 0 8px; border-radius: 10px; text-align: center; line-height: 22px;
  font-weight: 800; font-size: 14px; color: ${p.uiInk}; background: ${p.uiPanel}; border: 2px solid ${p.woodDark};
}
.bp-controls { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 8px 18px; flex: none; }
.bp-stepper-row { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; justify-content: center; }
.bp-stepper-value {
  font-size: 26px; font-weight: 800; color: ${p.uiInk}; min-width: 3ch; text-align: center; padding: 2px 16px;
  border-radius: 12px; background: ${p.uiPanel}; border: 2px solid ${p.woodLight}; box-shadow: 0 2px 8px rgb(0 0 0 / 0.14);
}
`;
  document.head.appendChild(style);
}

function mount(
  task: ValidatedTaskInstance,
  host: MinigameHost,
  cb: MinigameCallbacks,
  resumeState?: unknown,
): MinigameHandle {
  ensureStyles();
  const unknownSlot = task.unknownSlot === 'perGroup' ? 'perGroup' : 'groups';
  const total = typeof task.variables.total === 'number' ? task.variables.total : task.canonicalAnswer;
  const known =
    unknownSlot === 'groups'
      ? (typeof task.variables.perGroup === 'number' ? task.variables.perGroup : 1)
      : (typeof task.variables.groups === 'number' ? task.variables.groups : 1);
  const answer = task.canonicalAnswer;

  const model =
    resumeState && (resumeState as { game?: string }).game === 'basket-planner'
      ? BasketPlannerModel.restore(resumeState as SerializedBasketPlanner)
      : new BasketPlannerModel({ total, unknownSlot, known, expected: answer });

  const promptKey = resolvePromptKey(task, 'minigame.basketPlanner.prompt');

  // Each chore plans its own equipment (G-15 container art): the vessel and
  // its word arrive together from the task's binding (N-10).
  const container = containerKindFor(task);
  const containerNoun = containerWord(host, task);
  const containerSlots = {
    container: containerNoun,
    containers: containersWord(host, task),
    Container: containerNoun.charAt(0).toUpperCase() + containerNoun.slice(1),
  };
  const shell = createMinigameShell({
    task,
    host,
    cb,
    // A place, not a worksheet (N-16): full-bleed painted bench like its
    // siblings — no card, no spare shell commit button; "Share them out"
    // is the single finishing act.
    chrome: true,
    commitKey: 'minigame.basketPlanner.commit',
    promptKey,
    promptSlots: { ...containerSlots, ...task.promptSlots },
    // Neutral counters carry the bridge line with them (G-15).
    ...(isNeutralRung(task)
      ? { bridgeKey: 'minigame.fading.standFor' as const, bridgeSlots: { pieces: piecesWord(host, task) } }
      : {}),
  });

  const scene = document.createElement('div');
  scene.className = 'bp-scene';
  scene.style.position = 'absolute'; // applyScene would otherwise make it relative
  // A place, not a worksheet: egg jobs in the coop, everything else in the barn.
  applyScene(scene, placeForItem(task.scenarioBinding.itemKind));
  const stage = document.createElement('div');
  stage.className = 'bp-stage';
  scene.appendChild(stage);
  shell.scene.appendChild(scene);
  const hopCues = createHopCues(host);
  const compact = availableWidth(shell.scene, 0) < 560;

  let firstStableState: unknown | null = null;
  let revisions = 0;
  let stableTimer: ReturnType<typeof setTimeout> | null = null;
  function noteChange(): void {
    revisions++;
    shell.markActivity();
    if (stableTimer) clearTimeout(stableTimer);
    stableTimer = setTimeout(() => {
      if (firstStableState === null) firstStableState = model.state();
    }, feel.interaction.stableStateMs);
  }

  const bench = document.createElement('div');
  bench.className = 'bp-bench mg-workbench';
  const shelf = document.createElement('div');
  shelf.className = 'bp-shelf';
  const stepperValue = document.createElement('div');
  stepperValue.className = 'bp-stepper-value';

  const cls = pieceClassFor(task);
  const kind = pieceKindFor(task);
  const labelKey = pieceLabelKey(task);
  // The whole supply fits on the bench: as many to a row as the room allows,
  // smaller only when the supply is large.
  const benchPx = compact ? 48 : total <= 12 ? 64 : total <= 16 ? 56 : 48;
  scene.style.setProperty('--bp-item', `${benchPx}px`);
  const benchCols = Math.max(1, Math.min(total <= 12 ? 8 : 12, Math.floor((availableWidth(shell.scene, 24) - 40) / (benchPx + 8))));
  const benchRows = Math.max(1, Math.ceil(total / benchCols));
  bench.style.maxWidth = `${Math.ceil(total / benchRows) * (benchPx + 8) + 40}px`;
  const benchPieces: HTMLButtonElement[] = [];
  const benchSlots: HTMLElement[] = [];
  // A measure is a tool, not a piece (N-80): the feed bin or rain barrel holds
  // the whole supply, one scoop or dipper stands beside it, and each unit is
  // tipped into a bucket or pail whose level and tag show what it holds.
  const measure = isMeasureKind(task.scenarioBinding.itemKind) && !isNeutralRung(task);
  const material = materialFor(task.scenarioBinding.itemKind);
  const pourCue = createCueGate(feel.pour.cueMinGapMs);
  const source = measure
    ? createMeasureVessel({
      shape: sourceShapeFor(material), material, holds: total, reduced: host.reducedMotion,
      px: compact ? feel.measure.vesselMinPx - 32 : feel.measure.vesselMinPx - 12,
      label: (n) => host.t('minigame.measure.inSource', { n, pieces: piecesWord(host, task) }),
    })
    : null;
  const tool = measure ? createMeasureTool(task.scenarioBinding.itemKind ?? 'scoop', host.reducedMotion) : null;
  if (source && tool) {
    source.set(total);
    bench.classList.remove('mg-workbench');
    bench.classList.add('bp-bench--measure');
    bench.append(source.root, tool.root);
  }
  let vessels: MeasureVessel[] = [];
  for (let i = 0; i < (measure ? 0 : total); i++) {
    const piece = createPiece({ id: `bench-${i}`, cls, kind, labelKey, labelSlots: { n: i + 1 }, host });
    const slot = document.createElement('span');
    slot.className = 'bp-slot';
    slot.appendChild(piece);
    benchPieces.push(piece);
    benchSlots.push(slot);
    bench.appendChild(slot);
  }

  let basketEls: HTMLElement[] = [];

  const vessel = vesselKindFor(container, task.scenarioBinding.itemKind);

  /** A bucket or pail as a measure vessel: its level and hung tag are its count. */
  function measureContainer(n: number, capacity: number, px: number): HTMLElement {
    const v = createMeasureVessel({
      shape: vesselShapeFor(container), material, reduced: host.reducedMotion, px,
      // N-80's stated-capacity rule: "A bucket takes 3" draws buckets that
      // hold 3, so a full one looks full. When the size is the answer, the
      // bucket stays the neutral ten (or what the child set), never the answer.
      holds: unknownSlot === 'groups' ? Math.max(1, known) : Math.max(feel.measure.perVessel, capacity),
      label: (held) => host.t('minigame.basketPlanner.basket', { n: n + 1, held, ...containerSlots }),
    });
    vessels[n] = v;
    v.root.classList.add('bp-basket', `bp-basket--${container}`);
    v.root.dataset.container = container;
    v.root.dataset.vessel = vesselShapeFor(container);
    v.root.dataset.mgTarget = `basket-${n}`;
    return v.root;
  }

  function basketContainer(n: number, capacity: number, px: number, availW: number): HTMLElement {
    if (measure) return measureContainer(n, capacity, Math.round(px * 2.4));
    const built = buildVessel(vessel, capacity, px, availW, compact ? 2 : 4);
    const basket = built.root;
    basket.classList.add('bp-basket', `bp-basket--${container}`);
    basket.dataset.container = container;
    built.load.classList.add('bp-basket-items');
    const count = document.createElement('div');
    count.className = 'bp-basket-count';
    count.textContent = '0';
    basket.appendChild(count);
    basket.dataset.mgTarget = `basket-${n}`;
    basket.setAttribute(
      'aria-label',
      host.t('minigame.basketPlanner.basket', { n: n + 1, held: 0, ...containerSlots }),
    );
    return basket;
  }

  /** Return every dealt piece to its own place on the bench (instant — a plan
   *  reset, not a mathematical undo). Runs before each "Share them out" so a
   *  replay with a new stepper value always starts clean. */
  function resetToBench(): void {
    source?.set(total);
    for (const v of vessels) v.set(0);
    benchPieces.forEach((piece, i) => {
      cancelHop(piece);
      benchSlots[i]?.appendChild(piece);
    });
    for (const basket of basketEls) {
      const items = basket.querySelector('.bp-basket-items');
      if (items) items.replaceChildren();
      const count = basket.querySelector('.bp-basket-count');
      if (count) count.textContent = '0';
    }
  }

  function renderBaskets(dropLast = false): void {
    resetToBench();
    shelf.replaceChildren();
    const basketsCount = unknownSlot === 'groups' ? model.state().stated : known;
    // Every basket is built for what it will hold; a bigger load means a bigger basket.
    const plan = model.plan().perBasket;
    const capacity = Math.max(1, ...plan, 1);
    const px = compact || basketsCount > 6 || capacity > 8 ? 44 : basketsCount > 3 || capacity > 5 ? 48 : 52;
    scene.style.setProperty('--bp-in', `${px}px`);
    const roomW = availableWidth(shell.scene, 56);
    const probe = measure
      ? { w: Math.round(px * 2.4) + 24, h: Math.round(px * 2.4 * 1.12) + 16 }
      : buildVessel(vessel, capacity, px, roomW, compact ? 2 : 4).size;
    vessels = [];
    // The whole shelf has to be in view at once, or the groups cannot be
    // compared: draw it a little smaller before letting a basket drop off the
    // bottom. Never so small that the pieces stop being countable.
    const perTierAt = (zoom: number): number =>
      Math.max(1, Math.floor((roomW / zoom - (compact ? 16 : 52) + 12) / (probe.w + 12)));
    const roomH = stage.clientHeight - bench.offsetHeight - benchLabel.offsetHeight
      - shelfLabel.offsetHeight - controls.offsetHeight - feel.hop.shelfSparePx;
    const zoom = stage.clientHeight === 0 ? 1 : feel.hop.shelfZooms.find(z =>
      Math.ceil(basketsCount / perTierAt(z)) * (probe.h + feel.hop.shelfPlankPx) * z <= roomH)
      ?? feel.hop.shelfZooms[feel.hop.shelfZooms.length - 1]!;
    shelf.style.setProperty('zoom', String(zoom));
    const perTier = perTierAt(zoom);
    basketEls = Array.from({ length: basketsCount }, (_, n) => basketContainer(n, capacity, px, roomW));
    if (basketsCount === 0) {
      // An empty shelf is still a shelf: a plank, ready for the first basket.
      const tier = document.createElement('div');
      tier.className = 'bp-tier bp-tier--empty';
      tier.setAttribute('aria-hidden', 'true');
      shelf.appendChild(tier);
    }
    for (let i = 0; i < basketEls.length; i += perTier) {
      const tier = document.createElement('div');
      tier.className = 'bp-tier';
      for (const b of basketEls.slice(i, i + perTier)) tier.appendChild(b);
      shelf.appendChild(tier);
    }
    const last = basketEls[basketEls.length - 1];
    if (dropLast && last) {
      // The new basket drops into place on the shelf (cosmetic).
      const box = last.getBoundingClientRect();
      hopFrom(last, new DOMRect(box.left, box.top - feel.hop.dropFromPx, box.width, box.height), {
        reduced: host.reducedMotion,
        arcPx: 0,
        durationMs: feel.hop.dropMs,
      });
      hopCues.land(kind);
    }
  }

  function renderStepper(): void {
    const n = unknownSlot === 'groups' ? model.state().stated : model.state().stated;
    stepperValue.textContent = host.t(
      unknownSlot === 'groups' ? 'minigame.basketPlanner.basketCount' : 'minigame.basketPlanner.dialValue',
      { n, ...containerSlots },
    );
    shell.setCommitEnabled(model.canCommit());
  }

  const benchLabel = document.createElement('div');
  benchLabel.className = 'bp-label mg-sign';
  benchLabel.textContent = host.t(measure ? `minigame.measure.source.${material}` : 'minigame.basketPlanner.bench');
  const shelfLabel = document.createElement('div');
  shelfLabel.className = 'bp-label mg-sign';
  shelfLabel.textContent = host.t('minigame.basketPlanner.shelf');

  const stepperRow = document.createElement('div');
  stepperRow.className = 'bp-stepper-row';
  const fewerKey =
    unknownSlot === 'groups' ? 'minigame.basketPlanner.removeBasket' : 'minigame.basketPlanner.dialFewer';
  const moreKey =
    unknownSlot === 'groups' ? 'minigame.basketPlanner.addBasket' : 'minigame.basketPlanner.dialMore';
  const fewerBtn = mgButton(host, fewerKey, {
    quiet: true,
    slots: containerSlots,
    onPress: () => {
      shell.interaction.noteMode('tapToPlace');
      if (model.adjust(-1).accepted) {
        renderBaskets();
        renderStepper();
        noteChange();
      }
    },
  });
  const moreBtn = mgButton(host, moreKey, {
    quiet: true,
    slots: containerSlots,
    onPress: () => {
      shell.interaction.noteMode('tapToPlace');
      if (model.adjust(1).accepted) {
        renderBaskets(unknownSlot === 'groups');
        renderStepper();
        noteChange();
      }
    },
  });
  stepperRow.append(fewerBtn, stepperValue, moreBtn);

  const shareBtn = mgButton(host, 'minigame.basketPlanner.shareOut', {
    primary: true,
    onPress: () => {
      void runDealAndCommit();
    },
  });

  const benchZone = document.createElement('div');
  benchZone.className = 'bp-zone';
  benchZone.append(benchLabel, bench);
  const shelfZone = document.createElement('div');
  shelfZone.className = 'bp-zone';
  shelfZone.append(shelfLabel, shelf);
  const controls = document.createElement('div');
  controls.className = 'bp-controls mg-foot';
  controls.append(stepperRow, shareBtn);
  stage.append(benchZone, shelfZone, controls);

  let dealVersion = 0;
  async function runDealAndCommit(): Promise<void> {
    if (!model.canCommit()) {
      shell.requestCommit();
      return;
    }
    const version = ++dealVersion;
    for (const _step of deal()) {
      if (!host.reducedMotion) await new Promise(r => setTimeout(r, feel.minigamesExt.dealItemMs));
      if (!shell.active || version !== dealVersion) return;
    }
    shell.requestCommit();
  }

  function* deal() {
    resetToBench();
    const { perBasket } = model.plan();
    if (measure) {
      // Bucket by bucket, one tip at a time: the bin goes down as each one fills.
      let left = total;
      for (let b = 0; b < perBasket.length; b++) {
        const v = vessels[b];
        if (!v) continue;
        for (let k = 0; k < (perBasket[b] ?? 0) && left > 0; k++) {
          left--;
          source?.set(left, true);
          v.set(k + 1, true);
          tool?.pour(v.root);
          if (pourCue()) host.cues.animal(material === 'water' ? 'mg.pour' : material === 'grain' ? 'stage.place.soft' : 'stage.place.metal');
          yield;
        }
      }
      return;
    }
    let benchIdx = 0;
    for (let b = 0; b < perBasket.length; b++) {
      const basket = basketEls[b];
      if (!basket) continue;
      const items = basket.querySelector('.bp-basket-items');
      const countEl = basket.querySelector('.bp-basket-count');
      const load = perBasket[b] ?? 0;
      for (let k = 0; k < load; k++) {
        const piece = benchPieces[benchIdx];
        benchIdx++;
        if (!piece) break;
        // Each item hops from its own place on the bench into its basket and
        // lands among the others; the logical deal is already done (cosmetic).
        const before = piece.getBoundingClientRect();
        items?.appendChild(piece);
        hopFrom(piece, before, { reduced: host.reducedMotion, durationMs: feel.hop.dealMs });
        // A tiny woody tick per dealt item — the count made audible.
        hopCues.named('mg.deal');
        if (countEl) countEl.textContent = String(k + 1);
        yield;
      }
    }
  }

  function makeBridgeSpec(): BridgeSpec {
    const groups = unknownSlot === 'groups' ? model.state().stated : known;
    const size = unknownSlot === 'groups' ? known : model.state().stated;
    return {
      groups: Array.from({ length: groups }, () => ({ size })),
      captionKey: 'minigame.bridge.groupsOf',
      captionSlots: { groups, size },
      // Direction follows the unknown (decision N-10): finding how many
      // baskets is grouping; finding each basket's share divides by the
      // basket count the child was given.
      ...basketEquation(unknownSlot, total, groups, size),
    };
  }

  shell.setSerializer(() => model.serialize());

  attachCommitFlow({
    *complete() {
      dealVersion++;
      model.setStated(answer);
      renderBaskets();
      renderStepper();
      yield* deal();
    },
    shell,
    host,
    classify: () => model.classifyCommit(),
    onIncorrectFirst: () => shell.promptCaption(measure ? `minigame.measure.notYet.${material}` : 'minigame.basketPlanner.notYet', containerSlots),
    onIncomplete: () => shell.promptCaption(measure ? `minigame.measure.notYet.${material}` : 'minigame.basketPlanner.notYet', containerSlots),
    bridge: () => ({ spec: makeBridgeSpec(), sceneGroupEls: [] }),
    extras: () => ({
      firstStableState,
      commitmentType: 'baskets-shared',
      revisionsBeforeCommit: revisions,
    }),
  });

  const feedback: MinigameFeedbackHooks = {
    highlight: () => shelf.classList.add('mg-highlight'),
    prompt: (key, slots) => shell.promptCaption(key, slots),
    async demonstrateStep() {
      model.adjust(1);
      renderBaskets();
      renderStepper();
    },
    async demonstrateAll() {
      shell.setWorkedSolutionShown();
      model.setStated(Math.max(0, answer - 1));
      renderBaskets();
      renderStepper();
    },
    setScaffolds: (p) => shell.applyScaffolds(p),
    restoreState: () => {
      model.setStated(0);
      renderBaskets();
      renderStepper();
    },
  };

  renderBaskets();
  renderStepper();

  return {
    feedback,
    pause: () => shell.pause(),
    resume: () => shell.resume(),
    destroy: () => {
      if (stableTimer) clearTimeout(stableTimer);
      scene.remove();
      shell.destroy();
    },
    serialize: () => model.serialize(),
  };
}

export const basketPlannerMinigame: MinigameModule = { id: 'basket-planner', mount };
