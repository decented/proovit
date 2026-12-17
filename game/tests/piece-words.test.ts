/**
 * Item wording for the mucking-out materials.
 *
 * The catalogue already carries `minigame.piece.straw-bundle` and its plural,
 * but the lookup only recognises a fixed set of item kinds — so the mucking
 * minigames fell through to the generic "pieces"/"One of them" and the
 * authored straw wording was unreachable.
 */

import { describe, expect, it } from 'vitest';
import type { ValidatedTaskInstance } from '@core/types';
import { piecesWord, pieceLabelKey, pieceClassFor, pieceKindFor } from '@ui/minigames/shared/view-common';
import { minigames } from '@content/strings/en-GB/minigames';

/** Minimal task carrying just the item kind the helpers read. */
function taskWithItem(itemKind: string): ValidatedTaskInstance {
  return { scenarioBinding: { itemKind } } as unknown as ValidatedTaskInstance;
}

const host = { t: (key: string) => (minigames as Record<string, { text: string }>)[key]?.text ?? `??${key}` };

describe('mucking-out item wording', () => {
  it('calls straw bundles by name instead of "pieces"', () => {
    expect(piecesWord(host as never, taskWithItem('straw-bundle'))).toBe('bundles of straw');
  });

  it('labels a single straw bundle instead of "One of them"', () => {
    expect(pieceLabelKey(taskWithItem('straw-bundle'))).toBe('minigame.piece.straw-bundle');
  });

  it('names armfuls of bedding too', () => {
    expect(piecesWord(host as never, taskWithItem('bedding-bale'))).toBe('armfuls of straw');
    expect(pieceLabelKey(taskWithItem('bedding-bale'))).toBe('minigame.piece.bedding-bale');
  });

  it('draws bedding as a straw bundle (its own picture), never as feed or the plain counter', () => {
    expect(pieceClassFor(taskWithItem('straw-bundle'))).toBe('straw');
    expect(pieceClassFor(taskWithItem('bedding-bale'))).toBe('straw');
    expect(pieceKindFor(taskWithItem('straw-bundle'))).toBe('straw-bundle');
    expect(pieceKindFor(taskWithItem('bedding-bale'))).toBe('bedding-bale');
  });

  it('still falls back to the generic word for an unknown item kind', () => {
    expect(piecesWord(host as never, taskWithItem('mystery'))).toBe('pieces');
  });
});
