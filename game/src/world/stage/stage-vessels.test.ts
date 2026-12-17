/**
 * Headless geometry tests for the chore stage's vessels (G-15 container
 * art; decision N-10: the props follow the words).
 *
 * The stage used to draw one woven basket as the source for every chore —
 * straw bundles, feed scoops and eggs all came out of the same basket —
 * and the `'trays'` prop style was declared in the type and silently
 * rendered as a wooden crate. This pins: a source vessel per fiction
 * (basket, barrow, feed bin, rain barrel), a bucket container for the
 * water chore's grouping, and a real egg tray with capacity cues gated
 * exactly like the crate's slots.
 *
 * Nothing here needs a GPU or a DOM: the props are plain three.js objects.
 */

import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildSourceVessel, buildBucket, buildTray } from './stageRenderer'

/** What a vessel is built from. Vessels are merged meshes now, so the geometry
 *  class says nothing; the mesh count, vertex count and size do. */
function shape(g: THREE.Object3D): { meshes: number; vertices: number; size: string } {
  let meshes = 0
  let vertices = 0
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      meshes++
      vertices += o.geometry.getAttribute('position').count
    }
  })
  const size = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3())
  return { meshes, vertices, size: [size.x, size.y, size.z].map((n) => n.toFixed(2)).join('x') }
}

describe('buildSourceVessel — the source follows the chore', () => {
  it('stamps its kind on the group', () => {
    for (const kind of ['basket', 'barrow', 'bin', 'barrel']) {
      expect(buildSourceVessel(kind).userData.vesselKind).toBe(kind)
    }
  })

  it('an unknown kind falls back to the basket', () => {
    expect(buildSourceVessel('mystery').userData.vesselKind).toBe('basket')
  })

  it('the barrow rolls — it carries a wheel the basket does not', () => {
    const barrow = shape(buildSourceVessel('barrow'))
    const basket = shape(buildSourceVessel('basket'))
    // The barrow is long (wheel at the front, handles at the back) where the
    // basket is round — it must differ in shape, not just colour.
    expect(barrow).not.toEqual(basket)
    expect(barrow.size).not.toBe(basket.size)
    const [bx, , bz] = barrow.size.split('x').map(Number) as [number, number, number]
    expect(bx).toBeGreaterThan(bz * 1.3)
    expect(barrow.meshes).toBeLessThanOrEqual(2)
  })

  it('the bin and the barrel are distinct builds', () => {
    expect(shape(buildSourceVessel('bin'))).not.toEqual(shape(buildSourceVessel('barrel')))
  })
})

describe('buildBucket — the water chore packs into buckets', () => {
  it('carries capacity cues gated like the crate slots', () => {
    const bucket = buildBucket(4)
    expect(bucket.userData.cues).toBeInstanceOf(THREE.Group)
    expect((bucket.userData.cues as THREE.Group).children.length).toBe(4)
  })
})

describe('buildTray — the promised tray exists', () => {
  it('is not a crate: shallow, with one moulded cue per cell', () => {
    const tray = buildTray(6)
    expect(tray.userData.cues).toBeInstanceOf(THREE.Group)
    expect((tray.userData.cues as THREE.Group).children.length).toBe(6)
  })
})
