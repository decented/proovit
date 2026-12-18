import type { Mission } from '../contract'

export const missions = [
  {
    id: 'dig', nameKey: 'dino.dig.name', summaryKey: 'dino.dig.summary', successKey: 'dino.dig.success',
    iconId: 'shovel', itemKind: 'fossil', containerKind: 'pit',
    prompts: { count: 'dino.dig.count', addition: 'dino.dig.add', subtraction: 'dino.dig.take' },
    hints: { count: 'dino.dig.countHint', addition: 'dino.dig.addHint', subtraction: 'dino.dig.takeHint' },
    actions: { count: 'brush-each', addition: 'brush-each', subtraction: 'remove-each' },
  },
  {
    id: 'trail', nameKey: 'dino.trail.name', summaryKey: 'dino.trail.summary', successKey: 'dino.trail.success',
    iconId: 'walk', itemKind: 'track-tile', containerKind: 'trackway',
    prompts: { count: 'dino.trail.count', addition: 'dino.trail.add', 'missing-part': 'dino.trail.part' },
    hints: { count: 'dino.trail.countHint', addition: 'dino.trail.addHint', 'missing-part': 'dino.trail.partHint' },
    actions: { count: 'slide-measure', addition: 'slide-measure', 'missing-part': 'slide-measure' },
  },
  {
    id: 'skeleton', nameKey: 'dino.skeleton.name', summaryKey: 'dino.skeleton.summary', successKey: 'dino.skeleton.success',
    iconId: 'star', itemKind: 'bone', containerKind: 'frame-section',
    prompts: { count: 'dino.skeleton.count', 'equal-groups': 'dino.skeleton.product', grouping: 'dino.skeleton.group' },
    hints: { count: 'dino.skeleton.countHint', 'equal-groups': 'dino.skeleton.productHint', grouping: 'dino.skeleton.groupHint' },
    actions: { count: 'match-shapes', 'equal-groups': 'fit-matching-sets', grouping: 'fit-matching-sets' },
  },
  {
    id: 'gallery', nameKey: 'dino.gallery.name', summaryKey: 'dino.gallery.summary', successKey: 'dino.gallery.success',
    iconId: 'home', itemKind: 'fossil-cast', containerKind: 'tray',
    prompts: { count: 'dino.gallery.count', 'equal-sharing': 'dino.gallery.share', grouping: 'dino.gallery.group' },
    hints: { count: 'dino.gallery.countHint', 'equal-sharing': 'dino.gallery.shareHint', grouping: 'dino.gallery.groupHint' },
    actions: { count: 'sort-shapes', 'equal-sharing': 'one-to-each', grouping: 'fill-trays' },
  },
  {
    id: 'lab', nameKey: 'dino.lab.name', summaryKey: 'dino.lab.summary', successKey: 'dino.lab.success',
    iconId: 'catalogue', itemKind: 'fossil', containerKind: 'tray',
    prompts: { count: 'dino.lab.count', addition: 'dino.lab.add' },
    hints: { count: 'dino.lab.countHint', addition: 'dino.lab.addHint' },
    actions: { count: 'classify-evidence', addition: 'classify-evidence' },
  },
  {
    id: 'survey', nameKey: 'dino.survey.name', summaryKey: 'dino.survey.summary', successKey: 'dino.survey.success',
    iconId: 'book', itemKind: 'track-tile', containerKind: 'frame-section',
    prompts: { count: 'dino.survey.count', 'missing-part': 'dino.survey.part' },
    hints: { count: 'dino.survey.countHint', 'missing-part': 'dino.survey.partHint' },
    actions: { count: 'align-calipers', 'missing-part': 'align-calipers' },
  },
] as const satisfies readonly Mission[]
