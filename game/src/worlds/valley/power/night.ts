import type { Brief, Plan } from '../bay/glasshouse/types';
import {
  beltCheck,
  chargeCheck,
  chargeRun,
  chargeSpec,
  restCheck,
  rideCheck,
  rideRun,
  rideSpec,
  steadyCheck,
  walkCheck,
  walks,
  walkSpec,
} from './night-model';
import { chargingFrame, rideFrame, walkFrame } from './night-village';
import { beltFrame, restFrame, steadyFrame } from './night-factory';

export const night: Record<string, Brief> = {
  PO07: {
    title: 'Catch the sunny surplus',
    skill: 'energy',
    initial: () => ({ charge: 0, fountain: 0 }),
    check: chargeCheck,
    hint: (bench) => {
      const spec = chargeSpec(bench.round, bench.level);
      return bench.plan.charge ? 'Check what remains after the house and bank.' : `Count the gaps beside the ${spec.start} green cells.`;
    },
    frame: chargingFrame,
  },
  PO08: {
    title: 'Save a way home',
    skill: 'energy',
    initial: () => ({ reserve: 0, rides: 0 }),
    check: rideCheck,
    hint: (bench) =>
      bench.plan.reserve ? 'Group the free cells into whole rides.' : 'Hold one cell for each lamp.',
    frame: rideFrame,
  },
  PO09: {
    title: 'Light both ways',
    skill: 'sums',
    initial: () => ({ north: 0, south: 0, shortcut: 0, order: 0 }),
    check: walkCheck,
    hint: ({ plan }) => plan.north && plan.south ? 'Count a shared arch only once.' : 'Try an outer lane or a branch from the middle.',
    frame: walkFrame,
  },
  PO10: {
    title: 'Size the steady supply',
    skill: 'groups',
    initial: () => ({ rings: 0 }),
    optionalFields: { sockets: 0 },
    check: steadyCheck,
    hint: () =>
      'Find the busiest hour. Two squares come from each ring in every hour. Lay enough pairs to cover even that tall column.',
    frame: steadyFrame,
  },
  PO11: {
    title: 'Take turns on the belts',
    skill: 'time',
    initial: () => ({ first: 0, second: 0 }),
    check: beltCheck,
    hint: ({ plan, tested }) => {
      if (!plan.first || !plan.second) return 'Choose one start on each belt.';
      if (tested) return 'Move one start. Its drying hour moves too.';
      return 'Add the two loads in each hour.';
    },
    frame: beltFrame,
  },
  PO12: {
    title: 'Give a ring a rest',
    skill: 'energy',
    initial: () => ({ rest: 0, connected: 0 }),
    check: restCheck,
    hint: ({ plan, tested }) => {
      if (!plan.rest) return 'One ring makes 2. Compare green supply with gold need.';
      if (!plan.connected) return 'The bank can cover a gap if you switch it on.';
      return tested ? 'Can the stored cells cover the gap in that hour?'
        : 'Add spare cells. Subtract any shortfall as you go.';
    },
    frame: restFrame,
  },
};

// Accepted standalone village-bank snapshots. Linked-day scheduling may use
// these only if its actual starting bank matches; replays never mint charge.
export function nightBankResult(
  id: string,
  plan: Plan,
  round: number,
  level: number,
): { start: number; end: number } | undefined {
  if (!night[id]?.check(plan, round, level).ok) return;
  if (id === 'PO07') {
    const spec = chargeSpec(round, level);
    return { start: spec.start, end: chargeRun(plan, spec).stored };
  }
  if (id === 'PO08') {
    const spec = rideSpec(round, level);
    return { start: spec.start, end: rideRun(plan, spec).stored };
  }
  if (id === 'PO09') {
    const spec = walkSpec(round, level);
    return { start: spec.start, end: walks(plan, spec).stored };
  }
}
