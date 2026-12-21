import type { StringCatalogue } from '../index';

/**
 * Minigame strings — every player-facing string the five minigames and their
 * shared chrome render. Keys: `minigame.<moment>.<slug>` (style guide §3.9,
 * decisions A-8). Tone: friendly adult at child height; feedback names the
 * arrangement, never the child; no school register; remainder lines are
 * contextual, never one fixed rule (spec §13.5).
 *
 * TODO(feel): every string below passes the single-voice review; wording may be
 * polished there. Keys and slot names are load-bearing — do not rename.
 */
export const minigames: StringCatalogue = {
  // --- Shared chrome (overlay shell) -------------------------------------
  // Farm voice, not classroom voice: the controls describe what happens on the
  // farm. Nothing asks the child to hand work in, and nothing praises them for
  // being clever — the relationship gets the credit, never the person.
  'minigame.shared.exit': { text: 'Come back later', iconId: 'exit' },
  // G-13: the dignified put-down. "Come back later" pauses; this one says
  // no thanks — and the farm takes it kindly.
  'minigame.shared.notToday': { text: 'Not today', iconId: 'cross-soft' },
  'minigame.shared.notTodayAck': { text: "That's fine. The farm keeps." },
  // The direct-answer route (P2): stating the answer is as honest as laying
  // out every piece — and choosing to state it is itself fluency evidence.
  'coins.answer.pounds': { text: 'Amount in pounds' },
  'coins.answer.amount': { text: 'Amount' },
  'coins.answer.format': { text: 'Write the amount like 2.50 or 0.50.' },
  'coins.answer.groupHelp': { text: 'Count one group of visitors at a time, then add the amounts.' },
  'coins.answer.multiplyHelp': { text: 'Work out what one group is worth. Then add that amount once for every group.' },
  'coins.answer.compareHelp': { text: 'Start with the smaller amount and count up to the larger amount.' },
  'coins.answer.cents': { text: 'How many cents?' },
  'coins.answer.units': { text: 'How much in {unit}?' },
  'coins.answer.help': { text: 'Start with {coin}. Add {rest} more. What does that make?' },
  'minigame.working.open': { text: 'Count in groups' },
  'minigame.working.add': { text: 'Add {size}' },
  'minigame.working.tally': { text: '{groups} groups · {total} altogether' },
  'minigame.direct.check': { text: 'Check' },
  'minigame.direct.orWork': { text: 'Or work it out one step at a time below.' },
  'minigame.direct.correct': { text: 'That’s right!' },
  'minigame.direct.retry': { text: 'Not quite. Have another go.' },
  'minigame.clue.multiply': { text: 'Picture {a} groups of {b}. Count by {b} for each group.' },
  'minigame.clue.singleGroup': { text: 'Make one group of {each}. Count the pieces in that group.' },
  'minigame.clue.countedGroups': { text: 'There are {groups} groups. Each one holds {each}. Count the pieces in one group, then count by {each} for every group.' },
  'minigame.clue.oneGroup': { text: 'One group holds {each}. There are {groups} groups to count. Start at {each} and add another {each} for each group left.' },
  'minigame.clue.addedFactors': { text: 'Make {groups} groups with {each} in each. Count by {each} as you fill each group. Where do you finish?' },
  'minigame.clue.shareWhole': { text: '{a} is the whole pile. Give one piece to each of the {b} groups. Keep sharing, then count the pieces in just one group.' },
  'minigame.clue.groupWhole': { text: '{a} is the whole pile. Take {b} pieces for the first group. How many groups of {b} can you make from the pile?' },
  'minigame.clue.missingWhole': { text: '{a} is the full amount. You already have {b}. Start at {b} and count the steps you need to reach {a}.' },
  'minigame.clue.onePart': { text: '{part} is one part. Start at {part} and count on {other} more. Where do you land?' },
  'minigame.inspect.open': { text: 'Look closer' },
  'minigame.inspect.choose': { text: 'What to look at' },
  'minigame.inspect.back': { text: 'Back to the job' },
  'minigame.inspect.namedBowl': { text: '{name}’s bowl' },
  'minigame.inspect.bowls': { text: 'Bowl {n}' },
  'minigame.inspect.crates': { text: 'Crate {n}' },
  'minigame.inspect.trays': { text: 'Tray {n}' },
  'minigame.inspect.buckets': { text: 'Bucket {n}' },
  'minigame.inspect.basket': { text: 'Basket' },
  'minigame.inspect.bin': { text: 'Feed bin' },
  'minigame.inspect.barrow': { text: 'Wheelbarrow' },
  'minigame.inspect.barrel': { text: 'Water barrel' },
  'minigame.inspect.topLeft': { text: 'Far left of the tray' },
  'minigame.inspect.topRight': { text: 'Far right of the tray' },
  'minigame.inspect.bottomLeft': { text: 'Near left of the tray' },
  'minigame.inspect.bottomRight': { text: 'Near right of the tray' },
  'minigame.clue.listen': { text: 'Hear the clue', iconId: 'sound' },
  'minigame.clue.share': { text: 'Share {a} pieces between {b} groups. Give each group one at a time. How many are in one group?' },
  'minigame.clue.group': { text: 'Make a group of {b}. Keep making groups of {b} until you have used all {a}. Count the groups.' },
  'minigame.clue.remainder': { text: 'Make groups of {size}. When there are too few for another full group, count the ones left over.' },
  'minigame.clue.countUp': { text: 'Start at {b}. Count up to {a}, keeping track of your steps. How many steps did you take?' },
  'minigame.clue.subtract': { text: 'Start at {a}. Take away {b} one at a time. How many are left?' },
  'minigame.clue.bridgeTen': { text: 'Start at {start}. Add {step} to reach {ten}. How much more do you still need to add?' },
  'minigame.clue.add': { text: 'Start at {start}. Count on {add} more.' },
  'minigame.clue.compare': { text: 'Match one piece from each side. See which side has pieces left, or whether both run out together.' },
  'minigame.direct.help': { text: 'Not quite yet. Let’s do one step together. Then have another go.' },
  'minigame.direct.answer': { text: 'Your number' },
  'minigame.direct.total': { text: 'How many altogether?' },
  'minigame.direct.amountEach': { text: 'How many in each?' },
  'minigame.direct.needed': { text: 'How many more are needed?' },
  'minigame.direct.trays': { text: 'How many full groups of ten?' },
  'minigame.direct.loose': { text: 'How many loose ones?' },
  'minigame.direct.moreSide': { text: 'Which pan holds more?' },
  'minigame.direct.groupCount': { text: 'How many groups?' },
  'minigame.direct.remainder': { text: 'How many left over?' },
  'minigame.direct.money': { text: 'How many pence?' },
  'minigame.direct.rows': { text: 'How many rows?' },
  'minigame.direct.cols': { text: 'How many in each row?' },
  'minigame.direct.open': { text: "I'll say it", iconId: 'sparkle' },
  'minigame.direct.fewer': { text: 'One fewer', iconId: 'minus' },
  'minigame.direct.more': { text: 'One more', iconId: 'plus' },
  'minigame.direct.say': { text: "That's my answer", iconId: 'check' },
  'minigame.shared.hear': { text: 'Say it again', iconId: 'sound' },
  'minigame.shared.hint': { text: 'Show me', iconId: 'lantern' },
  'minigame.shared.hintOffer': { text: 'Want a hand?', iconId: 'lantern' },
  'minigame.shared.hintOffer.decline': { text: "I've got it", iconId: 'cross-soft' },
  'minigame.shared.undo': { text: 'Take it back', iconId: 'undo' },
  'minigame.shared.pickedUp': {
    text: 'Picked up — now tap where it goes.',
    iconId: 'hand',
  },
  'minigame.shared.pause': {
    text: 'Have a think first — where should this one go?',
    iconId: 'hand',
  },
  'minigame.shared.pool': { text: 'The basket', iconId: 'basket' },

  // --- Symbolic bridge (shared EquationBridge, brief D3) ------------------
  'minigame.bridge.showMe': { text: 'Show me', iconId: 'sparkle' },
  // Closes the explanation. It waits for this press — nothing about the maths
  // is ever taken off the screen before the child has finished with it.
  'minigame.bridge.done': { text: 'Got it', iconId: 'check' },
  'minigame.bridge.groupsOf': {
    text: '{groups} groups of {size}',
    audioText: '{groups} groups of {size}',
  },
  'minigame.bridge.each': { text: '{each} each' },
  'minigame.bridge.leftOver': { text: '{n} left over' },
  'minigame.bridge.rowsOf': { text: '{rows} rows of {cols}' },
  'minigame.bridge.mult': {
    text: '{a} × {b} = {c}',
    audioText: '{a} groups of {b} makes {c}',
  },
  'minigame.bridge.div': {
    text: '{a} ÷ {b} = {c}',
    audioText: '{a} shared between {b} makes {c} each',
  },
  'minigame.bridge.divGrouping': {
    text: '{a} ÷ {b} = {c}',
    audioText: '{a} put into groups of {b} makes {c} groups',
  },
  'minigame.bridge.divRemainder': {
    text: '{a} ÷ {b} = {c} remainder {r}',
    audioText: '{a} makes {c} full groups of {b}, with {r} left over.',
  },
  'minigame.bridge.add': {
    text: '{a} + {b} = {c}',
    audioText: '{a} and {b} more makes {c}',
  },

  // --- equal-sharing (Fair Feed; divisionSemantics 'sharing') -------------
  'minigame.sharing.prompt.each': {
    text: 'Share {total} {pieces} between the {recipients} {animals}. How many each?',
    iconId: 'feed-bucket',
  },
  'minigame.sharing.prompt.total': {
    text: 'Give each of the {recipients} {animals} {each} {pieces}. How many is that altogether?',
    iconId: 'feed-bucket',
  },
  'minigame.sharing.commit': { text: 'All shared out', iconId: 'tick-circle' },
  'minigame.sharing.done': { text: '{each} each — everyone gets the same.' },
  // Contextual remainder lines — different tasks use different ones.
  'minigame.sharing.remainder.store': {
    text: '{n} left over — into the feed store for tomorrow.',
    iconId: 'box',
  },
  'minigame.sharing.remainder.keeper': {
    text: '{n} left over — the keeper holds onto those.',
    iconId: 'hand',
  },

  // --- group-making (Crate the Feed; divisionSemantics 'grouping') --------
  // The quantity lives in the crate, not in the sentence: the prose gives the
  // rule and the situation, and the child reads the rest off the farm.
  'minigame.grouping.prompt.groups': {
    text: '{groupSize} {pieces} fill a crate. Pack what is in the basket.',
    iconId: 'box',
  },
  'minigame.grouping.prompt.total': {
    text: 'Fill {groups} crates with {groupSize} {pieces} each. How many is that altogether?',
    iconId: 'box',
  },
  'minigame.grouping.commit': { text: 'All packed', iconId: 'tick-circle' },
  'minigame.grouping.crate': { text: 'Crate', iconId: 'box' },
  'minigame.grouping.crateFill': { text: '{n} of {size}' },
  'minigame.grouping.done': { text: '{groups} full crates of {size}.' },
  'minigame.grouping.remainder.basket': {
    text: '{n} left over. Too few for another full group.',
    iconId: 'basket',
  },
  'minigame.grouping.fullOnly': { text: 'The cart takes full groups. Leave any extra pieces behind.' },

  // --- in-world stage (crate packing) --------------------------------------
  // Accessible names for the focus proxies over the 3D objects. These are read
  // aloud by a screen reader, so they say where a thing is and what it holds —
  // never whether it is right.
  'minigame.stage.scoop': { text: 'Scoop {n} of {total}' },
  // Names the piece by whatever the task says it is ("Armful of straw 3 of 18").
  'minigame.stage.piece': { text: '{piece} {n} of {total}' },
  'minigame.stage.basket': { text: 'The basket', iconId: 'basket' },
  'minigame.stage.source': { text: 'The {source}' },
  'minigame.stage.crate': { text: '{container} {n}, holds {size}, has {held}', iconId: 'box' },
  'minigame.stage.lever': { text: 'Cart lever' },
  // The consequence of an unready load stays in the world: the cart simply
  // waits. No cross, no buzzer, nothing that marks the child.
  'minigame.stage.cartWaits': { text: "The cart's not ready to roll yet." },
  'minigame.stage.cartNotLoaded': { text: "Still {n} in the basket — the cart's not full yet." },

  // Sharing room (feeding). Bowls have no capacity, so nothing here may hint
  // at how much each animal should get.
  'minigame.stage.handful': { text: 'Handful {n} of {total}' },
  'minigame.stage.bowl': { text: 'Bowl {n}, has {held}' },
  'minigame.stage.namedBowl': { text: "{name}'s bowl, has {held}" },
  'minigame.stage.bell': { text: 'Feed bell' },
  'minigame.stage.bowlsDiffer': { text: 'They keep looking at each other’s bowls.' },
  'minigame.stage.feedLeft': { text: 'Still {n} in the basket.' },

  // Egg room (collecting). The tray's moulded cups are a capacity cue, so they
  // are scaffold-gated like every other one.
  'minigame.stage.egg': { text: 'Egg {n}' },
  'minigame.stage.trayCell': { text: 'Row {row}, place {col}{filled}' },
  // {item} carries the task's own item word (pieceLabelKey) — a water-rack
  // or feed-tray array must not always announce an egg (decision N-10).
  'minigame.stage.trayCellFilled': { text: ' — {item} here' },
  'minigame.stage.trayLid': { text: 'Tray lid' },
  'minigame.stage.trayNotReady': { text: 'The lid will not sit flat yet.' },
  'minigame.stage.trayGaps': { text: 'The rows do not match up.' },
  'minigame.stage.trayRows': { text: 'Make {rows} equal rows.' },
  'minigame.stage.trayEach': { text: 'Put {cols} in each row.' },
  'minigame.stage.trayWhole': { text: 'There are {total} to put in the tray.' },

  // The standing label over each chore's finishing control. It says what the
  // control DOES and never changes with the state of the work, so it tells the
  // child how to finish without telling them whether they are right.
  'minigame.stage.action.lever': { text: 'Send the cart', iconId: 'box' },
  'minigame.stage.action.bell': { text: 'Ring the bell', iconId: 'sound' },
  'minigame.stage.action.lid': { text: 'Shut the tray', iconId: 'egg' },

  // Water (2D). A side-on trough reads a level far better than a 3D one.
  'minigame.water.prompt': { text: 'Fill the trough to the line.' },
  'minigame.water.scoop': { text: 'Add a scoop' },
  'minigame.water.pour': { text: 'Pour one back' },
  // The finish stays inside the scooping fiction the prompt and the +/−
  // controls established (decision N-10): the child has been scooping, so
  // the last act is deciding the container has enough — not operating a tap
  // that was never part of the story (and could not fill a barrow anyway).
  'minigame.fill.enough': { text: "That's enough in" },
  // The level names the task's own pieces (N-10) — "6 bundles of straw",
  // never "6 scoops" over a barrow of bedding. Direction-free on purpose:
  // the pen fiction counts what has been carried OUT.
  'minigame.water.notThere': { text: 'You have {current}. Count on to {target}, one at a time.' },
  'minigame.water.tooMuch': { text: 'You have {current}. Take one out at a time until you reach {target}.' },

  // --- array-builder (Build the Feed Grid) --------------------------------
  'minigame.array.prompt.build': {
    text: 'Set out {rows} rows with {cols} in each row.',
    iconId: 'egg',
  },
  'minigame.array.prompt.total': {
    text: 'Set out {rows} rows with {cols} in each row. How many is that altogether?',
    iconId: 'egg',
  },
  'minigame.array.commit': { text: 'Grid ready', iconId: 'tick-circle' },
  'minigame.array.rotate': { text: 'Turn the grid', iconId: 'replay' },
  'minigame.array.cell': { text: 'Tray place', iconId: 'box' },
  'minigame.array.done': { text: '{rows} rows of {cols} — {total} altogether.' },

  // --- fill-to-capacity (trough; number bonds / missing addend) -----------
  'minigame.fill.prompt.missing': {
    text: 'The trough holds {capacity} scoops. It has {current} in it. Scoop in the rest.',
    iconId: 'water-drop',
  },
  // Noun-free on purpose: this chrome serves every fill vessel (N-10).
  'minigame.fill.commit': { text: 'Topped up to the line', iconId: 'tick-circle' },
  'minigame.fill.more': { text: 'One more in', iconId: 'plus' },
  'minigame.fill.less': { text: 'Take one out', iconId: 'minus' },
  'minigame.fill.scoop': { text: 'Scoop', iconId: 'feed-bucket' },
  'minigame.fill.trough': { text: 'The trough', iconId: 'water-drop' },
  'minigame.fill.done': { text: '{start} and {added} more — that fills it right up to {reached}.' },

  // --- feed-order (vendor counter; totals and pack decomposition) ---------
  'minigame.order.prompt.total': {
    text: 'Put {total} {pieces} together on the tray.',
    iconId: 'basket',
  },
  'minigame.order.commit': { text: 'Order ready', iconId: 'tick-circle' },
  'minigame.order.requirement': { text: '{total} {pieces} needed', iconId: 'note' },
  // N-81: the counter's label before anything is handed over.
  'minigame.order.yourOrder': { text: 'Your order', iconId: 'note' },
  'minigame.order.tray': { text: 'The order tray', iconId: 'basket' },
  'minigame.order.unitTile': { text: 'One {piece}', iconId: 'bag' },
  'minigame.order.packTile': { text: 'Pack of {size}', iconId: 'bag' },
  'minigame.order.takeBack': { text: 'Take it back off the tray', iconId: 'undo' },
  'minigame.order.decompose': {
    text: "Packs of {size} won't land on {total}. Which singles could help?",
    iconId: 'bag',
  },
  'minigame.order.done': { text: 'That makes {total} — just what they need.' },
  // Order counter (2D). The merchant nudges, never marks.
  'minigame.order.shelf': { text: 'On the shelf' },
  'minigame.order.onTray': { text: '{n} on the tray' },
  'minigame.order.hand': { text: 'Hand the order over' },
  'minigame.order.notRight': { text: "That is not what the order asked for." },
  'minigame.order.nothingOnTray': { text: 'The tray is still empty.' },

  // --- Piece and object labels --------------------------------------------
  'minigame.piece.scoop': { text: 'Scoop of feed', iconId: 'feed-bucket' },
  // N-17: water is not feed — its own kinds, so no water task is ever
  // labelled with the feed word again.
  'minigame.piece.water-scoop': { text: 'Scoop of water', iconId: 'water-drop' },
  'minigame.piece.water-scoop.plural': { text: 'scoops of water' },
  'minigame.piece.jug': { text: 'Jug of water', iconId: 'water-drop' },
  'minigame.piece.jug.plural': { text: 'jugs of water' },
  'minigame.piece.carrot-piece': { text: 'Carrot', iconId: 'feed-bucket' },
  'minigame.piece.grain-handful': { text: 'Handful of grain', iconId: 'feed-bucket' },
  'minigame.piece.straw-bundle': { text: 'Bundle of straw', iconId: 'broom' },
  'minigame.piece.straw-bundle.plural': { text: 'bundles of straw' },
  'minigame.piece.bedding-bale': { text: 'Armful of straw', iconId: 'box' },
  'minigame.piece.bedding-bale.plural': { text: 'armfuls of straw' },
  'minigame.piece.dropping': { text: 'Poo', iconId: 'broom' },
  'minigame.piece.dropping.plural': { text: 'poos' },
  'minigame.piece.egg': { text: 'Egg', iconId: 'egg' },
  'minigame.piece.item': { text: 'One of them', iconId: 'box' },
  'minigame.animal.guinea-pig': { text: 'Guinea pig', iconId: 'guinea-pig' },
  'minigame.animal.guinea-pig.plural': { text: 'guinea pigs' },
  'minigame.animal.sheep': { text: 'Sheep', iconId: 'sheep' },
  'minigame.animal.sheep.plural': { text: 'sheep' },
  'minigame.animal.donkey': { text: 'Miniature donkey', iconId: 'donkey' },
  'minigame.animal.donkey.plural': { text: 'miniature donkeys' },
  'minigame.animal.goat': { text: 'Goat', iconId: 'goat' },
  'minigame.animal.rabbit': { text: 'Rabbit', iconId: 'rabbit' },
  'minigame.animal.chicken': { text: 'Chicken', iconId: 'chicken' },
  // Plural forms used as prompt slots ({animals}, {pieces}).
  'minigame.animal.goat.plural': { text: 'goats' },
  'minigame.animal.rabbit.plural': { text: 'rabbits' },
  'minigame.animal.chicken.plural': { text: 'chickens' },
  'minigame.piece.scoop.plural': { text: 'scoops of feed' },
  'minigame.piece.carrot-piece.plural': { text: 'carrots' },
  'minigame.piece.grain-handful.plural': { text: 'handfuls of grain' },
  'minigame.piece.egg.plural': { text: 'eggs' },
  'minigame.piece.item.plural': { text: 'pieces' },

  // --- Container words (G-15 container art) --------------------------------
  // The vessel each view draws, named — prompts and chrome share these so
  // the noun always travels with the art (decision N-10).
  'minigame.container.basket': { text: 'basket', iconId: 'basket' },
  'minigame.container.basket.plural': { text: 'baskets' },
  'minigame.container.bucket': { text: 'bucket', iconId: 'feed-bucket' },
  'minigame.container.bucket.plural': { text: 'buckets' },
  'minigame.container.pail': { text: 'pail', iconId: 'water-drop' },
  'minigame.container.pail.plural': { text: 'pails' },
  'minigame.container.barrow': { text: 'barrow', iconId: 'broom' },
  'minigame.container.barrow.plural': { text: 'barrows' },
  'minigame.container.bowl': { text: 'bowl', iconId: 'feed-bucket' },
  'minigame.container.bowl.plural': { text: 'bowls' },
  'minigame.container.bin': { text: 'bin', iconId: 'box' },
  'minigame.container.bin.plural': { text: 'bins' },
  'minigame.container.barrel': { text: 'barrel', iconId: 'water-drop' },
  'minigame.container.trough': { text: 'trough', iconId: 'water-drop' },
  'minigame.container.trough.plural': { text: 'troughs' },
  'minigame.container.pen': { text: 'pen', iconId: 'broom' },
  'minigame.container.pen.plural': { text: 'pens' },
  'minigame.container.crate': { text: 'crate', iconId: 'box' },
  'minigame.container.crate.plural': { text: 'crates' },
  'minigame.container.tray': { text: 'tray', iconId: 'box' },
  'minigame.container.tray.plural': { text: 'trays' },
  'minigame.container.box': { text: 'box', iconId: 'box' },
  'minigame.container.box.plural': { text: 'boxes' },

  // --- Fading bridge line (G-15) -------------------------------------------
  // Spoken and shown with the prompt whenever a view renders the neutral
  // rung: the plain counters are owned, out loud, as standing for the real
  // thing — never left as an unexplained maths layer.
  'minigame.fading.standFor': { text: 'These plain pieces stand for {pieces}.' },
  'minigame.fading.level': { text: 'The line stands for {pieces}. Each mark is one more.' },

  // --- Structure overlay (on_commit only) ----------------------------------
  'minigame.overlay.countChip': { text: '{name}: {n}' },
  'minigame.overlay.compare': { text: 'Look at the two piles side by side.' },
  // ——— numeric entry panel ———
  'minigame.numeric.prompt': { text: 'How many altogether?', iconId: 'note' },
  'minigame.numeric.commit': { text: "That's how many", iconId: 'check' },
  'minigame.numeric.delete': { text: 'Take one off', iconId: 'undo' },
  'minigame.numeric.countItem': { text: 'Item {n}' },

  // Counting bench — the keypad's replacement. Three forms, one voice.
  // {pieces} carries the task's own item word (piecesWord), so the label
  // never says "basket" over a scene that is not one (decision N-10).
  'minigame.counting.bench': { text: '{pieces} to count' },
  'minigame.counting.basket': { text: 'Counted in' },
  'minigame.counting.tally': { text: '{n}' },
  'minigame.counting.bead': { text: 'Bead {n}' },
  'minigame.counting.pinUp': { text: "That's my count" },
  'minigame.counting.nothingYet': { text: "Nothing counted yet." },

  // Measures pour into vessels (N-80). The scoop, dipper, jug or handful is
  // the tool, shown once; the vessel it tips into carries the count.
  'minigame.measure.source.feed': { text: 'The feed bin', iconId: 'feed-bucket' },
  'minigame.measure.source.grain': { text: 'The grain bin', iconId: 'feed-bucket' },
  'minigame.measure.source.water': { text: 'The rain barrel', iconId: 'water-drop' },
  'minigame.measure.pour.scoop': { text: 'Tip a scoop in', iconId: 'feed-bucket' },
  'minigame.measure.pour.water-scoop': { text: 'Tip a dipper in', iconId: 'water-drop' },
  'minigame.measure.pour.jug': { text: 'Pour a jug in', iconId: 'water-drop' },
  'minigame.measure.pour.grain-handful': { text: 'Throw a handful in', iconId: 'feed-bucket' },
  'minigame.measure.inVessel': { text: '{n} {pieces} in the {container}' },
  'minigame.measure.inSource': { text: '{n} {pieces} still to tip in' },
  'minigame.measure.notYet.feed': { text: "The {containers} and the feed bin don't agree yet." },
  'minigame.measure.notYet.grain': { text: "The {containers} and the grain bin don't agree yet." },
  'minigame.measure.notYet.water': { text: "The {containers} and the rain barrel don't agree yet." },
};
