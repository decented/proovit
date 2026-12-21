import { isIndependentOutcome } from '../evidence/independence';
import type { ItemState } from '../types';

export const skills = [
  'length',
  'balance',
  'groups',
  'direction',
  'capacity',
  'sharing',
  'pattern',
  'energy',
  'storage',
  'orbits',
  'area',
  'sums',
  'time',
] as const;
export type Skill = (typeof skills)[number];
export type PracticeResult = 'success' | 'miss' | 'hint';
export type Level = 1 | 2 | 3;
export interface Challenge {
  level: Level;
  help: boolean;
}
export interface SkillState {
  level: Level;
  independent: number;
  pressure: number;
  attempts: number;
  assisted: boolean;
  successes: number;
  baseline: Level;
}
export type SkillRecord = Partial<Record<Skill, SkillState>>;
const related: Partial<Record<Skill, RegExp>> = {
  groups: /^mult\.(fact\.|concept\.(equal-groups|array|repeated-addition))/,
  sharing: /^div\.(fact\.|concept\.sharing)/,
  sums: /^(bonds\.|sub\.fact\.)/,
};
// Only borrow demonstrated skills. A times-table history says nothing about
// reading a ruler, balancing a crane or judging capacity.
export function skillBaseline(skill: Skill, items: readonly ItemState[]): Level {
  const match = related[skill];
  if (!match) return 1;
  const secure = new Set<string>(),
    independent = new Set<string>();
  for (const item of items) {
    if (!match.test(item.atomId)) continue;
    if (['secure', 'durable', 'maintenance'].includes(item.masteryState)) secure.add(item.atomId);
    if (item.recentOutcomes.some((o) => o.scored && o.correct && !o.hinted && isIndependentOutcome(o)))
      independent.add(item.atomId);
  }
  return secure.size >= 3 || independent.size >= 6 ? 3 : secure.size >= 1 || independent.size >= 2 ? 2 : 1;
}
function natural(v: number) {
  return Number.isSafeInteger(v) && v >= 0 ? v : 0;
}
export function skillState(record: SkillRecord | undefined, skill: Skill, base: Level): SkillState {
  const saved = record?.[skill];
  if (!saved || ![1, 2, 3].includes(saved.level))
    return {
      level: base,
      independent: 0,
      pressure: 0,
      attempts: 0,
      assisted: false,
      successes: 0,
      baseline: base,
    };
  // New independent evidence from elsewhere can move a skill forward once.
  // It must not repeatedly undo a deliberate step back after practice.
  const baseline = [1, 2, 3].includes(saved.baseline) ? saved.baseline : 1;
  return {
    level: base > baseline && base > saved.level ? base : saved.level,
    independent: natural(saved.independent),
    pressure: natural(saved.pressure),
    attempts: natural(saved.attempts),
    assisted: saved.assisted === true,
    successes: natural(saved.successes),
    baseline: Math.max(base, baseline) as Level,
  };
}
export function challenge(s: SkillState): Challenge {
  return { level: s.level, help: s.pressure > 0 || s.assisted };
}
export function observe(s: SkillState, result: PracticeResult): SkillState {
  if (result !== 'success') {
    // Repeating the hint on a single problem is one request, not several errors.
    if (result === 'hint' && s.assisted) return s;
    const pressure = s.pressure + 1;
    const ease = s.pressure < 2 && pressure >= 2;
    return {
      ...s,
      level: ease && s.level > 1 ? ((s.level - 1) as Level) : s.level,
      pressure: Math.min(pressure, 2),
      assisted: true,
      attempts: s.attempts + 1,
      independent: ease ? 0 : s.independent,
    };
  }
  const run = s.assisted ? 0 : s.independent + 1;
  const harder = run >= 2 && s.level < 3;
  return {
    ...s,
    level: harder ? ((s.level + 1) as Level) : s.level,
    independent: harder ? 0 : Math.min(2, run),
    attempts: 0,
    pressure: s.assisted ? 1 : 0,
    assisted: false,
    successes: s.successes + 1,
  };
}
