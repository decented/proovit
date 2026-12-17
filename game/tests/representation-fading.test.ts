/**
 * The neutral rung of the fading ladder, made real (G-15 tail).
 *
 * Second playtest, 6 Aug 2026: tasks stamped `neutral-manipulative` rendered
 * fully themed — the learning record said the child worked at the faded rung
 * while the screen showed farm props. The other direction is just as wrong:
 * bare neutral discs with no explanation were exactly the "maths layer on
 * top" the playtest complained about. The rule (memory + manipulatives brief
 * D2): keep the themed scene, render neutral tokens where the ladder says
 * so, and say plainly that the tokens stand for the real thing.
 *
 * Pins, in order: the piece class follows the task's own representation; the
 * 3D grid has a neutral token; views that show neutral tokens show the
 * bridge line WITH them (and never without them); and no template stamps
 * neutral-first unless its view can honour it.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Representation, ValidatedTaskInstance } from '@core/types';
import type { MinigameHost } from '@ui/minigames/contract';
import { pieceClassFor, stageKindFor } from '@ui/minigames/shared/view-common';
import { buildCellItem } from '@world/stage/gridStage';
import { countingBenchMinigame } from '@ui/minigames/views/counting-bench';
import { basketPlannerMinigame } from '@ui/minigames/views/basket-planner';
import { waterSceneMinigame } from '@ui/minigames/views/water-scene';
import { tensFrameMinigame } from '@ui/minigames/views/tens-frame';
import { trayTensMinigame } from '@ui/minigames/views/tray-tens';
import { templates } from '@content/templates';
import { t } from '@content/strings/index';

// The neutral disc's SVG face (piece-factory 'neutral': r=7 uiInk circle) —
// distinct from feed's r=8 straw circle and from every themed silhouette.
const NEUTRAL_DISC = 'r="7"';
const SCOOP_ART = 'M5 8h14l-2 11H7L5 8z';

interface TaskShape {
  itemKind: string;
  representation: Representation;
  minigameId: string;
  variables: Record<string, number>;
  unknownSlot: string;
  countVisible?: boolean;
  answer: number;
}

function makeTask(shape: TaskShape): ValidatedTaskInstance {
  return {
    instanceId: `fade-test:1.0.0:1`,
    templateId: 'fade-test',
    templateVersion: '1.0.0',
    generatorBuild: 'test',
    seed: 1,
    intent: {
      cueItemId: 'count.5#story',
      atomId: 'count.5',
      familyId: 'fam.count',
      promptForm: 'story',
      targetRepresentation: shape.representation,
      stage: 'R0',
      purpose: 'due',
      schedulerReason: 'test',
      selectionReasonCodes: [],
      predictedRecall: null,
      previousIntervalSeconds: null,
      contextNovelty: 'practised',
      isBridgeItem: false,
      isDelayedCheck: false,
    },
    locale: 'en-GB',
    variables: shape.variables,
    canonicalExpression: String(shape.answer),
    canonicalAnswer: shape.answer,
    acceptedEquivalents: [String(shape.answer)],
    representation: shape.representation,
    symbolicAlongside: false,
    unknownSlot: shape.unknownSlot,
    countVisible: shape.countVisible ?? false,
    promptTextKey: undefined,
    promptSlots: {},
    scenarioBinding: { itemKind: shape.itemKind, onScreenCounts: {} },
    minigameId: shape.minigameId,
    demands: { load: 1 },
    interactionDemand: 'tap',
    difficultyBand: 1,
    predictedDifficulty: { value: 0.3, se: 1, provisional: true },
    contextFamily: 'fade-test',
    contentHash: 'xyz',
  } as unknown as ValidatedTaskInstance;
}

function makeHost(): MinigameHost {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const noop = () => undefined;
  return {
    root,
    audio: {
      speak: () => Promise.resolve(),
      speakText: () => Promise.resolve(),
      cancel: noop,
      attachHoldToHear: noop,
    },
    cues: new Proxy({}, { get: () => noop }) as MinigameHost['cues'],
    t,
    reducedMotion: true,
    tapToPlace: false,
  } as unknown as MinigameHost;
}

const cb = {
  onCommit: () => undefined,
  onErrorClassified: () => undefined,
  onHintRequested: () => undefined,
  onExit: () => undefined,
  onDecline: () => undefined,
};

// ---------------------------------------------------------------------------
// The piece class follows the task's representation
// ---------------------------------------------------------------------------

describe('pieceClassFor — the art follows the fading rung', () => {
  const themed = (itemKind: string) =>
    makeTask({
      itemKind,
      representation: 'pictorial',
      minigameId: 'numeric',
      variables: { total: 5 },
      unknownSlot: 'total',
      answer: 5,
    });
  const neutral = (itemKind: string) =>
    makeTask({
      itemKind,
      representation: 'neutral-manipulative',
      minigameId: 'numeric',
      variables: { total: 5 },
      unknownSlot: 'total',
      answer: 5,
    });

  it('keeps themed art at the themed rungs', () => {
    expect(pieceClassFor(themed('egg'))).toBe('egg');
    expect(pieceClassFor(themed('scoop'))).toBe('scoop');
    expect(pieceClassFor(themed('carrot-piece'))).toBe('feed');
  });

  it('renders every item kind as the plain counter at the neutral rung', () => {
    expect(pieceClassFor(neutral('egg'))).toBe('neutral');
    expect(pieceClassFor(neutral('scoop'))).toBe('neutral');
    expect(pieceClassFor(neutral('carrot-piece'))).toBe('neutral');
  });
});

describe('stageKindFor — the 3D grid follows the fading rung', () => {
  it('hands the grid the real item kind at themed rungs', () => {
    const task = makeTask({
      itemKind: 'water-scoop',
      representation: 'pictorial',
      minigameId: 'array-builder',
      variables: { rows: 2, cols: 3, total: 6 },
      unknownSlot: 'total',
      answer: 6,
    });
    expect(stageKindFor(task)).toBe('water-scoop');
  });

  it('hands the grid the token kind at the neutral rung', () => {
    const task = makeTask({
      itemKind: 'water-scoop',
      representation: 'neutral-manipulative',
      minigameId: 'array-builder',
      variables: { rows: 2, cols: 3, total: 6 },
      unknownSlot: 'total',
      answer: 6,
    });
    expect(stageKindFor(task)).toBe('token');
  });
});

describe('buildCellItem — the grid owns a neutral token', () => {
  it('builds a flat counter for "token", nothing like the egg or the feed block', () => {
    const token = buildCellItem('token');
    expect(token.geometry).toBeInstanceOf(THREE.CylinderGeometry);
    expect(token.userData.aspectY).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Views: neutral tokens and the bridge line arrive together, or not at all
// ---------------------------------------------------------------------------

describe('counting bench at the neutral rung', () => {
  const countTask = (representation: Representation) =>
    makeTask({
      itemKind: 'scoop',
      representation,
      minigameId: 'numeric',
      variables: { total: 5 },
      unknownSlot: 'total',
      countVisible: true,
      answer: 5,
    });

  it('renders plain counters AND the bridge line for a neutral task', () => {
    const host = makeHost();
    countingBenchMinigame.mount(countTask('neutral-manipulative'), host, cb);

    const pieces = [...host.root.querySelectorAll<HTMLButtonElement>('.mg-piece')];
    expect(pieces).toHaveLength(5);
    for (const piece of pieces) {
      expect(piece.innerHTML).toContain(NEUTRAL_DISC);
      expect(piece.innerHTML).not.toContain(SCOOP_ART);
    }

    const bridge = host.root.querySelector('.mg-bridge');
    expect(bridge).not.toBeNull();
    expect(bridge?.textContent).toContain('scoops of feed');
    expect(bridge?.textContent).toContain('stand for');
  });

  it('renders the themed scene and NO bridge line for a pictorial task', () => {
    const host = makeHost();
    countingBenchMinigame.mount(countTask('pictorial'), host, cb);

    // A scoop is a measure (N-80): one themed scoop, poured into the bowl, and
    // no plain counters anywhere.
    expect(host.root.querySelectorAll('.mg-piece')).toHaveLength(0);
    const tools = [...host.root.querySelectorAll<HTMLElement>('.mv-tool')];
    expect(tools).toHaveLength(1);
    expect(tools[0]!.innerHTML).toContain(SCOOP_ART);
    expect(host.root.innerHTML).not.toContain(NEUTRAL_DISC);
    expect(host.root.querySelector('.mg-bridge')).toBeNull();
  });
});

describe('basket planner at the neutral rung', () => {
  const basketTask = (representation: Representation) =>
    makeTask({
      itemKind: 'egg',
      representation,
      minigameId: 'basket-planner',
      variables: { total: 6, groupSize: 3, groupCount: 2 },
      unknownSlot: 'groupCount',
      answer: 2,
    });

  it('renders plain counters AND the bridge line for a neutral task', () => {
    const host = makeHost();
    basketPlannerMinigame.mount(basketTask('neutral-manipulative'), host, cb);

    const pieces = [...host.root.querySelectorAll<HTMLButtonElement>('.mg-piece')];
    expect(pieces.length).toBeGreaterThan(0);
    for (const piece of pieces) {
      expect(piece.innerHTML).toContain(NEUTRAL_DISC);
    }

    const bridge = host.root.querySelector('.mg-bridge');
    expect(bridge).not.toBeNull();
    expect(bridge?.textContent).toContain('eggs');
  });

  it('renders themed pieces and NO bridge line for a pictorial task', () => {
    const host = makeHost();
    basketPlannerMinigame.mount(basketTask('pictorial'), host, cb);

    const pieces = [...host.root.querySelectorAll<HTMLButtonElement>('.mg-piece')];
    expect(pieces.length).toBeGreaterThan(0);
    for (const piece of pieces) {
      expect(piece.innerHTML).not.toContain(NEUTRAL_DISC);
    }
    expect(host.root.querySelector('.mg-bridge')).toBeNull();
  });
});

describe('tens frame at the neutral rung', () => {
  const frameTask = (representation: Representation) =>
    makeTask({
      itemKind: 'egg',
      representation,
      minigameId: 'tens-frame',
      variables: { capacity: 10, have: 6, missing: 4 },
      unknownSlot: 'missing',
      answer: 4,
    });

  it('fills cells with plain counters AND shows the bridge line for a neutral task', () => {
    const host = makeHost();
    tensFrameMinigame.mount(frameTask('neutral-manipulative'), host, cb);

    const icons = [...host.root.querySelectorAll('.tf-cell-icon')];
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon.innerHTML).toContain(NEUTRAL_DISC);
    }

    const bridge = host.root.querySelector('.mg-bridge');
    expect(bridge).not.toBeNull();
    expect(bridge?.textContent).toContain('eggs');
  });

  it('keeps themed cell art and NO bridge line for a pictorial task', () => {
    const host = makeHost();
    tensFrameMinigame.mount(frameTask('pictorial'), host, cb);

    const icons = [...host.root.querySelectorAll('.tf-cell-icon')];
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon.innerHTML).not.toContain(NEUTRAL_DISC);
    }
    expect(host.root.querySelector('.mg-bridge')).toBeNull();
  });
});

describe('tray tens at the neutral rung', () => {
  // The packing bench's tray dots are already uniform counters — what the
  // neutral rung adds is only the line saying what they stand for.
  const trayTask = (representation: Representation) =>
    makeTask({
      itemKind: 'egg',
      representation,
      minigameId: 'tray-tens',
      variables: { trays: 2, loose: 3, total: 23 },
      unknownSlot: 'total',
      answer: 23,
    });

  it('shows the bridge line for a neutral task', () => {
    const host = makeHost();
    trayTensMinigame.mount(trayTask('neutral-manipulative'), host, cb);
    const bridge = host.root.querySelector('.mg-bridge');
    expect(bridge).not.toBeNull();
    expect(bridge?.textContent).toContain('eggs');
  });

  it('shows no bridge line for a pictorial task', () => {
    const host = makeHost();
    trayTensMinigame.mount(trayTask('pictorial'), host, cb);
    expect(host.root.querySelector('.mg-bridge')).toBeNull();
  });
});

describe('water scene at the neutral rung', () => {
  const fillTask = (representation: Representation) =>
    makeTask({
      itemKind: 'water-scoop',
      representation,
      minigameId: 'fill-to-capacity',
      variables: { capacity: 10, have: 6, missing: 4 },
      unknownSlot: 'missing',
      answer: 4,
    });

  it('says what the line stands for when the task is neutral', () => {
    const host = makeHost();
    waterSceneMinigame.mount(fillTask('neutral-manipulative'), host, cb);

    const bridge = host.root.querySelector('.mg-bridge');
    expect(bridge).not.toBeNull();
    expect(bridge?.textContent).toContain('scoops of water');
  });

  it('shows no bridge line for a diagram task', () => {
    const host = makeHost();
    waterSceneMinigame.mount(fillTask('diagram'), host, cb);
    expect(host.root.querySelector('.mg-bridge')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Content: a neutral-first stamp is a promise the view must keep
// ---------------------------------------------------------------------------

describe('neutral-first templates route only to views that honour the rung', () => {
  // Views that genuinely render the neutral rung: plain counters
  // (numeric bench, basket planner), grid tokens (array builder), the
  // level-with-bridge (fill to capacity) — plus the money surfaces, where
  // coins ARE uniform tokens with values and nothing themed stands behind
  // them. In-world fictions (muck-clearing, group-making crates, the feed
  // merchant's sacks) must never stamp neutral-first: the child sees the
  // real scene, and the record would lie.
  const NEUTRAL_CAPABLE = new Set([
    'numeric',
    'basket-planner',
    'array-builder',
    'fill-to-capacity',
    'tens-frame',
    'tray-tens',
    'settlement',
    'purchase',
  ]);

  it('every live neutral-first template belongs to a neutral-capable view', () => {
    const neutralFirst = templates.filter(
      (tpl) => tpl.status === 'live' && tpl.representationModes[0] === 'neutral-manipulative',
    );
    expect(neutralFirst.length).toBeGreaterThan(0);
    for (const tpl of neutralFirst) {
      expect(
        NEUTRAL_CAPABLE.has(tpl.minigameId),
        `${tpl.templateId} stamps neutral-manipulative first but ${tpl.minigameId} renders a themed scene`,
      ).toBe(true);
    }
  });
});
