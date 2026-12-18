import type { GameDayState } from '@core/types'
import type { KeeperSystem } from './keeper'
import { reach } from './reach'
import { feel } from '@tuning/index'
import * as THREE from 'three'
import { grp } from './models/parts'
import { FEET_Y, type Pt } from './layout'
import { sculptInstances, sculptMesh, type SculptData } from './sculpt'
import gravelChip from './sculpt/data/gravelChip.json'
import sweepBrush from './sculpt/data/sweepBrush.json'
import sweepCup from './sculpt/data/sweepCup.json'
import sweepPan from './sculpt/data/sweepPan.json'
import sweepPaper from './sculpt/data/sweepPaper.json'
import sweepWrapper from './sculpt/data/sweepWrapper.json'

const scraps = [
  { id:'cup', x:-1.02, z:-.34 },
  { id:'wrapper', x:-.19, z:-.49 },
  { id:'paper', x:-.55, z:.41 },
] as const
export type ScrapId = typeof scraps[number]['id']
export const scrapIds = scraps.map(s => s.id)
const panPoint = { x:.87, z:.04 }

const scrapModels: Record<ScrapId, unknown> = { cup: sweepCup, wrapper: sweepWrapper, paper: sweepPaper }
const prop = (data: unknown, x = 0, z = 0): THREE.Group => grp(x, 0, z, sculptMesh(data as SculptData))

export function scrapModel(id: ScrapId): THREE.Group { return prop(scrapModels[id]) }

/** Small pebbles pressed into the path, in two shades: two draw calls for all of them. */
function buildGravel(): THREE.InstancedMesh[] {
  const each = 16
  const at = new THREE.Matrix4()
  return [0, 1].map((coat) => {
    const chips = sculptInstances(gravelChip as unknown as SculptData, each, { coat })
    for (let k = 0; k < each; k++) {
      const i = k * 2 + (1 - coat)
      at.makeRotationY(i * 1.7)
      at.setPosition(((i*17)%37)/37*3.6-1.8,.001,((i*13)%31)/31*1.58-.79)
      chips.setMatrixAt(k, at)
    }
    return chips
  })
}

/** The wide farm view and the close-up use the very same gravel and props. */
export class PathSweep {
  readonly root = grp(0,FEET_Y+.006,17)
  readonly pieces = new Map(scraps.map(s => {
    const mesh = scrapModel(s.id)
    mesh.position.set(s.x,0,s.z)
    this.root.add(mesh)
    return [s.id,mesh] as const
  }))
  private readonly gravel = buildGravel()
  private readonly falling = new Map<ScrapId, number>()
  private readonly hand = new THREE.Group()
  private held?: ScrapId
  private readonly brush = prop(sweepBrush)
  private readonly pan = prop(sweepPan, panPoint.x, panPoint.z)
  private readonly panIds = new Set<ScrapId>()
  private readonly ray = new THREE.Raycaster()
  private readonly ground = new THREE.Plane(new THREE.Vector3(0,1,0),-FEET_Y-.006)
  private readonly point = new THREE.Vector3()

  constructor(scene: THREE.Scene) {
    this.root.rotation.y = Math.PI/2
    this.root.visible = false
    this.root.add(this.brush,this.pan)
    this.restBrush()
    // Small inset gravel chips give the close-up the texture of a worn path.
    this.root.add(...this.gravel)
    scene.add(this.root)
    this.root.updateMatrixWorld(true)
  }

  // The close-up arranges all the scraps on the sweeping mat. In free play
  // place each on the ground exactly where the visitor walked.
  scatter(ids: readonly ScrapId[], sites: GameDayState['pathSites']) {
    this.showLitter(ids)
    this.root.visible = !!ids.length
    for (const [id, piece] of this.pieces) {
      const site = sites?.[id]
      if (site) piece.position.set(this.root.position.z - site.z, 0, site.x)
    }
    this.root.updateMatrixWorld(true)
  }

  drop(id: ScrapId) {
    this.falling.set(id, 0)
  }

  update(dt: number) {
    for (const [id, elapsed] of this.falling) {
      const piece = this.pieces.get(id)!
      const time = elapsed + dt
      piece.position.y = Math.max(0, .83 - 4.9 * time * time)
      if (piece.position.y && piece.visible) this.falling.set(id, time)
      else this.falling.delete(id)
    }
  }

  carry(keeper: KeeperSystem, id?: ScrapId) {
    if (this.held === id) return
    this.held = id
    this.hand.removeFromParent()
    this.hand.clear()
    keeper.rig.motion.carrying = !!id
    if (!id) return
    this.hand.position.fromArray(keeper.rig.hand)
    this.hand.add(scrapModel(id))
    keeper.rig.foreR.add(this.hand)
  }

  /** In free play, only fallen litter is visible. */
  showLitter(ids: readonly ScrapId[]) {
    this.restore([], false)
    for (const [id, piece] of this.pieces) piece.visible = ids.includes(id)
  }

  // Keep the brush, pan and partially moved pieces where the keeper left them.
  addLitter(ids: readonly ScrapId[]) {
    for (const id of ids) this.pieces.get(id)!.visible = true
  }

  slidePan(z: number) {
    this.pan.position.z = THREE.MathUtils.clamp(z, -.53, .53)
    for (const id of this.panIds) this.collect(id)
  }

  stance(): Pt {
    return { x: this.pan.position.z - .19, z: this.root.position.z - this.pan.position.x - .79 }
  }

  holdPan(keeper: KeeperSystem) {
    keeper.moveStance(this.stance())
    const grip = this.pan.localToWorld(this.point.set(.56, .18, 0))
    reach(keeper.rig, 1, grip, feel.petting.armStretchMax)
  }

  restBrush() { this.brush.rotation.y = 0; this.placeBrush({x:-1.05,z:.63}) }
  placeBrush(p: Pt) { this.brush.position.set(p.x,0,p.z) }

  setToolsReady(ready: boolean) {
    for (const chip of this.gravel) chip.visible = ready
    this.pan.visible = this.brush.visible = ready
    this.pan.position.z = ready ? panPoint.z : -.60
    if (ready) this.restBrush()
    else this.brush.position.set(panPoint.x-.01,.06,-.60)
  }

  restore(ids: readonly string[], ready: boolean) {
    if (ready) this.falling.clear()
    this.panIds.clear()
    for (const s of scraps) {
      if (ids.includes(s.id)) this.collect(s.id)
      else this.pieces.get(s.id)!.position.set(s.x,0,s.z)
    }
    this.setToolsReady(ready)
  }

  private collect(id: ScrapId) {
    this.panIds.add(id)
    const index = scrapIds.indexOf(id)
    this.pieces.get(id)!.position.set(panPoint.x + (index===1 ? .1 : -.08),.035,this.pan.position.z+(index-1)*.175)
  }

  position(id: ScrapId | 'pan'): Pt {
    if (id === 'pan') return this.pan.position
    return this.pieces.get(id)!.position
  }

  /** Substeps keep contact reliable even when a device delivers sparse pointer events. */
  stroke(from: Pt, to: Pt): ScrapId[] {
    const dx = to.x-from.x, dz = to.z-from.z
    if (dx || dz) this.brush.rotation.y = Math.atan2(-dz,dx)
    const steps = Math.max(1,Math.ceil(Math.hypot(dx,dz)/.055))
    const collected: ScrapId[] = []
    for (let i=0;i<steps;i++) {
      const x=from.x+dx*i/steps, z=from.z+dz*i/steps
      for (const [id, mesh] of this.pieces) {
        const p = mesh.position
        if (!mesh.visible || this.panIds.has(id) || Math.abs(p.x-x)>.155 || Math.abs(p.z-z)>.22) continue
        p.x = THREE.MathUtils.clamp(p.x+dx/steps,-1.31,1.29)
        p.z = THREE.MathUtils.clamp(p.z+dz/steps,-.68,.68)
        if (Math.abs(p.x-panPoint.x)<.28 && Math.abs(p.z-this.pan.position.z)<.29) {
          this.collect(id)
          collected.push(id)
        }
      }
    }
    this.placeBrush(to)
    return collected
  }

  atPointer(x: number, y: number, canvas: DOMRect, camera: THREE.Camera): Pt {
    this.ray.setFromCamera(new THREE.Vector2((x-canvas.left)/canvas.width*2-1,1-(y-canvas.top)/canvas.height*2),camera)
    this.ray.ray.intersectPlane(this.ground,this.point)
    this.root.worldToLocal(this.point)
    return {x:THREE.MathUtils.clamp(this.point.x,-1.38,1.39), z:THREE.MathUtils.clamp(this.point.z,-.75,.75)}
  }

  screenAt(id: ScrapId | 'pan', canvas: DOMRect, camera: THREE.Camera) {
    const p = this.position(id)
    this.point.set(p.x,.052,p.z)
    this.root.localToWorld(this.point).project(camera)
    return {x:canvas.left+(this.point.x+1)*canvas.width/2,y:canvas.top+(1-this.point.y)*canvas.height/2}
  }
}
