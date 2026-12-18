import { parseFactOperands } from './authoring';
import type { TaskInstance } from '../types';

type Question = Pick<TaskInstance, 'canonicalExpression' | 'canonicalAnswer'> &
  Partial<Pick<TaskInstance, 'unknownSlot' | 'divisionSemantics'>>;

/** Unknowns that ask how many each group gets (sharing) or how many groups
 *  there are (grouping), whatever the template calls its division. */
const SHARE_SLOTS: ReadonlySet<string> = new Set(['amountEach', 'perGroup', 'cols']);
const GROUP_SLOTS: ReadonlySet<string> = new Set(['groupCount', 'groups', 'rows', 'jumps', 'trips']);

/**
 * Which division a question asks: sharing when the unknown is how many each
 * get, grouping when it is how many groups (N-81). Decided by the unknown
 * first, so a job saved before its template declared a meaning still reads
 * right; the template's declared meaning settles any other division. A
 * question that is not a division asks neither.
 */
export function divisionKind(question: Pick<Question, 'canonicalExpression' | 'unknownSlot' | 'divisionSemantics'>): 'sharing' | 'grouping' | null {
  if (!/^\d+\s*\/\s*\d+$/.test(question.canonicalExpression.trim())) return null;
  const slot = question.unknownSlot ?? '';
  if (SHARE_SLOTS.has(slot)) return 'sharing';
  if (GROUP_SLOTS.has(slot)) return 'grouping';
  return question.divisionSemantics ?? null;
}

/** n ÷ 1 or n ÷ n: one each, or one group. The game records these as
 *  counting a set (N-60), not as sharing or grouping. */
export function isOneEachDivision(question: Pick<Question, 'canonicalExpression' | 'canonicalAnswer'>): boolean {
  const divisor = /\/\s*(\d+)\s*$/.exec(question.canonicalExpression.trim())?.[1];
  return divisor !== undefined && (Number(divisor) === 1 || question.canonicalAnswer === 1);
}

/** The division a concept atom stands for, or null for any other atom. */
export function conceptDivision(atomId: string): 'sharing' | 'grouping' | null {
  return atomId === 'div.concept.sharing' ? 'sharing' : atomId === 'div.concept.grouping' ? 'grouping' : null;
}

/** The unknown in a division or subtraction determines which fact was asked. */
export function deliveredFact(question: Question, requested: string): string | null {
  if (question.unknownSlot === 'moreSide') return null;
  const match = /^(\d+)\s*([+*/-])\s*(\d+)$/.exec(question.canonicalExpression.trim());
  if (!match) return null;
  const a = Number(match[1]),
    b = Number(match[3]),
    answer = question.canonicalAnswer;
  if (!Number.isSafeInteger(answer) || answer < 0) return null;
  const pair = (x: number, y: number, op: string) => Math.min(x, y) + op + Math.max(x, y);
  switch (match[2]) {
    case '+':
      if (a + b !== answer) return null;
      return requested.startsWith('bonds.')
        ? 'bonds.to' + answer + '.' + pair(a, b, 'plus')
        : 'add.fact.' + pair(a, b, 'plus');
    case '-':
      if (a - b !== answer) return null;
      return requested.startsWith('bonds.')
        ? 'bonds.to' + a + '.' + pair(b, answer, 'plus')
        : 'sub.fact.' + a + 'minus' + b;
    case '*':
      return a * b === answer ? 'mult.fact.' + pair(a, b, 'x') : null;
    case '/':
      return b > 0 && a / b === answer ? 'div.fact.' + a + 'by' + b : null;
    default:
      return null;
  }
}

/** Also checked on resuming a task. Older saves could label an ordinary
 * count as a comparison or an exact division as a remainder question. */
export function matchesRequestedFact(question: Question, atomId: string): boolean {
  if (atomId === 'counting.compare.to10') return question.unknownSlot === 'moreSide';
  if (atomId === 'div.concept.remainder') {
    const parts = /^(\d+)\s*%\s*(\d+)$/.exec(question.canonicalExpression.trim());
    return question.unknownSlot === 'remainder' && parts !== null &&
      question.canonicalAnswer > 0 && Number(parts[1]) % Number(parts[2]) === question.canonicalAnswer;
  }
  const division = conceptDivision(atomId);
  if (division) return divisionKind(question) === division && !isOneEachDivision(question);
  return !parseFactOperands(atomId) || deliveredFact(question, atomId) === atomId;
}
