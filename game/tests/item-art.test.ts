/**
 * The shared item-art source: one flat, coloured picture per item KIND, so a
 * carrot is the same carrot in every 2D view (decision N-10). Pins that each
 * kind is its own picture, that the fading rung (N-20) still swaps every
 * kind for the one plain counter, that unknown kinds keep today's disc, that
 * identical items are identical (no per-call variation), and that no colour
 * is a literal outside `feel.palette`.
 */

import { describe, expect, it } from 'vitest';
import { feel } from '@tuning/index';
import { ART_KINDS, hasItemArt, itemArt } from '@ui/minigames/shared/item-art';

const NEUTRAL = itemArt('neutral');
const DISC = itemArt('dropping');
const paletteValues = new Set<string>(Object.values(feel.palette).map((v) => String(v).toLowerCase()));

describe('item art', () => {
  it('draws every listed kind as non-empty SVG', () => {
    for (const kind of ART_KINDS) {
      const svg = itemArt(kind);
      expect(svg.startsWith('<svg'), kind).toBe(true);
      expect(svg.length, kind).toBeGreaterThan(200);
      expect(hasItemArt(kind), kind).toBe(true);
    }
  });

  it('gives each distinct kind its own picture, different from the dot and the disc', () => {
    // straw-bundle and bedding-bale are one bale on purpose; every other kind differs.
    const kinds = ART_KINDS.filter((k) => k !== 'bedding-bale');
    const seen = new Set<string>();
    for (const kind of kinds) {
      const svg = itemArt(kind);
      expect(svg, kind).not.toBe(NEUTRAL);
      expect(svg, kind).not.toBe(DISC);
      expect(seen.has(svg), `${kind} duplicates another kind`).toBe(false);
      seen.add(svg);
    }
    expect(itemArt('bedding-bale')).toBe(itemArt('straw-bundle'));
    expect(itemArt('bale')).toBe(itemArt('straw-bundle'));
  });

  it('never draws water as feed or feed as water', () => {
    const p = feel.palette;
    for (const [water, colour] of [['water-scoop', p.water], ['jug', p.waterDeep]] as const) {
      const svg = itemArt(water);
      expect(svg, water).toContain(colour);
      expect(svg, water).not.toContain(p.feedPellet);
      expect(svg, water).not.toContain(p.straw);
    }
    for (const feed of ['scoop', 'carrot-piece', 'grain-handful']) {
      const svg = itemArt(feed);
      expect(svg, feed).not.toContain(p.water);
      expect(svg, feed).not.toContain(p.waterLight);
    }
  });

  it('keeps today\'s art for unchanged and unknown kinds', () => {
    for (const kind of ['dropping', 'bag', 'coin', 'stone', 'post', 'mystery', '', undefined]) {
      expect(itemArt(kind as string | undefined), String(kind)).toBe(DISC);
      expect(hasItemArt(kind as string | undefined), String(kind)).toBe(false);
    }
    expect(DISC).toContain(`r="8"`);
    expect(DISC).toContain(feel.palette.straw);
  });

  it('is the plain ink counter for every kind at the neutral rung', () => {
    for (const kind of [...ART_KINDS, 'dropping', 'mystery', undefined]) {
      expect(itemArt(kind as string | undefined, { neutral: true }), String(kind)).toBe(NEUTRAL);
    }
    expect(NEUTRAL).toContain('r="7"');
    expect(NEUTRAL).toContain(feel.palette.uiInk);
    expect(itemArt('token')).toBe(NEUTRAL);
  });

  it('is identical every time: no per-item variation', () => {
    for (const kind of ART_KINDS) expect(itemArt(kind), kind).toBe(itemArt(kind));
  });

  it('sizes the svg only when asked', () => {
    expect(itemArt('egg')).not.toContain(' width="');
    expect(itemArt('egg', { size: 40 })).toContain('width="40" height="40"');
  });

  it('uses only feel.palette colours', () => {
    for (const kind of [...ART_KINDS, 'neutral', 'dropping']) {
      const svg = itemArt(kind);
      const colours = [...svg.matchAll(/(?:fill|stroke)="(#[0-9a-fA-F]{3,8})"/g)].map((m) => m[1]!.toLowerCase());
      expect(colours.length, kind).toBeGreaterThan(0);
      for (const c of colours) expect(paletteValues.has(c), `${kind}: ${c} is not a palette colour`).toBe(true);
      expect(svg, kind).not.toMatch(/(?:fill|stroke)="(?!none|#)/);
    }
  });
});
