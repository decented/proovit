import * as THREE from 'three'
import {describe, expect, it} from 'vitest'
import {createChoreRoom} from './roomScene'
import {StageRenderer} from './stageRenderer'
import type {StagePropStyle} from './types'

/** Longer side of a piece's projected bounding box, in CSS pixels, from the
 * real playing camera. Every vertex of every mesh in the piece is projected. */
function projectedLongSide(mesh: THREE.Object3D, camera: THREE.Camera, width: number, height: number): number {
  const bounds = new THREE.Box2()
  const vertex = new THREE.Vector3()
  mesh.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return
    const vertices = child.geometry.getAttribute('position')
    for (let i = 0; i < vertices.count; i++) {
      vertex.fromBufferAttribute(vertices, i).applyMatrix4(child.matrixWorld).project(camera)
      bounds.expandByPoint(new THREE.Vector2((1 + vertex.x) * width / 2, (1 - vertex.y) * height / 2))
    }
  })
  return Math.max(bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y)
}

/** The smallest piece on screen in the default (not close-up) view, for a job
 * whose source holds `count` pieces and which has four containers (each sized for
 * a quarter of them). With `placed` > 0 that many pieces sit in the first container. */
function smallestPiece(style: StagePropStyle, kind: string, count: number, width: number, height: number, placed = 0, containers = 4, sourceStyle?: string): number {
  const room = createChoreRoom('pen')
  room.resize(width, height)
  const renderer = new StageRenderer({room, canvas: null as never, reducedMotion: true})
  const units = Array.from({length: count}, (_, i) => ({id: 'u' + i, kind}))
  renderer.setLayout({
    units,
    containers: Array.from({length: containers}, (_, i) => ({id: 'c' + i, capacity: Math.max(1, Math.ceil(count / containers))})),
    propStyle: style, sourceStyle: sourceStyle ?? (style === 'buckets' ? 'barrel' : style === 'crates' ? 'barrow' : 'basket'),
    sourceId: 's', leverId: 'l',
  })
  const contents: Record<string, string[]> = {}
  let next = 0
  for (let i = 0; i < containers; i++) {
    const take = i === 0 && placed ? placed : 0
    contents['c' + i] = units.slice(next, next + take).map(u => u.id)
    next += take
  }
  renderer.sync({contents, source: units.slice(next).map(u => u.id), latched: [], grabbed: null}, false)
  room.scene.updateMatrixWorld(true)
  const pieces = [...(renderer as unknown as {units: Map<string, THREE.Mesh>}).units.values()]
  const sizes = pieces.map(p => projectedLongSide(p, room.camera, width, height))
  renderer.destroy()
  room.dispose()
  return Math.min(...sizes)
}

describe('pieces are big enough to be the stars of the job room', () => {
  const typical: [StagePropStyle, string][] = [
    ['bowls', 'carrot-piece'], ['buckets', 'water-scoop'], ['crates', 'bedding-bale'],
  ]
  it.each(typical)('1024 x 768, %s / %s, 12 in the source: at least 60 px', (style, kind) => {
    const size = smallestPiece(style, kind, 12, 1024, 768)
    if (process.env.PIECE_SIZE_LOG) process.stderr.write(['SIZE', style, kind, 12, '1024x768', size.toFixed(1)].join(" ") + "\n")
    expect(size).toBeGreaterThanOrEqual(60)
  })
  // Every dressed kind, packed into what the job's own fiction packs it into.
  const fiction: [string, StagePropStyle, string][] = [
    ['carrot-piece', 'bowls', 'basket'], ['scoop', 'bowls', 'bin'], ['grain-handful', 'bowls', 'basket'],
    ['water-scoop', 'buckets', 'barrel'], ['jug', 'buckets', 'barrel'], ['straw-bundle', 'crates', 'barrow'],
    ['bedding-bale', 'crates', 'barrow'], ['egg', 'trays', 'basket'], ['token', 'crates', 'basket'],
  ]
  it.each(fiction)('1024 x 768, %s in its own containers: every piece, source or placed, at least 60 px', (kind, style, sourceStyle) => {
    const size = smallestPiece(style, kind, 12, 1024, 768, 3, 4, sourceStyle)
    if (process.env.PIECE_SIZE_LOG) process.stderr.write(['SIZE all', kind, size.toFixed(1)].join(' ') + '\n')
    expect(size).toBeGreaterThanOrEqual(60)
  })
  it('1024 x 768, bowls / scoop, 24 in the source: at least 44 px', () => {
    const size = smallestPiece('bowls', 'scoop', 24, 1024, 768)
    if (process.env.PIECE_SIZE_LOG) process.stderr.write(['SIZE bowls scoop 24 1024x768', size.toFixed(1)].join(" ") + "\n")
    expect(size).toBeGreaterThanOrEqual(44)
  })
  it('390 x 844 portrait, bowls / carrot-piece, 12 in the source: at least 40 px', () => {
    const size = smallestPiece('bowls', 'carrot-piece', 12, 390, 844)
    if (process.env.PIECE_SIZE_LOG) process.stderr.write(['SIZE bowls carrot-piece 12 390x844', size.toFixed(1)].join(" ") + "\n")
    expect(size).toBeGreaterThanOrEqual(40)
  })
  it.each(typical)('1024 x 768, %s / %s, pieces already placed in a container: at least 60 px', (style, kind) => {
    const size = smallestPiece(style, kind, 12, 1024, 768, 3)
    if (process.env.PIECE_SIZE_LOG) process.stderr.write(['SIZE placed', style, kind, '1024x768', size.toFixed(1)].join(" ") + "\n")
    expect(size).toBeGreaterThanOrEqual(60)
  })
})

describe('the whole bench stays on screen, with room to spare', () => {
  // The three shapes the layout tells apart, a phone, a tablet and a wide screen.
  const screens: [number, number][] = [[500, 1000], [850, 1000], [1280, 800], [1024, 768], [390, 844]]
  const props: [StagePropStyle, string, string][] = [
    ['bowls', 'carrot-piece', 'basket'], ['buckets', 'water-scoop', 'barrel'], ['crates', 'bedding-bale', 'barrow'], ['trays', 'egg', 'basket'],
  ]
  it.each(screens.flatMap(([w, h]) => props.map(p => [w, h, ...p] as [number, number, StagePropStyle, string, string])))(
    '%i x %i, %s / %s: source, every container and the lever sit well inside the frame', (width, height, style, kind, sourceStyle) => {
    const room = createChoreRoom('pen')
    room.resize(width, height)
    const renderer = new StageRenderer({room, canvas: null as never, reducedMotion: true})
    const units = Array.from({length: 12}, (_, i) => ({id: 'u' + i, kind}))
    renderer.setLayout({
      units, containers: Array.from({length: 5}, (_, i) => ({id: 'c' + i, capacity: 3})),
      propStyle: style, sourceStyle, sourceId: 's', leverId: 'l',
    })
    room.scene.updateMatrixWorld(true)
    const {containers, source, lever} = renderer as unknown as {containers: Map<string, THREE.Group>, source: THREE.Group, lever: THREE.Group}
    const margin = 0.012 * Math.min(width, height)
    for (const prop of [...containers.values(), source, lever]) {
      const box = new THREE.Box2()
      const vertex = new THREE.Vector3()
      prop.traverse(child => {
        if (!(child instanceof THREE.Mesh)) return
        const points = child.geometry.getAttribute('position')
        for (let i = 0; i < points.count; i++) {
          vertex.fromBufferAttribute(points, i).applyMatrix4(child.matrixWorld).project(room.camera)
          box.expandByPoint(new THREE.Vector2((1 + vertex.x) * width / 2, (1 - vertex.y) * height / 2))
        }
      })
      expect(box.min.x).toBeGreaterThan(margin)
      expect(box.min.y).toBeGreaterThan(margin)
      expect(box.max.x).toBeLessThan(width - margin)
      expect(box.max.y).toBeLessThan(height - margin)
    }
    renderer.destroy()
    room.dispose()
  })
})

describe('the arrangement holds still while the job is being done', () => {
  it.each([[1024, 768], [390, 844], [850, 1000]])(
    '%i x %i: setting the work insets, or laying the same job out again, never moves a container', (width, height) => {
    const room = createChoreRoom('pen')
    room.resize(width, height)
    const renderer = new StageRenderer({room, canvas: null as never, reducedMotion: true})
    const units = Array.from({length: 12}, (_, i) => ({id: 'u' + i, kind: 'carrot-piece'}))
    const layout = {
      units, containers: Array.from({length: 4}, (_, i) => ({id: 'c' + i, capacity: 3})),
      propStyle: 'bowls' as const, sourceStyle: 'basket', sourceId: 's', leverId: 'l',
    }
    const where = () => [...(renderer as unknown as {containers: Map<string, THREE.Group>}).containers.values()]
      .map(c => c.position.toArray().map(n => n.toFixed(4)).join(','))
    renderer.setLayout(layout)
    const before = where()
    // The shell reserves room for its prompt bar and buttons after the first layout.
    renderer.setWorkInsets(150, 90)
    expect(renderer.needsRelayout()).toBe(false)
    renderer.setLayout(layout)
    expect(where()).toEqual(before)
    renderer.destroy()
    room.dispose()
  })
})

