import type { StringCatalogue } from '../index';

/**
 * Parent-area strings (adult register, same kindness — style guide §6).
 * Spec §17 tone: plain language, "secure / growing", no scores, no
 * comparisons, no ages, no speed, no diagnostic terms.
 *
 * The learner model's `summariseProgress` uses:
 *   - `parent.domain.<domain>` as each domain's labelKey
 *   - `parent.summary.<domain>.secure` / `parent.summary.<domain>.growing`
 */
export const parent: StringCatalogue = {
  'parent.jump.show': { text: 'Sections', iconId: 'book' },
  'parent.jump.keepers': { text: 'Keepers and backups' },
  'parent.jump.group': { text: 'Groups' },
  'parent.jump.week': { text: 'Weekly note' },
  'parent.jump.maths': { text: 'Maths and practice' },
  'parent.jump.time': { text: 'Time and play limits' },
  'parent.jump.support': { text: 'Reading and sound' },
  'parent.jump.money': { text: 'Money and purchases' },
  'parent.jump.device': { text: 'Offline and graphics' },
  'parent.jump.sheets': { text: 'Activity sheets' },
  'parent.jump.data': { text: 'Data and PIN' },
  'parent.sheets.title': { text: 'Family activity sheets', iconId: 'book' },
  'parent.sheets.first': { text: 'First visits and the kitchen-table café' },
  'parent.sheets.market': { text: 'Market day at the kitchen table' },
  'parent.sheets.lunch': { text: 'Two more for lunch' },
  'parent.sheets.notes': { text: 'Optional play and learning observations' },
  'parent.device.title': { text: 'Check this device', iconId: 'gear' },
  'parent.device.build': { text: 'Game build {build}' },
  'parent.device.development': { text: 'Development build' },
  'parent.device.files.check': { text: 'Check offline files' },
  'parent.device.files.checking': { text: 'Checking this browser’s offline copy…' },
  'parent.device.files.complete': { text: 'All the offline files for this build are here. After saving, try reopening the farm without a connection in this browser profile.' },
  'parent.device.files.incomplete': { text: 'Some offline files are missing. Stay connected and reopen the farm. Keep your site data so you keep your farms.' },
  'parent.device.files.unknown': { text: 'We couldn’t confirm an offline copy. Stay connected, let the game finish loading and check again. If necessary, reopen the farm in this browser profile.' },
  'parent.device.about': { text: 'You can check how smoothly the 3D farm runs for one visit. Only frame timings by scene and graphics setting are kept in this tab. Nothing is sent. Reloading clears the check.' },
  'parent.device.off': { text: 'The check is off.' },
  'parent.device.start': { text: 'Check the next visit', iconId: 'play' },
  'parent.device.cancel': { text: 'Cancel check', iconId: 'cross-soft' },
  'parent.device.clear': { text: 'Clear results', iconId: 'undo' },
  'parent.device.replace': { text: 'Replace with a new check', iconId: 'replay' },
  'parent.device.pending': { text: 'Go back and play. Walk around, zoom and watch the visitors if the gate is open. Save and leave the farm, then open Grown-ups again before reloading.' },
  'parent.device.empty': { text: 'No moving frames were measured on this visit.' },
  'parent.device.done': { text: 'The check has finished. Shorter gaps between frames mean smoother movement. The figures show the graphics actually used. Paused screens and hidden tabs are left out.' },
  'parent.device.farm': { text: 'Farm' },
  'parent.device.room': { text: 'Indoor jobs' },
  'parent.device.visitors': { text: 'Farm with visitors' },
  'parent.device.result': { text: '{scene} · {tier} · Gaps between frames · {count} measured. Average {average} ms. Longest {longest} ms. {long} lasted at least {threshold} ms.' },
  'parent.worlds.week': { text: '{name}’s week' },
  'parent.worlds.tried': { text: 'Practised this activity.' },
  'parent.worlds.count': { text: 'counting to {n}' },
  'parent.worlds.title': { text: 'Using the same idea in different places' },
  'parent.worlds.places': { text: 'This week’s places included {names}.' },
  'parent.worlds.practice': { text: 'After {from}, your keeper practised {fact} in {to}.' },
  'parent.worlds.immediate': { text: 'Soon after {from}, your keeper used a different action in {to} for {fact} on the first try. The first example was still recent.' },
  'parent.worlds.later': { text: 'After a gap of at least a day, your keeper used {fact} from {from} in {to}, on a first try with a different action and no in-game help.' },
  'parent.worlds.different': { text: 'Your keeper used {fact} from {from} in {to} with a different action, on a first try without in-game help.' },
  'parent.worlds.limit': { text: 'These examples describe play on this device. To see what sticks, try the idea another day with objects at home.' },
  'parent.note.title': {text: '{name}’s week on the farm'},
  'parent.note.print': {text: 'Print this keeper’s note'},
  'parent.note.empty': {text: 'There is no worked example to show from this week yet.'},
  'parent.note.compareQuestion': {text: 'The left pan held {left} and the right held {right}. Which held more, or were they the same?'},
  'parent.note.direct': {text: 'Answered {amount} on the first try without an in-game hint.'},
  'parent.note.pieces': {text: 'Used the pieces and found {amount} on the first try without an in-game hint.'},
  'parent.note.help': {text: 'Reached {amount} with in-game help.'},
  'parent.note.retry': {text: 'Reached {amount} after another try.'},
  'parent.note.practice': {text: 'Worked on this farm job.'},
  'parent.note.unseen.ten': {text: 'No recorded ten-space filling example this week.'},
  'parent.note.unseen.groups': {text: 'No recorded multiplication or division example this week.'},
  'parent.note.home.ten': {text: 'At home, lay out eight spoons for ten places. Ask how many more you need. Your child can move the spoons or tell you.'},
  'parent.note.home.groups': {text: 'At home, set out twelve spoons and put four at each pretend café table. Ask how many tables you can set.'},
  // ——— PIN gate ———
  'parent.gate.title': { text: "Grown-ups' area", iconId: 'parent-lock' },
  'parent.gate.enterPin': { text: 'Enter your 4-digit PIN.' },
  'parent.gate.setPin': { text: "Choose a 4-digit PIN for the grown-ups' area." },
  'parent.gate.confirmPin': { text: 'Enter the same PIN once more to confirm.' },
  'parent.gate.mismatch': { text: "Those didn't match. Choose a PIN and confirm it once more." },
  'parent.gate.noMatch': { text: "That doesn't match the saved PIN." },
  'parent.gate.clear': { text: 'Clear', iconId: 'undo' },
  'parent.gate.digit': { text: '{digit}' },
  'parent.pin.change': { text: 'Change PIN', iconId: 'gear' },

  // ——— Sections ———
  'parent.section.profiles': { text: 'Profiles', iconId: 'home' },
  'parent.section.free': { text: 'Why this is free', iconId: 'heart' },
  'parent.section.pocket': { text: 'Pocket money', iconId: 'coin' },
  'parent.section.settle': { text: 'Settling up', iconId: 'coin' },
  'parent.section.session': { text: 'Session guidance', iconId: 'book' },
  'parent.section.support': { text: 'Audio and reading support', iconId: 'sound' },
  'parent.section.playTime': { text: 'Time in each world', iconId: 'sunrise' },
  'parent.section.time': { text: 'Time on the farm', iconId: 'sunrise' },
  'parent.section.purchases': { text: 'What they bought', iconId: 'basket' },
  'parent.section.progress': { text: 'Progress', iconId: 'star' },
  'parent.section.data': { text: 'Data', iconId: 'box' },
  'parent.section.ai': { text: 'AI features', iconId: 'sparkle' },

  // ——— Profiles management ———
  'parent.profiles.create': { text: 'Add a profile', iconId: 'plus' },
  'parent.profiles.rename': { text: 'Rename', iconId: 'note' },
  'parent.profiles.renameSave': { text: 'Save name', iconId: 'check' },
  'parent.profiles.delete': { text: 'Delete profile', iconId: 'cross-soft' },
  'parent.profiles.deleteConfirm': {
    text: "Delete {name}'s profile and all of its records? This can't be undone.",
  },
  'parent.profiles.deleteYes': { text: 'Yes, delete it', iconId: 'cross-soft' },
  'parent.profiles.deleteNo': { text: 'Keep it', iconId: 'check' },

  // ——— Session-length guidance (advice — D11; the one enforced length is the playtime after the jobs, N-78) ———
  'parent.session.guidance': {
    text:
      'One job makes a good short visit. Choose “Save and finish for now” on the care board ' +
      'to return to the same morning later today. A later date brings fresh jobs. A whole farm day is designed for around ' +
      'ten to fifteen minutes. Choose the rhythm that suits your family. If you set pocket money, more farm ' +
      'days do mean more guests and so more of it — but that is your arrangement ' +
      'with your child, not ours with either of you. The learning does not need it.',
  },

  // ——— Support settings ———
  'parent.support.hint': {
    text: "These settings also live in the child's own Settings screen. Changes here apply to the selected child.",
  },

  // ——— Time on the farm (retrospective only — never a countdown, D-x) ———
  'parent.time.thisWeek': { text: 'About {minutes} minutes this week' },
  'parent.time.otherWorld': { text: '{name} · about {minutes} minutes this week' },
  'parent.time.shortWorld': { text: '{name} · a short visit this week' },
  'parent.time.daysOnFarm': { text: '{days} days on the farm' },

  // ——— What they bought (purchase log — spec §17: checkable, not claimed) ———
  'parent.purchases.walletTotal': { text: 'Farm wallet holds {amount}' },
  'parent.purchases.empty': { text: 'Nothing bought yet.' },
  'parent.purchases.unknownItem': { text: 'Something from the farm shop' },

  // ——— Progress summary ———
  'parent.progress.child': { text: 'Showing: {name}' },
  'parent.progress.sessionsThisWeek': { text: 'Visits to the farm this week: {n}' },
  'parent.progress.secureTitle': { text: 'Feels secure' },
  'parent.progress.growingTitle': { text: 'Growing now' },
  'parent.progress.trickyTitle': { text: 'Finding tricky just now' },
  // G-13: declines shown as a fact about pacing, never a fault. The farm
  // respects a "not today" and so does this screen.
  'parent.progress.restingTitle': { text: 'Set aside for now — they said "not today" to:' },
  'parent.progress.currentContentSecure': {
    text: 'The maths currently available on the farm looks secure. Future visits give them chances to recall it and use it in different jobs.',
  },
  'parent.progress.empty': { text: 'Nothing recorded yet — the picture builds as they play.' },

  // ——— Domain labels ———
  'parent.domain.counting': { text: 'Counting' },
  'parent.domain.bonds': { text: 'Number pairs' },
  'parent.domain.addsub': { text: 'Adding and taking away' },
  'parent.domain.mult': { text: 'Times tables and groups' },
  'parent.domain.div': { text: 'Sharing and grouping' },
  'parent.domain.place': { text: 'Tens and ones' },
  'parent.domain.money': { text: 'Money' },

  // ——— Plain-language summary lines (spec §17: what's secure / what's growing) ———
  'parent.summary.counting.secure': {
    text: 'Counts a set one by one and trusts the last number as the total',
  },
  'parent.summary.counting.growing': {
    text: 'Counting on from a number instead of starting back at one',
  },
  'parent.summary.bonds.secure': { text: 'Knows their pairs that make 10' },
  'parent.summary.bonds.growing': { text: 'Using pairs that make 10 inside bigger sums' },
  'parent.summary.addsub.secure': { text: 'Adds and takes away small numbers with confidence' },
  'parent.summary.addsub.growing': { text: 'Bridging through 10 when adding and taking away' },
  'parent.summary.mult.secure': { text: 'Sees multiplication as equal groups and builds arrays' },
  'parent.summary.mult.growing': { text: 'Recalling table facts without counting up each time' },
  'parent.summary.div.secure': { text: 'Shares things out fairly and spots equal groups' },
  'parent.summary.div.growing': { text: 'Using grouping to work out how many groups fit' },
  'parent.summary.place.secure': { text: 'Sees a two-digit number as tens and ones' },
  'parent.summary.place.growing': { text: 'Splitting numbers into tens and ones to work with them' },
  'parent.summary.money.secure': { text: 'Recognises coins and puts amounts together' },
  'parent.summary.money.growing': {
    text: 'Making an exact amount with different coins, and checking change',
  },

  // ——— Finding tricky just now (spec §17: an opportunity being worked on,
  // never a deficit — this is Repair worded for a parent) ———
  'parent.summary.counting.findingHard': {
    text: 'Keeping count without losing the thread partway',
  },
  'parent.summary.bonds.findingHard': {
    text: 'Trusting the pairs that make 10 rather than re-counting them',
  },
  'parent.summary.addsub.findingHard': {
    text: 'Taking away when the numbers cross over a ten',
  },
  'parent.summary.mult.findingHard': {
    text: 'Keeping equal groups equal when building them',
  },
  'parent.summary.div.findingHard': {
    text: 'Sharing out so everyone ends up with the same amount',
  },
  'parent.summary.place.findingHard': {
    text: 'Holding on to the tens while working with the ones',
  },
  'parent.summary.money.findingHard': {
    text: 'Mixing different coins to make one amount',
  },

  // ——— Concrete examples, paired 1:1 with the summary lines above:
  // what the child actually did, not just the topic name. ———
  'parent.example.counting.secure': {
    text:
      'For example: counted every egg in the basket once, out loud, and trusted the last ' +
      'number without checking again.',
  },
  'parent.example.counting.growing': {
    text: "For example: started at four eggs already in the basket and carried on '5, 6, 7' instead of starting over from one.",
  },
  'parent.example.bonds.secure': {
    text: "For example: filled a feed tray of ten straight away, saying '6 and 4' without counting each one out.",
  },
  'parent.example.bonds.growing': {
    text: 'For example: split 8 into 3 and 5 to help make a bigger total at the coin tray.',
  },
  'parent.example.addsub.secure': {
    text: 'For example: worked out how many carrots were left after the rabbits ate three, without recounting from the start.',
  },
  'parent.example.addsub.growing': {
    text: 'For example: worked out 8 add 5 by going up to 10 first, rather than counting on one by one.',
  },
  'parent.example.mult.secure': {
    text: 'For example: laid out three rows of four eggs and said there were twelve, without counting them one at a time.',
  },
  'parent.example.mult.growing': {
    text: 'For example: is starting to say what four lots of five makes straight away for some of the tables, though others still need counting out.',
  },
  'parent.example.div.secure': {
    text: 'For example: shared twelve carrots evenly between three goats, four to each, with none left over.',
  },
  'parent.example.div.growing': {
    text: 'For example: is starting to work out how many bags of four eggs fit in a crate of twelve by grouping, rather than sharing one at a time.',
  },
  'parent.example.place.secure': {
    text: 'For example: packed 34 eggs as three full trays of ten and four loose, and said the number straight away.',
  },
  'parent.example.place.growing': {
    text: 'For example: is starting to see that 34 eggs means three full trays and four loose, rather than counting all thirty-four.',
  },
  'parent.example.money.secure': {
    text: 'For example: picked out a 20p and a 5p to make 25p at the shop without help.',
  },
  'parent.example.money.growing': {
    text: 'For example: is starting to check the change handed back at the coin tray against what was owed.',
  },

  // ——— Concrete examples for the finding-tricky lines, same pairing rule.
  // Each one says what the farm is doing about it, so a parent reads a plan,
  // not a worry. ———
  'parent.example.counting.findingHard': {
    text: 'For example: counting a big basket sometimes skips or repeats one — the farm is offering smaller baskets and counting together for now.',
  },
  'parent.example.bonds.findingHard': {
    text: 'For example: still checks that 6 and 4 really make 10 by counting — the feed trays keep showing the pairs until they feel certain.',
  },
  'parent.example.addsub.findingHard': {
    text: 'For example: taking 5 from 12 still needs working out piece by piece — the chores are staying with friendlier numbers while it settles.',
  },
  'parent.example.mult.findingHard': {
    text: 'For example: rows of eggs sometimes end up uneven — the trays are showing where each row stops so equal groups feel solid first.',
  },
  'parent.example.div.findingHard': {
    text: 'For example: sharing carrots out sometimes leaves one goat short — the farm is handing out one round at a time until it comes right.',
  },
  'parent.example.place.findingHard': {
    text: 'For example: full trays of ten sometimes get counted egg by egg — the packing is showing tens as whole trays until that feels safe.',
  },
  'parent.example.money.findingHard': {
    text: 'For example: making 25p still means reaching for lots of small coins — the shop is keeping amounts simple while coin-mixing grows.',
  },

  // ——— Why this is free (the arrangement, said plainly — no figure on the
  // screen, no input box. The only numbers a grown-up meets in this area
  // belong to their own child.) ———
  'parent.free.intro': {
    text:
      'Little Acres is free and open source. No subscription, no advertising, ' +
      'nothing behind a paywall, nothing that runs out. That stays true whether ' +
      'you ever give us a penny or not.',
  },
  'parent.free.model': {
    text:
      'It cost us time, money and a good deal of stubbornness to build. So we ask ' +
      'the way the farm asks its visitors: come in, have a proper look, and decide ' +
      'afterwards what it was worth. Nothing signed, nothing owed, nothing we could ' +
      'enforce if we tried.',
  },
  'parent.free.ways': {
    text:
      "Value isn't only money. Time and talent count the same — report a fault, " +
      'write a lesson, translate it, or tell one other family about us.',
  },

  // ——— Pocket money (the household's own arrangement with its own child;
  // no part of it comes to us) ———
  'parent.pocket.intro': {
    text:
      'The coins on the farm are pretend and everything in the farm shop is free. ' +
      'This is where you can put real money behind them, so that what your child ' +
      'chooses to buy actually costs them something.',
  },
  'parent.pocket.how': {
    text:
      'The money comes from the guests, not from us. Visitors leave what they think ' +
      'the day was worth — some a few pence, some nothing at all, some come back and ' +
      'settle for two visits at once. Your child counts the box at the end of every ' +
      'farm day, and what they spend in the farm shop they do not take home.',
  },
  'parent.pocket.neverUs': {
    text:
      "What's left is yours to hand over at the end of the {period}. It never comes " +
      'near us — no real money moves inside the game, and there is nothing to pay ' +
      'anyone, ever.',
  },
  'parent.pocket.amountLabel': { text: 'Amount', iconId: 'coin' },
  'parent.pocket.amountHint': {
    text: 'Leave it at nothing to keep the farm coins purely pretend. You can change it any time.',
  },
  'parent.pocket.currencyLabel': { text: 'Currency', iconId: 'coin' },
  'parent.pocket.currencyHint': {
    text:
      'The currency you would hand over in, and the one the farm shows its own ' +
      'coins in. The farm money is pretend either way.',
  },
  'parent.pocket.periodLabel': { text: 'How often', iconId: 'book' },
  'parent.pocket.period.weekly': { text: 'Each week', iconId: 'sun' },
  'parent.pocket.period.monthly': { text: 'Each month', iconId: 'moon' },
  'parent.pocket.period.quarterly': { text: 'Every three months', iconId: 'star' },
  // Bare nouns for mid-sentence use ("at the end of this {period}").
  'parent.pocket.periodNoun.weekly': { text: 'week' },
  'parent.pocket.periodNoun.monthly': { text: 'month' },
  'parent.pocket.periodNoun.quarterly': { text: 'three months' },
  'parent.pocket.action.saveAmount': { text: 'Save amount', iconId: 'check' },

  // The arithmetic, shown BEFORE they commit to a figure — with a worked
  // example, so a household whose child plays a few days a week can set the
  // amount higher and land where they meant to.
  'parent.pocket.mathsHeading': { text: 'How it works out' },
  'parent.pocket.maths': {
    text:
      'We take what the guests actually left over the {period}, measure it against ' +
      'what a full {period} of daily play is worth, and pay that share of your ' +
      'amount. It never goes above {amount}, whatever kind of run they have.',
  },
  'parent.pocket.wobble': {
    text:
      'So the figure wobbles, the way a tip jar wobbles. A generous week really is ' +
      'worth more than a thin one, and a day when nobody leaves anything is worth ' +
      'nothing — that is the lesson, not a fault.',
  },
  'parent.pocket.worked': {
    text:
      'At {amount} a {period} — daily play with average guests earns close to the ' +
      'full {amount}. Three days a week earns nearer {estimate}, before anything ' +
      'they spend in the shop. Set it higher if that is lower than you meant.',
  },
  'parent.pocket.notARequirement': {
    text:
      'This is a reward, not a requirement. The maths works just as well on three ' +
      'days a week as on seven.',
  },
  // Handing it over in real coins — the piggy-bank moment, and one more
  // counting task for a child who has just counted the value box.
  'parent.pocket.coinsHeading': { text: 'Coins to hand over' },
  'parent.pocket.coins': { text: '{coins}' },
  'parent.pocket.coinsHint': {
    text:
      'Handing it across in coins gives them one more thing to count, and gives you ' +
      'a bank of mum and dad to swap them at. Nothing here has to be exact — it is ' +
      'your money and your call.',
  },
  'parent.pocket.coinLine': { text: '{count} × {denomination}' },

  // Live state of the current period.
  'parent.pocket.stateHeading': { text: 'This {period} so far' },
  'parent.pocket.stateDays': { text: 'Farm days played: {days} of {periodDays}' },
  'parent.pocket.stateEarned': { text: 'Earned from the guests so far: {earned} of {amount}' },
  'parent.pocket.stateTakings': { text: 'Left in the value box this {period}: {takings}' },
  'parent.pocket.stateSpent': { text: 'Spent in the farm shop: {spent}' },
  'parent.pocket.stateDue': { text: 'To hand over so far: {due}' },
  'parent.pocket.stateRemaining': { text: 'Days left in this {period}: {days}' },
  'parent.pocket.statePeriodUp': { text: 'The {period} is up — settle below whenever suits.' },
  'parent.pocket.stateNoAmount': {
    text:
      'No amount set — the farm coins stay pretend and there is nothing to hand ' +
      'over. Everything works exactly the same.',
  },

  // ——— Settle-up: the child's handover first, ours second and smaller ———
  'parent.settle.summary': {
    text: '{days} farm days. {name} earned {earned} and spent {spent} of it in the farm shop.',
  },
  // Nothing bought: the spend clause would be a £0.00 nobody needs to read.
  'parent.settle.summaryNoSpend': { text: '{days} farm days. {name} earned {earned}.' },
  'parent.settle.due': { text: 'That works out at {due} to hand over.' },
  'parent.settle.lesson': {
    text:
      "The {spent} they didn't take home is what those things cost them. That is the " +
      'whole point — real things cost real money.',
  },
  'parent.settle.nothingSpent': {
    text: 'They spent nothing on the farm this {period}, so they take home the lot.',
  },
  'parent.settle.noAmount': {
    text:
      'No pocket money is set, so there is nothing to hand over. Closing the {period} ' +
      'just starts the count again.',
  },
  'parent.settle.childFallback': { text: 'Your child' },
  'parent.settle.action.handedOver': { text: 'Handed it over', iconId: 'check' },
  'parent.settle.action.freshPeriod': { text: 'Start a fresh {period}', iconId: 'check' },
  // The quiet way in before the period is up — settling early is always
  // allowed, and it must not wear the same label as the button that closes.
  'parent.settle.action.settleNow': { text: 'Settle up now', iconId: 'coin' },

  // ——— And us. No target, no suggestion, and always optional. ———
  'parent.give.prompt': { text: 'And us? Only if it was worth something to you.' },
  'parent.give.action.open': { text: 'Give something', iconId: 'heart' },
  'parent.give.choose': {
    text: 'Whatever you think it was worth. There is no target and no suggestion.',
  },
  'parent.settle.amountLabel': { text: 'What you would like to give', iconId: 'coin' },
  'parent.settle.methods': { text: 'How would you like to send it?' },
  'parent.settle.method.card': { text: 'Card', iconId: 'note' },
  'parent.settle.method.paypal': { text: 'PayPal', iconId: 'note' },
  'parent.settle.method.bank': { text: 'Bank transfer', iconId: 'note' },
  'parent.settle.method.lightning': { text: 'Bitcoin over Lightning', iconId: 'sparkle' },
  'parent.settle.placeholder': {
    text:
      'Payment rails are not switched on yet — nothing has been taken and no card ' +
      'details are held anywhere. We have noted what you chose so the figure is ' +
      'not lost, and the farm carries on regardless.',
  },
  'parent.settle.action.notThisTime': { text: 'Not this time', iconId: 'hand' },
  'parent.settle.action.done': { text: 'Done', iconId: 'check' },
  'parent.settle.recorded': {
    text: 'Noted: {amount}. Thank you for having us.',
  },
  'parent.settle.recordedNothing': {
    text: 'Noted: nothing this time, and no hard feelings. Nothing about the game changes.',
  },
  'parent.settle.historyHeading': { text: 'Previous periods' },
  'parent.settle.historyLine': {
    text: '{date} — {handed} to your child, {amount} to us ({days} farm days)',
  },
  'parent.settle.historyEmpty': { text: 'Nothing settled yet.' },
  'parent.settle.historyTotal': { text: 'Given to us so far, all together: {amount}' },

  // ——— Data controls ———
  'parent.data.hint': { text: "Everything lives on this device, and Proovit never receives any of it. Words can leave it in two ways, neither to Proovit: to the AI provider you choose, if you switch on the optional AI features; and, on a device with no built-in English voice, to the browser maker's online voice service, which reads the spoken labels. Turning off 'Read things out loud' in Settings avoids the second." },
  'parent.data.deleteNote': {
    text: "Deleting a profile removes the child's farm, settings and learning records from this device.",
  },

  // ——— AI features (entry point; the screen itself is ai.settings.*) ———
  'parent.ai.hint': {
    text: "Optional, and off by default. Add your own key with an AI provider to switch on a nicer voice and reworded spoken hints. Nothing is sent until you do, and nothing here is needed to play.",
  },
  'parent.ai.open': { text: 'Set up AI features', iconId: 'sparkle' },

  // ——— England curriculum links shown beside practice reports ———
  'parent.curriculum.heading': { text: 'England curriculum links for this practice' },
  'parent.curriculum.link': { text: 'DfE Year {year} · {topic}' },
  'parent.curriculum.topic.addsub': { text: 'addition and subtraction' },
  'parent.curriculum.topic.multdiv': { text: 'multiplication and division' },
  'parent.curriculum.objective.bonds1': { text: 'Use pairs of numbers and their related subtractions with totals up to 20.' },
  'parent.curriculum.objective.bonds2': { text: 'Recall addition and subtraction facts up to 20 and use them to work out problems.' },
  'parent.curriculum.objective.tables2': { text: 'Use the 2, 5 and 10 tables to recall products and solve the related divisions.' },
  'parent.curriculum.objective.tables3': { text: 'Use the 3, 4 and 8 tables for multiplication and the related division facts.' },
  'parent.curriculum.objective.tables4': { text: 'Recall products through 12 × 12 together with their division facts.' },
};
