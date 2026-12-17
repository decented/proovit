/**
 * The radio's two homes (N-84): the child's choice on the profile (it saves,
 * reloads, and an older profile without it still loads), and the prop on
 * the farm (absent until shown, solid while it stands, reachable, clear of
 * everything else).
 */

import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { readRadioChoice } from '@app/audio/musicPlan'
import { defaultPreferences } from '@app/accessibility/prefs'
import { IdbSaveStore } from '@app/persistence/saveStore'
import { acquireTabGuard } from '@app/persistence/tabGuard'
import type { Profile } from '@core/types'
import { feel } from '@tuning/index'
import { InteractablesSystem } from '@world/interactables'
import { decorationSlots, landmarks, staticObstacles, eggStallObstacles } from '@world/layout'
import { FarmRadio } from '@world/radio'
import { isStandable } from '@world/steering'

async function openStore(): Promise<IdbSaveStore> {
  const guard = await acquireTabGuard({ disableWebLocks: true, channelName: `radio-${Math.random()}`, claimTimeoutMs: 10 })
  return IdbSaveStore.open({ factory: new IDBFactory(), tabGuard: guard })
}

const profile = (over: Partial<Profile> = {}): Profile => ({
  profileId: 'p1',
  displayName: 'Kit',
  farmName: 'My Farm',
  avatarSeed: 7,
  createdAtUtc: 1_700_000_000_000,
  settings: defaultPreferences(),
  ...over,
})

describe('the chosen station, per child', () => {
  it('saves and reloads, Off included', async () => {
    const store = await openStore()
    await store.putProfile(profile({ radioStation: 'hoedown' }))
    let [back] = await store.listProfiles()
    expect(readRadioChoice(back!.radioStation)).toBe('hoedown')
    await store.putProfile({ ...back!, radioStation: 'off' })
    ;[back] = await store.listProfiles()
    expect(readRadioChoice(back!.radioStation)).toBe('off')
    store.close()
  })

  it('loads an older profile with no station as the farm tune, unchanged', async () => {
    const store = await openStore()
    const old = profile()
    await store.putProfile(old)
    const [back] = await store.listProfiles()
    expect(back).toEqual(old)
    expect('radioStation' in back!).toBe(false)
    expect(readRadioChoice(back!.radioStation)).toBe('farm')
    store.close()
  })

  it('a profile from a newer build with a station this build does not know still loads', () => {
    expect(readRadioChoice('sea-shanty')).toBe('farm')
  })
})

describe('the radio on the farm', () => {
  function make() {
    const scene = new THREE.Scene()
    const seen: (string | null)[] = []
    const inter = new InteractablesSystem(() => ({ onProximity: (id) => seen.push(id) }))
    const radio = new FarmRadio(scene)
    return { scene, inter, radio }
  }

  it('is not there until shown: not visible, not interactable, not solid', () => {
    const { scene, inter, radio } = make()
    expect(scene.getObjectByName('farm-radio')!.visible).toBe(false)
    expect(inter.has('radio')).toBe(false)
    expect(radio.obstacles()).toEqual([])
    radio.dispose()
  })

  it('once shown it stands, can be used, and has an avoidance circle; hiding takes all three away', () => {
    const { scene, inter, radio } = make()
    radio.setVisible(true, inter)
    expect(scene.getObjectByName('farm-radio')!.visible).toBe(true)
    expect(inter.has('radio')).toBe(true)
    expect(radio.obstacles()).toEqual([{ x: feel.radio.at.x, z: feel.radio.at.z, r: feel.radio.obstacleRadiusM }])
    radio.setVisible(false, inter)
    expect(inter.has('radio')).toBe(false)
    expect(radio.obstacles()).toEqual([])
    radio.dispose()
    expect(scene.getObjectByName('farm-radio')).toBeUndefined()
  })

  it('stands clear of everything solid, and the keeper can get within reach of it', () => {
    const at = feel.radio.at
    const others = [...staticObstacles(), ...eggStallObstacles()]
    for (const o of others) {
      expect(Math.hypot(o.x - at.x, o.z - at.z), `${o.x},${o.z}`).toBeGreaterThan(o.r + feel.radio.obstacleRadiusM)
    }
    for (const slot of Object.values(decorationSlots)) {
      expect(Math.hypot(slot.x - at.x, slot.z - at.z)).toBeGreaterThan(1.5)
    }
    const withRadio = [...others, { x: at.x, z: at.z, r: feel.radio.obstacleRadiusM }]
    const reach = feel.radio.interactRangeM - 0.2
    const spots = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2
      return { x: at.x + Math.cos(a) * reach, z: at.z + Math.sin(a) * reach }
    })
    expect(spots.some((p) => isStandable(p, withRadio))).toBe(true)
    expect(feel.radio.interactRangeM).toBeGreaterThan(feel.radio.obstacleRadiusM + 0.6)
    // Near the farm office, where the evening is spent.
    expect(Math.hypot(landmarks.office.x - at.x, landmarks.office.z - at.z)).toBeLessThan(5)
  })
})
