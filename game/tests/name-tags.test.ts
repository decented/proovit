// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { GameDayState, WorldSave } from '@core/types'
import { isPlayerNamed, nameAnimal, recordCareDay } from '@core/economy/animalGrowth'
import { welcomeArrivals } from '@core/economy/arrivals'
import { arrivalQueue, companionCycle } from '@content/arrivals'
import { animalRegistry, goatDef, starterSpecies } from '@content/animals'
import { createWallet } from '@core/economy/wallet'
import { NameTags } from '@world/nameTags'
import type { AnimalView } from '@world/contract'

describe('isPlayerNamed', () => {
  const defaults = ['Bramble', 'Clover']
  it('trusts the flag', () => {
    expect(isPlayerNamed({ name: 'Bramble', named: true }, defaults)).toBe(true)
  })
  it('counts a name that is not one of the species defaults (older saves)', () => {
    expect(isPlayerNamed({ name: 'Rosie' }, defaults)).toBe(true)
  })
  it('leaves the stock names alone', () => {
    expect(isPlayerNamed({ name: 'Clover' }, defaults)).toBe(false)
    expect(isPlayerNamed({ name: 'Clover', named: false }, defaults)).toBe(false)
  })
  it('counts any name when the species has no defaults listed', () => {
    expect(isPlayerNamed({ name: 'Clover' }, [])).toBe(true)
  })
})

describe('nameAnimal marks the animal as named', () => {
  it('sets named, even when the child types a stock name', () => {
    const save = welcomeArrivals({
      schemaVersion: 1, profileId: 'p', dayState: null as unknown as GameDayState, wallet: createWallet('GBP'),
      inventory: { supplies: {}, owned: [], placedDecorations: {}, equippedCostume: null, pendingDeliveries: [] },
      animals: [], habitatCleanliness: {}, reputationStars: 2, reputationRolling: 0.3,
      unlockedSpecies: [...starterSpecies], totalsHistory: [], lastPlayedUtc: 0,
      arrivals: { lastArrivalAfterVisits: 0 }, careMornings: { count: 2, lastDate: null },
    } as WorldSave, animalRegistry, { queue: arrivalQueue, companions: companionCycle })
    const a = save.animals[0]!
    const ready = recordCareDay(recordCareDay(save, 3, x => x.animalId === a.animalId), 8, x => x.animalId === a.animalId)
    const renamed = nameAnimal(ready, a.animalId, goatDef.defaultNames[1] ?? 'Clover')!
    expect(renamed.animals[0]!.named).toBe(true)
    expect(isPlayerNamed(renamed.animals[0]!, goatDef.defaultNames)).toBe(true)
    expect(ready.animals[0]!.named).toBeUndefined()
  })
})

describe('NameTags layer', () => {
  const view = (id: string, name: string, named?: boolean): AnimalView =>
    ({ animalId: id, speciesId: 'goat', name, named, mood: 'content', fedToday: false })
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
  camera.position.set(0, 3, 6)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  const front = (_: string, out: THREE.Vector3) => { out.set(0, 1, 0); return true }
  const behind = (_: string, out: THREE.Vector3) => { out.set(0, 1, 30); return true }
  const tagEls = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>('.name-tag')]

  it('makes tags only for named animals, and follows renames, arrivals and departures', () => {
    const host = document.createElement('div')
    const tags = new NameTags(host)
    tags.sync([view('a', 'Bramble'), view('b', 'Rosie', true)])
    expect(tagEls(host).map(t => t.textContent)).toEqual(['Rosie'])
    tags.sync([view('a', 'Bramble'), view('b', 'Daisy', true), view('c', 'Moss', true)])
    expect(tagEls(host).map(t => t.textContent)).toEqual(['Daisy', 'Moss'])
    tags.sync([view('c', 'Moss', true)])
    expect(tagEls(host).map(t => t.textContent)).toEqual(['Moss'])
  })

  it('is hidden from assistive tech and never takes a tap', () => {
    const host = document.createElement('div')
    new NameTags(host)
    const layer = host.querySelector<HTMLElement>('.name-tags')!
    expect(layer.getAttribute('aria-hidden')).toBe('true')
    expect(layer.style.pointerEvents).toBe('none')
  })

  it('shows a tag in front of the camera at whole pixels, hides it behind, off, or when told to', () => {
    const host = document.createElement('div')
    const tags = new NameTags(host)
    tags.sync([view('b', 'Rosie', true)])
    const el = tagEls(host)[0]!
    tags.update(0.016, camera, 800, 600, true, true, front)
    expect(el.style.visibility).toBe('visible')
    const m = /translate\((-?\d+)px, (-?\d+)px\)/.exec(el.style.transform)
    expect(m).not.toBeNull()
    tags.update(0.016, camera, 800, 600, true, true, behind)
    expect(el.style.visibility).toBe('hidden')
    tags.update(0.016, camera, 800, 600, true, true, front)
    expect(el.style.visibility).toBe('visible')
    tags.update(0.016, camera, 800, 600, false, true, front)
    expect(el.style.visibility).toBe('hidden')
  })

  it('does not move under reduced motion, and may bob slightly otherwise', () => {
    const host = document.createElement('div')
    const tags = new NameTags(host)
    tags.sync([view('b', 'Rosie', true)])
    const el = tagEls(host)[0]!
    tags.update(0.016, camera, 800, 600, true, true, front)
    const still = el.style.transform
    for (let i = 0; i < 30; i++) tags.update(0.1, camera, 800, 600, true, true, front)
    expect(el.style.transform).toBe(still)
  })
})
