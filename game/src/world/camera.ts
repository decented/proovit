/**
 * Follow camera — a smooth dolly along a fixed arc (farm-park-game-design.md §5.2).
 * Distance drives pitch: over-the-shoulder when close, near-overhead when
 * far. No free orbit. Reduced motion uses the gentler smoothing constant.
 * All values from `tuning.feel.camera`.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import { smoothingK } from './steering'
import { worldFeel } from './worldFeel'

const deg = Math.PI / 180

/** Pure mapping: dolly distance → pitch (radians). Exported for tests. */
export function pitchForDistance(distance: number): number {
  const c = feel.camera
  const t = Math.min(1, Math.max(0, (distance - c.minDistance) / (c.maxDistance - c.minDistance)))
  return (c.minPitchDeg + t * (c.maxPitchDeg - c.minPitchDeg)) * deg
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera
  private targetDistance: number = feel.camera.startDistance
  private distance: number = feel.camera.startDistance
  private readonly lookTarget = new THREE.Vector3()
  private groundFocus: THREE.Vector3 | null = null
  /** A zoom chosen for the focus (petting, N-52): the normal arc, nearer in. */
  private focusDistance: number | null = null
  groundFramed = false
  private firstFrame = true

  constructor() {
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200)
  }

  setViewport(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height)
    this.camera.updateProjectionMatrix()
  }

  /** Zoom the dolly by a signed distance delta (already speed-scaled). */
  zoomBy(delta: number): void {
    const c = feel.camera
    this.targetDistance = Math.min(c.maxDistance, Math.max(c.minDistance, this.targetDistance + delta))
  }

  get currentDistance(): number {
    return this.distance
  }

  /** Keep the keeper’s zoom setting while attending to something on the ground. */
  focusOnGround(point: THREE.Vector3 | null, reducedMotion: boolean, distance?: number): void {
    this.groundFocus = point
    this.focusDistance = point && distance !== undefined ? distance : null
    this.groundFramed = false
    if (reducedMotion) this.firstFrame = true
  }

  /**
   * How far back to stand so a span of `widthM` (across the screen) fills
   * `share` of the width and a figure `heightM` tall fits comfortably.
   */
  distanceToFrame(widthM: number, heightM: number, share: number): number {
    const half = (this.camera.fov * Math.PI) / 360
    const across = Math.atan(Math.tan(half) * this.camera.aspect)
    return Math.max(widthM / 2 / share / Math.tan(across), (heightM * 1.25) / 2 / Math.tan(half))
  }

  update(dt: number, keeperPos: THREE.Vector3, reducedMotion: boolean): void {
    const c = feel.camera
    const goal = this.focusDistance ?? (this.groundFocus ? Math.max(3.9, 2.8 / this.camera.aspect) : this.targetDistance)
    this.distance = this.firstFrame ? goal : this.distance + (goal - this.distance) * smoothingK(c.zoomSmoothing, dt)

    const pitch = this.groundFocus && this.focusDistance === null ? 48 * deg : pitchForDistance(this.distance)
    const azimuth = worldFeel.cameraAzimuthRad
    const target = this.groundFocus ?? new THREE.Vector3(keeperPos.x, keeperPos.y + 1.1, keeperPos.z)

    const offset = new THREE.Vector3(
      Math.sin(azimuth) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(azimuth) * Math.cos(pitch),
    ).multiplyScalar(this.distance)
    const desired = target.clone().add(offset)

    if (this.firstFrame) {
      this.camera.position.copy(desired)
      this.lookTarget.copy(target)
      this.firstFrame = false
    } else {
      const follow = reducedMotion ? c.reducedMotionFollowSmoothing : c.followSmoothing
      const k = smoothingK(follow, dt)
      this.camera.position.lerp(desired, k)
      this.lookTarget.lerp(target, k)
    }
    this.groundFramed = this.groundFocus !== null && this.camera.position.distanceTo(desired) < .015
      && this.lookTarget.distanceTo(target) < .015 && Math.abs(goal - this.distance) < .015
    this.camera.lookAt(this.lookTarget)
    this.camera.updateMatrixWorld()
  }
}
