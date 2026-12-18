import type { StringCatalogue } from '../index';

/** Cross-cutting strings. Each area adds its own file alongside this one. */
export const common: StringCatalogue = {
  'common.brand': { text: 'Proovit' },
  'common.game.title': { text: 'Little Acres' },
  'common.game.subtitle': { text: 'a Proovit game' },
  'common.action.continue': { text: 'Continue', iconId: 'arrow-right' },
  'common.action.back': { text: 'Back', iconId: 'arrow-left' },
  'common.action.done': { text: 'Done', iconId: 'check' },
  'common.action.stop': { text: 'Stop and save', iconId: 'moon' },
  'common.action.hint': { text: 'Help me', iconId: 'lantern' },
  'common.action.hear': { text: 'Hear it', iconId: 'sound' },
  'common.welcome.back': { text: "Welcome back. Everyone's been resting." },
  'common.saved.quiet': { text: 'Everything is saved. See you another time.' },
  'common.refusal.ok': { text: 'All right. We can do something else.' },
  'common.fullscreen.return': { text: 'Return to fullscreen', iconId: 'expand' },
};
