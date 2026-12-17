/**
 * Headless geometry tests for the packing stage's prop layout.
 *
 * The stage sized its crate grid on the EXPECTED group count — deliberately
 * excluding the spare crate, so the visible row stayed balanced — and then
 * placed every container into that grid anyway. The spare therefore had no
 * cell of its own and spilled out: an extra column past the lever on a
 * landscape screen, and on a portrait one an extra row that came down on top
 * of the basket the child was drawing bedding out of.
 *
 * Nothing here needs a GPU or a DOM: the props are plain three.js objects and
 * we only ask where they ended up.
 */

import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { StageRenderer, rowsForAspect } from './stageRenderer'
import type { ChoreRoom } from './roomScene'
import type { StageLayout } from './types'

/** A room that records the framing request and nothing else. */
function stubRoom(aspect: number): ChoreRoom & { framed: number[] | null } {
  const camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 100)
  camera.aspect = aspect
  const room = {
    scene: new THREE.Scene(),
    camera,
    props: new THREE.Group(),
    framed: null as number[] | null,
    resize: () => {},
    frameContent(halfWidth: number, halfDepth: number, centreZ = 0) {
      room.framed = [halfWidth, halfDepth, centreZ]
    },
    dispose: () => {},
  }
  return room
}

/** The renderer keeps its props private; a geometry test may look. */
interface RendererPeek {
  containers: Map<string, THREE.Group>
  source: THREE.Group | null
  lever: THREE.Group | null
}
const peek = (r: StageRenderer): RendererPeek => r as unknown as RendererPeek

/** Ground-plane footprint of an object, as [minX, maxX, minZ, maxZ]. */
function footprint(obj: THREE.Object3D): [number, number, number, number] {
  const box = new THREE.Box3().setFromObject(obj)
  return [box.min.x, box.max.x, box.min.z, box.max.z]
}

function overlaps(a: THREE.Object3D, b: THREE.Object3D): boolean {
  const [ax0, ax1, az0, az1] = footprint(a)
  const [bx0, bx1, bz0, bz1] = footprint(b)
  return ax0 < bx1 && bx0 < ax1 && az0 < bz1 && bz0 < az1
}

function layoutOf(containers: number, capacity = 3): StageLayout {
  return {
    sourceId: 'basket',
    leverId: 'lever',
    units: Array.from({ length: containers * capacity }, (_, i) => ({
      id: `u${i}`,
      kind: 'bedding-bale',
    })),
    containers: Array.from({ length: containers }, (_, i) => ({ id: `c${i}`, capacity })),
  }
}

// Portrait phone, portrait tablet and landscape desktop — the three tiers
// rowsForAspect distinguishes, which is where the grid shape comes from.
const ASPECTS = [0.5, 0.85, 1.6]

describe('packing stage layout', () => {
  it('never stands a crate on the basket or the lever, at any count or shape', () => {
    for (const aspect of ASPECTS) {
      for (let n = 2; n <= 6; n++) {
        const room = stubRoom(aspect)
        const renderer = new StageRenderer({ room, canvas: null as never, reducedMotion: true })
        renderer.setLayout(layoutOf(n))
        const p = peek(renderer)
        expect(p.source).not.toBeNull()
        expect(p.lever).not.toBeNull()
        for (const [id, crate] of p.containers) {
          const where = `aspect ${aspect}, ${n} crates, ${id}`
          expect(`${where}: ${overlaps(crate, p.source!)}`).toBe(`${where}: false`)
          expect(`${where}: ${overlaps(crate, p.lever!)}`).toBe(`${where}: false`)
        }
        renderer.destroy()
      }
    }
  })

  it('gives every crate its own cell, the spare included', () => {
    for (const aspect of ASPECTS) {
      const room = stubRoom(aspect)
      const renderer = new StageRenderer({ room, canvas: null as never, reducedMotion: true })
      renderer.setLayout(layoutOf(5))
      const crates = [...peek(renderer).containers.values()]
      for (let i = 0; i < crates.length; i++) {
        for (let j = i + 1; j < crates.length; j++) {
          expect(overlaps(crates[i]!, crates[j]!)).toBe(false)
        }
      }
      renderer.destroy()
    }
  })

  it('frames every prop it laid out, so nothing is cropped off the screen', () => {
    for (const aspect of ASPECTS) {
      const room = stubRoom(aspect)
      const renderer = new StageRenderer({ room, canvas: null as never, reducedMotion: true })
      renderer.setLayout(layoutOf(4))
      const framed = room.framed
      if (!framed) throw new Error('the stage never asked the room to frame anything')
      const [halfW, halfD, centreZ] = framed as [number, number, number]
      const p = peek(renderer)
      for (const obj of [...p.containers.values(), p.source!, p.lever!]) {
        const [x0, x1, z0, z1] = footprint(obj)
        expect(Math.max(Math.abs(x0), Math.abs(x1))).toBeLessThanOrEqual(halfW + 0.01)
        expect(z0).toBeGreaterThanOrEqual(centreZ - halfD - 0.01)
        expect(z1).toBeLessThanOrEqual(centreZ + halfD + 0.01)
      }
      renderer.destroy()
    }
  })

  it('still wraps the row to the shape of the screen', () => {
    expect(rowsForAspect(1.6)).toBe(1)
    expect(rowsForAspect(0.85)).toBe(2)
    expect(rowsForAspect(0.5)).toBe(3)
  })
})
