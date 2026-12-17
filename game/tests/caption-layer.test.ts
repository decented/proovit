/**
 * Caption layer tests — the visible chip is the same for a catalogue key and
 * for already-resolved text with no key behind it (T6: AI-rephrased hints
 * must show a chip the same way a keyed line always has, style guide D9).
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it } from 'vitest';

import { createCaptionLayer } from '@ui/overlays/toast';

describe('caption layer', () => {
  it('shows a chip for a catalogue key', () => {
    const layer = createCaptionLayer();
    layer.caption('feedback.ladder.strategic-hint');
    expect(layer.el.childElementCount).toBe(1);
    expect(layer.el.textContent).toContain('Give one to each in turn, all the way round.');
  });

  it('shows a chip for raw generated text, with no catalogue lookup', () => {
    const layer = createCaptionLayer();
    layer.captionText('Try counting the groups you already made.');
    expect(layer.el.childElementCount).toBe(1);
    expect(layer.el.textContent).toContain('Try counting the groups you already made.');
  });

  it('suppresses both chip kinds the same way when captions are off', () => {
    const layer = createCaptionLayer();
    layer.setCaptionsEnabled(false);
    layer.caption('feedback.ladder.strategic-hint');
    layer.captionText('Generated wording.');
    expect(layer.el.childElementCount).toBe(0);
  });

  it('keeps the latest handling sound and preserves other captions', () => {
    const layer = createCaptionLayer();
    layer.captionText('The goat bleats.');
    layer.caption('caption.cue.stage.pickup');
    layer.caption('caption.cue.stage.place');
    expect(layer.el.childElementCount).toBe(2);
    expect(layer.el.textContent).toContain('The goat bleats.');
    expect(layer.el.textContent).toContain('(set down)');
    layer.destroy();
  });

  it('caps the visible chip count the same way for a mix of both kinds', () => {
    const layer = createCaptionLayer();
    layer.caption('feedback.ladder.strategic-hint');
    layer.captionText('One.');
    layer.captionText('Two.');
    layer.captionText('Three.');
    expect(layer.el.childElementCount).toBe(3);
  });
});
