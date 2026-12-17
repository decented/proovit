import type { StringCatalogue } from '../index';

/**
 * Feedback strings — every key the DiagnosisEngine/FeedbackPlanner can emit.
 * Open to a voice review.
 *
 * Tone rules (style guide §3, binding): feedback names the ARRANGEMENT or
 * RELATION, never the child. No school register, no urgency, no praise of
 * identity. Questions are real questions. Slots like {animal} {count} are
 * filled at render time.
 *
 * Misconception families follow `feedback.mc.<family>.<notice|prompt|hint>`
 * and are referenced from src/content/misconceptions.ts `stringFamily`.
 */
export const feedbackStrings: StringCatalogue = {
  // ---- unified ladder, stages 0–6 (misconceptions brief D5) ----
  'feedback.ladder.natural-consequence': { text: "Have a look — the job isn't finished yet." },
  'feedback.ladder.restate': { text: 'Here it is one more time.', iconId: 'sound' },
  'feedback.ladder.attention-cue': { text: 'Look just here.', iconId: 'hand' },
  'feedback.ladder.conceptual-prompt': { text: 'Does everyone have the same amount?' },
  'feedback.ladder.strategic-hint': {
    text: 'Give one to each in turn, all the way round.',
    iconId: 'hand',
  },

  // ---- per-strategy stage-4 hints (one per strategy atom, atoms.ts) ----
  'feedback.ladder.strategy.count-on': {
    text: 'Start at the bigger number, then count on the rest.',
    iconId: 'hand',
  },
  'feedback.ladder.strategy.double': {
    text: 'Double one lot, then say what that makes altogether.',
    iconId: 'hand',
  },
  'feedback.ladder.strategy.near-double': {
    text: "It's nearly a double — find the double, then adjust by one.",
    iconId: 'hand',
  },
  'feedback.ladder.strategy.bridge-ten': {
    text: 'Top the ten up first, then add on what is left.',
    iconId: 'hand',
  },
  'feedback.ladder.strategy.skip-count': {
    text: 'Jump along in equal steps, calling out each stop.',
    iconId: 'hand',
  },
  'feedback.ladder.strategy.mult.distribute': {
    text: 'Split one number into easier parts, work out each part, then add them together.',
    iconId: 'hand',
  },
  'feedback.ladder.strategy.bonds.derive-tens': {
    text: 'Find the ten fact hiding inside it, then use that to work out the rest.',
    iconId: 'hand',
  },
  'feedback.ladder.strategy.change.count-up': {
    text: 'Start at the price, then count up in coins to what was paid.',
    iconId: 'hand',
  },

  'feedback.ladder.partial-demo': {
    text: "Watch this one step. Then it's your turn.",
    iconId: 'play',
  },
  'feedback.ladder.worked-demo': {
    text: 'Watch the whole thing — you do the last part.',
    iconId: 'play',
  },

  // ---- outcomes, slips, friction ----
  'feedback.outcome.settled': {
    text: 'All settled — everyone has what they need.',
    iconId: 'tick-circle',
  },
  'feedback.outcome.even-share': { text: "{count} each — everyone's fed.", iconId: 'tick-circle' },
  'feedback.slip.restore': { text: "Back as it was. Carry on when you're ready." },
  'feedback.friction.another-way': { text: 'Want to do this a different way?', iconId: 'hand' },
  'feedback.friction.tap-offer': {
    text: 'You can tap instead of dragging, if you like.',
    iconId: 'touch',
  },

  // ---- consequence nudges (tier routing, farm-park-game-design.md §4.5) ----
  'feedback.nudge.shopkeeper-callback': {
    text: "The shopkeeper waves you back — the coins and the list don't match yet.",
    iconId: 'shop',
  },
  'feedback.nudge.short-delivery': {
    text: 'The delivery feels light. Some bags seem to be missing.',
    iconId: 'bag',
  },
  'feedback.discover.wallet-short': {
    text: "The money box doesn't match the day's takings.",
    iconId: 'coin',
  },
  'feedback.discover.hay-stacking': {
    text: 'Spare bags are piling up by the barn.',
    iconId: 'box',
  },
  'feedback.settle.surface': {
    text: "One number here doesn't match. Want to take a look?",
    iconId: 'coin',
  },
  'feedback.emergency.top-up': {
    text: "There's always a spare bag in the barn. Everyone gets their dinner.",
    iconId: 'bag',
  },

  // ---- misconception families: counting ----
  'feedback.mc.count-sequence.notice': { text: 'The counting words got tangled in the middle.' },
  'feedback.mc.count-sequence.prompt': { text: 'What comes just after {count}?' },
  'feedback.mc.count-sequence.hint': { text: 'Count along the fence posts, one at a time.' },
  'feedback.mc.one-each.notice': { text: 'Some animals got counted twice.' },
  'feedback.mc.one-each.prompt': { text: 'Can you touch each one as you count?' },
  'feedback.mc.one-each.hint': { text: "Move each one across as it's counted." },
  'feedback.mc.how-many.notice': {
    text: 'The last number you say tells how many there are altogether.',
  },
  'feedback.mc.how-many.prompt': { text: 'How many altogether — without counting them again?' },
  'feedback.mc.any-order.notice': { text: 'Counting in a different order gives the same amount.' },
  'feedback.mc.any-order.prompt': { text: 'Start from the other end — how many now?' },
  'feedback.mc.spread-out.notice': {
    text: 'Spread out or squeezed together, the amount stays the same.',
  },
  'feedback.mc.spread-out.prompt': { text: 'Which pen really has more? Count and see.' },

  // ---- misconception families: early number ----
  'feedback.mc.count-on.notice': { text: 'You can start from the bigger pile and count on.' },
  'feedback.mc.count-on.prompt': { text: 'Start at {a} — where do you land?' },
  'feedback.mc.count-on.hint': {
    text: 'Hold the big number in your head, then count on the rest.',
  },
  'feedback.mc.other-splits.notice': { text: 'That total can split in more than one way.' },
  'feedback.mc.other-splits.prompt': { text: "What's another way to split {total}?" },
  'feedback.mc.numeral-build.notice': { text: 'That symbol stands for a real amount.' },
  'feedback.mc.numeral-build.prompt': { text: 'Can you build {a} with the pieces?' },
  'feedback.mc.what-happened.notice': {
    text: 'The story tells you what happened to the animals.',
  },
  'feedback.mc.what-happened.prompt': { text: 'Did the pen end up with more, or fewer?' },

  // ---- misconception families: add/sub & equals ----
  'feedback.mc.balance.notice': { text: 'Both sides of the sign hold the same amount.' },
  'feedback.mc.balance.prompt': { text: 'Do both trays hold the same?' },
  'feedback.mc.balance.hint': { text: 'Make this side match that side.' },
  'feedback.mc.which-numbers.notice': { text: 'Only some of the numbers belong to this job.' },
  'feedback.mc.which-numbers.prompt': { text: 'Which numbers does the job need?' },
  'feedback.mc.which-way-round.notice': {
    text: "Sometimes the ones column hasn't enough — a ten can be opened.",
  },
  'feedback.mc.which-way-round.prompt': { text: 'Are there enough ones to take away?' },
  'feedback.mc.which-way-round.hint': { text: 'Swap one ten for ten ones first.' },
  'feedback.mc.compare.notice': { text: 'Finding the difference means matching them up.' },
  'feedback.mc.compare.prompt': { text: 'How many more does this pen have?' },
  'feedback.mc.compare.hint': { text: 'Line them up side by side and see what sticks out.' },
  'feedback.mc.whole-parts.notice': { text: 'The whole is made of its two parts.' },
  'feedback.mc.whole-parts.prompt': { text: 'Which part is hiding?' },
  'feedback.mc.whole-parts.hint': { text: 'Take the part you know away from the whole.' },
  'feedback.mc.full-ten.notice': { text: 'Ten ones make one ten — it moves across.' },
  'feedback.mc.full-ten.prompt': { text: 'What happens when the ones column fills up?' },
  'feedback.mc.full-ten.hint': { text: 'Bundle ten ones into one ten, then add it in.' },

  // ---- misconception families: mult/div ----
  'feedback.mc.groups-vs-size.notice': {
    text: "Groups and what's inside them are different counts.",
  },
  'feedback.mc.groups-vs-size.prompt': { text: 'How many groups — and how many in each one?' },
  'feedback.mc.groups-vs-size.hint': { text: 'Count the groups first. Then peek inside one.' },
  'feedback.mc.share-or-group.notice': {
    text: 'Sharing out and making groups are different jobs.',
  },
  'feedback.mc.share-or-group.prompt': {
    text: 'Are we sharing these out, or making groups of {groupSize}?',
  },
  'feedback.mc.known-fact.notice': { text: 'A fact you already know can help here.' },
  'feedback.mc.known-fact.prompt': { text: 'Which fact is close to this one?' },
  'feedback.mc.order-matters.notice': {
    text: 'In sharing, which pile gets shared out matters.',
  },
  'feedback.mc.order-matters.prompt': {
    text: 'Which pile is being shared — and between how many?',
  },
  'feedback.mc.left-over.notice': { text: 'There are some left over.' },
  'feedback.mc.left-over.prompt': { text: 'What should happen to the ones left over?' },
  'feedback.mc.left-over.hint': { text: 'The spare ones can go somewhere sensible — where?' },
  'feedback.mc.unequal-groups.notice': { text: "These two piles aren't the same yet." },
  'feedback.mc.unequal-groups.prompt': { text: 'Which pile has more?' },
  'feedback.mc.unequal-groups.hint': {
    text: 'Give one to each pile in turn until they match.',
  },
  'feedback.mc.nearly-there-fact.notice': {
    text: 'The sharing plan works — one fact needs a check.',
  },
  'feedback.mc.nearly-there-fact.prompt': { text: 'What is {a} lots of {b}?' },

  // ---- misconception families: money ----
  'feedback.mc.coin-value.notice': { text: 'Some coins are worth more than others.' },
  'feedback.mc.coin-value.prompt': { text: 'Which is worth more — this coin, or these two?' },
  'feedback.mc.coin-value.hint': {
    text: "Sort the coins by what they're worth, then add them up.",
  },
  'feedback.mc.change-left.notice': { text: "Change is what's left after paying." },
  'feedback.mc.change-left.prompt': { text: 'After paying {price}, how much is left?' },
  'feedback.mc.change-left.hint': { text: 'Take the cost away from what was handed over.' },
};
