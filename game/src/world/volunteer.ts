import * as THREE from 'three'
import { factoryRobot, discard } from './factoryRobot'
import type { Design } from '@core/session/factory'
import { barnPath, FEET_Y, type FarmPlan, type Pt } from './layout'
import { buildVisitor } from './models/characters'
import { cyl, grp, sphere } from './models/parts'
import { P } from './palette'
import { releaseSculpts, sculptMesh, type SculptData } from './sculpt'
import jug from './sculpt/data/jug.json'
import { angleLerp, dist, smoothingK } from './steering'

// Follow the same spine and branches that the farm actually drew, including
// moved pens. The nearest stop keeps the walk short on an expanded farm.
function waterRoute(plan: FarmPlan) {
  const spine = [...plan.paths[0]!, ...barnPath.slice(1)]
  const routes = []
  for (const pen of plan.pens) {
    const branch = plan.homePaths.get(pen.speciesId)
    if (!branch?.length) continue
    const junction = spine.findIndex(p => dist(p, branch[0]!) < .01)
    if (junction < 0) continue
    const points = [...spine.slice(0, junction), ...branch]
    const length = points.reduce((n, p, i) => i ? n + dist(points[i - 1]!, p) : n, 0)
    routes.push({ points, length, gate: pen.gate })
  }
  return routes.sort((a, b) => a.length - b.length)[0]
}

/** One water round per activation. The return walk can finish after the task is credited. */
export class FarmVolunteer {
  private readonly rig = buildVisitor(384, false) // blue cap and blue work shirt
  private readonly root = grp(0, 0, 0, this.rig.root)
  private readonly handle = grp(0, 0, 0)
  private readonly drops = Array.from({ length: 6 }, () => sphere(.040, P.water))
  private readonly lip = new THREE.Vector3()
  private readonly route: ReturnType<typeof waterRoute>
  private enabled = false
  private phase: 'out' | 'water' | 'back' | 'away' = 'away'
  private place = 0
  private elapsed = 0

  constructor(private readonly scene: THREE.Scene, plan: FarmPlan) {
    this.route = waterRoute(plan)
    this.root.name = 'farm-volunteer'
    this.root.visible = false
    this.rig.motion.carrying = true
    // The handle sits in the palm. The jug stays upright as the elbow moves.
    const can = sculptMesh(jug as SculptData)
    can.scale.setScalar(2.4)
    can.rotation.y = Math.PI / 2
    can.position.set(0, -.19, .26)
    this.handle.add(can)
    // A blue water-drop badge over the volunteer, readable from either side.
    const marker = grp(0, 2.01, 0,
      sphere(.108, P.waterDeep), cyl(.009, .098, .175, 10, P.waterDeep, 0, .106),
      sphere(.031, P.waterLight, -.04, .016, .084))
    this.rig.root.add(marker)
    this.root.add(this.handle, ...this.drops)
    scene.add(this.root)
  }

  private carrier?: THREE.Group
  setActive(active: boolean, design?: Design): void {
    if (design && !this.carrier) {
      this.carrier = factoryRobot(design)
      for (const part of this.rig.root.children) part.visible = false
      this.rig.root.add(this.carrier)
      this.handle.visible = false
    }
    if (active === this.enabled) return
    this.enabled = active
    if (!active || !this.route) {
      if (this.phase !== 'back') this.finish()
      return
    }
    const start = this.route.points[0]!
    this.rig.root.position.set(start.x, FEET_Y, start.z)
    this.rig.root.rotation.y = Math.PI
    this.root.visible = true
    this.phase = 'out'
    this.place = 1
    this.elapsed = 0
    this.pose(0, true, 0, 0)
  }

  gateUser(): Pt | null {
    return this.root.visible ? this.rig.root.position : null
  }

  private finish(): void {
    this.root.visible = false
    this.phase = 'away'
  }

  update(dt: number, reducedMotion: boolean): boolean {
    if (this.phase === 'away' || !this.route) return false
    const { points, length, gate } = this.route
    const actor = this.rig.root
    const p = actor.position
    const face = (q: Pt) => {
      const yaw = Math.atan2(q.x - p.x, q.z - p.z)
      actor.rotation.y = angleLerp(actor.rotation.y, yaw, smoothingK(.12, dt))
    }
    if (this.phase === 'water') {
      face(gate)
      this.elapsed += dt
      const tilt = THREE.MathUtils.smoothstep(this.elapsed, .35, 1)
        * (1 - THREE.MathUtils.smoothstep(this.elapsed, 2.65, 3.25))
      this.pose(dt, reducedMotion, 0, tilt)
      if (this.elapsed < 3.4) return false
      this.phase = 'back'
      this.place = points.length - 2
      return true
    }
    const speed = THREE.MathUtils.clamp(length / 16, 1.35, 2.8)
    const next = points[this.place]!
    const gap = dist(p, next)
    if (gap > 0) face(next)
    if (gap <= speed * dt) {
      p.set(next.x, FEET_Y, next.z)
      this.place += this.phase === 'out' ? 1 : -1
      if (this.place === points.length) this.phase = 'water'
      if (this.place < 0) this.finish()
    } else {
      p.x += (next.x - p.x) * speed * dt / gap
      p.z += (next.z - p.z) * speed * dt / gap
    }
    this.pose(dt, reducedMotion, speed, 0)
    return false
  }

  private pose(dt: number, still: boolean, speed: number, tilt: number) {
    const { root, motion, foreR, hand } = this.rig
    if (this.carrier) {
      this.handle.position.copy(root.position)
      this.handle.position.y += .65
    } else {
      motion.update(dt, speed ? 'walk' : 'idle', still, speed)
      foreR.localToWorld(this.handle.position.fromArray(hand))
    }
    this.handle.rotation.set(tilt * .99, root.rotation.y, 0, 'YXZ')
    if (!still && tilt > .7) this.handle.localToWorld(this.lip.set(0, .145, .46))
    this.drops.forEach((drop, i) => {
      drop.visible = !still && tilt > .7
      if (!drop.visible) return
      const t = (this.elapsed * 2.6 + i / this.drops.length) % 1
      drop.position.copy(this.lip)
      drop.position.y -= (this.lip.y - FEET_Y) * t * t
      drop.position.x += Math.sin(root.rotation.y) * .24 * t
      drop.position.z += Math.cos(root.rotation.y) * .24 * t
    })
  }

  dispose(): void {
    this.finish()
    if (this.carrier) discard(this.carrier)
    releaseSculpts(this.root, this.scene)
  }
}
