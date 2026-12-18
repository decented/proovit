import type { EvidenceRecord, ProbeSource } from '@core/types';
import { constructForAtom, constructForTask, type MathsConstruct } from '@core/generator/constructs';
import { isIndependentSuccess } from './independence';

/** Compare what the hands do, never the theme or the item name. Keep the
 * original identifiers on records so older saves still describe each scene. */
export function physicalAction(id: string, construct: string): string {
  if (construct === 'count') {
    if (['tens-frame', 'feed-order', 'fill-to-capacity', 'numeric', 'brush-each'].includes(id)) return 'mark-each';
    if (['flip-one', 'pour-one'].includes(id)) return 'add-one';
  }
  if (construct === 'addition' && id === 'brush-each') return 'fill-spaces';
  if (construct === 'grouping' && ['bind-cluster', 'arrange-tables', 'fill-trays'].includes(id)) return 'take-group';
  if (construct === 'missing-part' && ['tens-frame', 'fill-to-capacity'].includes(id)) return 'fill-spaces';
  if (construct === 'equal-sharing' && id === 'equal-sharing') return 'one-to-each';
  return id;
}

/** Rebuild the question actually asked. A selection label, matching numeric
 * answer, or equation without its division role cannot qualify on its own. */
export function transferQuestion(record: EvidenceRecord): MathsConstruct | null {
  const { task } = record;
  const q = task.question;
  const atomId = task.atomIds[0];
  if (!q || !atomId || !task.worldId || !task.mechanicId || !task.equivalenceKey ||
    task.atomIds.length !== 1 || record.response.finalResponse !== q.answer ||
    !task.unknownSlot || typeof q.expression !== 'string' || !task.numericalParams) return null;
  const maths = constructForTask({
    canonicalExpression: q.expression, canonicalAnswer: q.answer, variables: task.numericalParams,
    unknownSlot: task.unknownSlot, divisionSemantics: task.divisionSemantics, intent: { atomId },
  });
  if (!maths || maths.constructId !== task.constructId || maths.equivalenceKey !== task.equivalenceKey) return null;
  // Farm slots have template-specific names. Adventures persist the shared
  // roles verbatim, so there we can also compare every saved operand.
  const replay = constructForAtom(atomId, task.seed, {
    variables: maths.variables, division: maths.divisionSemantics,
  });
  if (replay?.equivalenceKey !== task.equivalenceKey) return null;
  if (record.dayPhase === 'adventure' && (task.unknownSlot !== maths.unknownSlot ||
    Object.entries(maths.variables).some(([key, value]) => task.numericalParams[key] !== value))) return null;
  return maths;
}

export function independentSource(record: EvidenceRecord): MathsConstruct | null {
  // A resumed invitation can lose its source when old history is discarded.
  // It remains practice and must not start a new chain of probes.
  if (record.task.probeSource || record.selection.reasonCodes.includes('WORLD_PROBE') ||
    !isIndependentSuccess(record)) return null;
  return transferQuestion(record);
}

export function referenceTo(record: EvidenceRecord): ProbeSource {
  const { task } = record;
  return {
    seq: record.seq, worldId: task.worldId!, mechanicId: task.mechanicId!,
    representation: task.representation, equivalenceKey: task.equivalenceKey!,
    usedManipulative: record.support.usedManipulative,
  };
}

/** Rejoin two events only when the learner, sequence and original
 * calculation still agree. Safe to use for both the scrapbook and notes. */
export function linkedExample(row: EvidenceRecord, indexed: ReadonlyMap<number, EvidenceRecord>) {
  const link = row.task.probeSource;
  if (!link || link.seq >= row.seq || row.response.completionState !== 'completed') return null;
  const source = indexed.get(link.seq);
  if (!source || source.profileId !== row.profileId || source.timestamp > row.timestamp ||
    source.task.worldId !== link.worldId || source.task.worldId === row.task.worldId ||
    source.task.mechanicId !== link.mechanicId || source.task.cueItemId !== row.task.cueItemId ||
    source.task.familyId !== row.task.familyId || source.task.atomIds[0] !== row.task.atomIds[0] ||
    source.task.representation !== link.representation || source.support.usedManipulative !== link.usedManipulative ||
    independentSource(source)?.equivalenceKey !== link.equivalenceKey) return null;
  const maths = transferQuestion(row);
  if (!maths || maths.equivalenceKey !== link.equivalenceKey) return null;
  const independent = isIndependentSuccess(row) && row.task.transferDistance === 'cross-context' &&
    row.support.usedManipulative && physicalAction(link.mechanicId, maths.constructId) !==
      physicalAction(row.task.mechanicId!, maths.constructId);
  return { source, maths, independent };
}
