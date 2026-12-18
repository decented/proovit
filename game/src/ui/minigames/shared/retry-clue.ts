import type { TaskInstance } from '@core/types';
import { divisionKind } from '@core/generator/deliveredFact';

type Clue = {key: string; slots?: Record<string, number>; exampleGroupSize?: number};
type ClueTask = Pick<TaskInstance, 'canonicalExpression' | 'canonicalAnswer' | 'unknownSlot' | 'divisionSemantics'>
  & Partial<Pick<TaskInstance, 'variables' | 'templateId'>>;

/** The useful step on a care chart or coin tray can differ from the
 * operator in its solution, e.g. counting up to solve a subtraction. */
function strategyClue(task: ClueTask): Clue | null {
  if (!task.templateId?.startsWith('derive-')) return null;
  return {key:'derive.' + task.templateId.slice('derive-'.length) + '.clue'};
}

/** Work from the expression actually shown, including the missing quantity.
 * Comparison answers are categorical, even if their solution uses subtraction. */
export function retryClue(task: ClueTask, submitted?: number): Clue | null {
  const strategy = strategyClue(task);
  if (strategy) return strategy;
  if (task.unknownSlot === 'moreSide') return {key:'minigame.clue.compare'};
  if (task.unknownSlot === 'remainder' && task.variables?.groupSize) {
    const size = task.variables.groupSize;
    return { key: 'minigame.clue.remainder', slots: { size }, exampleGroupSize: size };
  }
  const pair = /^(\d+)\s*([+*/-])\s*(\d+)$/.exec((task.canonicalExpression ?? '').trim());
  if (!pair) return null;
  const a = Number(pair[1]), b = Number(pair[3]);
  const answer = task.canonicalAnswer;
  if (pair[2] === '*' && a * b === answer && a && b) {
    // Some templates multiply size by count. Describe the groups in the
    // orientation used by the scene even when the expression is reversed.
    const vars = task.variables ?? {};
    const count = vars.groupCount ?? vars.rows ?? vars.animalCount ?? vars.boxes ?? vars.stalls ?? vars.coinCount ?? vars.days ?? vars.jumps;
    const groups = count === b ? b : a;
    const each = count === b ? a : b;
    const slots = {groups, each};
    if (groups === 1) return {key:'minigame.clue.singleGroup', slots};
    if (submitted !== undefined && submitted !== answer) {
      let key;
      if (submitted === groups) key = 'minigame.clue.countedGroups';
      else if (submitted === each) key = 'minigame.clue.oneGroup';
      else if (submitted === groups + each) key = 'minigame.clue.addedFactors';
      if (key) return {key, slots, exampleGroupSize:each};
    }
    return {key:'minigame.clue.multiply', slots:{a:groups,b:each}};
  }
  if (pair[2] === '/' && b > 0 && a / b === answer) {
    // N-81: how many in each is sharing, how many groups is grouping,
    // whatever the template declared (or failed to).
    const sharing = divisionKind(task) === 'sharing';
    if (submitted === a && submitted !== answer)
      return {key:sharing ? 'minigame.clue.shareWhole' : 'minigame.clue.groupWhole', slots:{a,b}};
    return {key:sharing ? 'minigame.clue.share' : 'minigame.clue.group', slots:{a,b}};
  }
  if (pair[2] === '-' && a - b === answer && answer >= 0) {
    if (task.unknownSlot === 'missing' && submitted === a && submitted !== answer)
      return {key:'minigame.clue.missingWhole',slots:{a,b}};
    return {key: task.unknownSlot === 'missing' ? 'minigame.clue.countUp' : 'minigame.clue.subtract', slots:{a,b}};
  }
  if (pair[2] === '+' && a + b === answer) {
    const start = Math.max(a,b), add = Math.min(a,b);
    if ((submitted === a || submitted === b) && submitted !== answer)
      return {key:'minigame.clue.onePart',slots:{part:submitted,other:answer-submitted}};
    const toTen = 10 - start % 10;
    return toTen < add && toTen !== 10
      ? {key:'minigame.clue.bridgeTen',slots:{start,step:toTen,ten:start+toTen}}
      : {key:'minigame.clue.add',slots:{start,add}};
  }
  return null;
}

/** The clue for a job answered in currency. The amounts on screen are in
 * pounds, so the clue names no pence figures; it is chosen by what the job
 * does (take away, or group and add), never by the answer being money.
 * Only the till's own settlement jobs keep the visitors line. */
export function moneyRetryClue(task: ClueTask): Clue | null {
  const strategy = strategyClue(task);
  if (strategy) return strategy;
  if (task.unknownSlot === 'difference') return {key:'coins.answer.compareHelp'};
  if ((task.templateId ?? '').startsWith('settle-')) return {key:'coins.answer.groupHelp'};
  const expr = (task.canonicalExpression ?? '').trim();
  if (/^\d+\s*-\s*\d+$/.test(expr)) return {key:'coins.answer.compareHelp'};
  if (/^\d+\s*\*\s*\d+$/.test(expr)) return {key:'coins.answer.multiplyHelp'};
  return null;
}
