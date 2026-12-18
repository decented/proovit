import { gbp, readCurrencyAmount } from '@content/currencies';
import { everydayAtoms, everydayQuestion, everydayTopics, type EverydayQuestion } from '@content/everyday';
import type { EverydayTopic } from '@content/everydayTopics';
import { createCurriculumGraph } from '@core/curriculum/graph';
import { createDiagnosisEngine } from '@core/feedback/diagnosis';
import { createEmptyLearnerState, createLearnerModel } from '@core/learner/learnerModel';
import { createRng, hash32 } from '@core/rng';
import { createScheduler } from '@core/scheduler/scheduler';
import { recallIntervalSeconds } from '@core/scheduler/stability';
import { createSessionDirector } from '@core/session/director';
import type { ActivityResult, Clock, LatencyComponents, TaskIntent } from '@core/types';
import { assessActivity } from '../assess';
import type { IdbSaveStore } from '../persistence/saveStore';
import { EVERYDAY_ID as id, draftDigits, emptyLog, isTopic, planCodes,
  type EverydayLog, type ExampleDraft, type PlanCode } from './state';

export interface DeskDeps {
  clock: Clock;
  saveStore: IdbSaveStore;
  appVersion: string;
  contentVersion: string;
}

export function answerFor(question: EverydayQuestion, raw: string): number | null {
  const value = draftDigits(raw);
  if (question.entry === 'gbp') return readCurrencyAmount(value, gbp);
  return /^\d+$/.test(value) && !raw.includes('£') ? Number(value) : null;
}

export interface Example {
  topic: EverydayTopic;
  question: EverydayQuestion;
  draft: ExampleDraft;
  resumed: boolean;
  priorHint?: boolean;
}

function resultFor({ question: { task }, draft: d, resumed, priorHint }: Example, worked: boolean,
  timing: LatencyComponents, action: 'tapToPlace' | 'keyboard'): ActivityResult {
  const hinted = d.hintAt !== undefined;
  // A saved hint is present when the example reappears. Its original
  // monotonic timestamp belongs to another page and cannot be replayed.
  const atMs = priorHint ? timing.renderReadyAt
    : Math.max(timing.renderReadyAt, Math.min(timing.submittedAt, d.hintAt ?? 0));
  const answer = worked ? null : task.canonicalAnswer;
  return {
    taskInstanceId: task.instanceId, minigameId: task.minigameId, firstResponse: d.first ?? answer,
    finalResponse: answer, mathematicallyCorrect: !worked,
    selfCorrected: !worked && d.misses > 0 && !hinted, independentlyCorrect: !worked && !d.misses && !hinted,
    // The document hints describe a calculation method, a strategic hint.
    assistLevel: worked ? 6 : hinted ? 4 : 0,
    hints: hinted ? [{ stage: 4, atMs, requested: true, kind: 'method' }] : [],
    errorCodes: d.misses ? ['TOTAL_MISMATCH'] : [], misconceptionCode: null,
    repaired: !worked && d.misses > 0, workedSolutionShown: worked, randomSearch: false,
    representationRevealCount: 0, latency: { ...timing, interrupted: resumed || timing.interrupted },
    misdropCount: 0, undoCount: 0, instructionReplays: d.replays, dragCancellations: 0,
    nearMissCount: 0, inputModesUsed: worked ? [action] : ['keyboard'],
    strategyObservations: [], usedManipulative: false, stateSnapshots: [{ attempts: d.misses + Number(!worked) }],
    completionState: 'completed',
  };
}

/** A separate curriculum using the same evidence, learner, scheduling and
 * transactional persistence paths. No access to children's profile lists. */
export async function openDesk({ clock, saveStore, appVersion, contentVersion }: DeskDeps) {
  const [saved, prior, items, highSeq] = await Promise.all([
    saveStore.loadEveryday(), saveStore.loadLearner(id), saveStore.loadItemStates(id), saveStore.maxEvidenceSeq(id),
  ]);
  const today = clock.localDate();
  let log = saved ?? emptyLog(today);
  if (today > log.date) log = { ...log, day: log.day + 1, date: today };
  const itemStates = new Map(items.map(item => [item.cueItemId, item]));
  let seq = highSeq + 1;
  let learner = prior ?? createEmptyLearnerState(id);
  const sessionId = 'e-' + clock.nowUtcMs().toString(36) + '-' + seq;
  const director = createSessionDirector({ lastDayNumber: () => log.day - 1 });
  let day = director.startDay(id, today);
  const curriculum = createCurriculumGraph({
    atoms: everydayAtoms, probeAnchorAtomIds: everydayTopics.map(t => t.id), clock,
    clusterOrder: { counting: [], bonds: [], addsub: [], mult: [], div: [], place: [],
      fractions: ['everyday'], money: ['everyday'] },
  });
  const scheduler = createScheduler({
    clock, rng: createRng(hash32(sessionId), 'everyday'), curriculum, canPoseNew: isTopic,
    data: { itemStates: () => [...itemStates.values()], learnerState: () => learner },
    flags: { lowStressMode: true },
  });
  const learnerModel = createLearnerModel({
    atoms: everydayAtoms, schedulerState: atom => itemStates.get(atom + '#story')?.masteryState ?? null,
  });
  const diagnosis = createDiagnosisEngine({ rules: [] });
  let plan = scheduler.buildSessionPlan(id, 10, clock.nowUtcMs());
  const served = new Set<EverydayTopic>();

  function checkDate() {
    const current = clock.localDate();
    if (current <= log.date) return false;
    log = { ...log, day: log.day + 1, date: current };
    day = director.startDay(id, current);
    plan = scheduler.buildSessionPlan(id, 10, clock.nowUtcMs());
    served.clear();
    return true;
  }

  // Choosing another topic must leave the rest of the plan available. A
  // saved document already has a selection, even after the app is reopened.
  function pull(topic: EverydayTopic): PlanCode | undefined {
    if (served.has(topic)) return;
    const slot = scheduler.nextTaskIntentWhere(plan, day, candidate => candidate === topic);
    if (slot?.cueItemId !== topic + '#story') return;
    return planCodes.find(code => slot.selectionReasonCodes.includes(code));
  }

  function intentFor(atomId: string, openedAt: number | undefined, code?: PlanCode): TaskIntent {
    const key = atomId + '#story';
    const state = itemStates.get(key);
    // A long pause after seeing the figures is never extra spacing. Legacy
    // drafts without a first display time can establish no gap at all.
    const now = Math.min(clock.nowUtcMs(), openedAt ?? state?.lastScoredReviewAt ?? 0);
    const due = state?.nextDueAt != null && state.nextDueAt <= now;
    const planned = code === 'WARMUP' ? 'warmup' : code === 'FRAGILE' ? 'relearn'
      : code === 'ACQUIRING' || code === 'DUE' ? 'due' : undefined;
    const purpose = state?.teachingMode ? 'relearn' : !state ? 'new' : planned ?? (due ? 'due' : 'choreRequired');
    return {
      atomId, cueItemId: key, familyId: 'fam.' + atomId, promptForm: 'story', targetRepresentation: 'symbolic',
      stage: 'S0', purpose,
      schedulerReason: code ? 'Everyday maths plan, ' + purpose : 'Chosen example',
      selectionReasonCodes: ['EVERYDAY', code ?? 'EVERYDAY_CHOICE', ...(state?.teachingMode ? ['TEACHING_MODE'] : [])],
      predictedRecall: state && openedAt !== undefined ? scheduler.predictRecall(state, now) : null,
      previousIntervalSeconds: recallIntervalSeconds(state, now),
      contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
    };
  }

  /** Offer a return to unfinished work before calling on the review plan.
   * A topic is always a choice, even if it isn't due for review. */
  function suggestion(): EverydayTopic {
    checkDate();
    if (log.last && log.drafts[log.last]) return log.last;
    const open = everydayTopics.find(t => log.drafts[t.id]);
    if (open) return open.id;
    const now = clock.nowUtcMs();
    const due = [...itemStates.values()].filter(it => it.nextDueAt != null && it.nextDueAt <= now &&
      isTopic(it.atomId) && !served.has(it.atomId))
      .sort((a, b) => scheduler.predictRecall(a, now) - scheduler.predictRecall(b, now))[0]?.atomId;
    if (isTopic(due)) return due;
    const slot = plan.slots.find(({ intent }) => isTopic(intent.atomId) && !served.has(intent.atomId)
      && planCodes.some(code => intent.selectionReasonCodes.includes(code)));
    if (slot && isTopic(slot.intent.atomId)) return slot.intent.atomId;
    return [...everydayTopics].sort((a, b) => (log.explored[a.id] ?? 0) - (log.explored[b.id] ?? 0)
      || Number(a.id === log.last) - Number(b.id === log.last))[0]!.id;
  }

  let tail = Promise.resolve();
  let committing = false;
  function update(snapshot: EverydayLog) {
    if (saveStore.isReadOnly || committing) return Promise.reject(new Error('Cannot save now'));
    log = snapshot;
    const write = tail.then(() => saveStore.saveEveryday(snapshot));
    tail = write.catch(() => {});
    return write;
  }
  function save({ topic, draft }: Example) {
    const current = log.drafts[topic];
    if (current && (draft.hash !== current.hash || draft.seed !== current.seed ||
      draft.openedAt !== current.openedAt || draft.planCode !== current.planCode || draft.misses < current.misses ||
      (current.first !== undefined && draft.first !== current.first) ||
      (current.hintAt !== undefined && draft.hintAt !== current.hintAt))) return Promise.reject(new Error('Inactive document'));
    return update({ ...log, last: topic, drafts: { ...log.drafts, [topic]: draft } });
  }
  function display(preference: 'large' | 'contrast') {
    return update({ ...log, [preference]: !log[preference] });
  }
  function open(topic: EverydayTopic): Example {
    checkDate();
    const draft = log.drafts[topic];
    if (draft) {
      const question = everydayQuestion(intentFor(topic, draft.openedAt, draft.planCode), draft.seed);
      if (question?.task.contentHash === draft.hash) {
        return { topic, question, draft, resumed: true, priorHint: draft.hintAt !== undefined };
      }
    }
    const openedAt = clock.nowUtcMs();
    const planCode = pull(topic);
    const intent = intentFor(topic, openedAt, planCode);
    const seed = hash32([sessionId, topic, seq].join('/')) >>> 0;
    const question = everydayQuestion(intent, seed);
    if (!question) throw new Error('Invalid document');
    if (draft) {
      log = { ...log, drafts: { ...log.drafts } };
      delete log.drafts[topic];
    }
    return { topic, question, resumed: false,
      draft: { seed, hash: question.task.contentHash, openedAt, planCode, entry: '', misses: 0, replays: 0 } };
  }

  async function finish(example: Example, worked: boolean, timing: LatencyComponents,
    action: 'tapToPlace' | 'keyboard' = 'keyboard') {
    const { topic, question, draft } = example;
    const task = question.task;
    if (saveStore.isReadOnly || committing || log.drafts[topic] !== draft ||
        draft.hash !== task.contentHash || draft.seed !== task.seed || task.intent.atomId !== topic ||
        (!worked && answerFor(question, draft.entry) !== task.canonicalAnswer)) throw new Error('Inactive document');
    committing = true;
    try {
      if (checkDate()) timing = { ...timing, interrupted: true };
      await tail;
      const next = { ...log, drafts: { ...log.drafts },
        explored: { ...log.explored, [topic]: (log.explored[topic] ?? 0) + 1 } };
      delete next.drafts[topic];
      const assessed = assessActivity({
        atoms: everydayAtoms, instance: task, intent: task.intent, result: resultFor(example, worked, timing, action),
        scored: !worked, answerLabel: String(question.solvedSlots.result), clock,
        session: { profileId: id, sessionId, seq, gameDay: day.dayNumber, dayPhase: 'everyday', appVersion, contentVersion },
        learner, learnerModel, diagnosis, scheduler, itemStates, adhocIntent: atom => intentFor(atom, clock.nowUtcMs()),
        adaptationReasonsActive: [log.large && 'LARGE_TEXT', log.contrast && 'HIGH_CONTRAST'].filter((v): v is string => !!v),
      });
      const { record, nextItem, intent } = assessed;
      await saveStore.commitOutcome(record, nextItem, { learner: assessed.learner, everyday: next });
      log = next;
      learner = assessed.learner;
      if (nextItem) itemStates.set(intent.cueItemId, nextItem);
      served.add(topic);
      day = director.onActivityResolved(day, record);
      seq++;
      return record;
    } finally {
      committing = false;
    }
  }
  async function clear() {
    if (saveStore.isReadOnly || committing) throw new Error('Cannot clear now');
    committing = true;
    try {
      await tail;
      await saveStore.deleteProfile(id);
    } finally {
      committing = false;
    }
  }
  return { log: () => log, open, save, display, finish, clear, suggestion, flush: () => tail };
}
