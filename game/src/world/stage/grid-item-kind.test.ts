/**
 * Headless geometry tests for the array tray's cell art (decision N-10: "the
 * props follow the words").
 *
 * The tray used to build every array — a feed-tray count, a water-rack
 * count, a bedding count — out of the same white egg mesh, whatever the
 * task's item kind actually was. `buildCellItem` is the per-kind art
 * lookup; this pins it against a plain egg (the unset/backward-compatible
 * default), a water jug, a straw bundle and the feed-block fallback, and
 * then confirms `GridLayout.kind` actually reaches the built scene rather
 * than being accepted and silently ignored.
 *
 * Nothing here needs a GPU or a DOM: the props are plain three.js objects.
 */

import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildCellItem, createGridStage } from './gridStage'
import type { ChoreRoom } from './roomScene'
import { P } from '../palette'

function hexOf(colour: string): string {
  return new THREE.Color(colour).getHexString()
}

/** True when some vertex of the piece is (very nearly) this palette colour. */
function hasColour(m: THREE.Mesh, hex: string): boolean {
  const want = new THREE.Color(hex)
  const c = new THREE.Color()
  // The piece and its one optional child (a vessel's water surface).
  for (const part of [m, ...m.children]) {
    const attr = part instanceof THREE.Mesh ? part.geometry.getAttribute('color') : undefined
    if (!attr) continue
    for (let i = 0; i < attr.count; i++) {
      c.setRGB(attr.getX(i), attr.getY(i), attr.getZ(i))
      if (Math.abs(c.r - want.r) + Math.abs(c.g - want.g) + Math.abs(c.b - want.b) < 0.01) return true
    }
  }
  return false
}

describe('buildCellItem — art keyed by the task item kind', () => {
  it('draws an egg, elongated, when the kind is "egg"', () => {
    const m = buildCellItem('egg')
    expect(m.geometry).toBeInstanceOf(THREE.SphereGeometry)
    expect(m.userData.aspectY).toBe(1.25)
    expect(hexOf('#' + (m.material as THREE.MeshLambertMaterial).color.getHexString())).toBe(hexOf(P.chickenWhite))
  })

  it('falls back to the egg for an unset kind, so existing callers keep behaving as before', () => {
    const m = buildCellItem(undefined)
    expect(m.geometry).toBeInstanceOf(THREE.SphereGeometry)
    expect(m.userData.aspectY).toBe(1.25)
  })

  // The look changed from one plain primitive per kind to a single merged,
  // vertex-coloured mesh (pieceArt). These pin what each piece IS now: its
  // colours say what it is, and water is never drawn as feed.
  it('draws a cream enamel jug with water at the mouth, not an egg and not feed', () => {
    const m = buildCellItem('jug')
    expect(m.geometry).not.toBeInstanceOf(THREE.SphereGeometry)
    expect(m.userData.aspectY).toBe(1)
    expect(hasColour(m, P.enamel)).toBe(true)
    expect(hasColour(m, P.water)).toBe(true)
    expect(hasColour(m, P.feedPellet)).toBe(false)
  })

  it('draws a straw bundle for straw-bundle / bedding-bale / bale, not an egg', () => {
    for (const kind of ['straw-bundle', 'bedding-bale', 'bale']) {
      const m = buildCellItem(kind)
      expect(m.geometry, kind).not.toBeInstanceOf(THREE.SphereGeometry)
      expect(m.userData.aspectY, kind).toBe(1)
      expect(hasColour(m, P.straw), kind).toBe(true)
      expect(hasColour(m, P.twine), kind).toBe(true)
    }
  })

  it('draws a metal feed scoop heaped with pellets for "scoop" — never water-coloured (N-17)', () => {
    const m = buildCellItem('scoop')
    expect(m.userData.aspectY).toBe(1)
    expect(hasColour(m, P.scoopMetal)).toBe(true)
    expect(hasColour(m, P.feedPellet)).toBe(true)
    expect(hasColour(m, P.water)).toBe(false)
  })

  it('draws a carrot, and golden grain that is neither metal nor feed-brown', () => {
    const carrot = buildCellItem('carrot-piece')
    expect(hasColour(carrot, P.carrot)).toBe(true)
    expect(hasColour(carrot, P.carrotLeaf)).toBe(true)
    const grain = buildCellItem('grain-handful')
    expect(hasColour(grain, P.grain)).toBe(true)
    expect(hasColour(grain, P.scoopMetal)).toBe(false)
    expect(hasColour(grain, P.feedPellet)).toBe(false)
  })

  it('draws a dipper full of water for "water-scoop", and a plain block for unnamed kinds', () => {
    const water = buildCellItem('water-scoop')
    expect(hasColour(water, P.water)).toBe(true)
    expect(hasColour(water, P.waterLight)).toBe(true)
    expect(hasColour(water, P.feedPellet)).toBe(false)
    const other = buildCellItem('mystery-thing')
    expect(other.geometry).toBeInstanceOf(THREE.BoxGeometry)
    expect(hexOf('#' + (other.material as THREE.MeshLambertMaterial).color.getHexString())).toBe(
      hexOf(P.woodLight),
    )
  })

  it('keeps the token plain, and every kind distinct from every other', () => {
    const token = buildCellItem('token')
    expect(token.geometry).toBeInstanceOf(THREE.CylinderGeometry)
    expect(token.userData.aspectY).toBe(1)
    expect(hexOf('#' + (token.material as THREE.MeshLambertMaterial).color.getHexString())).toBe(hexOf(P.uiInk))
    const kinds = ['egg', 'jug', 'straw-bundle', 'scoop', 'carrot-piece', 'grain-handful', 'water-scoop', 'token']
    const geos = kinds.map((k) => buildCellItem(k).geometry.uuid)
    expect(new Set(geos).size).toBe(kinds.length)
  })

  it('draws a barrow-load of pieces that share one geometry per kind', () => {
    expect(buildCellItem('carrot-piece').geometry).toBe(buildCellItem('carrot-piece').geometry)
  })
})

/** A room that only needs to accept props and framing requests. */
function stubRoom(): ChoreRoom {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
  return {
    scene: new THREE.Scene(),
    camera,
    props: new THREE.Group(),
    resize: () => {},
    frameContent: () => {},
    dispose: () => {},
  } as unknown as ChoreRoom
}

describe('GridLayout.kind reaches the built tray', () => {
  it('a "jug" layout builds a jug piece into the scene, not the default egg sphere', () => {
    const room = stubRoom()
    const grid = createGridStage({ room, canvas: null as never, reducedMotion: true })
    grid.setLayout({ rows: 1, cols: 1, lidId: 'lid', showCups: false, kind: 'jug' })

    const group = room.props.children[0] as THREE.Group
    // A jug is one merged, vertex-coloured mesh (it has a colour attribute).
    const hasCylinder = group.children.some(
      (c) => c instanceof THREE.Mesh && c.geometry.getAttribute('color') !== undefined,
    )
    const hasSphere = group.children.some(
      (c) => c instanceof THREE.Mesh && c.geometry instanceof THREE.SphereGeometry,
    )
    expect(hasCylinder).toBe(true)
    expect(hasSphere).toBe(false)
  })

  it('an unset kind keeps building the original egg sphere', () => {
    const room = stubRoom()
    const grid = createGridStage({ room, canvas: null as never, reducedMotion: true })
    grid.setLayout({ rows: 1, cols: 1, lidId: 'lid', showCups: false })

    const group = room.props.children[0] as THREE.Group
    const hasSphere = group.children.some(
      (c) => c instanceof THREE.Mesh && c.geometry instanceof THREE.SphereGeometry,
    )
    expect(hasSphere).toBe(true)
  })
})
