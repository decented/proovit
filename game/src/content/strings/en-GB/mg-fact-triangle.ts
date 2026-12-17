/** Strings for the `fact-triangle` minigame (view + task prompts). */

import type { StringCatalogue } from '../index'

export const mgFactTriangle: StringCatalogue = {
  // --- shared chrome (fallback prompt) -------------------------------------
  'minigame.factTriangle.prompt': {
    text: 'One corner of the family is blank. What number fills it?',
    iconId: 'note',
  },
  'minigame.factTriangle.commit': { text: 'Fill it in', iconId: 'check' },
  'minigame.factTriangle.notYet': { text: "That doesn't complete the family yet." },
  'minigame.factTriangle.noneYet': { text: 'Nothing keyed in yet.' },

  // --- task prompts: mult family (product or either factor blank) ---------
  'tasks.factTriangle.mult.product.eggs': {
    text: 'The slates say {a} groups of {b}. What number goes on the top slate?',
    iconId: 'egg',
  },
  'tasks.factTriangle.mult.factorA.eggs': {
    text: 'The top slate says {product}. That is {b} groups of what number?',
    iconId: 'egg',
  },
  'tasks.factTriangle.mult.factorB.eggs': {
    text: 'The top slate says {product}. That is {a} groups of what number?',
    iconId: 'egg',
  },
  'tasks.factTriangle.mult.product.feeding': {
    text: 'The slates say {a} groups of {b}. What number goes on the top slate?',
    iconId: 'feed-bucket',
  },
  'tasks.factTriangle.mult.factorA.feeding': {
    text: 'The top slate says {product}. That is {b} groups of what number?',
    iconId: 'feed-bucket',
  },
  'tasks.factTriangle.mult.factorB.feeding': {
    text: 'The top slate says {product}. That is {a} groups of what number?',
    iconId: 'feed-bucket',
  },
  'tasks.factTriangle.mult.product.water': {
    text: 'The slates say {a} groups of {b}. What number goes on the top slate?',
    iconId: 'water-drop',
  },
  'tasks.factTriangle.mult.factorA.water': {
    text: 'The top slate says {product}. That is {b} groups of what number?',
    iconId: 'water-drop',
  },
  'tasks.factTriangle.mult.factorB.water': {
    text: 'The top slate says {product}. That is {a} groups of what number?',
    iconId: 'water-drop',
  },
  'tasks.factTriangle.mult.product.mucking': {
    text: 'The slates say {a} groups of {b}. What number goes on the top slate?',
    iconId: 'box',
  },
  'tasks.factTriangle.mult.factorA.mucking': {
    text: 'The top slate says {product}. That is {b} groups of what number?',
    iconId: 'box',
  },
  'tasks.factTriangle.mult.factorB.mucking': {
    text: 'The top slate says {product}. That is {a} groups of what number?',
    iconId: 'box',
  },

  // --- task prompts: div family (quotient corner blank) --------------------
  'tasks.factTriangle.div.quotient.eggs': {
    text: 'The top slate says {product}. That is {b} groups of what number?',
    iconId: 'egg',
  },
  'tasks.factTriangle.div.quotient.feeding': {
    text: 'The top slate says {product}. That is {b} groups of what number?',
    iconId: 'feed-bucket',
  },
  'tasks.factTriangle.div.quotient.water': {
    text: 'The top slate says {product}. That is {b} groups of what number?',
    iconId: 'water-drop',
  },
  'tasks.factTriangle.div.quotient.mucking': {
    text: 'The top slate says {product}. That is {b} groups of what number?',
    iconId: 'box',
  },
}
