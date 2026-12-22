import { projectChallenge, commitPractical, type PracticalCheck } from '@core/session/practicalEvidence';
import { isIndependentSuccess } from '@core/evidence/independence';
import { observe, skillBaseline, skillState, type Skill, type PracticeResult } from '@core/session/practicalSkills';
import { projectOf, type ProjectPlace, type ProjectSave } from '../../worlds/valley/contract';
import { railwayState, type Railway } from '@core/session/railway';
import { villageState, type Village } from '@core/session/village';
import { collect, parts, yardState } from '@core/session/factoryYard';
import { workshopState, type Workshop } from '@core/session/factory';
import { atoms, clusterOrder, probeAnchorAtomIds, tableSteps } from '@content/atoms';
import { misconceptionRules } from '@content/misconceptions';
import { createCurriculumGraph } from '@core/curriculum/graph';
import { factOpen, tableStatus } from '@core/curriculum/tableLadder';
import { independentSource, referenceTo } from '@core/evidence/transfer';
import { createDiagnosisEngine } from '@core/feedback/diagnosis';
import { createFeedbackPlanner } from '@core/feedback/planner';
import { constructForAtom } from '@core/generator/constructs';
import { sanitiseRecentAnswers } from '@core/generator/answerVariety';
import { createEmptyLearnerState, createLearnerModel } from '@core/learner/learnerModel';
import type { EvidenceStore } from '@core/ports';
import { createRng, hash32 } from '@core/rng';
import { activeFocus } from '@core/scheduler/groupFocus';
import { currentGroupTurn, learningDayFor, practiceToday } from '@core/scheduler/practiceDay';
import { readPracticeGroup } from '../persistence/practiceRegister';
import { createScheduler } from '@core/scheduler/scheduler';
import { recallIntervalSeconds } from '@core/scheduler/stability';
import { choosePracticeFact, isPracticeSet, practiceFacts, type PracticeSet } from '@core/scheduler/tablePractice';
import { createSessionDirector } from '@core/session/director';
import { dayDate } from '@core/session/calendarDay';
import type { ActivityResult, Clock, EvidenceRecord, Profile, TaskIntent } from '@core/types';
import { learning } from '@tuning/index';
import type { Adventure, Mission } from '../../worlds/contract';
import { chooseAccessRoute } from '../accessibility/accessRoute';
import { assessActivity } from '../assess';
import { farmDayForVisit } from '../farmDay';
import { getMeta, tablePracticeKey } from '../persistence/db';
import type { IdbSaveStore } from '../persistence/saveStore';
import { buildQuestion, canPose, probeFor, restoreQuestion, type Question } from './questions';
import { visibleClock } from './visits';
import { activityMilestones, cleanActivityCards, type ActivityCardId } from './activityCards';
import { completedRegion, emptyJourney, pendingGroupFocus, regionOf, withRegion, type JourneyLog, type MissionDraft, type Region } from './state';

export interface JourneyDeps {
  profile: Profile;
  clock: Clock;
  saveStore: IdbSaveStore;
  evidenceStore: Pick<EvidenceStore, 'iterate'>;
  appVersion: string;
  contentVersion: string;
  worlds: readonly Adventure[];
}

const cfg = learning.adventures;
const byId = new Map(atoms.map(atom => [atom.id, atom]));

/** Every destination draws from this one session plan. Opening the map
 * neither starts a farm day nor spends a review. */
export async function createJourneySession({
  profile, clock, saveStore, evidenceStore, appVersion, contentVersion, worlds,
}: JourneyDeps) {
  const id = profile.profileId;
  const [saved, farm, prior, items, highSeq, focus, group] = await Promise.all([
    saveStore.loadJourneys(id), saveStore.loadWorld(id), saveStore.loadLearner(id),
    saveStore.loadItemStates(id), saveStore.maxEvidenceSeq(id),
    getMeta<PracticeSet>(saveStore.database, tablePracticeKey(id)),
    readPracticeGroup(saveStore.database, id),
  ]);
  let log = saved ?? emptyJourney(id);
  let learner = prior ?? createEmptyLearnerState(id);
  const itemStates = new Map(items.map(item => [item.cueItemId, item]));
  let seq = highSeq + 1;
  const history: EvidenceRecord[] = [];
  for await (const record of evidenceStore.iterate(id, Math.max(0, seq - cfg.recentRecords))) {
    if (record.profileId === id) history.push(record);
  }

  const sessionId = `a-${id.slice(0, 6)}-${clock.nowUtcMs().toString(36)}-${seq}`;
  const director = createSessionDirector({
    lastDayNumber: () => {
      // An undated legacy save can establish the previous day number,
      // but cannot establish that a new date has begun.
      const base = farm?.dayState && dayDate(farm.dayState)
        ? farmDayForVisit(farm, clock.nowUtcMs()) : farm?.dayState?.dayNumber ?? 1;
      return learningDayFor(learner, clock.localDate(), base) - 1;
    },
  });
  let day = director.startDay(id, clock.localDate());
  const curriculum = createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock });
  const capability = new Map<Mission, Map<string, boolean>>();
  function supports(mission: Mission, atom: string): boolean {
    const map = capability.get(mission) ?? new Map<string, boolean>();
    if (!map.has(atom)) map.set(atom, canPose(mission, atom));
    capability.set(mission, map);
    return map.get(atom)!;
  }
  const scheduler = createScheduler({
    clock, rng: createRng(hash32(sessionId), 'adventures'), curriculum, tableSteps,
    data: { itemStates: () => [...itemStates.values()], learnerState: () => learner },
    flags: { lowStressMode: profile.settings.lowStressMode },
    canPoseNew: atom => worlds.some(world => world.missions.some(m => supports(m, atom))),
  });
  const learnerModel = createLearnerModel({
    atoms, schedulerState: atomId => {
      for (const s of itemStates.values()) if (s.atomId === atomId) return s.masteryState;
      return null;
    },
  });
  const diagnosis = createDiagnosisEngine({ rules: misconceptionRules });
  const planner = createFeedbackPlanner({
    rules: misconceptionRules, strategyIdsForAtom: atom => byId.get(atom)?.strategyIds ?? [],
  });
  let plan = scheduler.buildSessionPlan(id, cfg.planMinutes, clock.nowUtcMs());
  const practiceUsed: string[] = [];
  let focusRest = 0;
  const timer = visibleClock(clock);

  function checkDate() {
    const date = clock.localDate();
    if (day.calendarDate && date <= day.calendarDate) return;
    day = director.startDay(id, date);
    plan = scheduler.buildSessionPlan(id, cfg.planMinutes, clock.nowUtcMs());
    practiceUsed.length = 0;
    focusRest = 0;
  }

  function intentFor(atomId: string, purpose: TaskIntent['purpose'], source?: EvidenceRecord): TaskIntent {
    const key = source?.task.cueItemId ?? `${atomId}#story`;
    const state = itemStates.get(key);
    const now = clock.nowUtcMs();
    return {
      atomId, cueItemId: key,
      familyId: source?.task.familyId ?? byId.get(atomId)?.factFamilyId ?? `fam.${atomId}`,
      promptForm: 'story', targetRepresentation: 'pictorial',
      stage: learner.atoms[atomId]?.stage ?? 'M1',
      purpose: state?.teachingMode ? 'relearn' : purpose,
      schedulerReason: source ? 'same relation in another activity' : 'mission matched to readiness',
      selectionReasonCodes: [source ? 'WORLD_PROBE' : 'MISSION', ...(state?.teachingMode ? ['TEACHING_MODE'] : [])],
      predictedRecall: state ? scheduler.predictRecall(state, now) : null,
      previousIntervalSeconds: recallIntervalSeconds(state, now),
      contextNovelty: source ? 'new-surface' : 'practised',
      isBridgeItem: false, isDelayedCheck: false,
    };
  }

  const region = (world: Adventure) => regionOf(log, world.id);
  const current = (world: Adventure) => world.orderId ? region(world).orders?.[world.orderId] : region(world).active;
  const seedFor = (world: Adventure, action: string) => hash32(`${id}:${world.id}:${action}:${seq}`);

  function invitation(world: Adventure): Question | null {
    const local = region(world);
    if (local.active) return null;
    return probeFor(world, history, id, local.lastProbeSeq ?? -1, seedFor(world, 'probe'), record => {
      if (itemStates.get(record.task.cueItemId)?.teachingMode) return null;
      return intentFor(record.task.atomIds[0]!, 'transfer', record);
    });
  }

  function create(world: Adventure, mission: Mission): Question | null {
    checkDate();
    const seed = seedFor(world, mission.id);
    const recent = sanitiseRecentAnswers(learner.recentAnswers);
    const matches = (atom: string) => supports(mission, atom);
    const build = (intent: TaskIntent) => buildQuestion(world, mission, intent, seed, recent);
    const active = activeFocus(group, id, clock.nowUtcMs());
    const date = clock.localDate();
    const practice = practiceToday(learner, date);
    const today = farm?.dayState?.calendarDate === date ? farm.dayState : null;
    const farmIntent = today?.resumePoint?.intent;
    const restFocus = (focus && practice.rested?.includes(focus)) || today?.restTablePractice;
    if (active && !practice.groupOffered && !today?.groupFocusDone &&
      !(farmIntent?.practiceFocus === active && farmIntent.selectionReasonCodes.includes('GROUP_FOCUS')) &&
      !pendingGroupFocus(log, date, active) && !practice.rested?.includes(active) && !focusRest && !(restFocus && active === focus)) {
      const atom = active === 'ten' ? 'bonds.to10.2plus8' : active === 'groups' ? 'div.fact.24by4'
        : isPracticeSet(active) ? choosePracticeFact(active, itemStates, clock.nowUtcMs(),
          practiceFacts(active).filter(id => !matches(id))) : null;
      if (atom && matches(atom) && !itemStates.get(atom + '#story')?.teachingMode) {
        const selected = build({ ...intentFor(atom, 'choreRequired'), practiceFocus: active, selectionReasonCodes: ['GROUP_FOCUS'] });
        if (selected) return { ...selected, draft: { ...selected.draft, offeredOn: date } };
      }
    }
    if (isPracticeSet(focus) && !focusRest && practiceUsed.length < cfg.maxFocusedPerVisit && !restFocus) {
      const except = [...practiceUsed, ...practiceFacts(focus).filter(atom => !matches(atom))];
      const atom = choosePracticeFact(focus, itemStates, clock.nowUtcMs(), except);
      if (atom) {
        const selected = build({ ...intentFor(atom, 'choreRequired'), practiceFocus: focus, selectionReasonCodes: ['FOCUSED_PRACTICE'] });
        if (selected) return selected;
      }
    }
    // Vary consecutive orders using the keeper's existing plan. Do not replace
    // focused practice or skip a follow-up after an error.
    const previous = history.at(-1);
    if (world.orderId && previous?.task.constructId && independentSource(previous)) {
      const varied = scheduler.nextTaskIntentWhere(plan, day, atom => matches(atom) &&
        learner.atoms[atom]?.declines?.lastDay !== day.dayNumber &&
        constructForAtom(atom, seed)?.constructId !== previous.task.constructId);
      const candidate = varied && build(varied);
      if (candidate) return candidate;
    }
    const intent = scheduler.nextTaskIntent(plan, day, matches);
    const planned = intent && build(intent);
    if (planned) return planned;

    // This place can outlive the matching slots in a plan. Stay inside the
    // keeper's open curriculum, including their table ladder, for free play.
    const states = [...itemStates.values()];
    const ladder = tableStatus(learner, states, { steps: tableSteps, ...learning.tables });
    const ready = curriculum.getReadyAtoms(learner, states)
      .filter(atom => matches(atom.id) && factOpen(atom.id, ladder) &&
        learner.atoms[atom.id]?.declines?.lastDay !== day.dayNumber);
    const last = history.at(-1)?.task.atomIds[0];
    ready.sort((a, b) => Number(a.id === last) - Number(b.id === last)
      || (itemStates.get(a.id + '#story')?.lastScoredReviewAt ?? 0) - (itemStates.get(b.id + '#story')?.lastScoredReviewAt ?? 0));
    for (const atom of ready) {
      const option = build(intentFor(atom.id, 'choreRequired'));
      if (option) return option;
    }
    return build(intentFor('counting.cardinality.to5', 'warmup'));
  }

  function currentFocus(active: MissionDraft): MissionDraft {
    const intent = currentGroupTurn(active.intent, activeFocus(group, id, clock.nowUtcMs()),
      active.offeredOn, practiceToday(learner, clock.localDate()));
    return intent === active.intent ? active : { ...active, offeredOn: undefined, intent };
  }

  /** Old prompts are regenerated. If the activity definition has changed,
   * an invalid draft is recoverable without writing an outcome for it. */
  function resume(world: Adventure): Question | null {
    checkDate();
    const saved = current(world);
    if (!saved) return null;
    const active = currentFocus(saved);
    const source = active.source;
    if (source) {
      const reference = history.find(r => r.seq === source.seq);
      if (!reference || independentSource(reference)?.equivalenceKey !== source.equivalenceKey
        || reference.task.cueItemId !== active.intent.cueItemId || reference.task.familyId !== active.intent.familyId
        || reference.task.atomIds[0] !== active.intent.atomId || reference.task.worldId !== source.worldId
        || reference.task.mechanicId !== source.mechanicId) {
        // A stale reference cannot back a transfer claim. Keep their pieces.
        return restoreQuestion(world, { ...active, source: undefined });
      }
      return restoreQuestion(world, { ...active, source: referenceTo(reference) });
    }
    return restoreQuestion(world, active);
  }

  // All drafts are snapshots. A late autosave must never resurrect a
  // completed question. A failed write must not poison the next retry.
  let persisted = log;
  let tail = Promise.resolve();
  let committing = false;
  function update(world: Adventure, next: Region): Promise<void> {
    if (committing || saveStore.isReadOnly) return Promise.reject(new Error('Cannot save now'));
    const playDays = timer.collect(world, next.playDays);
    const snapshot = withRegion(log, world.id, playDays ? { ...next, playDays } : next);
    return queueSave(snapshot);
  }
  function queueSave(snapshot: JourneyLog): Promise<void> {
    log = snapshot;
    const write = tail.then(async () => {
      await saveStore.saveJourneys(snapshot);
      persisted = snapshot;
    });
    tail = write.catch(() => {
      // Back out a failed preference change without erasing newer work.
      if (log === snapshot) log = {
        ...log, favourite: persisted.favourite, workshop: persisted.workshop,
        railway: persisted.railway, village: persisted.village, valley: persisted.valley, practical: persisted.practical, attempts: persisted.attempts,
        activityCards: persisted.activityCards,
      };
    });
    return write;
  }
  function favourite(value: JourneyLog['favourite']) {
    if (committing || saveStore.isReadOnly) return Promise.reject(new Error('Cannot save now'));
    return queueSave({ ...log, favourite: value });
  }
  function visible(world?: Adventure) {
    const previous = timer.current();
    if (world === previous) return;
    if (previous && !committing) void update(previous, region(previous)).catch(() => {});
    timer.start(world);
  }
  function draft(world: Adventure, active: MissionDraft): Promise<void> {
    if (world.orderId) return update(world, { ...region(world),
      orders: { ...region(world).orders, [world.orderId]: active } });
    return update(world, { ...region(world), active,
      ...(active.source ? { lastProbeSeq: active.source.seq } : {}) });
  }
  function dismiss(world: Adventure, seq: number) {
    return update(world, { ...region(world), lastProbeSeq: seq });
  }
  function clear(world: Adventure) {
    return update(world, { ...region(world), active: undefined });
  }
  async function finish(world: Adventure, question: Question, result: ActivityResult,
    orderEffect?: Pick<JourneyLog, 'workshop' | 'railway'>): Promise<EvidenceRecord> {
    const { task, mission } = question;
    const active = current(world);
    if (saveStore.isReadOnly || committing || active?.missionId !== mission.id ||
      task.worldId !== world.id || task.seed !== active.seed || task.equivalenceKey !== active.equivalenceKey ||
      result.taskInstanceId !== task.instanceId) throw new Error('Inactive mission');
    committing = true;
    try {
      await tail;
      checkDate();
      const resolved = result.completionState === 'completed' && result.mathematicallyCorrect;
      const next = resolved ? completedRegion(region(world), mission.id) : { ...region(world), active: undefined };
      if (world.orderId) {
        const orders = { ...next.orders };
        delete orders[world.orderId];
        next.orders = orders;
        next.active = region(world).active;
      }
      if (resolved && world.advance) {
        next.network = world.advance({ progress: region(world), mission, relation: active.relation,
          values: active.variables, saved: active.pieces, physical: result.usedManipulative && !result.workedSolutionShown });
      }
      const playDays = timer.collect(world, next.playDays);
      const journeys = withRegion(log, world.id, playDays ? { ...next, playDays } : next);
      if (resolved && world.orderId && orderEffect) {
        if (world.id === 'robot-factory' && orderEffect.workshop) journeys.workshop = orderEffect.workshop;
        if (world.id === 'railway-island' && orderEffect.railway) journeys.railway = orderEffect.railway;
      }
      if (resolved && !world.orderId && world.id === 'robot-factory') {
        const part = parts.find(id => id === mission.id);
        const workshop = workshopState(log.workshop);
        if (part) journeys.workshop = { ...workshop, yard: collect(yardState(workshop.yard), part) };
      }
      const prefs = chooseAccessRoute(task.demands, profile.settings, {}, {
        nowUtcMs: clock.nowUtcMs(), declinedUntilUtc: {},
      });
      const turn = task.intent.selectionReasonCodes.includes('GROUP_FOCUS') ? currentFocus(active).intent : task.intent;
      const assessed = assessActivity({
        instance: task, result, intent: turn, scored: resolved && !result.workedSolutionShown,
        clock, session: { profileId: id, sessionId, seq, gameDay: day.dayNumber, dayPhase: 'adventure', appVersion, contentVersion },
        learner, learnerModel, diagnosis, scheduler, itemStates,
        adaptationReasonsActive: prefs.adaptationReasonsActive, adhocIntent: intentFor,
      });
      const { record, nextItem, intent, dx } = assessed;
      // Keep the original scheduler evidence authoritative for arithmetic.
      // A completed physical order can also inform its matching practical skill.
      const skill = active.relation === 'equal-groups' ? 'groups'
        : active.relation === 'equal-sharing' ? 'sharing'
        : active.relation === 'addition' || active.relation === 'subtraction' ? 'sums' : undefined;
      if (resolved && skill && world.orderId) {
        let state = currentSkill(skill);
        if (!isIndependentSuccess(record)) state = observe(state, result.repaired ? 'miss' : 'hint');
        journeys.practical = { ...log.practical, [skill]: observe(state, 'success') };
      }
      await saveStore.commitOutcome(record, nextItem, { learner: assessed.learner, journeys });
      persisted = log = journeys;
      seq += 1;
      history.push(record);
      if (history.length > cfg.recentRecords) history.shift();
      learner = assessed.learner;
      if (nextItem) itemStates.set(intent.cueItemId, nextItem);
      day = director.onActivityResolved(day, record);
      if (turn.selectionReasonCodes.includes('GROUP_FOCUS')) {
        focusRest = cfg.projectsBetweenFocus;
      } else if (turn.selectionReasonCodes.includes('FOCUSED_PRACTICE')) {
        practiceUsed.push(intent.atomId);
        focusRest = cfg.projectsBetweenFocus;
      } else focusRest = Math.max(0, focusRest - 1);
      if (assessed.delayedFollowUp) scheduler.requestFollowUp({ kind: 'delayedTransfer', atomId: intent.atomId });
      if (dx && resolved) {
        const atom = byId.get(intent.atomId);
        const tier = learnerModel.masteryTier(atom?.skillTags?.[0] ?? atom?.domain ?? 'general', learner);
        if (dx.probeRequest) scheduler.requestProbe(dx.probeRequest);
        for (const item of planner.plan(result, dx, tier, task).followUps) scheduler.requestFollowUp(item);
      }
      return record;
    } finally {
      committing = false;
    }
  }
  function saveWorkshop(workshop: Workshop) {
    if (committing || saveStore.isReadOnly) return Promise.reject(new Error('Cannot save now'));
    return queueSave({ ...log, workshop });
  }
  function saveRailway(railway: Railway) {
    if (committing || saveStore.isReadOnly) return Promise.reject(new Error('Cannot save now'));
    return queueSave({ ...log, railway });
  }
  function saveVillage(village: Village, skill?: Skill, result?: PracticeResult, check?: PracticalCheck) {
    if (committing || saveStore.isReadOnly) return Promise.reject(new Error('Cannot save now'));
    return queueSave({ ...log, village, ...practice(skill, result, check && {...check,place:'village'}) });
  }
  function currentSkill(skill: Skill) {
    return skillState(log.practical, skill, skillBaseline(skill, [...itemStates.values()]));
  }
  function practice(skill?: Skill, result?: PracticeResult, check?: PracticalCheck) {
    if (check) return commitPractical(log.attempts, log.practical, currentSkill, check, sessionId, clock.localDate());
    return { practical: skill && result ? { ...log.practical, [skill]: observe(currentSkill(skill), result) } : log.practical };
  }
  function saveProject(place: ProjectPlace, project: ProjectSave, skill?: Skill, result?: PracticeResult, check?: PracticalCheck) {
    if (committing || saveStore.isReadOnly) return Promise.reject(new Error('Cannot save now'));
    return queueSave({ ...log, ...practice(skill, result, check && {...check,place}), valley: { ...log.valley, [place]: project } });
  }
  function collectedActivities() {
    return cleanActivityCards(log.activityCards);
  }
  async function collectActivities(ids: readonly ActivityCardId[]) {
    const previous = collectedActivities();
    const cards = cleanActivityCards([...previous, ...ids]);
    if (cards.length === previous.length) return;
    if (committing || saveStore.isReadOnly) throw new Error('Cannot save now');
    await queueSave({ ...log, activityCards: cards });
  }
  return { collectedActivities, collectActivities, activityMilestones: () => activityMilestones(persisted, farm),
    project: (place: ProjectPlace) => projectOf(log.valley, place), challenge: (skill: Skill,context?:string) => projectChallenge(currentSkill(skill),context), saveProject,
    railway: () => railwayState(log.railway), saveRailway, village: () => villageState(log.village), saveVillage,
    group, saveWorkshop, workshop: () => workshopState(log.workshop), favourite, cover: () => log.favourite, recent: (): readonly EvidenceRecord[] => history, region, visible, create, resume, invitation, draft, dismiss, clear, finish, farm, flush: () => tail };
}

export type JourneySession = Awaited<ReturnType<typeof createJourneySession>>;
