import type { StringCatalogue } from '../index';

/**
 * Chores, care board, session moments and animal names — Voice rules: style guide §3 (invitations with
 * purpose and a real choice; refusal accepted; no urgency, no need, no
 * school register). All copy is open to a voice review.
 */
export const chores: StringCatalogue = {
  // --- Species names (AnimalDef.nameKey) --------------------------------
  'animal.species.goat': { text: 'Goat', iconId: 'goat' },
  'animal.species.goat.plural': { text: 'goats', iconId: 'goat' },
  'animal.species.rabbit': { text: 'Rabbit', iconId: 'rabbit' },
  'animal.species.rabbit.plural': { text: 'rabbits', iconId: 'rabbit' },
  'animal.species.chicken': { text: 'Chicken', iconId: 'chicken' },
  'animal.species.chicken.plural': { text: 'chickens', iconId: 'chicken' },
  'animal.species.duck': { text: 'Duck', iconId: 'duck' },
  'animal.species.duck.plural': { text: 'ducks', iconId: 'duck' },
  'animal.species.guinea-pig': { text: 'Guinea pig', iconId: 'guinea-pig' },
  'animal.species.guinea-pig.plural': { text: 'guinea pigs', iconId: 'guinea-pig' },
  'habitat.guinea-garden': { text: 'guinea pig garden', iconId: 'guinea-pig' },
  'animal.species.sheep': { text: 'Sheep', iconId: 'sheep' },
  'animal.species.sheep.plural': { text: 'sheep', iconId: 'sheep' },
  'habitat.sheep-meadow': { text: 'sheep meadow', iconId: 'sheep' },
  'animal.species.donkey': { text: 'Miniature donkey', iconId: 'donkey' },
  'animal.species.donkey.plural': { text: 'miniature donkeys', iconId: 'donkey' },
  'habitat.donkey-paddock': { text: 'donkey paddock', iconId: 'donkey' },
  'animal.species.any.plural': { text: 'animals' },

  // --- Habitats (the pen the keeper names out loud, never its id) --------
  'habitat.goat-pen': { text: 'goat pen', iconId: 'goat' },
  'habitat.rabbit-run': { text: 'rabbit run', iconId: 'rabbit' },
  'habitat.chicken-coop': { text: 'hen house', iconId: 'chicken' },
  'habitat.duck-pond': { text: 'duck pond', iconId: 'duck' },
  'habitat.any': { text: 'pen' },

  // --- Care board -------------------------------------------------------
  'chore.board.title': { text: 'Care board', iconId: 'note' },
  'chore.board.alldone': { text: 'The morning jobs are done. Shall we open the gates?' },

  // --- Feeding ----------------------------------------------------------
  'chore.feeding.label': { text: 'Feeding', iconId: 'feed-bucket' },
  'chore.feeding.invite': {
    text: 'The {animals} could use some breakfast — want to feed them?',
    iconId: 'feed-bucket',
  },
  'chore.feeding.done': { text: "Everyone's fed." },

  // --- Water ------------------------------------------------------------
  'chore.water.label': { text: 'Fresh water', iconId: 'water-drop' },
  'chore.water.invite': {
    text: 'The {animals} could use fresh water — want to do that next?',
    iconId: 'water-drop',
  },
  'chore.water.done': { text: 'The troughs are full.' },

  // --- Mucking out ------------------------------------------------------
  'chore.mucking-out.label': { text: 'Mucking out', iconId: 'broom' },
  'chore.mucking-out.invite': {
    text: 'The {habitat} could do with a tidy — fancy mucking out?',
    iconId: 'broom',
  },
  'chore.mucking-out.done': { text: 'All clean and fresh in there.' },

  // --- Egg collection ---------------------------------------------------
  'chore.egg-collection.label': { text: 'Egg collecting', iconId: 'egg' },
  'chore.egg-collection.invite': {
    text: 'The {animals} have laid — shall we collect the eggs?',
    iconId: 'egg',
  },
  'chore.egg-collection.done': { text: 'Eggs collected, safe in the basket.' },

  // ——— Care nudges (G-16): the world mentions a stood error, later ———
  // Always the vessel, never the animal, never the child.
  'care.consequence.feeding': {
    text: "Over at the pen, the feed bowls still don't quite agree with each other.",
  },
  'care.consequence.water': {
    text: "The trough isn't sitting at its line. Worth a look when you next pass.",
  },
  'care.consequence.mucking-out': {
    text: 'The straw lies uneven in there — one corner got missed.',
  },
  'care.consequence.egg-collection': {
    text: "The tray and the basket don't quite match. The stall counts what's real.",
  },

  // ——— Hands-only completions (G-16): the doing without the sums ———
  'care.hands.feeding': { text: 'You tip the feed along the trough. Everyone tucks in.' },
  'care.hands.water': { text: 'You top the troughs up to the brim. Cool and fresh.' },
  'care.hands.egg-collection': {
    text: 'You gather the eggs one by one, safe into the basket.',
  },

  // --- Mucking-out flourish (the two-act chore's non-maths act) ----------
  'care.muck.scoop.title': { text: 'Muck out', iconId: 'broom' },
  'care.muck.scoop.prompt': { text: 'Scoop every poo into the barrow.' },
  'care.muck.scoop.barrow': { text: 'The barrow', iconId: 'broom' },
  'care.muck.scoop.done': { text: 'All scooped. Much nicer in here.' },
  'care.muck.straw.title': { text: 'Fresh straw', iconId: 'sparkle' },
  'care.muck.straw.prompt': { text: 'Now lay fresh straw where the animals sleep.' },
  'care.muck.straw.done': { text: 'Lovely and fresh. They’ll sleep well tonight.' },
  'care.muck.skip': { text: 'Skip this bit', iconId: 'arrow-right' },
  // Physical mucking: the shovel and the piles are
  // in the world itself; these label the contextual button and the hints.
  'care.muck.shovel': { text: 'Pick up the shovel', iconId: 'shovel' },
  'care.muck.scoopAction': { text: 'Scoop', iconId: 'shovel' },
  'care.muck.shovelHint': { text: 'The shovel is by the pen gate.', iconId: 'shovel' },
  'care.muck.scoopHint': { text: 'Scoop up every poo.', iconId: 'shovel' },

  // --- Session moments (game-day loop) ----------------------------------
  'session.freeplay.label': { text: 'Look around', iconId: 'walk' },
  'session.gates.open': { text: 'Open the gates', iconId: 'gate' },
  'session.optional.tidy': { text: 'Tidy the paths', iconId: 'broom' },
  'sweep.morning': { text: 'There’s still some litter on the path. Sweep it up before opening the gate.' },
  'helpers.invite': { text: 'Invite a volunteer to top up the water', iconId: 'water-drop' },
  'helpers.water': { text: 'A volunteer is on the water round.', iconId: 'water-drop' },
  'helpers.thanks': { text: 'Your volunteer topped up the water. Thank you!', iconId: 'water-drop' },
  'helpers.ready': { text: 'Sweeper ready. It will clear nearby litter after you’ve had time to pick it up.', iconId: 'broom' },
  'helpers.swept': { text: 'Your robot swept up some litter.', iconId: 'broom' },
  'helpers.program': { text: 'Program the sweeping robot', iconId: 'broom' },
  'sweep.clear': { text: 'The path is clear.' },
  'sweep.pick': { text: 'Pick up litter', iconId: 'hand' },
  'sweep.bin': { text: 'Put the litter in the bin', iconId: 'broom' },
  'sweep.binned': { text: 'All safely in the bin.' },
  'sweep.offer': { text: 'Give it back', iconId: 'hand' },
  'sweep.holding': { text: 'Tap the visitor who dropped it to give it back.' },
  'sweep.mine': { text: 'That’s mine. I’m sorry I dropped it. I’ll put it in the bin.' },
  'sweep.other': { text: 'That’s not mine. Try another visitor.' },
  'sweep.gone': { text: 'The visitor has gone. Thanks for clearing up!' },
  'sweep.guide': { text: 'Drag the brush towards the dustpan or tap a piece to sweep it up.' },
  'sweep.cup': { text: 'Paper cup' },
  'sweep.paper': { text: 'Crumpled paper' },
  'sweep.wrapper': { text: 'Sweet wrapper' },
  'sweep.pan': { text: 'Blue dustpan' },
  'sweep.done': { text: 'The path is clean!', iconId: 'tick-circle' },
  'session.optional.water': { text: 'Top up the water', iconId: 'water-drop' },
  'session.closure.offer': {
    text: 'The animals are settled. You can stop now, or choose one more thing.',
  },
  'session.daycomplete.settled': { text: 'The animals are settled for the night.' },
  'session.daycomplete.stop': { text: 'Stop and save', iconId: 'moon' },
};
