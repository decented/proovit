import type { StringCatalogue } from '../index'

/**
 * Task prompt patterns + item names.
 *
 * Controlled language (item-generation brief decision 6): short sentences,
 * concrete nouns, one idea each, no numerals hard-coded (all numbers arrive
 * through {slots}), no school register, TTS-friendly. Keys are referenced by
 * template promptPatterns in src/content/templates.ts.
 *
 * NOTE: src/content/strings/index.ts must merge this file
 * (import { tasks } from './en-GB/tasks' + spread into the catalogue).
 *
 * TODO(feel): all prompt wording below is functional first-draft copy for the
 * one-voice review (style guide §3); rewording is free as long as {slot}
 * names, key names and the no-numerals rule are preserved.
 */
export const tasks: StringCatalogue = {
  // --- Item names (slot fill for {item}/{items}) -------------------------
  'tasks.item.straw-bundle': { text: 'bundle of straw', iconId: 'broom' },
  'tasks.item.straw-bundle.plural': { text: 'bundles of straw', iconId: 'broom' },
  'tasks.item.scoop': { text: 'scoop', iconId: 'feed-bucket' },
  'tasks.item.scoop.plural': { text: 'scoops', iconId: 'feed-bucket' },
  'tasks.item.carrot-piece': { text: 'carrot', iconId: 'feed-bucket' },
  'tasks.item.carrot-piece.plural': { text: 'carrots', iconId: 'feed-bucket' },
  'tasks.item.grain-handful': { text: 'handful of grain', iconId: 'feed-bucket' },
  'tasks.item.grain-handful.plural': { text: 'handfuls of grain', iconId: 'feed-bucket' },
  'tasks.item.egg': { text: 'egg', iconId: 'egg' },
  'tasks.item.egg.plural': { text: 'eggs', iconId: 'egg' },
  'tasks.item.coin': { text: 'coin', iconId: 'coin' },
  'tasks.item.coin.plural': { text: 'coins', iconId: 'coin' },
  'tasks.item.bag': { text: 'bag', iconId: 'bag' },
  'tasks.item.bag.plural': { text: 'bags', iconId: 'bag' },
  'tasks.item.jug': { text: 'jug', iconId: 'water-drop' },
  'tasks.item.jug.plural': { text: 'jugs', iconId: 'water-drop' },
  // Bare "scoop"/"scoops" on purpose: the water prompts say "of water"
  // themselves ("12 scoops of water"), and the browser pass caught the raw
  // key showing where this entry was missing.
  'tasks.item.water-scoop': { text: 'scoop', iconId: 'water-drop' },
  'tasks.item.water-scoop.plural': { text: 'scoops', iconId: 'water-drop' },
  'tasks.item.dropping': { text: 'poo', iconId: 'broom' },
  'tasks.item.dropping.plural': { text: 'poos', iconId: 'broom' },
  'tasks.item.stone': { text: 'stone', iconId: 'box' },
  'tasks.item.stone.plural': { text: 'stones', iconId: 'box' },
  'tasks.item.post': { text: 'post', iconId: 'box' },
  'tasks.item.post.plural': { text: 'posts', iconId: 'box' },
  'tasks.item.bedding-bale': { text: 'armful of straw', iconId: 'box' },
  'tasks.item.bedding-bale.plural': { text: 'armfuls of straw', iconId: 'box' },

  // --- Feeding: equal sharing -------------------------------------------
  'tasks.feeding.share.each': {
    text: 'Share {total} {items} between the {animalCount} {animals} so each one gets the same.',
    iconId: 'feed-bucket',
  },
  'tasks.feeding.share.each.one': {
    text: 'There is {herdSize} {animals}. Here are {total} {items} for it. How many does the {animals} get?',
    iconId: 'feed-bucket',
  },
  'tasks.feeding.share.total': {
    text: 'Give each of the {animalCount} {animals} {amountEach} {items} for breakfast.',
    iconId: 'feed-bucket',
  },
  'tasks.feeding.share.total.one': {
    text: 'There is {herdSize} {animals}. Give it {amountEach} {items} for breakfast.',
    iconId: 'feed-bucket',
  },

  // --- Feeding: fetch the total (feed order) ----------------------------
  'tasks.feeding.order.total': {
    text: 'The {animalCount} {animals} need {perAnimal} {items} each. Pick up enough for everyone.',
    iconId: 'basket',
  },
  'tasks.feeding.order.total.one': {
    text: 'There is {herdSize} {animals}. It needs {perAnimal} {items}. Pick up enough.',
    iconId: 'basket',
  },

  // --- Feeding: group making --------------------------------------------
  'tasks.feeding.groups.count': {
    text: 'Here are {total} {items}. Put {groupSize} into each crate. How many crates can you fill?',
    iconId: 'box',
  },
  'tasks.feeding.groups.remainder': {
    text: 'The bin holds {total} scoops of feed. Fill crates of {groupSize}. How many scoops are left in the bin?',
    iconId: 'feed-bucket',
  },

  // --- Feeding: fill the bowl to the line (number bonds) ----------------
  'tasks.feeding.bowl.missing': {
    text: 'The bowl holds {capacity} scoops. It has {have} in it now. Add what it needs to reach the line.',
    iconId: 'feed-bucket',
  },

  // --- Feeding: what is still to scoop out (count up) -------------------
  'tasks.feeding.topup.missing': {
    text: 'The bin held {capacity} scoops this morning. {start} scoops have gone into the bowls. How many are still to scoop out?',
    iconId: 'feed-bucket',
  },

  // --- Feeding: what the animals left behind (numeric) ------------------
  'tasks.feeding.eaten.left': {
    // N-17: the feed bin is farm stock (unbounded), so the big subtraction
    // facts live here honestly — a BOWL of 20 scoops would be a lie.
    text: 'The feed bin had {start} scoops. {taken} went out to the {animals} today. How many scoops are left?',
    iconId: 'feed-bucket',
  },

  // --- Feeding: blocks set out in equal rows (array builder) ------------
  'tasks.feeding.tray.total': {
    text: 'Set the feed blocks out in {rows} rows with {cols} in each. How many blocks fill the tray?',
    iconId: 'basket',
  },
  'tasks.feeding.tray.rows': {
    text: 'There are {total} blocks, with {cols} in each row. How many rows will the tray hold?',
    iconId: 'basket',
  },
  'tasks.feeding.tray.cols': {
    text: 'There are {total} blocks to set out in {rows} equal rows. How many go in each row?',
    iconId: 'basket',
  },

  // --- Water: fill to capacity ------------------------------------------
  'tasks.water.fill.missing': {
    text: 'The trough holds {capacity} scoops. It has {have} in it now. Add what it needs to reach the top.',
    iconId: 'water-drop',
  },

  // --- Water: counting the scoops in (numeric) --------------------------
  'tasks.counting.scoops.total': {
    text: 'The trough is dry. Count the scoops of water into it.',
    iconId: 'water-drop',
  },

  // --- Water: two buckets into one trough (numeric) ---------------------
  'tasks.water.add.total': {
    text: 'One bucket holds {a} scoops. The other holds {b}. How many scoops is that altogether?',
    iconId: 'water-drop',
  },

  // --- Water: sharing the water out ------------------------------------
  'tasks.water.share.each': {
    text: 'Share {total} scoops of water between the {animalCount} {animals} so each one gets the same.',
    iconId: 'water-drop',
  },
  'tasks.water.share.each.one': {
    text: 'There is {herdSize} {animals}. Here are {total} scoops of water for it. How many does the {animals} get?',
    iconId: 'water-drop',
  },
  'tasks.water.share.total': {
    text: 'Give each of the {animalCount} {animals} {amountEach} scoops of water.',
    iconId: 'water-drop',
  },
  'tasks.water.share.total.one': {
    text: 'There is {herdSize} {animals}. Give it {amountEach} scoops of water.',
    iconId: 'water-drop',
  },

  // --- Water: buckets filled to carry ----------------------------------
  'tasks.water.groups.count': {
    text: 'There are {total} scoops to carry. A bucket holds {groupSize}. How many buckets will you fill?',
    iconId: 'water-drop',
  },
  'tasks.water.groups.total': {
    text: 'Fill {groupCount} buckets with {groupSize} scoops in each.',
    iconId: 'water-drop',
  },
  'tasks.water.groups.remainder': {
    text: 'The barrel holds {total} scoops of water. Fill buckets of {groupSize}. How many scoops are left in the barrel?',
    iconId: 'water-drop',
  },

  // --- Water: enough for the whole round (numeric) ---------------------
  'tasks.water.round.total': {
    text: 'Each of the {animalCount} {animals} needs {perAnimal} scoops. How many scoops is that altogether?',
    iconId: 'water-drop',
  },
  'tasks.water.round.total.one': {
    text: 'There is {herdSize} {animals}. It needs {perAnimal} scoops. How many scoops is that altogether?',
    iconId: 'water-drop',
  },

  // --- Water: filled jugs lined on the rack (array builder) ------------
  'tasks.water.rack.total': {
    text: 'Line the filled jugs on the rack in {rows} rows with {cols} in each. How many jugs fill the rack?',
    iconId: 'water-drop',
  },
  'tasks.water.rack.rows': {
    text: 'There are {total} jugs, with {cols} in each row. How many rows will the rack hold?',
    iconId: 'water-drop',
  },
  'tasks.water.rack.cols': {
    text: 'There are {total} jugs to line up in {rows} equal rows. How many go in each row?',
    iconId: 'water-drop',
  },

  // --- Water: what the animals drank (numeric) -------------------------
  'tasks.water.drunk.left': {
    // N-17: the rain barrel is storage, not the trough — it can honestly
    // hold the facts the trough's real capacity cannot.
    text: 'The rain barrel had {start} scoops in it. {taken} went to the {animals}. How many scoops are left?',
    iconId: 'water-drop',
  },

  // --- Mucking out: bedding into sacks ----------------------------------
  'tasks.mucking.sacks.count': {
    text: 'There are {total} {items} to clear. A crate takes {groupSize}. How many crates will you fill?',
    iconId: 'broom',
  },
  'tasks.mucking.sacks.total': {
    text: 'Fill {groupCount} crates with {groupSize} {items} in each.',
    iconId: 'broom',
  },
  'tasks.mucking.sacks.remainder': {
    text: 'The barrow holds {total} armfuls of straw. Fill crates of {groupSize}. How many armfuls are left in the barrow?',
    iconId: 'broom',
  },

  // --- Mucking out: counting the old bedding into the barrow -------------
  'tasks.counting.straw.total': {
    text: 'The stall is deep in old straw. Count the bundles into the barrow.',
    iconId: 'broom',
  },

  // --- Mucking out: fill the barrow (fill to capacity) -------------------
  'tasks.mucking.barrow.missing': {
    text: 'The barrow holds {capacity} bundles. It has {have} in it now. Add what it needs to fill it.',
    iconId: 'broom',
  },

  // --- Mucking out: two stalls into one barrow (numeric) -----------------
  'tasks.mucking.stalls.total': {
    text: 'One stall has {a} bundles of old straw. The next has {b}. How many go in the barrow altogether?',
    iconId: 'broom',
  },

  // --- Mucking out: fresh straw left in the barn (numeric) ---------------
  'tasks.mucking.bales.left': {
    text: 'There were {start} bundles of fresh straw in the barn. {taken} went into the stalls. How many are left?',
    iconId: 'broom',
  },

  // --- Mucking out: what is still to shift (fill to capacity, count up) --
  'tasks.mucking.clear.missing': {
    // N-17: the whole pen, not one stall — a single stall takes 2-3 bundles,
    // so pen-scale is what makes {capacity} honest against the registry.
    text: 'The pen started with {capacity} bundles. You have carried out {start}. How many are still to shift?',
    iconId: 'broom',
  },

  // --- Mucking out: enough bedding for every stall (numeric) -------------
  'tasks.mucking.stalls.altogether': {
    text: 'Each of the {stalls} stalls needs {perStall} bundles of fresh straw. How many bundles is that altogether?',
    iconId: 'broom',
  },

  // --- Mucking out: fresh beds laid in equal rows (array builder) --------
  'tasks.mucking.beds.total': {
    text: 'Lay the fresh straw in {rows} rows with {cols} bundles in each. How many bundles make the beds?',
    iconId: 'broom',
  },
  'tasks.mucking.beds.rows': {
    text: 'There are {total} bundles, with {cols} in each row. How many rows of bedding will that make?',
    iconId: 'broom',
  },
  'tasks.mucking.beds.cols': {
    text: 'There are {total} bundles to lay in {rows} equal rows. How many go in each row?',
    iconId: 'broom',
  },

  // --- Egg collection: array builder ------------------------------------
  'tasks.eggs.array.total': {
    text: 'Lay the eggs in {rows} rows with {cols} in each row. How many eggs fill the tray?',
    iconId: 'egg',
  },
  'tasks.eggs.array.rows': {
    text: 'There are {total} eggs, with {cols} in each row. How many rows does the tray need?',
    iconId: 'egg',
  },
  'tasks.eggs.array.cols': {
    text: 'There are {total} eggs to lay in {rows} equal rows. How many go in each row?',
    iconId: 'egg',
  },

  // --- Egg collection: fill the egg rack (number bonds) -----------------
  'tasks.eggs.basket.missing': {
    text: 'The egg rack holds {capacity} eggs. It has {have} in it now. Add what it needs to fill it.',
    iconId: 'egg',
  },

  // --- Egg collection: what is still in the nests (count up) ------------
  'tasks.eggs.collect.missing': {
    text: 'The nests held {capacity} eggs this morning. You have collected {start}. How many are still in the nests?',
    iconId: 'egg',
  },

  // --- Egg collection: the same from every nest -------------------------
  'tasks.eggs.share.each': {
    text: 'Here are {total} eggs from the {animalCount} {animals}. Share them so every nest holds the same.',
    iconId: 'egg',
  },
  'tasks.eggs.share.each.one': {
    text: 'There is {herdSize} {animals} and {herdSize} nest. Here are {total} eggs. How many go in the nest?',
    iconId: 'egg',
  },
  // A hen lays one egg a day, so a story never has one hen lay several: the
  // eggs are what the nests hold (one nest for each hen).
  'tasks.eggs.share.total': {
    text: 'Each of the {animalCount} nests has {amountEach} eggs in it. How many eggs is that altogether?',
    iconId: 'egg',
  },
  'tasks.eggs.share.total.one': {
    text: 'There is {herdSize} {animals} and {herdSize} nest. The nest has {amountEach} eggs in it. How many eggs is that altogether?',
    iconId: 'egg',
  },

  // --- Egg collection: boxes filled to size ----------------------------
  'tasks.eggs.groups.count': {
    text: 'There are {total} eggs to pack. A box holds {groupSize}. How many boxes will you fill?',
    iconId: 'egg',
  },
  'tasks.eggs.groups.total': {
    text: 'Fill {groupCount} boxes with {groupSize} eggs in each.',
    iconId: 'egg',
  },
  'tasks.eggs.groups.remainder': {
    text: 'The basket holds {total} eggs. Fill boxes of {groupSize}. How many eggs are left in the basket?',
    iconId: 'egg',
  },

  // --- Egg collection: enough for every box (numeric) ------------------
  'tasks.eggs.crate.total': {
    text: 'Each of the {boxes} boxes takes {perBox} eggs. How many eggs is that altogether?',
    iconId: 'egg',
  },

  // --- Counting (early adapt-down; the count is on screen) ---------------
  'tasks.counting.eggs.total': {
    text: 'The hens have been busy. Count the eggs into the basket.',
    iconId: 'egg',
  },
  'tasks.counting.carrots.total': {
    text: 'Count the carrots into the bowl for the rabbits.',
    iconId: 'rabbit',
  },
  'tasks.counting.feedScoops.total': {
    text: 'Count the scoops of feed into the bowl.',
    iconId: 'feed-bucket',
  },
  'tasks.counting.grain.total': {
    text: 'Count the handfuls of grain into the bowl for the hens.',
    iconId: 'chicken',
  },

  // --- Adding: compose the feed total (feed order) -----------------------
  'tasks.adding.order.total': {
    text: 'The {animals} get {a} {items} now and {b} more later. Pick up enough for both feeds.',
    iconId: 'basket',
  },
  'tasks.adding.order.total.one': {
    text: 'There is {herdSize} {animals}. It gets {a} {items} now and {b} more later. Pick up enough for both feeds.',
    iconId: 'basket',
  },

  // --- Adding: two nests into one basket (numeric) -----------------------
  'tasks.adding.eggs.total': {
    // N-17: a shelf holds a row of nests, so the counts stay honest against
    // the flock's real yield — one nest alone never claims more than 3.
    text: 'One shelf of nests has {a} eggs. The next shelf has {b}. How many eggs go in the basket?',
    iconId: 'egg',
  },

  // --- Taking away: eggs off to the farm shop (numeric) ------------------
  'tasks.taking.eggs.left': {
    text: 'There were {start} eggs in the basket. {taken} went to the farm shop. How many are left?',
    iconId: 'egg',
  },

  // --- Water: refill the barrel (fill to capacity, count up) -------------
  'tasks.water.refill.missing': {
    text: 'The big barrel holds {capacity} scoops. It has {start} in it already. Add what it needs to reach the mark.',
    iconId: 'water-drop',
  },

  // --- Money: coin tray, making amounts, change, swapping ----------------
  'tasks.money.tray.total': {
    text: 'Visitors dropped {coinCount} coins into the tray. Each one is worth {denomValue}. How much is in the tray altogether?',
    iconId: 'coin',
  },
  'tasks.money.make.count': {
    text: 'The stall wants {price}. You are paying with {denomA} coins. How many coins make it exactly?',
    iconId: 'coin',
  },
  'tasks.money.change.back': {
    text: 'It costs {price}. You paid {denomPaid}. How much change should you get?',
    iconId: 'coin',
  },
  'tasks.money.swap.count': {
    text: 'The till needs smaller coins. How many {denomB} coins swap for one {denomA} coin?',
    iconId: 'coin',
  },

  // --- Settlement --------------------------------------------------------
  'tasks.settlement.count.total': {
    text: 'Visitors left {coinCount} coins in the value box, each worth {denomValue}. How much is in the box?',
    iconId: 'coin',
  },
  'tasks.settlement.grouped.total': {
    text: '{n} visitors left {denomA} each, and {m} visitors left {denomB} each. How much did they leave altogether?',
    iconId: 'coin',
  },
  'tasks.settlement.compare.more': {
    text: 'Today the box holds {today}. Yesterday it held {yesterday}. How much more is that?',
    iconId: 'coin',
  },
  'tasks.settlement.compare.less': {
    text: 'Today the box holds {today}. Yesterday it held {yesterday}. How much less is that?',
    iconId: 'coin',
  },
  // The egg stall — numbers ARE the real basket and today's price board
  'tasks.stall.eggs.total': {
    text: 'The stall pays {price} for every egg. There are {eggs} eggs in the basket. How much is the basket worth?',
    iconId: 'egg',
  },

  // Real-takings totalling (grouped/stretch tier — numbers ARE the day's groups)
  // N-81: the till's one question, asked beside the payment cards.
  'tasks.settlement.takings.all': {
    text: 'How much is in the box altogether?',
    iconId: 'coin',
  },
  'tasks.settlement.takings.one': {
    text: '{count1} visitors left {amount1} each. How much did they leave altogether?',
    iconId: 'coin',
  },
  'tasks.settlement.takings.two': {
    text: '{count1} visitors left {amount1} each, and {count2} visitors left {amount2} each. How much did they leave altogether?',
    iconId: 'coin',
  },
  'tasks.settlement.takings.three': {
    text: '{count1} visitors left {amount1} each, {count2} left {amount2} each, and {count3} left {amount3} each. How much did they leave altogether?',
    iconId: 'coin',
  },

  // --- Wholesaler ---------------------------------------------------------
  'tasks.wholesaler.rate.total': {
    text: 'The {herdSize} {animals} get through {bagsPerDay} bags a day between them. How many bags will {days} days take?',
    iconId: 'bag',
  },
  'tasks.wholesaler.rate.total.one': {
    text: 'There is {herdSize} {animals}. It gets through {bagsPerDay} bags a day. How many bags will {days} days take?',
    iconId: 'bag',
  },
  'tasks.wholesaler.jugs.count': {
    text: 'The trough holds {capacity} scoops of water. The jug holds {jugSize}. How many jugfuls fill the trough?',
    iconId: 'water-drop',
  },
  'tasks.wholesaler.days.count': {
    text: 'There are {bagsLeft} bags in the store. The {herdSize} {animals} use {perDay} bags a day between them. How many days will the bags last?',
    iconId: 'bag',
  },
  'tasks.wholesaler.days.count.one': {
    text: 'There are {bagsLeft} bags in the store. The {herdSize} {animals} uses {perDay} bags a day. How many days will the bags last?',
    iconId: 'bag',
  },

  // --- Purchase -----------------------------------------------------------
  'tasks.purchase.pay.count': {
    text: 'It costs {price}. You are paying with {denomA} coins. How many coins do you need?',
    iconId: 'coin',
  },
  'tasks.purchase.change.amount': {
    text: 'It costs {price}. You paid {denomPaid}. How much change should you get?',
    iconId: 'coin',
  },
  // --- Mucking out: fresh bedding shared equally --------------------------
  'tasks.mucking.share.each': {
    text: 'Share {total} {items} between the {animalCount} stalls so every stall gets the same.',
    iconId: 'broom',
  },
  'tasks.mucking.share.each.one': {
    text: 'Here are {total} {items} for a clean stall. Lay them all out.',
    iconId: 'broom',
  },
  'tasks.mucking.share.total': {
    text: 'Lay out {amountEach} {items} for each of the {animalCount} {animals}.',
    iconId: 'broom',
  },
  'tasks.mucking.share.total.one': {
    text: 'There is {herdSize} {animals}. Lay out {amountEach} {items} for it.',
    iconId: 'broom',
  },
};
