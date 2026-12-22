import type { Brief, Plan } from '../bay/glasshouse/types';
import {
  clearingCheck,
  clearingInitial,
  clearingRun,
  clearingSpec,
  fillCheck,
  fillSpec,
  pathCheck,
  shadeCheck,
  shadeSpec,
  streamCheck,
  streamSpec,
  turfCheck,
  turfInitial,
} from './habitat-model';
import { fillFrame, shadeFrame, streamFrame } from './habitat-pools';
import { clearingFrame, pathFrame, turfFrame } from './habitat-garden';

export const habitat: Record<string, Brief> = {
  WI07: {
    title: 'Float the leaf boat',
    skill: 'capacity',
    initial: () => ({ added: 0 }),
    check: fillCheck,
    hint: (bench) => {
      const spec = fillSpec(bench.round, bench.level);
      return `Start counting at the existing ${spec.start} L mark. Count the spaces up to the release mark, rather than pouring the whole target.`;
    },
    frame: fillFrame,
  },
  WI08: {
    title: 'Share a single stream',
    skill: 'capacity',
    initial: () => ({ moved: 0, channel: 0 }),
    check: streamCheck,
    hint: (bench) => {
      const spec = streamSpec(bench.round, bench.level);
      return `Each litre below must come from above. Count the extra water the lower ledge needs, then see whether at least ${spec.upperMin} L remain above.`;
    },
    frame: streamFrame,
  },
  WI09: {
    title: 'What will the shade save?',
    skill: 'capacity',
    initial: (round, level) => ({ shade: 0, prediction: shadeSpec(round, level).start }),
    check: shadeCheck,
    hint: () =>
      'Water is lost, not added. The screen reduces the amount lost. Count down from the starting mark by the smaller loss.',
    frame: shadeFrame,
  },
  WI10: {
    title: 'Make a flower path',
    skill: 'direction',
    initial: () => ({ a: -1, b: -1 }),
    check: pathCheck,
    hint: () =>
      'Follow the edges of squares from the first clump. Corners that only meet at a point do not join the path.',
    frame: pathFrame,
  },
  WI11: {
    title: 'Measure the shade under the oak',
    skill: 'area',
    initial: turfInitial,
    check: turfCheck,
    hint: () =>
      'Count the shaded squares in each row. Add those row counts, leaving out the square filled by the trunk.',
    frame: turfFrame,
  },
  WI12: {
    title: 'Leave room for the light',
    skill: 'fraction',
    initial: (round, level) => clearingInitial(clearingSpec(round, level)),
    check: clearingCheck,
    hint: () =>
      'Split the whole clearing into equal-sized parts for the denominator. Choose the stated number of those parts for each kind of plant.',
    frame: clearingFrame,
  },
};

// A nursery preview can propose plants for the original habitat spots. A
// caller still asks the keeper where to place them and preserves occupied spots.
export function nurseryProposal(plan: Plan, round: number, level: number) {
  const run = clearingRun(plan, clearingSpec(round, level));
  if (!run.ok) return undefined;
  return { flowers: Math.min(3, Math.ceil(run.flowers / 2)), hazel: run.hazels > 0 ? 1 : 0 };
}
