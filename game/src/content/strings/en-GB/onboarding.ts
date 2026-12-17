/**
 * Pip's lines. She is the farm hand who has been minding the place until the
 * new keeper arrived — a friendly adult at child height (style guide §3).
 * She hands the farm over; she never teaches, tests or hurries.
 */

import type { StringCatalogue } from '../index';

export const onboarding: StringCatalogue = {
  // ——— Beat 1: hello ———
  'onboarding.hello.line1': {
    text: "You must be the new keeper. I'm Pip — I've been minding the place.",
  },
  'onboarding.hello.line2': {
    text: 'Shall I show you round, or would you rather have a look yourself?',
  },
  'onboarding.action.showMeRound': { text: 'Show me round', iconId: 'walk' },
  'onboarding.action.lookMyself': { text: "I'll look round myself", iconId: 'walk' },

  // ——— Beat 2: the animals ———
  'onboarding.animals.line1': {
    text: 'These are the goats. Come to the gate and meet them.',
  },
  'onboarding.animals.line2': {
    text: 'They know a keeper when they see one. Give one a stroke if you like.',
  },

  // ——— Beat 3: the care board ———
  'onboarding.careBoard.line1': {
    text: 'This is the care board. It tells you what wants doing today.',
  },
  'onboarding.careBoard.line2': {
    text: 'Pick any job first. Once they’re all done, we open the visitor gate.',
  },

  // ——— Beat 4: the first chore ———
  'onboarding.firstChore.line1': {
    text: 'The goats have not had their breakfast. The feed is in the barn.',
  },
  'onboarding.firstChore.line2': {
    text: "I'll stand here and watch. It's your farm now.",
  },

  // ——— Beat 5: the gate ———
  'onboarding.gate.line1': {
    text: 'The gate is open! Visitors can come in now. You can close it and open it again while they’re here.',
  },

  // ——— Beat 6: handover ———
  'onboarding.handover.line1': {
    text: "That's the lot. It's yours now.",
  },
  'onboarding.handover.line2': {
    text: "I'll be by the barn. Come and find me whenever you want.",
  },

  // ——— Controls ———
  'onboarding.action.skip': { text: 'I can manage', iconId: 'check' },
  'onboarding.skipped.line1': {
    text: "Choose Today’s jobs to start looking after the animals. I’ll be by the barn.",
  },
  'onboarding.action.next': { text: 'Go on', iconId: 'arrow-right' },
  'onboarding.replay.ask': { text: 'Want me to show you round again?' },
  'onboarding.action.replayYes': { text: 'Yes please', iconId: 'walk' },
  'onboarding.action.replayNo': { text: 'Not now', iconId: 'check' },
  // Brief specified iconId: 'keeper', which is not in the ICON_IDS registry
  // and is not part of the locked shared COMMON list (tests/
  // accessibility.test.ts asserts ICON_IDS.length === COMMON_ICON_LIST.length,
  // so adding a new id there would break that shared contract). Substituted
  // with an existing id — 'hand', fitting for a name tag on the farm hand who
  // hands the place over.
  'onboarding.guide.name': { text: 'Pip', iconId: 'hand' },
};
