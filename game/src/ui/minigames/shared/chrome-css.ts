/**
 * Paint for the minigames' buttons (N-77): the farm's own pills. Primary is
 * the barn-red pill with a barn-roof drop; secondary is the cream pill with a
 * wooden edge, as on every other screen (N-76). Only colour, edge and shape
 * live here, so each view keeps its own size and lettering.
 */

import { feel } from '@tuning/index';

type Palette = typeof feel.palette;

/** The wooden edge's underside: woodLight pulled towards woodDark. */
export function woodRim(p: Palette): string {
  return `color-mix(in srgb, ${p.woodLight} 70%, ${p.woodDark})`;
}

/** Primary: the chunky barn-red pill (white lettering, 5.1:1). */
export function pillPrimary(p: Palette): string {
  return `border-radius: 999px; border: 2px solid ${p.uiDoorAction}; background: ${p.uiDoorAction}; color: #ffffff;
  font-weight: 800; box-shadow: 0 4px 0 ${p.uiDoorFocus}, 0 8px 16px rgb(0 0 0 / 0.14);`;
}

/** Secondary: the cream pill with a wooden edge. */
export function pillSecondary(p: Palette): string {
  return `border-radius: 999px; border: 2px solid ${p.woodLight}; background: ${p.uiPanel}; color: ${p.uiInk};
  box-shadow: 0 3px 0 ${woodRim(p)};`;
}
