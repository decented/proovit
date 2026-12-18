// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it, vi } from 'vitest'
import { defaultPreferences } from '@app/accessibility/prefs'
import { missionResult } from '@app/adventures/result'
import { createJourneySession } from '@app/adventures/session'
import { completedRegion, emptyJourney, isJourneyLog, withRegion } from '@app/adventures/state'
import { IdbEvidenceStore } from '@app/persistence/evidenceStore'
import { IdbSaveStore } from '@app/persistence/saveStore'
import { DAY_MS, fixedClock } from '@core/clock'
import type { AdventureProgress, Relation } from '../src/worlds/contract'
import { railwayIsland as world } from '../src/worlds/railway-island'
import { stations, type Station } from '../src/worlds/railway-island/missions'
import {
  advance, destination, dispatch, duty, exchanges, linkBit, links, networkOf,
  nextStop, stationBit, timetable, type Network,
} from '../src/worlds/railway-island/network'
import { controls } from '../src/worlds/railway-island/operations'
import { travel } from '../src/worlds/railway-island/tracks'

const audio = { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() }
const prefs = { ...defaultPreferences(), muteAll: true, reducedMotion: true }
const blank: AdventureProgress = { visits: {}, completed: 0 }
const initial: Network = { rails: 0, landmarks: 0 }
const at = (id: Station, relation: Relation = 'count', values: Record<string, number> = { total: 7 }) =>
  ({ mission: world.missions.find(m => m.id === id)!, relation, values })
const progressFor = (id: Station, progress = blank, ...saved: number[]) => ({
  ...completedRegion(progress, id), network: advance({ ...at(id), progress, saved }),
})

describe('connecting trains', () => {
  it('carries the actual load on each service, even if the answer was trips, a share or a missing part', () => {
    const jobs = [
      [at('harbour', 'count', { total: 9 }), 9],
      [at('harbour', 'addition', { a: 8, b: 3 }), 11],
      [at('harbour', 'missing-part', { capacity: 10, have: 7, missing: 3 }), 10],
      [at('cliff', 'subtraction', { start: 8, taken: 6 }), 2],
      [at('cliff', 'equal-sharing', { total: 18, groups: 3, perGroup: 6 }), 18],
      [at('signal', 'equal-groups', { total: 144, groups: 12, perGroup: 12 }), 144],
      [at('viaduct', 'grouping', { total: 20, groups: 4, perGroup: 5 }), 20],
    ] as const
    for (const [job, quantity] of jobs) expect(dispatch(initial, job).order?.quantity).toBe(quantity)
    expect(dispatch(initial, at('cliff', 'subtraction', { start: 3, taken: 3 })).order).toBeUndefined()
  })

  it('uses the least empty space, breaks ties with fewer trips and accounts for every final load', () => {
    for (const from of stations) {
      for (let total = 1; total <= 144; total++) {
        const { via } = dispatch(initial, at(from, 'count', { total })).order!
        const { places, trains, spare, final } = timetable(total, via)
        expect((trains - 1) * places + final).toBe(total)
        expect(final > 0 && final <= places).toBe(true)
        for (const route of Object.values(exchanges(from))) {
          const other = timetable(total, route)
          expect(spare < other.spare || spare === other.spare && trains <= other.trains).toBe(true)
        }
      }
    }
    expect(timetable(7, 'cliff')).toEqual({ trains: 2, places: 6, final: 1, spare: 5 })
  })

  it('keeps an order through other jobs and allows rerouting without creating or losing any cargo', () => {
    const ready = dispatch(initial, at('harbour'), 'ridge')
    expect(ready.order).toEqual({ from: 'harbour', via: 'cliff', quantity: 7, stage: 0 })
    expect(duty(ready.order, 'signal')).toBe('alternate')
    for (const id of ['harbour', 'signal', 'viaduct'] as const) {
      expect(dispatch(ready, at(id))).toBe(ready)
    }
    const exchanged = dispatch(ready, at('signal', 'count', { total: 5 }), 'here')
    expect(exchanged).toEqual({ order: { ...ready.order, via: 'signal', stage: 1 },
      rails: linkBit('harbour', 'signal'), landmarks: 0 })
    expect(dispatch(exchanged, at('cliff'), 'here')).toBe(exchanged)
    expect(dispatch(exchanged, at('signal'))).toBe(exchanged)
    expect(nextStop(exchanged.order!)).toBe('viaduct')
    expect(dispatch(exchanged, at('viaduct')).order).toEqual({ ...exchanged.order, stage: 2 })
  })

  it('opens real shortcuts and destination landmarks over several journeys, keeping repeat visits', () => {
    let progress = blank
    for (const from of stations) {
      const to = destination[from]
      for (const route of ['ridge', 'shore'] as const) {
        const via = exchanges(from)[route]
        progress = progressFor(from, progress, controls[route])
        expect(nextStop(networkOf(progress).order!)).toBe(via)
        progress = progressFor(via, structuredClone(progress))
        const transfer = networkOf(progress)
        expect(transfer.rails & linkBit(from, via)).toBeTruthy()
        expect(nextStop(transfer.order!)).toBe(to)
        progress = progressFor(to, structuredClone(progress))
        const arrived = networkOf(progress)
        expect(arrived.landmarks & stationBit(to)).toBeTruthy()
        expect(nextStop(arrived.order!)).toBeUndefined()
      }
    }
    expect(progress.visits).toEqual({ cliff: 6, harbour: 6, viaduct: 6, signal: 6 })
    expect(networkOf(progress)).toMatchObject({ rails: 15, landmarks: 15 })
    expect(isJourneyLog(withRegion(emptyJourney('driver'), world.id, progress))).toBe(true)
    const map = world.scene({ progress, prefs, audio, open: vi.fn() })
    expect(map.querySelectorAll('[data-link]')).toHaveLength(4)
    expect(map.querySelectorAll('[data-delivery]')).toHaveLength(4)
    expect(map.querySelector('[data-leg]')).toBeNull()
    expect(map.querySelector('.ri-depart')).toBeNull()
    for (const [a, b] of links) {
      expect(travel(a, b, 0)).not.toEqual(travel(a, b, 15))
      expect(travel(b, a, 0)).not.toEqual(travel(b, a, 15))
    }
  })

  it('accepts old visit-only saves and ignores malformed network data', () => {
    expect(networkOf(blank)).toEqual(initial)
    const data = progressFor('signal').network
    const malformed: Record<string, number>[] = [{ version: 2 }, { origin: 99 }, { via: data.origin! },
      { quantity: 0 }, { quantity: 145 }, { stage: 1.5 }, { origin: -2, rails: 16, landmarks: -1 }]
    for (const bad of malformed) {
      expect(networkOf({ network: { ...data, ...bad } })).toEqual(initial)
    }
  })
})

describe('the island timetable', () => {
  it('packs each line with the same visible load and shows only the chosen one after transfer', () => {
    const open = vi.fn()
    const start = progressFor('harbour', blank, controls.ridge)
    for (const progress of [start, progressFor('cliff', start)]) {
      const map = world.scene({ progress, prefs, audio, open })
      const details = map.querySelector<HTMLDetailsElement>('.ri-coaches')!
      expect(details.querySelector('.ri-trains')).toBeNull()
      details.open = true
      details.dispatchEvent(new Event('toggle'))
      details.dispatchEvent(new Event('toggle'))
      expect(details.querySelectorAll('.ri-service')).toHaveLength(progress === start ? 2 : 1)
      for (const line of details.querySelectorAll<HTMLElement>('.ri-service')) {
        expect(line.querySelectorAll('.ri-trains > svg')).toHaveLength(2)
        expect(line.querySelectorAll('[data-occupied=true]')).toHaveLength(7)
        expect(line.querySelectorAll('[data-occupied=false]')).toHaveLength(line.dataset.via === 'cliff' ? 5 : 1)
      }
      expect(open).not.toHaveBeenCalled()
    }
  })

  it('shows all stations, the actual train, a non-binding next stop and a static reduced-motion route', () => {
    const open = vi.fn()
    const start = progressFor('harbour', blank, controls.ridge)
    const map = world.scene({ progress: start, prefs, audio, open })
    expect(map.querySelector('[data-leg="harbour-cliff"]')).toBeTruthy()
    expect(map.querySelector('[data-engine="harbour"]')).toBeTruthy()
    expect(map.querySelector('.ri-freight b')?.textContent).toBe('7')
    expect(map.querySelector('.ri-times')?.textContent).toContain('2 trains with room for 6 each. The last carries 1.')
    for (const station of stations) {
      map.querySelector<HTMLButtonElement>('[data-station="' + station + '"]')!.click()
      expect(open).toHaveBeenLastCalledWith(station)
    }
    map.querySelector<HTMLButtonElement>('[data-connection="cliff"]')!.click()
    expect(open).toHaveBeenLastCalledWith('cliff')
    const progress = progressFor('cliff', start)
    const changed = world.scene({ progress, prefs, audio, open })
    expect(changed.querySelector('[data-leg="cliff-viaduct"]')).toBeTruthy()
    expect(changed.querySelector('[data-engine="cliff"]')).toBeTruthy()
    expect(changed.querySelector('animateMotion')).toBeNull()
    const live = world.scene({ progress, prefs: { ...prefs, reducedMotion: false }, audio, open })
    expect(live.querySelector('animateMotion')!.getAttribute('path')).toBe(travel('harbour', 'cliff', 15))
  })

  it('restores, undoes and changes the connection independently of loading and keeps the answer hidden', () => {
    const ctx = { ...at('harbour'), progress: blank, prefs, audio, change: vi.fn(), answer: vi.fn() }
    const board = world.bench({ ...ctx, saved: [0, controls.ridge] })
    const key = (id: string) => board.el.querySelector<HTMLButtonElement>('[data-control="' + id + '"]')!
    expect(key('ridge').getAttribute('aria-pressed')).toBe('true')
    expect(board.el.querySelector('.ri-orders')!.textContent).not.toContain('7')
    key('undo').click()
    expect(ctx.change).toHaveBeenLastCalledWith([0], 'undo')
    expect(key('auto').getAttribute('aria-pressed')).toBe('true')
    key('shore').click()
    expect(ctx.change).toHaveBeenLastCalledWith([0, controls.shore], 'keyboard')
    expect(board.el.querySelector('.ri-readout')!.textContent).toBe('Checked 1')
    board.solve()
    expect(board.el.querySelector('.ri-orders')!.textContent).toContain('The last carries 3.')
    expect(ctx.answer).not.toHaveBeenCalled()
    board.destroy()

    const progress = progressFor('harbour', blank, controls.shore)
    const alternate = world.bench({ ...ctx, ...at('cliff'), progress, saved: undefined })
    alternate.el.querySelector<HTMLButtonElement>('[data-control="here"]')!.click()
    expect(ctx.change).toHaveBeenLastCalledWith([controls.here], 'keyboard')
    alternate.solve()
    expect(alternate.el.querySelector('.ri-orders')!.textContent).toContain('The last carries 1.')
    expect(alternate.el.querySelector('.ri-orders')!.textContent).toContain('The new coastal line')
    alternate.destroy()
  })
})

describe('saved island orders', () => {
  it('keeps the same load for three visits, even after a decline or duplicate finish', async () => {
    const saveStore = await IdbSaveStore.open({
      factory: new IDBFactory(), tabGuard: { isReadOnly: false, subscribe: () => () => {}, dispose: () => {} },
    })
    const atUtc = 1_786_100_000_000
    const profile = { profileId: 'porter', displayName: 'Pat', farmName: 'Tide', createdAtUtc: atUtc, avatarSeed: 8, settings: prefs }
    const clock = fixedClock(atUtc)
    const evidenceStore = new IdbEvidenceStore(saveStore.database)
    const visit = () => createJourneySession({ profile, clock, saveStore, evidenceStore,
      worlds: [world], appVersion: 'test', contentVersion: 'test' })
    const timing = {
      decisionMs: 1300, executionMs: 2100, excludedMs: 0, interactionDemand: 'tap' as const,
      renderReadyAt: 200, firstActionAt: 1500, submittedAt: 3600, interrupted: false, backgroundMs: 0,
    }
    try {
      await saveStore.putProfile(profile)
      const finish = async (id: Station, route: 'number' | 'declined', pieces: number[] = []) => {
        const first = await visit()
        const job = first.create(world, at(id).mission)!
        await first.draft(world, { ...job.draft, pieces, usedManipulative: pieces.length > 0 })
        const again = await visit()
        const resumed = again.resume(world)!
        expect(resumed.draft.pieces).toEqual(pieces)
        const result = missionResult(resumed.task, resumed.draft, route, timing, true)
        expect(result.usedManipulative).toBe(false)
        await again.finish(world, resumed, result)
        await expect(again.finish(world, resumed, result)).rejects.toThrow()
        clock.advance(DAY_MS)
        return (await visit()).region(world)
      }
      const collected = await finish('harbour', 'number', [controls.ridge])
      const original = networkOf(collected).order!
      expect(original).toMatchObject({ from: 'harbour', via: 'cliff', stage: 0 })
      expect(await finish('cliff', 'declined')).toEqual(collected)
      const transfer = await finish('cliff', 'number')
      expect(networkOf(transfer).order).toEqual({ ...original, stage: 1 })
      const delivered = await finish('viaduct', 'number')
      expect(networkOf(delivered).order).toEqual({ ...original, stage: 2 })
      expect(delivered.visits).toEqual({ harbour: 1, cliff: 1, viaduct: 1 })
      expect(await saveStore.maxEvidenceSeq(profile.profileId)).toBe(3)
      expect(await saveStore.loadWorld(profile.profileId)).toBeNull()
    } finally { saveStore.close() }
  })
})
