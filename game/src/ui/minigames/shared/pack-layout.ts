/**
 * How a shelf of packs fits the screen (pack-shelf view, N-70). Pure, so it is
 * tested at phone and desk sizes without a browser.
 *
 * Packs stand in rows of five (5, 5, 2 for twelve), so twelve stay countable
 * at a glance: two full rows and two more. Each pack keeps its contents
 * visible; on a narrow screen a pack turns on its side (a 2 × 6 box becomes
 * 6 × 2) so five still fit across. The cell — one item's square — is as big
 * as the space allows, never smaller than `feel.packs.minCellPx`.
 */

import { feel } from '@tuning/index';
import type { PackStyle } from '@content/packs';

export interface PackLayout {
  /** One item's square, px. */
  cell: number;
  /** Packs per shelf row (five, or all of them when fewer). */
  perRow: number;
  /** Shelf rows. */
  rows: number;
  /** Contents laid out turned (cols ↔ rows) to stand narrow and tall. */
  turned: boolean;
  /** The contents grid as drawn (after turning). */
  gridRows: number;
  gridCols: number;
  /** One pack's outer size, px. */
  packW: number;
  packH: number;
  /** The whole shelf, px. */
  width: number;
  height: number;
}

/** A pack's outer size for a cell size: its contents grid plus its own frame. */
export function packSize(style: PackStyle, gridRows: number, gridCols: number, cell: number): { w: number; h: number } {
  const L = feel.packs;
  const gap = Math.max(2, Math.round(cell * L.cellGapRatio));
  const pad = Math.max(L.minPadPx, Math.round(cell * L.padRatio));
  const cols = style === 'trayAndOne' ? gridCols + 1 : gridCols;
  const w = cols * cell + (cols - 1) * gap + (style === 'trayAndOne' ? pad : 0) + 2 * pad;
  let h = gridRows * cell + (gridRows - 1) * gap + 2 * pad;
  // A box keeps room for its lid standing open behind it; a bag for its
  // gathered neck; a week for the day letters over its slots.
  if (style === 'box') h += Math.round(cell * L.lidRatio);
  if (style === 'bag') h += Math.round(cell * L.neckRatio);
  if (style === 'week') h += Math.round(cell * L.dayLabelRatio);
  return { w, h };
}

export function packLayout(
  style: PackStyle,
  grid: { rows: number; cols: number },
  packs: number,
  availW: number,
  availH: number,
): PackLayout {
  const L = feel.packs;
  const perRow = Math.min(L.perRow, Math.max(1, packs));
  const rows = Math.ceil(packs / perRow);
  const options = grid.rows === grid.cols ? [false] : [false, true];
  let best: PackLayout | null = null;
  for (const turned of options) {
    const gridRows = turned ? grid.cols : grid.rows;
    const gridCols = turned ? grid.rows : grid.cols;
    for (let cell = L.maxCellPx; cell >= L.minCellPx; cell--) {
      const { w, h } = packSize(style, gridRows, gridCols, cell);
      const width = perRow * w + (perRow - 1) * L.gapXPx;
      const height = rows * h + (rows - 1) * L.gapYPx;
      if (width <= availW && height <= availH) {
        if (!best || cell > best.cell) best = { cell, perRow, rows, turned, gridRows, gridCols, packW: w, packH: h, width, height };
        break;
      }
    }
  }
  if (best) return best;
  // Nothing fits at the smallest cell: keep it, turned if that is narrower,
  // and let the shelf scroll rather than shrink the eggs past countable.
  const turned = grid.rows < grid.cols && availW < availH;
  const gridRows = turned ? grid.cols : grid.rows;
  const gridCols = turned ? grid.rows : grid.cols;
  const cell = L.minCellPx;
  const { w, h } = packSize(style, gridRows, gridCols, cell);
  return {
    cell, perRow, rows, turned, gridRows, gridCols, packW: w, packH: h,
    width: perRow * w + (perRow - 1) * L.gapXPx,
    height: rows * h + (rows - 1) * L.gapYPx,
  };
}

/**
 * The equation bridge's dot size for `groups` groups of `size` dots, so every
 * group fits in `availW` × the bridge's share of `availH` (the caption, the
 * equation and its words take the rest). Mirrors the `.ps-bridge` CSS in the
 * view: a group is five dots wide, padded by 0.6 of a dot, its number 1.6.
 */
export function bridgeDotPx(groups: number, size: number, availW: number, availH: number): number {
  const L = feel.packs;
  const dotRows = Math.ceil(size / 5);
  const roomH = availH * L.bridgeShare;
  for (let d = L.bridgeDotMaxPx; d > L.bridgeDotMinPx; d--) {
    const gw = 5 * d + 4 * 0.4 * d + 1.2 * d + 4;
    const gh = dotRows * d + (dotRows - 1) * 0.4 * d + 0.4 * d + 1.6 * d * 1.25 + 1.2 * d + 4;
    const perRow = Math.max(1, Math.floor((availW + L.bridgeGapPx) / (gw + L.bridgeGapPx)));
    const rows = Math.ceil(groups / perRow);
    if (rows * gh + (rows - 1) * L.bridgeGapPx <= roomH) return d;
  }
  return L.bridgeDotMinPx;
}
