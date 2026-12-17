/**
 * World feel values — now sourced from the tuning registry (tuning.feel.world),
 * with the feel and learning constants kept apart. This module keeps the
 * world-local sound-patch mapping
 * (pending AnimalView.soundCue contract addition) and re-exports the tuning
 * group under the name world code already imports.
 */

import { feel } from '@tuning/index'

export const worldFeel = {
  ...feel.world,
  /** The light of each part of the day, kept with the rest of the lighting. */
  dayPhaseLight: feel.lighting.dayPhases,
  /** Local WebAudio patch ids the world emits via its sound hook. */
  // NOTE: should come from the animal registry (AnimalDef.soundCue) — the
  // frozen AnimalView carries no soundCue field; contract change requested.
  soundPatchBySpecies: {
    goat: 'goat-bleat',
    rabbit: 'rabbit-pip',
    chicken: 'chicken-cluck',
    cockerel: 'cockerel-crow',
    chick: 'chick-peep',
    duck: 'duck-quack',
    sheep: 'sheep-baa', donkey: 'donkey-bray', 'guinea-pig': 'guinea-wheek',
  } as Record<string, string>,
  soundCoinDrop: 'coin-drop',
} as const

export type DayPhaseLightGrade =
  (typeof worldFeel.dayPhaseLight)[keyof typeof worldFeel.dayPhaseLight]
