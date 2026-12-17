/**
 * The "Not today" decline (gap G-13): a child can put a task down with
 * dignity, and the put-down is EVIDENCE — a real ActivityResult with
 * completionState 'declined', never a silent pause, never scored as wrong.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it, vi } from 'vitest';
import type { ActivityResult, ValidatedTaskInstance } from '@core/types';
import type { MinigameHost } from '@ui/minigames/contract';
import { createMinigameShell } from '@ui/minigames/shared/overlay-shell';

const task = {
  instanceId: 'feed-share-equal:1.0.0:42',
  templateId: 'feed-share-equal',
  templateVersion: '1.0.0',
  generatorBuild: 'test',
  seed: 42,
  intent: {
    cueItemId: 'div.share.12by3#story',
    atomId: 'div.share.12by3',
    familyId: 'fam.div.share',
    promptForm: 'story',
    targetRepresentation: 'animal-manipulative',
    stage: 'M1',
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
  variables: { total: 12, recipients: 3, each: 4 },
  canonicalExpression: '12 / 3',
  canonicalAnswer: 4,
  acceptedEquivalents: ['4'],
  representation: 'animal-manipulative',
  symbolicAlongside: false,
  unknownSlot: 'each',
  promptTextKey: 'minigame.sharing.prompt.each',
  promptSlots: {},
  scenarioBinding: { itemKind: 'scoop', onScreenCounts: {} },
  minigameId: 'equal-sharing',
  demands: { motor: 1 },
  interactionDemand: 'drag',
  difficultyBand: 1,
  predictedDifficulty: { value: 0.4, se: 1, provisional: true },
  contextFamily: 'feeding-share',
  contentHash: 'abc123',
} as unknown as ValidatedTaskInstance;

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
    t: (key: string) => key,
    reducedMotion: true,
    tapToPlace: false,
  } as unknown as MinigameHost;
}

function mountShell(cb: {
  onCommit?: (r: ActivityResult) => void;
  onExit?: (s: unknown) => void;
  onDecline?: (r: ActivityResult) => void;
}) {
  const host = makeHost();
  const shell = createMinigameShell({
    task,
    host,
    cb: {
      onCommit: cb.onCommit ?? (() => undefined),
      onErrorClassified: () => undefined,
      onHintRequested: () => undefined,
      onExit: cb.onExit ?? (() => undefined),
      onDecline: cb.onDecline ?? (() => undefined),
    },
    chrome: false,
    commitKey: 'minigame.sharing.commit',
    promptKey: 'minigame.sharing.prompt.each',
  });
  return { shell, host };
}

function declineButton(host: MinigameHost): HTMLButtonElement {
  const btn = [...host.root.querySelectorAll('button')].find((b) =>
    (b.textContent ?? '').includes('minigame.shared.notToday'),
  );
  expect(btn).toBeDefined();
  return btn!;
}

describe('the Not-today control', () => {
  it('is present in the chrome as its own control', () => {
    const { host } = mountShell({});
    expect(declineButton(host)).toBeInstanceOf(HTMLButtonElement);
  });

  it('fires onDecline once with a declined, unanswered result — never onCommit or onExit', () => {
    const onCommit = vi.fn();
    const onExit = vi.fn();
    const onDecline = vi.fn();
    const { host } = mountShell({ onCommit, onExit, onDecline });

    declineButton(host).click();
    declineButton(host).click(); // a second press must not double-fire

    expect(onDecline).toHaveBeenCalledTimes(1);
    expect(onCommit).not.toHaveBeenCalled();
    expect(onExit).not.toHaveBeenCalled();
    const result = onDecline.mock.calls[0]![0] as ActivityResult;
    expect(result.completionState).toBe('declined');
    expect(result.mathematicallyCorrect).toBe(false);
    expect(result.finalResponse).toBeNull();
  });

  it('is inert after a commit — a finished task cannot also be declined', () => {
    const onDecline = vi.fn();
    const onCommit = vi.fn();
    const { shell, host } = mountShell({ onCommit, onDecline });
    shell.finalize({
      commitable: true,
      correct: true,
      errorCodes: [],
      producedValue: 4,
      snapshot: {},
    });
    declineButton(host).click();
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onDecline).not.toHaveBeenCalled();
  });
});
