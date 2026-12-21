import type { StringCatalogue } from '../index';

export const freightStrings: StringCatalogue = {
  'rail.play.packOrder': { text: 'Pack a delivery order' },
  'freight.count': { text: 'Count the parcels on the delivery note. Load that many.' },
  'freight.addition': { text: 'One order needs {a} parcels and another needs {b}. Load both orders.' },
  'freight.subtraction': {
    text: 'There are {start} parcels. Keep {taken} here for the station. Load the rest.',
  },
  'freight.missing-part': {
    text: 'They need {capacity} parcels and already have {have}. Send just the missing parcels.',
  },
  'freight.equal-groups': {
    text: 'The order is for {groups} bundles of {perGroup} parcels. Load that many parcels.',
  },
  'freight.equal-sharing': {
    text: 'Share {total} parcels equally between {groups} trains. Load just this train’s share.',
  },
  'freight.grouping': {
    text: 'Pack {total} items in parcels of {perGroup}. Load one parcel for every full group.',
  },
  'freight.guide': { text: 'Tap a crate to load it. Each holds up to {limit}. Empty crates stay here.' },
  'freight.note': { text: 'Delivery note' },
  'freight.row': { text: 'Group {n} · {amount} parcels' },
  'freight.piece': { text: 'Parcel' },
  'freight.add': { text: 'Load {amount} into crate {n}. It holds {used} so far.' },
  'freight.less': { text: 'Take one out of crate {n}' },
  'freight.amount': { text: 'Lift {amount} at a time' },
  'freight.empty': { text: 'Empty wagon' },
  'freight.check': { text: 'Send this load' },
  'freight.loaded': { text: 'On board · {sum}' },
  'freight.space': { text: 'Only {n} spaces left in this crate. Choose a smaller lift or another crate.' },
  'freight.full': { text: 'That crate is full. Pick another crate.' },
  'freight.undo': { text: 'Undo lift' },
  'freight.zero': { text: 'No parcels needed. The wagon can travel empty.' },
  'freight.show': { text: 'Load {n} parcels altogether. You choose which crates to use.' },
  'freight.receipt': { text: '{n} parcels aboard · {crates} crates' },
  'freight.short': { text: 'The wagon has {n}. It needs more. {hint}' },
  'freight.over': { text: 'The wagon has {n}. Take some off with the minus buttons. {hint}' },
  'freight.bundles': { text: 'That is the number of bundles. Count the {n} parcels inside each one.' },
};
