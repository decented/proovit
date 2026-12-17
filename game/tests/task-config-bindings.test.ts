/**
 * The setup helpers must actually read the variables the templates write.
 *
 * `task-config.ts` extracts each minigame's config from a task by trying a list
 * of aliases, because variable naming was never pinned on the contract. When a
 * template uses a name that is not on the list the helper silently falls back
 * to a default, and the result is a playable-looking task that cannot be
 * finished as worded — `fillSetup` missed `have`, so every trough was drawn
 * empty while its prompt said how much was already in it, and the only way to
 * satisfy the tap was to ignore the question.
 *
 * These tests drive the helpers from `content/templates.ts` itself, so a new
 * template with a new variable name fails here instead of in a child's hands.
 */

import { describe, expect, it } from 'vitest';
import type { ValidatedTaskInstance } from '@core/types';
import { templates } from '@content/templates';
import { arraySetup, fillSetup, groupingSetup, sharingSetup } from '@ui/minigames/shared/task-config';

/** A task carrying one curated fallback binding — the values the generator mints. */
function taskFrom(
  vars: Record<string, number>,
  unknownSlot: string,
  canonicalAnswer: number,
): ValidatedTaskInstance {
  return {
    variables: vars,
    unknownSlot,
    canonicalAnswer,
    scenarioBinding: { onScreenCounts: {} },
  } as unknown as ValidatedTaskInstance;
}

/** Every live template for a minigame, paired with each curated binding. */
function bindingsFor(minigameId: string): {
  templateId: string;
  vars: Record<string, number>;
  unknownSlot: string;
}[] {
  const out: { templateId: string; vars: Record<string, number>; unknownSlot: string }[] = [];
  for (const t of templates) {
    if (t.minigameId !== minigameId || t.status !== 'live') continue;
    for (const vars of t.curatedFallbacks) {
      for (const unknownSlot of t.unknownSlots) {
        out.push({ templateId: t.templateId, vars: { ...vars }, unknownSlot });
      }
    }
  }
  return out;
}

describe('fill-to-capacity setup reads what the templates write', () => {
  const bindings = bindingsFor('fill-to-capacity');

  it('has templates to check', () => {
    expect(bindings.length).toBeGreaterThan(0);
  });

  it('starts the container at the amount the prompt says is already in it', () => {
    for (const { templateId, vars, unknownSlot } of bindings) {
      const answer = vars[unknownSlot] ?? 0;
      const setup = fillSetup(taskFrom(vars, unknownSlot, answer));
      // Whichever name the template used for "what is in it now", the trough
      // must open at that level — never at zero.
      const stated = vars.have ?? vars.start ?? vars.current ?? vars.startLevel ?? vars.holds;
      if (stated !== undefined) {
        expect(setup.startLevel, `${templateId} start level`).toBe(stated);
      }
      expect(setup.capacity, `${templateId} capacity`).toBe(vars.capacity ?? vars.total);
    }
  });

  it('makes the prompt answerable: adding the answer reaches the target', () => {
    for (const { templateId, vars, unknownSlot } of bindings) {
      const answer = vars[unknownSlot];
      if (answer === undefined) continue;
      const setup = fillSetup(taskFrom(vars, unknownSlot, answer));
      expect(setup.startLevel + answer, `${templateId} answerable`).toBe(setup.targetLevel);
    }
  });
});

describe('grouping / sharing / array setups agree with their templates', () => {
  it('grouping: the total splits into the expected groups of the stated size', () => {
    for (const { templateId, vars, unknownSlot } of bindingsFor('group-making')) {
      const setup = groupingSetup(taskFrom(vars, unknownSlot, vars[unknownSlot] ?? 0));
      expect(
        setup.expectedGroups * setup.groupSize + setup.expectedLeftover,
        `${templateId} conserves the total`,
      ).toBe(setup.total);
    }
  });

  it('sharing: the total shares out into the stated amount each', () => {
    for (const { templateId, vars, unknownSlot } of bindingsFor('equal-sharing')) {
      const setup = sharingSetup(taskFrom(vars, unknownSlot, vars[unknownSlot] ?? 0));
      expect(
        setup.recipients * setup.expectedEach + setup.expectedRemainder,
        `${templateId} conserves the total`,
      ).toBe(setup.total);
    }
  });

  it('array: rows times columns is the total', () => {
    for (const { templateId, vars, unknownSlot } of bindingsFor('array-builder')) {
      const setup = arraySetup(taskFrom(vars, unknownSlot, vars[unknownSlot] ?? 0));
      expect(setup.rows * setup.cols, `${templateId} rectangle`).toBe(setup.total);
    }
  });
});
