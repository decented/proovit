import { observe, skills, type Skill, type SkillRecord, type SkillState } from './practicalSkills';

// Only deliberate checks enter this ledger. A tool, camera movement or offered hint
// is not an attempt. A problem can span visits and methods.
export interface PracticalCheck {
  context: string;
  // A valid mathematical part may coexist with an unmet physical constraint.
  completed?: boolean;
  place?: string;
  version?: number;
  level?: number;
  primary?: Skill;
  subskill?: string;
  // Persist any explicit disclosure separately from choosing a tool.
  disclosed?: boolean;
  // Keys for the canonical numeric plan, for informed later comparisons.
  fields?: string[];
  decisions?: Partial<Record<Skill, number[]>>;
  problem: string;
  method: 'direct' | 'objects' | 'mixed';
  tools: string[];
  automatic: boolean;
  requested: boolean;
  response: number[];
  results: Partial<Record<Skill, boolean>>;
  // Only set where the task explicitly elicits these kinds of evidence.
  numericalUse?: Partial<Record<Skill, boolean>>;
  recall?: boolean;
  reasoning?: boolean;
}
export interface PracticalAttempt extends PracticalCheck {
  visit: string;
  day: string;
  intentional: true;
  first: boolean;
  correction: boolean;
  independent: boolean;
  concept: Partial<Record<Skill, boolean>>;
  strategy: PracticalCheck['method'];
  revisited?: Skill[];
  changedContext?: Skill[];
}
export function commitPractical(
  history: readonly PracticalAttempt[] | undefined,
  record: SkillRecord | undefined,
  current: (skill: Skill) => SkillState,
  check: PracticalCheck,
  visit: string,
  day: string,
) {
  const previous = Array.isArray(history) ? (history as PracticalAttempt[]) : [];
  const related = previous.filter((row) => row?.context === check.context && row.problem === check.problem);
  const last = related.at(-1);
  const passed = (row: PracticalCheck) => row.completed ?? Object.values(row.results).every(Boolean);
  // A retry of a successful write or a repeated check of the unchanged plan
  // cannot create a second learning opportunity.
  if (
    last &&
    (passed(last) ||
      (last.response.join(',') === check.response.join(',') &&
        last.automatic === check.automatic &&
        last.requested === check.requested))
  ) {
    return { attempts: previous, practical: record };
  }
  const automatic = check.automatic || !!last?.automatic;
  const requested = check.requested || !!last?.requested;
  const disclosed = !!check.disclosed || !!last?.disclosed;
  const independent = !last && !automatic && !requested && !disclosed;
  const revisited: Skill[] = [],
    changedContext: Skill[] = [];
  if (independent)
    for (const skill of skills) {
      if (!check.results[skill]) continue;
      const earlier = previous.filter((row) => row?.independent && row.results?.[skill] && row.day < day);
      if (earlier.length) revisited.push(skill);
      if (
        earlier.some(
          (row) =>
            row.context !== check.context &&
            (!check.decisions?.[skill] ||
              !row.decisions?.[skill] ||
              JSON.stringify(row.decisions[skill]) !== JSON.stringify(check.decisions[skill])) &&
            Date.parse(day) - Date.parse(row.day) >= 3 * 86400000,
        )
      )
        changedContext.push(skill);
    }
  const entry: PracticalAttempt = {
    ...check,
    disclosed,
    revisited,
    changedContext,
    automatic,
    requested,
    visit,
    day,
    intentional: true,
    first: !last,
    correction: !!last && passed(check),
    independent,
    concept: check.results,
    strategy: check.method,
  };
  const practical = { ...record };
  for (const skill of skills) {
    const correct = check.results[skill];
    if (correct === undefined) continue;
    // A second constraint may still need fixing. Don't repeatedly award the
    // part already demonstrated on an earlier check.
    if (related.some((row) => row.results?.[skill] === correct)) {
      if (correct && passed(check) && last?.results?.[skill] === false) {
        const state = current(skill);
        // Resolve a corrected slip without another award for this component.
        practical[skill] = {
          ...state,
          assisted: false,
          attempts: 0,
          pressure: state.assisted ? 1 : 0,
          independent: 0,
        };
      }
      continue;
    }
    const state = current(skill);
    const stamp = JSON.stringify(check.decisions?.[skill] ?? [check.context, check.fields, check.response]);
    const repeated = state.independent > 0 && state.lastDecision === stamp;
    const level = check.level ?? state.level;
    // An easier practice round earns its normal play reward, but cannot
    // establish success or difficulty at the recommended higher range.
    const shared =
      level < state.level || (correct && independent && repeated)
        ? { ...state }
        : observe(state, correct ? (independent ? 'success' : 'supported') : 'miss');
    if (level >= state.level && correct && independent) shared.lastDecision = stamp;
    practical[skill] = shared;
    if (skill === check.primary && /^[A-Z]{2}\d{2}$/.test(check.context)) {
      const updated = practical[skill]!;
      const prior = state.contexts?.[check.context];
      const range = projectChallenge(state, check.context).level;
      if (level < range) continue;
      const context = { level: range, decision: prior?.decision };
      if (correct && independent && passed(check)) {
        if (prior?.decision && prior.decision !== stamp && range < 3) {
          context.level = range === 1 ? 2 : 3;
          context.decision = undefined;
        } else if (range < 3) context.decision = stamp;
      }
      if (!correct) context.decision = undefined;
      updated.contexts = { ...state.contexts, [check.context]: context };
    }
  }
  return { attempts: [...previous.slice(-191), entry], practical };
}

// The shared strand chooses the upper range. A new apparatus introduces one
// relationship at a time. Secure farm arithmetic can carry over immediately.
export function projectChallenge(state: SkillState, context?: string): import('./practicalSkills').Challenge {
  const help = state.pressure > 0 || state.assisted;
  if (!context) return { level: state.level, help };
  const known = state.contexts?.[context]?.level;
  const local = known && [1, 2, 3].includes(known) ? known : 1;
  const range = local > state.baseline ? local : state.baseline;
  return { level: range < state.level ? range : state.level, help };
}
