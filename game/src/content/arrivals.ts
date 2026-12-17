/**
 * Who arrives next, in order (progression slice 1). Arrivals come through
 * mornings of care, never through maths results: at most one a morning,
 * each counted from the one before (waits in `feel.arrivals`).
 *
 * Each step names a species and the herd it brings that pen up to. A step
 * already met (an existing farm already has its rabbit) is passed over; a step whose
 * species does not exist yet is skipped until it does.
 */

import type { ArrivalStep } from '@core/economy/arrivals';

export const arrivalQueue: readonly ArrivalStep[] = [
  // Slice 2: ten chicks in the brooder beside the hen house, the first
  // arrival on a new farm (about the third morning of care). On an older
  // farm with a planned hutch, they come once the hutch is built.
  { speciesId: 'chick', herd: 10 },
  { speciesId: 'rabbit', herd: 1 },
  { speciesId: 'goat', herd: 2 },
  { speciesId: 'guinea-pig', herd: 1 },
  { speciesId: 'sheep', herd: 3, large: true },
  { speciesId: 'donkey', herd: 2, large: true },
  // The cockerel, last in the queue: the first to join the hens, before any
  // hen companion. One, never more.
  { speciesId: 'cockerel', herd: 1 },
];

/**
 * After the queue, companions: one more animal in one pen at a time, taking
 * the pens in turn, until each holds its registry `count`. Hen companions are
 * hens; the cockerel has already come at the end of the queue.
 */
export const companionCycle: readonly string[] = ['chicken', 'rabbit', 'goat', 'guinea-pig'];
