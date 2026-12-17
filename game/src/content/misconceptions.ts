/**
 * Misconception rule registry — v1 library (misconceptions brief D4).
 * DATA ONLY: adding a rule never touches engine code (acceptance check 13).
 * Rule ids are canonical (they come from the source report unchanged).
 *
 * `predictionRules[].condition` are declarative expressions evaluated by the
 * diagnosis engine's safe evaluator (no eval) over these named variables:
 *   - every task variable by name (total, groupCount, amountEach, a, b, c,
 *     capacity, remainder, quotient, dividend, divisor, priceMinor, paidMinor,
 *     coinCount, tensA, onesA, tensB, onesB, ...)
 *   - answer, first, expected  (numeric responses / canonical answer)
 *   - unknownSlot, representation, semantics, minigame  (strings)
 *   - selfCorrected (0|1) and error-code counts: errUnequalShare,
 *     errGroupSizeWrong, errTotalMismatch, errCountSkip, errCountDouble,
 *     errGapOverlap, errScaleInterval, errIncomplete, errRandomSearch
 *   - strategy counts: stratCountingAll, stratRepeatedAddition,
 *     stratCyclicDealing, stratOneGroupAtATime
 * A condition referencing a variable the task did not bind simply never
 * matches — rules are safe to write broadly.
 *
 * `counterevidence` entries are the same expression language: when a CORRECT
 * response satisfies one on a discriminating task, the standing posterior for
 * the rule is sharply reduced (counterexampleReductionFactor).
 *
 * `stringFamily` prefixes resolve against src/content/strings/en-GB/feedback.ts
 * (`<family>.notice`, `<family>.prompt`, `<family>.hint`).
 */

import type { MisconceptionRule } from '@core/types';

export const misconceptionRules: readonly MisconceptionRule[] = [
  // ------------------------------------------------------------------ counting
  {
    id: 'unstable_count_sequence',
    appliesTo: ['counting'],
    predictionRules: [
      { condition: 'errCountSkip >= 1 && answer != expected', predictedAnswer: 'answer' },
    ],
    counterevidence: ['errCountSkip == 0 && answer == expected && total >= 10'],
    probeTaskFamilies: ['count-across-decade', 'count-on-from-mid'],
    requiredContexts: ['animal-manipulative', 'pictorial'],
    interventionId: 'int-count-along-path',
    stringFamily: 'feedback.mc.count-sequence',
  },
  {
    id: 'one_to_one_coordination',
    appliesTo: ['counting'],
    predictionRules: [
      {
        condition: '(errCountSkip + errCountDouble) >= 1 && answer != expected',
        predictedAnswer: 'answer',
      },
    ],
    counterevidence: ['errCountSkip == 0 && errCountDouble == 0 && answer == expected'],
    probeTaskFamilies: ['count-fixed-layout-slow'],
    requiredContexts: ['animal-manipulative'],
    interventionId: 'int-count-into-pen',
    stringFamily: 'feedback.mc.one-each',
  },
  {
    id: 'cardinality_not_established',
    appliesTo: ['counting'],
    predictionRules: [
      {
        condition: "unknownSlot == 'total' && answer != expected && errIncomplete >= 1",
        predictedAnswer: 'answer',
      },
      {
        condition: "unknownSlot == 'total' && answer == expected - 1",
        predictedAnswer: 'expected - 1',
      },
    ],
    counterevidence: ["unknownSlot == 'total' && answer == expected && total >= 6"],
    probeTaskFamilies: ['how-many-no-recount', 'make-same-quantity'],
    requiredContexts: ['animal-manipulative', 'pictorial'],
    interventionId: 'int-count-freeze-how-many',
    stringFamily: 'feedback.mc.how-many',
  },
  {
    id: 'order_dependence',
    appliesTo: ['counting'],
    predictionRules: [
      {
        condition: "unknownSlot == 'total' && answer != expected && errRandomSearch >= 1",
        predictedAnswer: 'answer',
      },
    ],
    counterevidence: ["unknownSlot == 'total' && answer == expected && errRandomSearch == 0"],
    probeTaskFamilies: ['count-scattered-then-lined'],
    requiredContexts: ['animal-manipulative', 'pictorial'],
    interventionId: 'int-count-any-order',
    stringFamily: 'feedback.mc.any-order',
  },
  {
    id: 'perceptual_matching',
    appliesTo: ['counting'],
    predictionRules: [
      {
        condition: "unknownSlot == 'whichMore' && answer != expected",
        predictedAnswer: 'answer',
      },
    ],
    counterevidence: ["unknownSlot == 'whichMore' && answer == expected"],
    probeTaskFamilies: ['spread-vs-count-contrast'],
    requiredContexts: ['animal-manipulative', 'pictorial'],
    interventionId: 'int-line-up-and-count',
    stringFamily: 'feedback.mc.spread-out',
  },
  // -------------------------------------------------------------- early number
  {
    id: 'counting_all_dependence',
    appliesTo: ['bonds', 'addsub'],
    predictionRules: [
      { condition: 'stratCountingAll >= 1 && a >= 5', predictedAnswer: 'expected' },
    ],
    counterevidence: ['stratCountingAll == 0 && answer == expected && a >= 5'],
    probeTaskFamilies: ['count-on-from-larger'],
    requiredContexts: ['animal-manipulative', 'pictorial'],
    interventionId: 'int-start-from-bigger',
    stringFamily: 'feedback.mc.count-on',
  },
  {
    id: 'fixed_decomposition',
    appliesTo: ['bonds'],
    predictionRules: [
      {
        condition: "minigame == 'group-making' && answer != expected && errTotalMismatch >= 1",
        predictedAnswer: 'answer',
      },
    ],
    counterevidence: ["minigame == 'group-making' && answer == expected"],
    probeTaskFamilies: ['bond-multiple-splits'],
    requiredContexts: ['animal-manipulative', 'pictorial'],
    interventionId: 'int-split-another-way',
    stringFamily: 'feedback.mc.other-splits',
  },
  {
    id: 'numeral_without_magnitude',
    appliesTo: ['counting', 'bonds'],
    predictionRules: [
      {
        condition: "representation == 'symbolic' && answer != expected && errTotalMismatch >= 1",
        predictedAnswer: 'answer',
      },
    ],
    counterevidence: ["representation == 'symbolic' && answer == expected"],
    probeTaskFamilies: ['numeral-to-quantity-bridge'],
    requiredContexts: ['symbolic', 'animal-manipulative'],
    interventionId: 'int-build-the-numeral',
    stringFamily: 'feedback.mc.numeral-build',
  },
  {
    id: 'operation_cue_dependence',
    appliesTo: ['addsub'],
    predictionRules: [
      { condition: 'answer == a + b && expected == a - b', predictedAnswer: 'a + b' },
      { condition: 'answer == a - b && expected == a + b', predictedAnswer: 'a - b' },
    ],
    counterevidence: ['answer == expected && expected == a - b'],
    probeTaskFamilies: ['story-op-contrast-pair'],
    requiredContexts: ['oral', 'pictorial'],
    interventionId: 'int-act-out-the-story',
    stringFamily: 'feedback.mc.what-happened',
  },
  // ------------------------------------------------------- add/sub & equals
  {
    id: 'operational_equals_sign',
    appliesTo: ['addsub', 'bonds'],
    predictionRules: [
      { condition: 'answer == a + b && expected == a + b - c', predictedAnswer: 'a + b' },
    ],
    counterevidence: ['answer == expected && expected == a + b - c'],
    probeTaskFamilies: ['balance-both-sides', 'non-standard-equals-forms'],
    requiredContexts: ['animal-manipulative', 'symbolic'],
    interventionId: 'int-balance-the-trays',
    stringFamily: 'feedback.mc.balance',
  },
  {
    id: 'add_all_response',
    appliesTo: ['addsub'],
    predictionRules: [
      { condition: 'answer == a + b + c && expected != a + b + c', predictedAnswer: 'a + b + c' },
      { condition: 'answer == total + groupCount && expected != total + groupCount', predictedAnswer: 'total + groupCount' },
    ],
    counterevidence: ['answer == expected && expected != a + b + c'],
    probeTaskFamilies: ['which-numbers-matter'],
    requiredContexts: ['pictorial', 'oral'],
    interventionId: 'int-which-numbers-matter',
    stringFamily: 'feedback.mc.which-numbers',
  },
  {
    id: 'smaller_from_larger_always',
    appliesTo: ['addsub', 'money'],
    predictionRules: [
      {
        condition: 'onesB > onesA && answer == (tensA - tensB) * 10 + (onesB - onesA)',
        predictedAnswer: '(tensA - tensB) * 10 + (onesB - onesA)',
      },
    ],
    counterevidence: ['onesB > onesA && answer == expected'],
    probeTaskFamilies: ['takeaway-with-regrouping'],
    requiredContexts: ['animal-manipulative', 'symbolic'],
    interventionId: 'int-open-a-ten',
    stringFamily: 'feedback.mc.which-way-round',
  },
  {
    id: 'subtraction_takeaway_only',
    appliesTo: ['addsub'],
    predictionRules: [
      {
        condition: "unknownSlot == 'difference' && answer != expected",
        predictedAnswer: 'answer',
      },
    ],
    counterevidence: ["unknownSlot == 'difference' && answer == expected"],
    probeTaskFamilies: ['compare-two-pens'],
    requiredContexts: ['animal-manipulative', 'pictorial'],
    interventionId: 'int-line-up-to-compare',
    stringFamily: 'feedback.mc.compare',
  },
  {
    id: 'weak_inverse',
    appliesTo: ['addsub', 'bonds'],
    predictionRules: [
      {
        condition: "unknownSlot == 'missingPart' && answer == total + a",
        predictedAnswer: 'total + a',
      },
    ],
    counterevidence: ["unknownSlot == 'missingPart' && answer == expected"],
    probeTaskFamilies: ['missing-part-pairs'],
    requiredContexts: ['animal-manipulative', 'symbolic'],
    interventionId: 'int-whole-and-parts',
    stringFamily: 'feedback.mc.whole-parts',
  },
  {
    id: 'regrouping_bug',
    appliesTo: ['addsub', 'money'],
    predictionRules: [
      { condition: 'onesA + onesB >= 10 && answer == expected - 10', predictedAnswer: 'expected - 10' },
    ],
    counterevidence: ['onesA + onesB >= 10 && answer == expected'],
    probeTaskFamilies: ['two-digit-settlement-total'],
    requiredContexts: ['symbolic', 'neutral-manipulative'],
    interventionId: 'int-carry-the-ten',
    stringFamily: 'feedback.mc.full-ten',
  },
  // ----------------------------------------------------------------- mult/div
  {
    id: 'group_count_size_reversal',
    appliesTo: ['mult', 'div'],
    predictionRules: [
      {
        condition: "unknownSlot == 'amountEach' && answer == groupCount && groupCount != amountEach",
        predictedAnswer: 'groupCount',
      },
      {
        condition: "unknownSlot == 'groupCount' && answer == amountEach && groupCount != amountEach",
        predictedAnswer: 'amountEach',
      },
    ],
    counterevidence: ["groupCount != amountEach && answer == expected"],
    probeTaskFamilies: ['array-transpose', 'groups-vs-size-contrast'],
    requiredContexts: ['animal-manipulative', 'diagram'],
    interventionId: 'int-array-transpose',
    stringFamily: 'feedback.mc.groups-vs-size',
  },
  {
    id: 'sharing_grouping_conflation',
    appliesTo: ['div'],
    predictionRules: [
      {
        condition: "semantics == 'grouping' && errGroupSizeWrong >= 1",
        predictedAnswer: 'answer',
      },
    ],
    counterevidence: ["semantics == 'grouping' && errGroupSizeWrong == 0 && answer == expected"],
    probeTaskFamilies: ['matched-story-pair'],
    requiredContexts: ['animal-manipulative', 'oral'],
    interventionId: 'int-matched-stories',
    stringFamily: 'feedback.mc.share-or-group',
  },
  {
    id: 'repeated_addition_only',
    appliesTo: ['mult'],
    predictionRules: [
      { condition: 'stratRepeatedAddition >= 1 && a >= 6', predictedAnswer: 'expected' },
    ],
    counterevidence: ['stratRepeatedAddition == 0 && answer == expected && a >= 6'],
    probeTaskFamilies: ['use-a-known-fact'],
    requiredContexts: ['diagram', 'symbolic'],
    interventionId: 'int-neighbour-fact',
    stringFamily: 'feedback.mc.known-fact',
  },
  {
    id: 'commutativity_extended_to_division',
    appliesTo: ['div'],
    predictionRules: [
      {
        condition: 'dividend < divisor && answer == divisor / dividend',
        predictedAnswer: 'divisor / dividend',
      },
    ],
    counterevidence: ['dividend < divisor && answer == expected'],
    probeTaskFamilies: ['order-matters-share'],
    requiredContexts: ['animal-manipulative', 'symbolic'],
    interventionId: 'int-share-both-ways',
    stringFamily: 'feedback.mc.order-matters',
  },
  {
    id: 'remainder_discarded_or_appended',
    appliesTo: ['div'],
    predictionRules: [
      {
        condition: 'remainder >= 1 && answer == quotient && answer != expected',
        predictedAnswer: 'quotient',
      },
      {
        condition: 'remainder >= 1 && answer == quotient + remainder && answer != expected',
        predictedAnswer: 'quotient + remainder',
      },
    ],
    counterevidence: ['remainder >= 1 && answer == expected'],
    probeTaskFamilies: ['remainder-in-context'],
    requiredContexts: ['animal-manipulative', 'oral'],
    interventionId: 'int-what-about-the-spare',
    stringFamily: 'feedback.mc.left-over',
  },
  {
    id: 'unequal_groups_unmonitored',
    appliesTo: ['div', 'mult'],
    predictionRules: [
      { condition: 'errUnequalShare >= 1 && selfCorrected == 0', predictedAnswer: 'answer' },
    ],
    counterevidence: ["semantics == 'sharing' && errUnequalShare == 0 && answer == expected"],
    probeTaskFamilies: ['independent-share-new-quantity'],
    requiredContexts: ['animal-manipulative'],
    interventionId: 'int-cyclic-dealing',
    stringFamily: 'feedback.mc.unequal-groups',
  },
  {
    id: 'mult_fact_weakness_not_division_misunderstanding',
    appliesTo: ['div', 'mult'],
    predictionRules: [
      {
        condition:
          "representation == 'symbolic' && answer != expected && errUnequalShare == 0 && errGroupSizeWrong == 0",
        predictedAnswer: 'answer',
      },
    ],
    counterevidence: ["representation == 'symbolic' && answer == expected"],
    probeTaskFamilies: ['fact-check-neighbour', 'same-share-with-objects'],
    requiredContexts: ['symbolic'],
    interventionId: 'int-derive-from-neighbour',
    stringFamily: 'feedback.mc.nearly-there-fact',
  },
  // -------------------------------------------------------------------- money
  {
    id: 'coin_count_equals_value',
    appliesTo: ['money'],
    predictionRules: [
      { condition: 'answer == coinCount && expected != coinCount', predictedAnswer: 'coinCount' },
    ],
    counterevidence: ['answer == expected && coinCount != expected'],
    probeTaskFamilies: ['fewer-coins-more-value'],
    requiredContexts: ['neutral-manipulative', 'pictorial'],
    interventionId: 'int-coin-worth',
    stringFamily: 'feedback.mc.coin-value',
  },
  {
    id: 'change_direction_error',
    appliesTo: ['money'],
    predictionRules: [
      {
        condition: 'answer == paidMinor + priceMinor && expected == paidMinor - priceMinor',
        predictedAnswer: 'paidMinor + priceMinor',
      },
    ],
    counterevidence: ['answer == expected && expected == paidMinor - priceMinor'],
    probeTaskFamilies: ['change-as-whats-left'],
    requiredContexts: ['neutral-manipulative', 'oral'],
    interventionId: 'int-pay-and-see-whats-left',
    stringFamily: 'feedback.mc.change-left',
  },
];

/** Lookup by canonical rule id. */
export function misconceptionRuleById(id: string): MisconceptionRule | undefined {
  return misconceptionRules.find((r) => r.id === id);
}
