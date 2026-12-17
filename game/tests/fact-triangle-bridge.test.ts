/**
 * N-10: the question, the picture and the spoken equation state one
 * relationship. With the first factor blank the prompt asks "{b} groups of
 * what number?", so the bridge shows {b} groups of {a}.
 */

import { describe, expect, it } from 'vitest';
import { familyBridgeSpec } from '@ui/minigames/views/fact-triangle';
import { catalogue } from '@content/strings';

describe('the fact-triangle bridge follows the question asked', () => {
  it('a blank first factor shows b groups of a, in the picture, the caption and the spoken equation', () => {
    const spec = familyBridgeSpec({ a: 3, b: 4, product: 12, unknown: 'a' });
    expect(spec.groups).toHaveLength(4);
    expect(spec.groups.every((g) => g.size === 3)).toBe(true);
    // "4 groups of 3 makes 12", the caption the prompt "4 groups of what number?" leads to.
    expect(spec.captionSlots).toEqual({ a: 4, b: 3, c: 12 });
    expect(spec.equationKey).toBe('minigame.bridge.div');
    expect(spec.equationSlots).toEqual({ a: 12, b: 4, c: 3 });
  });

  it('a blank second factor shows a groups of b, as its prompt says', () => {
    const spec = familyBridgeSpec({ a: 3, b: 4, product: 12, unknown: 'b' });
    expect(spec.groups).toHaveLength(3);
    expect(spec.groups.every((g) => g.size === 4)).toBe(true);
    expect(spec.captionSlots).toEqual({ a: 3, b: 4, c: 12 });
  });

  it('a blank product keeps a groups of b', () => {
    const spec = familyBridgeSpec({ a: 3, b: 4, product: 12, unknown: 'product' });
    expect(spec.groups).toHaveLength(3);
    expect(spec.groups.every((g) => g.size === 4)).toBe(true);
    expect(spec.captionSlots).toEqual({ a: 3, b: 4, c: 12 });
  });

  it('the prompts that ask for a name b as the number of groups', () => {
    for (const key of Object.keys(catalogue).filter((k) => /^tasks\.factTriangle\.(mult\.factorA|div\.quotient)\./.test(k))) {
      expect(catalogue[key]!.text, key).toContain('{b} groups of what number');
    }
  });
});
