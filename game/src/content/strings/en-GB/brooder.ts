import type { StringCatalogue } from '../index';

/**
 * The brooder, its chicks, the mother hen and the cockerel (progression
 * slice 2). Voice: style guide §3. The chicks are always "the chicks", never
 * named one by one; the brooder's numbers are the ten the child can see.
 */
export const brooder: StringCatalogue = {
  // --- Species and the brooder -----------------------------------------------
  'animal.species.chick': { text: 'Chick', iconId: 'chicken' },
  'animal.species.chick.plural': { text: 'chicks', iconId: 'chicken' },
  'animal.species.cockerel': { text: 'Cockerel', iconId: 'chicken' },
  'animal.species.cockerel.plural': { text: 'cockerels', iconId: 'chicken' },
  'habitat.brooder': { text: 'brooder', iconId: 'chicken' },

  // --- The headcount job -------------------------------------------------------
  'care.column.headcount': { text: 'Count' },
  'care.chore.headcount': { text: 'Counting the chicks', iconId: 'chicken' },
  'chore.headcount.label': { text: 'Count the chicks', iconId: 'chicken' },
  'chore.headcount.invite': {
    text: 'Some chicks have wandered from the lamp. Shall we count them back?',
    iconId: 'chicken',
  },
  'chore.headcount.done': { text: 'All ten chicks, safe and warm.' },
  'care.consequence.headcount': { text: 'One corner of the brooder is busier than the lamp thinks.' },
  'care.hands.headcount': { text: 'You count the chicks back under the lamp, one by one.' },
  'pet.wait.headcount': { text: 'The chicks are out from under the lamp. Let’s count them first!', iconId: 'chicken' },

  // --- The feeder (the feeding job at the brooder) and the count, as tasks ----
  'tasks.brooder.headcount.missing': {
    text: 'Ten chicks live here. I can see {have} under the lamp. How many are still out?',
    iconId: 'chicken',
  },
  'tasks.brooder.feeder.missing': {
    text: 'The chick feeder has {capacity} holes. {have} holes have feed. How many more to fill all {capacity}?',
    iconId: 'feed-bucket',
  },

  // The ten-frame's sign and answer question, in the headcount's own words.
  'minigame.tensFrame.given.chick': { text: '{n} under the lamp' },
  'minigame.tensFrame.question.chick': { text: 'How many are still out?' },
  'minigame.tensFrame.commit.chick': { text: 'All back under the lamp', iconId: 'tick-circle' },
  'minigame.tensFrame.notFull.chick': { text: 'Some chicks are still out.' },

  'tasks.item.chick': { text: 'chick', iconId: 'chicken' },
  'tasks.item.chick.plural': { text: 'chicks', iconId: 'chicken' },
  'minigame.piece.chick': { text: 'Chick', iconId: 'chicken' },
  'minigame.piece.chick.plural': { text: 'chicks' },

  // --- The cockerel ------------------------------------------------------------
  // He lays no eggs, so his wait before petting says what the hens have done.
  'pet.wait.egg-collection.cockerel': {
    text: '{name} is keeping an eye on the hens’ eggs. Let’s collect them first!',
    iconId: 'egg',
  },

  // --- Arrivals ----------------------------------------------------------------
  'growth.arrived.chick': { text: 'Ten chicks have come to the brooder. {mother} goes through her hatch to sit with them.' },
  // On a farm with no hen there is no mother to name, so this line has no mother sentence.
  'growth.arrived.chick.noMother': { text: 'Ten chicks have come to the brooder.' },
  'homes.coming.chick': { text: 'Ten chicks are coming to the brooder. They move in after mornings of caring for the farm.' },
  'homes.arriving.chick': { text: 'The brooder is ready! Ten chicks move in when you start the next morning.' },
  'homes.lodger': { text: '{name} the {animal} lives here too.', iconId: 'tick-circle' },
  'homes.mother': { text: '{name} looks after the chicks. She goes to them through her little hatch.', iconId: 'chicken' },

  // --- Sounds ------------------------------------------------------------------
  'caption.cue.animal.chick': { text: '(a chorus of peeps)', iconId: 'chicken' },
  'caption.cue.animal.cockerel': { text: '(a proud crow)', iconId: 'chicken' },
};
