/** Strings for the `stepping-stones` minigame (view + task prompts). */

import type { StringCatalogue } from '../index'

export const mgSteppingStones: StringCatalogue = {
  // --- shared chrome (fallback prompts; the templates' own tasks.* keys are
  // preferred by resolvePromptKey whenever the catalogue carries them) -------
  'minigame.steppingStones.prompt.land': {
    text: 'Jump along the track in equal hops. Where do you land?',
    iconId: 'note',
  },
  'minigame.steppingStones.prompt.jumps': {
    text: 'The target is further down the track. How many equal hops get you there?',
    iconId: 'note',
  },
  'minigame.steppingStones.commit': { text: "That's my hop", iconId: 'check' },
  'minigame.steppingStones.stone': { text: 'Stone {n}' },
  'minigame.steppingStones.progress': { text: 'Hop {hop} of {hops} · {landing}' },
  'minigame.steppingStones.fewer': { text: 'One hop back', iconId: 'minus' },
  'minigame.steppingStones.more': { text: 'One hop on', iconId: 'plus' },
  'minigame.steppingStones.noneYet': { text: 'No hop chosen yet.' },
  'minigame.steppingStones.notThere': { text: "That hop doesn't land on the same stone twice." },

  // --- task prompts: land family (mult.fact / skip-count) -----------------
  'tasks.steppingStones.land.water': {
    text: 'The duck sets off across the pond stones, hopping in {step}s. After {jumps} hops, which stone does it land on?',
    iconId: 'water-drop',
  },
  'tasks.steppingStones.land.feeding': {
    text: 'The keeper walks the feed line in {step}s. After {jumps} strides, which spot is reached?',
    iconId: 'feed-bucket',
  },
  'tasks.steppingStones.land.mucking': {
    text: 'The barrow route has numbered posts. Going {step} posts at a time, which post do you reach after {jumps} goes?',
    iconId: 'box',
  },
  'tasks.steppingStones.land.eggs': {
    text: 'The egg shelf is counted in {step}s. After {jumps} counts, which number is reached?',
    iconId: 'egg',
  },

  // --- task prompts: jumps family (div.fact measurement division) ---------
  'tasks.steppingStones.jumps.water': {
    text: 'The bread is floating by stone {target}. Hopping in {step}s from the bank, how many hops get the duck there?',
    iconId: 'water-drop',
  },
  'tasks.steppingStones.jumps.feeding': {
    text: 'The last scoop needs to reach spot {target} on the feed line. Going {step} at a time, how many goes is that?',
    iconId: 'feed-bucket',
  },
  'tasks.steppingStones.jumps.mucking': {
    text: 'The gate is at post {target} on the barrow route. Going {step} posts at a time, how many goes get you there?',
    iconId: 'box',
  },
  'tasks.steppingStones.jumps.eggs': {
    text: 'The last empty spot on the shelf is number {target}. Counting in {step}s, how many counts get you there?',
    iconId: 'egg',
  },
}
