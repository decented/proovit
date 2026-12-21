import type { StringCatalogue } from '../index';

export const orderPiecesStrings: StringCatalogue = {
  'orderPieces.bolt': { text: 'bolt' },
  'orderPieces.cog': { text: 'cog' },
  'orderPieces.lamp': { text: 'light' },
  'orderPieces.ticket': { text: 'ticket' },
  'orderPieces.parcel': { text: 'parcel' },
  'orderPieces.seed': { text: 'seed' },
  'orderPieces.passenger': { text: 'passenger' },
  'orderPieces.girder': { text: 'girder' },
  'orderPieces.piece': { text: 'piece' },
  'orderPieces.count.help': { text: 'Tap each one to mark it.' },
  'orderPieces.addition.help': { text: 'Tap the spaces to add more.' },
  'orderPieces.missing-part.help': { text: 'Tap the empty spaces to fill them.' },
  'orderPieces.subtraction.help': { text: 'Tap a piece to take it away.' },
  'orderPieces.mark': { text: 'Mark this {item}', iconId: 'check' },
  'orderPieces.add': { text: 'Put a {item} here', iconId: 'plus' },
  'orderPieces.take': { text: 'Take this {item} away', iconId: 'minus' },
  'orderPieces.present': { text: '{item} in tray' },
  'orderPieces.absent': { text: 'Empty space' },
  'orderPieces.loose': { text: 'Loose pieces · {n}' },
  'orderPieces.round': { text: 'One each', iconId: 'plus' },
  'orderPieces.undo': { text: 'Undo', iconId: 'undo' },
  'orderPieces.clear': { text: 'Start again', iconId: 'replay' },
  'orderPieces.check': { text: 'Check my work', iconId: 'check' },
};

for (const [kind, singular, plural] of [
  ['bolt', 'tray', 'trays'],
  ['parcel', 'bundle', 'bundles'],
  ['seed', 'box', 'boxes'],
  ['ticket', 'strip', 'strips'],
] as const) {
  const label = singular[0]!.toUpperCase() + singular.slice(1);
  const prefix = 'orderPieces.' + kind + '.';
  orderPiecesStrings[prefix + 'equal-groups.help'] = { text: `Tap ${plural} to count in groups. How many pieces in all?` };
  orderPiecesStrings[prefix + 'equal-sharing.help'] = { text: `Tap a ${singular} to give it one more.` };
  orderPiecesStrings[prefix + 'grouping.help'] = { text: `Load the ${singular}, then pack it.` };
  orderPiecesStrings[prefix + 'tray'] = { text: `${label} {n}` };
  orderPiecesStrings[prefix + 'collect'] = { text: `Collect ${singular} {n} with {amount} pieces`, iconId: 'box' };
  orderPiecesStrings[prefix + 'give'] = { text: `Add to ${singular} {n}`, iconId: 'plus' };
  orderPiecesStrings[prefix + 'share'] = { text: `${label} {n} has {amount} pieces. Add one more.`, iconId: 'plus' };
  orderPiecesStrings[prefix + 'loading'] = { text: `Loading ${singular}` };
  orderPiecesStrings[prefix + 'loaded'] = { text: `{amount} of {capacity} in the ${singular}` };
  orderPiecesStrings[prefix + 'fill'] = { text: `Fill ${singular}`, iconId: 'plus' };
  orderPiecesStrings[prefix + 'pack'] = { text: `Pack ${singular}`, iconId: 'box' };
  orderPiecesStrings[prefix + 'packed'] = { text: `Packed ${plural}` };
  orderPiecesStrings[prefix + 'full'] = { text: `A full ${singular}` };
  orderPiecesStrings[prefix + 'collected'] = { text: `Collected {n} of {groups} ${plural}` };
  orderPiecesStrings[prefix + 'marked'] = { text: `You counted the ${plural}. Each one holds {perGroup}. Try counting the pieces inside.` };
}
