/**
 * Feedback planner (misconceptions brief D5/D7/D9/D11). One unified ladder,
 * stages 0–6, routed through the tiered-consequence model:
 *   learning       → caught kindly in the moment (immediate ladder)
 *   consolidating  → error goes through; the world nudges soon after
 *   fluent         → error stands until noticed; settlement surfaces it
 *
 * Emits string KEYS only (wording is reviewed in the catalogue);
 * never raw strings, never a timer, never a child-facing penalty for hints.
 */

import type {
  ActivityResult,
  AtomId,
  ConsequenceEvent,
  DiagnosisResult,
  FeedbackPlan,
  FeedbackStage,
  FollowUpRequest,
  MasteryTier,
  MisconceptionRule,
  StringKey,
  ValidatedTaskInstance,
} from '../types';
import type { FeedbackPlanner } from '../ports';
import { learning } from '@tuning/index';

const F = learning.feedback;

/** Ladder stage → generic string key (feedback string catalogue). */
const STAGE_KEYS: Record<FeedbackStage, StringKey> = {
  0: 'feedback.ladder.natural-consequence',
  1: 'feedback.ladder.restate',
  2: 'feedback.ladder.attention-cue',
  3: 'feedback.ladder.conceptual-prompt',
  4: 'feedback.ladder.strategic-hint',
  5: 'feedback.ladder.partial-demo',
  6: 'feedback.ladder.worked-demo',
};

/** Strategy atom id → its own stage-4 string key (feedback string
 *  catalogue). An explicit allow-list, not a computed concatenation: a
 *  strategy atom with no authored hint here falls back to the generic
 *  `feedback.ladder.strategic-hint` rather than resolving to a missing key. */
const STRATEGY_HINT_KEYS: Partial<Record<AtomId, StringKey>> = {
  'strategy.count-on': 'feedback.ladder.strategy.count-on',
  'strategy.double': 'feedback.ladder.strategy.double',
  'strategy.near-double': 'feedback.ladder.strategy.near-double',
  'strategy.bridge-ten': 'feedback.ladder.strategy.bridge-ten',
  'strategy.skip-count': 'feedback.ladder.strategy.skip-count',
  'strategy.mult.distribute': 'feedback.ladder.strategy.mult.distribute',
  'strategy.bonds.derive-tens': 'feedback.ladder.strategy.bonds.derive-tens',
  'strategy.change.count-up': 'feedback.ladder.strategy.change.count-up',
};

/** Stage-4 key for this task: the task's own atom when it IS a strategy
 *  atom, else the first of its tagged `strategyIds` (misconceptions brief:
 *  fact atoms tag the strategy that unlocks them), else the generic key. */
function strategicHintKeyFor(
  atomId: AtomId,
  strategyIdsForAtom: (atomId: AtomId) => readonly AtomId[],
): StringKey {
  const strategyId = STRATEGY_HINT_KEYS[atomId] ? atomId : strategyIdsForAtom(atomId)[0];
  return (strategyId && STRATEGY_HINT_KEYS[strategyId]) || STAGE_KEYS[4];
}

/** Ladder stage → string key, routed per-strategy at stage 4 (stage 4 IS the
 *  "strategic hint" rung — every other stage keeps its generic wording). */
function stageKeyFor(
  stage: FeedbackStage,
  atomId: AtomId,
  strategyIdsForAtom: (atomId: AtomId) => readonly AtomId[],
): StringKey {
  return stage === 4 ? strategicHintKeyFor(atomId, strategyIdsForAtom) : STAGE_KEYS[stage];
}

/** D9 post-correction follow-up sequence — discriminating examples, never the
 *  original item. */
function postCorrectionSequence(atomId: string, misconceptionId?: string): FollowUpRequest[] {
  const kinds: FollowUpRequest['kind'][] = [
    'guidedReconstruction',
    'independentContrast',
    'nextSessionVaried',
    'representationChange',
    'mixedTempting',
    'delayedTransfer',
  ];
  return kinds.map((kind) => ({
    kind,
    atomId,
    ...(misconceptionId ? { misconceptionId } : {}),
  }));
}

function clampStage(stage: number): FeedbackStage {
  return Math.max(0, Math.min(6, Math.round(stage))) as FeedbackStage;
}

/** Next ladder stage: +ladderStepPerError from the highest support already
 *  used on this state — monotone, never skipping ahead (acceptance check 7). */
function nextLadderStage(result: ActivityResult): FeedbackStage {
  const maxUsed = Math.max(0, result.assistLevel, ...result.hints.map((h) => h.stage));
  return clampStage(maxUsed + F.ladderStepPerError);
}

/** Unproductive attempts on this task (wheel-spin bookkeeping, D5 traps). */
function attemptCount(result: ActivityResult): number {
  return result.errorCodes.length;
}

function consequenceKindFor(
  instance: ValidatedTaskInstance,
  tier: MasteryTier,
): ConsequenceEvent['kind'] {
  const purpose = instance.intent.purpose;
  if (tier === 'consolidating') {
    return purpose === 'wholesaler' ? 'shortDelivery' : 'callback';
  }
  // Fluent: standing, discoverable consequences.
  return purpose === 'wholesaler' ? 'surplusStack' : 'walletDiscrepancy';
}

export interface PlannerDeps {
  rules: readonly MisconceptionRule[];
  /** Fact atom → tagged strategy ids (`AtomDef.strategyIds`), injected per
   *  the core/content layer rule (architecture.md: core takes content data
   *  only via injected registries). Optional: strategic hints still resolve
   *  per-strategy for tasks whose OWN atom is a strategy atom without it;
   *  omitting it only forgoes the fact-atom lookup, falling back to the
   *  generic stage-4 key for those. */
  strategyIdsForAtom?: (atomId: AtomId) => readonly AtomId[];
}

export function createFeedbackPlanner(deps: PlannerDeps): FeedbackPlanner {
  const ruleById = new Map(deps.rules.map((r) => [r.id, r]));
  const strategyIdsForAtom = deps.strategyIdsForAtom ?? ((): readonly AtomId[] => []);

  function plan(
    result: ActivityResult,
    dx: DiagnosisResult,
    tier: MasteryTier,
    instance: ValidatedTaskInstance,
  ): FeedbackPlan {
    const atomId = instance.intent.atomId;

    // ---- correct path ----
    if (result.mathematicallyCorrect) {
      return {
        timing: 'immediate',
        ladderStage: 0,
        stringKeys: ['feedback.outcome.settled'],
        showSymbolCaption: instance.symbolicAlongside,
        followUps: result.repaired
          ? postCorrectionSequence(atomId, dx.topMisconceptionId)
          : [],
      };
    }

    // ---- non-mathematical explanations override the tier routing ----
    if (dx.recommendation === 'discardEvidence') {
      return {
        timing: 'immediate',
        ladderStage: 0,
        stringKeys: [],
        showSymbolCaption: false,
        followUps: [],
      };
    }
    if (dx.recommendation === 'reduceFriction') {
      // Guessing/gaming/interface trouble: never moralise — simplify the
      // route, offer another way (D12).
      return {
        timing: 'immediate',
        ladderStage: 1,
        stringKeys: ['feedback.friction.another-way'],
        showSymbolCaption: false,
        followUps: [],
      };
    }

    // ---- slip path (learning tier only; realism wins at higher tiers) ----
    if (dx.recommendation === 'lightRetry' && (dx.posterior.mastered_slip ?? 0) > 0.3) {
      if (tier === 'learning') {
        return {
          timing: 'immediate',
          ladderStage: 0,
          stringKeys: ['feedback.slip.restore'],
          showSymbolCaption: false,
          followUps: [],
        };
      }
    }

    // ---- tier routing (D11; acceptance check 6) ----
    if (tier === 'consolidating') {
      const kind = consequenceKindFor(instance, tier);
      return {
        timing: 'deferredWorldNudge',
        ladderStage: 0, // the ladder becomes available on the retry
        stringKeys: [
          kind === 'shortDelivery'
            ? 'feedback.nudge.short-delivery'
            : 'feedback.nudge.shopkeeper-callback',
        ],
        showSymbolCaption: false,
        consequence: {
          kind,
          tier,
          afterActivities: F.consolidatingNudgeAfterActivities,
        },
        followUps: [],
      };
    }

    if (tier === 'fluent') {
      const kind = consequenceKindFor(instance, tier);
      const expected = instance.canonicalAnswer;
      const answered =
        typeof result.finalResponse === 'number' ? result.finalResponse : Number.NaN;
      const consequence: ConsequenceEvent = {
        kind,
        tier,
        ...(kind === 'walletDiscrepancy' && Number.isFinite(answered)
          ? { walletDeltaMinor: answered - expected }
          : {}),
        discrepancyId: `dx-${instance.instanceId}`,
      };
      return {
        timing: 'standsUntilNoticed',
        ladderStage: 0,
        stringKeys: [
          kind === 'surplusStack'
            ? 'feedback.discover.hay-stacking'
            : 'feedback.discover.wallet-short',
          // Safety net: surfaced neutrally at settlement if unnoticed
          // (fluentSurfaceAtSettlement — structural).
          ...(F.fluentSurfaceAtSettlement ? ['feedback.settle.surface'] : []),
        ],
        showSymbolCaption: false,
        consequence,
        followUps: [],
      };
    }

    // ---- learning tier: immediate ladder ----
    const wheelSpin = attemptCount(result) >= F.wheelSpinAttemptLimit;
    let stage = nextLadderStage(result);
    if (wheelSpin) stage = clampStage(Math.max(stage, 5)); // change what the child sees

    const stringKeys: StringKey[] = [stageKeyFor(stage, atomId, strategyIdsForAtom)];
    const followUps: FollowUpRequest[] = [];

    // Misconception-specific response (D6/D7): name the thinking, diegetically.
    if (dx.recommendation === 'intervene' && dx.topMisconceptionId) {
      const rule = ruleById.get(dx.topMisconceptionId);
      if (rule) {
        stringKeys.unshift(`${rule.stringFamily}.notice`, `${rule.stringFamily}.prompt`);
        followUps.push(
          { kind: 'guidedReconstruction', atomId, misconceptionId: rule.id },
          { kind: 'independentContrast', atomId, misconceptionId: rule.id },
        );
      }
    }

    if (wheelSpin) {
      // Exit the loop by changing support/representation — never just numbers.
      followUps.push({
        kind: 'representationChange',
        atomId,
        ...(dx.topMisconceptionId ? { misconceptionId: dx.topMisconceptionId } : {}),
      });
    }

    return {
      timing: 'immediate',
      ladderStage: stage,
      stringKeys,
      // Symbol captions accompany RESOLVED actions (fading rules); during an
      // open correction the caption follows the instance's fading gate.
      showSymbolCaption: instance.symbolicAlongside && stage >= 5,
      followUps,
    };
  }

  return { plan };
}
