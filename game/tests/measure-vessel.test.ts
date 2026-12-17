/**
 * Measures pour into vessels (N-80): a scoop, dipper, jug or handful is a
 * tool, shown once, and each count is a pour into a vessel that shows the
 * amount two ways at once, a level against one graduation per unit and a hung
 * tag with the running count. A bowl, bucket or pail holds ten.
 *
 * @vitest-environment jsdom
 */
import { describe, expect, it, vi } from 'vitest';
import type { ValidatedTaskInstance } from '@core/types';
import type { MinigameHost } from '@ui/minigames/contract';
import { feel } from '@tuning/index';
import { catalogue } from '@content/strings/index';
import {
  createMeasureRow, createMeasureVessel, graduationMarks, isMeasureKind, materialFor, vesselLoads,
} from '@ui/minigames/shared/measure-vessel';
import { basketPlannerMinigame } from '@ui/minigames/views/basket-planner';

describe('which pieces are measures', () => {
  it('scoops, dippers, jugs and handfuls are tools; eggs, carrots and straw are things', () => {
    for (const k of ['scoop', 'water-scoop', 'jug', 'grain-handful']) expect(isMeasureKind(k)).toBe(true);
    for (const k of ['egg', 'carrot-piece', 'straw-bundle', 'chick', undefined]) expect(isMeasureKind(k)).toBe(false);
    expect(materialFor('jug')).toBe('water');
    expect(materialFor('water-scoop')).toBe('water');
    expect(materialFor('grain-handful')).toBe('grain');
    expect(materialFor('scoop')).toBe('feed');
  });
});

describe('a vessel holds ten', () => {
  it('splits a running count into full vessels and the one being filled', () => {
    expect(feel.measure.perVessel).toBe(10);
    expect(vesselLoads(0)).toEqual([0]);
    expect(vesselLoads(3)).toEqual([3]);
    expect(vesselLoads(10)).toEqual([10]);
    expect(vesselLoads(14)).toEqual([10, 4]);
    expect(vesselLoads(23)).toEqual([10, 10, 3]);
    for (let n = 0; n <= 144; n++) {
      const loads = vesselLoads(n);
      expect(loads.reduce((a, b) => a + b, 0)).toBe(n);
      expect(loads.slice(0, -1).every((l) => l === 10)).toBe(true);
    }
  });

  it('graduates one mark per unit, longer at five and strongest at ten', () => {
    const marks = graduationMarks(10);
    expect(marks).toHaveLength(10);
    expect(marks.map((m) => m.weight)).toEqual([1, 1, 1, 1, 2, 1, 1, 1, 1, 3]);
    for (let i = 1; i < marks.length; i++) expect(marks[i]!.y).toBeLessThan(marks[i - 1]!.y);
  });
});

describe('the vessel', () => {
  it('shows its level, its marks and a tag with the count', () => {
    const v = createMeasureVessel({ shape: 'bucket', material: 'feed', holds: 10 });
    document.body.appendChild(v.root);
    v.set(7);
    expect(v.root.dataset.level).toBe('7');
    expect(v.root.querySelector('.mv-tag')!.textContent).toBe('7');
    expect(v.root.querySelectorAll('.mv-marks line')).toHaveLength(10);
    v.set(14);
    expect(v.level()).toBe(10);
    v.root.remove();
  });

  it('identical vessels are identical markup, and every id is defined once', () => {
    const a = createMeasureVessel({ shape: 'pail', material: 'water', holds: 10 });
    const b = createMeasureVessel({ shape: 'pail', material: 'water', holds: 10 });
    a.set(4);
    b.set(4);
    expect(a.root.outerHTML).toBe(b.root.outerHTML);
    const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('reduced motion reaches the same level and tag with no rise', () => {
    const still = createMeasureVessel({ shape: 'bowl', material: 'grain', holds: 10, reduced: true });
    const moving = createMeasureVessel({ shape: 'bowl', material: 'grain', holds: 10 });
    still.set(6, true);
    moving.set(6, true);
    const tr = (v: typeof still) => v.root.querySelector<SVGGElement>('.mv-contents')!.style;
    expect(tr(still).transform).toBe(tr(moving).transform);
    expect(tr(still).transition).toBe('none');
    expect(tr(moving).transition).toContain('transform');
  });

  it('a row sets the full ones aside with their tags at 10 and fills the next', () => {
    const row = createMeasureRow({ shape: 'bucket', material: 'water' });
    row.setCount(23, true);
    const tags = [...row.root.querySelectorAll('.mv-tag')].map((t) => t.textContent);
    expect(tags).toEqual(['10', '10', '3']);
    expect(row.root.querySelectorAll('.mv-vessel--aside')).toHaveLength(2);
    expect(row.target()).toBe(row.root.lastElementChild);
    row.setCount(4);
    expect([...row.root.querySelectorAll('.mv-tag')].map((t) => t.textContent)).toEqual(['4']);
  });
});

describe('the basket planner pours measures into its buckets', () => {
  function plannerTask(itemKind: string, containerKind: string): ValidatedTaskInstance {
    return {
      instanceId: 'b:1.0.0:1', templateId: 'basket-feed-scoops', templateVersion: '1.0.0', generatorBuild: 't', seed: 1,
      intent: { atomId: 'div.group.12by3', targetRepresentation: 'pictorial', stage: 'R1', purpose: 'due' },
      locale: 'en-GB', variables: { total: 12, perGroup: 3, groups: 4 }, canonicalExpression: '12 / 3', canonicalAnswer: 4,
      acceptedEquivalents: ['4'], representation: 'pictorial', symbolicAlongside: false, unknownSlot: 'groups',
      promptTextKey: 'tasks.feeding.baskets.groups', promptSlots: {},
      scenarioBinding: { itemKind, containerKind, onScreenCounts: {} },
      minigameId: 'basket-planner', demands: {}, interactionDemand: 'tap', difficultyBand: 1,
      predictedDifficulty: { value: 0.3, se: 1, provisional: true }, contextFamily: 'b', contentHash: 'x',
    } as unknown as ValidatedTaskInstance;
  }

  it('bucket by bucket from the bin, one scoop at a time, with no scoop pictures in the buckets', async () => {
    vi.useFakeTimers();
    const root = document.createElement('div');
    document.body.appendChild(root);
    const noop = () => undefined;
    const host = {
      root, reducedMotion: true, tapToPlace: false,
      audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop },
      cues: new Proxy({}, { get: () => noop }),
      t: (key: string, slots?: Record<string, string | number>) =>
        (catalogue[key]?.text ?? key).replace(/\{(\w+)\}/g, (_, k: string) => String(slots?.[k] ?? `{${k}}`)),
    } as unknown as MinigameHost;
    const handle = basketPlannerMinigame.mount(plannerTask('scoop', 'bucket'), host, {
      onCommit: noop, onErrorClassified: noop, onHintRequested: noop, onExit: noop, onDecline: noop,
    } as never);
    expect(root.querySelectorAll('.mg-piece')).toHaveLength(0);
    expect(root.querySelectorAll('.mv-tool')).toHaveLength(1);
    const input = root.querySelector<HTMLInputElement>('form.mg-answer input')!;
    input.value = '4';
    root.querySelector<HTMLFormElement>('form.mg-answer')!.requestSubmit();
    const levels = (): string[] => [...root.querySelectorAll<HTMLElement>('.bp-basket')].map((b) => b.dataset.level ?? '');
    const seen: string[] = [];
    for (let i = 0; i < 40; i++) {
      await vi.advanceTimersByTimeAsync(10);
      const now = levels().join(',');
      if (seen[seen.length - 1] !== now) seen.push(now);
    }
    await vi.advanceTimersByTimeAsync(20_000);
    expect(levels()).toEqual(['3', '3', '3', '3']);
    // Each step adds one scoop, finishing a bucket before starting the next.
    const flat = seen.map((s) => s.split(',').map(Number).reduce((a, b) => a + b, 0));
    for (let i = 1; i < flat.length; i++) expect(flat[i]! - flat[i - 1]!).toBeLessThanOrEqual(1);
    expect(seen).toContain('3,1,0,0');
    expect(seen).not.toContain('1,1,0,0');
    handle.destroy();
    vi.useRealTimers();
  });

  /** Mount, state the answer, let the play-out run, and read each bucket's size and level. */
  async function filled(unknownSlot: 'groups' | 'perGroup', variables: Record<string, number>): Promise<{ holds: string[]; levels: string[] }> {
    vi.useFakeTimers();
    const root = document.createElement('div');
    document.body.appendChild(root);
    const noop = () => undefined;
    const host = {
      root, reducedMotion: true, tapToPlace: false,
      audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop },
      cues: new Proxy({}, { get: () => noop }),
      t: (key: string) => catalogue[key]?.text ?? key,
    } as unknown as MinigameHost;
    const answer = unknownSlot === 'groups' ? variables.groups! : variables.perGroup!;
    const task = { ...plannerTask('scoop', 'bucket'), variables, unknownSlot, canonicalAnswer: answer, acceptedEquivalents: [String(answer)] } as ValidatedTaskInstance;
    const handle = basketPlannerMinigame.mount(task, host, {
      onCommit: noop, onErrorClassified: noop, onHintRequested: noop, onExit: noop, onDecline: noop,
    } as never);
    const input = root.querySelector<HTMLInputElement>('form.mg-answer input')!;
    input.value = String(answer);
    root.querySelector<HTMLFormElement>('form.mg-answer')!.requestSubmit();
    await vi.advanceTimersByTimeAsync(20_000);
    const buckets = [...root.querySelectorAll<HTMLElement>('.bp-basket')];
    const out = { holds: buckets.map((b) => b.dataset.holds ?? ''), levels: buckets.map((b) => b.dataset.level ?? '') };
    handle.destroy();
    root.remove();
    vi.useRealTimers();
    return out;
  }

  it('"A bucket takes 3" draws buckets that hold 3, so a full one looks full (N-80, N-82)', async () => {
    const { holds, levels } = await filled('groups', { total: 12, perGroup: 3, groups: 4 });
    expect(holds).toEqual(['3', '3', '3', '3']);
    expect(levels).toEqual(['3', '3', '3', '3']);
    // A stated size above ten is honoured as before.
    expect((await filled('groups', { total: 24, perGroup: 12, groups: 2 })).holds).toEqual(['12', '12']);
  });

  it('when the size is the answer, the buckets stay neutral and never give it away', async () => {
    const { holds, levels } = await filled('perGroup', { total: 12, perGroup: 3, groups: 4 });
    expect(holds).toEqual(['10', '10', '10', '10']);
    expect(levels).toEqual(['3', '3', '3', '3']);
  });
});
