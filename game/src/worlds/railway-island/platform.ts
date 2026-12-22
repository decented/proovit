import type { Brief } from '../valley/bay/glasshouse/types';
import {
  accessibleCheck,
  bandCheck,
  loopCheck,
  passingCheck,
  seatCheck,
  seatInitial,
  tailCheck,
} from './platform-model';
import { loopFrame, passFrame, tailFrame } from './platform-signals';
import { bandFrame, boardingFrame, seatsFrame } from './platform-passengers';

export const platform: Record<string, Brief> = {
  RA07: {
    title: 'Choose the turning loop',
    skill: 'direction',
    initial: () => ({ first: 0, second: 0, exit1: 0, exit2: 0 }),
    check: loopCheck,
    hint: () =>
      'Look at the nose of the engine. Begin with the loop it is facing. The curve turns the nose halfway round, then the same main line takes it to the other loop.',
    frame: loopFrame,
  },
  RA08: {
    title: 'Wait for the tail',
    skill: 'length',
    initial: () => ({ advance: 0 }),
    check: tailCheck,
    hint: () =>
      'The white line must be behind the last axle. Compare the nose-to-axle length with how far the nose has already passed the line.',
    frame: tailFrame,
  },
  RA09: {
    title: 'Let the mail through',
    skill: 'time',
    initial: () => ({ farmTrack: 0, mailTrack: 0, release: 0 }),
    check: passingCheck,
    hint: () =>
      'Put the first arrival out of the way on the siding. The other train still occupies its block until the arrival stamp. Compare the two stamps before releasing.',
    frame: passFrame,
  },
  RA10: {
    title: 'Save seats together',
    skill: 'direction',
    initial: seatInitial,
    check: seatCheck,
    hint: () =>
      'Look at the bench outlines, not just the empty places. A solo passenger can swap seats with one of the friends.',
    frame: seatsFrame,
  },
  RA11: {
    title: 'Make a level boarding space',
    skill: 'capacity',
    initial: () => ({ folded: 0, plate: 0, wheel: 0, companion: 0, other: 0, extra: 0 }),
    check: accessibleCheck,
    hint: () =>
      'The folded bench is one wheelchair bay in place of two seats. Count that bay and the other two seats, then bridge the gap to the platform.',
    frame: boardingFrame,
  },
  RA12: {
    title: 'Two trains for the band',
    skill: 'sharing',
    initial: () => ({ selected: -1, g0: 0, g1: 0, g2: 0 }),
    check: bandCheck,
    hint: () =>
      'Keep each ticket strip whole. Try the smaller groups together on one four-place coach and put a group that does not fit on another.',
    frame: bandFrame,
  },
};
