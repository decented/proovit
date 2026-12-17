/** Strings for the `tens-frame` minigame (view + task prompts). */

import type { StringCatalogue } from '../index'

/**
 * Nest-box bonds — number bonds / missing addend to 10 or 20. Keys:
 * `minigame.tensFrame.*` for the view chrome, `tasks.tensFrame.<family>.<slot>`
 * for the four chore fictions (style guide §3: farm-concrete invitations, no
 * "wrong/correct/score", British English, feedback names the arrangement).
 */
export const mgTensFrame: StringCatalogue = {
  // --- chrome (fallback prompt only — templates supply their own via
  // promptTextKey; this covers the rare miss) -----------------------------
  'minigame.tensFrame.prompt.missing': {
    text: 'How many more will fill it?',
    iconId: 'egg',
  },
  'minigame.tensFrame.commit': { text: 'That fills it', iconId: 'tick-circle' },
  'minigame.tensFrame.cell': { text: 'Empty spot {n}' },
  'minigame.tensFrame.given': { text: '{n} already in' },
  'minigame.tensFrame.count': { text: '{n}' },
  'minigame.tensFrame.delete': { text: 'Take one off', iconId: 'undo' },
  'minigame.tensFrame.notFull': { text: "That box isn't full yet." },

  // --- task prompts: egg box (egg-collection) -----------------------------
  'tasks.tensFrame.eggBox.missing': {
    text: 'The nest box takes {capacity} eggs. {have} eggs are already in. How many more will fill it?',
    iconId: 'egg',
  },

  // --- task prompts: feed tray (feeding) -----------------------------------
  'tasks.tensFrame.feedTray.missing': {
    text: 'The feed tray takes {capacity} scoops. {have} scoops are already on it. How many more will fill it?',
    iconId: 'feed-bucket',
  },

  // --- task prompts: bottle crate (water) ----------------------------------
  'tasks.tensFrame.bottleCrate.missing': {
    text: 'The bottle crate takes {capacity} cups. {have} cups are already in. How many more will fill it?',
    iconId: 'water-drop',
  },

  // --- task prompts: straw rack (mucking-out) ------------------------------
  'tasks.tensFrame.strawRack.missing': {
    text: 'The straw rack takes {capacity} bundles. {have} bundles are already up. How many more will fill it?',
    iconId: 'broom',
  },
}
