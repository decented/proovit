import { pastureAnimalPaths } from '../../animalIcons';
/**
 * Piece factory (brief D4): uniform draggable pieces >= pieceSizePx, equal
 * things look equal — no decorative variation within a class in learning
 * mode. Pieces are buttons so keyboard focus and Enter/Space selection work
 * without extra wiring (interaction.ts handles the events).
 */

import type { StringKey } from '@core/types';
import { feel } from '@tuning/index';
import type { MinigameHost } from '../contract';
import { catalogue } from '@content/strings/index';
import { iconSvg } from './icons';
import { itemArt } from './item-art';

export type PieceClass = 'feed' | 'neutral' | 'egg' | 'scoop' | 'straw' | 'pack';

/**
 * Uniform inline-SVG face per piece — identical for every instance. Item
 * pieces are drawn from the shared item-art source by ITEM KIND (so a carrot
 * is the same carrot in every view); the class only picks the legacy kind
 * when a caller supplies no `kind`.
 */
const CLASS_KIND: Record<Exclude<PieceClass, 'pack'>, string> = {
  feed: '',
  egg: 'egg',
  scoop: 'scoop',
  straw: 'straw-bundle',
  neutral: 'neutral',
};

function pieceArt(cls: PieceClass, kind: string | undefined, packSize?: number): string {
  const p = feel.palette;
  if (kind !== undefined) return itemArt(kind);
  if (cls === 'pack') {
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l1 12H5L6 8z" fill="${p.woodLight}" stroke="${p.woodDark}" stroke-width="1.5"/><text x="12" y="17" text-anchor="middle" font-size="8" font-weight="700" fill="${p.uiInk}">${packSize ?? ''}</text></svg>`;
  }
  return itemArt(CLASS_KIND[cls] ?? '');
}

export interface PieceOptions {
  /** Supply an id for pieces selected and placed through the shared controller. */
  id?: string;
  cls: PieceClass;
  /**
   * The item kind to draw (`'neutral'` at the fading rung). When given it
   * wins over `cls`, so each kind is its own picture.
   */
  kind?: string;
  labelKey: StringKey;
  labelSlots?: Record<string, string | number>;
  host: MinigameHost;
  packSize?: number;
}

export function createPiece(opts: PieceOptions): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mg-piece';
  // The themed rungs show the thing itself, large, with no tile behind it; the
  // neutral rung (N-20) keeps its plain counter on the plain tile.
  if (opts.cls !== 'neutral' && opts.cls !== 'pack' && opts.kind !== 'neutral' && opts.kind !== 'token') {
    btn.classList.add('mg-piece--item');
  }
  if (opts.id !== undefined) {
    btn.dataset.mgPiece = opts.id;
    btn.setAttribute('aria-pressed', 'false');
  }
  btn.setAttribute('aria-label', opts.host.t(opts.labelKey, opts.labelSlots));
  btn.innerHTML = pieceArt(opts.cls, opts.kind, opts.packSize);
  opts.host.audio.attachHoldToHear(btn, opts.labelKey, opts.labelSlots);
  return btn;
}

/** Simple 2D portrait card with an inline SVG animal face (palette-true). */
export function createAnimalCard(
  host: MinigameHost,
  species: string,
  name: string,
): HTMLElement {
  const p = feel.palette;
  const card = document.createElement('div');
  card.className = 'mg-animal-card';
  // TODO(feel): charm pass on these faces (proportions, expressions).
  let face: string;
  switch (species) {
    case 'sheep':
    case 'donkey':
    case 'guinea-pig':
      face = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${pastureAnimalPaths[species]}" fill="${p.goatCream}" stroke="${p.uiInk}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      break;
    case 'goat':
      face = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7L4 3M17 7l3-4" fill="none" stroke="${p.goatBrown}" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="13" r="8" fill="${p.goatCream}" stroke="${p.goatBrown}" stroke-width="1.5"/><circle cx="9" cy="12" r="1" fill="${p.uiInk}"/><circle cx="15" cy="12" r="1" fill="${p.uiInk}"/><path d="M10 16c1 1 3 1 4 0" fill="none" stroke="${p.uiInk}" stroke-width="1.2" stroke-linecap="round"/></svg>`;
      break;
    case 'rabbit':
      face = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 8V2M15 8V2" fill="none" stroke="${p.rabbitGrey}" stroke-width="3" stroke-linecap="round"/><circle cx="12" cy="14" r="7" fill="${p.rabbitWhite}" stroke="${p.rabbitGrey}" stroke-width="1.5"/><circle cx="9.5" cy="13" r="1" fill="${p.uiInk}"/><circle cx="14.5" cy="13" r="1" fill="${p.uiInk}"/><path d="M11 16.5h2" stroke="${p.uiInk}" stroke-width="1.2" stroke-linecap="round"/></svg>`;
      break;
    case 'chicken':
    default:
      face = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5c0-2 2-3 3-1 1-2 3-1 3 1" fill="${p.chickenComb}"/><circle cx="12" cy="13" r="8" fill="${p.chickenWhite}" stroke="${p.woodDark}" stroke-width="1.5"/><circle cx="9.5" cy="12" r="1" fill="${p.uiInk}"/><circle cx="14.5" cy="12" r="1" fill="${p.uiInk}"/><path d="M12 14l2 1.5-2 1z" fill="${p.uiGentle}"/></svg>`;
      break;
  }
  card.innerHTML = face;
  const label = document.createElement('span');
  label.className = 'mg-label';
  label.textContent = name; // animal names are world data, not catalogue strings
  card.appendChild(label);
  const speciesKey = `minigame.animal.${species}`;
  host.audio.attachHoldToHear(card, speciesKey);
  return card;
}
