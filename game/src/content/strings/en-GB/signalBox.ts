import type { StringCatalogue } from '../index';

export const signalStrings: StringCatalogue = {
  'signalBox.title': { text: 'Repair the signal', iconId: 'lantern' },
  'signalBox.route': { text: '{from} to {to} · {minutes} minutes' },
  'signalBox.help': {
    text: 'Fit strips of lights along the railway. Each light covers five minutes of the journey. Use any strips that fit.',
  },
  'signalBox.section': { text: '{minutes} min', audioText: '{minutes} minutes' },
  'signalBox.tray': { text: 'Spare light strips' },
  'signalBox.add': { text: 'Fit a {minutes}-minute strip', iconId: 'plus' },
  'signalBox.piece': { text: '{minutes} min', audioText: '{minutes} minutes' },
  'signalBox.remaining': { text: '{wired} of {total} minutes connected. {remaining} minutes left to wire.' },
  'signalBox.overrun': {
    text: 'That {piece}-minute strip will not fit. There are only {remaining} minutes left. Try a shorter strip.',
  },
  'signalBox.ready': { text: 'Connected all {total} minutes. Every light is on. Clear the signal!' },
  'signalBox.undo': { text: 'Undo last strip', iconId: 'undo' },
  'signalBox.cancel': { text: 'Back', iconId: 'arrow-left' },
  'signalBox.finish': { text: 'Clear the signal', iconId: 'check' },
};
