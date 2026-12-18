import type { StringCatalogue } from '../index';

/**
 * Economy strings — settlement, wallet, shop, wholesaler, consequence
 * surfacing. Voice rules: style guide
 * §3 (feedback names the arrangement, never the child; no school register;
 * consequence surfacing is neutral and curious, never blaming). All copy is
 * open to a voice review.
 */
export const economy: StringCatalogue = {
  'goods.milk': { text: 'Bottle goat milk', iconId: 'goat' },
  'goods.wool': { text: 'Roll the wool', iconId: 'sheep' },
  'goods.pack.milk': { text: 'Fill a bottle', iconId: 'water-drop' },
  'goods.pack.wool': { text: 'Roll a ball', iconId: 'sheep' },
  'goods.hint.milk': { text: 'Each goat has given enough milk for two bottles. The stall pays {price} a bottle.' },
  'goods.hint.wool': { text: 'Roll two balls of wool from each fleece. The stall pays {price} a ball.' },
  'goods.progress': { text: '{count} of {total} packed' },
  'goods.sell': { text: 'Sell at the farm stall', iconId: 'coin' },
  'goods.sold': { text: 'The stall paid {amount} into your farm wallet.', iconId: 'coin' },
  'tasks.stall.milk.total': { text: 'The stall pays {price} for each bottle of milk. How much for {count} bottles?', iconId: 'goat' },
  'tasks.stall.wool.total': { text: 'The stall pays {price} per ball of wool. How much for {count} balls?', iconId: 'sheep' },
  // --- Wallet & value box ----------------------------------------------
  'economy.wallet.label': { text: 'Wallet', iconId: 'coin' },
  'economy.valuebox.label': { text: 'Value box', iconId: 'box' },

  // --- Opening the gates: the value-for-value talk (first time only) -----
  // Child-facing, so the arrangement is explained in farm terms first and
  // only then said plainly about the game itself. No pressure, no owing.
  'gates.welcome.title': { text: 'Opening the gates', iconId: 'gate' },
  'gates.welcome.line1': {
    text: 'Ready? Once these gates are open, anybody can walk in. It costs them nothing.',
  },
  'gates.welcome.line2': {
    text:
      'On the way out there is a value box. If a visitor has had a lovely time, ' +
      'they can drop something in — as much or as little as they like. It is up to them.',
  },
  'gates.welcome.line3': {
    text:
      'Some will leave nothing today, and that is fine. They are still welcome. ' +
      'Lots of them come back another day and leave something for both visits.',
  },
  'gates.welcome.line4': {
    text:
      'The only rule is being kind — kind to the animals, kind to the farm. ' +
      'Look after them, keep the place tidy, and the day is worth more to everyone.',
  },
  'gates.welcome.line5': {
    text:
      'This game works the very same way. It is free, and it stays free. ' +
      'Whoever looks after you decides what it has been worth, whenever they like.',
  },
  'gates.welcome.action.open': { text: 'Open the gates', iconId: 'gate' },

  // --- Who came today (value box, before the counting) --------------------
  'settlement.turnout.gave': { text: 'Left something in the box: {count}', iconId: 'coin' },
  'settlement.carry.earlier': { text: 'Some coins were still in the box from last time. They count too.', iconId: 'box' },
  'settlement.turnout.firstVisit': {
    text: 'Came for a look and left nothing: {count}. They know where we are now.',
    iconId: 'walk',
  },
  'settlement.turnout.cameBack': {
    text: 'Came back and left double, for last time as well: {count}',
    iconId: 'heart',
  },

  // --- Settlement (tiered scaffolding, farm-park-game-design.md §4.2) -----------------
  'settlement.open.invite': {
    text: 'The visitors left something in the value box — shall we open it?',
    iconId: 'box',
  },
  'settlement.counting.prompt': {
    text: "Count up what today's visitors left.",
    iconId: 'coin',
  },
  // NOTE `settlement.grouped.prompt` is NOT defined here: the settlement
  // overlay shows every group as its own card and then asks one question
  // about all of them, so the prompt cannot name a single group's count.
  // The slot-free wording in shell.ts is the live one (this file merges last
  // and would otherwise win, leaving raw {count}/{amount} on screen).
  'settlement.grouped.line': { text: '{count} visitors left {amount} each' },
  'settlement.stretch.prompt': {
    text: 'How much did the farm take altogether today?',
    iconId: 'coin',
  },
  'settlement.stretch.compare': {
    text: 'Yesterday the box held {yesterday}. Today it holds {today}.',
  },
  'settlement.payment.line': { text: 'One visitor left {amount}' },
  'settlement.total.line': { text: 'Altogether: {amount}', iconId: 'coin' },
  'settlement.done': { text: '{amount} goes into the farm wallet.', iconId: 'coin' },

  // --- Discrepancy surfacing (fluent tier, neutral by design) -----------
  'economy.discrepancy.surface': {
    text: "The wallet doesn't quite add up with the day. Want to take a look?",
  },
  'economy.discrepancy.found': { text: 'There it is — {amount} sorted out.' },

  // --- Consequence nudges (consolidating tier) ---------------------------
  'economy.consequence.callback': {
    text: 'The shopkeeper waves you back — the coins need another look together.',
  },
  'economy.consequence.short-delivery': {
    text: 'The delivery is here — it looks a little short of what the animals eat.',
  },
  'economy.consequence.surplus': {
    text: 'The barn is filling up with spare bags.',
  },
  'economy.consequence.topup': {
    text: 'The feed store was running low, so a neighbour dropped a bag round. Everyone gets fed.',
  },

  // --- Shop --------------------------------------------------------------
  'shop.title': { text: 'Farm shop', iconId: 'shop' },
  'shop.visit.invite': { text: 'Have a look in the farm shop', iconId: 'shop' },
  'shop.visit.afterChores': { text: 'The shop opens once the morning jobs are done.' },
  'shop.action.buy': { text: 'Buy it', iconId: 'coin' },
  'shop.action.pay': { text: 'Pay', iconId: 'coin' },
  'shop.action.keep-saving': { text: 'Keep saving', iconId: 'star' },
  'shop.savings.short': {
    text: 'Not enough in the wallet for this one yet — saving up gets you there.',
  },
  'shop.change.prompt': { text: 'It costs {price}. You paid {paid}. How much change should you get?', iconId: 'coin' },
  'shop.change.line': { text: '{amount} back into the wallet', iconId: 'coin' },
  /**
   * Wrong change. Names the two amounts and nothing else — no "wrong", no
   * "mistake", no "correct" (style guide §3.2: feedback names the arrangement,
   * never the child). Getting it wrong costs nothing: the shopkeeper has
   * already taken the right money, so the tray simply shows what should have
   * come back and the child takes it.
   */
  'shop.change.corrected': { text: 'You took {taken}. The change is {due}.', iconId: 'coin' },
  'shop.change.take': { text: 'Into the wallet', iconId: 'coin' },
  'shop.owned.label': { text: 'Yours', iconId: 'tick-circle' },

  // --- Shop items (ShopItemDef.nameKey) ----------------------------------
  'shop.item.costume-farmer-cap': { text: 'Farmer cap', iconId: 'wardrobe' },
  'shop.item.costume-red-cap': { text: 'Red cap', iconId: 'wardrobe' },
  'shop.item.costume-blue-cap': { text: 'Blue cap', iconId: 'wardrobe' },
  'shop.item.costume-straw-hat': { text: 'Straw hat', iconId: 'wardrobe' },
  'shop.item.costume-sun-hat': { text: 'Sun hat', iconId: 'wardrobe' },
  'shop.item.costume-bobble-hat': { text: 'Bobble hat', iconId: 'wardrobe' },
  'shop.item.costume-yellow-wellies': { text: 'Yellow wellies', iconId: 'wardrobe' },
  'shop.item.costume-red-wellies': { text: 'Red wellies', iconId: 'wardrobe' },
  'shop.item.costume-green-wellies': { text: 'Green wellies', iconId: 'wardrobe' },
  'shop.item.costume-blue-wellies': { text: 'Blue wellies', iconId: 'wardrobe' },
  'shop.item.costume-rainbow-scarf': { text: 'Rainbow scarf', iconId: 'wardrobe' },
  'shop.item.costume-red-scarf': { text: 'Red scarf', iconId: 'wardrobe' },
  'shop.item.costume-blue-scarf': { text: 'Blue scarf', iconId: 'wardrobe' },
  'shop.item.costume-bee-suit': { text: 'Bee suit', iconId: 'wardrobe' },
  'shop.item.costume-blue-dungarees': { text: 'Blue dungarees', iconId: 'wardrobe' },
  'shop.item.costume-red-raincoat': { text: 'Red raincoat', iconId: 'wardrobe' },
  'shop.item.dec-bunting': { text: 'Bunting', iconId: 'sparkle' },
  'shop.item.dec-flowerbed': { text: 'Flower bed', iconId: 'sparkle' },
  'shop.item.dec-bin': { text: 'Litter bin', iconId: 'broom' },
  'shop.item.dec-bin.detail': { text: 'Place the bin beside a path. Visitors within four metres can use it.' },
  'shop.item.dec-sweeper': { text: 'Sweeping robot', iconId: 'broom' },
  'shop.item.dec-sweeper.detail': { text: 'Place it near a path and solve its puzzle. It sweeps litter within six metres after a short wait.' },
  'shop.item.dec-bench': { text: 'Visitor bench', iconId: 'sparkle' },
  'shop.item.dec-scarecrow': { text: 'Scarecrow', iconId: 'sparkle' },
  'shop.item.dec-windmill': { text: 'Little windmill', iconId: 'sparkle' },
  'shop.item.act-picnic-table': { text: 'Picnic table', iconId: 'star' },

  // --- The egg stall (produce → money; the other half of the trade loop) --
  'stall.title': { text: 'The egg stall', iconId: 'egg' },
  'stall.visit.invite': { text: 'Take the basket to the stall', iconId: 'egg' },
  'stall.basket': { text: 'Your basket holds {count} eggs.', iconId: 'basket' },
  'stall.price': { text: 'The board says the stall pays {price} an egg today.', iconId: 'coin' },
  'stall.action.half': { text: 'Sell half a dozen (6 eggs)', iconId: 'egg' },
  'stall.action.dozen': { text: 'Sell a dozen (12 eggs)', iconId: 'egg' },
  'stall.sold': { text: '{amount} into the wallet. Eggs left in the basket: {left}.', iconId: 'coin' },
  'stall.keep': {
    text: 'The basket keeps until tomorrow — nothing spoils while you decide.',
  },

  // --- Wholesaler ---------------------------------------------------------
  'wholesaler.title': { text: 'Wholesaler catalogue', iconId: 'catalogue' },
  'wholesaler.visit.invite': {
    text: 'Order supplies for the days ahead',
    iconId: 'catalogue',
  },
  'wholesaler.action.order': { text: 'Order', iconId: 'note' },
  'wholesaler.delivery.tomorrow': { text: 'It will arrive tomorrow morning.' },
  'wholesaler.item.feed-bag-goat': { text: 'Goat feed bag', iconId: 'bag' },
  'wholesaler.item.feed-bag-goat.detail': { text: '{units} scoops in each bag' },
  'wholesaler.item.feed-bag-rabbit': { text: 'Rabbit feed bag', iconId: 'bag' },
  'wholesaler.item.feed-bag-rabbit.detail': { text: '{units} carrots in each bag' },
  'wholesaler.item.grain-bag': { text: 'Grain bag', iconId: 'bag' },
  'wholesaler.item.grain-bag.detail': { text: '{units} handfuls in each bag' },
  'wholesaler.item.feed-bag-duck': { text: 'Duck feed bag', iconId: 'bag' },
  'wholesaler.item.feed-bag-duck.detail': { text: '{units} handfuls in each bag' },
  'wholesaler.item.bedding-bale': { text: 'Bedding bale', iconId: 'box' },
  'wholesaler.item.bedding-bale.detail': { text: 'One bale freshens one pen' },
};
