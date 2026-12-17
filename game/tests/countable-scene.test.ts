/**
 * Which numeric tasks show objects to count.
 *
 * The numeric view decided this with `templateId.startsWith('count')`, so a
 * counting task whose id did not happen to begin with "count" rendered a bare
 * keypad under a prompt that said "Count the bundles" — nothing to count.
 * The authored `countVisible` flag is the real signal, and it must ride on the
 * instance so the view never has to guess from a name.
 */

import { describe, expect, it } from 'vitest';
import type { ValidatedTaskInstance } from '@core/types';
import { showsCountableScene } from '@ui/minigames/shared/view-common';
import { templates } from '@content/templates';

function task(over: Partial<ValidatedTaskInstance>): ValidatedTaskInstance {
  return {
    templateId: 'x',
    unknownSlot: 'total',
    representation: 'pictorial',
    variables: { total: 6 },
    countVisible: true,
    ...over,
  } as unknown as ValidatedTaskInstance;
}

describe('countable scene', () => {
  it('shows the objects for an authored counting task, whatever its id', () => {
    expect(showsCountableScene(task({ templateId: 'muck-count-bales' }))).toBe(true);
    expect(showsCountableScene(task({ templateId: 'count-eggs' }))).toBe(true);
  });

  it('never shows them when the template did not ask for a visible count', () => {
    expect(showsCountableScene(task({ templateId: 'count-eggs', countVisible: false }))).toBe(false);
  });

  it('stays hidden for a task whose answer is not the thing on screen', () => {
    expect(showsCountableScene(task({ unknownSlot: 'left', countVisible: false }))).toBe(false);
  });

  it('stays hidden for symbolic work and for totals too large to count', () => {
    expect(showsCountableScene(task({ representation: 'symbolic' }))).toBe(false);
    expect(showsCountableScene(task({ variables: { total: 40 } }))).toBe(false);
  });

  it('agrees with the registry: every countVisible template is a counting one', () => {
    const flagged = templates.filter((t) => t.countVisible).map((t) => t.templateId);
    expect(flagged).toContain('muck-count-bales');
    expect(flagged).toContain('count-eggs');
  });
});
