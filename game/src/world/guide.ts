/**
 * GuideSystem — Pip's presence in the world: where she stands, how she
 * walks, and which way she is facing.
 *
 * She holds no tour state. The beat sequence lives in core; this system is
 * told where to go and reports when it has arrived, exactly as KeeperSystem
 * does for the child. Walking is routed and obstacle-aware the same way
 * (steering.routeTo + stepToward with the farm's live obstacles) — a
 * straight line from the barn to a pen's viewpoint can clip a fence or a
 * building corner, and local avoidance alone does not cope with those (see
 * steering.ts's own note on the barn). The
 * rig's own motion does the walking, waving and looking about.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import { buildGuide, type VisitorRig } from './models/characters'
import { FEET_Y, GROUND_HALF, fullFarm, landmarks, staticObstacles, type ObstacleCircle, type Pt } from './layout'
import { angleLerp, clampToGround, dist, isStandable, routeTo, standingSpotNear, stepToward } from './steering'

/**
 * Seconds of negligible progress before a blocked leg is abandoned. Mirrors
 * KeeperSystem's stuck watchdog — a guide the child cannot get past must
 * never hang the tour forever.
 */
const STUCK_WATCHDOG_S = 2.5

/** How long she waves on arrival. */
const WAVE_S = 2.4

export class GuideSystem {
  readonly group: THREE.Group
  private readonly rig: VisitorRig
  private readonly staticObstacleCount: number
  private pos: Pt
  private waypoints: Pt[] = []
  private resolveArrival: ((ok: boolean) => void) | null = null
  private stuckSeconds = 0
  private facing = 0
  private desiredFacing = 0
  private gestureTimer = 0

  constructor(
    scene: THREE.Scene,
    spawn: Pt,
    private readonly plan = fullFarm,
    private readonly obstacles: readonly ObstacleCircle[] = staticObstacles(plan),
  ) {
    this.rig = buildGuide()
    this.group = this.rig.root
    this.staticObstacleCount = obstacles.length
    this.pos = { ...spawn }
    this.group.position.set(spawn.x, FEET_Y, spawn.z)
    scene.add(this.group)
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible
  }

  position(): Pt {
    return this.pos
  }

  /**
   * Walk to a point, routing around pens and buildings the way the keeper
   * does. Stops `feel.guide.standOffM` short of the final point so she ends
   * up beside whatever she is naming rather than standing on it — callers
   * pass the thing's own anchor, not a pre-computed standing spot.
   *
   * Resolves `true` on arrival, `false` if superseded or cancelled — callers
   * MUST check the result, exactly as KeeperSystem.walkToPoint's callers do.
   */
  walkToPoint(target: Pt): Promise<boolean> {
    this.settleArrival(false) // supersede any in-flight walk — never leave a hanging promise
    this.route(clampToGround(target, GROUND_HALF))
    return new Promise((resolve) => {
      this.resolveArrival = resolve
    })
  }

  private route(target: Pt): void {
    const props = this.obstacles.slice(this.staticObstacleCount)
    this.waypoints = routeTo(this.pos, target, this.plan, props)
    this.stuckSeconds = 0
  }

  /** Moving an item needn't rebuild the farm. Keep an in-flight promise,
   * but avoid walking through (or standing under) a newly placed item. */
  resumeAfterEdit(): boolean {
    const radius = feel.movement.keeperRadiusM
    const displaced = !isStandable(this.pos, this.obstacles, radius - .01)
    if (displaced) {
      const near = standingSpotNear(landmarks.guideSpawn, this.pos, 1, this.obstacles, 4, radius, this.plan.fenced)
      this.pos = isStandable(near, this.obstacles, radius) ? near : { ...landmarks.guideSpawn }
      this.group.position.set(this.pos.x, FEET_Y, this.pos.z)
    }
    const goal = this.waypoints.at(-1)
    if (goal) this.route(goal)
    return displaced
  }

  cancelWalk(): void {
    this.waypoints = []
    this.settleArrival(false)
  }

  faceToward(p: Pt): void {
    const here = this.pos
    if (dist(here, p) < 1e-3) return
    this.desiredFacing = Math.atan2(p.x - here.x, p.z - here.z)
  }

  update(dt: number, reducedMotion: boolean): void {
    let moving = false

    if (this.waypoints.length) {
      const target = this.waypoints[0]!
      // Only the final leg stops short (standOffM); route legs through a
      // pen gate must land tightly on the gate point or the next leg can
      // clip the fence corner it was there to avoid.
      const arriveRadius = this.waypoints.length === 1 ? feel.guide.standOffM : feel.movement.arriveRadius
      const before = this.pos
      const r = stepToward(this.pos, target, feel.guide.walkSpeed, dt, this.obstacles, arriveRadius)
      this.pos = r.pos
      moving = !r.arrived
      if (r.heading !== null) this.desiredFacing = r.heading

      if (!r.arrived && dist(before, this.pos) < feel.guide.walkSpeed * dt * 0.15) {
        this.stuckSeconds += dt
        if (this.stuckSeconds > STUCK_WATCHDOG_S) {
          this.stuckSeconds = 0
          this.waypoints.shift()
          // Graceful give-up counts as arrival: the flow continues nearby.
          if (this.waypoints.length === 0) this.settleArrival(true)
        }
      } else {
        this.stuckSeconds = 0
      }

      if (r.arrived) {
        this.stuckSeconds = 0
        this.waypoints.shift()
        if (this.waypoints.length === 0) this.settleArrival(true)
      }
    }

    // Honour reducedMotion: the meaning (she ends up facing the right way)
    // is kept, only the smoothing animation is dropped.
    this.facing = reducedMotion
      ? this.desiredFacing
      : angleLerp(this.facing, this.desiredFacing, Math.min(1, dt / feel.guide.turnSeconds))

    this.group.position.set(this.pos.x, FEET_Y, this.pos.z)
    this.group.rotation.y = this.facing

    // On arriving she turns to the child and waves them over.
    if (moving) this.gestureTimer = WAVE_S
    else if (this.gestureTimer > 0) this.gestureTimer -= dt
    const turned = Math.abs(Math.sin((this.desiredFacing - this.facing) / 2)) < 0.12
    const mode = moving ? 'walk' : this.gestureTimer > 0 && turned ? 'wave' : 'idle'
    this.rig.motion.update(dt, mode, reducedMotion, feel.guide.walkSpeed)
  }

  dispose(): void {
    this.cancelWalk()
    this.group.removeFromParent()
  }

  private settleArrival(ok: boolean): void {
    const resolve = this.resolveArrival
    this.resolveArrival = null
    resolve?.(ok)
  }
}
