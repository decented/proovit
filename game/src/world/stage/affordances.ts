/**
 * Scaffold → stage affordance mapping (design §4.5).
 *
 * Physical affordances leak answers more readily than dashed outlines do: a
 * crate moulded with exactly three scoop-shaped depressions tells the child the
 * group size before they have reasoned about it. This is the 3D descendant of
 * the DOM view's ghost slots, and it must stay under the same scaffold control.
 *
 * Every capacity cue on the stage passes through here. When a new affordance is
 * added — a fill gauge, a weight indicator, a shadow that hints at the target —
 * it belongs in this mapping, with a case in `tests/stage-affordances.test.ts`.
 */

import type { ScaffoldProfile } from '@core/types';
import type { StageAffordanceProfile } from './types';

export function affordancesFor(scaffolds: ScaffoldProfile): StageAffordanceProfile {
  const capacityCue: StageAffordanceProfile['capacityCue'] =
    scaffolds.ghostSlots === 'full' ? 'slots' : scaffolds.ghostSlots === 'boundaries' ? 'walls' : 'none';

  return {
    capacityCue,
    snap: scaffolds.snapMode,
    // The running "1 of 3" count restates the capacity, so it belongs with the
    // slots rather than with the container walls.
    showFillCount: scaffolds.ghostSlots === 'full',
  };
}
