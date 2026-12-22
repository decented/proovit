export const jobs = [
  {
    id: 'FA01',
    wrong: ['FA01-ration-more', 'FA01-ration-more', ...Array(4).fill('FA01-bowls-more')],
    repair: ['FA01-ration-more', 'FA01-ration-more', 'FA01-bowls-less', 'FA01-bowls-less'],
    free: ['FA01-cart', 'FA01-extra'],
  },
  {
    id: 'FA02',
    wrong: ['FA02-basket-0', 'FA02-basket-1', 'FA02-basket-0', 'FA02-basket-1'],
    repair: ['FA02-basket-1', 'FA02-basket-2', 'FA02-basket-0', 'FA02-basket-2'],
    free: ['FA02-tunnel', 'FA02-hide'],
  },
  {
    id: 'FA03',
    wrong: ['FA03-bag-0', 'FA03-bag-2'],
    repair: ['FA03-bag-0', 'FA03-bag-1', 'FA03-spare-more'],
    free: ['FA03-seal', 'FA03-mixer'],
  },
  { id: 'FA04', wrong: ['FA04-draw'], repair: ['FA04-draw'], free: ['FA04-water', 'FA04-boat'] },
  { id: 'FA05', wrong: ['FA05-height-75'], repair: ['FA05-height-70'], free: ['FA05-wheel', 'FA05-duck'] },
  {
    id: 'FA06',
    wrong: ['FA06-mark-2', 'FA06-partition-2', 'FA06-mark-5'],
    repair: ['FA06-mark-6'],
    free: ['FA06-taps', 'FA06-streams'],
  },
];
