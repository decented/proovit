/**
 * The first-run tour, as data. Reordering, rewording or adding a beat happens
 * here and never touches engine code (architecture: content is data only).
 *
 * The gate beat deliberately carries a single line: it hands straight over to
 * `ui/overlays/gateWelcome.ts`, which already delivers the value-for-value
 * talk at exactly the right moment. Pip walks the child there; that overlay
 * does its existing job unchanged.
 */

import type { Beat } from '@core/session/onboarding';

export const onboardingBeats: readonly Beat[] = [
  {
    id: 'hello',
    lines: ['onboarding.hello.line1', 'onboarding.hello.line2'],
    trigger: 'immediate',
  },
  {
    id: 'animals',
    anchor: 'habitat:goat-pen',
    lines: ['onboarding.animals.line1', 'onboarding.animals.line2'],
    trigger: 'arrive',
  },
  {
    id: 'care-board',
    anchor: 'barn',
    lines: ['onboarding.careBoard.line1', 'onboarding.careBoard.line2'],
    trigger: 'arrive',
    unlocks: 'chores',
  },
  {
    id: 'first-chore',
    anchor: 'barn',
    lines: ['onboarding.firstChore.line1', 'onboarding.firstChore.line2'],
    trigger: 'interact',
  },
  {
    id: 'gate',
    anchor: 'valuebox',
    lines: ['onboarding.gate.line1'],
    trigger: 'phase',
    phase: 'gatesOpen',
    unlocks: 'gate',
  },
  {
    id: 'handover',
    lines: ['onboarding.handover.line1', 'onboarding.handover.line2'],
    trigger: 'afterBeat',
    afterBeat: 'gate',
    unlocks: 'all',
  },
];
