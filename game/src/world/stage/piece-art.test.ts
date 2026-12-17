/**
 * Piece art contract (the look pass): every piece is ONE mesh, pieces of a kind
 * share one geometry, every dressed kind is distinct from the plain token and
 * from the default blob, and a piece at scale 1 fits the layout pitch.
 */

import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildPieceMesh, isPieceKind, PIECE_KINDS } from './pieceArt'
import { createChoreRoom } from './roomScene'
import { StageRenderer } from './stageRenderer'

const FOOTPRINT_X = 0.36
const FOOTPRINT_Z = 0.4
const MAX_HEIGHT = 0.24

function size(mesh: THREE.Mesh): THREE.Vector3 {
  mesh.geometry.computeBoundingBox()
  return mesh.geometry.boundingBox!.getSize(new THREE.Vector3())
}

describe('pieceArt', () => {
  it.each(PIECE_KINDS)('%s is one mesh with at most one child', (kind) => {
    const m = buildPieceMesh(kind)
    expect(m).toBeInstanceOf(THREE.Mesh)
    expect(m.children.length).toBeLessThanOrEqual(1)
  })

  it.each(PIECE_KINDS)('two %s pieces share one geometry and one material', (kind) => {
    const a = buildPieceMesh(kind)
    const b = buildPieceMesh(kind)
    expect(a).not.toBe(b)
    expect(a.geometry).toBe(b.geometry)
    expect(a.material).toBe(b.material)
  })

  it('dresses every kind apart from the token and the default blob', () => {
    const token = buildPieceMesh('token')
    const blob = buildPieceMesh('mystery-thing')
    expect(isPieceKind('mystery-thing')).toBe(false)
    expect(token.geometry).toBeInstanceOf(THREE.CylinderGeometry)
    expect(blob.geometry).toBeInstanceOf(THREE.SphereGeometry)
    for (const kind of PIECE_KINDS) {
      if (kind === 'token') continue
      const m = buildPieceMesh(kind)
      expect(m.geometry, kind).not.toBe(token.geometry)
      expect(m.geometry, kind).not.toBe(blob.geometry)
      expect(m.material === token.material, kind).toBe(false)
      expect(m.material === blob.material, kind).toBe(false)
    }
  })

  it('draws every kind as a different shape from every other (bales alike)', () => {
    const kinds = PIECE_KINDS.filter((k) => k !== 'bedding-bale')
    const ids = kinds.map((k) => buildPieceMesh(k).geometry.uuid)
    expect(new Set(ids).size).toBe(kinds.length)
    expect(buildPieceMesh('straw-bundle').geometry).toBe(buildPieceMesh('bedding-bale').geometry)
  })

  it.each(PIECE_KINDS)('%s fits the layout pitch and stays low', (kind) => {
    const s = size(buildPieceMesh(kind))
    expect(s.x, 'x').toBeLessThanOrEqual(FOOTPRINT_X)
    expect(s.z, 'z').toBeLessThanOrEqual(FOOTPRINT_Z)
    expect(s.y, 'height').toBeLessThanOrEqual(MAX_HEIGHT)
  })

  it('centres every piece on its own box, so the mesh origin is inside it', () => {
    for (const kind of PIECE_KINDS) {
      const box = buildPieceMesh(kind).geometry.boundingBox!
      const c = box.getCenter(new THREE.Vector3())
      expect(Math.abs(c.x), kind).toBeLessThan(0.002)
      expect(Math.abs(c.y), kind).toBeLessThan(0.002)
      expect(Math.abs(c.z), kind).toBeLessThan(0.002)
    }
  })

  it('leaves shared geometry alone when the stage clears (units share it)', () => {
    const room = createChoreRoom('barn')
    room.resize(1024, 768)
    const stage = new StageRenderer({ room, canvas: null as never, reducedMotion: true })
    const units = Array.from({ length: 4 }, (_, i) => ({ id: 'u' + i, kind: 'carrot-piece' }))
    const layout = { units, containers: [{ id: 'c0', capacity: 4 }], propStyle: 'bowls' as const, sourceId: 's', leverId: 'l' }
    const shared = buildPieceMesh('carrot-piece').geometry
    let disposed = 0
    shared.addEventListener('dispose', () => disposed++)
    stage.setLayout(layout)
    stage.setLayout(layout) // clear() runs between the two layouts
    stage.destroy()
    expect(disposed).toBe(0)
    room.dispose()
  })
})
