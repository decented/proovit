/**
 * World input: tap/click-to-walk (ground raycast + forgiving interactable
 * pick), WASD/arrow steering, pinch zoom (pointer events), trackpad/wheel
 * zoom, and a virtual-joystick vector API (the joystick's DOM lives in the
 * shell). Actions fire on release; a drag never fires a tap (accessibility
 * brief D11 pointer-cancellation rule).
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'

export interface InputCallbacks {
  onGroundTap(point: THREE.Vector3): void
  /** Tap landed on (or within pick padding of) an interactable. */
  onInteractableTap(pxX: number, pxY: number): boolean
  onZoom(distanceDelta: number): void
}

const TAP_MAX_MOVE_PX = 9
const TAP_MAX_MS = 450 // TODO(feel): tap feel threshold (not a gameplay timer)

interface PointerTrack {
  id: number
  startX: number
  startY: number
  x: number
  y: number
  startAt: number
}

export class InputSystem {
  private enabled = true
  private readonly pointers = new Map<number, PointerTrack>()
  private pinchStartDist: number | null = null
  private readonly keys = new Set<string>()
  private readonly raycaster = new THREE.Raycaster()
  private readonly abort = new AbortController()

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly groundMesh: THREE.Object3D,
    private readonly callbacks: InputCallbacks,
  ) {
    const s = { signal: this.abort.signal }
    canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e), s)
    canvas.addEventListener('pointermove', (e) => this.onPointerMove(e), s)
    canvas.addEventListener('pointerup', (e) => this.onPointerUp(e), s)
    canvas.addEventListener('pointercancel', (e) => this.onPointerCancel(e), s)
    canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false, signal: this.abort.signal })
    window.addEventListener('keydown', (e) => this.onKey(e, true), s)
    window.addEventListener('keyup', (e) => this.onKey(e, false), s)
    // Focus loss swallows the matching keyup (alt-tab with W held): clear all
    // held input so the keeper never keeps walking on a phantom key.
    window.addEventListener('blur', () => this.clearHeldInput(), s)
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.visibilityState !== 'visible') this.clearHeldInput()
      },
      s,
    )
    canvas.style.touchAction = 'none' // we handle pan/pinch ourselves
  }

  private clearHeldInput(): void {
    this.keys.clear()
    this.pointers.clear()
    this.pinchStartDist = null
  }

  setEnabled(on: boolean): void {
    this.enabled = on
    if (!on) {
      this.pointers.clear()
      this.pinchStartDist = null
      this.keys.clear()
    }
  }

  /** Current WASD/arrow steering vector (x → east, z → south), unnormalised. */
  getSteerVector(): { x: number; z: number } {
    if (!this.enabled) return { x: 0, z: 0 }
    let x = 0
    let z = 0
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1
    return { x, z }
  }

  private onPointerDown(e: PointerEvent): void {
    if (!this.enabled) return
    try {
      this.canvas.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic or already-released pointers can't be captured — fine.
    }
    this.pointers.set(e.pointerId, {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      startAt: performance.now(),
    })
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      this.pinchStartDist = Math.hypot(a!.x - b!.x, a!.y - b!.y)
    }
  }

  private onPointerMove(e: PointerEvent): void {
    const track = this.pointers.get(e.pointerId)
    if (!track) return
    track.x = e.clientX
    track.y = e.clientY
    if (this.pointers.size === 2 && this.pinchStartDist !== null) {
      const [a, b] = [...this.pointers.values()]
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y)
      const delta = this.pinchStartDist - d
      this.callbacks.onZoom(delta * feel.camera.pinchZoomSpeed)
      this.pinchStartDist = d
    }
  }

  private onPointerUp(e: PointerEvent): void {
    const track = this.pointers.get(e.pointerId)
    this.pointers.delete(e.pointerId)
    if (this.pointers.size < 2) this.pinchStartDist = null
    if (!track || !this.enabled) return
    const moved = Math.hypot(e.clientX - track.startX, e.clientY - track.startY)
    const heldMs = performance.now() - track.startAt
    const isTap = moved <= TAP_MAX_MOVE_PX && heldMs <= TAP_MAX_MS && this.pointers.size === 0
    if (!isTap) return

    const rect = this.canvas.getBoundingClientRect()
    const px = e.clientX - rect.left
    const py = e.clientY - rect.top
    // Interactables get first refusal (padded pick), then the ground.
    if (this.callbacks.onInteractableTap(px, py)) return
    const point = this.raycastGround(px, py, rect.width, rect.height)
    if (point) this.callbacks.onGroundTap(point)
  }

  private onPointerCancel(e: PointerEvent): void {
    this.pointers.delete(e.pointerId)
    if (this.pointers.size < 2) this.pinchStartDist = null
  }

  private onWheel(e: WheelEvent): void {
    if (!this.enabled) return
    e.preventDefault()
    // ctrlKey wheel = trackpad pinch gesture; plain wheel = mouse/two-finger scroll
    const speed = e.ctrlKey ? feel.camera.pinchZoomSpeed * 10 : feel.camera.wheelZoomSpeed
    this.callbacks.onZoom(e.deltaY * speed)
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (!this.enabled) return
    // Never swallow keys when a DOM control has focus (keyboard-operable UI)
    const target = e.target as HTMLElement | null
    if (down && target && target !== document.body && target !== this.canvas) return
    if (down) this.keys.add(e.code)
    else this.keys.delete(e.code)
  }

  raycastGround(px: number, py: number, w: number, h: number): THREE.Vector3 | null {
    const ndc = new THREE.Vector2((px / w) * 2 - 1, -(py / h) * 2 + 1)
    this.raycaster.setFromCamera(ndc, this.camera)
    const hits = this.raycaster.intersectObject(this.groundMesh, false)
    const hit = hits[0]
    return hit ? hit.point.clone() : null
  }

  get raycasterRef(): THREE.Raycaster {
    return this.raycaster
  }

  dispose(): void {
    this.abort.abort()
  }
}
