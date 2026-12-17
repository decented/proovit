import type { StringCatalogue } from '../index'

/**
 * Strings for the `basket-planner` minigame (view chrome + task prompts).
 *
 * The direct-answer group game: baskets set out on a stepper, items deal
 * themselves in on "Share them out". One prompt pair per chore fiction
 * (`groups` unknown / `perGroup` unknown), sharing the same view chrome.
 */
export const mgBasketPlanner: StringCatalogue = {
  // --- Task prompts ----------------------------------------------------------
  'tasks.eggs.baskets.groups': {
    text: 'There are {total} {items} on the bench. A basket takes {perGroup}. How many baskets will you need?',
    iconId: 'egg',
  },
  'tasks.eggs.baskets.perGroup': {
    text: 'Share {total} {items} between {groups} baskets, the same in each. How many in a basket?',
    iconId: 'egg',
  },
  // Each chore plans its own equipment now (decision N-10: the noun changes
  // with the art, and the art exists — G-15 container art): eggs keep the
  // basket, feed goes in buckets, water in pails, old straw in barrows. The
  // authored `containerKind` on each template names the same vessel. Feed and
  // water are poured from the bin or barrel (N-80), so their prompts name no bench.
  'tasks.feeding.baskets.groups': {
    text: 'There are {total} {items} to put in buckets. A bucket takes {perGroup}. How many buckets will you need?',
    iconId: 'feed-bucket',
  },
  'tasks.feeding.baskets.perGroup': {
    text: 'Share {total} {items} between {groups} buckets, the same in each. How many in a bucket?',
    iconId: 'feed-bucket',
  },
  'tasks.water.baskets.groups': {
    text: 'There are {total} {items} of water to put in pails. A pail takes {perGroup}. How many pails will you need?',
    iconId: 'water-drop',
  },
  'tasks.water.baskets.perGroup': {
    text: 'Share {total} {items} of water between {groups} pails, the same in each. How many in a pail?',
    iconId: 'water-drop',
  },
  'tasks.mucking.baskets.groups': {
    text: 'There are {total} {items} on the bench. A barrow takes {perGroup}. How many barrows will you need?',
    iconId: 'broom',
  },
  'tasks.mucking.baskets.perGroup': {
    text: 'Share {total} {items} between {groups} barrows, the same in each. How many in a barrow?',
    iconId: 'broom',
  },

  // --- View chrome ------------------------------------------------------------
  'minigame.basketPlanner.prompt': { text: 'Plan the {containers}.', iconId: 'basket' },
  'minigame.basketPlanner.commit': { text: 'Shared out', iconId: 'tick-circle' },
  'minigame.basketPlanner.bench': { text: 'Still on the bench' },
  'minigame.basketPlanner.shelf': { text: 'On the shelf' },
  'minigame.basketPlanner.basket': { text: '{Container} {n}, has {held}', iconId: 'basket' },
  'minigame.basketPlanner.basketCount': { text: '{n} {containers}' },
  'minigame.basketPlanner.addBasket': { text: '+ {container}', iconId: 'plus' },
  'minigame.basketPlanner.removeBasket': { text: 'Take a {container} back', iconId: 'minus' },
  'minigame.basketPlanner.dialValue': { text: '{n} in each' },
  'minigame.basketPlanner.dialMore': { text: 'One more in each', iconId: 'plus' },
  'minigame.basketPlanner.dialFewer': { text: 'One fewer in each', iconId: 'minus' },
  'minigame.basketPlanner.shareOut': { text: 'Share them out', iconId: 'arrow-right' },
  'minigame.basketPlanner.notYet': { text: "The {containers} and the bench don't agree yet." },
  'minigame.basketPlanner.leftOnBench': { text: '{n} left on the bench', iconId: 'note' },
}
