/** Ground marks and a movable copy of the selected model. Keep the original
 * home and its animals in place until the keeper commits the move. */
import * as THREE from 'three'
import {
  besideCoop, landmarks, movedHome, outwardGatePoint, PATH_WIDTH,
  type FarmPlan, type HabitatLayout, type Pt,
} from './layout'
import { buildDecoration } from './models/decorations'
import { P } from './palette'
import type { FarmScene } from './scene'

type Pen = { kind: 'pen'; species: string }
type Path = { kind: 'path'; from: Pt; to: Pt }
type Ghost = (Path | (Pen & { at: Pt }) | { kind: 'item'; itemId: string; at: Pt; rot: number }) & { valid: boolean }

export interface FarmEditPreview {
  selected?: Pen | Path | { kind: 'item'; instanceId: string }
  ghost?: Ghost
  cursor?: Pt
  brooderBlocked?: boolean
}

const flat = <T extends THREE.BufferGeometry>(g: T): T => g.rotateX(-Math.PI / 2)
const edge = 26

/** Fade the uneditable countryside into the same shade of green beyond
 * its modelled edge, even on a tall phone or a very wide screen. */
function surroundings() {
  const positions: number[] = [], colours: number[] = [], faces: number[] = []
  const { r, g, b } = new THREE.Color(P.meadowDark)
  for (const [size, opacity] of [[edge, 0], [32, .35], [38, 1], [512, 1]] as const) {
    for (const [x, z] of [[-1, -1], [-1, 1], [1, 1], [1, -1]] as const) {
      positions.push(x * size, 0, z * size)
      colours.push(r, g, b, opacity)
    }
    const first = positions.length / 3 - 4
    if (!first) continue
    for (let i = 0; i < 4; i++) {
      const a = first + i, next = first + (i + 1) % 4
      faces.push(a, next, a - 4, a - 4, next, next - 4)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4))
  geometry.setIndex(faces)
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    transparent: true, vertexColors: true, depthTest: false, depthWrite: false,
  }))
}

const shapes = () => ({
  bar: flat(new THREE.PlaneGeometry()),
  disc: flat(new THREE.CircleGeometry(1, 48)),
  halo: flat(new THREE.RingGeometry(.72, 1.08, 48)),
  rim: flat(new THREE.RingGeometry(.8, 1, 48)),
  bankHalo: flat(new THREE.RingGeometry(.94, 1.06, 64)),
  bank: flat(new THREE.RingGeometry(.97, 1.03, 64)),
  arrow: flat(new THREE.ShapeGeometry(new THREE.Shape([
    [-.6, .16], [.02, .16], [.02, .53], [.66, 0], [.02, -.53], [.02, -.16], [-.6, -.16],
  ].map(([x, y]) => new THREE.Vector2(x, y))))),
})

export class FarmPreview {
  readonly root = new THREE.Group()
  readonly overlay = new THREE.Group()
  private readonly grid = new THREE.GridHelper(edge * 2, edge, P.uiPanel, P.uiPanel)
  private readonly surround = surroundings()
  private readonly geometry = shapes()
  private readonly inks = new Map<string, THREE.MeshBasicMaterial>()
  private readonly marks = new THREE.Group()
  private count = 0
  private scale = 1
  private readonly ghost = new THREE.Group()
  private readonly translucent = new Map<THREE.Material, THREE.Material>()
  private model = ''

  constructor() {
    this.root.name = 'farm-editor'
    this.grid.material.transparent = true
    this.grid.material.opacity = .18
    this.grid.material.depthWrite = false
    this.grid.position.y = .035
    this.ghost.name = 'farm-ghost'
    this.root.add(this.surround, this.grid)
    this.overlay.add(this.ghost, this.marks)
  }

  get visible(): boolean { return this.count > 0 }

  /** A drag only changes transforms. Reuse the same meshes and materials
   * across pointer moves, including the two ends of a growing path. */
  private mark(shape: keyof typeof this.geometry, ink: string, at: Pt, w: number, d = w, yaw = 0, opacity = 1): void {
    const key = ink + opacity
    let material = this.inks.get(key)
    if (!material) {
      material = new THREE.MeshBasicMaterial({
        color: ink, transparent: true, opacity, depthTest: false, depthWrite: false,
      })
      this.inks.set(key, material)
    }
    const geometry = this.geometry[shape]
    let mark = this.marks.children[this.count] as THREE.Mesh | undefined
    if (!mark) {
      mark = new THREE.Mesh(geometry, material)
      this.marks.add(mark)
    }
    mark.geometry = geometry
    mark.material = material
    mark.visible = true
    mark.renderOrder = 10 + this.count++
    mark.position.set(at.x, 0, at.z)
    mark.scale.set(w, 1, d)
    mark.rotation.y = yaw
  }

  private ring(at: Pt, radius: number, ink: string): void {
    this.mark('halo', P.uiPanel, at, radius)
    this.mark('rim', ink, at, radius)
  }

  private item(at: Pt, ink: string): void {
    this.ring(at, Math.max(1.2, 13 / this.scale), ink)
  }

  private path({ from, to }: Path, ink: string): void {
    const dx = to.x - from.x, dz = to.z - from.z
    const middle = { x: from.x + dx / 2, z: from.z + dz / 2 }
    const length = Math.hypot(dx, dz)
    const yaw = Math.atan2(-dz, dx)
    if (length > 0) {
      this.mark('bar', P.uiPanel, middle, length, PATH_WIDTH + .22, yaw)
      this.mark('bar', ink, middle, length, PATH_WIDTH, yaw)
      this.mark('bar', P.path, middle, length, PATH_WIDTH * .62, yaw)
    }
    const r = Math.max(.95, 8 / this.scale)
    for (const p of [from, to]) {
      this.mark('disc', P.uiPanel, p, r)
      this.mark('disc', ink, p, r * .72)
    }
  }

  private pen(h: HabitatLayout, ink: string): void {
    const { center, halfW: w, halfD: d } = h
    if (h.speciesId === 'duck') {
      const bank = landmarks.expansionPlotRadius
      this.mark('disc', ink, center, bank, bank, 0, .15)
      this.mark('bankHalo', P.uiPanel, center, bank)
      this.mark('bank', ink, center, bank)
    } else {
      this.mark('bar', ink, center, 2 * w, 2 * d, 0, .15)
      const weight = THREE.MathUtils.clamp(2.6 / this.scale, .12, .4)
      for (const [colour, stroke] of [[P.uiPanel, weight * 1.9], [ink, weight]] as const) {
        for (const side of [-1, 1]) {
          this.mark('bar', colour, { x: center.x + side * w, z: center.z }, stroke, 2 * d + stroke)
          this.mark('bar', colour, { x: center.x, z: center.z + side * d }, 2 * w + stroke, stroke)
        }
      }
    }

    // The gap can change sides as the pen moves across the green.
    const out = outwardGatePoint(h, 1)
    const yaw = Math.atan2(out.z - h.gate.z, h.gate.x - out.x)
    const r = THREE.MathUtils.clamp(12 / this.scale, .7, 1.5)
    this.mark('disc', P.uiPanel, h.gate, r)
    this.mark('disc', ink, h.gate, r * .84)
    this.mark('arrow', P.uiPanel, h.gate, r, r, yaw)
  }

  /** The near and far sites overlap. Shade their combined footprint once,
   * with a dashed edge to distinguish free ground from a built fence. */
  private chickSpace(coop: HabitatLayout, blocked: boolean): void {
    const near = besideCoop(coop, 'near'), far = besideCoop(coop, 'far')
    const x = near.center.x, z = (near.center.z + far.center.z) / 2
    const w = near.halfW, d = near.halfD + Math.abs(near.center.z - z)
    this.mark('bar', blocked ? P.uiGentle : P.straw, { x, z }, w * 2, d * 2, 0, blocked ? .5 : .28)
    const stroke = THREE.MathUtils.clamp(2 / this.scale, .08, .32)
    for (const horizontal of [true, false]) {
      const half = horizontal ? w : d
      const n = Math.round(2 * half / THREE.MathUtils.clamp(9 / this.scale, .6, 1.5))
      const step = half * 2 / n
      for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
        const along = (i + .5) * step - half
        const at = horizontal ? { x: x + along, z: z + side * d } : { x: x + side * w, z: z + along }
        this.mark('bar', P.uiPanel, at, step * .65, stroke, horizontal ? 0 : Math.PI / 2, blocked ? 1 : .8)
      }
    }
  }

  private faded(original: THREE.Material): THREE.Material {
    let copy = this.translucent.get(original)
    if (!copy) {
      copy = original.clone()
      copy.transparent = true
      copy.opacity = .75
      this.translucent.set(original, copy)
    }
    return copy
  }

  /** Only borrow the visible sculpt buffers. Cloning a whole object tree
   * would also copy the source art in userData and duplicate feed instances. */
  private borrow(root: THREE.Object3D, origin: Pt, flip = false): void {
    root.updateWorldMatrix(true, true)
    root.traverseVisible(part => {
      if (!(part instanceof THREE.Mesh) || part instanceof THREE.InstancedMesh || part.name === 'brooder-glow') return
      const mesh = new THREE.Mesh(part.geometry, this.faded(part.material))
      mesh.applyMatrix4(part.matrixWorld)
      mesh.position.x -= origin.x
      mesh.position.z -= origin.z
      if (flip) mesh.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1))
      this.ghost.add(mesh)
    })
  }

  private move(farm: FarmScene, plan: FarmPlan, g: Exclude<Ghost, Path>, ink: string): void {
    const h = g.kind === 'pen' && plan.bySpecies.get(g.species)
    const next = h && movedHome(h, g.at)
    const flip = !!(h && next && (h.gate.x - h.center.x) * (next.gate.x - g.at.x) < 0)
    const key = g.kind === 'pen' ? 'pen:' + g.species + flip : 'item:' + g.itemId
    const fresh = this.model !== key
    if (fresh) this.ghost.clear()
    this.model = key
    this.ghost.visible = true
    this.ghost.position.set(g.at.x, .06, g.at.z)
    this.ghost.rotation.y = g.kind === 'item' ? g.rot : 0
    if (g.kind === 'item') {
      if (fresh) {
        const built = buildDecoration(g.itemId)
        if (built) this.borrow(built.root, { x: 0, z: 0 })
      }
      this.item(g.at, ink)
      return
    }
    if (!h || !next) return
    const preview = (home: HabitatLayout, target: HabitatLayout) => {
      const ref = farm.habitatRefs.get(home.habitatId)
      // The fence and gate can flip while the furniture stays put.
      if (fresh && ref) for (const part of ref.root.children) {
        this.borrow(part, h.center, flip && part.userData.faceGate)
      }
      this.pen(target, ink)
    }
    preview(h, next)
    if (h.speciesId === 'chicken' && plan.chicks) {
      const c = plan.brooder.center
      preview(plan.brooder, movedHome(plan.brooder, { x: g.at.x + c.x - h.center.x, z: g.at.z + c.z - h.center.z }))
    }
  }

  draw(farm: FarmScene, plan: FarmPlan, state: FarmEditPreview | null, scale: number): void {
    this.scale = scale
    this.count = 0
    this.ghost.visible = false
    const { selected, ghost, cursor, brooderBlocked = false } = state ?? {}
    const accent = P.uiDoorAction
    const movingCoop = ghost?.kind === 'pen' && ghost.species === 'chicken'
    if (!plan.chicks && (brooderBlocked || movingCoop || (selected?.kind === 'pen' && selected.species === 'chicken'))) {
      const coop = plan.bySpecies.get('chicken')
      if (coop) this.chickSpace(movingCoop ? movedHome(coop, ghost.at) : coop, brooderBlocked)
    }
    if (selected?.kind === 'pen') {
      const h = plan.bySpecies.get(selected.species)
      if (h) this.pen(h, accent)
      if (h?.speciesId === 'chicken' && plan.chicks) this.pen(plan.brooder, accent)
    } else if (selected?.kind === 'item') {
      const item = farm.placedRefs.get(selected.instanceId)
      if (item) this.item(item.position, accent)
    } else if (selected?.kind === 'path') this.path(selected, accent)
    if (ghost) {
      const ink = ghost.valid ? P.uiGood : P.uiGentle
      if (ghost.kind === 'path') this.path(ghost, ink)
      else this.move(farm, plan, ghost, ink)
      if (!ghost.valid) {
        const at = ghost.kind === 'path' ? ghost.to : ghost.at
        const r = 10 / scale
        this.mark('disc', P.uiPanel, at, r)
        for (const sign of [-1, 1]) this.mark('bar', P.uiInk, at, r * 1.3, r * .3, sign * Math.PI / 4)
      }
    }
    if (cursor) {
      this.ring(cursor, 17 / scale, P.uiInk)
      if (ghost?.valid !== false) this.mark('disc', P.uiPanel, cursor, 3 / scale)
    }
    for (let i = this.count; i < this.marks.children.length; i++) this.marks.children[i]!.visible = false
  }

  detach(): void {
    this.root.removeFromParent()
    this.overlay.removeFromParent()
    this.ghost.clear()
    for (const material of this.translucent.values()) material.dispose()
    this.translucent.clear()
    this.model = ''
  }

  dispose(): void {
    this.grid.dispose()
    this.surround.geometry.dispose()
    this.surround.material.dispose()
    for (const shape of Object.values(this.geometry)) shape.dispose()
    for (const ink of this.inks.values()) ink.dispose()
  }
}
