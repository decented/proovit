/** Match a real mission to a mathematical relation without changing the atom. */
import { atoms } from '@content/atoms';
import { catalogue } from '@content/strings/index';
import { isRetiredAtom } from '@core/curriculum/tableLadder';
import { independentSource, physicalAction, referenceTo } from '@core/evidence/transfer';
import { answerRepeatPenalty } from '@core/generator/answerVariety';
import { constructForAtom, worldTask, type MathsConstruct } from '@core/generator/constructs';
import { hash32 } from '@core/rng';
import type { EvidenceRecord, ProbeSource, TaskIntent, ValidatedTaskInstance } from '@core/types';
import { learning } from '@tuning/index';
import type { Adventure, Mission, Relation } from '../../worlds/contract';
import type { MissionDraft } from './state';

// A direct product or bond is no evidence of the procedure the learner used.
// Strategies have their own authored derivation tasks.
const atomIds = new Set(atoms.filter(a => a.kind !== 'strategy').map(a => a.id));
const validRelation = (mission: Mission, id: string): id is Relation =>
  Object.hasOwn(mission.prompts, id) && !!mission.prompts[id as Relation];

export interface Question {
  mission: Mission;
  draft: MissionDraft;
  task: ValidatedTaskInstance;
}

/** Mark only operations the activity can actually teach. For example,
 * counting grouped props is not evidence of knowing multiplication notation. */
function fits(atomId: string, mission: Mission): boolean {
  if (!atomIds.has(atomId) || isRetiredAtom(atomId)) return false;
  if (atomId.startsWith('mult.concept.')) {
    return atomId === 'mult.concept.equal-groups' ||
      (mission.id === 'array' && ['mult.concept.array', 'mult.concept.repeated-addition'].includes(atomId));
  }
  return true;
}

function withinScene(maths: MathsConstruct): boolean {
  return ['equal-groups', 'equal-sharing', 'grouping'].includes(maths.constructId)
    || Math.max(...Object.values(maths.variables)) <= learning.adventures.maxLoosePieces;
}

function forMission(mission: Mission, atomId: string, seed: number): MathsConstruct | null {
  if (!fits(atomId, mission)) return null;
  const answer = constructForAtom(atomId, seed, {
    division: mission.prompts['equal-sharing'] && mission.prompts.grouping
      ? atomId.startsWith('div.fact.') ? (seed % 2 ? 'sharing' : 'grouping') : undefined
      : mission.prompts['equal-sharing'] ? 'sharing' : mission.prompts.grouping ? 'grouping' : undefined,
    smallGroups: atomId.includes('.concept.'),
  });
  return answer && withinScene(answer) && validRelation(mission, answer.constructId) ? answer : null;
}

export function canPose(mission: Mission, atomId: string): boolean {
  return forMission(mission, atomId, 1) != null;
}

export function restoreQuestion(world: Adventure, draft: MissionDraft): Question | null {
  const mission = world.missions.find(m => m.id === draft.missionId);
  const { relation, intent, seed, source } = draft;
  if (!mission || !fits(intent.atomId, mission) || !validRelation(mission, relation) ||
    !intent.cueItemId.startsWith(intent.atomId + '#')) return null;
  const construct = constructForAtom(intent.atomId, seed, {
    division: relation === 'equal-sharing' ? 'sharing' : relation === 'grouping' ? 'grouping' : undefined,
    variables: draft.variables,
  });
  if (!construct || !withinScene(construct) || construct.constructId !== relation || draft.equivalenceKey !== construct.equivalenceKey) return null;
  const task = worldTask({
    construct, intent, seed,
    binding: {
      worldId: world.id, mechanicId: mission.actions?.[relation] ?? relation,
      templateId: `${world.id}-${mission.id}-${relation}`,
      promptTextKey: mission.prompts[relation]!, iconId: mission.iconId ?? 'star',
      itemKind: mission.itemKind, containerKind: mission.containerKind, locationId: mission.id,
      // These missions show concrete objects with a reachable physical action.
      representation: 'pictorial', interactionDemand: 'tap',
    },
    resolveString: key => catalogue[key]?.text ?? key,
  });
  if (!task) return null;
  return { mission, draft, task: source ? { ...task, probeSource: source } : task };
}

function bind(world: Adventure, mission: Mission, intent: TaskIntent, seed: number,
  construct: MathsConstruct, source?: ProbeSource): Question | null {
  if (!validRelation(mission, construct.constructId)) return null;
  return restoreQuestion(world, {
    missionId: mission.id, seed, intent, relation: construct.constructId,
    variables: construct.variables, equivalenceKey: construct.equivalenceKey, source,
    misses: 0, hints: [], modes: [], undoCount: 0, replays: 0, usedManipulative: false,
  });
}

export function buildQuestion(world: Adventure, mission: Mission, intent: TaskIntent,
  seed: number, recent: readonly number[]): Question | null {
  let best: Question | null = null;
  let penalty = Infinity;
  for (let i = 0; i < learning.adventures.seedTries; i++) {
    const choice = i === 0 ? seed : hash32(`${seed}:${i}`);
    const maths = forMission(mission, intent.atomId, choice);
    if (!maths) continue;
    const cost = answerRepeatPenalty(maths.canonicalAnswer, recent);
    if (cost >= penalty) continue;
    const candidate = bind(world, mission, intent, choice, maths);
    if (candidate) {
      best = candidate;
      penalty = cost;
      if (!cost || intent.atomId.includes('.fact.')) break;
    }
  }
  return best;
}

/** An invitation is optional. Its later record distinguishes a changed
 * physical action from simply typing a number in another story. */
export function probeFor(world: Adventure, records: readonly EvidenceRecord[], profileId: string,
  after: number, seed: number, intentFor: (record: EvidenceRecord) => TaskIntent | null): Question | null {
  for (let i = records.length - 1; i >= 0; i--) {
    const record = records[i]!;
    const { task, seq } = record;
    if (record.profileId !== profileId || seq <= after || task.worldId === world.id) continue;
    const maths = independentSource(record);
    if (!maths) continue;
    const intent = intentFor(record);
    if (!intent || intent.atomId !== task.atomIds[0] || intent.cueItemId !== task.cueItemId ||
      intent.familyId !== task.familyId) continue;
    const previous = physicalAction(task.mechanicId!, maths.constructId);
    for (const mission of world.missions) {
      if (!validRelation(mission, maths.constructId)) continue;
      const action = mission.actions?.[maths.constructId] ?? maths.constructId;
      if (physicalAction(action, maths.constructId) === previous) continue;
      const question = bind(world, mission, intent, seed, maths, referenceTo(record));
      if (question) return question;
    }
  }
  return null;
}
