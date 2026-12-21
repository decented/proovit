import type { StringCatalogue } from '../index';
export const workStrings: StringCatalogue = {
  'work.visitors': { text: 'Four people are waiting. Save any extra tickets for later trains.' },
  'work.harvest': { text: 'Send the box to the garden. Each packet grows one plant of your choice.' },
  'work.sales': { text: 'On board · {n}   Spare tickets · {spare}' },
  'work.packets': { text: 'Seed packets ready to send · {n}' },
  'work.fastened': { text: 'Bolts fitted · {n}' },
  'work.wire': { text: 'Build an automatic signal' },
  'work.manifest': { text: '{place} · {items} packed in crates ({loads}).' },
  'work.list': { text: '{place} · Tickets used {used} · Saved for later {spare}' },
  'work.spares': { text: 'Tickets ready for your next passengers · {n}' },
  'work.total': { text: 'My number' },
  'work.more': { text: 'Add one', iconId: 'plus' },
  'work.less': { text: 'Take one away', iconId: 'minus' },
  'work.add': { text: '{sum} = ?' },
  'work.tooFew': { text: '{n} is too few. {hint}' },
  'work.tooMany': { text: '{n} is too many. {hint}' },
  'work.beds': { text: 'Choose a planting bed' },
  'work.place': { text: '{machine} · {side} · {plant}' },
  'work.left': { text: 'left' },
  'work.right': { text: 'right' },
  'work.empty': { text: 'empty' },
  'work.sow': { text: 'Seeds left · {n}' },
  'work.finish': { text: 'Keep playing' },
  'work.change': { text: 'Choose another plant' },
  'work.plant': { text: 'Plant seeds · {n}' },
  'work.continue': { text: 'Carry on', iconId: 'arrow-right' },
  'work.mill': { text: 'Bolt the gear in place' },
  'work.train': { text: 'Fasten the wheels' },
  'work.garden': { text: 'Fix the sprinkler' },
  'work.pack': { text: 'Fill the seed box' },
  'work.parts': { text: 'Parts for Robot Factory' },
  'work.seeds': { text: 'Seeds for Little Acres' },
  'work.produce': { text: 'Food for the village' },
  'work.tickets': { text: 'Stamp the tickets' },
  'work.hint.count': { text: 'Touch each piece once. Count as you go.' },
  'work.hint.addition': { text: 'Start with {a} and count on {b} more.' },
  'work.hint.subtraction': { text: 'Take away {taken} from {start}. Count what is left.' },
  'work.hint.missing-part': { text: 'Count the empty spaces, starting just after {have}.' },
  'work.hint.equal-groups': { text: 'Count on by {perGroup} for each set.' },
  'work.hint.equal-sharing': {
    text: 'Give one to each set in turn. Make sure every set gets the same number.',
  },
  'work.hint.grouping': { text: 'Make sets of {perGroup}. Count the full sets.' },
};
for (const [kind, noun] of Object.entries({
  bolt: 'bolts',
  seed: 'seed packets',
  parcel: 'parcels',
  ticket: 'tickets',
})) {
  const group =
    kind === 'ticket' ? 'strips' : kind === 'seed' ? 'boxes' : kind === 'parcel' ? 'bundles' : 'trays';
  const text: Record<string, string> = {
    count: 'How many ' + noun + ' are ready?',
    addition: 'Put {a} ' + noun + ' with {b} more. How many altogether?',
    subtraction:
      'We started with {start} ' + noun + '. Use {taken} for this job. How many are left in the store?',
    'missing-part': 'We need {capacity} ' + noun + '. We have {have}. How many more do we need?',
    'equal-groups':
      'There are {groups} ' + group + ' of {perGroup} ' + noun + '. How many ' + noun + ' altogether?',
    'equal-sharing': 'Share {total} ' + noun + ' equally between {groups} ' + group + '. How many in each?',
    grouping: 'Pack {total} ' + noun + ' into ' + group + ' of {perGroup}. How many full ' + group + '?',
  };
  for (const [relation, line] of Object.entries(text))
    workStrings['work.' + kind + '.' + relation] = { text: line };
}
