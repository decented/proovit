/**
 * The keeper — the child's avatar. Tap-to-walk (fence-aware routing that
 * detours around pens and enters them via their gates — steering.routeTo),
 * direct steering (WASD/arrows/virtual joystick), costume swaps,
 * and a walk cycle run by the rig's own motion. Movement values from
 * `tuning.feel.movement`.
 */

import { fullFarm } from './layout'
import * as THREE from 'three'
import { feel } from '@tuning/index'
import { FEET_Y, GROUND_HALF, landmarks, type ObstacleCircle, type Pt } from './layout'
import {
  applyKeeperCostume,
  applyKeeperLook,
  applyKeeperOutfit,
  buildKeeper,
  holdTool,
  type KeeperOutfit,
  type KeeperRig,
} from './models/characters'
import { buildShovel } from './models/muck'
import {
  angleLerp,
  clampToGround,
  dist,
  resolveCollisions,
  routeTo,
  smoothingK,
  stepBy,
  stepToward,
  withoutEnclosing,
} from './steering'

/**
 * The keeper stays inside the farm: the fence line runs at |x|,|z| ~ 27 and
 * the entrance gate sits at z = 24 — clamping just south of it keeps the
 * value box reachable while the world edge stays out of reach.
 */
function clampKeeper(p: { x: number; z: number }): { x: number; z: number } {
  return {
    x: Math.min(26, Math.max(-26, p.x)),
    z: Math.min(25.2, Math.max(-26, p.z)),
  }
}

export class KeeperSystem {
  readonly rig: KeeperRig
  private pos: Pt = { ...landmarks.keeperSpawn }
  private yaw = Math.PI
  private waypoints: Pt[] = []
  private walkResolve: ((arrived: boolean) => void) | null = null
  private stuckSeconds = 0
  private briskLeg = false
  private steerVec: Pt = { x: 0, z: 0 }
  private joystickVec: Pt = { x: 0, z: 0 }
  /** Other people on the farm (visitors): solid, and they move. Set each frame. */
  private bodies: readonly ObstacleCircle[] = []
  /**
   * The animals (N-83): steered round on a tap-walk, but never pushed
   * against. They make way for the keeper, who is never stopped by them.
   */
  private softBodies: readonly ObstacleCircle[] = []
  /**
   * Petting (N-52): standing, crouched or sat at a fixed spot, facing the
   * animal. While set, the keeper does not walk; `lift` raises the feet
   * (onto a bench seat).
   */
  private stance: { pose: 'stand' | 'crouch' | 'sit'; at: Pt; yaw: number; lift: number } | null = null

  constructor(
    scene: THREE.Scene,
    private readonly obstacles: readonly ObstacleCircle[],
    look?: unknown,
    private readonly plan = fullFarm,
  ) {
    this.rig = buildKeeper(look)
    this.rig.root.position.set(this.pos.x, FEET_Y, this.pos.z)
    scene.add(this.rig.root)
  }

  restorePosition(p: Pt): void {
    this.pos = { ...p }
    this.rig.root.position.set(p.x, FEET_Y, p.z)
  }

  get position(): Pt {
    return this.pos
  }

  /** Who else is standing about this frame: the keeper walks round them. */
  setBodies(bodies: readonly ObstacleCircle[]): void {
    this.bodies = bodies
  }

  /** The animals about this frame: the keeper walks round them, and they make way. */
  setSoftBodies(bodies: readonly ObstacleCircle[]): void {
    this.softBodies = bodies
  }

  get worldPosition(): THREE.Vector3 {
    return this.rig.root.position
  }

  get isMoving(): boolean {
    return this.waypoints.length > 0 || this.steerMagnitude() > feel.movement.joystickDeadZone
  }

  setCostume(costumeId: string | null): void {
    applyKeeperCostume(this.rig, costumeId)
  }

  /** Dress the keeper for a full outfit — slots compose (hat + wellies + …). */
  setOutfit(outfit: KeeperOutfit): void {
    applyKeeperOutfit(this.rig, outfit)
  }

  /** How the child chose the keeper to look; what they are wearing stays on. */
  setLook(look: unknown): void {
    applyKeeperLook(this.rig, look)
  }

  private heldTool: THREE.Object3D | null = null

  /**
   * A carried tool rides in the right hand (physical mucking), blade low and
   * ahead, with that arm held steady. Shared geometries — remove, never
   * dispose.
   */
  setHeldTool(tool: 'shovel' | null): void {
    if (this.heldTool) {
      this.heldTool.removeFromParent()
      this.heldTool = null
    }
    this.rig.motion.carrying = tool !== null
    if (tool === 'shovel') {
      this.heldTool = holdTool(this.rig, buildShovel())
    }
  }

  /**
   * Tap/click destination. Resolves `true` when the keeper arrives, `false`
   * when the walk was superseded or cancelled — callers that mount things at
   * the destination MUST check the result (a superseded walk resolves
   * immediately, far from the target).
   */
  walkToPoint(target: Pt): Promise<boolean> {
    this.settleWalkPromise(false) // supersede any in-flight walk — never leave a hanging promise
    this.waypoints = routeTo(this.pos, clampToGround(target, GROUND_HALF), this.plan)
    this.briskLeg = dist(this.pos, target) > feel.movement.runThresholdDistance
    return new Promise((resolve) => {
      this.walkResolve = resolve
    })
  }

  /** Take up (or leave, with null) a petting stance. Leaving puts the feet back on the ground where given. */
  setStance(stance: { pose: 'stand' | 'crouch' | 'sit'; at: Pt; yaw: number; lift: number } | null, leaveTo?: Pt): void {
    if (stance) {
      this.cancelWalk()
      this.stance = { ...stance, at: { ...stance.at } }
    } else if (this.stance) {
      this.stance = null
      if (leaveTo) this.pos = { ...leaveTo }
      // A bench seat or a spot beside a rock is inside a prop's circle: step
      // out of it now rather than popping out on the first step.
      this.pos = resolveCollisions(this.pos, this.obstacles, feel.movement.keeperRadiusM)
      for (const arm of [this.rig.armL, this.rig.armR]) arm.scale.setScalar(1)
    }
  }

  /** Shuffle along while in a stance (the hand going down an animal's back). */
  moveStance(at: Pt, yaw?: number): void {
    if (!this.stance) return
    this.stance.at = { ...at }
    if (yaw !== undefined) this.stance.yaw = yaw
  }

  get stancePose(): 'stand' | 'crouch' | 'sit' | null {
    return this.stance?.pose ?? null
  }

  cancelWalk(): void {
    this.waypoints = []
    this.settleWalkPromise(false)
  }

  /** Direct steering from keyboard (unit-ish vector; overrides tap-walk). */
  setSteerVector(x: number, z: number): void {
    this.steerVec = { x, z }
  }

  /** Virtual joystick vector from the DOM shell (null clears). */
  setJoystickVector(v: { x: number; y: number } | null): void {
    this.joystickVec = v ? { x: v.x, z: v.y } : { x: 0, z: 0 }
  }

  private steerMagnitude(): number {
    return Math.hypot(this.steerVec.x + this.joystickVec.x, this.steerVec.z + this.joystickVec.z)
  }

  update(dt: number, reducedMotion: boolean): void {
    const mv = feel.movement
    if (this.stance) {
      const st = this.stance
      this.pos = { ...st.at }
      this.yaw = reducedMotion ? st.yaw : angleLerp(this.yaw, st.yaw, smoothingK(mv.turnSmoothing, dt))
      this.rig.root.position.set(st.at.x, FEET_Y + st.lift, st.at.z)
      this.rig.root.rotation.y = this.yaw
      this.rig.motion.update(dt, st.pose === 'stand' ? 'idle' : st.pose, reducedMotion)
      return
    }
    let heading: number | null = null
    let moving = false

    const sx = this.steerVec.x + this.joystickVec.x
    const sz = this.steerVec.z + this.joystickVec.z
    if (Math.hypot(sx, sz) > mv.joystickDeadZone) {
      // Manual steering wins over tap-walk (farm-park-game-design.md §5.3)
      if (this.waypoints.length) this.cancelWalk()
      const r = stepBy(this.pos, sx, sz, mv.walkSpeed, dt, this.obstacles, mv.keeperRadiusM, this.bodies)
      this.pos = clampKeeper(r.pos)
      heading = r.heading
      moving = true
    } else if (this.waypoints.length) {
      const target = this.waypoints[0]!
      const speed = this.briskLeg ? mv.briskSpeed : mv.walkSpeed
      const before = { x: this.pos.x, z: this.pos.z }
      // Where the walk is going may lie inside a prop's circle (a bench seat,
      // a petting spot by a rock): those circles are not solid for this walk.
      const solid =
        this.waypoints.length === 1 ? withoutEnclosing(target, this.obstacles, mv.keeperRadiusM) : this.obstacles
      const r = stepToward(this.pos, target, speed, dt, solid, mv.arriveRadius, mv.keeperRadiusM, this.bodies, this.softBodies)
      this.pos = clampKeeper(r.pos)
      heading = r.heading
      moving = !r.arrived
      // Stuck watchdog: a blocked walk must never hang the game — if we make
      // no real progress for a while, give up on this waypoint gracefully.
      if (!r.arrived && dist(before, this.pos) < speed * dt * 0.15) {
        this.stuckSeconds += dt
        if (this.stuckSeconds > 2.5) {
          this.stuckSeconds = 0
          this.waypoints.shift()
          // Graceful give-up counts as arrival: the flow continues nearby.
          if (this.waypoints.length === 0) this.settleWalkPromise(true)
        }
      } else {
        this.stuckSeconds = 0
      }
      if (r.arrived) {
        this.stuckSeconds = 0
        this.waypoints.shift()
        if (this.waypoints.length === 0) this.settleWalkPromise(true)
      }
    }


    // Apply transform; the rig's own motion does the walking.
    this.rig.root.position.set(this.pos.x, FEET_Y, this.pos.z)
    if (heading !== null) {
      this.yaw = angleLerp(this.yaw, heading, smoothingK(mv.turnSmoothing, dt))
      this.rig.root.rotation.y = this.yaw
    }
    this.rig.motion.update(dt, moving ? 'walk' : 'idle', reducedMotion, this.briskLeg ? mv.briskSpeed : mv.walkSpeed)
  }

  private settleWalkPromise(arrived: boolean): void {
    if (this.walkResolve) {
      const r = this.walkResolve
      this.walkResolve = null
      r(arrived)
    }
  }

  dispose(): void {
    this.settleWalkPromise(false)
  }
}
