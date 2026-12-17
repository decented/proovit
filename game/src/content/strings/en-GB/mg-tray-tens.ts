/** Strings for the `tray-tens` minigame (view + task prompts). */

import type { StringCatalogue } from '../index'

/**
 * Packing-bench place value — trays of ten. Keys: `minigame.trayTens.*` for
 * the view chrome, `tasks.trayTens.<family>.<slot>` for the four chore
 * fictions across three families (pack, teens, compare) — style guide §3:
 * farm-concrete invitations, no "wrong/correct/score", British English,
 * feedback names the arrangement, never the child.
 */
export const mgTrayTens: StringCatalogue = {
  // --- chrome (fallback prompts; templates supply their own) --------------
  'minigame.trayTens.prompt.decompose': {
    text: 'Pack them into trays of ten, then say what is left over.',
    iconId: 'box',
  },
  'minigame.trayTens.prompt.compose': {
    text: 'How many is that altogether?',
    iconId: 'box',
  },
  'minigame.trayTens.commit': { text: 'Pack it up', iconId: 'tick-circle' },
  'minigame.trayTens.fillTray': { text: 'Fill a tray', iconId: 'plus' },
  'minigame.trayTens.emptyTray': { text: 'Empty a tray', iconId: 'minus' },
  'minigame.trayTens.addLoose': { text: 'Add one loose', iconId: 'plus' },
  'minigame.trayTens.takeLoose': { text: 'Take one loose', iconId: 'minus' },
  'minigame.trayTens.trays': { text: '{n} full trays' },
  'minigame.trayTens.loose': { text: '{n} loose' },
  'minigame.trayTens.given.total': { text: '{n} to pack' },
  'minigame.trayTens.given.pack': { text: '{trays} full trays and {loose} loose' },
  'minigame.trayTens.delete': { text: 'Take one off', iconId: 'undo' },
  'minigame.trayTens.notPacked': { text: "That's not what got packed." },
  'minigame.trayTens.nothingYet': { text: 'Nothing typed yet.' },

  // --- task prompts: eggs (egg-collection) ---------------------------------
  'tasks.trayTens.eggPack.trays': {
    text: 'The market van brought {total} eggs to pack. Fill trays of ten. How many full trays is that?',
    iconId: 'egg',
  },
  'tasks.trayTens.eggPack.loose': {
    text: 'The market van brought {total} eggs to pack. Fill trays of ten. How many will be left over?',
    iconId: 'egg',
  },
  'tasks.trayTens.eggPack.total': {
    text: '{trays} full trays and {loose} loose eggs are boxed up. How many eggs is that altogether?',
    iconId: 'egg',
  },
  'tasks.trayTens.eggTeens.loose': {
    text: '{total} eggs, with one full tray already set aside. How many loose ones are left?',
    iconId: 'egg',
  },
  'tasks.trayTens.eggTeens.total': {
    text: 'One full tray of eggs, and {loose} loose ones besides. How many eggs is that altogether?',
    iconId: 'egg',
  },
  'tasks.trayTens.eggCompare.bigger': {
    text: 'The near crate has {aTrays} full trays and {aLoose} loose eggs. The far crate has {bTrays} full trays and {bLoose} loose eggs. How many eggs are in the fuller crate?',
    iconId: 'egg',
  },

  // --- task prompts: feeding ------------------------------------------------
  'tasks.trayTens.feedPack.trays': {
    text: '{total} scoops are measured out. Bag them in tens. How many full bags is that?',
    iconId: 'feed-bucket',
  },
  'tasks.trayTens.feedPack.loose': {
    text: '{total} scoops are measured out. Bag them in tens. How many will be left over?',
    iconId: 'feed-bucket',
  },
  'tasks.trayTens.feedPack.total': {
    text: '{trays} full bags and {loose} loose scoops are measured. How many scoops is that altogether?',
    iconId: 'feed-bucket',
  },
  'tasks.trayTens.feedTeens.loose': {
    text: '{total} scoops, with one full bag already set aside. How many loose scoops are left?',
    iconId: 'feed-bucket',
  },
  'tasks.trayTens.feedTeens.total': {
    text: 'One full bag of scoops, and {loose} loose ones besides. How many scoops is that altogether?',
    iconId: 'feed-bucket',
  },
  'tasks.trayTens.feedCompare.bigger': {
    text: 'The morning batch has {aTrays} full bags and {aLoose} loose scoops. The afternoon batch has {bTrays} full bags and {bLoose} loose scoops. How many scoops are in the bigger batch?',
    iconId: 'feed-bucket',
  },

  // --- task prompts: water ----------------------------------------------------
  'tasks.trayTens.waterPack.trays': {
    text: '{total} cups are filled and waiting. Crate them in tens. How many full crates is that?',
    iconId: 'water-drop',
  },
  'tasks.trayTens.waterPack.loose': {
    text: '{total} cups are filled and waiting. Crate them in tens. How many will be left over?',
    iconId: 'water-drop',
  },
  'tasks.trayTens.waterPack.total': {
    text: '{trays} full crates and {loose} loose cups are filled. How many cups is that altogether?',
    iconId: 'water-drop',
  },
  'tasks.trayTens.waterTeens.loose': {
    text: '{total} cups, with one full crate already set aside. How many loose cups are left?',
    iconId: 'water-drop',
  },
  'tasks.trayTens.waterTeens.total': {
    text: 'One full crate of cups, and {loose} loose ones besides. How many cups is that altogether?',
    iconId: 'water-drop',
  },
  'tasks.trayTens.waterCompare.bigger': {
    text: 'The near trough has {aTrays} full crates and {aLoose} loose cups. The far trough has {bTrays} full crates and {bLoose} loose cups. How many cups are in the fuller trough?',
    iconId: 'water-drop',
  },

  // --- task prompts: mucking-out --------------------------------------------
  'tasks.trayTens.muckPack.trays': {
    text: '{total} straw bundles are stacked by the barn. Count them in tens. How many full stacks is that?',
    iconId: 'broom',
  },
  'tasks.trayTens.muckPack.loose': {
    text: '{total} straw bundles are stacked by the barn. Count them in tens. How many will be left over?',
    iconId: 'broom',
  },
  'tasks.trayTens.muckPack.total': {
    text: '{trays} full stacks and {loose} loose bundles are ready. How many bundles is that altogether?',
    iconId: 'broom',
  },
  'tasks.trayTens.muckTeens.loose': {
    text: '{total} bundles, with one full stack already set aside. How many loose bundles are left?',
    iconId: 'broom',
  },
  'tasks.trayTens.muckTeens.total': {
    text: 'One full stack of bundles, and {loose} loose ones besides. How many bundles is that altogether?',
    iconId: 'broom',
  },
  'tasks.trayTens.muckCompare.bigger': {
    text: 'The near heap has {aTrays} full stacks and {aLoose} loose bundles. The far heap has {bTrays} full stacks and {bLoose} loose bundles. How many bundles are in the bigger heap?',
    iconId: 'broom',
  },
}
