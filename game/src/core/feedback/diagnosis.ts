/**
 * Diagnosis engine (misconceptions brief D1/D2/D3). Every anomalous response
 * is explained by a posterior over nine competing hypotheses — never a label.
 * A transparent rule-matcher over the misconception registry plus hand-written
 * likelihood weights; no learned model, no dynamic code execution, no state
 * writes.
 *
 * Prime directive: do not remediate the last wrong answer. Diagnose the most
 * plausible cause, probe it with a contrasting task, and intervene only as
 * strongly as the evidence warrants.
 *
 * Layering (D3, unit-tested): this module ONLY reads LearnerState and returns
 * recommendations. It never moves the curriculum, never touches mastery.
 */

import type {
  ActivityResult,
  DiagnosisResult,
  ErrorHypothesis,
  LearnerState,
  ManipulativeErrorCode,
  MisconceptionRule,
  ValidatedTaskInstance,
} from '../types';
import type { DiagnosisEngine } from '../ports';
import { learning } from '@tuning/index';

const F = learning.feedback;
const ACC = learning.accessibility;

/** matchedErrorRules prefix marking a satisfied counterexample on a CORRECT
 *  response — the learner model applies the posterior reduction. */
export const COUNTEREXAMPLE_PREFIX = 'counter:';

// ---------------------------------------------------------------------------
// Safe expression evaluator — tiny recursive-descent parser; no dynamic
// code execution of any kind.
// Supports: numbers, 'string' literals, identifiers, ( ), unary - !,
// * / %, + -, comparisons == != < <= > >=, && ||.
// A reference to an unbound variable makes the whole expression non-matching.
// ---------------------------------------------------------------------------

export type EvalEnv = Record<string, number | string>;

type Token =
  | { kind: 'num'; value: number }
  | { kind: 'str'; value: string }
  | { kind: 'ident'; value: string }
  | { kind: 'op'; value: string };

class UnboundVariable extends Error {}

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const ops = ['&&', '||', '==', '!=', '<=', '>=', '<', '>', '+', '-', '*', '/', '%', '(', ')', '!'];
  while (i < src.length) {
    const c = src[i] as string;
    if (c === ' ' || c === '\t' || c === '\n') {
      i += 1;
      continue;
    }
    if (c >= '0' && c <= '9') {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j] as string)) j += 1;
      tokens.push({ kind: 'num', value: Number(src.slice(i, j)) });
      i = j;
      continue;
    }
    if (c === "'") {
      const end = src.indexOf("'", i + 1);
      if (end < 0) throw new Error(`Unterminated string in expression: ${src}`);
      tokens.push({ kind: 'str', value: src.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j] as string)) j += 1;
      tokens.push({ kind: 'ident', value: src.slice(i, j) });
      i = j;
      continue;
    }
    const op = ops.find((o) => src.startsWith(o, i));
    if (!op) throw new Error(`Unexpected character '${c}' in expression: ${src}`);
    tokens.push({ kind: 'op', value: op });
    i += op.length;
  }
  return tokens;
}

type Value = number | string | boolean;

class Parser {
  private pos = 0;
  constructor(
    private readonly tokens: Token[],
    private readonly env: EvalEnv,
  ) {}

  parse(): Value {
    const v = this.parseOr();
    if (this.pos < this.tokens.length) throw new Error('Trailing tokens in expression');
    return v;
  }

  private peekOp(): string | null {
    const t = this.tokens[this.pos];
    return t && t.kind === 'op' ? t.value : null;
  }

  private eatOp(op: string): boolean {
    if (this.peekOp() === op) {
      this.pos += 1;
      return true;
    }
    return false;
  }

  private parseOr(): Value {
    let left = this.parseAnd();
    while (this.eatOp('||')) {
      const right = this.parseAnd();
      left = truthy(left) || truthy(right);
    }
    return left;
  }

  private parseAnd(): Value {
    let left = this.parseComparison();
    while (this.eatOp('&&')) {
      const right = this.parseComparison();
      left = truthy(left) && truthy(right);
    }
    return left;
  }

  private parseComparison(): Value {
    const left = this.parseAdditive();
    for (const op of ['==', '!=', '<=', '>=', '<', '>']) {
      if (this.eatOp(op)) {
        const right = this.parseAdditive();
        return compare(op, left, right);
      }
    }
    return left;
  }

  private parseAdditive(): Value {
    let left = this.parseMultiplicative();
    for (;;) {
      if (this.eatOp('+')) left = num(left) + num(this.parseMultiplicative());
      else if (this.eatOp('-')) left = num(left) - num(this.parseMultiplicative());
      else return left;
    }
  }

  private parseMultiplicative(): Value {
    let left = this.parseUnary();
    for (;;) {
      if (this.eatOp('*')) left = num(left) * num(this.parseUnary());
      else if (this.eatOp('/')) left = num(left) / num(this.parseUnary());
      else if (this.eatOp('%')) left = num(left) % num(this.parseUnary());
      else return left;
    }
  }

  private parseUnary(): Value {
    if (this.eatOp('-')) return -num(this.parseUnary());
    if (this.eatOp('!')) return !truthy(this.parseUnary());
    return this.parsePrimary();
  }

  private parsePrimary(): Value {
    const t = this.tokens[this.pos];
    if (!t) throw new Error('Unexpected end of expression');
    if (t.kind === 'num') {
      this.pos += 1;
      return t.value;
    }
    if (t.kind === 'str') {
      this.pos += 1;
      return t.value;
    }
    if (t.kind === 'ident') {
      this.pos += 1;
      const v = this.env[t.value];
      if (v === undefined) throw new UnboundVariable(t.value);
      return v;
    }
    if (t.kind === 'op' && t.value === '(') {
      this.pos += 1;
      const v = this.parseOr();
      if (!this.eatOp(')')) throw new Error('Missing closing parenthesis');
      return v;
    }
    throw new Error(`Unexpected token in expression`);
  }
}

function truthy(v: Value): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  return v.length > 0;
}

function num(v: Value): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  throw new Error('Expected a number in arithmetic expression');
}

function compare(op: string, left: Value, right: Value): boolean {
  if (typeof left === 'string' || typeof right === 'string') {
    if (typeof left !== typeof right) return op === '!=';
    if (op === '==') return left === right;
    if (op === '!=') return left !== right;
    return false; // no ordering on strings
  }
  const l = num(left);
  const r = num(right);
  switch (op) {
    case '==':
      return l === r;
    case '!=':
      return l !== r;
    case '<':
      return l < r;
    case '<=':
      return l <= r;
    case '>':
      return l > r;
    case '>=':
      return l >= r;
    default:
      return false;
  }
}

const parseCache = new Map<string, Token[]>();

/**
 * Evaluates a declarative condition over the task environment. Unbound
 * variables and malformed expressions evaluate to `false` (a rule that cannot
 * be assessed never matches — structural safety).
 */
export function evaluateCondition(condition: string, env: EvalEnv): boolean {
  try {
    let tokens = parseCache.get(condition);
    if (!tokens) {
      tokens = tokenize(condition);
      parseCache.set(condition, tokens);
    }
    return truthy(new Parser(tokens, env).parse());
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Environment construction
// ---------------------------------------------------------------------------

const ERROR_CODE_VARS: Record<ManipulativeErrorCode, string> = {
  MOTOR_MISDROP: 'errMotorMisdrop',
  UNEQUAL_SHARE: 'errUnequalShare',
  GROUP_SIZE_WRONG: 'errGroupSizeWrong',
  TOTAL_MISMATCH: 'errTotalMismatch',
  GAP_OVERLAP: 'errGapOverlap',
  SCALE_INTERVAL: 'errScaleInterval',
  COUNT_SKIP: 'errCountSkip',
  COUNT_DOUBLE: 'errCountDouble',
  RANDOM_SEARCH: 'errRandomSearch',
  INCOMPLETE: 'errIncomplete',
};

const STRATEGY_VARS: Record<string, string> = {
  'counting-all': 'stratCountingAll',
  'repeated-addition': 'stratRepeatedAddition',
  'cyclic-dealing': 'stratCyclicDealing',
  'one-group-at-a-time': 'stratOneGroupAtATime',
};

export function buildEnv(result: ActivityResult, instance: ValidatedTaskInstance): EvalEnv {
  const env: EvalEnv = { ...instance.variables };
  // An unequal share can have no single numeric answer. Leave it unbound
  // so a correction cannot be diagnosed as a first answer of zero.
  const answer = Number(result.finalResponse ?? NaN);
  if (Number.isFinite(answer)) env.answer = answer;
  const first = Number(result.firstResponse ?? NaN);
  if (Number.isFinite(first)) env.first = first;
  env.expected = instance.canonicalAnswer;
  env.unknownSlot = instance.unknownSlot;
  env.representation = instance.representation;
  env.semantics = instance.divisionSemantics ?? '';
  env.minigame = String(instance.minigameId);
  env.selfCorrected = result.selfCorrected ? 1 : 0;
  for (const v of Object.values(ERROR_CODE_VARS)) env[v] = 0;
  for (const code of result.errorCodes) {
    const v = ERROR_CODE_VARS[code];
    env[v] = (env[v] as number) + 1;
  }
  for (const v of Object.values(STRATEGY_VARS)) env[v] = 0;
  for (const s of result.strategyObservations) {
    const v = STRATEGY_VARS[s];
    if (v) env[v] = (env[v] as number) + 1;
  }
  return env;
}

// ---------------------------------------------------------------------------
// The engine
// ---------------------------------------------------------------------------

/**
 * Local likelihood weights and priors (hand-written v1 lookup likelihoods per
 * brief D2). Not tuning-registry values yet.
 * // TODO(feel): calibration pass over these multipliers.
 */
const LOCAL = {
  ...learning.feedback.diagnosis,
  priors: learning.feedback.diagnosis.priors as Record<ErrorHypothesis, number>,
} as const;

export interface DiagnosisDeps {
  rules: readonly MisconceptionRule[];
}

export function createDiagnosisEngine(deps: DiagnosisDeps): DiagnosisEngine {
  function matchRules(env: EvalEnv, result: ActivityResult, instance: ValidatedTaskInstance) {
    const matched: MisconceptionRule[] = [];
    for (const rule of deps.rules) {
      const byCondition = rule.predictionRules.some((p) => evaluateCondition(p.condition, env));
      const byDistractor =
        typeof result.finalResponse === 'number' &&
        (instance.distractors ?? []).some(
          (d) => d.value === result.finalResponse && d.errorModel === rule.id,
        );
      if (byCondition || byDistractor) matched.push(rule);
    }
    return matched;
  }

  function matchCounterexamples(env: EvalEnv): MisconceptionRule[] {
    return deps.rules.filter((rule) =>
      rule.counterevidence.some((c) => evaluateCondition(c, env)),
    );
  }

  function diagnose(
    result: ActivityResult,
    instance: ValidatedTaskInstance,
    learner: LearnerState,
  ): DiagnosisResult {
    const env = buildEnv(result, instance);
    const atomId = instance.intent.atomId;
    const atomState = learner.atoms[atomId];

    // ---- correct responses: mark counterexamples, recommend proceed ----
    if (result.mathematicallyCorrect) {
      const counters = matchCounterexamples(env).map(
        (r) => `${COUNTEREXAMPLE_PREFIX}${r.id}`,
      );
      return {
        posterior: { mastered_slip: 0 },
        recommendation: 'proceed',
        matchedErrorRules: counters,
      };
    }

    // ---- interrupted / unparseable: evidence is not interpretable ----
    if (result.completionState !== 'completed') {
      return {
        posterior: {},
        recommendation: 'discardEvidence',
        matchedErrorRules: [],
      };
    }

    // ---- competing-hypothesis scores ----
    const score: Record<ErrorHypothesis, number> = { ...LOCAL.priors };

    // Prior mastery on the relevant channel (slip handling, D12).
    const channelMeans = Object.values(atomState?.channels ?? {}).map((c) =>
      c ? c.alpha / (c.alpha + c.beta) : 0,
    );
    const priorMastery = channelMeans.length > 0 ? Math.max(...channelMeans) : 0;
    const highPriorMastery = priorMastery >= F.slipPriorMasteryFloor;
    if (highPriorMastery) {
      score.mastered_slip *= LOCAL.slipBoost;
      score.not_yet_established *= LOCAL.notYetShrinkOnMastery;
      score.retrieval_weak *= LOCAL.retrievalFactBoost;
    }
    if (result.selfCorrected) score.mastered_slip *= LOCAL.slipSelfCorrectBoost;

    // Interface signals: mis-drops / cancellations on an otherwise coherent
    // construction — evidence about the route, not the maths (D12).
    const interfaceSignals =
      result.errorCodes.includes('MOTOR_MISDROP') ||
      result.misdropCount > 0 ||
      result.dragCancellations >= LOCAL.minDragCancellationsForInterface;
    if (interfaceSignals) score.interface_difficulty *= LOCAL.interfaceBoost;

    // Guess: rapid AND corroborated by random search — never inferred from a
    // single fast wrong answer alone (trap guard).
    const rapid = result.latency.decisionMs < F.rapidGuessLatencyMs;
    if (rapid && result.randomSearch) score.guess *= LOCAL.guessBoost;

    // Language: repeated instruction replays on a language-heavy task.
    if (result.instructionReplays >= ACC.replayOfferThreshold) {
      score.language_barrier *= LOCAL.languageBoost;
    }

    // Misconception rules: match strength grows with ACCUMULATED evidence
    // held by the learner model — one event is never enough (D1).
    const matched = matchRules(env, result, instance);
    let topRule: MisconceptionRule | undefined;
    let topEvidence = 0;
    for (const rule of matched) {
      const priorEvidence = atomState?.misconceptions[rule.id]?.evidence ?? 0;
      if (topRule === undefined || priorEvidence > topEvidence) {
        topRule = rule;
        topEvidence = priorEvidence;
      }
    }
    if (matched.length > 0) {
      score.misconception *=
        LOCAL.ruleMatchBoost + topEvidence * LOCAL.ruleEvidenceBoostPerUnit;
    }

    // ---- normalise to a posterior ----
    const totalScore = Object.values(score).reduce((s, v) => s + v, 0);
    const posterior: Partial<Record<ErrorHypothesis, number>> = {};
    for (const [h, v] of Object.entries(score) as [ErrorHypothesis, number][]) {
      posterior[h] = v / totalScore;
    }

    // Structural restraint (acceptance check 1): below the evidence bar the
    // misconception posterior is capped under the intervention threshold.
    const totalMatches = topEvidence + (matched.length > 0 ? 1 : 0);
    if (totalMatches < F.misconceptionProbableMinTasks && posterior.misconception !== undefined) {
      posterior.misconception = Math.min(
        posterior.misconception,
        F.misconceptionProbableThreshold - 0.01,
      );
    }

    // ---- recommendation ----
    const top = (Object.entries(posterior) as [ErrorHypothesis, number][]).reduce((a, b) =>
      b[1] > a[1] ? b : a,
    )[0];

    if (top === 'interface_difficulty' || top === 'guess') {
      return {
        posterior,
        recommendation: 'reduceFriction',
        matchedErrorRules: matched.map((r) => r.id),
      };
    }
    if (top === 'mastered_slip') {
      return {
        posterior,
        recommendation: 'lightRetry',
        matchedErrorRules: matched.map((r) => r.id),
      };
    }

    if (topRule) {
      // Distinct contexts approximated by the atom's recent context families
      // (the persisted misconception entry stores evidence + recency only).
      const contexts = Math.min(
        totalMatches,
        Math.max(1, atomState?.recentContextFamilies.length ?? 1),
      );
      const canIntervene =
        totalMatches >= F.misconceptionProbableMinTasks &&
        contexts >= F.misconceptionProbableMinContexts &&
        (posterior.misconception ?? 0) >= F.misconceptionProbableThreshold;
      if (canIntervene) {
        return {
          posterior,
          topMisconceptionId: topRule.id,
          recommendation: 'intervene',
          interventionId: topRule.interventionId,
          matchedErrorRules: matched.map((r) => r.id),
        };
      }
      if (totalMatches >= F.probeAfterMatchingErrors) {
        return {
          posterior,
          topMisconceptionId: topRule.id,
          recommendation: 'probe',
          probeRequest: {
            atomId,
            ruleId: topRule.id,
            taskFamilies: topRule.probeTaskFamilies,
          },
          matchedErrorRules: matched.map((r) => r.id),
        };
      }
    }

    return {
      posterior,
      ...(topRule ? { topMisconceptionId: topRule.id } : {}),
      recommendation: 'lightRetry',
      matchedErrorRules: matched.map((r) => r.id),
    };
  }

  return { diagnose };
}
