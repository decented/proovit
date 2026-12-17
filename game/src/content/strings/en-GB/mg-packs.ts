/** Strings for the `pack-shelf` minigame: times tables told as packs (N-70). */

import type { StringCatalogue } from '../index'

/**
 * Each story states the pack size and the number of packs, then asks for the
 * total; nothing else is said before the answer. Style guide §3: farm-concrete,
 * British English, no "wrong/correct/score".
 */
export const mgPacks: StringCatalogue = {
  // --- chrome ----------------------------------------------------------------
  'minigame.packs.prompt': { text: 'How many altogether?', iconId: 'box' },
  'minigame.packs.commit': { text: 'That is the lot', iconId: 'tick-circle' },
  'minigame.packs.hint': { text: 'Tap each one as you count it.' },
  'minigame.packs.pack.tray': { text: 'Tray' },
  'minigame.packs.pack.box': { text: 'Egg box' },
  'minigame.packs.pack.bag': { text: 'Feed bag' },
  'minigame.packs.pack.ration': { text: "A day's feed" },
  'minigame.packs.pack.bunch': { text: 'Bunch of carrots' },
  'minigame.packs.pack.week': { text: 'A week of eggs' },
  'minigame.packs.pack.trayAndOne': { text: 'Tray and one more' },
  'minigame.packs.bagLabel': { text: '{n}' },
  'minigame.packs.days': { text: 'M,T,W,T,F,S,S' },

  // --- eggs (egg-collection) ---------------------------------------------------
  'tasks.packs.eggTray.total': {
    text: 'A tray holds {perPack} eggs. How many eggs on {packs} trays?',
    iconId: 'egg',
  },
  'tasks.packs.eggHalfDozen.total': {
    text: 'A half-dozen box holds {perPack} eggs. How many eggs in {packs} boxes?',
    iconId: 'egg',
  },
  'tasks.packs.eggDozen.total': {
    text: 'A dozen box holds {perPack} eggs. How many eggs in {packs} boxes?',
    iconId: 'egg',
  },
  'tasks.packs.eggWeek.total': {
    text: 'A hen lays one egg a day: {perPack} eggs a week. How many eggs in {packs} weeks?',
    iconId: 'egg',
  },
  'tasks.packs.eggTrayAndOne.total': {
    text: 'The bakery orders a tray of ten and one more: {perPack} eggs. How many eggs in {packs} orders?',
    iconId: 'egg',
  },

  // --- feed (feeding) -----------------------------------------------------------
  'tasks.packs.ration.total': {
    text: '{animal} ration: {perPack} {items} a day. How many {items} for {packs} days?',
    iconId: 'feed-bucket',
  },
  'tasks.packs.feedBag.total': {
    text: '{animal} feed comes in bags of {perPack} {items}. How many {items} in {packs} bags?',
    iconId: 'feed-bucket',
  },
  'tasks.packs.carrotBunch.total': {
    text: 'Carrots come in bunches of {perPack}. How many carrots in {packs} bunches?',
    iconId: 'feed-bucket',
  },

  // --- water and mucking out ------------------------------------------------------
  'tasks.packs.waterCrate.total': {
    text: 'A crate holds {perPack} jugs of water. How many jugs in {packs} crates?',
    iconId: 'water-drop',
  },
  'tasks.packs.strawStack.total': {
    text: 'A stack is {perPack} {items}. How many {items} in {packs} stacks?',
    iconId: 'broom',
  },
}
