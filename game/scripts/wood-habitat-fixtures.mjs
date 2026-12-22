export const jobs = [
  {
    id: 'WI07',
    wrong: ['WI07-pour-can', 'WI07-pour-can', 'WI07-pour-can'],
    repair: ['WI07-scoop', 'WI07-scoop'],
    free: ['WI07-launch', 'WI07-lily-course'],
  },
  {
    id: 'WI08',
    wrong: Array(6).fill('WI08-open-sluice'),
    repair: ['WI08-return'],
    free: ['WI08-paddle', 'WI08-petal'],
  },
  {
    id: 'WI09',
    wrong: ['WI09-screen', 'WI09-peg-up'],
    repair: ['WI09-peg-down', 'WI09-peg-down'],
    free: ['WI09-move-screen', 'WI09-compare'],
  },
  {
    id: 'WI10',
    wrong: ['WI10-cell-1', 'WI10-cell-6'],
    repair: ['WI10-cell-1', 'WI10-cell-5'],
    free: ['WI10-follow', 'WI10-pool'],
  },
  {
    id: 'WI11',
    wrong: [0, 1, 2, 3, 4, 5, 6, 8, 9].map((i) => `WI11-cell-${i}`),
    repair: ['WI11-cell-5'],
    free: ['WI11-bench', 'WI11-screen'],
  },
  {
    id: 'WI12',
    wrong: [
      ...[0, 1, 2, 3].map((i) => `WI12-cell-${i}`),
      'WI12-tool-2',
      ...[4, 5, 6, 7].map((i) => `WI12-cell-${i}`),
    ],
    repair: ['WI12-tool-1', 'WI12-cell-4', 'WI12-cell-8'],
    free: ['WI12-walk', 'WI12-hide'],
  },
];
