/**
 * App-services string entries — a catalogue FRAGMENT for the app services. These
 * entries are defined here and MUST be merged into the catalogue index
 * (src/content/strings/index.ts). Until merged, `t()` renders the visible
 * ⟦key⟧ marker so nothing ships silently.
 *
 * Tone: style guide §3 (short, warm, specific; no guilt, no urgency,
 * no school register).
 */

import type { StringCatalogue } from '../index'

export const appServicesStrings: StringCatalogue = {
  // Multi-tab guard — the shell shows this quiet notice in read-only tabs.
  'app.tabs.readOnly': {
    text: 'The farm is open in another window. You can watch from here.',
    iconId: 'home',
  },

  // Reversible-convenience adaptation offers (accessRoute.ts). Both are real
  // questions with real choices, declinable, per style guide §3.7.
  'access.offer.tapToPlace': {
    text: 'Want to tap things into place instead of dragging?',
    iconId: 'touch',
  },
  'access.offer.demonstration': {
    text: 'Want to see it shown once first?',
    iconId: 'replay',
  },

  // PWA install offer — shown by the shell only after progress exists,
  // phrased as an invitation, fully declinable.
  'app.install.offer': {
    text: 'Add Proovit to this device?',
    iconId: 'home',
  },
  // Quiet decline for the install offer — dismisses it for this session.
  'app.install.notNow': {
    text: 'Not now',
    iconId: 'cross-soft',
  },

  // Grown-ups can check local saves for all worlds. No keeper details here.
  'app.storage.title': { text: 'Saves in this browser', iconId: 'box' },
  'app.storage.checking': { text: 'Checking local storage…' },
  'app.storage.check': { text: 'Check storage again', iconId: 'replay' },
  'app.storage.available': { text: 'Local storage is available for all worlds.' },
  'app.storage.readOnly': { text: 'This window can only read saves. Return to the first Proovit window to make changes.' },
  'app.storage.unavailable': { text: 'We couldn’t reach local storage. Reopen Proovit in your usual browser and check again.' },
  'app.storage.persistent': {
    text: 'This browser has granted persistent storage to help keep saves when space runs low.',
  },
  'app.storage.notPersistent': {
    text: 'The browser may remove saves if it needs space.',
  },
  'app.storage.unknown': { text: 'This browser couldn’t confirm whether storage is persistent.' },
  'app.storage.noRequest': { text: 'You can’t request persistent storage here.' },
  'app.storage.ask': { text: 'Ask for persistent storage', iconId: 'box' },
  'app.storage.asking': { text: 'Asking the browser to keep local saves when space runs low…' },
  'app.storage.declined': { text: 'The browser didn’t confirm the request.' },
  'app.storage.usage': { text: 'About {percent}% of this site’s estimated storage is in use.' },
  'app.storage.underOne': { text: 'Less than 1% of this site’s estimated storage is in use.' },
  'app.storage.lowSpace': {
    text: 'This site is close to its storage limit. Check the space available in your browser.',
  },
  'app.storage.full': { text: 'The browser reports no space left for this site. New saves may fail.' },
  'app.storage.backup': {
    text: 'Clearing site data or closing a private window can remove saves. To make a copy, choose Keepers and backups in Sections.',
  },
}
