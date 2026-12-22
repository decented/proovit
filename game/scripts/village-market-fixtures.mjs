export const jobs = [
  {
    id: 'VI01',
    wrong: [...Array(5).fill('VI01-bed-0'), ...Array(4).fill('VI01-bed-1'), ...Array(3).fill('VI01-bed-2')],
    repair: ['VI01-return-0-4', 'VI01-bed-2'],
    free: ['VI01-arches', 'VI01-arrange'],
  },
  {
    id: 'VI02',
    wrong: ['VI02-place-0', 'VI02-place-1', 'VI02-place-2', 'VI02-place-3'],
    repair: ['VI02-quarter', 'VI02-place-0', 'VI02-place-1', 'VI02-place-2', 'VI02-place-3'],
    free: ['VI02-fillings', 'VI02-picnic'],
  },
  {
    id: 'VI03',
    wrong: [...Array(6).fill('VI03-table-0'), ...Array(4).fill('VI03-table-1')],
    repair: ['VI03-return-0', 'VI03-table-1'],
    free: ['VI03-serve', 'VI03-bake'],
  },
  {
    id: 'VI04',
    wrong: ['VI04-item-1', 'VI04-item-2'],
    repair: ['VI04-item-0'],
    free: ['VI04-conduct', 'VI04-decor'],
  },
  {
    id: 'VI05',
    wrong: ['VI05-coin-20'],
    repair: ['VI05-back-20-0', 'VI05-coin-5', 'VI05-coin-10'],
    free: ['VI05-serve', 'VI05-restock'],
  },
  {
    id: 'VI06',
    wrong: ['VI06-bundle', ...Array(5).fill('VI06-single')],
    repair: [...Array(4).fill('VI06-return-singles'), 'VI06-bundle'],
    free: ['VI06-puppets', 'VI06-stories'],
  },
];
