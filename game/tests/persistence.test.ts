/**
 * Persistence tests — run on fake-indexeddb, node environment.
 * Covers: round-trips, commitOutcome atomicity, previous-good recovery,
 * profile cascade delete (incl. evidence), multi-tab read-only flag,
 * evidence batching/retry/defect log, unknown-newer preservation.
 */

import { newGarden, startPacking, pack } from '@core/session/garden'
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  EvidenceRecord,
  ItemState,
  LearnerState,
  Profile,
  WorldSave,
} from '@core/types'
import {
  isValidWorldSave,
  getMeta, putMeta, tablePracticeKey, journeyKey,
  openDatabase,
  requestToPromise,
  STORES,
  transactionDone,
} from '@app/persistence/db'
import { emptyJourney, completedRegion, regionOf, withRegion } from '@app/adventures/state'
import { IdbSaveStore } from '@app/persistence/saveStore'
import { IdbEvidenceStore } from '@app/persistence/evidenceStore'
import { acquireTabGuard } from '@app/persistence/tabGuard'
import { defaultPreferences } from '@app/accessibility/prefs'
import { learning } from '@tuning/index'
import { duckDef } from '@content/animals'
import { gbp } from '@content/currencies'
import { applyExpansionPurchase } from '@core/economy/expansion'
import { addHomeChores, startChore } from '@core/session/director'
import { planFarm, siteChoices } from '@world/layout'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function profileFixture(profileId: string): Profile {
  return {
    profileId,
    displayName: 'Kit',
    farmName: 'My Farm',
    avatarSeed: 7,
    createdAtUtc: 1_700_000_000_000,
    settings: defaultPreferences(),
  }
}

function worldFixture(profileId: string, dayNumber = 1): WorldSave {
  return {
    schemaVersion: 1,
    profileId,
    dayState: {
      dayNumber,
      phase: 'morning',
      chores: [
        { choreId: 'feeding', habitat: 'goat-pen', status: 'available', invitationsShown: 0 },
      ],
      visitorSeed: 42,
      deferredCues: [],
      mathsDecisionsMade: 0,
      momentsEnjoyed: 0,
      cleanliness: 0.8,
      optionalTasksDone: 0,
      closureOffersMade: 0,
      pendingConsequences: [],
      settlement: null,
      resumePoint: null,
    },
    wallet: { currencyCode: 'GBP', balanceMinor: 350, discrepancies: [] },
    inventory: {
      supplies: { 'feed-bag-goat': 2 },
      owned: [],
      placedDecorations: {},
      equippedCostume: null,
      pendingDeliveries: [],
    },
    animals: [
      {
        animalId: 'goat-1',
        speciesId: 'goat',
        name: 'Bramble',
        trust: 0.5,
        mood: 'content',
        fedToday: false,
        wateredToday: false,
      },
    ],
    habitatCleanliness: { 'goat-pen': 0.9 },
    reputationStars: 2,
    reputationRolling: 0.4,
    unlockedSpecies: ['goat', 'rabbit', 'chicken'],
    totalsHistory: [{ day: 1, totalMinor: 540 }],
    lastPlayedUtc: 1_700_000_100_000,
  }
}

function learnerFixture(profileId: string): LearnerState {
  return {
    schemaVersion: 1,
    profileId,
    atoms: {
      'mult.fact.6x7': {
        channels: {
          procedural: { alpha: 2, beta: 1, lastObservedDay: 3, effectiveEvidence: 3 },
        },
        support: { minimumHelpfulHint: null, independentSuccesses: 2, scaffoldedSuccesses: 1 },
        misconceptions: {},
        stage: 'M1',
        recentContextFamilies: ['goat-feeding'],
      },
    },
    strategies: {},
    access: {
      drag: {
        probability: 0.4,
        confidence: 0.6,
        evidenceCount: 3,
        distinctTasks: 2,
        distinctOccasions: 2,
        lastUpdatedDay: 3,
      },
    },
    latencyBaselines: { drag: { ewmaMs: 2400, n: 9 } },
    discoveryComplete: false,
  }
}

function itemFixture(profileId: string, cueItemId = 'mult.fact.6x7#symbolic'): ItemState {
  return {
    profileId,
    cueItemId,
    familyId: 'fam.mult.6x7x42',
    atomId: 'mult.fact.6x7',
    stabilityDays: 1.5,
    difficulty: 0.4,
    masteryState: 'learning',
    lastScoredReviewAt: 1_700_000_000_000,
    nextDueAt: 1_700_086_400_000,
    reviewCount: 3,
    unhintedSuccessDates: [1_699_920_000_000],
    recentOutcomes: [{ atUtc: 1_700_000_000_000, correct: true, hinted: false, scored: true }],
    teachingMode: false,
  }
}

function evidenceFixture(profileId: string, seq: number): EvidenceRecord {
  return {
    recordId: `rec-${profileId}-${seq}`,
    schemaVersion: learning.evidence.schemaVersion,
    appVersion: '0.1.0',
    modelVersion: 'lm-1.0.0',
    contentVersion: 'content-1',
    profileId,
    sessionId: 'session-1',
    seq,
    timestamp: 1_700_000_000_000 + seq,
    gameDay: 3,
    dayPhase: 'morning',
    task: {
      instanceId: 'tpl:1:99',
      templateId: 'tpl',
      templateVersion: '1',
      seed: 99,
      contentHash: 'abc123',
      atomIds: ['mult.fact.6x7'],
      cueItemId: 'mult.fact.6x7#symbolic',
      familyId: 'fam.mult.6x7x42',
      promptForm: 'symbolic',
      representation: 'animal-manipulative',
      symbolicAlongside: true,
      stage: 'M1',
      contextTags: ['goat', 'feeding'],
      contextFamily: 'goat-feeding',
      numericalParams: { a: 6, b: 7 },
      difficultyBand: 2,
      languageDemand: 'icon-label',
      interactionDemand: 'drag',
      demands: { motor: 2 },
      transferDistance: 'none',
      unknownSlot: 'total',
      scenarioTag: 'feeding',
    },
    selection: {
      purpose: 'due',
      schedulerReason: 'due review',
      reasonCodes: ['DUE'],
      predictedRecall: 0.84,
      previousIntervalSeconds: 90_000,
      contextNovelty: 'practised',
      delayedRecallOpportunity: true,
      longDelay: false,
      lowEvidentialWeight: false,
      isBridgeItem: false,
      isDelayedCheck: false,
    },
    response: {
      firstResponse: 42,
      finalResponse: 42,
      correct: true,
      selfCorrected: false,
      evidenceCredit: 1,
      errorType: null,
      matchedErrorRules: [],
      errorClass: 'none',
      strategyObservations: ['grouped'],
      scored: true,
      postErrorRetest: false,
      completionState: 'completed',
    },
    support: {
      hints: [],
      assistLevel: 0,
      scaffoldLevel: 'B',
      scaffolds: null,
      workedSolutionShown: false,
      usedManipulative: true,
      representationRevealCount: 0,
    },
    interaction: {
      latency: {
        decisionMs: 1800,
        executionMs: 2100,
        excludedMs: 400,
        interactionDemand: 'drag',
        renderReadyAt: 1000,
        firstActionAt: 2800,
        submittedAt: 4900,
        interrupted: false,
        backgroundMs: 0,
      },
      misdropCount: 0,
      undoCount: 0,
      nearMissCount: 0,
      dragCancellations: 0,
      instructionReplays: 0,
      randomSearch: false,
      adaptation: {
        presentationModesOffered: ['text', 'speech', 'icon'],
        presentationModesUsed: ['text'],
        inputMode: 'drag',
        adaptationReasonsActive: ['universalDefault'],
        accessDiscountApplied: 0,
        childRelativeLatencyZ: null,
      },
    },
    stateBefore: [
      {
        atomId: 'mult.fact.6x7',
        cueItemId: 'mult.fact.6x7#symbolic',
        stabilityDays: 1.5,
        difficulty: 0.4,
        masteryState: 'learning',
        channelMeans: { procedural: 0.66 },
        stage: 'M1',
        supportLevel: 1,
      },
    ],
    stateAfter: [
      {
        atomId: 'mult.fact.6x7',
        cueItemId: 'mult.fact.6x7#symbolic',
        stabilityDays: 2.2,
        difficulty: 0.39,
        masteryState: 'learning',
        channelMeans: { procedural: 0.7 },
        stage: 'M1',
        supportLevel: 1,
      },
    ],
    modelDeltaSummary: { stabilityDays: 0.7 },
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let counter = 0

async function openStore(factory: IDBFactory, readOnly = false): Promise<IdbSaveStore> {
  if (readOnly) {
    // Deterministic read-only guard for write-skip tests.
    return IdbSaveStore.open({
      factory,
      tabGuard: {
        isReadOnly: true,
        subscribe: () => () => undefined,
        dispose: () => undefined,
      },
    })
  }
  const guard = await acquireTabGuard({
    disableWebLocks: true,
    channelName: `test-${counter}-first-${Math.random()}`,
    claimTimeoutMs: 10,
  })
  return IdbSaveStore.open({ factory, tabGuard: guard })
}

let factory: IDBFactory

beforeEach(() => {
  factory = new IDBFactory()
  counter++
})

// ---------------------------------------------------------------------------
// Round-trips
// ---------------------------------------------------------------------------

describe('save round-trips', () => {
  it.each(siteChoices('duck', {}))('keeps the pond at %s and starts its jobs after reopening', async duck => {
    const store = await openStore(factory)
    const old = worldFixture('p1')
    const price = duckDef.unlockRequirements!.priceMinor
    const bought = applyExpansionPurchase({ ...old, wallet: { ...old.wallet, balanceMinor: price } }, duckDef, gbp)
    expect(bought.ok).toBe(true)
    const homeSites = { rabbit: duck === 'green' ? 'brook' : 'green', duck }
    const dayState = addHomeChores(old.dayState, duckDef)
    await store.saveWorld({ ...bought.save, homeSites, dayState })
    store.close()

    const reopened = await openStore(factory)
    const loaded = (await reopened.loadWorld('p1'))!
    reopened.close()
    expect(loaded.wallet.balanceMinor).toBe(0)
    const plan = planFarm(loaded.unlockedSpecies, loaded.homeSites)
    expect(plan.sites).toEqual(homeSites)
    const habitat = plan.pond!.habitatId
    const jobs = loaded.dayState.chores.filter(job => job.habitat === habitat)
    expect(jobs.map(job => job.choreId)).toEqual(['feeding', 'water', 'mucking-out', 'egg-collection'])
    for (const job of jobs) {
      const day = startChore(loaded.dayState, job.choreId, habitat)
      expect(day.chores).toContainEqual({ ...job, status: 'inProgress' })
      expect(day.chores[0]).toEqual(old.dayState.chores[0])
    }
    expect(addHomeChores(loaded.dayState, duckDef)).toBe(loaded.dayState)
  })

  it('leaves the gate ready if the pond arrives after morning jobs are done', () => {
    const day = worldFixture('p1').dayState
    const ready = { ...day, chores: day.chores.map(job => ({ ...job, status: 'done' as const })) }
    expect(addHomeChores(ready, duckDef)).toBe(ready)
    const open = { ...day, phase: 'gatesOpen' as const }
    expect(addHomeChores(open, duckDef)).toBe(open)
  })

  it('keeps the garden and a partly filled order with their own keeper', async () => {
    const store = await openStore(factory)
    const first = worldFixture('first')
    const second = worldFixture('second')
    const order = startPacking({
      ...newGarden(), stage: 'harvest', bed: ['flowers', 'beans', 'lettuce', null, null, null],
    })
    first.garden = { ...order, draft: pack(order.draft!, 0, true) }
    await store.saveWorld(first)
    await store.saveWorld(second)
    expect((await store.loadWorld('first'))?.garden).toEqual(first.garden)
    expect((await store.loadWorld('second'))?.garden).toBeUndefined()
    store.close()
  })

  it('round-trips Profile, WorldSave, LearnerState and ItemState fixtures', async () => {
    const store = await openStore(factory)
    const profile = profileFixture('p1')
    const world = worldFixture('p1')
    const learner = learnerFixture('p1')
    const item = itemFixture('p1')

    await store.putProfile(profile)
    await store.saveWorld(world)
    await store.saveLearner(learner)
    await store.commitOutcome(evidenceFixture('p1', 1), item)

    expect(await store.listProfiles()).toEqual([profile])
    expect(await store.loadWorld('p1')).toEqual(world)
    expect(await store.loadLearner('p1')).toEqual(learner)
    expect(await store.loadItemStates('p1')).toEqual([item])
    store.close()
  })

  it('round-trips EvidenceRecord through the evidence store', async () => {
    const store = await openStore(factory)
    const evidence = new IdbEvidenceStore(store.database)
    const record = evidenceFixture('p1', 1)
    evidence.append(record)
    await evidence.flush()

    const seen: EvidenceRecord[] = []
    for await (const r of evidence.iterate('p1')) seen.push(r)
    expect(seen).toEqual([record])
    expect(await evidence.countForProfile('p1')).toBe(1)
    store.close()
  })

  it('returns null for missing world/learner', async () => {
    const store = await openStore(factory)
    expect(await store.loadWorld('nobody')).toBeNull()
    expect(await store.loadLearner('nobody')).toBeNull()
    store.close()
  })
})

// ---------------------------------------------------------------------------
// Onboarding persistence
// ---------------------------------------------------------------------------

describe('onboarding persistence', () => {
  // Same optional-field pattern as valueTalkSeen: an old save simply means
  // the tour is still to come, and no schema bump is needed.
  it('rehydrates a save with no onboarding field as not-started', async () => {
    const store = await openStore(factory)
    const save = worldFixture('p1')
    delete (save as { onboarding?: unknown }).onboarding
    await store.saveWorld(save)
    const loaded = await store.loadWorld('p1')
    expect(loaded?.onboarding).toBeUndefined()
    store.close()
  })

  it('round-trips onboarding state', async () => {
    const store = await openStore(factory)
    const save = {
      ...worldFixture('p1'),
      onboarding: { status: 'running' as const, beatIndex: 2, seenBeats: ['hello', 'animals'] },
    }
    await store.saveWorld(save)
    const loaded = await store.loadWorld('p1')
    expect(loaded?.onboarding?.beatIndex).toBe(2)
    expect(loaded?.onboarding?.seenBeats).toEqual(['hello', 'animals'])
    store.close()
  })
})

// ---------------------------------------------------------------------------
// commitOutcome atomicity
// ---------------------------------------------------------------------------

describe('commitOutcome', () => {
  it('rolls back learner, local progress and item on an evidence collision', async () => {
    const store = await openStore(factory)
    const learner = learnerFixture('p1')
    const log = emptyJourney('p1')
    const before = worldFixture('p1')
    await store.commitOutcome(evidenceFixture('p1', 0), itemFixture('p1'), { learner, world: before, journeys: log })
    const advanced = withRegion(log, 'starbase', completedRegion(regionOf(log, 'starbase'), 'rover'))
    const updated = { learner: { ...learner, recentAnswers: [9] }, world: worldFixture('p1', 2), journeys: advanced }
    await expect(store.commitOutcome(evidenceFixture('p1', 0), itemFixture('p1','other'), updated)).rejects.toThrow()
    expect(await store.loadWorld('p1')).toEqual(before)
    expect(await store.loadLearner('p1')).toEqual(learner)
    expect(await store.loadJourneys('p1')).toEqual(log)
    expect(await store.loadItemStates('p1')).toHaveLength(1)
    await store.commitOutcome(evidenceFixture('p1', 1), itemFixture('p1', 'other'), updated)
    expect(await store.loadJourneys('p1')).toEqual(advanced)
    expect(await store.loadLearner('p1')).toEqual(updated.learner)
    expect(await store.loadWorld('p1')).toEqual(updated.world)
    store.close()
  })

  it('aborts on an uncloneable checkpoint without losing the sequence number', async () => {
    const store = await openStore(factory)
    const learner = { ...learnerFixture('p1'), bad: () => 42 }
    await expect(store.commitOutcome(evidenceFixture('p1', 0), itemFixture('p1'), { learner })).rejects.toThrow()
    expect(await store.maxEvidenceSeq('p1')).toBe(-1)
    expect(await store.loadItemStates('p1')).toEqual([])
    store.close()
  })

  it('refuses cross-keeper saves and recovers a damaged journey until deletion', async () => {
    const store = await openStore(factory)
    await expect(store.commitOutcome(evidenceFixture('p1', 0), null, {
      learner: learnerFixture('p1'), journeys: emptyJourney('p2'),
    })).rejects.toThrow()
    const log = emptyJourney('p1')
    await store.saveJourneys(log)
    await store.saveJourneys(withRegion(log, 'starbase', completedRegion(regionOf(log, 'starbase'), 'array')))
    const tx = store.database.transaction(STORES.meta, 'readwrite')
    const os = tx.objectStore(STORES.meta)
    const envelope = await requestToPromise(os.get(journeyKey('p1')))
    os.put({ ...envelope, current: { ...log, worlds: { starbase: { completed: 5, visits: {} } } } })
    await transactionDone(tx)
    expect(await store.loadJourneys('p1')).toEqual(log)
    await store.saveJourneys(emptyJourney('p2'))
    await store.deleteProfile('p1')
    expect(await store.loadJourneys('p1')).toBeNull()
    expect(await store.loadJourneys('p2')).toEqual(emptyJourney('p2'))
    store.close()
  })

  it('is atomic: a failed evidence append rolls back the item write', async () => {
    const store = await openStore(factory)
    await store.commitOutcome(evidenceFixture('p1', 1), itemFixture('p1'))

    // Same [profileId, seq] key → evidence add() fails → whole txn aborts.
    const conflicting = evidenceFixture('p1', 1)
    const newItem = itemFixture('p1', 'mult.fact.3x4#story')
    await expect(store.commitOutcome(conflicting, newItem)).rejects.toThrow()

    const items = await store.loadItemStates('p1')
    expect(items.map((i) => i.cueItemId)).toEqual(['mult.fact.6x7#symbolic'])

    const evidence = new IdbEvidenceStore(store.database)
    expect(await evidence.countForProfile('p1')).toBe(1)
    store.close()
  })
})

// ---------------------------------------------------------------------------
// Evidence seq seeding — max key, never record count
// ---------------------------------------------------------------------------

describe('maxEvidenceSeq', () => {
  it('returns -1 for an empty log, and the highest seq otherwise', async () => {
    const store = await openStore(factory)
    expect(await store.maxEvidenceSeq('p1')).toBe(-1)
    await store.commitOutcome(evidenceFixture('p1', 0), itemFixture('p1'))
    await store.commitOutcome(evidenceFixture('p1', 1), itemFixture('p1', 'a#x'))
    expect(await store.maxEvidenceSeq('p1')).toBe(1)
    store.close()
  })

  it('survives a seq hole: max stays ahead of count so a new session never collides', async () => {
    const store = await openStore(factory)
    // A failed write left a hole at seq 2 (0, 1, then 3 landed).
    await store.commitOutcome(evidenceFixture('p1', 0), itemFixture('p1'))
    await store.commitOutcome(evidenceFixture('p1', 1), itemFixture('p1', 'a#x'))
    await store.commitOutcome(evidenceFixture('p1', 3), itemFixture('p1', 'b#y'))

    const evidence = new IdbEvidenceStore(store.database)
    // Count-based seeding would reuse seq 3 and abort every commit; the
    // max-based seed continues cleanly past the hole.
    expect(await evidence.countForProfile('p1')).toBe(3)
    expect(await store.maxEvidenceSeq('p1')).toBe(3)
    const nextSeq = (await store.maxEvidenceSeq('p1')) + 1
    await expect(
      store.commitOutcome(evidenceFixture('p1', nextSeq), itemFixture('p1', 'c#z')),
    ).resolves.toBeUndefined()
    store.close()
  })

  it('is scoped per profile', async () => {
    const store = await openStore(factory)
    await store.commitOutcome(evidenceFixture('p1', 7), itemFixture('p1'))
    expect(await store.maxEvidenceSeq('p1')).toBe(7)
    expect(await store.maxEvidenceSeq('p2')).toBe(-1)
    store.close()
  })
})

// ---------------------------------------------------------------------------
// Recovery point
// ---------------------------------------------------------------------------

describe('previous-good recovery', () => {
  it('falls back to the previous world save when current is corrupted', async () => {
    const store = await openStore(factory)
    const day1 = worldFixture('p1', 1)
    const day2 = worldFixture('p1', 2)
    await store.saveWorld(day1)
    await store.saveWorld(day2)

    // Corrupt the CURRENT copy directly, keeping the envelope's previous.
    const db = store.database
    const tx = db.transaction(STORES.worlds, 'readwrite')
    const raw = await requestToPromise(tx.objectStore(STORES.worlds).get('p1'))
    ;(raw as { current: unknown }).current = { garbage: true }
    tx.objectStore(STORES.worlds).put(raw)
    await transactionDone(tx)

    const recovered = await store.loadWorld('p1')
    expect(recovered).toEqual(day1)
    store.close()
  })

  it('keeps the last valid copy as previous across repeated saves', async () => {
    const store = await openStore(factory)
    await store.saveWorld(worldFixture('p1', 1))
    await store.saveWorld(worldFixture('p1', 2))
    await store.saveWorld(worldFixture('p1', 3))
    const db = store.database
    const tx = db.transaction(STORES.worlds, 'readonly')
    const raw = (await requestToPromise(tx.objectStore(STORES.worlds).get('p1'))) as {
      current: WorldSave
      previous: WorldSave
    }
    expect(raw.current.dayState.dayNumber).toBe(3)
    expect(raw.previous.dayState.dayNumber).toBe(2)
    store.close()
  })
})

// ---------------------------------------------------------------------------
// Cascade delete
// ---------------------------------------------------------------------------

describe('deleteProfile', () => {
  it('cascades to world, learner, items and evidence — and only for that profile', async () => {
    const store = await openStore(factory)
    for (const id of ['p1', 'p2']) {
      await store.putProfile(profileFixture(id))
      await store.saveWorld(worldFixture(id))
      await store.saveLearner(learnerFixture(id))
      await store.commitOutcome(evidenceFixture(id, 1), itemFixture(id))
      await store.commitOutcome(evidenceFixture(id, 2), itemFixture(id, 'bonds.to10.7plus3#oral'))
    }
    const evidence = new IdbEvidenceStore(store.database)
    await putMeta(store.database, tablePracticeKey('p1'), 9)
    await putMeta(store.database, tablePracticeKey('p2'), 'bonds-10')
    await store.deleteProfile('p1')
    expect(await getMeta(store.database, tablePracticeKey('p1'))).toBeNull()
    expect(await getMeta(store.database, tablePracticeKey('p2'))).toBe('bonds-10')

    expect((await store.listProfiles()).map((p) => p.profileId)).toEqual(['p2'])
    expect(await store.loadWorld('p1')).toBeNull()
    expect(await store.loadLearner('p1')).toBeNull()
    expect(await store.loadItemStates('p1')).toEqual([])
    expect(await evidence.countForProfile('p1')).toBe(0)
    // p2 untouched
    expect(await store.loadWorld('p2')).not.toBeNull()
    expect((await store.loadItemStates('p2')).length).toBe(2)
    expect(await evidence.countForProfile('p2')).toBe(2)
    store.close()
  })
})

// ---------------------------------------------------------------------------
// Multi-tab guard
// ---------------------------------------------------------------------------

describe('multi-tab guard', () => {
  it('first tab is authoritative; a later tab gets the read-only flag', async () => {
    const channelName = `tabs-${Math.random()}`
    const first = await acquireTabGuard({ disableWebLocks: true, channelName, claimTimeoutMs: 40 })
    const later = await acquireTabGuard({ disableWebLocks: true, channelName, claimTimeoutMs: 400 })
    expect(first.isReadOnly).toBe(false)
    expect(later.isReadOnly).toBe(true)
    first.dispose()
    later.dispose()
  })

  it('two tabs opened inside the same claim window: exactly ONE becomes primary', async () => {
    // The regression this guards: both tabs post their claim while neither is
    // yet primary, nobody answers, and both timers fire — two writers. The
    // token tiebreak makes the outcome deterministic instead.
    const channelName = `tabs-race-${Math.random()}`
    const [a, b] = await Promise.all([
      acquireTabGuard({ disableWebLocks: true, channelName, claimTimeoutMs: 120 }),
      acquireTabGuard({ disableWebLocks: true, channelName, claimTimeoutMs: 120 }),
    ])
    const writers = [a, b].filter((g) => !g.isReadOnly)
    expect(writers).toHaveLength(1)
    a.dispose()
    b.dispose()
  })

  it('three simultaneous tabs still elect exactly one writer', async () => {
    const channelName = `tabs-race3-${Math.random()}`
    const guards = await Promise.all([
      acquireTabGuard({ disableWebLocks: true, channelName, claimTimeoutMs: 120 }),
      acquireTabGuard({ disableWebLocks: true, channelName, claimTimeoutMs: 120 }),
      acquireTabGuard({ disableWebLocks: true, channelName, claimTimeoutMs: 120 }),
    ])
    expect(guards.filter((g) => !g.isReadOnly)).toHaveLength(1)
    for (const g of guards) g.dispose()
  })

  it('a read-only store skips writes instead of corrupting the primary save', async () => {
    const primary = await openStore(factory)
    await primary.saveWorld(worldFixture('p1', 5))

    const readOnly = await openStore(factory, true)
    expect(readOnly.isReadOnly).toBe(true)
    await readOnly.saveWorld(worldFixture('p1', 99)) // resolves, writes nothing
    await readOnly.putProfile(profileFixture('p1'))

    const world = await primary.loadWorld('p1')
    expect(world?.dayState.dayNumber).toBe(5)
    expect(await primary.listProfiles()).toEqual([])
    primary.close()
    readOnly.close()
  })
})

// ---------------------------------------------------------------------------
// Evidence store behaviour
// ---------------------------------------------------------------------------

describe('evidence store', () => {
  it('enqueues synchronously and flushes in seq order', async () => {
    const store = await openStore(factory)
    const evidence = new IdbEvidenceStore(store.database)
    for (let seq = 1; seq <= 5; seq++) evidence.append(evidenceFixture('p1', seq))
    expect(evidence.pendingCount).toBe(5)
    await evidence.flush()
    expect(evidence.pendingCount).toBe(0)

    const seqs: number[] = []
    for await (const r of evidence.iterate('p1')) seqs.push(r.seq)
    expect(seqs).toEqual([1, 2, 3, 4, 5])
    store.close()
  })

  it('iterate honours fromSeq', async () => {
    const store = await openStore(factory)
    const evidence = new IdbEvidenceStore(store.database)
    for (let seq = 1; seq <= 4; seq++) evidence.append(evidenceFixture('p1', seq))
    await evidence.flush()
    const seqs: number[] = []
    for await (const r of evidence.iterate('p1', 3)) seqs.push(r.seq)
    expect(seqs).toEqual([3, 4])
    store.close()
  })

  it('re-queues a failed batch and logs a defect instead of throwing', async () => {
    const store = await openStore(factory)
    const evidence = new IdbEvidenceStore(store.database)
    // Duplicate keys inside one batch abort the whole transaction.
    evidence.append(evidenceFixture('p1', 1))
    evidence.append(evidenceFixture('p1', 1))
    await evidence.flush() // must not throw
    expect(evidence.pendingCount).toBe(2) // batch returned to the queue
    expect(await evidence.countForProfile('p1')).toBe(0)
    const defects = await evidence.readDefectLog()
    expect(defects.length).toBe(1)
    expect(defects[0]?.source).toBe('evidence-flush')
    store.close()
  })

  it('caps the defect-log ring buffer at defectLogMaxEntries', async () => {
    const store = await openStore(factory)
    const evidence = new IdbEvidenceStore(store.database)
    const max = learning.generator.defectLogMaxEntries
    for (let i = 0; i < max + 5; i++) {
      await evidence.logDefect('test', `entry-${i}`)
    }
    const log = await evidence.readDefectLog()
    expect(log.length).toBe(max)
    expect(log[log.length - 1]?.detail).toBe(`entry-${max + 4}`)
    expect(log[0]?.detail).toBe('entry-5')
    store.close()
  })

  it('preserves records with a newer schemaVersion untouched', async () => {
    const store = await openStore(factory)
    const evidence = new IdbEvidenceStore(store.database)
    const future = {
      ...evidenceFixture('p1', 1),
      schemaVersion: learning.evidence.schemaVersion + 1,
      fieldFromTheFuture: 'kept',
    } as EvidenceRecord
    evidence.append(future)
    await evidence.flush()
    const seen: EvidenceRecord[] = []
    for await (const r of evidence.iterate('p1')) seen.push(r)
    expect(seen[0]).toEqual(future)
    store.close()
  })

  it('deleteForProfile drops queued and stored records for that profile only', async () => {
    const store = await openStore(factory)
    const evidence = new IdbEvidenceStore(store.database)
    evidence.append(evidenceFixture('p1', 1))
    evidence.append(evidenceFixture('p2', 1))
    await evidence.flush()
    evidence.append(evidenceFixture('p1', 2)) // still queued
    await evidence.deleteForProfile('p1')
    expect(evidence.pendingCount).toBe(0)
    expect(await evidence.countForProfile('p1')).toBe(0)
    expect(await evidence.countForProfile('p2')).toBe(1)
    store.close()
  })
})

// ---------------------------------------------------------------------------
// Storage health
// ---------------------------------------------------------------------------

describe('storageHealth', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('keeps local availability distinct from unsupported persistence', async () => {
    const store = await openStore(factory)
    vi.stubGlobal('navigator', {})
    const health = await store.storageHealth()
    expect(health).toEqual({
      local: 'available', persistent: null, canRequest: false, estimateBytes: null, quotaBytes: null,
    })
    expect(await store.requestPersistence()).toBe(false)
    store.close()
  })

  it('checks without writing, asks only on request and can verify a later grant', async () => {
    const store = await openStore(factory)
    const tx = vi.spyOn(store.database, 'transaction')
    let granted = false
    const persist = vi.fn(async () => { granted = true; return true })
    vi.stubGlobal('navigator', { storage: {
      persisted: async () => granted, persist, estimate: async () => ({ usage: 34, quota: 100 }),
    } })
    expect(await store.storageHealth()).toEqual({
      local: 'available', persistent: false, canRequest: true, estimateBytes: 34, quotaBytes: 100,
    })
    expect(tx.mock.calls).toEqual([[STORES.meta, 'readonly']])
    expect(persist).not.toHaveBeenCalled()
    expect(await store.requestPersistence()).toBe(true)
    expect((await store.storageHealth()).persistent).toBe(true)
    expect(persist).toHaveBeenCalledTimes(1)
    store.close()
  })

  it('handles restricted browser access and independent API failures', async () => {
    const store = await openStore(factory)
    const blocked = () => { throw new DOMException('Blocked', 'SecurityError') }
    vi.stubGlobal('navigator', Object.defineProperty({}, 'storage', { get: blocked }))
    expect(await store.storageHealth()).toMatchObject({ persistent: null, canRequest: false })
    expect(await store.requestPersistence()).toBe(false)
    vi.stubGlobal('navigator', { storage: {
      persisted: blocked, persist: blocked, estimate: async () => ({ usage: NaN, quota: -10 }),
    } })
    expect(await store.storageHealth()).toMatchObject({
      persistent: null, estimateBytes: null, quotaBytes: null,
    })
    expect(await store.requestPersistence()).toBe(false)
    vi.stubGlobal('navigator', { storage: { persisted: async () => true, estimate: blocked } })
    expect(await store.storageHealth()).toMatchObject({ persistent: true, quotaBytes: null })
    store.close()
  })

  it('keeps the persistence result when the optional estimate never settles', async () => {
    const store = await openStore(factory)
    let started!: () => void
    const estimating = new Promise<void>(resolve => { started = resolve })
    vi.stubGlobal('navigator', { storage: {
      persisted: async () => true, estimate: () => new Promise(() => { started() }),
    } })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const reading = store.storageHealth()
    await estimating
    await vi.runAllTimersAsync()
    expect(await reading).toMatchObject({ persistent: true, quotaBytes: null })
    expect(vi.getTimerCount()).toBe(0)
    store.close()
  })

  it('distinguishes a read-only tab and a closed store from a healthy connection', async () => {
    const store = await openStore(factory, true)
    const persist = vi.fn(async () => true)
    vi.stubGlobal('navigator', { storage: { persisted: async () => true, persist } })
    expect(await store.storageHealth()).toMatchObject({ local: 'readOnly', canRequest: false })
    expect(await store.requestPersistence()).toBe(false)
    expect(persist).not.toHaveBeenCalled()
    store.close()
    expect(await store.storageHealth()).toMatchObject({
      local: 'unavailable', persistent: null, canRequest: false,
    })
  })
})

// ---------------------------------------------------------------------------
// Migration/versioning behaviour
// ---------------------------------------------------------------------------

describe('database open', () => {
  it('creates all seven stores, including v2 ttsCache', async () => {
    const db = await openDatabase(factory)
    expect([...db.objectStoreNames].sort()).toEqual([
      'evidence',
      'items',
      'learners',
      'meta',
      'profiles',
      'ttsCache',
      'worlds',
    ])
    db.close()
  })

  // A stale v1 tab left open must not hang openDatabase() forever — it
  // should settle (reject), not leave every caller waiting with nothing in
  // the console to explain why (db.ts's onblocked handler).
  it('rejects instead of hanging when an older-version connection blocks the upgrade', async () => {
    const staleConn = await requestToPromise(factory.open('little-acres', 1))
    await expect(openDatabase(factory)).rejects.toThrow(/blocked/i)
    staleConn.close()
  })
})

describe('load validation rejects corruption that would break the game', () => {
  function goodSave(): Record<string, unknown> {
    return {
      schemaVersion: 1,
      profileId: 'p1',
      dayState: {},
      wallet: { currencyCode: 'GBP', balanceMinor: 0, discrepancies: [] },
      inventory: { supplies: {}, owned: [], placedDecorations: {} },
      animals: [],
      habitatCleanliness: {},
      reputationStars: 3,
      reputationRolling: 0.5,
      unlockedSpecies: [],
      totalsHistory: [],
      lastPlayedUtc: 0,
    }
  }

  it('accepts a well-formed save', () => {
    expect(isValidWorldSave(goodSave())).toBe(true)
  })

  it('rejects NaN and Infinity where a number is required', () => {
    // `typeof NaN === 'number'`, so a shallow typeof check waves these
    // through — and IndexedDB uses structured clone, not JSON, so a NaN
    // written once SURVIVES and is reloaded for ever. Downstream,
    // `visitorCountFor` returned undefined and the child was sent to an
    // empty value box, which the payments module guarantees can never
    // happen. Rejecting here means the previous-good copy is used instead.
    for (const field of ['schemaVersion', 'reputationStars', 'lastPlayedUtc']) {
      for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        expect(isValidWorldSave({ ...goodSave(), [field]: bad }), `${field} = ${bad}`).toBe(false)
      }
    }
  })

  it('rejects a star rating outside the 1..5 the whole economy assumes', () => {
    for (const stars of [0, -1, 6, 99, 2.5]) {
      expect(isValidWorldSave({ ...goodSave(), reputationStars: stars }), `stars ${stars}`).toBe(
        false,
      )
    }
    for (const stars of [1, 2, 3, 4, 5]) {
      expect(isValidWorldSave({ ...goodSave(), reputationStars: stars })).toBe(true)
    }
  })
})
