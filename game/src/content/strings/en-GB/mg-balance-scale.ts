/** Strings for the `balance-scale` minigame (view + task prompts). */

import type { StringCatalogue } from '../index'

export const mgBalanceScale: StringCatalogue = {
  // --- shared chrome (fallback prompts) ------------------------------------
  'minigame.balanceScale.prompt.compare': {
    text: 'Two pans are loaded up. Which side holds more?',
    iconId: 'note',
  },
  'minigame.balanceScale.prompt.makeEqual': {
    text: 'One pan is lighter. Add to it until the beam balances.',
    iconId: 'note',
  },
  'minigame.balanceScale.commit': { text: 'That settles it', iconId: 'check' },
  'minigame.balanceScale.choice.left': { text: 'The left pan', iconId: 'arrow-left' },
  'minigame.balanceScale.choice.right': { text: 'The right pan', iconId: 'arrow-right' },
  'minigame.balanceScale.choice.equal': { text: 'The same', iconId: 'check' },
  'minigame.balanceScale.takeBag': { text: 'Take one back', iconId: 'minus' },
  'minigame.balanceScale.takePair': { text: 'Take one from each pan', iconId: 'minus' },
  'minigame.balanceScale.addBag': { text: 'Add one', iconId: 'plus' },
  'minigame.balanceScale.notThatSide': { text: 'The beam still tips the other way.' },
  'minigame.balanceScale.notBalanced': { text: "The beam still tips to one side." },
  'minigame.balanceScale.pickASide': { text: 'Nothing chosen yet.' },

  // --- task prompts: compare family (counting.compare) ---------------------
  'tasks.balanceScale.compare.eggs': {
    text: 'Two pans of {items} are loaded up. Tap the side that holds more, or tap the same if they match.',
    iconId: 'egg',
  },
  'tasks.balanceScale.compare.feeding': {
    text: 'Two pans of {items} are loaded up. Tap the side that holds more, or tap the same if they match.',
    iconId: 'feed-bucket',
  },
  'tasks.balanceScale.compare.water': {
    text: 'Two pans of {items} are loaded up. Tap the side that holds more, or tap the same if they match.',
    iconId: 'water-drop',
  },
  'tasks.balanceScale.compare.mucking': {
    text: 'Two pans of {items} are loaded up. Tap the side that holds more, or tap the same if they match.',
    iconId: 'box',
  },

  // --- task prompts: make-equal family (addsub difference / sub.fact) -----
  'tasks.balanceScale.makeEqual.eggs': {
    text: 'The left pan holds {startAmount} {items}. The right pan holds {heavierAmount}. Add {items} to the left pan until the beam balances.',
    iconId: 'egg',
  },
  'tasks.balanceScale.makeEqual.feeding': {
    text: 'The left pan holds {startAmount} {items}. The right pan holds {heavierAmount}. Add {items} to the left pan until the beam balances.',
    iconId: 'feed-bucket',
  },
  'tasks.balanceScale.makeEqual.water': {
    text: 'The left pan holds {startAmount} {items}. The right pan holds {heavierAmount}. Add {items} to the left pan until the beam balances.',
    iconId: 'water-drop',
  },
  'tasks.balanceScale.makeEqual.mucking': {
    text: 'The left pan holds {startAmount} {items}. The right pan holds {heavierAmount}. Add {items} to the left pan until the beam balances.',
    iconId: 'box',
  },
}
