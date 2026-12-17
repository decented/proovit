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
    text: 'You can keep the farm on this device. Add it?',
    iconId: 'home',
  },
  // Quiet decline for the install offer — dismisses it for this session.
  'app.install.notNow': {
    text: 'Not now',
    iconId: 'cross-soft',
  },

  // Storage health (parent area only; soft cap / low space — calm, factual).
  'app.storage.lowSpace': {
    text: 'This device is getting low on saving space.',
    iconId: 'box',
  },
  'app.storage.notPersistent': {
    text: 'Saves live in this browser. Clearing browser data would clear the farm too.',
    iconId: 'box',
  },
}
