import * as THREE from 'three'
import { expect, it, vi } from 'vitest'
import { FarmView } from './farmView'
import { FarmPreview, type FarmEditPreview } from './farmPreview'
import { besideCoop, movedHome, planFarm, starterLayout, type Pt } from './layout'
import { buildFarmScene } from './scene'
import { P } from './palette'

const canvas = { left: 34, top: 16, width: 1152, height: 840 }

it.each([
  { left: 304, top: 86, width: 860, height: 638 },
  { left: 55, top: 140, width: 335, height: 452 },
  { left: 112, top: 65, width: 714, height: 270 },
])('matches the real camera and picks the farm through a $width by $height opening', bounds => {
  const onClosed = vi.fn()
  const view = new FarmView(() => canvas, vi.fn(), onClosed)
  view.resize(bounds)
  function project(p: Pt) {
    const point = new THREE.Vector3(p.x, 0, p.z).project(view.camera)
    const x = canvas.left + (1 + point.x) * canvas.width / 2
    const y = canvas.top + (1 - point.y) * canvas.height / 2
    const actual = view.screen(p)
    expect(actual?.x).toBeCloseTo(x)
    expect(actual?.y).toBeCloseTo(y)
    const ground = view.ground(x, y)
    expect(ground?.x).toBeCloseTo(p.x)
    expect(ground?.z).toBeCloseTo(p.z)
    return { x, y }
  }
  function fit() {
    for (const x of [-26, 26]) for (const z of [-26, 26]) project({ x, z })
    expect(view.screen({ x: 0, z: 0 })).toEqual({ x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 })
  }
  try {
    fit()
    expect(view.ground(bounds.left - 1, bounds.top + 2)).toBeNull()
    expect(view.ground(bounds.left + 1, bounds.top + bounds.height + 1)).toBeNull()
    const anchor = { x: 8, z: -6 }
    const point = project(anchor)
    view.zoom(2, point)
    expect(project(anchor).x).toBeCloseTo(point.x)
    expect(project(anchor).y).toBeCloseTo(point.y)
    view.pan(-50, 42)
    expect(project(anchor).x).toBeCloseTo(point.x - 50)
    expect(project(anchor).y).toBeCloseTo(point.y + 42)
    view.zoom(100)
    expect(view.screen({ x: -26, z: 26 })).toBeNull()
    view.fit()
    fit()
  } finally {
    view.close()
  }
  view.close()
  expect(onClosed).toHaveBeenCalledOnce()
  expect(view.ground(bounds.left, bounds.top)).toBeNull()
})

it('moves the whole chicken home and the pond, without disposing the actual models on close', () => {
  const plan = planFarm(['chicken', 'goat', 'chick', 'duck'], { chick: 'far' }, starterLayout())
  const farm = buildFarmScene(plan)
  farm.setExpansionBuilt(true)
  const marks = new FarmPreview()
  const preview = (state: FarmEditPreview) => marks.draw(farm, plan, state, 14)
  try {
    const ghost = marks.overlay.getObjectByName('farm-ghost')!
    const brood = farm.scene.getObjectByName('brooder') as THREE.Mesh
    const disposed = vi.fn()
    brood.geometry.addEventListener('dispose', disposed)
    const at = { x: 2, z: -7 }
    preview({
      selected: { kind: 'pen', species: 'chicken' },
      ghost: { kind: 'pen', species: 'chicken', at, valid: true },
    })
    const copy = ghost.children.find(part => (part as THREE.Mesh).geometry === brood.geometry)!
    expect(copy).toBeDefined()
    const original = brood.getWorldPosition(new THREE.Vector3())
    const moved = copy.getWorldPosition(new THREE.Vector3())
    const coop = plan.bySpecies.get('chicken')!.center
    expect(moved.x - original.x).toBeCloseTo(at.x - coop.x)
    expect(moved.z - original.z).toBeCloseTo(at.z - coop.z)
    const pond = { kind: 'pen', species: 'duck' } as const
    preview({ selected: pond, ghost: { ...pond, at, valid: false } })
    const meshes = ghost.children.slice()
    expect(meshes.length).toBeGreaterThan(0)
    preview({ selected: pond, ghost: { ...pond, at: { x: 4, z: -7 }, valid: true } })
    expect(ghost.children[0]).toBe(meshes[0])
    preview({ ghost: { kind: 'item', itemId: 'dec-windmill', at, rot: Math.PI / 4, valid: true } })
    expect(ghost.rotation.y).toBeCloseTo(Math.PI / 4)
    expect(ghost.children[0]).not.toBe(meshes[0])
    for (const itemId of ['farm-sign', 'farm-planter']) {
      preview({ ghost: { kind: 'item', itemId, at, rot: Math.PI / 4, valid: true } })
      const parts = ghost.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>[]
      expect(parts.length).toBeGreaterThan(3)
      expect(new Set(parts.map(m => m.material.color.getHex())).size).toBeGreaterThan(2)
      expect(parts.every(m => m.material.transparent)).toBe(true)
    }
    preview({ ghost: { kind: 'path', from: at, to: at, valid: false }, cursor: at })
    expect(ghost.visible).toBe(false)
    const inks = new Set<string>()
    marks.overlay.updateMatrixWorld()
    marks.overlay.traverseVisible(part => {
      if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshBasicMaterial) {
        inks.add('#' + part.material.color.getHexString())
        expect(part.matrixWorld.elements.every(Number.isFinite)).toBe(true)
      }
    })
    expect(inks.has(P.uiGentle)).toBe(true)
    marks.detach()
    expect(disposed).not.toHaveBeenCalled()
  } finally {
    marks.dispose()
    farm.dispose()
  }
})

it('marks both future brooder sites when another tool hits them and moves the reservation with the coop', () => {
  const plan = planFarm(['chicken', 'goat'], {}, starterLayout())
  const farm = buildFarmScene(plan)
  const marks = new FarmPreview()
  const chicken = plan.bySpecies.get('chicken')!
  const band = (state: FarmEditPreview) => {
    marks.draw(farm, plan, state, 12)
    const box = new THREE.Box3()
    marks.overlay.traverseVisible(part => {
      if (part instanceof THREE.Mesh && part.material.opacity === .5) box.expandByObject(part)
    })
    return box
  }
  try {
    const at = { x: 10, z: -8 }
    const moving = { kind: 'pen', species: 'chicken', at, valid: false } as const
    const moved = movedHome(chicken, at)
    for (const [home, ghost] of [[chicken, undefined], [moved, moving]] as const) {
      const near = besideCoop(home, 'near'), far = besideCoop(home, 'far')
      const box = band({ brooderBlocked: true, ghost })
      expect(box.min.x).toBeCloseTo(near.center.x - near.halfW)
      expect(box.max.x).toBeCloseTo(near.center.x + near.halfW)
      expect(box.min.z).toBeCloseTo(far.center.z - far.halfD)
      expect(box.max.z).toBeCloseTo(near.center.z + near.halfD)
    }
    expect(band({}).isEmpty()).toBe(true)
  } finally {
    marks.detach()
    marks.dispose()
    farm.dispose()
  }
})
