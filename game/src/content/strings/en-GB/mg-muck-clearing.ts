import type { StringCatalogue } from '../index'

/**
 * Strings for the `muck-clearing` minigame (view chrome + task prompts).
 *
 * Includes `tasks.item.dropping(.plural)` — the item-name slot filler the
 * generator resolves for `{items}`/`{item}` (src/core/generator/generator.ts
 * `assemble`) for the new 'dropping' itemKind. That table conventionally
 * lives in tasks.ts (owned by the task generator); since the merged catalogue is a flat object, defining the key
 * here resolves identically. `minigame.piece.dropping(.plural)` is defined
 * for the same reason, for any caller that reads the piece-label tables —
 * though this view's own aria-labels use the keys below directly rather
 * than `shared/view-common.ts`'s `piecesWord`/`pieceLabelKey`, because
 * `KNOWN_PIECES` there is a closed Set that does not include 'dropping'.
 *
 * Tone: plain, quietly funny, never gross — "poo" is the child's own word
 * for it (style guide §3), never dwelt on.
 */
export const mgMuckClearing: StringCatalogue = {
  // --- Item name (generator {items}/{item} slot fill) ---------------------
  'tasks.item.dropping': { text: 'poo', iconId: 'box' },
  'tasks.item.dropping.plural': { text: 'poos', iconId: 'box' },

  // --- Task prompts (tasks.mucking.poos.*) ---------------------------------
  // count/left are the PHYSICAL families (scooped in the world with the
  // shovel), so their words carry no barrow — the
  // world has piles and a shovel and nothing else. The trips family keeps
  // its barrow words because its painted scene keeps the barrow (N-16:
  // props follow the words).
  'tasks.mucking.poos.count': {
    text: 'The pen floor wants clearing. Scoop up every poo.',
    iconId: 'shovel',
  },
  'tasks.mucking.poos.left': {
    text: 'The floor had {total} poos on it. {scooped} poos are scooped up so far. How many are still on the floor?',
    iconId: 'shovel',
  },
  'tasks.mucking.poos.trips': {
    text: 'The barrow holds {perTrip} poos a trip, and the floor has {total} on it. How many trips will clear it?',
    iconId: 'broom',
  },

  // --- View chrome ----------------------------------------------------------
  'minigame.muckClearing.prompt': { text: 'Clear the pen floor.', iconId: 'broom' },
  'minigame.muckClearing.commit': { text: "That's the lot", iconId: 'check' },
  'minigame.muckClearing.floor': { text: 'On the pen floor' },
  'minigame.muckClearing.barrow': { text: 'In the barrow', iconId: 'box' },
  'minigame.muckClearing.tally': { text: '{n}' },
  'minigame.muckClearing.poo': { text: 'Poo {n}' },
  'minigame.muckClearing.gonePoo': { text: 'Already in the barrow' },
  'minigame.muckClearing.scoopedUp': { text: 'Barrow loaded', iconId: 'tick-circle' },
  'minigame.muckClearing.notYet': { text: "The barrow and the floor don't agree yet." },

  // Physical (farm-mode) chrome — the world is the scene; this is the small
  // panel that carries the tally, the keypad and the finish.
  'minigame.muckClearing.world.tally': { text: 'Scooped up: {n}' },
  'minigame.muckClearing.world.done': { text: 'All scooped up', iconId: 'tick-circle' },
  'minigame.muckClearing.world.notYet': { text: 'The floor and your count don’t agree yet.' },

  // Trips family.
  'minigame.muckClearing.trips.label': { text: 'How many trips?' },
  'minigame.muckClearing.trips.value': { text: '{n} trips' },
  'minigame.muckClearing.trips.more': { text: 'One more trip', iconId: 'plus' },
  'minigame.muckClearing.trips.fewer': { text: 'One fewer trip', iconId: 'minus' },
  'minigame.muckClearing.trips.go': { text: 'Wheel it away', iconId: 'arrow-right' },
}
