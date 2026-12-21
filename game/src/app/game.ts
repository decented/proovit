/**
 * The game orchestrator — single-context wiring.
 *
 * Owns the running game: boot, lobby, the four-phase game-day loop, the
 * learning pipeline (scheduler → generator → minigame → diagnosis → feedback
 * → evidence → persistence), the world, HUD and overlays. Everything else is
 * a subsystem behind a port; this file is the only place they meet.
 */

import type {
  ActivityResult,
  AtomId,
  ChoreId,
  ChoreState,
  ConsequenceEvent,
  CurrencyDef,
  DayPhase,
  EvidenceRecord,
  GameDayState,
  HintEvent,
  ItemState,
  LearnerState,
  MasteryTier,
  Minor,
  Profile,
  ProfileId,
  ResumePoint,
  ScaffoldProfile,
  SessionMotivationState,
  StringKey,
  TaskInstance,
  TaskIntent,
  ValidatedTaskInstance,
  ValuePledge,
  WorldSave,
} from '@core/types';
import type { AccessibilityPreferences, DiagnosisResult, FeedbackPlan, PlaytimeSetting } from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import { realClock } from '@core/clock';
import { createRng, hash32 } from '@core/rng';
import { createCurriculumGraph } from '@core/curriculum/graph';
import { factOpen, isRetiredAtom } from '@core/curriculum/tableLadder';
import { migrateArrivals, noteCareMorning, welcomeArrivals, type ArrivalPlan } from '@core/economy/arrivals';
import { withFarmPieces } from '@core/farmPieces';
import { herdForcedAboveLevel } from '@core/generator/herdGuard';
import { arrivalQueue, companionCycle } from '@content/arrivals';
import { scaffoldProfileFor } from '@core/curriculum/stageEngine';
import { createScheduler, type SpacedScheduler } from '@core/scheduler/scheduler';
import { recallIntervalSeconds } from '@core/scheduler/stability';
import { assessActivity } from './assess';
import { workshopState } from '@core/session/factory';
import { createGarden } from './garden';
import { servedLunch } from './garden/lunch';
import { servedTable } from '@core/session/lunch';
import { createPicnic, picnicAction } from './picnic';
import { sanitiseRecentAnswers } from '@core/generator/answerVariety';
import { createEmptyLearnerState, createLearnerModel } from '@core/learner/learnerModel';
import { createDiagnosisEngine } from '@core/feedback/diagnosis';
import { createFeedbackPlanner } from '@core/feedback/planner';
import {
  addHomeChores,
  choresForResidents,
  createSessionDirector,
  createMotivationState,
  healDayState,
  noteClosureOffered,
  recordOptionalTask,
  setCleanliness,
  setResumePoint,
  updateMotivation,
} from '@core/session/director';
import { createEthicsGuard } from '@core/session/ethicsGuard';
import { penMood, petGate, withPenMoods } from '@core/session/penJobs';
import { defaultLintConfig, lintCatalogue } from '@core/session/stringLint';
import { initialOnboarding, looksEstablished, rehydrateOnboarding } from '@core/session/onboarding';
import {
  closePlaySession,
  emptyPlayAggregates,
  openPlaySession,
  trimPlayHistory,
} from '@core/session/playHistory';
import { expansionPurchaseRecord, recordPurchase, shopPurchaseRecord } from '@core/economy/purchaseLog';
import {
  createEveningClock,
  eveningLight,
  eveningPhase,
  eveningRecordFor,
  jobsAllDone,
  playtimeMinutes,
  type EveningClock,
  type EveningPhase,
} from '@core/session/evening';
import type { SessionContext } from '@core/evidence/assemble';
import { startGateVisit, latchGateVisit, visitTimeLeft } from '@core/economy/gateVisit';
import { createWallet, purchase } from '@core/economy/wallet';
import {
  visitorCountFor,
  expectedDailyTakingsMinor,
  husbandryScore,
  updateReputation,
} from '@core/economy/payments';
import {
  accrueForPlayedDay,
  isSettlementDue,
  normalisePledge,
  recordShopSpend,
  recordTakings,
} from '@core/economy/valueForValue';
import {
  applyEggCollection,
  goods, batchFor, packOne, sellBatch, type Goods,
  basketCount,
  basketValueMinor,
  eggPriceMinorFor,
  sellEggBox, EGG_BOXES, type EggBox,
} from '@core/economy/produce';
import { buildProduceSaleTask, type ProduceSaleTaskDeps } from '@core/economy/produceTask';
import {
  buildSettlement,
  completeSettlement,
  multReadyFor,
  settlementTierFor,
  surfaceStandingDiscrepancies,
} from '@core/economy/settlement';
import {
  applyStandingConsequence,
  createEconomyPort,
  dailyBagsNeeded,
  dueConsequences,
  enqueueConsequence,
  isSurplusVisible,
  planCareConsequence,
  planConsequence,
  takeConsequence,
} from '@core/economy/consequences';
import {
  applyFeedingCare,
  applyHabitatTrust,
  applyMuckingCare,
  applyPetTrust,
  applyWateringCare,
} from '@core/economy/care';
import { applyExpansionPurchase, expansionOfferState } from '@core/economy/expansion';
import { buildSettlementSlotTask } from '@core/economy/settlementTask';
import { buildPurchaseTask, purchaseAtom, purchasePrompts, type PurchaseQuestion } from '@core/economy/purchaseTask';
import { mintValidated } from '@core/generator/validator';
import { choosePracticeFact, isPracticeSet, nextPracticeFact, practiceFacts, type PracticeSet } from '@core/scheduler/tablePractice';
import { parseFactOperands, templateServesAtom } from '@core/generator/authoring';
import { collectedOrders, stockedStallNote, stallOrder } from '@content/eggStall';
import type { EggStallProject } from '@core/types';
import { activeFocus } from '@core/scheduler/groupFocus';
import { currentGroupTurn, learningDayFor, practiceToday } from '@core/scheduler/practiceDay';
import { pendingGroupFocus } from './adventures/state';
import { countryside, playableWorld } from '@content/worldAccess';
import { createKeeperProfile } from './shell/defaults';
import { placeLabel } from '@content/worldNames';
import { playtimeKey, readPracticeGroup, readPracticeRegister, writePracticeRegister } from './persistence/practiceRegister';
import { weekStart } from './shell/parent/weeklyNote';
import { matchesRequestedFact } from '@core/generator/deliveredFact';
import { DeterministicTaskGenerator } from '@core/generator/generator';

import { atoms, clusterOrder, multAtomId, probeAnchorAtomIds, tableSteps } from '@content/atoms';

/** Every authored times-table fact — the mult-readiness check (G-14) reads
 *  mastery over these before the settlement may present "n × amount". */
const multFactAtomIds: readonly string[] = atoms
  .filter((a) => a.id.startsWith('mult.fact.'))
  .map((a) => a.id);
import { templates } from '@content/templates';
import { misconceptionRules } from '@content/misconceptions';
import { animalRegistry, motherHenOf, starterSpecies } from '@content/animals';
import { choreInviteSlots } from '@content/habitats';
import { milestones } from '@content/milestones';
import { shopItems, outfitFromInventory } from '@content/shop';
import { decorationSlots as decorationSlotCoords } from '@world/layout';
import { wholesalerItems } from '@content/wholesaler';
import { currencies, getCurrency } from '@content/currencies';
import { catalogue, t } from '@content/strings/index';
import { onboardingBeats } from '@content/onboarding';
import { feel, learning } from '@tuning/index';

import { IdbSaveStore } from '@app/persistence/saveStore';
import { IdbEvidenceStore } from '@app/persistence/evidenceStore';
import {
  getMeta,
  tablePracticeKey,
  putMeta,
  getAiConfig,
  setAiConfig,
  getAiCapabilities,
  setAiCapabilities,
} from '@app/persistence/db';
import { PreferencesStore } from '@app/accessibility/prefs';
import { InputAdapter } from '@app/accessibility/inputAdapter';
import { chooseAccessRoute } from '@app/accessibility/accessRoute';
import { injectGlobalStyles } from '@app/accessibility/styles';
import { WebAudioCues } from '@app/audio/cues';
import { SpeechAudioPrompt } from '@app/audio/prompt';
import { isProgrammeId } from '@app/audio/programmes';
import {
  createRadioTuner,
  planMusic,
  readMusicForce,
  readRadioChoice,
  tunerAtPhase,
  tunerPick,
  type ScreenHolder,
} from '@app/audio/musicPlan';
import { createProviderStore } from '@app/ai/providerStore';
import { createHintVoice } from '@app/ai/hintVoice';
import { createTtsCache } from '@app/ai/ttsCache';
import { createAiAudioPrompt, type AiAudioPromptService } from '@app/ai/aiAudioPrompt';
import { createPinAdultGate } from '@app/shell/pinAdultGate';
import { registerServiceWorker } from '@app/pwa/swRegistration';
import { DeviceCheck } from '@app/deviceCheck';
import { canOfferInstall, captureInstallPrompt, offerInstall } from '@app/pwa/install';
import { onFullscreenChange, isFullscreen } from '@app/pwa/fullscreen';
import { createOnboardingRunner, type OnboardingRunnerApi } from '@app/onboardingRunner';

import type { LittleAcresWorld } from '@world/index';
import { GraphicsUnavailable } from '@world/graphicsUnavailable';
import { resolveQualityPolicy } from '@world/qualityPolicy';
import type { AnimalView, InteractableId } from '@world/contract';

import { injectUiStyles } from '@ui/overlays/styles';
import { createCaptionLayer } from '@ui/overlays/toast';
import {
  h as uiEl,
  button as uiButton,
  iconLabel as uiIconLabel,
  overlay as uiOverlay,
} from '@ui/overlays/dom';
import { createCoinTray } from '@ui/overlays/coinTray';
import { createHud, type HudApi } from '@ui/hud';
import { createEveningWash } from '@ui/eveningWash';
import { createCareBoard } from '@ui/overlays/careBoard';
import { createSettlementOverlay } from '@ui/overlays/settlement';
import { countUp, visitorTurn, withVisitorTurn } from '@core/session/shopChange';
import { createWholesalerOverlay } from '@ui/overlays/wholesaler';
import { createRobotProgram } from '@ui/overlays/robotProgram';
import { createPathSweep } from '@ui/overlays/pathSweep';
import { createVisitorTurns } from '@ui/overlays/visitorTurns';
import { createPetting } from '@ui/overlays/petting';
import { buildStarterHutch, isPlayerNamed, nameAnimal, namingCareDays, recordCareDay } from '@core/economy/animalGrowth';
import { holdingBenches, landmarks, planFarm, siteChoices, starterLayout, insideHabitat, pathObstacles, type FarmPlan, type HeldSpecies } from '@world/layout';
import { nextMorningNumber } from '@app/farmDay';
import { carryLitter, dropped, dropScrap, pickUpScrap, offerScrap, type ScrapId, readyForVisitors, sweepScraps, unswept } from '@core/session/paths';
import { carryValueBox, dayDate, decideDayOnLoad, valueBoxMinor } from '@core/session/calendarDay';
import { createPacking } from '@ui/overlays/packing';
import { createHomePlan } from '@ui/overlays/homePlan';
import { groundChanged } from '@ui/overlays/farmEdits';
import { createAnimalHomes } from '@ui/overlays/animalHomes';
import { createPauseMenu } from '@ui/overlays/pauseMenu';
import { createDayComplete } from '@ui/overlays/dayComplete';
import { createGoodnight } from '@ui/overlays/goodnight';
import { createRadio, type RadioApi } from '@ui/overlays/radio';
import { createPaymentAnswer } from '@ui/overlays/coinAnswer';
import { createGateWelcome } from '@ui/overlays/gateWelcome';
import { createFarmStall } from '@ui/overlays/farmStall';
import { createGuideBubble } from '@ui/overlays/guideBubble';
import type { FarmMuckAccess, MinigameHandle, MinigameHost } from '@ui/minigames/contract';

import {
  createLobby,
  createSettings,
  createWardrobe,
  createParentArea,
  createAiSettings,
} from '@app/shell/index';
import type { PrefsStore, ShellMetaStore } from '@app/shell/ports';
import { displayCurrencyDef, makeMoneyFormatter } from '@app/shell/displayMoney';
import { openGate, paintFirst, type GateOpeningApi } from '@app/shell/frontDoor';

const APP_VERSION = '0.1.0';

/** The pen a species lives in, for the pen's jobs and moods (N-52, N-53). */
function habitatOfSpecies(speciesId: string): string | undefined {
  return animalRegistry.find((def) => def.speciesId === speciesId)?.habitat;
}
const SESSION_MINUTES =
  feel.dayPhases.morningTargetMinutes +
  feel.dayPhases.gatesOpenTargetMinutes +
  feel.dayPhases.settlementTargetMinutes +
  feel.dayPhases.spendSaveTargetMinutes;
const CONTENT_VERSION = 'content-3';
/** Who arrives next and how long each waits (progression slice 1). */
const ARRIVALS: ArrivalPlan = { queue: arrivalQueue, companions: companionCycle };

/**
 * The line that greets a morning's arrivals. A species may say it its own way
 * ("Ten chicks have come to the brooder"); the chicks' line names the mother
 * hen, so when there is no hen it falls back to the one without her.
 */
export function arrivalLineKey(
  species: string, hadSpeciesBefore: boolean, newcomerCount: number, hasMother: boolean,
): StringKey {
  if (hadSpeciesBefore) return 'growth.companion';
  const own = hasMother ? `growth.arrived.${species}` : `growth.arrived.${species}.noMother`;
  if (catalogue[own]) return own as StringKey;
  return newcomerCount === 1 ? 'growth.arrivedOne' : 'growth.arrived';
}

// ---------------------------------------------------------------------------
// Starter world
// ---------------------------------------------------------------------------

/**
 * A new farm (progression slice 1): two pens, the goat and the hen, one
 * animal each. Everyone else arrives through mornings of care, counted from
 * the first morning; there is no planned hutch (that was the older farms'
 * first project, and theirs still goes ahead).
 */
export function newWorldSave(profileId: ProfileId): WorldSave {
  const animals = animalRegistry
    .filter((d) => starterSpecies.includes(d.speciesId))
    .flatMap((def) =>
      def.defaultNames.slice(0, 1).map((name, i) => ({
        animalId: `${def.speciesId}-${i}`,
        speciesId: def.speciesId,
        name,
        trust: 0.4,
        mood: 'content',
        fedToday: false,
        wateredToday: false,
      })),
    );
  return {
    schemaVersion: 1,
    farmLayout: starterLayout(),
    arrivals: { lastArrivalAfterVisits: 0 },
    careMornings: { count: 0, lastDate: null },
    profileId,
    dayState: null as unknown as GameDayState, // set on first startDay
    wallet: createWallet('GBP'),
    inventory: {
      supplies: { 'feed-bag-goat': 2, 'feed-bag-rabbit': 2, 'grain-bag': 2, 'bedding-bale': 2 },
      owned: [],
      placedDecorations: {},
      equippedCostume: null,
      pendingDeliveries: [],
    },
    animals,
    habitatCleanliness: { 'goat-pen': 0.55, 'chicken-coop': 0.55 },
    reputationStars: 2,
    reputationRolling: 0.35,
    unlockedSpecies: [...starterSpecies],
    valueTalkSeen: false,
    onboarding: initialOnboarding(),
    totalsHistory: [],
    lastPlayedUtc: 0,
  };
}

/**
 * Close the open play session and keep the history a bounded window (G-12):
 * trimmed sessions bank their totals into `playAggregates` first, so the
 * grown-ups' figures (days on the farm, minutes this week) never change.
 */
function closeAndTrimPlayHistory(save: WorldSave, nowUtc: number): WorldSave {
  const closed = closePlaySession(save.playHistory ?? [], nowUtc, feel.parentDetail.sessionCapMs);
  const trimmed = trimPlayHistory(
    closed,
    save.playAggregates ?? emptyPlayAggregates(),
    nowUtc,
    feel.parentDetail.playHistoryKeepDays,
    feel.parentDetail.playHistoryKeepMax,
  );
  return { ...save, playHistory: trimmed.history, playAggregates: trimmed.aggregates };
}

/**
 * Additive-field migration for the free-placement and outfit-slot era: a
 * save written before them gets its slot decorations moved to their slots'
 * real coordinates (now movable), and its single costume moved into its
 * wardrobe slot. Pure and idempotent; runs on every load.
 */
export function migrateInventory(save: WorldSave): WorldSave {
  const inv = save.inventory;
  let next = inv;
  if (!inv.placedItems && Object.keys(inv.placedDecorations).length > 0) {
    const placed = Object.entries(inv.placedDecorations)
      .map(([itemId, slotId]) => {
        const pos = decorationSlotCoords[slotId];
        return pos ? { instanceId: `slot-${itemId}`, itemId, x: pos.x, z: pos.z, rot: 0 } : null;
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);
    next = { ...next, placedItems: placed, placedDecorations: {} };
  }
  if (!inv.equippedOutfit) {
    next = { ...next, equippedOutfit: outfitFromInventory(inv) };
  }
  return next === inv ? save : { ...save, inventory: next };
}

/**
 * Which minigames belong to a chore — DERIVED from the templates written for
 * it, never hand-listed.
 *
 * `runChore` throws away the scheduler's chosen atom whenever the task it
 * generates is not one of these, and falls back to the chore's own atom. The
 * list used to be maintained by hand and had drifted a long way behind the
 * content: water allowed only `fill-to-capacity` while eleven water templates
 * had been authored across five different minigames. Measured on the shipped
 * registry, that discarded the scheduler's choice 50% of the time in feeding
 * and around 85% in the other three — so spaced repetition, which is the
 * whole second pillar, barely reached the main loop at all.
 *
 * The scenario tag is what makes a chore the chore ("collecting eggs must be
 * about arranging eggs"); it is already checked, and every template here
 * carries it. So the templates are the only honest source for this list, and
 * a new on-theme template now becomes reachable the moment it is written.
 */
export function choreMinigames(choreId: ChoreId): readonly string[] {
  return [
    ...new Set(
      templates
        .filter(
          (t) =>
            t.status === 'live' &&
            t.scenarioTags.includes(choreId) &&
            // Embedded minigames run inside their own flow (the value box, the
            // till, the wholesaler's order form) and rankCandidates keeps them
            // off the scheduler's ordinary pool. A template can carry a chore
            // tag as well — `wholesale-jugs` is tagged water — so the same
            // exclusion has to be made here, or a chore would advertise a
            // minigame it can never actually be handed.
            !EMBEDDED_MINIGAMES.includes(String(t.minigameId)),
        )
        .map((t) => String(t.minigameId)),
    ),
  ];
}

/**
 * The minigame check alone is not enough (found live, 6 Aug 2026): a due
 * MONEY atom's coin-tray task also mounts 'numeric', which every care chore
 * legitimately owns — so it slid into a water chore wearing the right game
 * and the wrong story. The chore owns the TEMPLATE, not just the minigame:
 * its scenarioTags must carry the chore. Money atoms stay due and are
 * served where money lives — the till, the shop, the wholesaler (N-14's
 * scoped pull exists exactly for them).
 */
/**
 * N-63: can anything the child can do today pose this atom? True when a live
 * template carries one of the day's chores, or the shop or the till (open
 * every day), and serves the atom. New-item selection passes over an atom
 * nothing can pose: it would hold a new-item place and never arrive. Money
 * atoms are posed at the shop and the till; the shop's moment draws them
 * from the same plan (G-14), so the money ladder steps on there.
 */
export const DAILY_ACTIVITIES: readonly string[] = ['shop', 'purchase', 'settlement'];
const placeCanPoseCache = new Map<string, boolean>();
let poseProbe: DeterministicTaskGenerator | null = null;
/**
 * The real trial behind `choreCanPose`: for one atom and one place (a chore,
 * the shop or the till), does a template of that place come back with a valid
 * instance of the fact asked for? Computed lazily, once per atom and place.
 * The world is a generous one (every species, one animal each) so the answer
 * is "can this place ever pose it", not "is today's farm big enough".
 */
export function placeCanPose(atomId: AtomId, place: string): boolean {
  const key = `${atomId}|${place}`;
  let hit = placeCanPoseCache.get(key);
  if (hit === undefined) {
    poseProbe ??= new DeterministicTaskGenerator(
      {
        templates,
        animals: animalRegistry,
        currencies: Object.fromEntries(currencies.map((c) => [c.code, c])),
        wholesaler: wholesalerItems,
        resolveString: (k: string): string => catalogue[k]?.text ?? k,
      },
      'can-pose',
    );
    const isChore = !DAILY_ACTIVITIES.includes(place);
    hit = poseProbe.canPose(
      atomId,
      (t) => t.scenarioTags.includes(place)
        // A chore never hands out an embedded flow's template (choreMinigames).
        && !(isChore && EMBEDDED_MINIGAMES.includes(String(t.minigameId))),
      {
        animals: animalRegistry.map((a) => ({ speciesId: a.speciesId, name: a.defaultNames[0] ?? a.speciesId })),
        unlockedSpecies: animalRegistry.map((a) => a.speciesId),
        supplies: {},
        currencyCode: currencies[0]?.code ?? 'GBP',
        locationId: null,
      },
    );
    placeCanPoseCache.set(key, hit);
  }
  return hit;
}
export function choreCanPose(atomId: AtomId, choreIds: readonly ChoreId[]): boolean {
  if (isRetiredAtom(atomId)) return false; // the unit facts: no job ever poses one (N-60)
  return [...choreIds, ...DAILY_ACTIVITIES].some((place) => placeCanPose(atomId, place));
}

/**
 * N-82: the currency a task's answer is typed in, or none for a plain
 * number. An amount asked under a prompt that shows £ is typed in pounds,
 * as at the shop and the till; a number of coins, or pence under a prompt
 * that shows only pence ("How many pence?"), stays a plain number. The
 * evidence keeps minor units either way.
 */
export function moneyAnswerCurrency(instance: TaskInstance, currency: CurrencyDef): CurrencyDef | undefined {
  // The visitor tray also needs the wallet's actual coins in whole-unit
  // currencies, even when there is no decimal input to request.
  return instance.answerInCurrency || instance.templateId === 'derive-count-up' ? currency : undefined;
}

/** A fixed basket sets the question. A review is taken only if it is answered. */
export function prepareProduceSale(
  deps: Omit<ProduceSaleTaskDeps, 'intent'>,
  preview: (atom: AtomId) => TaskIntent,
  takeReview: (match: (atom: AtomId) => boolean, fallback: AtomId) => TaskIntent,
) {
  const fact = multAtomId(deps.quantity, deps.priceMinor);
  const atom = !isRetiredAtom(fact) && atoms.some(a => a.id === fact)
    ? fact : 'mult.concept.repeated-addition';
  const intent = preview(atom);
  const task = buildProduceSaleTask({ ...deps, intent });
  if (!task) return null;
  let claimed: TaskIntent | undefined;
  return {
    task,
    complete: () => claimed ??= takeReview(id => id === atom, atom),
  };
}

/** Every care chore, for a plan built before the day's chores are known. */
export const ALL_CHORES: readonly ChoreId[] = ['feeding', 'water', 'mucking-out', 'egg-collection'];

export function choreOwnsTemplate(templateId: string, choreId: ChoreId): boolean {
  const t = templates.find((x) => x.templateId === templateId);
  return t !== undefined && t.scenarioTags.includes(choreId);
}

/** What the spare-job rule needs to know about the child and the day. */
export interface SpareJobContext {
  /** Placement is over (`learner.discoveryComplete`). */
  readonly placed: boolean;
  /** The child's item states, keyed by cue item id. */
  readonly items: ReadonlyMap<string, ItemState>;
  readonly nowMs: number;
  /** Bonds already practised today (`day.tableFacts`), passed over first. */
  readonly usedToday?: readonly string[];
  /** The answer memory (`learner.recentAnswers`, N-57), oldest first. */
  readonly recentAnswers?: readonly number[];
}

/**
 * A spare bond to 10: the pair rested longest (N-61), so first mornings stay
 * within ten and the answer moves. A pair holding the answer the child has
 * just met is passed over while another is free (N-57): a bond's numbers
 * are fixed, so the generator's answer memory cannot move them once the
 * pair is chosen.
 */
export function spareBondFact(ctx: SpareJobContext): AtomId {
  const used = ctx.usedToday ?? [];
  const last = sanitiseRecentAnswers(ctx.recentAnswers).slice(-1)[0];
  const clash = last === undefined ? [] : practiceFacts('bonds-10')
    .filter((id) => { const f = parseFactOperands(id); return f !== null && (f.a === last || f.b === last); });
  return choosePracticeFact('bonds-10', ctx.items, ctx.nowMs, [...used, ...clash])
    ?? choosePracticeFact('bonds-10', ctx.items, ctx.nowMs, used)
    ?? choosePracticeFact('bonds-10', ctx.items, ctx.nowMs)
    ?? 'bonds.to10.5plus5';
}

/**
 * The chore's spare job: used when nothing is scheduled for it, when the
 * scheduled task belongs to another chore, or when it has no story here.
 * One rule (N-57 and N-61 together): a water job's spare is always a bond to
 * 10, and while a new keeper is still being placed every chore's spare is
 * one too (every chore has a bonds-to-10 story). After placement the other
 * chores fall back to their own concept, whose template picks the numbers.
 * Never the single fact 5 + 5 every time: that made 5 the answer morning
 * after morning.
 */
export function fallbackAtomFor(choreId: ChoreId, ctx: SpareJobContext): AtomId {
  return choreId === 'water' || !ctx.placed ? spareBondFact(ctx) : choreConceptAtom(choreId);
}

/**
 * The chore's own concept, whose template picks the numbers: the spare job
 * after placement, and the last resort when a spare bond cannot be set in
 * this chore (a launch never retries the atom that has just failed).
 */
export function choreConceptAtom(choreId: ChoreId): AtomId {
  switch (choreId) {
    case 'feeding':
      return 'div.concept.sharing';
    case 'water':
      return 'bonds.partwhole';
    case 'mucking-out':
      return 'div.concept.grouping';
    case 'egg-collection':
      return 'mult.concept.array';
    case 'headcount':
      return 'bonds.partwhole';
  }
}

/**
 * The spare job at a pen with jobs of its own (the brooder): always a bond to
 * 10, for the ten chicks and the ten-hole feeder; never another pen's concept.
 */
export function placeSpareAtom(habitat: string | undefined, choreId: ChoreId, ctx: SpareJobContext): AtomId {
  return habitat !== undefined && placeHasOwnJobs(habitat) ? spareBondFact(ctx) : fallbackAtomFor(choreId, ctx);
}

/** Its last resort, when even the spare bond cannot be set there. */
export function placeConceptAtom(habitat: string | undefined, choreId: ChoreId): AtomId {
  return habitat !== undefined && placeHasOwnJobs(habitat) ? 'bonds.partwhole' : choreConceptAtom(choreId);
}

/** A place whose jobs come only from its own templates (`onlyAt`). */
export function placeHasOwnJobs(habitat: string): boolean {
  return templates.some((t) => t.status === 'live' && t.onlyAt?.includes(habitat));
}

/** Minigames that only ever run inside their own flow, never from a chore. */
const EMBEDDED_MINIGAMES = ['settlement', 'purchase', 'wholesaler'];

const CHORE_TARGET: Record<ChoreId, { interactable: InteractableId; minigamePref: readonly string[] }> = {
  feeding: { interactable: 'habitat:goat-pen', minigamePref: choreMinigames('feeding') },
  water: { interactable: 'habitat:rabbit-run', minigamePref: choreMinigames('water') },
  'mucking-out': { interactable: 'habitat:goat-pen', minigamePref: choreMinigames('mucking-out') },
  'egg-collection': {
    interactable: 'habitat:chicken-coop',
    minigamePref: choreMinigames('egg-collection'),
  },
  headcount: { interactable: 'habitat:brooder', minigamePref: choreMinigames('headcount') },
};

/** Which room a chore steps into. Same world, different place. */
function choreRoomStyle(choreId: ChoreId | undefined): 'barn' | 'coop' | 'pen' {
  switch (choreId) {
    case 'feeding':
      return 'pen';
    case 'egg-collection':
    case 'headcount':
      return 'coop';
    default:
      return 'barn';
  }
}

const CHORE_OUTCOME: Record<ChoreId, 'fed' | 'watered' | 'cleaned' | 'eggs' | 'counted'> = {
  feeding: 'fed',
  water: 'watered',
  'mucking-out': 'cleaned',
  'egg-collection': 'eggs',
  headcount: 'counted',
};

// ---------------------------------------------------------------------------
// `playBlob` — the AI audio prompt's playback dependency
// ---------------------------------------------------------------------------

/**
 * Plays synthesised speech clips over object URLs (HTMLAudioElement), and
 * gives `createAiAudioPrompt`'s `cancel()` a real handle to stop mid-clip
 * playback (decisions.md B-2 flagged this as the one piece `cancel()`
 * couldn't reach without a `stopBlob` extension to the contract). A newly
 * started clip pre-empts whatever this player still had playing — the same
 * "one voice at a time" behaviour `SpeechAudioPrompt.speak()` gets for free
 * from its own `this.cancel()` call — and resolves the PREVIOUS clip's
 * pending promise rather than leaving it hanging, since pre-emption can
 * happen mid-await when two fire-and-forget speech paths overlap (e.g. a
 * due-consequence caption alongside a feedback plan's own speech).
 */
function createBlobPlayer(): { playBlob: (blob: Blob, key: string) => Promise<void>; stopBlob: () => void } {
  let stopCurrent: (() => void) | null = null;

  function playBlob(blob: Blob): Promise<void> {
    stopCurrent?.();
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const el = new Audio(url);
      let done = false;
      const stop = (): void => {
        el.pause();
        finish();
      };
      const finish = (): void => {
        if (done) return;
        done = true;
        if (stopCurrent === stop) stopCurrent = null;
        URL.revokeObjectURL(url);
        resolve();
      };
      stopCurrent = stop;
      el.onended = finish;
      // A playback failure must never hang the caller's `await speak(...)`.
      el.onerror = finish;
      void el.play().catch(finish);
    });
  }

  function stopBlob(): void {
    stopCurrent?.();
  }

  return { playBlob, stopBlob };
}

// ---------------------------------------------------------------------------
// Orchestrator
// ---------------------------------------------------------------------------

export async function startGame(root: HTMLElement): Promise<void> {
  injectGlobalStyles();
  injectUiStyles();
  void registerServiceWorker();
  const deviceCheck = new DeviceCheck();
  captureInstallPrompt();

  const clock = realClock();
  const saveStore = await IdbSaveStore.open();
  const evidenceStore = new IdbEvidenceStore(saveStore.database, {
    isReadOnly: () => saveStore.isReadOnly,
  });

  // Last-resort telemetry: any rejection that escapes the guarded
  // continuations still lands in the defect ring instead of vanishing.
  // (Not from read-only tabs — the defect ring is a meta write, and the
  // write invariant is that later tabs never write anything.)
  if (typeof window !== 'undefined') {
    window.addEventListener('unhandledrejection', (ev) => {
      if (saveStore.isReadOnly) return;
      const reason = ev.reason;
      const detail = reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason);
      void evidenceStore.logDefect('unhandledrejection', detail);
    });
  }

  // Dev safety net: the string lint runs at boot in dev builds only.
  if (import.meta.env.DEV) {
    const issues = lintCatalogue(catalogue);
    if (issues.length) console.warn('[string-lint]', issues);
  }

  // Meta writes go through the same read-only guard as the save store: a
  // watch-only tab must not be able to change the parent PIN or the display
  // currency either (multi-tab invariant — later tabs never write).
  const meta: ShellMetaStore = {
    getParentPinHash: () => getMeta<string>(saveStore.database, 'parentPinHash'),
    setParentPinHash: (h) =>
      saveStore.isReadOnly ? Promise.resolve() : putMeta(saveStore.database, 'parentPinHash', h),
    getDisplayCurrency: () => getMeta<string>(saveStore.database, 'displayCurrency'),
    setDisplayCurrency: (c) =>
      saveStore.isReadOnly ? Promise.resolve() : putMeta(saveStore.database, 'displayCurrency', c),
    getValuePledge: () => getMeta<unknown>(saveStore.database, 'valuePledge'),
    setValuePledge: (p) =>
      saveStore.isReadOnly ? Promise.resolve() : putMeta(saveStore.database, 'valuePledge', p),
    getLearnedQualityTier: async () =>
      (await getMeta<string>(saveStore.database, 'learnedQualityTier')) === 'low' ? 'low' : null,
    setLearnedQualityTier: (tier) =>
      saveStore.isReadOnly
        ? Promise.resolve()
        : putMeta(saveStore.database, 'learnedQualityTier', tier),
    getAiConfig: () => getAiConfig(saveStore.database),
    setAiConfig: (config) =>
      saveStore.isReadOnly ? Promise.resolve() : setAiConfig(saveStore.database, config),
    getAiCapabilities: () => getAiCapabilities(saveStore.database),
    setAiCapabilities: (caps) =>
      saveStore.isReadOnly ? Promise.resolve() : setAiCapabilities(saveStore.database, caps),
  };

  // --- household-wide AI wiring (BYOK) ----------------------
  // Loaded once at boot and shared for the app's lifetime — unlike the rest
  // of a play session, the parent area (and the AI settings screen it opens)
  // is reachable straight from the lobby with no game session open, so these
  // cannot be constructed fresh inside `openSession` the way the hint-voice wiring
  // first did. A single shared, already-loaded `providerStore` also means a
  // key saved in the AI settings screen is visible to the very next
  // `openSession()` with no reload race: its in-memory `config`/`caps` are
  // simply already current, since every writer (`set`/`setCapabilities`/
  // `clear`) mutates the one instance every reader shares.
  const lobbyAudio = new SpeechAudioPrompt({
    prefs: () => new PreferencesStore().get(),
  });
  const providerStore = createProviderStore(meta);
  await providerStore.load();
  const ttsCache = createTtsCache(saveStore.database);
  const blobPlayer = createBlobPlayer();
  // `AdultGate` interface, never the PIN pad directly (spec §6.1) — the AI
  // settings screen (and its entry point in the parent area) depend only on
  // this, so a future verified-adult credential drops in without touching either.
  const pinAdultGate = createPinAdultGate({
    meta,
    audio: lobbyAudio,
    mount: (el) => root.appendChild(el),
  });

  // The household's value-for-value note. Held live here (one copy, one
  // truth) and written back through meta on every change; a corrupt or
  // absent record normalises to "nothing set" rather than breaking boot.
  const storedPledge = await meta.getValuePledge();
  let pledge: ValuePledge = normalisePledge(
    storedPledge,
    clock.nowUtcMs(),
    (await meta.getDisplayCurrency()) ?? 'GBP',
  );
  function writePledge(next: ValuePledge): void {
    pledge = next;
    void meta.setValuePledge(next);
  }
  // First launch: persist the fresh note so the period is anchored from now,
  // not from whenever the grown-ups' area first happens to be opened.
  if (!storedPledge) writePledge(pledge);

  // `currency` is the parent-chosen DISPLAY currency; the wallet itself is
  // GBP minor for ever. Every display formats through convertForDisplay
  // (shell/displayMoney) — raw pence are never fed to a foreign formatter.
  let currency: CurrencyDef = getCurrency((await meta.getDisplayCurrency()) ?? 'GBP');
  const formatMoney = (minor: Minor) => makeMoneyFormatter(currency)(minor);

  // --- screens -------------------------------------------------------------
  root.textContent = '';
  root.className = 'app-root';
  const screen = document.createElement('div');
  screen.className = 'screen-host';
  root.appendChild(screen);

  // --- multi-tab read-only notice ------------------------------------------
  // The farm is open in another window: this tab is watch-only. The notice
  // stays up for as long as the flag holds, and openSession refuses to start
  // a game-day here — so no play can ever happen whose writes would be
  // silently discarded (saveStore skips all writes in read-only tabs).
  const readOnlyNotice = document.createElement('div');
  readOnlyNotice.className = 'la-readonly-notice la-ui';
  readOnlyNotice.setAttribute('role', 'status');
  readOnlyNotice.textContent = t('app.tabs.readOnly');
  Object.assign(readOnlyNotice.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    right: '0',
    zIndex: '999',
    padding: '10px 16px',
    textAlign: 'center',
    background: '#fdf6e3',
    color: '#4a3f2a',
    borderBottom: '1px solid #e0d5b8',
    fontSize: '1rem',
  } satisfies Partial<CSSStyleDeclaration>);
  readOnlyNotice.hidden = !saveStore.isReadOnly;
  root.appendChild(readOnlyNotice);

  // Removing the DOM alone leaves document listeners and preview resources
  // attached to the preceding keeper's settings or picker.
  let disposeScreen: (() => void) | undefined;
  function show(el: HTMLElement, dispose?: () => void): void {
    disposeScreen?.();
    disposeScreen = dispose;
    screen.replaceChildren(el);
  }

  // --- per-profile session -------------------------------------------------
  // Exactly one session may be open (or opening) at a time: a double-tapped
  // Play must never boot two worlds against the same profile.
  let sessionOpen = false;

  async function openSession(profile: Profile, destination?: 'egg-stall', opening?: GateOpeningApi): Promise<void> {
    // Watch-only tab: never start a session whose every write would be
    // silently discarded. The read-only notice explains; if the writer tab
    // closes, the guard promotes this tab and the lobby unlocks.
    if (saveStore.isReadOnly) return;
    if (sessionOpen) return;
    sessionOpen = true;
    // These entry points share the farm models. Load them together
    // behind the gate card, before creating any session resources.
    const [{ createWorld }, { pettingPortrait }, { minigameRegistry }, { createShopOverlay }, { createFarmEditor }] = await Promise.all([
      import('@world/index'),
      import('@world/pettingPortrait'),
      import('@ui/minigames/index'),
      import('@ui/overlays/shop'),
      import('@ui/overlays/farmEditor'),
    ]);
    const prefsStore = new PreferencesStore(profile.settings, async (prefs) => {
      await saveStore.putProfile({ ...profile, settings: prefs });
    });
    prefsStore.attachRoot(document.documentElement);
    const prefsPort: PrefsStore = prefsStore;

    // ---- Control Mode (accessibility D12) ----
    // The Control Mode setting is CONSUMED here, not just stored:
    //  - 'auto'          → resolved live from the most recent pointer type
    //                      (touch → touch) or keyboard use (→ keyboardMouse);
    //  - 'touch'         → touch affordances: the virtual joystick is ON by
    //                      default (tap-to-walk always stays available);
    //  - 'keyboardMouse' → the joystick stays hidden unless the explicit
    //                      joystick setting turns it on, and chooseAccessRoute
    //                      routes minigame input to the keyboard mode
    //                      (recorded in evidence adaptation data).
    const inputAdapter = new InputAdapter();
    inputAdapter.setPreference(prefsStore.get().inputMode);
    prefsStore.subscribe((p) => inputAdapter.setPreference(p.inputMode));
    const notePointer = (ev: PointerEvent) => inputAdapter.notePointerType(ev.pointerType);
    const noteKeyboard = () => inputAdapter.noteKeyboardUse();

    const cues = new WebAudioCues();
    cues.setPreferences(prefsStore.get());
    // What the music plays is worked out in one place (audio/musicPlan.ts,
    // N-84) from what holds the screen, the jobs, the radio and the evening.
    // A chore or maths game whose shell shows the music switch holds 'task'
    // and gets the chore mood. Anything else that holds the screen (an
    // overlay, a placement, a game with no switch) fades it to silence,
    // because the music cannot be switched off there (N-37). The Farm menu,
    // Settings and the radio carry their own switch, so they keep whatever
    // the farm is playing. Each holder has its own reason, so nested or
    // overlapping holders cannot leave it stuck.
    const musicHolders = new Set<string>();
    const duckMusic = (reason: string, on: boolean): void => {
      if (on) musicHolders.add(reason);
      else musicHolders.delete(reason);
      syncMusic();
    };
    // Dev builds only, folded away in production: `?music=<farm|chore|dance|
    // chill|hoedown|bedtime>` plays one programme for auditioning, and
    // `?radio=1` puts the radio out without doing the jobs.
    const musicForce = import.meta.env.DEV ? readMusicForce(location.search, isProgrammeId) : null;
    const radioDevFlag = import.meta.env.DEV && new URLSearchParams(location.search).get('radio') === '1';
    // The station is the child's (on the profile); Bedtime at sunset is not saved.
    let radioTuner = createRadioTuner(readRadioChoice(profile.radioStation));
    let radioPanel: RadioApi | null = null;
    // Kept here rather than read from the day, which is not set up yet when
    // the first holder can arrive.
    let musicJobsDone = false;
    let musicPhase: EveningPhase = 'day';
    const radioShown = (): boolean => musicJobsDone || radioDevFlag;
    function syncMusic(): void {
      const holder: ScreenHolder = [...musicHolders].some((r) => r !== 'task')
        ? 'silent'
        : musicHolders.has('task') ? 'task' : 'farm';
      const plan = planMusic({ radioShown: radioShown(), radio: radioTuner.live, phase: musicPhase, holder, force: musicForce });
      cues.setMusicProgramme(plan.programme);
      cues.setMusicDucked(plan.silenced);
    }
    // Spoken prompts (the device voice and the better voice) dip the music
    // until the last one finishes.
    let speechHolds = 0;
    const holdSpeech = (on: boolean): void => {
      speechHolds = Math.max(0, speechHolds + (on ? 1 : -1));
      cues.setSpeaking(speechHolds > 0);
    };
    // Music and sounds switches. Each press flips one optional preference
    // (the volume sliders are never touched, so a switch-off keeps the level).
    const soundButtons = () => ({
      musicMuted: prefsStore.get().musicMuted ?? false,
      effectsMuted: prefsStore.get().effectsMuted ?? false,
      onToggleMusic: () => prefsStore.set({ musicMuted: !(prefsStore.get().musicMuted ?? false) }),
      onToggleEffects: () => prefsStore.set({ effectsMuted: !(prefsStore.get().effectsMuted ?? false) }),
    });
    // The session's spoken-instruction service, decorated with the "better
    // voice" BYOK capability: unchanged `AudioPromptService`
    // interface, so every existing call site below (chores, minigames, the
    // tour, feedback delivery) speaks through it with no changes of its
    // own — it just falls back to the OS voice whenever no key is
    // configured or the capability is off (decisions.md B-1/B-2).
    const rawAudio = new SpeechAudioPrompt({
      prefs: () => prefsStore.get(),
      onUnavailable: () => captions.captionText(t('caption.voice.unavailable')),
      onSpeaking: holdSpeech,
    });
    const audio: AiAudioPromptService = createAiAudioPrompt({
      fallback: rawAudio,
      provider: providerStore,
      cache: ttsCache,
      playBlob: (blob, key) => {
        holdSpeech(true);
        return blobPlayer.playBlob(blob, key).finally(() => holdSpeech(false));
      },
      stopBlob: blobPlayer.stopBlob,
      prefs: () => prefsStore.get(),
    });
    prefsStore.subscribe((p) => cues.setPreferences(p));

    const captions = createCaptionLayer();
    captions.setCaptionsEnabled(prefsStore.get().captions);
    prefsStore.subscribe((p) => captions.setCaptionsEnabled(p.captions));

    const cue = {
      correct() {
        cues.correct();
        captions.caption('caption.cue.correct');
      },
      gentleRetry() {
        cues.gentleRetry();
        captions.caption('caption.cue.gentleRetry');
      },
      purchase() {
        cues.purchase();
        captions.caption('caption.cue.purchase');
      },
      gate() {
        cues.ui();
        captions.caption('caption.cue.gate');
      },
      animal(patch: string) {
        cues.animal(patch);
        // Each hop already has a visible landing and count on the track.
        // Repeating caption chips here would cover those numbers.
        if (patch === 'mg.hop') return;
        if (patch === 'coin-drop') {
          captions.caption('caption.cue.coinDrop');
        } else if (patch.startsWith('stage.')) {
          // The chore stage emits through the same world hook ('stage.lever',
          // 'stage.place'…). Sent down the animal path these produced no key at
          // all and the raw ⟦caption.cue.animal.stage.lever⟧ token was printed
          // over the room.
          captions.caption(`caption.cue.${patch}`);
        } else {
          captions.caption(`caption.cue.animal.${patch.split('-')[0]}`);
        }
      },
      ui() {
        cues.ui();
      },
    };

    // ---- state ----
    // Older farms keep every animal, name, coin and decoration; arrivals
    // count from today on the first load after the progression update.
    const journeys = await saveStore.loadJourneys(profile.profileId);
    const workshop = workshopState(journeys?.workshop);
    const carrier = workshop.farm?.tank === true;
    let save = migrateArrivals(migrateInventory(
      (await saveStore.loadWorld(profile.profileId)) ??
        { ...newWorldSave(profile.profileId), playtimeAfterChores: (await getMeta<PlaytimeSetting>(saveStore.database, playtimeKey(profile.profileId))) ?? undefined },
    ));
    opening?.step(1);
    // A save with no `onboarding` field at all predates this feature. A
    // brand-new farm still needs the tour — but an established one (any
    // sign of prior play) must not suddenly have Pip introduce a farm the
    // child has been running for days, every morning, forever.
    if (!save.onboarding) {
      const established = looksEstablished({
        dayNumber: save.dayState?.dayNumber ?? 0,
        totalsHistoryLength: save.daysCompleted ?? save.totalsHistory.length,
        valueTalkSeen: save.valueTalkSeen === true,
      });
      save = { ...save, onboarding: rehydrateOnboarding(established) };
    }
    // Coin-INTERACTION surfaces (settlement tray, shop payment, change) use
    // the wallet's OWN currency: the amounts are GBP minor and the physical
    // coins the child counts must match them. Only pure DISPLAY surfaces
    // convert to the parent-chosen display currency (formatMoney).
    const walletCurrency = getCurrency(save.wallet.currencyCode);
    let learner: LearnerState =
      (await saveStore.loadLearner(profile.profileId)) ?? createEmptyLearnerState(profile.profileId);
    const itemStates = new Map<string, ItemState>(
      (await saveStore.loadItemStates(profile.profileId)).map((s) => [s.cueItemId, s]),
    );
    // Seeded from the highest EXISTING seq, never the record count: a past
    // failed write leaves a hole, after which count < max and add() would
    // collide on an existing [profileId, seq] key in every later session.
    let seq = (await saveStore.maxEvidenceSeq(profile.profileId)) + 1;

    // ---- core ----
    const curriculum = createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock });
    const rng = createRng(hash32(profile.profileId) ^ 0x5eed, 'session');
    const scheduler: SpacedScheduler = createScheduler({
      clock,
      rng,
      curriculum,
      data: {
        itemStates: () => [...itemStates.values()],
        learnerState: () => learner,
      },
      flags: { lowStressMode: prefsStore.get().lowStressMode },
      tableSteps,
      // N-63: new items only from what today's chores can pose.
      canPoseNew: (atomId) => choreCanPose(atomId, todaysChores()),
    });
    function todaysChores(): readonly ChoreId[] {
      // `day` is assigned just below; a plan built before then uses every chore.
      const d = day as GameDayState | null;
      return d?.chores?.length ? d.chores.map((c) => c.choreId) : ALL_CHORES;
    }
    const learnerModel = createLearnerModel({
      atoms,
      schedulerState: (atomId: AtomId) => {
        for (const s of itemStates.values()) if (s.atomId === atomId) return s.masteryState;
        return null;
      },
    });
    const diagnosis = createDiagnosisEngine({ rules: misconceptionRules });
    const planner = createFeedbackPlanner({
      rules: misconceptionRules,
      // The atoms registry, injected (architecture: core never imports
      // content) — so a fact tagged strategy.bridge-ten gets the bridge-ten
      // stage-4 hint, not the generic one.
      strategyIdsForAtom: (atomId) => atoms.find((a) => a.id === atomId)?.strategyIds ?? [],
    });
    const director = createSessionDirector({
      lastDayNumber: () => nextMorningNumber(save) - 1,
    });
    // `remoteInferenceOptIn` is the guard's EFFECTIVE, live value (per its own
    // doc comment): constructed from the household's CURRENT capability
    // flags, not the frozen `ETHICS_RULES` default, which stays false
    // forever by policy. `spokenHints` sends the child's mastery tier and
    // slot-resolved task text off-device (`@app/ai/hintVoice`), so it counts
    // as opting in to remote inference on its own — `betterVoice` alone
    // (only the game's own catalogue lines, with no learning data) does not. `askPip`/`talkBack` are built and tested but not
    // yet surfaced in the settings screen (docs/decisions.md B-9) — add them back into this disjunction the
    // same day their toggles return, since both would also send the child's
    // own words or voice off-device.
    const aiCapsAtSessionStart = providerStore.capabilities();
    const ethics = createEthicsGuard(catalogue, defaultLintConfig, aiCapsAtSessionStart.spokenHints);

    // ---- AI (BYOK) ----
    // `providerStore`/`ttsCache` are the household-wide instances constructed
    // once at boot (above) — the AI settings screen that actually switches
    // these capabilities on is reachable from the parent area with
    // no session open, so they could not be session-scoped here.
    let activeTaskAnswer: number | null = null;
    const hintVoice = createHintVoice({
      provider: providerStore,
      ethics,
      activeAnswer: () => activeTaskAnswer,
    });

    const economy = createEconomyPort({ shopItems, animals: animalRegistry, wholesalerItems });
    const careDeps = { animals: animalRegistry, wholesaler: wholesalerItems };
    const currencyRegistry = Object.fromEntries(currencies.map((c) => [c.code, c]));
    const resolveString = (key: string): string => catalogue[key]?.text ?? key;
    const generator = new DeterministicTaskGenerator(
      {
        templates,
        animals: animalRegistry,
        currencies: currencyRegistry,
        wholesaler: wholesalerItems,
        resolveString,
      },
      APP_VERSION,
    );

    // ---- play view ----
    const playView = document.createElement('div');
    playView.className = 'play-view';
    const worldHost = document.createElement('div');
    worldHost.className = 'world-host';
    const uiLayer = document.createElement('div');
    uiLayer.className = 'ui-layer';
    // The evening's wash (N-78) sits on the canvas and under the whole UI layer.
    const eveningWash = createEveningWash();
    playView.append(worldHost, eveningWash.el, uiLayer, captions.el);

    const world: LittleAcresWorld = createWorld();
    const residents = () => [...new Set(save.animals.map(a => a.speciesId))];
    let farm = planFarm(residents(), save.homeSites, save.farmLayout, save.inventory.placedItems);
    world.setFarmPlan(farm);
    world.soundHook = (patch) => cue.animal(patch);
    world.setReducedMotion(prefsStore.get().reducedMotion);
    prefsStore.subscribe((p) => world.setReducedMotion(p.reducedMotion));

    // Quality policy (G-4): the explicit preference wins; auto starts where
    // this device last proved it belongs, set BEFORE mount so a slow
    // Chromebook never renders a heavyweight first frame. When the probe
    // drops us in auto mode, remember it in device meta.
    let learnedLow = (await meta.getLearnedQualityTier()) === 'low';
    const applyQuality = (pref: AccessibilityPreferences['visualQuality']): void => {
      const policy = resolveQualityPolicy(pref, learnedLow);
      world.setQualityPolicy(policy.tier, policy.probing);
    };
    applyQuality(prefsStore.get().visualQuality);
    let lastVisualQuality = prefsStore.get().visualQuality;
    prefsStore.subscribe((p) => {
      if (p.visualQuality !== lastVisualQuality) {
        lastVisualQuality = p.visualQuality;
        applyQuality(p.visualQuality);
      }
    });
    world.events.onQualityTierChanged = (tier) => {
      if (tier === 'low' && prefsStore.get().visualQuality === 'auto') {
        learnedLow = true;
        void meta.setLearnedQualityTier('low');
      }
    };

    let hud: HudApi | null = null;
    let day: GameDayState = null as unknown as GameDayState;
    let motivation: SessionMotivationState = createMotivationState();
    let plan = scheduler.buildSessionPlan(profile.profileId, SESSION_MINUTES, clock.nowUtcMs());
    // The review-load run length lives on the learner state so "consecutive
    // sessions" survives relaunches; persisted with the next saveLearner.
    learner.overloadedSessions = plan.overloadedSessions;
    let activeOverlay: { el: HTMLElement; destroy(): void } | null = null;
    let activeMinigame: MinigameHandle | null = null;
    let activeMinigameHost: HTMLElement | null = null;
    // True from a chore tap until its minigame is mounted — the walk to the
    // pen is a multi-second window in which a second tap must not start a
    // second chore/minigame (re-entrancy guard).
    let choreInFlight = false;
    // A muck scene is live in the world (flourish or farm-mode task): the
    // shovel/pile buttons own the contextual chip, everything else waits.
    let muckSceneActive = false;
    // A farm-scene minigame is mounted (world live, task chrome up) — the
    // anchor loop and proximity keep serving the contextual button for it.
    let farmTaskActive = false;
    let anchorTimer: number | null = null;
    let currentInteractable: InteractableId | null = null;
    let sessionDisposed = false;
    // Set once `day` is real (post-beginDay); disposeSession's removal is
    // always safe even if that point was never reached.
    let onVisibilityChange: (() => void) | null = null;
    let onPageHide: (() => void) | null = null;
    // Playtime after the jobs (N-78). The allowance is read once: it is only
    // ever changed in the grown-ups' area, which no session is open beside.
    const eveningMinutes = playtimeMinutes(save.playtimeAfterChores);
    // Dev builds only: `?evening-rate=60` runs the count sixty times faster
    // for browser checks. Folded away in production builds.
    const eveningRate = import.meta.env.DEV
      ? Number(new URLSearchParams(location.search).get('evening-rate')) || 1
      : 1;
    let eveningClock: EveningClock | null = null;
    let eveningTimer: number | null = null;
    let eveningLevelShown = -1;
    let goodnight: { el: HTMLElement; destroy(): void } | null = null;

    const practiceTable = await getMeta<PracticeSet>(saveStore.database, tablePracticeKey(profile.profileId));
    const practiceGroup = await readPracticeGroup(saveStore.database, profile.profileId);
    const parkedJourneys = practiceGroup ? journeys : null;
    const sessionId = `s-${profile.profileId.slice(0, 6)}-${clock.nowUtcMs().toString(36)}`;

    function sessionCtx(): SessionContext {
      return {
        profileId: profile.profileId,
        sessionId,
        seq,
        gameDay: learningDayFor(learner, clock.localDate(), day.dayNumber),
        dayPhase: day.phase,
        appVersion: APP_VERSION,
        contentVersion: CONTENT_VERSION,
      };
    }

    // ---- world sync ----
    function morningJobsDone(): boolean {
      return day.phase === 'morning' ? readyForVisitors(day) : jobsAllDone(day.chores);
    }

    function syncWorld(preview?: FarmPlan): void {
      // Care and trust are farm-wide for watering. The chore record tells
      // us which physical trough the keeper actually topped up.
      const wateredSpecies = new Set(animalRegistry
        .filter((def) => day.chores.some((chore) =>
          chore.choreId === 'water' && chore.habitat === def.habitat && chore.status === 'done'))
        .map((def) => def.speciesId));
      // Each pen's mood follows its jobs (N-53), kept in the save's own mood
      // field and worked out afresh from today's jobs, so a reload is right.
      const penMoods = withPenMoods(save.animals, day.phase, day.chores, habitatOfSpecies);
      if (!preview && penMoods !== save.animals) save = { ...save, animals: penMoods };
      const views: AnimalView[] = save.animals.map((a) => ({
        animalId: a.animalId,
        speciesId: a.speciesId,
        name: a.name,
        named: isPlayerNamed(a, animalRegistry.find((def) => def.speciesId === a.speciesId)?.defaultNames ?? []),
        mood: a.mood,
        lift: penMood(day.phase, day.chores, habitatOfSpecies(a.speciesId) ?? '').lift,
        fedToday: a.fedToday,
        troughFilled: wateredSpecies.has(a.speciesId),
      }));
      const layoutChanged = !preview && residents().some(key => !farm.bySpecies.has(key));
      if (layoutChanged) {
        farm = planFarm(residents(), { ...farm.sites, ...save.homeSites }, save.farmLayout, save.inventory.placedItems);
        save = { ...save, homeSites: { ...save.homeSites, ...farm.sites } };
        currentInteractable = null;
        world.setFarmPlan(farm);
      }
      world.setEggStall(save.eggStall);
      world.setPicnic(save.picnic);
      world.setGarden(save.garden);
      world.setExpansionBuilt(save.unlockedSpecies.includes('duck'));
      world.setDayPhase(day.phase, day.chores.some(c =>
        c.choreId === 'egg-collection' && c.habitat === 'chicken-coop' && c.status === 'done'));
      world.setPathLitter(unswept(day), day.pathSites, day.heldScrap);
      world.setAnimals(views);
      world.setCleanliness(save.habitatCleanliness);
      world.setDecorations(save.inventory.placedDecorations);
      world.setPlacedItems(preview?.items ?? save.inventory.placedItems ?? []);
      // The egg stall moved (N-47). Anything put down where it now stands is
      // carried to a free spot, once, before the stall can be built over it.
      // A new path or home can cover a decoration. Keep it and find clear grass.
      const paths = layoutChanged && save.inventory.placedItems?.length ? pathObstacles(undefined, feel.placement.pathClearanceM, farm.paths) : [];
      const inTheWay = preview ? [] : (save.inventory.placedItems ?? []).filter(it =>
        Math.hypot(it.x - landmarks.eggStall.x, it.z - landmarks.eggStall.z) < 1.4 ||
        (layoutChanged && [...farm.byId.values()].some(h => insideHabitat(h, it, h.speciesId === 'duck' ? -2 : -feel.placement.obstacleClearanceM))) ||
        paths.some(p => Math.hypot(it.x - p.x, it.z - p.z) < p.r));
      if (inTheWay.length > 0) {
        let placedItems = save.inventory.placedItems ?? [];
        for (const it of inTheWay) {
          const spot = world.findFreeSpot(it.itemId, it.rot, it.instanceId);
          if (!spot) continue;
          placedItems = placedItems.map((p) => (p.instanceId === it.instanceId ? { ...p, x: spot.x, z: spot.z } : p));
          world.setPlacedItems(placedItems);
        }
        save = { ...save, inventory: { ...save.inventory, placedItems } };
      }
      world.setHelpers(save.inventory.programmedSweepers ?? [],
        day.phase === 'gatesOpen' && !!day.volunteerWater && !day.visitorWaterDone, workshop.farm);
      world.setKeeperLook(profile.keeperLook);
      world.setKeeperOutfit(outfitFromInventory(save.inventory));
      if (!preview) {
        if (save.inventory.placedItems && farm.items !== save.inventory.placedItems) {
          farm = { ...farm, items: save.inventory.placedItems };
        }
        onboardingRunner.onPhase(day.phase);
      }
      // The keeper's gate latch. Absent on a save written before the gate was
      // theirs to work reads as open, which is what those days did.
      world.setGateOpen(day.gateOpen !== false);
      if (day.phase === 'gatesOpen' || day.phase === 'settlement') {
        world.setVisitors(
          day.gateVisit?.turnout.cameCount ?? visitorCountFor(save),
          husbandryScore(day, save, shopItems),
          day.visitorSeed,
          [...dropped(day), ...(day.pathBinned ?? [])],
        );
      } else {
        world.setVisitors(0, 0, day.visitorSeed);
      }
      if (preview) { world.setRadioVisible(radioShown()); return; }
      hud?.setWallet(save.wallet.balanceMinor);
      hud?.setStars(save.reputationStars);
      hud?.setDayPhase(day.phase, day.gateOpen !== false);
      hud?.setChoresVisible(day.phase === 'spendSave' || day.phase === 'gatesOpen' || (day.phase === 'morning' && onboardingRunner.choresUnlocked()), day.phase === 'spendSave');
      // Phase changes alter what the contextual button offers — recompute.
      hud?.setInteraction(hudInteractionOrNull(currentInteractable));
      // Once the jobs are done the radio is out, and it replaces the farm tune.
      musicJobsDone = morningJobsDone();
      world.setRadioVisible(radioShown());
      syncMusic();
    }

    async function persistWorld(): Promise<void> {
      save = { ...save, dayState: day, lastPlayedUtc: clock.nowUtcMs() };
      await saveStore.saveWorld(save);
    }

    /**
     * Every day-loop continuation is fire-and-forget; a storage failure in
     * one must never strand the child silently. Failures are logged to the
     * defect ring and `restore` puts the UI back in a safe, navigable state.
     */
    function runGuarded(source: string, body: () => Promise<void>, restore?: () => void): void {
      body().catch((err: unknown) => {
        const detail = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
        console.error(`[little-acres] ${source}:`, err);
        void evidenceStore.logDefect(source, detail);
        try {
          restore?.();
        } catch {
          // Restore is best-effort and must never cascade.
        }
      });
    }

    // ---- feedback surfaces (post-commit captions/speech) ----
    /**
     * Speaks + captions feedback string keys in order (the FeedbackPlan's
     * misconception wording, ladder lines, world nudges). The minigame is
     * usually closed by the time a plan exists, so the caption layer + speech
     * are the delivery surface — keys only, never literals.
     */
    function deliverFeedbackKeys(
      keys: readonly StringKey[],
      slots: Record<string, string | number>,
    ): void {
      void (async () => {
        for (const key of keys) {
          captions.caption(key, slots);
          try {
            await audio.speak(key, slots);
          } catch {
            // Speech is best-effort; the caption already showed.
          }
        }
      })();
    }

    /**
     * Delivers a FeedbackPlan's (already-sliced) hint keys, routed through
     * the hint voice for a wording-only rephrase before speaking. `slots`
     * (`instance.promptSlots`) is threaded through to `hintVoice.rephrase` so
     * it can resolve the SAME text the key path would have spoken — the
     * misconception `.notice`/`.prompt` keys the planner most often reaches
     * for here carry `{a}`/`{total}`/`{price}`-style placeholders, and an
     * unresolved one must never reach the model as literal template syntax.
     *
     * On every failure — capability off, no key, network error, an
     * answer-leak, a lint veto, or an unresolved slot `rephrase` refused to
     * send — `hintVoice.rephrase` returns `plan.stringKeys` unchanged as
     * `{ kind: 'key' }` entries, and the loop below then speaks and captions
     * them the same way `deliverFeedbackKeys` always did (one extra
     * microtask of `rephrase`'s own early-return awaited in between, not
     * byte-for-byte the same call stack, but the same keys/slots reach
     * `captions.caption`/`audio.speak` in the same order either way).
     * `answer` is captured synchronously into `activeTaskAnswer` before
     * `rephrase` is called, so a later call can never race this one's
     * answer-leak check (see the doc comment on `HintVoiceDeps.activeAnswer`).
     *
     * Captioning does not wait on `rephrase`: `plan.stringKeys` are captioned
     * IMMEDIATELY, synchronously, before the async work below even starts —
     * `rephrase` is a network round trip (up to `learning.ai.
     * requestTimeoutMs`, ~12s worst case) and a child must never be left
     * looking at a blank screen for that long just because a household has
     * `spokenHints` on. That immediate caption is also the ONLY caption this
     * delivery ever shows: `rephrase` affects what gets SPOKEN, never what
     * gets captioned. A successful rephrase (`{ kind: 'text' }`) therefore
     * does not caption at all — `captions.captionText` would stack a SECOND
     * chip on top of the one already showing (`toast.ts` appends chips
     * rather than replacing them), and the child would see two captions for
     * one hint. The visible chip a child sees is always `plan.stringKeys`'
     * own wording; only the voice speaking it differs.
     */
    function deliverFeedbackPlan(
      plan: FeedbackPlan,
      tier: MasteryTier,
      answer: number,
      slots: Record<string, string | number>,
    ): void {
      for (const key of plan.stringKeys) captions.caption(key, slots);

      void (async () => {
        activeTaskAnswer = answer;
        const entries = await hintVoice.rephrase(plan, tier, slots);
        for (const entry of entries) {
          if (entry.kind === 'key') {
            try {
              await audio.speak(entry.key, slots);
            } catch {
              // Speech is best-effort; the caption already showed.
            }
          } else {
            // No captionText() here: the immediate key captions above are
            // already the single visual record for this delivery (toast.ts
            // appends chips rather than replacing them, so calling both
            // stacks two captions for one hint). The rephrase affects only
            // what is SPOKEN.
            try {
              await audio.speakText(entry.text);
            } catch {
              // Speech is best-effort; the caption already showed.
            }
          }
        }
      })();
    }

    /** Delivers consolidating-tier nudges whose activity delay has elapsed. */
    function deliverDueConsequences(): void {
      for (const e of dueConsequences(day)) {
        day = takeConsequence(day, e);
        const key: StringKey =
          e.kind === 'careNudge'
            ? (`care.consequence.${e.choreId ?? 'feeding'}` as StringKey)
            : e.kind === 'callback'
              ? 'economy.consequence.callback'
              : e.kind === 'shortDelivery'
                ? e.discrepancyId?.startsWith('over-')
                  ? 'economy.consequence.surplus'
                  : 'economy.consequence.short-delivery'
                : e.kind === 'surplusStack'
                  ? 'economy.consequence.surplus'
                  : 'economy.discrepancy.surface';
        deliverFeedbackKeys([key], {});
      }
    }

    // ---- learning pipeline ----
    /**
     * A finished task's outcome being written: the night (N-78) waits for
     * it, since the task's own view has already gone by then.
     */
    let outcomesInFlight = 0;
    async function recordActivity(
      instance: ValidatedTaskInstance,
      result: ActivityResult,
      intent: TaskIntent,
      scored: boolean,
      worldCheckpoint?: WorldSave,
    ): Promise<{ record: EvidenceRecord; dx: DiagnosisResult | null; plan: FeedbackPlan | null }> {
      outcomesInFlight++;
      try {
        return await writeActivity(instance, result, intent, scored, worldCheckpoint);
      } finally {
        outcomesInFlight--;
      }
    }

    async function writeActivity(
      instance: ValidatedTaskInstance,
      result: ActivityResult,
      intent: TaskIntent,
      scored: boolean,
      worldCheckpoint?: WorldSave,
    ): Promise<{ record: EvidenceRecord; dx: DiagnosisResult | null; plan: FeedbackPlan | null }> {
      const assessed = assessActivity({
        instance, result, intent, scored, clock, session: sessionCtx(), learner, learnerModel,
        diagnosis, scheduler, itemStates, adhocIntent,
        adaptationReasonsActive: accessRouteFor(instance).adaptationReasonsActive,
        // An old task may have an entry unit but no formatted answer label.
        answerLabel: !instance.answerLabel && instance.answerInCurrency
          ? walletCurrency.format(instance.canonicalAnswer) : undefined,
      });
      const { record: finished, dx, nextItem } = assessed;
      await saveStore.commitOutcome(finished, nextItem, { learner: assessed.learner, world: worldCheckpoint });
      seq += 1;
      if (worldCheckpoint) save = { ...save, picnic: worldCheckpoint.picnic, garden: worldCheckpoint.garden };
      learner = assessed.learner;
      intent = assessed.intent;
      instance = assessed.instance;
      if (nextItem) itemStates.set(intent.cueItemId, nextItem);
      if (assessed.delayedFollowUp) scheduler.requestFollowUp({ kind: 'delayedTransfer', atomId: intent.atomId });
      day = director.onActivityResolved(day, finished);
      motivation = updateMotivation(motivation, finished);
      if (!dx) return { record: finished, dx, plan: null };

      const tier: MasteryTier = learnerModel.masteryTier(
        skillTagFor(intent.atomId),
        learner,
      );
      const fbPlan = planner.plan(result, dx, tier, instance);

      // ---- feedback → scheduler loop (probes, D9 follow-ups) ----
      if (dx.probeRequest) scheduler.requestProbe(dx.probeRequest);
      for (const f of fbPlan.followUps) scheduler.requestFollowUp(f);

      // ---- tiered consequences (farm-park-game-design.md §4.5) ----
      if (fbPlan.consequence) {
        if (fbPlan.consequence.tier === 'consolidating') {
          day = economy.enqueueConsequence(day, fbPlan.consequence);
        } else if (fbPlan.consequence.tier === 'fluent') {
          // Standing until noticed: ledger/inventory effect now, surfaced
          // neutrally at settlement (surfaceStandingDiscrepancies).
          save = applyStandingConsequence(save, fbPlan.consequence);
        }
      }

      // ---- the plan's wording reaches the child ----
      // Immediate-timing plans (learning tier, slips, friction) speak their
      // keys — including the misconception-specific notice/prompt pair. The
      // hint voice may rephrase them in the child's own words first;
      // the two-key slice is taken here, before rephrasing, so hint voice
      // only ever sees (and only ever bills for) the same keys that were
      // ever spoken.
      if (
        !result.mathematicallyCorrect &&
        fbPlan.timing === 'immediate' &&
        fbPlan.stringKeys.length > 0
      ) {
        const hintPlan: FeedbackPlan = { ...fbPlan, stringKeys: fbPlan.stringKeys.slice(0, 2) };
        deliverFeedbackPlan(hintPlan, tier, instance.canonicalAnswer, instance.promptSlots);
      }
      deliverDueConsequences();

      return { record: finished, dx, plan: fbPlan };
    }

    function skillTagFor(atomId: AtomId): string {
      const def = atoms.find((a) => a.id === atomId);
      return def?.skillTags?.[0] ?? def?.domain ?? 'general';
    }

    // ---- ad-hoc intents (settlement / wholesaler / purchase) ----
    function adhocIntent(atomId: AtomId, purpose: TaskIntent['purpose']): TaskIntent {
      const state = itemStates.get(`${atomId}#story`);
      return {
        cueItemId: `${atomId}#story`,
        atomId,
        familyId: atoms.find((a) => a.id === atomId)?.factFamilyId ?? `fam.${atomId}`,
        promptForm: 'story',
        targetRepresentation: 'pictorial',
        stage: learner.atoms[atomId]?.stage ?? 'M1',
        purpose,
        schedulerReason: `embedded ${purpose} moment`,
        selectionReasonCodes: [purpose],
        predictedRecall: state ? scheduler.predictRecall(state, clock.nowUtcMs()) : null,
        previousIntervalSeconds: recallIntervalSeconds(state, clock.nowUtcMs()),
        contextNovelty: 'practised',
        isBridgeItem: false,
        isDelayedCheck: false,
      };
    }

    function worldSnapshot(locationId: string | null = null): WorldSnapshot {
      return {
        animals: save.animals.map((a) => ({ speciesId: a.speciesId, name: a.name })),
        unlockedSpecies: save.unlockedSpecies,
        supplies: save.inventory.supplies,
        currencyCode: save.wallet.currencyCode,
        locationId,
      };
    }

    /** The last task built, for the dev handle's browser checks. */
    let lastGenerated: ValidatedTaskInstance | null = null;
    function generateFor(
      intent: TaskIntent,
      scenarioTag?: string,
      locationId?: string,
      penJob = false,
    ): ValidatedTaskInstance {
      const task = generator.generate({
        profileId: profile.profileId,
        intent,
        scaffold: learnerModel.scaffoldFor(intent.atomId, learner),
        world: worldSnapshot(locationId ?? null),
        recentContextFamilies: learner.atoms[intent.atomId]?.recentContextFamilies ?? [],
        rng: rng.fork(`gen-${seq}`),
        recentAnswers: sanitiseRecentAnswers(learner.recentAnswers),
        // N-63: a pen job's equal groups and sharing stay small until the
        // tens are shown. The stall, shop and wholesaler keep their own sums.
        smallGroups: penJob && onFirstLadderStep(learner, [...itemStates.values()]),
        ...(scenarioTag ? { scenarioTag } : {}),
      });
      lastGenerated = task;
      return task;
    }

    /** Only the ladder's first step (the tens) is open: a new keeper. */
    function onFirstLadderStep(l: LearnerState, states: readonly ItemState[]): boolean {
      return (scheduler.tableStatusFor(l, states)?.openSteps ?? 2) <= 1;
    }

    /** Most-due scheduled atom among candidates (null when none is due). */
    function dueAtomAmong(match: (atomId: AtomId) => boolean): AtomId | null {
      const now = clock.nowUtcMs();
      let best: { atomId: AtomId; due: number } | null = null;
      for (const s of itemStates.values()) {
        // An old save's unit-fact item keeps its record but is never due (N-60).
        if (!match(s.atomId) || isRetiredAtom(s.atomId)) continue;
        if (s.nextDueAt == null || s.nextDueAt > now) continue;
        if (!best || s.nextDueAt < best.due) best = { atomId: s.atomId, due: s.nextDueAt };
      }
      return best?.atomId ?? null;
    }

    /**
     * The clerk's rate question follows the scheduler: a due mult/div fact
     * when one exists, otherwise a herd-derived rotation (real care rates)
     * that keeps every wholesaler template family in play.
     */
    /**
     * G-14: an embedded money moment draws from the SAME session plan the
     * chores use whenever a matching slot is waiting — so spacing, recall
     * targets and share allocation govern money atoms too. The ad-hoc pick
     * is only the fallback, and the purpose is kept so the moment's own
     * embedded minigame still mounts.
     */
    function scopedMoneyIntent(
      match: (id: AtomId) => boolean,
      purpose: TaskIntent['purpose'],
      fallbackAtom: () => AtomId,
      prior?: TaskIntent,
    ): TaskIntent {
      const scoped = scheduler.nextTaskIntentWhere(plan, day, match);
      return scoped
        ? {
            ...scoped,
            purpose,
            selectionReasonCodes: [...scoped.selectionReasonCodes, 'MONEY_SCOPED'],
          }
        : prior ?? adhocIntent(fallbackAtom(), purpose);
    }

    /** G-14: an ad-hoc money-flow atom the child has never met falls back to
     *  the domain's foundation concept instead of an unmet fact. */
    function readyOrFoundation(atomId: AtomId, foundationAtomId: AtomId): AtomId {
      // One bag a day for a week is 1 × 7: a unit fact, never asked (N-60).
      if (!atoms.some((a) => a.id === atomId) || isRetiredAtom(atomId)) return foundationAtomId;
      return learnerModel.atomMasteryState(atomId, learner) === 'NotIntroduced'
        ? foundationAtomId
        : atomId;
    }

    function wholesalerIntentAtom(): AtomId {
      const due = dueAtomAmong((id) => /^(mult|div)\.fact\./.test(id));
      if (due) return due;
      const goat = animalRegistry.find((d) => d.speciesId === 'goat');
      if (day.dayNumber % 2 === 1 && goat) {
        const days = 2 + (Math.floor(day.dayNumber / 2) % 6); // 2..7 — a real order horizon
        return readyOrFoundation(
          multAtomId(dailyBagsNeeded(goat, save), days),
          'mult.concept.equal-groups',
        );
      }
      return readyOrFoundation(
        `div.fact.12by${[2, 3, 4][day.dayNumber % 3] ?? 3}`,
        'div.concept.sharing',
      );
    }

    /**
     * The atom the generated wholesaler task ACTUALLY asks (its sampled
     * operands), so evidence is never credited to a different fact.
     */
    function wholesalerAtomFor(inst: ValidatedTaskInstance): AtomId | null {
      const v = inst.variables;
      let id: AtomId | null = null;
      if (inst.templateId === 'wholesale-rate-days' && v.bagsPerDay !== undefined && v.days !== undefined) {
        id = multAtomId(v.bagsPerDay, v.days);
      } else if (inst.templateId === 'wholesale-jugs' && v.capacity !== undefined && v.jugSize !== undefined) {
        id = `div.fact.${v.capacity}by${v.jugSize}`;
      } else if (inst.templateId === 'wholesale-days-left' && v.bagsLeft !== undefined && v.perDay !== undefined) {
        id = `div.fact.${v.bagsLeft}by${v.perDay}`;
      }
      return id !== null && atoms.some((a) => a.id === id) ? id : null;
    }

    function requestPurchaseTask(question: PurchaseQuestion): ValidatedTaskInstance | null {
      try {
        return buildPurchaseTask({
          question, intent: adhocIntent(purchaseAtom(question), 'purchase'),
          world: worldSnapshot(), currencies: currencyRegistry, resolveString, generatorBuild: APP_VERSION,
        });
      } catch {
        // The purchase remains available even when no exact task validates.
        return null;
      }
    }

    async function recordPurchaseTask(task: ValidatedTaskInstance, result: ActivityResult): Promise<void> {
      // Only take a matching slot once the keeper has completed that step.
      // Cancelling, moving on to change or copying the price costs no slot.
      const atom = task.intent.atomId;
      const scored = !result.workedSolutionShown;
      const intent = scored ? scopedMoneyIntent(id => id === atom, 'purchase', () => atom) : task.intent;
      await recordActivity({ ...task, intent }, result, intent, scored);
    }

    // ---- overlays ----
    function openOverlay(api: { el: HTMLElement; destroy(): void }, opts?: { keepMusic?: boolean }): void {
      closeOverlay();
      activeOverlay = api;
      if (hud) hud.el.inert = true;
      if (!opts?.keepMusic) duckMusic('overlay', true);
      uiLayer.appendChild(api.el);
      world.setOverlayActive(true);
      hud?.setInteraction(null);
      hud?.setObjectiveHint(null);
      hud?.setOffer(null);
    }

    function closeOverlay(): void {
      if (activeOverlay) {
        activeOverlay.destroy();
        activeOverlay.el.remove();
        activeOverlay = null;
      }
      world.setOverlayActive(false);
      if (hud) hud.el.inert = false;
      duckMusic('overlay', false);
    }

    /**
     * Resolved access route for a task (accessibility D4/D12): Control Mode
     * and explicit preferences decide the input route the minigame mounts
     * with, and the closed-set adaptation reasons the evidence records.
     */
    function accessRouteFor(instance: ValidatedTaskInstance) {
      return chooseAccessRoute(
        instance.demands,
        prefsStore.get(),
        {},
        { nowUtcMs: clock.nowUtcMs(), declinedUntilUtc: {} },
      );
    }

    // ---- minigame mounting ----
    function currentFarmTurn(intent: TaskIntent): TaskIntent {
      if (!intent.selectionReasonCodes.includes('GROUP_FOCUS')) return intent;
      const active = day.groupFocusDone ? null : activeFocus(practiceGroup, profile.profileId, clock.nowUtcMs());
      return currentGroupTurn(intent, active, dayDate(day), practiceToday(learner, clock.localDate()));
    }

    function mountMinigame(
      instance: ValidatedTaskInstance,
      intent: TaskIntent,
      onDone: (result: ActivityResult, turn: TaskIntent) => void,
      opts: {
        resumePoint?: ResumePoint;
        eggOrder?: boolean;
        /** The visitor's till has its own pause, separate from care work. */
        onShopPause?: () => void;
        choreId?: ChoreId;
        choreHabitat?: string;
        /** Called after a "not today" decline is recorded (G-13) — the caller
         *  puts its chore/moment back the way a quiet no would leave it. */
        onDeclined?: (turn: TaskIntent) => void;
      } = {},
    ): void {
      // A saved group job can outlive the assignment. Recheck at commit
      // as well, since an active focus can expire while the job is open.
      const current = currentFarmTurn(intent);
      if (current !== intent) {
        intent = current;
        instance = { ...instance, intent };
      }
      // Backstop for the re-entrancy guards: two minigame hosts must never
      // stack — an orphaned live game the child can still poke is worse than
      // dropping the older one.
      if (activeMinigame) {
        activeMinigame.destroy();
        activeMinigameHost?.remove();
        activeMinigame = null;
        activeMinigameHost = null;
      }
      const mod =
        minigameRegistry.get(String(instance.minigameId)) ?? minigameRegistry.get('numeric');
      if (!mod) {
        console.error('no minigame registered for', instance.minigameId);
        onDone(syntheticSkipResult(instance), intent);
        return;
      }
      // An in-world chore keeps the farm visible and playable behind its
      // chrome: no blur, no dim, no hidden HUD, no full-screen panel.
      const inWorld = mod.usesStage === true || mod.usesGrid === true;
      // A farm-scene task (physical mucking): the pen itself is the tray.
      // Only the tap families — the trips family is deliberately hands-off
      // and its barrow fiction lives in the painted scene (N-16), so it
      // keeps the overlay. Needs a chore habitat to put the piles in.
      const farmMode =
        mod.usesFarm === true &&
        !inWorld &&
        typeof opts.choreHabitat === 'string' &&
        instance.unknownSlot !== 'trips';
      const hostEl = document.createElement('div');
      hostEl.className = inWorld || farmMode ? 'minigame-host chrome' : 'minigame-host overlay';
      uiLayer.appendChild(hostEl);
      if (inWorld) {
        // An in-world chore needs the world actually running: the render loop
        // is what ticks the stage, so leaving an earlier overlay's pause in
        // place would freeze every tween and stop the stable-state evidence
        // from ever being recorded.
        closeOverlay();
        world.setOverlayActive(false);
        // …but the room fills the screen, so the HUD stands down for it: the
        // contextual button used to float over the crates, and pause sat under
        // the chore's own undo. One thing to press per corner.
        hud?.setChoreMode(true);
        duckMusic('task-silent', true);
      } else if (farmMode) {
        // The world stays live AND playable: the child walks and scoops, so
        // the contextual button and joystick keep working (farm-task mode)
        // while the chips stand down for the task's own chrome.
        closeOverlay();
        world.setOverlayActive(false);
        hud?.setFarmTaskMode(true);
        duckMusic('task-silent', true);
        farmTaskActive = true;
        muckSceneActive = true;
      } else {
        world.setOverlayActive(true);
        hud?.setInteraction(null);
        hud!.el.style.visibility = 'hidden';
        duckMusic('task-silent', true);
      }

      const route = accessRouteFor(instance);
      const stage = mod.usesStage === true ? world.createChoreStage(choreRoomStyle(opts.choreId)) : null;
      const grid = mod.usesGrid === true ? world.createGridStage('coop') : null;
      // Farm access binds the chore's habitat and a per-(day, pen) seed; the
      // view brings the count — its numbers are the task's, never the world's.
      const farm: FarmMuckAccess | null = farmMode
        ? {
            begin: (o) =>
              world.beginMuckScene({
                habitatId: opts.choreHabitat!,
                count: o.count,
                seed: `muck-task:${day.dayNumber}:${opts.choreHabitat}`,
                ...(o.events ? { events: o.events } : {}),
              }),
          }
        : null;
      const answerCurrency = moneyAnswerCurrency(instance, walletCurrency);
      const host: MinigameHost = {
        root: hostEl,
        ...(answerCurrency ? { answerCurrency } : {}),
        answerProgress: opts.resumePoint?.answerProgress ?? { draft: '', misses: 0, firstResponse: null, directUsed: false, hints: [], errors: [] },
        ...(stage ? { stage } : {}),
        ...(grid ? { grid } : {}),
        ...(farm ? { farm } : {}),
        audio,
        cues: cue,
        t,
        reducedMotion: route.reducedMotion,
        hideHintOffers: save.hideActivityHintOffers,
        suppressHintOffers: () => {
          save = { ...save, hideActivityHintOffers: true };
          runGuarded('hide-hint-offers', () => persistWorld());
        },
        tapToPlace: route.inputMode === 'tapToPlace',
        // The HUD's music switch, in the game's own shell (N-84).
        music: {
          muted: () => prefsStore.get().musicMuted ?? false,
          toggle: () => prefsStore.set({ musicMuted: !(prefsStore.get().musicMuted ?? false) }),
        },
      };

      /**
       * Single teardown for every exit path. An unguarded restore here would
       * leave the world permanently blurred after an in-world chore, so both
       * the commit and the exit routes go through this one function.
       */
      const teardownHost = (): void => {
        hostEl.remove();
        stage?.destroy();
        grid?.destroy();
        if (inWorld) {
          hud?.setChoreMode(false);
          duckMusic('task', false);
          duckMusic('task-silent', false);
        } else if (farmMode) {
          // Backstop — the view's destroy ends the scene it began; this
          // covers a view that never got that far.
          world.endMuckScene();
          hud?.setFarmTaskMode(false);
          duckMusic('task', false);
          duckMusic('task-silent', false);
          farmTaskActive = false;
          muckSceneActive = false;
          hud?.setInteraction(hudInteractionOrNull(currentInteractable));
        } else {
          world.setOverlayActive(false);
          hud!.el.style.visibility = '';
          duckMusic('task', false);
          duckMusic('task-silent', false);
        }
      };

      // Orchestrator-delivered ladder support. Deliveries made here (error-
      // driven escalation, hint responses, demonstrations) are merged into
      // the committed ActivityResult so the evidence reflects the support the
      // child actually received: assistLevel, hints[] and workedSolutionShown
      // can never claim an independent success after a demonstration.
      const events = [...(opts.resumePoint?.ladderEvents ?? [])];
      const delivered = events.reduce((highest, event) => Math.max(highest, event.stage), 0);
      const ladder = { delivered, events, demonstratedAll: delivered >= 6 };
      const resumeFor = (state: unknown): ResumePoint => ({
        kind: 'minigame',
        taskInstance: instance,
        intent,
        ...(opts.eggOrder ? { project: 'egg-stall' as const } : {}),
        minigameState: state,
        answerProgress: host.answerProgress ? structuredClone(host.answerProgress) : undefined,
        ladderEvents: [...ladder.events],
        choreId: opts.choreId,
        choreHabitat: opts.choreHabitat,
      });
      function saveWorkingState(state: unknown): void {
        const point = resumeFor(state);
        if (opts.onShopPause) {
          save = withVisitorTurn(save, day, point);
          return;
        }
        day = setResumePoint(day, point);
        if (opts.eggOrder && save.eggStall?.stage === 'signed') {
          save = { ...save, eggStall: { ...save.eggStall, orderResume: point } };
        }
      }
      // Several callbacks can describe one tap, including one before the view
      // moves its piece. Snapshot once the action has finished.
      let checkpointQueued = false;
      let lastCheckpoint: string | undefined;
      function checkpointChore(): void {
        if ((!opts.choreId && !opts.eggOrder && !opts.onShopPause) || checkpointQueued) return;
        checkpointQueued = true;
        queueMicrotask(() => {
          checkpointQueued = false;
          if (sessionDisposed || activeMinigame !== handle) return;
          const state = handle.serialize();
          const key = JSON.stringify([state, host.answerProgress, ladder.events.length]);
          if (key === lastCheckpoint) return;
          lastCheckpoint = key;
          saveWorkingState(state);
          runGuarded('chore-checkpoint', () => persistWorld(), () => {
            if (lastCheckpoint === key) lastCheckpoint = undefined;
          });
        });
      }
      const deliverLadder = (requested: boolean): number => {
        const next = Math.min(6, ladder.delivered + learning.feedback.ladderStepPerError);
        ladder.delivered = next;
        ladder.events.push({
          stage: next,
          atMs: clock.monotonicMs(),
          requested,
          kind: 'ladder',
        });
        if (next >= 6) ladder.demonstratedAll = true;
        checkpointChore();
        return next;
      };
      const mergeLadderEvidence = (result: ActivityResult): ActivityResult => {
        // Reloading can separate the first move and final answer by hours.
        // The newly mounted task's short timer is never a fluency sample.
        if (opts.resumePoint) result = { ...result, latency: { ...result.latency, interrupted: true } };
        if (ladder.events.length === 0) return result;
        const assistLevel = Math.max(result.assistLevel, ladder.delivered);
        const workedSolutionShown = result.workedSolutionShown || ladder.demonstratedAll;
        return {
          ...result,
          assistLevel,
          workedSolutionShown,
          repaired: result.repaired && !workedSolutionShown,
          independentlyCorrect:
            result.independentlyCorrect &&
            assistLevel <= learning.manipulatives.independentMaxAssistLevel &&
            !workedSolutionShown,
          hints: [...result.hints, ...ladder.events],
        };
      };
      const handle = mod.mount(instance, host, {
        onProgress: checkpointChore,
        onCommit: (result) => {
          activeMinigame = null;
          activeMinigameHost = null;
          handle.destroy();
          teardownHost();
          // This task is finished: its saved mid-task resume point is stale.
          if (!opts.onShopPause && day.resumePoint?.taskInstance?.instanceId === instance.instanceId) {
            day = setResumePoint(day, null);
          }
          onDone(mergeLadderEvidence(result), currentFarmTurn(intent));
        },
        onErrorClassified: (code) => {
          if (code !== 'MOTOR_MISDROP' && code !== 'RANDOM_SEARCH') cue.gentleRetry();
        },
        onRetryHelp: () => { void handle.feedback.demonstrateStep(); },
        onHintRequested: (requested = true) => {
          const stage = deliverLadder(requested);
          applyLadderStage(handle, instance, null, stage);
        },
        onExit: (serialized) => {
          activeMinigame = null;
          activeMinigameHost = null;
          handle.destroy();
          teardownHost();
          saveWorkingState(serialized);
          runGuarded('minigame-exit-save', () => persistWorld());
          opts.onShopPause?.();
        },
        onDecline: (result) => {
          activeMinigame = null;
          activeMinigameHost = null;
          handle.destroy();
          teardownHost();
          // Declined for good (G-13): no resume point — coming back means a
          // fresh task, not the one that was put down.
          if (!opts.onShopPause && day.resumePoint?.taskInstance?.instanceId === instance.instanceId) {
            day = setResumePoint(day, null);
          }
          const turn = currentFarmTurn(intent);
          runGuarded(
            'task-decline',
            async () => {
              try {
                // Unscored: the decline is exposure evidence and a motivation
                // signal, never a retention event and never a wrong answer.
                await recordActivity(instance, mergeLadderEvidence(result), turn, false,
                  opts.onShopPause ? finishVisitorTurn() : undefined);
              } catch (err) {
                void evidenceStore.logDefect(
                  'decline-record',
                  err instanceof Error ? `${err.name}: ${err.message}` : String(err),
                );
              }
              deliverFeedbackKeys(['minigame.shared.notTodayAck'], {});
              opts.onDeclined?.(turn);
              syncWorld();
              await persistWorld();
            },
            () => {
              opts.onDeclined?.(turn);
              syncWorld();
            },
          );
        },
      }, opts.resumePoint?.minigameState);
      activeMinigame = handle;
      activeMinigameHost = hostEl;
      // The chore mood plays only where the shell really shows the music
      // switch; a game without one stays silent, as before (N-37).
      if (hostEl.querySelector('.mg-music')) {
        duckMusic('task', true);
        duckMusic('task-silent', false);
      }
      checkpointChore();

      // StageEngine scaffolds applied immediately after mount (contract note).
      const profileScaffolds: ScaffoldProfile = scaffoldProfileFor(intent.stage);
      handle.feedback.setScaffolds(profileScaffolds);
    }

    function applyLadderStage(
      handle: MinigameHandle,
      instance: ValidatedTaskInstance,
      code: string | null,
      stage: number,
    ): void {
      switch (stage) {
        case 1:
          handle.feedback.prompt('feedback.ladder.restate', instance.promptSlots);
          break;
        case 2:
          handle.feedback.highlight([]);
          handle.feedback.prompt('feedback.ladder.attention-cue', instance.promptSlots);
          break;
        case 3:
          handle.feedback.prompt('feedback.ladder.conceptual-prompt', instance.promptSlots);
          break;
        case 4:
          handle.feedback.prompt('feedback.ladder.strategic-hint', instance.promptSlots);
          break;
        case 5:
          void handle.feedback.demonstrateStep();
          break;
        default:
          void handle.feedback.demonstrateAll();
          break;
      }
      void code;
    }

    function syntheticSkipResult(instance: ValidatedTaskInstance): ActivityResult {
      const now = clock.monotonicMs();
      return {
        taskInstanceId: instance.instanceId,
        minigameId: instance.minigameId,
        firstResponse: null,
        finalResponse: null,
        mathematicallyCorrect: true,
        selfCorrected: false,
        independentlyCorrect: false,
        assistLevel: 6,
        hints: [],
        errorCodes: [],
        misconceptionCode: null,
        repaired: false,
        workedSolutionShown: true,
        randomSearch: false,
        representationRevealCount: 0,
        latency: {
          decisionMs: 0,
          executionMs: 0,
          excludedMs: 0,
          interactionDemand: instance.interactionDemand,
          renderReadyAt: now,
          firstActionAt: null,
          submittedAt: now,
          interrupted: true,
          backgroundMs: 0,
        },
        misdropCount: 0,
        undoCount: 0,
        instructionReplays: 0,
        dragCancellations: 0,
        nearMissCount: 0,
        inputModesUsed: ['tapToPlace'],
        strategyObservations: [],
        usedManipulative: false,
        stateSnapshots: [],
        completionState: 'exited',
      };
    }

    // ---- chores ----
    async function runChore(choreId: ChoreId, habitatId?: string): Promise<void> {
      // The matrix keys chores by (choreId, habitat); with no habitat given,
      // take the first not-done card for the chore (legacy callers).
      const chore = day.chores.find(
        (c) =>
          c.choreId === choreId &&
          (habitatId === undefined || c.habitat === habitatId) &&
          c.status !== 'done',
      );
      if (!chore) return;
      if (choreInFlight || activeMinigame) return;
      choreInFlight = true;
      closeOverlay();
      day = {
        ...day,
        chores: day.chores.map((c) =>
          c.choreId === choreId && c.habitat === chore.habitat ? { ...c, status: 'inProgress' } : c,
        ),
      };

      const target = CHORE_TARGET[choreId];
      hud?.setObjectiveHint(`chore.${choreId}.invite`, choreInviteSlots(chore.habitat));
      const arrived = await world.walkTo(
        chore.habitat ? (`habitat:${chore.habitat}` as InteractableId) : target.interactable,
      );
      if (sessionDisposed) {
        choreInFlight = false;
        return;
      }
      if (!arrived) {
        // Walk superseded (ground tap, steering, an overlay opening): never
        // mount the minigame mid-walk — the chore quietly returns to the board.
        abandonChoreLaunch(choreId, chore.habitat);
        return;
      }
      try {
        // Re-running a chore the child exited mid-task resumes the SAME task
        // with their saved working state instead of regenerating a new one.
        const rp = day.resumePoint;
        if (
          rp?.kind === 'minigame' &&
          rp.choreId === choreId &&
          (rp.choreHabitat === undefined || rp.choreHabitat === chore.habitat) &&
          rp.taskInstance &&
          rp.intent
        ) {
          day = setResumePoint(day, null);
          launchChoreTask(chore, rp.intent, rp.taskInstance, rp);
          return;
        }
        // Prefer what the scheduler says is due, but a chore has to be the
        // chore: collecting eggs must be about arranging eggs. If the due atom
        // produces a minigame that does not belong to this chore, fall back to
        // the chore's own atom. `minigamePref` finally means something.
        let intent: TaskIntent;
        const now = clock.nowUtcMs();
        const spareCtx = (): SpareJobContext => ({
          placed: learner.discoveryComplete, items: itemStates, nowMs: now,
          usedToday: day.tableFacts ?? [], recentAnswers: learner.recentAnswers,
        });
        const spare = (): AtomId => placeSpareAtom(chore.habitat, choreId, spareCtx());
        // At a place with jobs of its own, a template that does not serve the
        // atom asked for (the generator's same-domain fallback), or a bond to
        // 20 the ten chicks cannot pose, is not that job. It falls to the
        // spare instead: a bond to 10.
        const ownJobs = placeHasOwnJobs(chore.habitat);
        const servesAsked = (task: ValidatedTaskInstance, asked: TaskIntent): boolean => {
          if (!ownJobs) return true;
          const template = templates.find((tpl) => tpl.templateId === task.templateId);
          return !!template && templateServesAtom(template, asked.atomId) && matchesRequestedFact(task, asked.atomId);
        };
        const focus = activeFocus(practiceGroup, profile.profileId, now);
        const practice = practiceToday(learner, clock.localDate());
        // The first mornings are built on ten (progression slice 1): while a
        // new keeper is still being placed, every other job is a bond to 10
        // (the trough holds ten, the egg tray holds ten), with the "have a
        // go?" placement questions in between. A grown-up's chosen practice
        // set takes precedence.
        const openingBonds = !practiceTable && !learner.discoveryComplete;
        const set = openingBonds ? 'bonds-10' : practiceTable;
        const tableFact = set && practice.rested?.includes(set) ? null : nextPracticeFact(set, day, itemStates, now);
        const groupFact = focus === 'ten' ? 'bonds.to10.2plus8' : focus === 'groups' ? 'div.fact.24by4'
          : isPracticeSet(focus) ? choosePracticeFact(focus, itemStates, now) : null;
        if (ownJobs) {
          // The brooder's jobs are its own bonds to 10 (progression slice 2),
          // the pair rested longest. They never take the plan's next slot: a
          // times fact or a share the brooder cannot pose would be used up
          // there for nothing. While a new keeper is being placed, the
          // brooder's bond is one of the morning's opening bonds, so the
          // other pens are free for the "have a go?" questions sooner.
          const opening = openingBonds && (day.tableFacts?.length ?? 0) < 3
            ? choosePracticeFact('bonds-10', itemStates, now, day.tableFacts ?? []) : null;
          intent = adhocIntent(opening ?? spare(), 'choreRequired');
          if (opening) intent.selectionReasonCodes = [...intent.selectionReasonCodes, 'OPENING_BONDS'];
        } else if (!day.groupFocusDone && !practice.groupOffered && focus && !practice.rested?.includes(focus)
          && groupFact && !pendingGroupFocus(parkedJourneys, clock.localDate(), focus)) {
          intent = { ...adhocIntent(groupFact, 'choreRequired'), practiceFocus: focus };
          intent.selectionReasonCodes = [...intent.selectionReasonCodes, 'GROUP_FOCUS'];
        } else if (tableFact) {
          intent = { ...adhocIntent(tableFact, 'choreRequired'), practiceFocus: set ?? undefined };
          intent.selectionReasonCodes = [...intent.selectionReasonCodes,
            openingBonds ? 'OPENING_BONDS' : typeof practiceTable === 'string' ? 'BOND_PRACTICE' : 'TABLE_PRACTICE'];
        } else {
          const learningDay = learningDayFor(learner, clock.localDate(), day.dayNumber);
          intent = scheduler.nextTaskIntent(plan, { ...day, dayNumber: learningDay }, (id) => placeCanPose(id, choreId))
            ?? adhocIntent(spare(), 'choreRequired');
        }
        // A scheduled fact this pen cannot pose must not cost the child the
        // job: an addition fact due on the egg round, or 5 + 8 at a coop
        // with one hen (the nests cannot hold the 8), makes the generator
        // throw. It is logged and the job falls to the chore's spare, the
        // same path as a task that belongs to another chore.
        let instance: ValidatedTaskInstance | null = null;
        try {
          instance = generateFor(intent, choreId, chore.habitat, true);
        } catch (err) {
          void evidenceStore.logDefect('chore-generate-scheduled', err instanceof Error ? err.message : String(err));
        }
        if (
          !instance ||
          !target.minigamePref.includes(String(instance.minigameId)) ||
          !choreOwnsTemplate(instance.templateId, choreId) ||
          !servesAsked(instance, intent)
        ) {
          // Never retry the atom that has just failed: a spare bond that
          // cannot be set here falls to the chore's own concept.
          const s = spare();
          intent = adhocIntent(intent.atomId === s ? placeConceptAtom(chore.habitat, choreId) : s, 'choreRequired');
          instance = generateFor(intent, choreId, chore.habitat, true);
        }
        // The big-herd guard (progression slice 1): when the size of the herd
        // would force a times-table fact the child has not reached, offer a
        // different job — the chore's own, then a bond to 10.
        const forced = (task: ValidatedTaskInstance, asked: TaskIntent) => {
          const template = templates.find((tpl) => tpl.templateId === task.templateId);
          const states = [...itemStates.values()];
          return !!template && herdForcedAboveLevel(task, template, asked.atomId, scheduler.tableStatusFor(learner, states), states);
        };
        if (forced(instance, intent)) {
          for (const atomId of new Set([spare(), spareBondFact({ ...spareCtx(), usedToday: [] })])) {
            const other = adhocIntent(atomId, 'choreRequired');
            let task: ValidatedTaskInstance;
            try { task = generateFor(other, choreId, chore.habitat, true); } catch { continue; }
            if (forced(task, other) || !choreOwnsTemplate(task.templateId, choreId) || !servesAsked(task, other) ||
                !target.minigamePref.includes(String(task.minigameId))) continue;
            intent = other;
            instance = task;
            break;
          }
        }
        launchChoreTask(chore, intent, instance);
      } catch (err) {
        void evidenceStore.logDefect(
          'chore-generate',
          err instanceof Error ? `${err.name}: ${err.message}` : String(err),
        );
        abandonChoreLaunch(choreId, chore.habitat);
      }
    }

    /** Un-launches a chore that never reached its minigame; the child keeps a clear route. */
    function abandonChoreLaunch(choreId: ChoreId, habitatId?: string): void {
      choreInFlight = false;
      day = {
        ...day,
        chores: day.chores.map((c) =>
          c.choreId === choreId &&
          (habitatId === undefined || c.habitat === habitatId) &&
          c.status === 'inProgress'
            ? { ...c, status: 'available' }
            : c,
        ),
      };
      hud?.setObjectiveHint(day.phase === 'morning' ? 'shell.hud.morningChores' : null);
    }

    /** Mounts a chore's minigame (fresh, or resumed with saved state) and owns its completion. */
    function launchChoreTask(
      chore: ChoreState,
      intent: TaskIntent,
      instance: ValidatedTaskInstance,
      resumePoint?: ResumePoint,
    ): void {
      // Older saves can still hold plain counters for a named farm item.
      if (resumePoint) instance = withFarmPieces(instance);
      const choreId = chore.choreId;
      const isFamilyPractice = intent.selectionReasonCodes.some(code =>
        code === 'TABLE_PRACTICE' || code === 'BOND_PRACTICE' || code === 'OPENING_BONDS');
      mountMinigame(
        instance,
        intent,
        (result, turn) => {
          runGuarded(
            'chore-complete',
            async () => {
              try {
                await recordActivity(instance, result, turn, true);
              } catch (err) {
                // Chores cannot be failed (director D3): losing the evidence
                // write must never strand the chore — log and carry on.
                void evidenceStore.logDefect(
                  'chore-record',
                  err instanceof Error ? `${err.name}: ${err.message}` : String(err),
                );
              }
              if (result.mathematicallyCorrect) cue.correct();
              // G-16: an error the child let THROUGH (second identical
              // commit) may get a later mention from the world — the same
              // tier rule as money errors: nothing while learning, a
              // diegetic nudge about the vessel afterwards. Care outcomes
              // themselves never change.
              const errorStood =
                result.completionState === 'completed' && !result.mathematicallyCorrect;
              if (errorStood) {
                const tier = learnerModel.masteryTier(skillTagFor(intent.atomId), learner);
                const nudge = planCareConsequence(tier, choreId);
                if (nudge) day = enqueueConsequence(day, nudge);
              }
              world.showChoreOutcome(chore.habitat, CHORE_OUTCOME[choreId]);
              applyChoreWorldEffect(choreId, chore.habitat, errorStood);
              const residents = animalRegistry.filter(def => def.habitat === chore.habitat).map(def => def.speciesId);
              save = recordCareDay(save, day.dayNumber, animal => residents.includes(animal.speciesId));
              day = {
                ...day,
                ...(isFamilyPractice && matchesRequestedFact(instance, intent.atomId)
                  ? {tableFacts: [...(day.tableFacts ?? []), intent.atomId]} : {}),
                groupFocusDone: day.groupFocusDone || (turn.selectionReasonCodes.includes('GROUP_FOCUS')
                  && matchesRequestedFact(instance, intent.atomId)),
                chores: day.chores.map((c) =>
                  c.choreId === choreId && c.habitat === chore.habitat
                    ? { ...c, status: 'done' }
                    : c,
                ),
              };
              // The last pen job done: today is a morning of care (N-63),
              // whatever happens at the value box.
              save = noteCareMorning(save, day, clock.localDate());
              hud?.setObjectiveHint(null);
              syncWorld();
              await persistWorld();
              void maybeAdvanceMorning();
            },
            () => {
              hud?.setObjectiveHint(null);
              syncWorld();
              if (day.phase === 'morning') openCareBoard();
            },
          );
        },
        {
          resumePoint,
          choreId,
          choreHabitat: chore.habitat,
          // A declined chore goes quietly back on the board — same route as a
          // launch that never reached its minigame.
          onDeclined: (turn) => {
            if (isFamilyPractice) day = {...day, restTablePractice: true};
            if (turn.selectionReasonCodes.includes('GROUP_FOCUS')) {
              day = {...day, groupFocusDone:true, restTablePractice: day.restTablePractice || practiceGroup?.focus === practiceTable};
            }
            abandonChoreLaunch(choreId, chore.habitat);
          },
        },
      );
      choreInFlight = false;
    }

    /** Remounts a non-chore task saved in a resume point (e.g. wholesaler moment). */
    function launchResumedTask(
      intent: TaskIntent,
      instance: ValidatedTaskInstance,
      resumePoint?: ResumePoint,
    ): void {
      mountMinigame(
        instance,
        intent,
        (result, turn) => {
          runGuarded(
            'resume-task-complete',
            async () => {
              await recordActivity(instance, result, turn, true);
              if (result.mathematicallyCorrect) cue.correct();
              syncWorld();
              await persistWorld();
            },
            () => syncWorld(),
          );
        },
        { resumePoint },
      );
    }

    function applyChoreWorldEffect(choreId: ChoreId, habitat: string, errorStood = false): void {
      // Care is real: feeding consumes the day's feed bags (topped up first —
      // no animal ever goes hungry for a maths error), and every completed
      // care chore nudges the animals' trust upward (bounded, persisted).
      if (choreId === 'feeding') {
        // Routine refills are silent. Reserve gift messages for actual exchanges.
        save = applyFeedingCare(save, habitat, careDeps).save;
      } else if (choreId === 'water') {
        save = applyWateringCare(save, { habitat, animals: animalRegistry });
      } else if (choreId === 'mucking-out') {
        // A stood arranging error leaves the pen a shade less settled —
        // still far cleaner than it was; trust and bedding identical (G-16).
        save = applyMuckingCare(
          save,
          habitat,
          careDeps,
          errorStood ? feel.consequences.muckMissedCleanliness : undefined,
        );
        if (save.garden?.bedding === 1) deliverFeedbackKeys(['border.notice'], {});
        day = { ...day, cleanliness: Math.min(1, day.cleanliness + 0.35) };
      } else if (choreId === 'egg-collection') {
        save = applyHabitatTrust(save, habitat, feel.trust.careGain, careDeps);
        // The eggs now go somewhere: into the basket, sized by how many birds
        // live here and how much they trust the keeper — never by whether the
        // arranging was right.
        save = applyEggCollection(save, habitat, animalRegistry);
      } else if (choreId === 'headcount') {
        // Counting the chicks is time spent with them: their trust grows.
        save = applyHabitatTrust(save, habitat, feel.trust.careGain, careDeps);
      }
    }

    async function maybeAdvanceMorning(): Promise<void> {
      if (day.phase === 'morning' && readyForVisitors(day)) {
        guideToGate(true);
      } else if (day.phase === 'morning') {
        openCareBoard();
      }
    }

    function openGarden(onBack: () => void) {
      openOverlay(createGarden({
        garden: save.garden, seed: workshop.seeds, railwaySeed: (journeys?.railway?.delivered?.seeds ?? 0) > 0, audio, clock, reducedMotion: prefsStore.get().reducedMotion,
        world: worldSnapshot(), currencies: currencyRegistry, resolveString, generatorBuild: APP_VERSION,
        makeIntent: (id) => adhocIntent(id, 'choreRequired'), onBack,
        // Closing here (not via onBack, which would reopen the menu the garden came from)
        // leaves the grass. The meal opens on arrival unless the player steered away or
        // opened something else; the table's own chip still offers it either way.
        walkToTable: () => {
          closeOverlay(); syncWorld(); refreshPhaseOffer();
          void world.walkTo('lunch').then(arrived => {
            if (arrived && !sessionDisposed && !activeOverlay) openServedLunch();
          });
        },
        hasTable: () => world.hasLunchTable(),
        onSave: async (next) => {
          const previous = save.garden;
          save = { ...save, garden: next };
          try {
            await persistWorld();
          } catch (error) {
            save = { ...save, garden: previous };
            throw error;
          }
          world.setGarden(next);
        },
        onOutcome: async (task, result, next) => {
          await recordActivity(task, result, task.intent, true, {
            ...save, garden: next, dayState: day, lastPlayedUtc: clock.nowUtcMs(),
          });
          world.setGarden(next);
        },
      }));
    }

    /** The meal on the grass: a read-only look at what was served. It never
     * writes the garden, so a half-counted till, seeds and progress stay as they were. */
    function openServedLunch() {
      const garden = save.garden;
      if (!garden?.lunch?.served) return;
      const close = () => { closeOverlay(); syncWorld(); refreshPhaseOffer(); };
      const { root, body } = uiOverlay({ titleKey: 'lunch.title', titleSlots: { guests: garden.lunch.plates.length }, audio, onExit: close });
      root.classList.add('garden');
      root.setAttribute('aria-label', t('lunch.title', { guests: garden.lunch.plates.length }));
      root.classList.toggle('garden-still', prefsStore.get().reducedMotion);
      body.append(servedLunch(garden, audio, uiButton({ key: 'common.action.done', kind: 'primary', audio, onPress: close })));
      openOverlay({ el: root, destroy: () => audio.cancel() });
    }

    function picnicOffer(onBack: () => void) {
      return picnicAction(save.picnic, day, () => openOverlay(createPicnic({
        project: save.picnic, audio, clock, reducedMotion: prefsStore.get().reducedMotion,
        world: worldSnapshot(), currencies: currencyRegistry, resolveString, generatorBuild: APP_VERSION,
        makeIntent: (id) => adhocIntent(id, 'choreRequired'), onBack,
        onSave: async (next) => {
          const previous = save.picnic;
          save = { ...save, picnic: next };
          try {
            await persistWorld();
          } catch (error) {
            save = { ...save, picnic: previous };
            throw error;
          }
          world.setPicnic(next);
        },
        onOutcome: async (task, result, next) => {
          await recordActivity(task, result, task.intent, true, {
            ...save, picnic: next, dayState: day, lastPlayedUtc: clock.nowUtcMs(),
          });
          world.setPicnic(next);
        },
      })));
    }

    // ---- care board ----
    function openCareBoard(remind = false): void {
      const done = readyForVisitors(day);
      const api = createCareBoard({
        helper: workshop.farm && {
          colour: t('factory.paint' + workshop.farm.paint),
          kind: t(carrier ? 'factory.water' : 'factory.sweep'),
        },
        onGarden: () => openGarden(() => openCareBoard(remind)),
        picnic: picnicOffer(() => openCareBoard(remind)),
        packing: packingJobs(() => openCareBoard(remind)),
        sweep: day.pathDrops?.length ? {
          done: !unswept(day).length,
          open: () => { closeOverlay(); runOptionalTask('tidy-paths'); },
        } : undefined,
        onAnimalHomes: () => showAnimalHomes(undefined, () => openCareBoard(remind)),
        hutch: save.starterHutch === 'planned' ? {
          ready: day.dayNumber >= 3,
          open: () => showAnimalHomes('guinea-garden', () => openCareBoard(remind)),
        } : undefined,
        audio,
        firstMorning: day.dayNumber === 1 && day.chores.every(c => c.status !== 'done'),
        gate: done ? { remind, leave: leaveBoardForGate } : undefined,
        project: stallProjectAvailable() ? { key: projectAction(), open: openStallProject } : undefined,
        onFinishVisit: saveVisitAndReturnToLobby,
        onChoose: (choreId, habitatId) => {
          closeOverlay();
          void runChore(choreId, habitatId);
        },
        onClose: () => closeOverlay(),
      });
      api.update(day.chores);
      openOverlay(api);
    }

    function showAnimalHomes(habitat?: string, back?: () => void): void {
      openOverlay(createAnimalHomes({
        save, animals:animalRegistry, arrivals: ARRIVALS, starterSpecies, habitat, audio, formatMoney:minor => walletCurrency.format(minor),
        onBack:back ?? (() => { closeOverlay(); syncWorld(); refreshPhaseOffer(); }),
        dayNumber: day.dayNumber,
        onMeet: animalId => {
          closeOverlay();
          void world.walkTo('guinea-bench').then(arrived => {
            if (arrived && !sessionDisposed && !activeOverlay) petOrExplain(animalId);
          });
        },
        planned: Object.keys(save.homeSites ?? {}).find(key => !farm.bySpecies.has(key)),
        onPlan: def => openOverlay(createHomePlan({
          formatMoney: walletCurrency.format,
          def, farm, reserved: save.homeSites, audio, onBack: () => showAnimalHomes(habitat, back),
          onChoose: site => {
            save = { ...save, homeSites: { ...save.homeSites, ...farm.sites, [def.speciesId]: site } };
            runGuarded('plan-home', () => persistWorld());
            showAnimalHomes(habitat, back);
          },
        })),
        onBuildHutch: def => openOverlay(createHomePlan({
          formatMoney: walletCurrency.format,
          def, farm, reserved: save.homeSites, audio, onBack: () => showAnimalHomes(habitat, back),
          onChoose: site => {
            const built = buildStarterHutch(save, day.dayNumber, def);
            if (built === save) return;
            save = { ...built, homeSites: { ...save.homeSites, ...farm.sites, [def.speciesId]: site } };
            day = addHomeChores(day, def);
            syncWorld();
            showAnimalHomes(def.habitat, back);
            deliverFeedbackKeys(['hutch.welcome'], {});
            runGuarded('save-starter-hutch', () => persistWorld());
          },
        })),
        onBuild: def => openPondOffer(def, () => showAnimalHomes(habitat, back)),
      }));
    }

    function openVisitorJobs(): void {
      const visit = day.gateVisit;
      if (day.phase !== 'gatesOpen' || !visit) return;
      const leave = () => { closeOverlay(); syncWorld(); refreshPhaseOffer(); };
      const parts = uiOverlay({titleKey:'hud.chores',audio,onExit:leave});
      const note = document.createElement('p');
      note.setAttribute('role','status');
      parts.body.append(note);
      if (day.heldScrap) parts.body.append(uiButton({ key: 'sweep.bin', audio, onPress: () => {
        leave();
        if (day.heldScrap) updateScrap({ ...day, heldScrap: undefined }, 'sweep.binned');
      } }));
      const unprogrammed = farm.items.find(it => it.itemId === 'dec-sweeper' && !save.inventory.programmedSweepers?.includes(it.instanceId));
      if (unprogrammed) parts.body.append(uiButton({ key: 'helpers.program', audio,
        onPress: () => programSweeper(unprogrammed.instanceId) }));
      if (day.volunteerWater) {
        parts.body.append(uiIconLabel({ key: day.visitorWaterDone ? (carrier ? 'factory.thanks' : 'helpers.thanks') : (carrier ? 'factory.roundStart' : 'helpers.water'), audio, tag: 'p' }));
      } else if (!day.visitorWaterDone && (carrier || save.reputationStars >= 3)) {
        parts.body.append(uiButton({ key: carrier ? 'factory.invite' : 'helpers.invite', audio, onPress: () => {
          day = { ...day, volunteerWater: true };
          leave();
          deliverFeedbackKeys([carrier ? 'factory.roundStart' : 'helpers.water'], {});
          runGuarded('invite-volunteer', () => persistWorld());
        } }));
      }
      for (const [id,key,doneKey,done] of [
        ['tidy-paths','session.optional.tidy','sweep.done',day.pathTidied],
        ['top-up-water','session.optional.water','gates.waterDone',day.visitorWaterDone],
      ] as const) {
        if (id === 'top-up-water' && day.volunteerWater) continue;
        if (id === 'tidy-paths' && !unswept(day).length) {
          parts.body.append(uiIconLabel({key:'sweep.clear',audio,tag:'p',iconId:'tick-circle'}));
          continue;
        }
        if (done) parts.body.append(uiIconLabel({key:doneKey,audio,tag:'p',iconId:'tick-circle'}));
        else parts.body.append(uiButton({key,audio,onPress:() => {
          leave();
          runOptionalTask(id);
          if (id === 'top-up-water') openVisitorJobs();
        }}));
      }
      parts.body.append(uiButton({ key: 'garden.title', audio, onPress: () => openGarden(openVisitorJobs) }));
      const picnic = picnicOffer(openVisitorJobs);
      if (picnic) parts.body.append(uiButton({ key: picnic.key, audio, onPress: picnic.open }));
      for (const job of packingJobs(openVisitorJobs)) {
        parts.body.append(uiButton({ key: job.key, audio, onPress: job.open }));
      }
      const box = uiButton({key:'shell.interact.settle',audio,onPress:() => {
        leave();
        runGuarded('start-settlement',() => startSettlement());
      }});
      parts.body.append(box);
      const refresh = () => {
        const left = visitTimeLeft(visit,clock.nowUtcMs());
        box.disabled = left > 0;
        note.textContent = t(!left ? 'gates.boxReady' : day.gateOpen === false ? 'gates.visitPaused' : 'gates.visitJobs');
      };
      refresh();
      const remaining = visitTimeLeft(visit,clock.nowUtcMs());
      const timer = remaining && day.gateOpen !== false ? window.setTimeout(refresh,remaining + 20) : 0;
      openOverlay({el:parts.root,destroy:() => { clearTimeout(timer); parts.root.remove(); }});
    }

    function stallProjectAvailable(): boolean {
      return !!save.eggStall || day.chores.some(c => c.status === 'done') || day.dayNumber > 1;
    }

    function projectAction(): string {
      return save.eggStall ? 'project.' + save.eggStall.stage : 'project.start';
    }

    function leaveStallProject(): void {
      closeOverlay();
      if (day.phase === 'morning' && !readyForVisitors(day)) openCareBoard();
      else syncWorld();
    }

    function openStallProject(): void {
      const project = save.eggStall;
      const parts = uiOverlay({ titleKey: 'project.title', audio, onExit: leaveStallProject, exitKey: 'project.jobs' });
      const noteKey = project ? {signed:collectedOrders(project) ? 'project.nextCustomer' : 'project.packNote', packed:'project.stockNote',
        stocked:stockedStallNote(day), collected:'project.thanks'}[project.stage] : 'project.pick';
      if (project) parts.body.append(uiIconLabel({key: 'project.' + project.sign, audio, tag:'h3'}));
      const status = document.createElement('div');
      status.append(uiIconLabel({key:noteKey, audio, tag:'p'}));
      parts.body.append(status);
      const advance = async (next: EggStallProject) => {
        if (parts.root.inert) return;
        parts.root.inert = true;
        const previous = save.eggStall;
        save = { ...save, eggStall: next };
        try {
          await persistWorld();
        } catch {
          save = { ...save, eggStall: previous };
          parts.root.inert = false;
          parts.body.append(uiIconLabel({key:'care.board.saveFailed', audio, tag:'p'}));
          return;
        }
        syncWorld();
        openStallProject();
      };
      const anotherOrder = () => {
        const current = save.eggStall;
        if (current?.stage === 'collected') void advance({
          sign: current.sign, stage: 'signed', ordersCollected: collectedOrders(current),
        });
      };
      const nextOrderButton = () => uiButton({key:'project.anotherOrder', audio, onPress:anotherOrder});
      if (!project) {
        for (const sign of ['sun', 'clover'] as const) {
          parts.body.append(uiButton({key:'project.' + sign, audio, onPress:() => void advance({sign, stage:'signed'})}));
        }
      } else if (project.stage === 'signed') {
        const resume = project.orderResume ?? (day.resumePoint?.project === 'egg-stall' ? day.resumePoint : undefined);
        if (resume) {
          parts.body.append(uiButton({key: 'project.signed', audio, onPress: () => packStallOrder(resume)}));
        } else {
          for (const size of EGG_BOXES) {
            parts.body.append(uiButton({
              key: size === 6 ? 'project.halfOrder' : 'project.dozenOrder', audio,
              onPress: () => packStallOrder(undefined, size),
            }));
          }
        }
      } else if (project.stage === 'packed') {
        parts.body.append(uiButton({key:'project.packed', audio, onPress:() => void advance({...project, stage:'stocked'})}));
      }
      if (project?.stage === 'collected') parts.body.append(nextOrderButton());
      // A visitor can arrive while the keeper is looking at the stocked stall.
      // Keep the current panel and its keyboard focus when the message changes.
      if (project?.stage === 'stocked') parts.root.addEventListener('stall-collected', () => {
        status.replaceChildren(uiIconLabel({key:'project.thanks', audio, tag:'p'}));
        parts.body.append(nextOrderButton());
      }, {once:true});
      openOverlay({el: parts.root, destroy: () => parts.root.remove()});
    }

    function readyForGroupedOrder(): boolean {
      return Object.entries(learner.atoms).some(([id, a]) => /^(mult|div)\./.test(id)
        && a.support.independentSuccesses >= 2);
    }

    function packStallOrder(resume?: ResumePoint, size: EggBox = 6): void {
      const project = save.eggStall;
      if (project?.stage !== 'signed') return;
      const { fact, template } = stallOrder(project, size, readyForGroupedOrder());
      const intent = resume?.intent ?? adhocIntent(fact, 'choreRequired');
      let task = resume?.taskInstance;
      if (!task) {
        const snapshot = worldSnapshot('chicken-coop');
        const orders = new DeterministicTaskGenerator({
          templates: [template], animals: animalRegistry, currencies: currencyRegistry, resolveString,
        }, APP_VERSION);
        const candidate = orders.buildFromFallback(template, 0, intent, snapshot);
        if (!candidate || !matchesRequestedFact(candidate, intent.atomId)) return;
        const checked = orders.validate(candidate, snapshot);
        if (checked.ok) task = mintValidated(candidate, checked);
      }
      if (!task) return;
      const order = task;
      closeOverlay();
      mountMinigame(order, intent, result => {
        if (!result.mathematicallyCorrect) { openStallProject(); return; }
        const boxSize = (order.variables.groupSize ?? order.variables.capacity) === 12 ? 12 : 6;
        save = { ...save, eggStall: {...project, boxSize, orderResume:undefined, stage:'packed'} };
        runGuarded('pack-stall-order', async () => {
          await persistWorld();
          await recordActivity(order, result, intent, true);
          syncWorld();
          openStallProject();
        }, () => { syncWorld(); openStallProject(); });
      }, {eggOrder:true, resumePoint:resume, onDeclined:() => { save = {...save, eggStall:{...project, orderResume:undefined, stage:'signed'}}; openStallProject(); }});
    }

    function guideToGate(justFinished = false): void {
      hud?.setObjectiveHint('shell.hud.gatesReady');
      const remind = !save.hideGateReminder && !day.gateReminderSeen;
      if (justFinished || remind) openCareBoard(remind);
    }

    function leaveBoardForGate(walk: boolean, hide: boolean): void {
      if (hide) save = { ...save, hideGateReminder: true };
      day = { ...day, gateReminderSeen: true };
      closeOverlay();
      syncWorld();
      hud?.setObjectiveHint('shell.hud.gatesReady');
      runGuarded('gate-reminder', () => persistWorld());
      if (walk) void world.walkTo('gate').then(arrived => {
        if (arrived && !sessionDisposed && !activeOverlay) requestOpenGates();
      });
    }

    // ---- phases ----
    /**
     * The gates do not swing on their own: the keeper walks to them and
     * opens them, and the FIRST time that ever happens on this farm the
     * arrangement gets explained — everyone comes in free, the value box is
     * theirs to use or ignore, and the game itself works the same way.
     * Once per farm, then never again (persisted on the save).
     */
    function requestOpenGates(): void {
      if (day.phase !== 'morning' || !readyForVisitors(day)) return;
      if (save.valueTalkSeen) {
        runGuarded('open-gates', () => openGates(), () => syncWorld());
        return;
      }
      const api = createGateWelcome({
        audio,
        onOpen: () => {
          closeOverlay();
          save = { ...save, valueTalkSeen: true };
          runGuarded('open-gates', () => openGates(), () => syncWorld());
        },
      });
      openOverlay(api);
    }

    /**
     * Work the gate during the trading day: closed, no new visitors arrive,
     * and anyone still in the park lets themselves out through it. Reopening
     * lets the rest of the day's visitors come in. Purely the child's call —
     * it ends nothing, and the day is settled at the value box as always.
     */
    function setGateOpen(open: boolean): void {
      if (day.phase !== 'gatesOpen' && day.phase !== 'settlement') return;
      if ((day.gateOpen !== false) === open) return;
      const gateVisit = day.gateVisit && latchGateVisit(day.gateVisit,open,clock.nowUtcMs());
      day = { ...day, gateOpen: open, gateVisit };
      cue.gate();
      if (!open) captions.caption('hud.gate.leaving');
      runGuarded('gate-latch', () => persistWorld(), () => syncWorld());
      syncWorld();
      refreshPhaseOffer();
    }

    async function openGates(): Promise<void> {
      if (day.phase !== 'morning' || !readyForVisitors(day)) return;
      day = director.advancePhase(day); // -> gatesOpen
      day = { ...day, gateOpen: true, pathBinned: [], pathDrops: [], pathSites: {}, heldScrap: undefined, pathLitterInPan: [], pathTidied: false };
      day = { ...day, gateVisit:startGateVisit(day,save,shopItems,clock.nowUtcMs()) };
      syncWorld();
      hud?.setObjectiveHint('shell.hud.visitorsAbout');
      // Phase boundary: a closure offer when the pattern reads ready,
      // otherwise the gatesOpen optional-task/free-play offer.
      if (!maybeOfferClosure()) refreshPhaseOffer();
      await persistWorld();
    }

    // ---- session-director offers (motivation D5/D6) ----
    /**
     * gatesOpen offer chip: ONE offer at a time from the director's menu —
     * the optional tasks first; free play once the experience cap has made
     * them quiet. Declining just hides the chip; the director's caps decide
     * what is promoted next time. Sparse by design: no other phase shows an
     * offer chip (their offers are the world routes themselves).
     */
    function refreshPhaseOffer(): void {
      if (!hud || activeOverlay || activeMinigame) return;
      if (day.phase !== 'gatesOpen') {
        hud.setOffer(null);
        return;
      }
      if (save.unlockedSpecies.includes('guinea-pig') && day.gateOpen !== false) {
        for (const species of ['guinea-pig', 'rabbit'] as const) {
          const plan = species === 'rabbit' ? day.rabbitTurns : day.guineaTurns;
          if (plan && plan.elapsed >= plan.total) continue;
          hud.setOffer({labelKey:species === 'rabbit' ? 'turns.rabbitAction' : 'turns.action',iconId:'hand',
            onPress:() => {
              void world.walkTo(holdingBenches[species].id).then(arrived => {
                if (arrived && !sessionDisposed && !activeOverlay) openVisitorTurns(species);
              });
            }, onDecline:() => hud?.setOffer(null)});
          return;
        }
      }
      const offers = director
        .currentOffers(day)
        .filter((o) => o.kind === 'optionalTask' || o.kind === 'freePlay');
      const best = [...offers].sort((a, b) => b.utility - a.utility)[0];
      if (!best) {
        hud.setOffer(null);
        return;
      }
      hud.setOffer({
        labelKey: best.labelKey,
        iconId: catalogue[best.labelKey]?.iconId ?? 'hand',
        onPress: () => {
          if (best.kind === 'optionalTask' && best.activityId) runOptionalTask(best.activityId);
          else hud?.setOffer(null); // free play: the invitation is the offer
        },
        onDecline: () => hud?.setOffer(null),
      });
    }

    /** Optional care while visitors are on the farm. */
    function runOptionalTask(activityId: string, volunteer = false): void {
      if (activityId === 'tidy-paths') {
        const litter = unswept(day);
        if (!litter.length || activeOverlay) return;
        hud?.setChoreMode(true);
        const activity = createPathSweep({
          audio, litter, reducedMotion: prefsStore.get().reducedMotion,
          onCollect: ids => {
            day = sweepScraps(day, ids);
            if (day.pathTidied && day.phase === 'gatesOpen') {
              day = recordOptionalTask(setCleanliness(day, day.cleanliness + feel.shell.optionalTidyCleanlinessGain));
            }
            cue.ui();
            runGuarded('sweep-progress', () => persistWorld());
          },
          onClose: () => {
            hud?.setChoreMode(false);
            closeOverlay();
            syncWorld();
            if (day.phase === 'morning') openCareBoard(readyForVisitors(day));
            else refreshPhaseOffer();
          },
        });
        openOverlay(activity);
        const view = world.openPathSweep();
        if (view) activity.start(view);
        else { hud?.setChoreMode(false); closeOverlay(); refreshPhaseOffer(); }
        return;
      } else if (activityId === 'top-up-water') {
        if (day.phase !== 'gatesOpen' || day.visitorWaterDone || !!day.volunteerWater !== volunteer) return;
        save = applyWateringCare(save);
        for (const animal of animalRegistry.filter(a => save.unlockedSpecies.includes(a.speciesId))) {
          world.showChoreOutcome(animal.habitat,'watered');
        }
        day = { ...day, visitorWaterDone: true };
        if (!volunteer) day = recordOptionalTask(day);
        hud?.setObjectiveHint(volunteer ? (carrier ? 'factory.thanks' : 'helpers.thanks') : 'gates.waterDone');
      } else {
        return;
      }
      cue.ui();
      syncWorld();
      runGuarded('optional-task', () => persistWorld());
      refreshPhaseOffer(); // past the cap the selector stops promoting these
    }

    /**
     * Closure offers (healthy stop, D6/D11): consulted at phase boundaries
     * only, capped per day by the director. Accepting stops instantly
     * (save → lobby, no dialogue after); declining returns to the phase's
     * normal offers with no consequence.
     */
    function maybeOfferClosure(): boolean {
      if (!hud || !director.shouldOfferClosure(day, motivation)) return false;
      day = noteClosureOffered(day);
      hud.setOffer({
        labelKey: 'session.closure.offer',
        iconId: catalogue['session.closure.offer']?.iconId ?? 'moon',
        onPress: () => {
          runGuarded(
            'closure-stop',
            async () => {
              await persistWorld();
              disposeSession();
              await showLobby();
            },
            () => {
              disposeSession();
              void showLobby();
            },
          );
        },
        onDecline: () => refreshPhaseOffer(),
      });
      return true;
    }

    async function startSettlement(): Promise<void> {
      if (day.phase !== 'gatesOpen') return;
      // The phase does NOT advance on entry — only on confirm. Leaving the
      // overlay (back button, pause) keeps the day in gatesOpen with the
      // value box re-openable, so settlement can never become a one-way
      // trap. The settlement itself rebuilds deterministically from the
      // day's visitor seed on re-entry.
      // Who came, and what each of them did. Only the non-zero contributions
      // become coins in the box; the visitors who left nothing are reported
      // on the overlay, because that is the arrangement, not a shortfall.
      const visit = day.gateVisit;
      if (!visit) return;
      if (visitTimeLeft(visit,clock.nowUtcMs()) > 0) { openVisitorJobs(); return; }
      const turnout = visit.turnout;
      // Today's visitors' coins plus any left uncounted from an earlier day.
      const payments = valueBoxMinor(day);
      const carriedOver = (day.boxCarryMinor?.length ?? 0) > 0;
      const chosenTier = settlementTierFor(
        learnerModel.masteryTier('totalling', learner),
        // G-14: grouped ("5 × 50p") only once some multiplication is secure —
        // totalling fluency alone can be pure counting-on.
        multReadyFor(learnerModel, learner, multFactAtomIds),
      );
      const yesterday = save.totalsHistory.at(-1)?.totalMinor ?? null;
      // The grouped/stretch tiers embed a totalling task built FROM the day's
      // real payment groups (stretch: the real yesterday comparison when one
      // exists), so the task totals the true takings.
      const slotIntent = adhocIntent('money.total.grouped', 'settlement');
      let slotTask: ValidatedTaskInstance | null = null;
      if (chosenTier !== 'counting') {
        try {
          slotTask = buildSettlementSlotTask({
            settlement: buildSettlement(payments, chosenTier, yesterday),
            yesterdayTotalMinor: yesterday,
            dayNumber: day.dayNumber,
            intent: slotIntent,
            world: worldSnapshot(),
            currencies: currencyRegistry,
            resolveString,
            generatorBuild: APP_VERSION,
          });
        } catch {
          slotTask = null;
        }
        // N-81: when the real takings cannot be asked about, the child counts
        // the real coins instead. A sampled sum (it once asked for £10 while
        // £2 went into the wallet) is never put in front of the box.
        if (!slotTask) void evidenceStore.logDefect('settlement-task', 'no takings task; counting the coins instead');
      }
      const tier = slotTask ? chosenTier : 'counting';
      const settlement = buildSettlement(payments, tier, yesterday);
      day = { ...day, settlement };
      syncWorld();

      const api = createSettlementOverlay({
        state: settlement,
        currency: walletCurrency,
        audio,
        tapToPlace: prefsStore.get().tapToPlace,
        nowMs: () => clock.monotonicMs(),
        turnout,
        carriedOver,
        onConfirm: () => {
          runGuarded(
            'settlement-confirm',
            async () => {
              if (day.phase !== 'gatesOpen' || day.settlement?.completed) return;
              const surfaced = surfaceStandingDiscrepancies(save.wallet);
              if (surfaced.surfaced.length > 0) {
                api.showDiscrepancy({ amount: walletCurrency.format(surfaced.surfaced[0]!.amountMinor) });
              }
              const done = completeSettlement(surfaced.wallet, settlement);
              save = {
                ...save,
                wallet: done.wallet,
                // The day counter is its own field now (G-12); the array is a
                // recent window, trimmed so it can never grow without bound.
                daysCompleted: (save.daysCompleted ?? save.totalsHistory.length) + 1,
                totalsHistory: [
                  ...save.totalsHistory,
                  { day: day.dayNumber, totalMinor: done.settlement.totalMinor },
                ].slice(-feel.parentDetail.totalsHistoryKeepEntries),
              };
              // The day's takings are the denominator of "what share of this
              // did the child choose to spend in the shop" at settle-up time.
              writePledge(recordTakings(pledge, done.settlement.totalMinor));
              const husbandry = visit.careScore;
              const rep = updateReputation(save.reputationRolling, husbandry);
              save = { ...save, reputationRolling: rep.rolling, reputationStars: rep.stars };
              // The carried coins are in this count now: never again.
              day = { ...day, settlement: done.settlement, boxCarryMinor: undefined };
              day = director.advancePhase(day); // gatesOpen -> settlement (totalled)
              day = director.advancePhase(day); // settlement -> spendSave
              cue.correct();
              closeOverlay();
              syncWorld();
              finishDay();
              await persistWorld();
            },
            () => {
              closeOverlay();
              syncWorld();
              hud?.setObjectiveHint('economy.settlement.objective');
            },
          );
        },
        onExit: () => {
          // Still gatesOpen: the value box stays interactable for another go.
          closeOverlay();
          hud?.setObjectiveHint('economy.settlement.objective');
          refreshPhaseOffer();
        },
      });
      openOverlay(api);

      // The task built above, mounted in the slot under the cards.
      if (slotTask) {
        const intent = slotIntent;
        const instance = slotTask;
        mountSlotTask(
          api.taskSlot,
          instance,
          intent,
          () => api.setConfirmEnabled(true),
          () => {
            // Leaving the embedded task leaves the value box. The day is
            // still gatesOpen and the box re-opens for another go —
            // Confirm never lights up without the totalling.
            closeOverlay();
            hud?.setObjectiveHint('economy.settlement.objective');
            refreshPhaseOffer();
          },
        );
        api.setConfirmEnabled(false);
      }
    }

    /** Mounts a numeric task inside an overlay slot (settlement/wholesaler). */
    function mountSlotTask(
      slot: HTMLElement,
      instance: ValidatedTaskInstance,
      intent: TaskIntent,
      onCorrect: () => void,
      onLeave: () => void,
    ): void {
      const mod = minigameRegistry.get(String(instance.minigameId)) ?? minigameRegistry.get('numeric');
      if (!mod) {
        onCorrect();
        return;
      }
      const route = accessRouteFor(instance);
      // The till only ever asks an amount (its takings, or the difference
      // from yesterday), always in the wallet's currency.
      const host: MinigameHost = {
        root: slot,
        answerCurrency: walletCurrency,
        audio,
        cues: cue,
        t,
        reducedMotion: route.reducedMotion,
        hideHintOffers: save.hideActivityHintOffers,
        suppressHintOffers: () => {
          save = { ...save, hideActivityHintOffers: true };
          runGuarded('hide-hint-offers', () => persistWorld());
        },
        tapToPlace: route.inputMode === 'tapToPlace',
      };
      const handle = mod.mount(instance, host, {
        onCommit: (result) => {
          let finished = false;
          const finish = (): void => {
            if (finished) return;
            finished = true;
            handle.destroy();
            slot.textContent = '';
            onCorrect();
          };
          runGuarded(
            'slot-task-complete',
            async () => {
              await recordActivity(instance, result, intent, true);
              if (result.mathematicallyCorrect) cue.correct();
              finish();
            },
            // Never leave the child stuck behind a disabled confirm.
            finish,
          );
        },
        onRetryHelp: () => { void handle.feedback.demonstrateStep(); },
        onErrorClassified: (code) => {
          // Motor snaps / random-search are never maths errors — no retry cue.
          if (code !== 'MOTOR_MISDROP' && code !== 'RANDOM_SEARCH') cue.gentleRetry();
        },
        onHintRequested: () => handle.feedback.prompt('feedback.ladder.conceptual-prompt', instance.promptSlots),
        // Exiting the embedded task must NOT count as completing it.
        onExit: () => {
          handle.destroy();
          slot.textContent = '';
          onLeave();
        },
        // Declining the embedded task leaves like an exit, but the decline is
        // recorded as evidence first (G-13) — unscored, never a wrong answer.
        onDecline: (result) => {
          let left = false;
          const leave = (): void => {
            if (left) return;
            left = true;
            handle.destroy();
            slot.textContent = '';
            onLeave();
          };
          runGuarded(
            'slot-task-decline',
            async () => {
              try {
                await recordActivity(instance, result, intent, false);
              } catch (err) {
                void evidenceStore.logDefect(
                  'decline-record',
                  err instanceof Error ? `${err.name}: ${err.message}` : String(err),
                );
              }
              leave();
            },
            leave,
          );
        },
      });
    }

    // ---- spend/save ----
    // Retire the visitor's tray in the same write as its evidence. A
    // restart before the shop reopens cannot present a completed turn again.
    function finishVisitorTurn(): WorldSave {
      save = withVisitorTurn(save, day);
      return { ...save, lastPlayedUtc: clock.nowUtcMs() };
    }

    /** The wallet and layout shortcuts both leave the day open. */
    function openShop(opts: { standalone?: boolean; arrange?: boolean } = {}): void {
      const waiting = opts.arrange ? null : visitorTurn(plan, day, save.shopChange, walletCurrency.code);
      const countChange = waiting ? () => {
        const task = waiting.resumePoint?.taskInstance ?? generateFor(waiting.intent, 'shop');
        if (task.templateId !== 'derive-count-up' || task.intent.atomId !== countUp) return;
        closeOverlay();
        const back = () => openShop(opts);
        mountMinigame(task, task.intent, result => {
          runGuarded('visitor-change', async () => {
            // As in a purchase, leave the slot untouched on exit or decline.
            const scored = !result.workedSolutionShown;
            const intent = scored
              ? scopedMoneyIntent(id => id === countUp, task.intent.purpose, () => countUp, task.intent)
              : task.intent;
            await recordActivity({ ...task, intent }, result, intent, scored, finishVisitorTurn());
            await persistWorld();
            back();
          }, back);
        }, { resumePoint: waiting.resumePoint, onShopPause: back, onDeclined: back });
      } : undefined;
      const api = createShopOverlay({
        onCountChange: countChange,
        items: opts.arrange ? shopItems.filter(i => i.category !== 'costume') : shopItems,
        arrange: opts.arrange,
        onMove: item => openFarmEditor(item.itemId),
        reputationStars: save.reputationStars,
        movableIds:(save.inventory.placedItems ?? []).map(item => item.itemId),
        ownedIds: save.inventory.owned,
        walletMinor: save.wallet.balanceMinor,
        currency: walletCurrency,
        audio,
        clock,
        tapToPlace: prefsStore.get().tapToPlace,
        outfit: outfitFromInventory(save.inventory),
        look: profile.keeperLook,
        reducedMotion: prefsStore.get().reducedMotion,
        placedItemIds: [
          ...(save.inventory.placedItems ?? []).map((p) => p.itemId),
          ...Object.keys(save.inventory.placedDecorations),
        ],
        onPlaceOwned: (item) => {
          closeOverlay();
          openFarmEditor(item.itemId);
        },
        requestPurchaseTask,
        onPurchase: (item, result, task) => {
          runGuarded(
            'shop-purchase',
            async () => {
              if (task) await recordPurchaseTask(task, result);
              const outcome = purchase(save.wallet, item.priceMinor, walletCurrency);
              if (!outcome.ok) return;
              cue.purchase();
              // The child directing part of the household's value: recorded
              // so the settle-up can say what share was their choice — and
              // that it was never a separate charge.
              writePledge(recordShopSpend(pledge, item.priceMinor));
              save = {
                ...save,
                wallet: outcome.wallet,
                // What was bought, and when, for the grown-ups' area — the
                // price actually debited (item.priceMinor), never tendered.
                purchaseLog: recordPurchase(
                  save.purchaseLog ?? [],
                  shopPurchaseRecord(item.itemId, item.priceMinor, day.dayNumber, clock.nowUtcMs()),
                  feel.parentDetail.purchaseLogMax,
                ),
                inventory: {
                  ...save.inventory,
                  owned: [...save.inventory.owned, item.itemId],
                  // A new costume goes straight on (its slot composes with
                  // whatever else the keeper is wearing) — buying something
                  // and seeing nothing happen is the failure mode here.
                  ...(item.category === 'costume' && item.costumeSlot
                    ? {
                        equippedOutfit: {
                          ...outfitFromInventory(save.inventory),
                          [item.costumeSlot]: item.itemId,
                        },
                      }
                    : {}),
                },
              };
              api.setWallet(save.wallet.balanceMinor);
              syncWorld();
              await persistWorld();
              // An item already belongs to this keeper even if they leave
              // before choosing its spot. Never reopen a shop they have left.
              if (item.category !== 'costume' && activeOverlay === api) openFarmEditor(item.itemId);
            },
            () => {
              api.setWallet(save.wallet.balanceMinor);
              syncWorld();
            },
          );
        },
        onExit: () => {
          closeOverlay();
          if (opts.arrange) openFarmEditor(undefined, 'items');
          else if (!opts.standalone) offerDayEnd();
        },
      });
      openOverlay(api);
    }

    function programSweeper(instanceId: string): void {
      const exit = () => { closeOverlay(); refreshPhaseOffer(); };
      openOverlay(createRobotProgram({
        audio, reducedMotion: prefsStore.get().reducedMotion, seed: hash32(instanceId),
        onExit: exit,
        onProgrammed: () => {
          const programmedSweepers = [...new Set([...(save.inventory.programmedSweepers ?? []), instanceId])];
          save = { ...save, inventory: { ...save.inventory, programmedSweepers } };
          exit();
          syncWorld();
          deliverFeedbackKeys(['helpers.ready'], {});
          runGuarded('program-sweeper', () => persistWorld());
        },
      }));
    }

    // ---- whole-farm layout ----

    function openFarmEditor(itemId?: string, startTab?: 'items', instanceId?: string): void {
      if (sessionDisposed || activeMinigame || muckSceneActive || farmTaskActive || choreInFlight) return;
      closeOverlay();
      const view = world.beginFarmEdit();
      let displayed = farm;
      const paint = (next: FarmPlan, redrawGround: boolean) => {
        displayed = next;
        if (redrawGround) {
          currentInteractable = null;
          world.setFarmPlan(next);
          syncWorld(next);
        } else world.setPlacedItems(next.items);
      };
      const editor = createFarmEditor({
        audio, view, initial: farm, owned: save.inventory.owned, itemId, instanceId, startTab,
        newInstance: id => 'pi-' + id + '-' + clock.nowUtcMs(),
        canShop: day.phase !== 'morning' || readyForVisitors(day),
        onPreview: paint,
        onExit: (next, shop) => {
          const changed = next && next !== farm;
          let needsProgram: string | undefined;
          if (next && changed) {
            const programs = [...(save.inventory.programmedSweepers ?? [])];
            for (const it of next.items) {
              if (it.itemId !== 'dec-sweeper' || farm.items.some(old => old.instanceId === it.instanceId)) continue;
              const stored = programs.findIndex(id => !next.items.some(current => current.instanceId === id));
              if (stored >= 0) programs[stored] = it.instanceId;
              else needsProgram ??= it.instanceId;
            }
            farm = next;
            save = {
              ...save,
              farmLayout: next.layout,
              homeSites: { ...save.homeSites, ...next.sites },
              inventory: { ...save.inventory, placedItems: next.items, programmedSweepers: programs },
            };
          }
          closeOverlay();
          syncWorld();
          refreshPhaseOffer();
          if (changed) runGuarded('farm-layout', () => persistWorld());
          if (shop) openShop({ standalone: true, arrange: true });
          else if (needsProgram) programSweeper(needsProgram);
          else if (itemId && !farm.items.some(it => it.itemId === itemId)) captions.caption('shell.place.putAwayDone');
        },
      });
      eveningWash.el.hidden = true;
      guideBubble.el.inert = true;
      openOverlay({
        el: editor.el,
        destroy() {
          // No editor draft goes into a page-hide, night or other session save.
          if (!sessionDisposed && displayed !== farm) paint(farm, groundChanged(displayed, farm));
          editor.destroy();
          eveningWash.el.hidden = false;
          guideBubble.el.inert = false;
        },
      });
    }

    /**
     * Over/under-ordering routes through the tiered-consequence model
     * (farm-park-game-design.md §4.5/§4.6): learning → nothing (the rate task catches it
     * kindly), consolidating → a nudge soon after, fluent → the order simply
     * stands and the barn stacking / short store is discovered in the world.
     */
    function applyOrderConsequences(
      lines: readonly { itemKind: string; quantity: number }[],
      atomId: AtomId,
    ): void {
      const tier = learnerModel.masteryTier(skillTagFor(atomId), learner);
      for (const line of lines) {
        const item = wholesalerItems.find((w) => w.itemKind === line.itemKind);
        const def = item?.species
          ? animalRegistry.find((a) => a.speciesId === item.species)
          : undefined;
        if (!def || !save.unlockedSpecies.includes(def.speciesId)) continue;
        const have = save.inventory.supplies[line.itemKind] ?? 0;
        const needed = dailyBagsNeeded(def, save);
        const projected = have + line.quantity;
        const kind =
          projected >= needed + feel.consequences.hayStackVisibleAt
            ? ('over-order' as const)
            : projected < needed
              ? ('under-order' as const)
              : null;
        if (!kind) continue;
        const event = planConsequence(tier, {
          kind,
          itemKind: line.itemKind,
          quantityDelta: projected - needed,
          discrepancyId: `${kind}-${day.dayNumber}-${line.itemKind}`,
        });
        if (event && event.tier === 'consolidating') {
          day = economy.enqueueConsequence(day, event);
        }
        // Fluent: stands until noticed — the delivery itself creates the
        // visible surplus/shortfall; nothing extra to apply here.
      }
    }

    function packingJobs(back: () => void) {
      return goods.filter(kind => batchFor(save, day, kind)).map(kind => ({
        key: 'goods.' + kind,
        open() {
          const batch = batchFor(save, day, kind);
          if (!batch) return;
          const { priceMinor } = feel.produce[kind];
          openOverlay(createPacking({
            audio, kind, batch, price: walletCurrency.format(priceMinor), onBack: back,
            onPack() {
              save = packOne(save, day, kind);
              runGuarded('pack-goods', () => persistWorld());
              return save.batches![kind]!;
            },
            onSell() {
              closeOverlay();
              trade(kind, batch.quantity, priceMinor, () => {
                const sold = sellBatch(save, kind);
                if (sold === save) return;
                save = sold;
                cue.purchase();
                syncWorld();
                runGuarded('sell-goods', () => persistWorld());
                back();
                deliverFeedbackKeys(['goods.sold'], { amount: walletCurrency.format(batch.quantity * priceMinor) });
              }, back);
            },
          }));
        },
      }));
    }

    function trade(kind: Goods | 'eggs', quantity: number, priceMinor: number, completeSale: () => void, onDeclined?: () => void) {
      // The sale is pinned to THIS basket and THIS price board, and is
      // played like every other maths moment here — in the world, with
      // the commit as the commitment. When it cannot be built (a single
      // egg, a template that will not validate) the stall simply pays:
      // a child is never held at a locked door.
      let sale: ReturnType<typeof prepareProduceSale>;
      try {
        sale = prepareProduceSale({
          quantity, kind,
          priceMinor,
          dayNumber: day.dayNumber,
          world: worldSnapshot(),
          currencies: currencyRegistry,
          resolveString,
          generatorBuild: APP_VERSION,
        }, atom => adhocIntent(atom, 'wholesaler'),
          (match, atom) => scopedMoneyIntent(match, 'wholesaler', () => atom));
      } catch {
        sale = null;
      }
      if (!sale) {
        completeSale();
        return;
      }
      const { task, complete } = sale;
      mountMinigame(task, task.intent, (result) => {
        runGuarded(
          'stall-task-complete',
          async () => {
            if (result.completionState === 'completed' && result.finalResponse !== null) {
              const intent = complete();
              await recordActivity({ ...task, intent }, result, intent, true);
            }
            if (result.mathematicallyCorrect) cue.correct();
            completeSale();
          },
          // The sale must still complete when the evidence write fails.
          () => completeSale(),
        );
      }, { onDeclined });
    }

    /**
     * The egg stall — the produce half of the trade loop (economy/produce.ts).
     * Reached through the farm office whenever the basket has a full box in
     * it; the sale's multiplication is built from the chosen box and the
     * REAL price board, so the number the child works out is the number that
     * lands in the wallet. Walking away keeps the basket for tomorrow.
     */
    function openFarmStall(): void {
      const eggs = basketCount(save);
      if (eggs < EGG_BOXES[0]) {
        openWholesaler();
        return;
      }
      const priceMinor = eggPriceMinorFor(day.visitorSeed);
      const completeSale = (size: EggBox): void => {
        runGuarded(
          'stall-sell',
          async () => {
            save = sellEggBox(save, size, priceMinor);
            cue.purchase();
            hud?.setWallet(save.wallet.balanceMinor);
            deliverFeedbackKeys(['stall.sold'], {
              amount: walletCurrency.format(basketValueMinor(size, priceMinor)),
              left: basketCount(save),
            });
            syncWorld();
            await persistWorld();
            // The sale WAS this visit's rate moment — straight to the form.
            openWholesaler(true);
          },
          () => {
            syncWorld();
            openWholesaler(true);
          },
        );
      };

      const api = createFarmStall({
        eggs,
        pricePerEggMinor: priceMinor,
        currency: walletCurrency,
        audio,
        onSell: size => {
          closeOverlay();
          trade('eggs', size, priceMinor, () => completeSale(size));
        },
        onExit: () => {
          closeOverlay();
          deliverFeedbackKeys(['stall.keep'], {});
          offerDayEnd();
        },
      });
      openOverlay(api);
    }

    /**
     * @param rateTaskDone the visit already contained a rate moment (the egg
     *   stall's sale). One office visit asks one maths question, never two —
     *   a 10–15 minute day cannot afford a double gate on the same door.
     */
    function openWholesaler(rateTaskDone = false): void {
      // Diegetic order: the clerk's rate question first, then the order form.
      // The maths follows the scheduler (a due mult/div fact when one is due),
      // and the EVIDENCE is credited to the fact the generated task actually
      // asks — never a hardcoded atom.
      const provisional = rateTaskDone ? null : scopedMoneyIntent(
        (id) => /^(mult|div)\.fact\./.test(id),
        'wholesaler',
        wholesalerIntentAtom,
      );
      let task: ValidatedTaskInstance | null = null;
      try {
        task = provisional ? generateFor(provisional, 'wholesaler') : null;
      } catch {
        task = null;
      }
      const derivedAtom = task ? wholesalerAtomFor(task) : null;
      const intent =
        derivedAtom && derivedAtom !== provisional?.atomId
          ? adhocIntent(derivedAtom, 'wholesaler')
          : provisional;
      const openForm = (): void => {
        const api = createWholesalerOverlay({
          // Only supplies for species that live on this farm: a locked
          // species' feed never appears in the catalogue (duck feed arrives
          // with the pond). Registry rates drive the quantities as ever.
          items: wholesalerItems.filter(
            (w) => !w.species || save.unlockedSpecies.includes(w.species),
          ),
          audio,
          onCommitOrder: (lines) => {
            runGuarded(
              'wholesaler-order',
              async () => {
                applyOrderConsequences(lines, intent?.atomId ?? wholesalerIntentAtom());
                save = {
                  ...save,
                  inventory: {
                    ...save.inventory,
                    pendingDeliveries: [
                      ...save.inventory.pendingDeliveries,
                      ...lines.map((l) => ({
                        itemKind: l.itemKind,
                        quantity: l.quantity,
                        arrivesDay: day.dayNumber + 1,
                      })),
                    ],
                  },
                };
                closeOverlay();
                syncWorld();
                await persistWorld();
                offerDayEnd();
              },
              () => {
                closeOverlay();
                syncWorld();
                offerDayEnd();
              },
            );
          },
          onExit: () => {
            closeOverlay();
            offerDayEnd();
          },
        });
        openOverlay(api);
      };
      if (task && intent) {
        const t = task;
        mountMinigame(t, intent, (result) => {
          runGuarded(
            'wholesaler-task-complete',
            async () => {
              await recordActivity(t, result, intent, true);
              if (result.mathematicallyCorrect) cue.correct();
              openForm();
            },
            // The order form must open even when the evidence write fails.
            () => openForm(),
          );
        });
      } else {
        openForm();
      }
    }

    function offerDayEnd(): void {
      if (day.phase === 'dayComplete') {
        hud?.setObjectiveHint('day.rest.tomorrow');
        return;
      }
      if (day.phase !== 'spendSave') {
        // e.g. the wholesaler visited during gatesOpen: restore that
        // phase's offer chip instead of the day-end hint.
        refreshPhaseOffer();
        return;
      }
      hud?.setObjectiveHint('shell.hud.dayEndChoice');
    }

    /** `atUtc`: when the day was played — a day closed late is counted on its own date. */
    function completeDay(atUtc: number = clock.nowUtcMs()): void {
      if (day.phase !== 'spendSave') return;
      day = director.advancePhase(day); // -> dayComplete
      // Pocket money comes from the GUESTS, not from turning up: the day is
      // counted once, and with it what a typical day at this farm is worth,
      // so the takings the child actually counted can be measured against a
      // steady yardstick. Nothing is ever taken from anyone automatically.
      writePledge(
        accrueForPlayedDay(
          pledge,
          atUtc,
          day.gateVisit?.expectedMinor ?? expectedDailyTakingsMinor(day, save, shopItems),
        ),
      );
      // Long-term progression: milestones are checked once per completed day,
      // and an opened one is persisted with the same save below.
      checkMilestonesAtDayEnd();
    }

    /** The finished farm's standing note: free play now, new jobs tomorrow. */
    function restingFarmHint(spoken = false): void {
      hud?.setObjectiveHint('day.rest.tomorrow');
      if (spoken) {
        void audio.speak('day.rest.tomorrow');
        captions.caption('day.rest.tomorrow');
      }
    }

    function finishDay(): void {
      if (day.phase !== 'spendSave') return;
      const api = createDayComplete({
        hutchHint: save.starterHutch === 'planned'
          ? (day.dayNumber >= 3 ? 'hutch.stillReady' : day.dayNumber === 2 ? 'hutch.tomorrow' : 'hutch.promise')
          : undefined,
        totalMinor: day.settlement?.totalMinor ?? 0,
        // Display-only surface: the converted display currency.
        currency: displayCurrencyDef(currency),
        audio,
        onStay: () => {
          closeOverlay();
          syncWorld();
          hud?.setObjectiveHint('day.complete.freePlay');
        },
        onStop: () => {
          completeDay();
          runGuarded(
            'day-stop',
            async () => {
              await persistWorld();
              closeOverlay();
              disposeSession();
              await showLobby();
            },
            () => {
              // Even a failed save must still land the child in the lobby.
              closeOverlay();
              disposeSession();
              void showLobby();
            },
          );
        },
        // No "another day" here (N-56): a new farm day starts only when the
        // calendar date moves on, so today ends with stopping or staying.
      });
      openOverlay(api);
    }

    // ---- milestones & the expansion plot (long-term progression) ----
    /**
     * Day-end milestone check (curriculum D9). An opened milestone is
     * persisted on the save so unlock gating survives relaunches; the
     * celebration is milestone-only by design (ethics: celebrations are for
     * rare milestones, nothing else).
     */
    function checkMilestonesAtDayEnd(): void {
      for (const m of milestones) {
        if (save.openMilestones?.includes(m.id)) continue;
        const gated = animalRegistry.some(
          (d) =>
            d.unlockRequirements?.milestoneId === m.id &&
            !save.unlockedSpecies.includes(d.speciesId),
        );
        if (!gated) continue;
        const res = curriculum.checkMilestone(m, learner, [...itemStates.values()]);
        if (res.open) {
          save = { ...save, openMilestones: [...(save.openMilestones ?? []), m.id] };
        }
      }
    }

    /**
     * The expansion plot (duck capstone). The offer state machine is pure
     * (core/economy/expansion). Keep the requirements and the price visible
     * from the first visit. The build offer opens once the keeper has reached
     * the milestone and saved enough farm coins.
     */
    function interactExpansionPlot(): void {
      const duck = animalRegistry.find((d) => d.speciesId === 'duck');
      if (!duck?.unlockRequirements) {
        captions.caption('shell.world.expansionLocked');
        void audio.speak('shell.world.expansionLocked');
        return;
      }
      switch (expansionOfferState(save, duck)) {
        case 'unlocked':
          captions.caption('shell.world.expansionUnlocked');
          void audio.speak('shell.world.expansionUnlocked');
          return;
        case 'hidden':
        case 'saving':
          showAnimalHomes(duck.habitat);
          return;
        case 'purchasable':
          openPondOffer(duck);
          return;
      }
    }

    /**
     * The pond build offer: a calm invitation with the price, paid through
     * the same coin-tray path as any purchase (farm-park-game-design.md §5 — spending is
     * discretionary; leaving is a first-class exit). The coin build itself
     * is the money maths, recorded as a 'purchase' task like the shop's.
     */
    function openPondOffer(duck: (typeof animalRegistry)[number], onBack = closeOverlay): void {
      openOverlay(createHomePlan({ audio, def: duck, farm, reserved: save.homeSites, onBack,
        formatMoney: walletCurrency.format,
        onChoose: site => payForPond(duck, site),
      }));
    }

    function payForPond(duck: (typeof animalRegistry)[number], site: string): void {
      const req = duck.unlockRequirements;
      if (!req) return;
      const priceMinor = req.priceMinor;
      const question: PurchaseQuestion = { kind: 'pond', priceMinor };
      const task = requestPurchaseTask(question);

      const parts = uiOverlay({
        titleKey: 'shell.world.pondOffer.title',
        audio,
        onExit: () => closeOverlay(),
        exitKey: 'shell.world.pondOffer.leave',
      });
      parts.body.appendChild(
        uiIconLabel({
          key: purchasePrompts.pond,
          slots: { price: walletCurrency.format(priceMinor) },
          audio,
          tag: 'p',
        }),
      );

      const tray = createCoinTray({
        mode: 'build',
        denominationsMinor: walletCurrency.denominationsMinor,
        format: (m) => walletCurrency.format(m),
        audio,
        tapToPlace: prefsStore.get().tapToPlace,
        nowMs: () => clock.monotonicMs(),
        onChange: () => {
          buildBtn.disabled = false;
        },
      });
      const answer = createPaymentAnswer(question, walletCurrency, tray, audio, clock);
      parts.body.append(answer.el, tray.el);

      const buildBtn = uiButton({
        key: 'shell.world.pondOffer.build',
        kind: 'primary',
        audio,
        onPress: () => {
          if (!answer.check(tray.state().totalMinor)) return;
          const result = answer.result(task);
          const purchased = applyExpansionPurchase(save, duck, walletCurrency);
          closeOverlay();
          if (!purchased.ok) return; // stale offer (state machine re-checked)
          day = addHomeChores(day, duck);
          save = {
            ...purchased.save,
            homeSites: { ...save.homeSites, ...farm.sites, duck: site },
            // What was bought, and when, for the grown-ups' area — the exact
            // registry price applyExpansionPurchase just debited.
            purchaseLog: recordPurchase(
              purchased.save.purchaseLog ?? [],
              expansionPurchaseRecord(duck.speciesId, priceMinor, day.dayNumber, clock.nowUtcMs()),
              feel.parentDetail.purchaseLogMax,
            ),
          };
          cue.purchase();
          deliverFeedbackKeys(['shell.world.expansionUnlocked'], {});
          syncWorld();
          runGuarded(
            'pond-build',
            async () => {
              // The unlock lands first; the evidence write may fail alone.
              await persistWorld();
              if (task) await recordPurchaseTask(task, result);
            },
            () => syncWorld(),
          );
        },
      });
      buildBtn.disabled = true;
      parts.body.appendChild(buildBtn);

      openOverlay({
        el: parts.root,
        destroy: () => {
          tray.destroy();
          parts.root.remove();
        },
      });
    }

    /**
     * Pip, approached again — the same "equal choices" shape as day-complete
     * (dayComplete.ts): "Yes please" restarts the tour without re-locking
     * anything already open (restart() retains seenBeats); "Not now" simply
     * closes. Available any day, any phase — she never insists.
     */
    function openReplayAsk(): void {
      const parts = uiOverlay({ titleKey: 'onboarding.guide.name', audio });
      parts.body.appendChild(uiIconLabel({ key: 'onboarding.replay.ask', audio, tag: 'p' }));
      const row = uiEl('div', 'la-row');
      row.appendChild(
        uiButton({
          key: 'onboarding.action.replayYes',
          kind: 'equal',
          audio,
          onPress: () => {
            closeOverlay();
            onboardingRunner.restart();
          },
        }),
      );
      row.appendChild(
        uiButton({
          key: 'onboarding.action.replayNo',
          kind: 'equal',
          audio,
          onPress: () => closeOverlay(),
        }),
      );
      parts.body.appendChild(row);
      openOverlay({ el: parts.root, destroy: () => parts.root.remove() });
    }

    // ---- interactions ----
    function openVisitorTurns(species: HeldSpecies = 'guinea-pig'): void {
      if (day.phase !== 'gatesOpen' || day.gateOpen === false) return;
      if (!save.unlockedSpecies.includes('guinea-pig')) return;
      const animals = save.animals.filter(a => a.speciesId === species);
      if (!animals.length) return;
      const stateKey = species === 'rabbit' ? 'rabbitTurns' : 'guineaTurns';
      const plan = day[stateKey] ?? {ids:animals.map(a => a.animalId), total:30 % animals.length === 0 ? 30 : animals.length * 5,
        misses:0, shared:0, planned:false, elapsed:0};
      openOverlay(createVisitorTurns({
        plan, species, animals, audio, reducedMotion:prefsStore.get().reducedMotion,
        portrait: turn => pettingPortrait(species, save.animals.findIndex(a => a.animalId === plan.ids[turn]), day.visitorSeed + turn),
        save: next => {
          const complete = next.elapsed === next.total && day[stateKey]?.elapsed !== next.total;
          day = { ...day, [stateKey]:next };
          if (complete) day = recordOptionalTask(day);
          runGuarded('visitor-turns', () => persistWorld());
        },
        close: () => { closeOverlay(); syncWorld(); refreshPhaseOffer(); },
      }));
    }

    /**
     * Petting waits for the pen's jobs in the morning (N-52): until then the
     * animal is named, kindly, with the job it would like first — spoken and
     * shown. Every way in to petting comes through here.
     */
    function petOrExplain(animalId: string): void {
      const animal = save.animals.find(a => a.animalId === animalId);
      if (!animal) return;
      const gate = petGate(day.phase, day.chores, habitatOfSpecies(animal.speciesId) ?? '');
      if (gate.ok) { visitAnimal(animalId); return; }
      // The cockerel lays nothing: his wait has its own words.
      const own = `pet.wait.${gate.next.choreId}.${animal.speciesId}`;
      const key = catalogue[own] ? own : `pet.wait.${gate.next.choreId}`;
      captions.caption(key, { name: animal.name });
      void audio.speak(key, { name: animal.name });
    }

    /** The next job for a pen that is not ready for petting yet, as a HUD button. */
    function penJobInteraction(speciesId: string) {
      const gate = petGate(day.phase, day.chores, habitatOfSpecies(speciesId) ?? '');
      if (gate.ok) return null;
      const { choreId, habitat } = gate.next;
      return { labelKey: `chore.${choreId}.label`, iconId: choreIcon(choreId), onPress: () => void runChore(choreId, habitat) };
    }

    let pettingExplained = false;
    function visitAnimal(animalId: string): void {
      const index = save.animals.findIndex(a => a.animalId === animalId);
      const animal = save.animals[index];
      if (!animal) return;
      const species = animal.speciesId;
      const held = (species === 'guinea-pig' || species === 'rabbit') && save.unlockedSpecies.includes('guinea-pig');
      const explain = !pettingExplained;
      pettingExplained = true;
      const controls = createPetting({
        name: animal.name,
        speciesWord: t(`animal.species.${species}`).toLowerCase(),
        held,
        residents: {current:animalId, animals:save.animals.filter(a => a.speciesId === animal.speciesId), choose:petOrExplain},
        visitorTurns: held && day.phase === 'gatesOpen' && day.gateOpen !== false
          ? { key:species === 'rabbit' ? 'turns.rabbitAction' : 'turns.action', open:() => openVisitorTurns(species) } : undefined,
        audio, reducedMotion: prefsStore.get().reducedMotion, explain,
        naming: {
          ready: () => (save.animals.find(a => a.animalId === animalId)?.careDays ?? 0) >= namingCareDays,
          save: async (value) => {
            const renamed = nameAnimal(save, animalId, value);
            if (!renamed) return null;
            const previous = save.animals.find(a => a.animalId === animalId)!.name;
            save = renamed;
            try { await persistWorld(); }
            catch (error) {
              save = { ...save, animals: save.animals.map(a => a.animalId === animalId ? { ...a, name: previous } : a) };
              throw error;
            }
            return renamed.animals.find(a => a.animalId === animalId)!.name;
          },
        },
        onStroke: (first) => {
          world.reactToPetting(animalId, first);
          if (!first) return;
          save = recordCareDay(applyPetTrust(save, animalId), day.dayNumber, a => a.animalId === animalId);
          runGuarded('pet-animal', () => persistWorld());
        },
        onClose: () => { closeOverlay(); syncWorld(); refreshPhaseOffer(); },
      });
      openOverlay(controls);
      // After the overlay: opening it stops any walk, and petting starts one.
      const view = world.openPetting(animalId, held);
      if (view) controls.start(view);
      else { closeOverlay(); refreshPhaseOffer(); }
    }

    function updateScrap(next: GameDayState, feedback: StringKey): void {
      day = next;
      world.setPathLitter(unswept(day), day.pathSites, day.heldScrap);
      refreshPhaseOffer();
      deliverFeedbackKeys([feedback], {});
      runGuarded('visitor-litter', () => persistWorld());
    }

    function handleInteract(target: InteractableId): void {
      if (activeOverlay || activeMinigame || choreInFlight) return;
      if (target.startsWith('scrap:')) {
        if (day.heldScrap) return;
        if (day.phase !== 'gatesOpen') { runOptionalTask('tidy-paths'); return; }
        const id = target.slice(6) as ScrapId;
        let next = pickUpScrap(day, id);
        if (next === day) return;
        if (next.pathTidied) next = recordOptionalTask(setCleanliness(next, next.cleanliness + feel.shell.optionalTidyCleanlinessGain));
        const owner = next.pathSites?.[id]?.visitorId;
        const present = next.heldScrap && owner && world.hasGuest(owner);
        if (present) updateScrap(next, 'sweep.holding');
        else updateScrap({ ...next, heldScrap: undefined }, 'sweep.gone');
        return;
      }
      if (target.startsWith('visitor:')) {
        const id = target.slice(8);
        if (!day.heldScrap || !world.hasGuest(id)) return;
        const next = offerScrap(day, id);
        world.guestReply(id, next === day ? undefined : day.heldScrap);
        if (next === day) deliverFeedbackKeys(['sweep.other'], {});
        else updateScrap(next, 'sweep.mine');
        return;
      }
      if (target.startsWith('decoration:placed-')) {
        const instanceId = target.slice('decoration:placed-'.length);
        const it = (save.inventory.placedItems ?? []).find((p) => p.instanceId === instanceId);
        if (it?.itemId === 'dec-sweeper' && !save.inventory.programmedSweepers?.includes(instanceId)) {
          programSweeper(instanceId);
          return;
        }
        if (day.heldScrap && it?.itemId === 'dec-bin') {
          updateScrap({ ...day, heldScrap: undefined }, 'sweep.binned');
          return;
        }
        if (it) openFarmEditor(it.itemId, 'items', it.instanceId);
        return;
      }
      if (target.startsWith('habitat:')) {
        const habitat = target.slice('habitat:'.length);
        const resident = animalRegistry.find(def => def.habitat === habitat);
        if (resident && !save.unlockedSpecies.includes(resident.speciesId)) { showAnimalHomes(habitat); return; }
        const chore = day.phase === 'morning'
          ? day.chores.find((c) => c.habitat === habitat && c.status !== 'done') : undefined;
        if (chore) { void runChore(chore.choreId, chore.habitat); return; }
        // Every job here done (or the gates open): say hello to whoever is nearest.
        const nearest = world.nearestResident(habitat);
        if (nearest) petOrExplain(nearest);
        else if (day.phase === 'morning') openCareBoard();
        return;
      }
      if (target.startsWith('animal:')) {
        // A tap on an animal whose pen has a job waiting names that job, kindly.
        petOrExplain(target.slice('animal:'.length));
        return;
      }
      if ((target === 'gate' || target === 'valuebox') && day.phase === 'morning' && unswept(day).length) {
        runOptionalTask('tidy-paths');
        return;
      }
      switch (target) {
        case 'radio': openRadioPanel(); break;
        case 'path-litter': runOptionalTask('tidy-paths'); break;
        case 'barn':
          // A direct tap can reach the barn door before the tour's own
          // proximity trigger does (she can be standing right there for
          // this very beat) — while chores are still locked, the tap is a
          // no-op rather than a bypass; the tour's own arrival handling is
          // what opens the board once her line has actually been read.
          if (day.phase === 'morning') {
            if (onboardingRunner.choresUnlocked()) openCareBoard();
          } else if (day.phase === 'spendSave' || day.phase === 'dayComplete') openShop();
          break;
        case 'rabbit-bench':
        case 'guinea-bench': {
          const species = target === 'rabbit-bench' ? 'rabbit' : 'guinea-pig';
          if (day.phase === 'gatesOpen' && day.gateOpen !== false) openVisitorTurns(species);
          else {
            const a = save.animals.find(a => a.speciesId === species);
            if (a) petOrExplain(a.animalId);
          }
          break;
        }
        case 'garden':
          openGarden(() => { closeOverlay(); syncWorld(); refreshPhaseOffer(); });
          break;
        case 'lunch':
          if (servedTable(save.garden)) openServedLunch();
          break;
        case 'picnic':
          picnicOffer(() => { closeOverlay(); syncWorld(); refreshPhaseOffer(); })?.open();
          break;
        case 'egg-counter':
          if (save.eggStall) openStallProject();
          break;
        case 'office':
          if (day.phase === 'morning' && stallProjectAvailable()) { openStallProject(); break; }
          // Offer a sale once the basket holds a half-dozen. Sell the
          // eggs, then order supplies. Loose eggs stay in the basket.
          if (day.phase === 'spendSave' || day.phase === 'gatesOpen' || day.phase === 'dayComplete') {
            if (basketCount(save) >= EGG_BOXES[0]) openFarmStall();
            else openWholesaler();
          }
          break;
        case 'valuebox':
          if (day.phase === 'gatesOpen') runGuarded('start-settlement', () => startSettlement());
          else if (day.phase === 'morning' && readyForVisitors(day))
            requestOpenGates();
          else if (day.phase === 'spendSave') finishDay();
          else if (day.phase === 'dayComplete') restingFarmHint(true);
          break;
        case 'gate':
          if (day.phase === 'spendSave') finishDay();
          else if (day.phase === 'dayComplete') restingFarmHint(true);
          else if (day.phase === 'morning') {
            if (readyForVisitors(day)) requestOpenGates();
          } else if (day.phase === 'gatesOpen' || day.phase === 'settlement') {
            setGateOpen(day.gateOpen === false);
          }
          break;
        case 'expansion-plot':
          interactExpansionPlot();
          break;
        case 'guide':
          // The "show you round again?" ask is for AFTER the tour — mid-tour
          // she's already mid-sentence; a tap on her then is a no-op rather
          // than layering a second dialogue on top of the one already open.
          if (!onboardingRunner.isRunning()) openReplayAsk();
          break;
        default:
          break;
      }
    }

    function hudInteractionFor(target: InteractableId | null) {
      const withPress = (labelKey: string, iconId: string) =>
        ({ labelKey, iconId, onPress: () => target && handleInteract(target) });
      if (!target) return null;
      // A live muck scene owns the button: the shovel and the piles press
      // through the world's own walk-then-interact seam (handleInteract
      // stays chore-guarded on purpose), and nothing else offers itself
      // until the scooping is done — a button that appears must work.
      if (target === 'muck-shovel' || target.startsWith('muck-pile:')) {
        return {
          labelKey: target === 'muck-shovel' ? 'care.muck.shovel' : 'care.muck.scoopAction',
          iconId: 'shovel',
          onPress: () => world.muckInteract(target),
        };
      }
      if (muckSceneActive) return null;
      if ((target === 'gate' || target === 'valuebox') && day.phase === 'morning' && unswept(day).length) return withPress('session.optional.tidy', 'broom');
      if (target.startsWith('scrap:')) return day.phase === 'gatesOpen' && !day.heldScrap
        ? withPress('sweep.pick', 'hand') : withPress('session.optional.tidy', 'broom');
      if (target.startsWith('visitor:')) return day.heldScrap ? withPress('sweep.offer', 'hand') : null;
      if (target === 'path-litter') return unswept(day).length
        ? withPress('session.optional.tidy', 'broom') : null;
      if (target.startsWith('habitat:')) {
        const habitat = target.slice('habitat:'.length);
        const def = animalRegistry.find(a => a.habitat === habitat);
        if (def && !save.unlockedSpecies.includes(def.speciesId)) return withPress('homes.sign','gate');
        if (day.phase === 'morning') {
          const chore = day.chores.find((c) => c.habitat === habitat && c.status !== 'done');
          if (chore) return withPress(`chore.${chore.choreId}.label`, choreIcon(chore.choreId));
        }
        // Mirrors handleInteract: the nearest resident, by name.
        const nearest = world.nearestResident(habitat);
        const name = save.animals.find(a => a.animalId === nearest)?.name;
        if (name) return { ...withPress('shell.interact.pet', 'hand'), slots: { name } };
        return day.phase === 'morning' ? withPress('shell.interact.visit', 'hand') : null;
      }
      if (target.startsWith('animal:')) {
        const animal = save.animals.find(a => a.animalId === target.slice('animal:'.length));
        if (!animal) return null;
        // Until its pen's jobs are done, the button near it offers the next one.
        return penJobInteraction(animal.speciesId)
          ?? { ...withPress('shell.interact.pet', 'hand'), slots: { name: animal.name } };
      }
      if (target.startsWith('decoration:placed-')) {
        const id = target.slice('decoration:placed-'.length);
        if (save.inventory.placedItems?.some(it => it.instanceId === id && it.itemId === 'dec-sweeper')
          && !save.inventory.programmedSweepers?.includes(id)) return withPress('helpers.program', 'broom');
        if (day.heldScrap && save.inventory.placedItems?.some(it => it.instanceId === id && it.itemId === 'dec-bin')) {
          return withPress('sweep.bin', 'hand');
        }
        return withPress('shell.place.move', 'hand');
      }
      // A button that appears is a button that works: every case below mirrors
      // the phase test `handleInteract` applies. The office used to offer
      // "Sell the eggs" the moment the basket had anything in it, in any phase
      // — and outside gatesOpen/spendSave pressing it did nothing at all.
      switch (target) {
        case 'barn':
          if (day.phase === 'spendSave' || day.phase === 'dayComplete') return withPress('shell.interact.shop', 'shop');
          // Mirrors handleInteract's own barn case above: the chip must not
          // offer "Care board" while the tour still has chores locked — a
          // button that appears is a button that works.
          if (day.phase === 'morning')
            return onboardingRunner.choresUnlocked()
              ? withPress('shell.interact.careBoard', 'book')
              : null;
          return null;
        case 'rabbit-bench':
          if (day.phase === 'gatesOpen' && day.gateOpen !== false) return withPress('turns.rabbitAction', 'hand');
          return penJobInteraction('rabbit') ?? withPress('pet.holdRabbit', 'hand');
        case 'guinea-bench':
          if (day.phase === 'gatesOpen' && day.gateOpen !== false) return withPress('turns.action', 'hand');
          return penJobInteraction('guinea-pig') ?? withPress('pet.hold', 'hand');
        case 'garden':
          return withPress('garden.title', 'flower');
        case 'lunch':
          return servedTable(save.garden) ? withPress('lunch.visit', 'basket') : null;
        case 'picnic':
          return picnicOffer(closeOverlay) ? withPress('picnic.title', 'basket') : null;
        case 'egg-counter':
          return save.eggStall ? withPress(projectAction(), 'egg') : null;
        case 'office':
          if (day.phase === 'morning' && stallProjectAvailable()) return withPress(projectAction(), 'egg');
          if (day.phase !== 'spendSave' && day.phase !== 'gatesOpen' && day.phase !== 'dayComplete') return null;
          return basketCount(save) >= EGG_BOXES[0]
            ? withPress('shell.interact.stall', 'egg')
            : withPress('shell.interact.wholesaler', 'catalogue');
        case 'valuebox':
          if (day.phase === 'gatesOpen') return withPress('shell.interact.settle', 'coin');
          if (day.phase === 'morning' && readyForVisitors(day))
            return withPress('shell.interact.openGates', 'gate');
          if (day.phase === 'spendSave') return withPress('shell.interact.closeUp', 'moon');
          return null;
        case 'gate':
          if (day.phase === 'spendSave') return withPress('day.complete.finish','moon');
          // The gateway itself: open it to start the day's trading, then open
          // and close it as you like while the park is open.
          if (day.phase === 'morning')
            return readyForVisitors(day)
              ? withPress('shell.interact.openGates', 'gate')
              : null;
          if (day.phase === 'gatesOpen' || day.phase === 'settlement')
            return day.gateOpen !== false
              ? withPress('shell.interact.closeGate', 'gate')
              : withPress('shell.interact.openGate', 'gate');
          return null;
        case 'expansion-plot':
          return withPress('shell.interact.plot', 'duck');
        case 'radio':
          return withPress('radio.interact', 'music');
        case 'guide':
          // Same greeting the pens use when there's no chore in it — she is
          // always sayable-hello-to, whatever day or phase this is.
          return withPress('shell.interact.visit', 'hand');
        default:
          return null;
      }
    }

    /**
     * The HUD's contextual button and the guide bubble's own controls both
     * anchor near Pip — confirmed (browser verification) to overlap
     * and physically intercept the pointer, making "I can manage" unclickable
     * by mouse at some viewports (keyboard was unaffected — focus order does
     * not follow paint order, but that's not the accessible floor by itself).
     * While a beat is actually up, the bubble's own controls are the whole
     * interaction; the HUD chip stands down rather than paint on top of them.
     */
    function hudInteractionOrNull(target: InteractableId | null) {
      // An overlay owns the screen (petting keeps the farm in view, and the
      // keeper walking there must not raise a button over it).
      if (activeOverlay) return null;
      return guideBubble.isShowing() ? null : hudInteractionFor(target);
    }

    function choreIcon(choreId: ChoreId): string {
      switch (choreId) {
        case 'feeding':
          return 'feed-bucket';
        case 'water':
          return 'water-drop';
        case 'mucking-out':
          return 'broom';
        case 'egg-collection':
          return 'egg';
        case 'headcount':
          return 'chicken';
      }
    }

    // ---- playtime after the jobs (N-78) ----
    // The sky is the only signal: no clock, no minutes, no bar. The count is
    // active play only (this session on screen, tab visible); the phase is
    // worked out from it and the grown-ups' setting, never stored.

    /** The farm day's own date: a tab left open past midnight keeps its day (N-56). */
    function eveningDate(): string {
      return day.calendarDate ?? clock.localDate();
    }

    function goodnightShowing(): boolean {
      return goodnight !== null && activeOverlay === goodnight;
    }

    /** Anything open that night must not cut across: a job, a task, a dialogue, a placement. */
    function eveningBusy(): boolean {
      // The radio is a pause, not a task: night may close it like the Farm menu.
      return (!!activeOverlay && !goodnightShowing() && !radioPanel) || !!activeMinigame || choreInFlight ||
        muckSceneActive || farmTaskActive || outcomesInFlight > 0 ||
        guideBubble.isShowing();
    }

    /** Where the evening stands from the save alone (session start, before the count runs). */
    function eveningAtEntry() {
      if (!morningJobsDone()) return eveningPhase(0, null);
      return eveningPhase(eveningRecordFor(save.evening, eveningDate()).playedMs, eveningMinutes);
    }

    function showEveningLight(level: number, phase: EveningPhase = 'day'): void {
      // The wash and the phase label follow the same level as the light.
      eveningWash.setLevel(level, prefsStore.get().reducedMotion);
      hud?.setEvening(phase);
      if (level === eveningLevelShown) return;
      eveningLevelShown = level;
      world.setEvening(level);
    }

    function eveningTick(): void {
      if (!eveningClock || sessionDisposed) return;
      const showing = goodnightShowing();
      const tick = eveningClock.tick({
        nowMs: clock.nowUtcMs(),
        date: eveningDate(),
        jobsDone: morningJobsDone(),
        playing: !document.hidden && !showing,
        busy: showing || eveningBusy(),
        minutes: eveningMinutes,
      });
      showEveningLight(eveningLight(tick.state, prefsStore.get().reducedMotion), tick.state.phase);
      eveningMusic(tick.state.phase);
      if (tick.record) save = { ...save, evening: tick.record };
      if (tick.sunsetLine) deliverFeedbackKeys(['evening.sunset.line'], {});
      if (tick.closeNow) putFarmToBed();
      if (tick.persist) runGuarded('evening-save', () => persistWorld());
    }

    /**
     * The radio through the evening (N-84): it turns to Bedtime by itself
     * when the sunset begins (Off stays off), and at night the music fades
     * to nothing. The saved choice is left as the child made it.
     */
    function eveningMusic(phase: EveningPhase): void {
      musicPhase = phase;
      const tuned = tunerAtPhase(radioTuner, phase);
      if (tuned !== radioTuner) {
        radioTuner = tuned;
        radioPanel?.setStation(radioTuner.live, phase === 'sunset');
      }
      syncMusic();
    }

    /**
     * The farm radio (N-84): big station buttons and Off. Free, no timer;
     * the music keeps playing behind it, so a pick is heard at once. The
     * choice is saved on the child's profile.
     */
    function openRadioPanel(): void {
      const panel = createRadio({
        audio,
        live: radioTuner.live,
        sunset: musicPhase === 'sunset',
        onPick: (choice) => {
          radioTuner = tunerPick(radioTuner, choice);
          panel.setStation(choice, musicPhase === 'sunset');
          syncMusic();
          // The settings come from the store, so this never undoes a switch
          // flipped since the session began; the prefs writer reads this
          // same profile, so it never drops the station either.
          profile = { ...profile, radioStation: choice };
          runGuarded('radio-station', () => saveStore.putProfile({ ...profile, settings: prefsStore.get() }));
        },
        onClose: () => {
          closeOverlay();
          refreshPhaseOffer();
        },
      });
      radioPanel = panel;
      openOverlay({
        el: panel.el,
        destroy: () => {
          radioPanel = null;
          panel.destroy();
        },
      }, { keepMusic: true });
    }

    /** Count up to now and stop (hidden, leaving); never opens anything. */
    function flushEvening(): void {
      if (!eveningClock) return;
      const tick = eveningClock.tick({
        nowMs: clock.nowUtcMs(),
        date: eveningDate(),
        jobsDone: morningJobsDone(),
        playing: false,
        busy: true,
        minutes: eveningMinutes,
      });
      if (tick.record) save = { ...save, evening: tick.record };
    }

    /**
     * Night: the goodnight card over the sleeping farm. Its one button leaves
     * by the ordinary way out, so takings, the value box carried over and the
     * play history are kept exactly as when a child leaves by the Farm menu.
     * Nothing about the close is an answer: no evidence record is written.
     */
    function putFarmToBed(): void {
      if (goodnightShowing()) return;
      const card = createGoodnight({
        audio,
        onHome: () => {
          runGuarded('evening-goodnight', saveVisitAndReturnToLobby, () => {
            closeOverlay();
            disposeSession();
            void showLobby();
          });
        },
      });
      goodnight = card;
      openOverlay(card);
      void audio.speak('evening.night.body').catch(() => {});
    }

    // ---- pause / exit ----
    async function saveVisitAndReturnToLobby(): Promise<void> {
      if (day.phase === 'spendSave') completeDay();
      await persistWorld();
      disposeSession();
      await showLobby(profile.profileId);
    }

    function leaveForMap(destination?: string) {
      if (outcomesInFlight || sessionDisposed) return;
      runGuarded('switch-world', async () => {
        // A different destination neither ends a farm day nor settles it.
        await persistWorld();
        if (sessionDisposed) return;
        disposeSession();
        const current = (await saveStore.listProfiles()).find(p => p.profileId === profile.profileId);
        if (current) await chooseWorld(current, destination, { fromFarm: !destination && countryside });
        else await showLobby();
      }, () => { if (sessionDisposed) void showLobby(profile.profileId); else closeOverlay(); });
    }

    function openPause(): void {
      const api = createPauseMenu({
        onGarden: () => openGarden(openPause),
        picnic: picnicOffer(openPause),
        onWorlds: () => leaveForMap(),
        onVillage: playableWorld('village') ? () => leaveForMap('village') : undefined,
        audio, dayNumber:day.dayNumber,
        onAnimalHomes:() => showAnimalHomes(undefined,openPause),
        onArrange: () => openFarmEditor(),
        onResume: () => closeOverlay(),
        sound: soundButtons(),
        onSettings: () => {
          closeOverlay();
          const settings = createSettings({
            prefs: prefsPort,
            audio,
            aiVoiceOn: () => providerStore.isConfigured() && providerStore.capabilities().betterVoice,
            onBack: () => {
              closeOverlay();
            },
          });
          openOverlay({ el: settings.el, destroy: () => settings.destroy() }, { keepMusic: true });
        },
        onExitToLobby: () => {
          runGuarded(
            'exit-to-lobby',
            saveVisitAndReturnToLobby,
            () => {
              closeOverlay();
              disposeSession();
              void showLobby();
            },
          );
        },
      });
      openOverlay(api, { keepMusic: true });
    }

    function disposeSession(): void {
      if (sessionDisposed) return; // idempotent — error paths may call twice
      // The evening's count stops here (N-78), counted up to this moment.
      flushEvening();
      if (eveningTimer !== null) clearInterval(eveningTimer);
      eveningTimer = null;
      eveningClock = null;
      if (onPageHide) window.removeEventListener('pagehide', onPageHide);
      // Close the play session before flipping `sessionDisposed`: closing is
      // a no-op once already closed (e.g. the tab was hidden first), so this
      // never double-counts, and the elapsed time is captured however the
      // session ends.
      save = closeAndTrimPlayHistory(save, clock.nowUtcMs());
      runGuarded('play-session-close', () => persistWorld());
      sessionDisposed = true;
      sessionOpen = false;
      if (anchorTimer !== null) cancelAnimationFrame(anchorTimer);
      anchorTimer = null;
      window.removeEventListener('pointerdown', notePointer, true);
      window.removeEventListener('keydown', noteKeyboard, true);
      if (onVisibilityChange) document.removeEventListener('visibilitychange', onVisibilityChange);
      offFullscreen();
      cues.dispose(); // closes the AudioContext — one context per session, never accumulating
      activeMinigame?.destroy();
      activeMinigame = null;
      activeMinigameHost?.remove();
      activeMinigameHost = null;
      closeOverlay();
      onboardingRunner.destroy();
      guideBubble.destroy();
      hud?.destroy();
      world.destroy();
      playView.remove();
    }

    /**
     * Registry-driven chore MATRIX over UNLOCKED species (duck capstone):
     * every unlocked pen needs feeding, water and mucking out every day, and
     * every laying habitat (chickens — and ducks, once the pond is built)
     * has eggs to collect every day. The director builds the starter matrix;
     * this rebuilds it from the registry so a new enclosure joins the
     * morning the day it exists.
     */
    /** The mother hen's name, once there are hens (progression slice 2). */
    function motherHenName(): string | null {
      return motherHenOf(save.animals)?.name ?? null;
    }

    function rotateChoresForUnlocked(d: GameDayState): GameDayState {
      const unlocked = animalRegistry.filter((def) => save.unlockedSpecies.includes(def.speciesId));
      return { ...d, chores: choresForResidents(d.dayNumber, unlocked) };
    }

    // ---- day lifecycle ----
    async function beginDay(entry?: 'egg-stall'): Promise<void> {
      // A new farm day only when the local date has moved on (N-56). Same
      // date — or a clock gone backwards — resumes the saved day as it was,
      // finished or not; nothing in it is rebuilt, decayed or re-counted.
      const today = clock.localDate();
      const previousDay = save.dayState;
      const onLoad = decideDayOnLoad(save.dayState, today);
      const resumed = onLoad !== 'new' ? save.dayState : null;
      // healDayState: saves stranded mid-settlement by the old advance-on-entry
      // bug return to gatesOpen (value box re-openable) instead of a dead phase.
      const previousSpecies = save.unlockedSpecies;
      const previousAnimals = new Set(save.animals.map((a) => a.animalId));
      const now = clock.nowUtcMs();
      if (resumed) day = {...healDayState(resumed), calendarDate:dayDate(resumed) ?? today};
      else {
        // A day settled but left before "Finish for today" still gets its
        // once-per-day close (pocket-money yardstick, milestone check) before
        // the new one starts. completeDay is phase-guarded: it runs once.
        if (save.dayState?.phase === 'spendSave') {
          day = save.dayState;
          // Counted on the date it was last played, so today's own close
          // is not swallowed by the once-a-day guard.
          completeDay(save.lastPlayedUtc > 0 ? Math.min(save.lastPlayedUtc, now) : now);
          save = { ...save, dayState: day };
        }
        const next = director.startDay(profile.profileId, today);
        // At most one arrival a morning (N-58). Only a new calendar date
        // reaches here (N-56), so a same-date reload never brings a second
        // animal. The waits count mornings of care (N-63): a date whose pen
        // jobs were all done counts, counted box or not.
        const welcomed = welcomeArrivals(save, animalRegistry, ARRIVALS);
        const newcomer = animalRegistry.find(def => !previousSpecies.includes(def.speciesId)
          && welcomed.unlockedSpecies.includes(def.speciesId) && !farm.byId.has(def.habitat));
        if (newcomer) {
          const key = newcomer.speciesId;
          const reserved = save.homeSites?.[key];
          const site = reserved && siteChoices(key, farm.sites, farm.layout, farm.items).includes(reserved) ? reserved
            : await new Promise<string>(resolve => openOverlay(createHomePlan({
                formatMoney: walletCurrency.format,
                def: newcomer, farm, audio, onChoose: spot => { closeOverlay(); resolve(spot); },
              })));
          save = { ...welcomed, homeSites: { ...save.homeSites, ...farm.sites, [key]: site } };
        } else save = welcomed;
        // Money earned is never lost: an uncounted value box keeps its
        // coins into the new day, to be counted with that day's.
        day = carryLitter(carryValueBox(rotateChoresForUnlocked(next), previousDay), previousDay);
      }
      // Gate time wasn't recorded in older saves. Honour their existing box.
      if (day.phase === 'gatesOpen' && !day.gateVisit) {
        day = {...day, gateVisit:startGateVisit(day,save,shopItems,now,true)};
      }
      // Consume the resume point exactly once: remounted below if it names a
      // task, and never left stale in the persisted day either way. A task
      // that IS remounted keeps its point on the save until it is finished
      // or put down (both clear it by instance id), so leaving again before
      // touching anything still brings the same half-done job back.
      const resumePoint = resumed ? day.resumePoint : null;
      const resumableTask =
        resumePoint?.kind === 'minigame' &&
        !/^stall-(eggs|milk|wool)-/.test(resumePoint.taskInstance?.templateId ?? '');
      // Never a job on a finished day, nor one whose chore is already done.
      const parkedChoreDone = !!resumePoint?.choreId && day.chores.some((c) =>
        c.choreId === resumePoint.choreId && c.status === 'done' &&
        (resumePoint.choreHabitat === undefined || c.habitat === resumePoint.choreHabitat));
      const remountTask =
        resumableTask && !resumePoint?.project && !!resumePoint?.taskInstance && !!resumePoint.intent &&
        day.phase !== 'dayComplete' && !parkedChoreDone;
      if (day.resumePoint && !remountTask) day = setResumePoint(day, null);
      motivation = createMotivationState();
      plan = scheduler.buildSessionPlan(profile.profileId, SESSION_MINUTES, clock.nowUtcMs());
      learner.overloadedSessions = plan.overloadedSessions;
      void saveStore.saveLearner(learner);
      // Deliver wholesaler orders that are due (order-in: next game-day).
      {
        const due = save.inventory.pendingDeliveries.filter((d) => d.arrivesDay <= day.dayNumber);
        if (due.length > 0) {
          const supplies = { ...save.inventory.supplies };
          for (const d of due) supplies[d.itemKind] = (supplies[d.itemKind] ?? 0) + d.quantity;
          save = {
            ...save,
            inventory: {
              ...save.inventory,
              supplies,
              pendingDeliveries: save.inventory.pendingDeliveries.filter(
                (d) => d.arrivesDay > day.dayNumber,
              ),
            },
          };
          // A delivery that leaves the store visibly over- or under-stocked
          // is a legible world consequence (hay stacking / short delivery),
          // surfaced past the learning tier only — never as blame, just as
          // something to notice (farm-park-game-design.md §5, always same-day fixable).
          const orderTier = learnerModel.masteryTier('mult', learner);
          if (orderTier !== 'learning') {
            for (const d of due) {
              const item = wholesalerItems.find((w) => w.itemKind === d.itemKind);
              const def = item?.species
                ? animalRegistry.find((a) => a.speciesId === item.species)
                : undefined;
              if (!def) continue;
              if (isSurplusVisible(save, d.itemKind, animalRegistry, wholesalerItems)) {
                deliverFeedbackKeys(['economy.consequence.surplus'], {});
                break;
              }
              if ((save.inventory.supplies[d.itemKind] ?? 0) < dailyBagsNeeded(def, save)) {
                deliverFeedbackKeys(['economy.consequence.short-delivery'], {});
                break;
              }
            }
          }
        }
      }
      save = {
        ...save,
        animals: resumed
          ? save.animals
          : save.animals.map((a) => ({ ...a, fedToday: false, wateredToday: false, mood: 'content' })),
        habitatCleanliness: resumed
          ? save.habitatCleanliness
          : Object.fromEntries(
              Object.entries(save.habitatCleanliness).map(([h, v]) => [h, Math.max(0.35, v - 0.3)]),
            ),
      };
      syncWorld();
      await persistWorld();

      // Whoever arrived this morning: a new pen by its animals (or by name
      // when it is one animal), a companion by name.
      const arrived = save.animals.filter((a) => !previousAnimals.has(a.animalId));
      for (const species of new Set(arrived.map((a) => a.speciesId))) {
        const def = animalRegistry.find((d) => d.speciesId === species);
        if (!def) continue;
        const newcomers = arrived.filter((a) => a.speciesId === species);
        const slots = {
          animals: t(def.nameKey + '.plural'), animal: t(def.nameKey).toLowerCase(),
          name: newcomers[0]!.name, habitat: t('habitat.' + def.habitat),
          mother: motherHenName() ?? '',
        };
        const key = arrivalLineKey(species, previousSpecies.includes(species), newcomers.length, motherHenName() !== null);
        deliverFeedbackKeys([key], slots);
      }
      if (day.dayNumber > 1 && !resumed) {
        void audio.speak('common.welcome.back');
        captions.caption('common.welcome.back');
      }
      // A stall sale resumes through the STALL, never on its own: remounted
      // bare it would ask what the basket is worth and then pay nothing,
      // because the payment lives in the stall's completion. The basket is
      // still full, so the office simply offers the sale again.
      if (resumePoint?.project === 'egg-stall' && save.eggStall?.stage === 'signed') {
        packStallOrder(resumePoint);
      } else if (remountTask && resumePoint?.taskInstance && resumePoint.intent) {
        // Quit mid-task: land the child straight back in the SAME task with
        // their saved working state — no regenerated numbers, no lost work.
        const chore = resumePoint.choreId
          ? day.chores.find((c) =>
              c.choreId === resumePoint.choreId && c.status !== 'done' &&
              (resumePoint.choreHabitat === undefined || c.habitat === resumePoint.choreHabitat))
          : undefined;
        if (chore) {
          launchChoreTask(chore, resumePoint.intent, resumePoint.taskInstance, resumePoint);
        } else {
          launchResumedTask(resumePoint.intent, resumePoint.taskInstance, resumePoint);
        }
      } else if (eveningAtEntry().phase === 'night') {
        // The farm is asleep until tomorrow (N-78): the night and its card
        // come back, and nothing else opens over them. A half-done job was
        // remounted above first — night never cuts across one. The card
        // opens now, not after the count's first free ticks, so no tap in
        // between can open the shop or the Farm menu at night (N-82).
        syncWorld();
        putFarmToBed();
      } else if (entry === 'egg-stall' && save.eggStall) {
        openStallProject();
      } else if (day.phase === 'morning' && !readyForVisitors(day)) {
        if (onboardingRunner.choresUnlocked()) {
          hud?.setObjectiveHint('shell.hud.morningChores');
          openCareBoard();
        } else {
          // Day one, tour not yet taken: Pip introduces the farm first. The
          // care board opens itself the moment she has shown it to them.
          onboardingRunner.start();
        }
      } else if (day.phase === 'spendSave') {
        finishDay();
      } else if (day.phase === 'morning') {
        guideToGate();
      } else if (day.phase === 'dayComplete') {
        // Today's jobs are already finished (N-56): the farm stays open to
        // wander, stroke the animals, shop and arrange — new jobs tomorrow.
        syncWorld();
        refreshPhaseOffer();
        restingFarmHint();
      } else {
        syncWorld();
        refreshPhaseOffer();
      }
    }

    // ---- mount play view ----
    // The gate card shows its step before the farm is built, which holds the page.
    if (opening) await paintFirst();
    show(playView);
    world.events.onFrameInterval = deviceCheck.beginVisit();
    try {
      world.mount(worldHost);
    } catch (error) {
      if (world.events.onFrameInterval) deviceCheck.arm();
      world.destroy();
      playView.remove();
      throw error;
    }
    // Only a live farm can receive controls and start music. Failed starts
    // must leave no keyboard, pointer or audio listeners behind on retry.
    window.addEventListener('pointerdown', notePointer, true);
    window.addEventListener('keydown', noteKeyboard, true);
    cues.attachUnlock(window);
    cues.startMusic();
    opening?.step(2);
    void opening?.close();
    hud = createHud({
      audio,
      formatMoney,
      onPause: () => openPause(),
      onZoomOut: countryside ? () => leaveForMap() : undefined,
      onArrange: () => { if (!activeOverlay) openFarmEditor(); },
      sound: soundButtons(),
      // Tapping the money opens the shop, from anywhere and in any phase.
      // Spending on a hat is not a maths gate and never was one — the barn
      // door stays the diegetic route, and this is the shortcut a child looks
      // for the moment they notice they have money.
      onWalletPress: () => {
        if (activeOverlay || activeMinigame || choreInFlight) return;
        // Spending waits for the animals: the shop shortcut opens only once
        // the morning jobs are done (then any phase is fine).
        if (day.phase === 'morning' && !readyForVisitors(day)) {
          captions.caption('shop.visit.afterChores');
          return;
        }
        openShop({ standalone: true });
      },
      // The care board's second door: the same gate as the barn's own button
      // (a button that appears is a button that works — G-9's rule), and the
      // same busy-guard as the wallet.
      onChoresPress: () => {
        if (activeOverlay || activeMinigame || choreInFlight) return;
        if (day.phase === 'spendSave') finishDay();
        else if (day.phase === 'dayComplete') restingFarmHint(true);
        else if (day.phase === 'gatesOpen') openVisitorJobs();
        else if (day.phase === 'morning' && onboardingRunner.choresUnlocked()) openCareBoard();
      },
      onJoystickVector: (v) => world.setJoystickVector(v),
    });
    uiLayer.appendChild(hud.el);
    // Nothing reaches the farm until the day is set up: a night visit opens
    // its goodnight card first, and no tap may open the shop before it (N-82).
    hud.el.inert = true;
    // Joystick default follows Control Mode: ON by default in touch mode,
    // explicit-setting-only otherwise. The explicit toggle always wins ON.
    const applyJoystickGate = (): void => {
      hud?.setJoystickEnabled(
        prefsStore.get().virtualJoystick || inputAdapter.controlMode === 'touch',
      );
    };
    applyJoystickGate();
    prefsStore.subscribe(() => applyJoystickGate());
    prefsStore.subscribe((p) =>
      hud?.setSoundState({ musicMuted: p.musicMuted ?? false, effectsMuted: p.effectsMuted ?? false }),
    );
    inputAdapter.onControlModeChange(() => applyJoystickGate());

    // `let` (not `const`) — guideBubble's onSkip closes over onboardingRunner
    // before it exists; assigning after both are built avoids a TDZ bug.
    let onboardingRunner: OnboardingRunnerApi;
    const guideBubble = createGuideBubble({
      audio,
      onSkip: () => onboardingRunner.skip(),
    });
    uiLayer.appendChild(guideBubble.el);

    onboardingRunner = createOnboardingRunner({
      beats: onboardingBeats,
      world,
      bubble: guideBubble,
      getState: () => save.onboarding ?? initialOnboarding(),
      setState: (next) => {
        save = { ...save, onboarding: next };
        void persistWorld();
        // Unlocking chores mid-session (tour finished or skipped) is what
        // lets the today's-jobs button appear — refresh it now rather than
        // waiting for the next world sync. (`day` is null until beginDay;
        // a backfill write before then has no HUD to refresh.)
        if (day) syncWorld();
      },
      getProximity: () => currentInteractable,
    });

    world.events.onProximity = (target) => {
      currentInteractable = target;
      // onArrive first: it can show a beat synchronously (guideBubble.show),
      // and hudInteractionOrNull needs to see that BEFORE deciding whether
      // the HUD's own chip should appear this frame.
      if (target) onboardingRunner.onArrive(target);
      hud?.setInteraction(hudInteractionOrNull(target));
    };
    world.events.onInteract = (target) => {
      onboardingRunner.onInteract(target);
      handleInteract(target);
    };
    world.events.onScrapOwnerLeft = () => {
      if (day.heldScrap) updateScrap({ ...day, heldScrap: undefined }, 'sweep.gone');
    };
    world.events.onVolunteerWater = () => runOptionalTask('top-up-water', true);
    world.events.onRobotSweep = id => {
      if (day.phase !== 'gatesOpen' || !unswept(day).includes(id)) return;
      const clean = sweepScraps(day, [id]);
      updateScrap(clean.pathTidied ? setCleanliness(clean, clean.cleanliness + feel.shell.optionalTidyCleanlinessGain) : clean, 'helpers.swept');
    };
    world.events.onLitterBinned = id => {
      if (day.phase !== 'gatesOpen' || day.pathBinned?.includes(id) || dropped(day).includes(id)) return;
      day = { ...day, pathBinned: [...(day.pathBinned ?? []), id] };
      runGuarded('visitor-bin', () => persistWorld());
    };
    world.events.onLitterDrop = (id, site) => {
      const next = dropScrap(day, id, site);
      if (next === day) return;
      day = next;
      world.setPathLitter(unswept(day), day.pathSites, day.heldScrap);
      refreshPhaseOffer();
      runGuarded('visitor-litter', () => persistWorld());
    };
    world.events.onStallCollection = () => {
      if (save.eggStall?.stage !== 'stocked') return;
      save = { ...save, eggStall: {...save.eggStall, ordersCollected:collectedOrders(save.eggStall) + 1, stage:'collected'} };
      syncWorld();
      activeOverlay?.el.dispatchEvent(new Event('stall-collected'));
      deliverFeedbackKeys(['project.thanks'], {});
      runGuarded('stall-collection', () => persistWorld());
    };
    world.events.onMomentEnjoyed = () => {
      day = { ...day, momentsEnjoyed: day.momentsEnjoyed + 1 };
    };

    // HUD contextual button and Pip's bubble both follow their world anchor.
    // The bubble can start (or stop) showing a beat without `currentInteractable`
    // changing at all (e.g. onboardingRunner.start() shows the hello beat before
    // any proximity event has fired) — `onProximity`/`syncWorld` alone don't
    // catch that, so this loop also re-checks on the transition, not every frame.
    let guideBubbleWasShowing = false;
    const trackAnchor = () => {
      if (sessionDisposed) return;
      // A farm-scene task keeps the contextual button in service (it is how
      // the child scoops), so the anchor keeps tracking through it.
      if (currentInteractable && !activeOverlay && (!activeMinigame || farmTaskActive)) {
        hud?.setInteractionAnchor(world.getAnchorFor(currentInteractable));
      }
      guideBubble.setAnchor(world.getAnchorFor('guide'));
      const guideBubbleShowing = guideBubble.isShowing();
      if (guideBubbleShowing !== guideBubbleWasShowing) {
        guideBubbleWasShowing = guideBubbleShowing;
        hud?.setInteraction(hudInteractionOrNull(currentInteractable));
      }
      anchorTimer = requestAnimationFrame(trackAnchor);
    };
    trackAnchor();


    // Objective-hint tap = day driver for children who don't find the world route.
    // (HUD hint is dismissible; the world routes remain primary.)

    // Unsubscribed in disposeSession — a dead session must not keep a
    // document-level listener (and its caption layer) alive.
    const offFullscreen = onFullscreenChange(() => {
      if (!isFullscreen()) captions.caption('common.fullscreen.return');
    });

    // Dev/automation handle (never in production builds): lets
    // browser test runs drive the day deterministically without simulating input.
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__littleAcres = {
        world,
        day: () => day,
        save: () => save,
        lastTask: () => lastGenerated && { atomId: lastGenerated.intent.atomId, purpose: lastGenerated.intent.purpose, why: lastGenerated.intent.selectionReasonCodes, expr: lastGenerated.canonicalExpression },
        walkTo: (target: InteractableId) => world.walkTo(target),
        interact: (target: InteractableId) => handleInteract(target),
        // `openGates` skips the first-time value-for-value talk so automated
        // runs stay deterministic; `requestOpenGates` is the real player route.
        openGates: () => openGates(),
        requestOpenGates: () => requestOpenGates(),
        pledge: () => pledge,
        /** Fill the egg basket without playing the coop chore, then trade. */
        collectEggs: () => {
          save = applyEggCollection(save, 'chicken-coop', animalRegistry);
          syncWorld();
          return basketCount(save);
        },
        openFarmStall: () => openFarmStall(),
        /** Playtime after the jobs (N-78): where the count and the light stand. */
        evening: () => ({ record: eveningClock?.record(), minutes: eveningMinutes, level: eveningLevelShown, goodnight: goodnightShowing() }),
        /** The music (N-84): what holds the screen, the radio, and the programme asked for. */
        music: () => ({ holders: [...musicHolders], radio: { ...radioTuner }, phase: musicPhase, shown: radioShown(), playing: cues.musicPlaying }),
        openRadio: () => openRadioPanel(),
        /** Set the counted play (ms) for today, for browser checks of sunset and night. */
        setEveningPlayed: (playedMs: number) => {
          eveningClock = createEveningClock({ date: eveningDate(), playedMs }, eveningPhase(playedMs, eveningMinutes).phase, { rate: eveningRate });
          eveningTick();
          return eveningClock.record();
        },
        openShop: () => openShop({ standalone: true }),
        startSettlement: () => startSettlement(),
        finishDay: () => finishDay(),
        /**
         * Mount a task for a named atom regardless of what is due today, so a
         * specific chore can be driven deterministically in a browser run.
         * Which minigame appears still follows the normal template routing.
         */
        startAtom: (
          atomId: AtomId,
          scenario: ChoreId = 'feeding',
          preferMinigameId?: string,
          choreHabitat?: string,
        ) => {
          const intent = adhocIntent(atomId, 'due');
          let instance = generateFor(intent, scenario);
          // Browser-verification convenience: hunt the scenarios for a task
          // that lands on the named minigame (template ranking is free to
          // prefer siblings). Dev builds only, like everything else here.
          if (preferMinigameId && String(instance.minigameId) !== preferMinigameId) {
            const scenarios: ChoreId[] = ['feeding', 'water', 'mucking-out', 'egg-collection'];
            for (const s of scenarios) {
              for (let i = 0; i < 6; i++) {
                const candidate = generateFor(intent, s);
                if (String(candidate.minigameId) === preferMinigameId) {
                  instance = candidate;
                  break;
                }
              }
              if (String(instance.minigameId) === preferMinigameId) break;
            }
          }
          // A habitat makes it a chore mount (farm-scene routing included),
          // exactly as launchChoreTask would pass it.
          mountMinigame(
            instance,
            intent,
            (result) => {
              (window as unknown as Record<string, unknown>).__lastResult = result;
            },
            choreHabitat ? { choreId: scenario, choreHabitat } : {},
          );
          return instance.minigameId;
        },
        /**
         * Mount a SPECIFIC template deterministically (art verification):
         * its first curated fallback binding, with the representation pinned
         * when the template offers it. Dev builds only, like startAtom.
         */
        startTemplate: (templateId: string, representation?: string, values?: Record<string, number>, unknownSlot?: string) => {
          const found = templates.find((x) => x.templateId === templateId);
          if (!found) return null;
          // Named values stand in for the first fallback's, still checked by the real validator.
          const valued = values ? { ...found, curatedFallbacks: [{ ...found.curatedFallbacks[0], ...values }] } : found;
          // A named unknown is asked instead of the template's first one.
          const tpl = unknownSlot && valued.unknownSlots.includes(unknownSlot)
            ? { ...valued, unknownSlots: [unknownSlot, ...valued.unknownSlots.filter((s) => s !== unknownSlot)] }
            : valued;
          const sel = tpl.atomSelectors[0] ?? 'count.5';
          const atomId = (sel.endsWith('*') ? `${sel.slice(0, -1)}t1` : sel) as AtomId;
          const base = adhocIntent(atomId, 'due');
          const intent: TaskIntent = representation
            ? { ...base, targetRepresentation: representation as TaskIntent['targetRepresentation'] }
            : base;
          const instance = generator.buildFromFallback(tpl, 0, intent, worldSnapshot(null));
          if (!instance) return null;
          const check = generator.validate(instance, worldSnapshot(null));
          if (!check.ok) return { failed: check.checks.filter((c) => !c.pass) };
          // Dev-only brand assertion: validated above via the real validator;
          // the no-bypass rule (brief D2 check 8) governs the child-facing
          // scheduler path, and this handle exists only in DEV builds.
          const branded = instance as ValidatedTaskInstance;
          mountMinigame(branded, intent, (result) => {
            (window as unknown as Record<string, unknown>).__lastResult = result;
          });
          return { minigameId: branded.minigameId, representation: branded.representation };
        },
        /** Open the duck gate for automation: milestone open + wallet funded. */
        openPondGate: () => {
          const req = animalRegistry.find((d) => d.speciesId === 'duck')?.unlockRequirements;
          if (!req) return false;
          save = {
            ...save,
            openMilestones: req.milestoneId
              ? [...new Set([...(save.openMilestones ?? []), req.milestoneId])]
              : save.openMilestones,
            wallet: { ...save.wallet, balanceMinor: Math.max(save.wallet.balanceMinor, req.priceMinor) },
          };
          syncWorld();
          return true;
        },
        runPlacementFlow: (itemId: string) => openFarmEditor(itemId),
        /** Build the starter hutch now, whatever the day (browser checks of holding). */
        buildHutch: () => {
          const def = animalRegistry.find(d => d.speciesId === 'guinea-pig');
          if (!def) return false;
          save = buildStarterHutch(save, Math.max(3, day.dayNumber), def);
          syncWorld();
          return save.unlockedSpecies.includes('guinea-pig');
        },
        /**
         * Mark one of a pen's jobs done, with its world outcome, without
         * playing it — for browser checks of the pens' moods (N-53).
         */
        finishJob: (habitat: string, choreId?: ChoreId) => {
          const chore = day.chores.find(c => c.habitat === habitat && c.status !== 'done' && (!choreId || c.choreId === choreId));
          if (!chore) return false;
          world.showChoreOutcome(chore.habitat, CHORE_OUTCOME[chore.choreId]);
          applyChoreWorldEffect(chore.choreId, chore.habitat);
          day = { ...day, chores: day.chores.map(c => c === chore ? { ...c, status: 'done' } : c) };
          save = noteCareMorning(save, day, clock.localDate());
          // As finishing it for real would: its parked half-done task is spent.
          if (day.resumePoint?.choreId === chore.choreId &&
              (day.resumePoint.choreHabitat === undefined || day.resumePoint.choreHabitat === chore.habitat)) {
            day = setResumePoint(day, null);
          }
          syncWorld();
          runGuarded('dev-finish-job', () => persistWorld());
          return true;
        },
      };
    }

    await beginDay(destination);
    if (hud && !activeOverlay) hud.el.inert = false;
    // The evening's light from the first frame on (N-78), before the count starts.
    {
      const entry = eveningAtEntry();
      showEveningLight(eveningLight(entry, prefsStore.get().reducedMotion), entry.phase);
    }
    // Play session opened for the grown-ups' area (task C1): elapsed time
    // recorded honestly and retrospectively from here — never a timer,
    // never shown to the child.
    save = {
      ...save,
      playHistory: openPlaySession(save.playHistory ?? [], clock.nowUtcMs(), day.dayNumber),
    };
    await persistWorld();

    // Play session bookkeeping for the grown-ups' area (task C1), continued:
    // a hidden tab stops the clock rather than letting it run unseen; coming
    // back resumes it, so a brief tab-switch is not silently lost from the
    // record. Registered only once `day` is real (post-beginDay), since
    // resuming needs `day.dayNumber`. Unsubscribed in disposeSession.
    onVisibilityChange = (): void => {
      if (document.hidden) {
        flushEvening();
        save = closeAndTrimPlayHistory(save, clock.nowUtcMs());
        runGuarded('play-session-hide', () => persistWorld());
      } else if (!sessionDisposed) {
        // A tab left open past midnight stays on the day it began (N-56):
        // the day is never renumbered under the child's feet. The next
        // visit on the new date starts the new day.
        save = {
          ...save,
          playHistory: openPlaySession(save.playHistory ?? [], clock.nowUtcMs(), day.dayNumber),
        };
        runGuarded('play-session-resume', () => persistWorld());
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Playtime after the jobs (N-78): the count runs on a coarse tick and is
    // kept on the save as it goes, on hide, on leaving and on page hide, so
    // a reload resumes where it was and a refresh never buys more time.
    {
      const entry = eveningAtEntry();
      eveningClock = createEveningClock(save.evening, entry.phase, { rate: eveningRate });
      eveningTick();
      eveningTimer = window.setInterval(eveningTick, feel.evening.tickMs);
      onPageHide = (): void => {
        flushEvening();
        runGuarded('evening-pagehide', () => persistWorld());
      };
      window.addEventListener('pagehide', onPageHide);
    }

    // Gentle persistence request once there's something worth keeping.
    if ((save.daysCompleted ?? save.totalsHistory.length) >= 3) void saveStore.requestPersistence();
  }

  // --- lobby ---------------------------------------------------------------
  // (lobbyAudio, providerStore, ttsCache, pinAdultGate: constructed above,
  // household-wide.)

  // PWA install offer (platform strategy): the browser prompt was captured
  // silently at boot; the lobby shows OUR quiet offer only once the child
  // has real progress (≥ tuned game-days). Declining is final for the
  // session — the offer never returns until the next launch.
  let installOfferDeclined = false;
  const tabKeeperKey = 'little-acres.playing-keeper';

  function playFarm(profile: Profile, destination?: 'egg-stall'): void {
    try { sessionStorage.setItem(tabKeeperKey, profile.profileId); }
    catch { /* The keeper can still choose their farm manually. */ }
    // The gate card covers the screen until the farm has been drawn (N-75).
    const opening = openGate(root, lobbyAudio, profile.settings.reducedMotion);
    void paintFirst().then(() => openSession(profile, destination, opening)).then(() => opening.close()).catch((err: unknown) => {
      void opening.close();
      sessionOpen = false;
      console.error('[little-acres] failed to open session:', err);
      void evidenceStore.logDefect(
        'open-session',
        err instanceof Error ? `${err.name}: ${err.message}` : String(err),
      );
      void showLobby(profile.profileId, err instanceof GraphicsUnavailable);
    });
  }

  function clearDestination() {
    const url = new URL(location.href);
    if (!url.searchParams.has('world')) return;
    url.searchParams.delete('world');
    document.title = t('common.brand');
    try { history.replaceState(history.state, '', url); } catch { /* Optional. */ }
  }

  async function chooseWorld(profile: Profile, initialWorld?: string, entry: {
    fromFarm?: boolean;
    provisional?: boolean;
    needsKeeper?: boolean;
  } = {}): Promise<void> {
    if (sessionOpen || saveStore.isReadOnly) return;
    sessionOpen = true;
    function remember() {
      try { sessionStorage.setItem(tabKeeperKey, profile.profileId); }
      catch { /* Restricted storage still allows the picker. */ }
    }
    if (!entry.provisional) remember();
    try {
      const settings = new PreferencesStore(profile.settings);
      settings.attachRoot(document.documentElement);
      const { adventureMap } = await import('./adventures');
      const map = await adventureMap({
        initialWorld,
        homeFrom: entry.fromFarm ? 'farm' : undefined,
        prepareKeeper: entry.provisional && !entry.needsKeeper ? async () => {
          await saveStore.putProfile(profile);
          remember();
        } : undefined,
        pickKeeper: entry.needsKeeper ? destination => {
          sessionOpen = false;
          void showLobby(undefined, false, destination);
        } : undefined,
        profile: { ...profile, settings: settings.get() }, saveStore, evidenceStore, clock,
        appVersion: APP_VERSION, contentVersion: CONTENT_VERSION,
        audio: new SpeechAudioPrompt({ prefs: () => settings.get() }),
        onBack: () => { sessionOpen = false; void showLobby(profile.profileId); },
        onFarm: () => { sessionOpen = false; playFarm(profile); },
        onSettings: () => { sessionOpen = false; openLobbySettings(profile, true); },
        onParent: () => { sessionOpen = false; void openParentArea(profile.profileId); },
      });
      show(map);
      document.getElementById('la-boot')?.remove();
      map.querySelector('h1')?.focus({ preventScroll: true });
    } catch (error) {
      sessionOpen = false;
      console.error('[little-acres] opening worlds', error);
      await showLobby(profile.profileId);
    }
  }

  function deskRoute(open: boolean) {
    document.title = open ? t('desk.title') + ' · ' + t('common.brand') : t('common.brand');
    const url = new URL(location.href);
    if (open) url.searchParams.set('practice', 'everyday');
    else url.searchParams.delete('practice');
    try { history.replaceState(history.state, '', url); }
    catch { /* The start screen also works without a mutable address. */ }
  }

  async function openEveryday(): Promise<void> {
    if (sessionOpen || saveStore.isReadOnly) return;
    sessionOpen = true;
    lobbyAudio.cancel();
    try {
      const { everydayDesk } = await import('./everyday');
      const desk = await everydayDesk({
        saveStore, clock, appVersion: APP_VERSION, contentVersion: CONTENT_VERSION, audio: lobbyAudio,
        onBack: () => { deskRoute(false); sessionOpen = false; void showLobby(); },
      });
      show(desk);
      document.getElementById('la-boot')?.remove();
      deskRoute(true);
      desk.querySelector('h1')?.focus({ preventScroll: true });
    } catch (error) {
      sessionOpen = false;
      console.error('[proovit] opening everyday maths', error);
      deskRoute(false);
      await showLobby();
    }
  }

  async function showLobby(initialProfileId?: ProfileId, graphicsUnavailable = false, chosenPlace?: string): Promise<void> {
    currency = getCurrency((await meta.getDisplayCurrency()) ?? 'GBP');
    let selectedKeeper = initialProfileId;
    if (!selectedKeeper) {
      try { selectedKeeper = sessionStorage.getItem(tabKeeperKey) ?? undefined; }
      catch { /* Tab storage is optional in restricted browser sessions. */ }
    }
    const target = chosenPlace ?? new URL(location.href).searchParams.get('world') ?? '';
    const name = playableWorld(target) ? placeLabel(target) : undefined;
    document.title = name ? name + ' · ' + t('common.brand') : t('common.brand');
    const lobby = createLobby({
      startAt: name ? { id: target, name } : undefined,
      countryside: playableWorld('village'),
      initialProfileId: selectedKeeper,
      graphicsUnavailable,
      saveStore,
      audio: lobbyAudio,
      clock,
      formatMoney,
      installOffer: {
        available: (completedGameDays) =>
          !installOfferDeclined &&
          completedGameDays >= feel.shell.installOfferAfterGameDays &&
          canOfferInstall(),
        accept: () => {
          installOfferDeclined = true; // a captured prompt is single-use
          void offerInstall();
        },
        decline: () => {
          installOfferDeclined = true;
        },
      },
      onPlay: (profile, dest) => {
        clearDestination();
        if (!dest && playableWorld('village')) void chooseWorld(profile);
        else playFarm(profile, dest);
      },
      onWorlds: (profile, dest) => {
        clearDestination();
        if (dest === 'little-acres') playFarm(profile);
        else void chooseWorld(profile, dest);
      },
      onEveryday: () => { clearDestination(); void openEveryday(); },
      onGroup: () => void openParentArea(undefined, false, 'group'),
      onRestore: () => void openParentArea(undefined, false, 'files'),
      groups: async () => (await readPracticeRegister(saveStore.database)).groups,
      settleNotice: {
        due: () => isSettlementDue(pledge, clock.nowUtcMs()),
        open: () => void openParentArea(),
      },
      onWardrobe: (profile) => void openWardrobe(profile),
      onSettings: (profile) => openLobbySettings(profile),
      onParentArea: (id, practice) => void openParentArea(id, practice),
    });
    show(lobby.el, lobby.destroy);
    await lobby.refresh();
  }

  async function openWardrobe(chosenProfile: Profile): Promise<void> {
    let profile = chosenProfile;
    let save = (await saveStore.loadWorld(profile.profileId)) ?? newWorldSave(profile.profileId);
    const wardrobe = createWardrobe({
      costumes: shopItems.filter((i) => i.category === 'costume'),
      ownedIds: save.inventory.owned,
      outfit: outfitFromInventory(save.inventory),
      audio: lobbyAudio,
      reducedMotion: profile.settings.reducedMotion,
      formatMoney,
      look: profile.keeperLook,
      onLook: (look) => {
        // The profile carries the look, so the front door can draw it without opening a farm.
        const { keeperLook: _before, ...rest } = profile;
        profile = look ? { ...rest, keeperLook: look } : rest;
        void saveStore.putProfile(profile);
      },
      onEquip: (slot, costumeId) => {
        save = {
          ...save,
          inventory: {
            ...save.inventory,
            equippedOutfit: { ...outfitFromInventory(save.inventory), [slot]: costumeId },
          },
        };
        void saveStore.saveWorld(save);
      },
      onBack: () => void showLobby(),
    });
    show(wardrobe.el, wardrobe.destroy);
  }

  function openLobbySettings(profile: Profile, returnToWorlds = false): void {
    const prefsStore = new PreferencesStore(profile.settings, async (prefs) => {
      await saveStore.putProfile({ ...profile, settings: prefs });
    });
    prefsStore.attachRoot(document.documentElement);
    const settings = createSettings({
      prefs: prefsStore,
      audio: lobbyAudio,
      aiVoiceOn: () => providerStore.isConfigured() && providerStore.capabilities().betterVoice,
      onBack: () => returnToWorlds
        ? void chooseWorld({ ...profile, settings: prefsStore.get() }) : void showLobby(),
    });
    show(settings.el, settings.destroy);
  }

  async function openParentArea(initialProfileId?: ProfileId, openPractice = false, destination?: 'group' | 'files'): Promise<void> {
    const parentArea = createParentArea({
      deviceCheck,
      initialProfileId, openPractice, openGroup: destination === 'group',
      files: saveStore, openFiles: destination === 'files',
      saveStore,
      meta,
      audio: lobbyAudio,
      gate: pinAdultGate,
      currencies,
      formatMoney,
      group: {
        read: () => readPracticeRegister(saveStore.database),
        write: (value, keepers) => writePracticeRegister(saveStore, value, keepers),
      },
      tablePractice: {
        read: id => getMeta<PracticeSet>(saveStore.database, tablePracticeKey(id)),
        write: async (id, table) => {
          if (saveStore.isReadOnly) throw new Error('This tab is read-only');
          await putMeta(saveStore.database, tablePracticeKey(id), table);
        },
      },
      // Playtime after the jobs (N-78) lives on each keeper's own save. The
      // grown-ups' area is reached only from the front door, so no session
      // is open to overwrite it; the next farm visit reads it.
      // A keeper with no farm yet keeps the choice beside their profile
      // until their first visit makes one (`playtimeKey`).
      playtime: {
        read: async (id) => {
          const world = await saveStore.loadWorld(id);
          return world ? world.playtimeAfterChores : (await getMeta<PlaytimeSetting>(saveStore.database, playtimeKey(id))) ?? undefined;
        },
        write: async (id, setting) => {
          if (saveStore.isReadOnly) throw new Error('This tab is read-only');
          const world = await saveStore.loadWorld(id);
          if (world) await saveStore.saveWorld({ ...world, playtimeAfterChores: setting });
          else await putMeta(saveStore.database, playtimeKey(id), setting);
        },
      },
      mathsRecords: profileId => evidenceStore.iterate(profileId),
      journeys: id => saveStore.loadJourneys(id),
      weeklyRecords: async profileId => {
        const rows: EvidenceRecord[] = [];
        const since = weekStart(clock.nowUtcMs());
        // A probe this week may point to an earlier visit. Keep only those
        // earlier examples that the weekly note actually references.
        const recent = new Map<number, EvidenceRecord>();
        for await (const row of evidenceStore.iterate(profileId)) {
          if (row.timestamp >= since) {
            const source = row.task.probeSource;
            const earlier = source && recent.get(source.seq);
            if (earlier && earlier.timestamp < since && !rows.includes(earlier)) rows.push(earlier);
            rows.push(row);
          }
          recent.set(row.seq, row);
          if (recent.size > learning.adventures.recentRecords) recent.delete(recent.keys().next().value!);
        }
        return rows;
      },
      summariseProgress: async (profileId: ProfileId) => {
        const learner = await saveStore.loadLearner(profileId);
        if (!learner) return null;
        const items = await saveStore.loadItemStates(profileId);
        const durable = new Set(items
          .filter((item) => !item.teachingMode &&
            (item.masteryState === 'durable' || item.masteryState === 'maintenance'))
          .map((item) => item.atomId));
        return createLearnerModel({
          atoms, schedulerState: (id) => durable.has(id) ? 'durable' : null,
        }).summariseProgress(learner);
      },
      getPledge: () => pledge,
      setPledge: (next) => writePledge(next),
      nowUtc: () => clock.nowUtcMs(),
      onCreateProfile: () => void showLobby(),
      onBack: id => void showLobby(id ?? initialProfileId),
      onOpenAiSettings: () => openAiSettings(),
    });
    show(parentArea.el, parentArea.destroy);
  }

  /**
   * The AI settings screen — reached ONLY after `pinAdultGate.prove
   * ('ai-settings')` resolves true, proven here at the call site rather than
   * inside `createAiSettings` itself: the screen depends on the `AdultGate`
   * INTERFACE (never the PIN pad directly), and gating at the one place that
   * constructs it keeps that dependency to a single, easily-audited call.
   * A declined/cancelled gate returns straight to the parent area — nothing
   * about the AI settings screen is ever shown.
   */
  function openAiSettings(): void {
    void (async () => {
      const proven = await pinAdultGate.prove('ai-settings');
      if (!proven) return;
      const aiSettings = createAiSettings({
        providerStore,
        cache: ttsCache,
        audio: lobbyAudio,
        onBack: () => void openParentArea(),
      });
      show(aiSettings.el, aiSettings.destroy);
    })();
  }

  // Read-only flag changes: keep the notice truthful, and when this tab is
  // PROMOTED to writer (the other window closed — Web Locks path) re-show
  // the lobby so its Play button hands over a real, writable session.
  saveStore.onReadOnlyChange((isReadOnly) => {
    readOnlyNotice.hidden = !isReadOnly;
    if (!isReadOnly && !sessionOpen) void showLobby();
  });

  if (!saveStore.isReadOnly && new URL(location.href).searchParams.get('practice') === 'everyday') await openEveryday();
  else if (countryside && !saveStore.isReadOnly && !new URL(location.href).searchParams.has('world')) {
    // Looking around the countryside must not create a farm, a learner or even
    // a keeper. Only save the default keeper once they choose to start playing.
    const profiles = await saveStore.listProfiles();
    let remembered: string | null = null;
    try { remembered = sessionStorage.getItem(tabKeeperKey); } catch { /* optional */ }
    const active = profiles.find(p => p.profileId === remembered) ?? (profiles.length === 1 ? profiles[0] : undefined);
    const profile = active ?? createKeeperProfile(t('shell.create.nameDefault'), t('shell.create.farmDefault'), clock.nowUtcMs());
    await chooseWorld(profile, undefined, { provisional: !active, needsKeeper: !active && profiles.length > 0 });
  } else await showLobby();
}
