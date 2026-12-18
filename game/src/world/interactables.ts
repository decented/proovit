/**
 * Interactable registry: proximity detection for the DOM contextual button,
 * screen anchors, tap-pick with `worldPickRadiusPx` forgiveness
 * (accessibility brief D11).
 */

import * as THREE from 'three'
import { learning } from '@tuning/index'
import type { InteractableId, Vec2, WorldEvents } from './contract'
import type { Pt } from './layout'
import { dist } from './steering'

export interface RegisteredInteractable {
  id: InteractableId
  object: THREE.Object3D
  rangeM: number
  anchorHeightM: number
}

export class InteractablesSystem {
  private readonly items = new Map<InteractableId, RegisteredInteractable>()
  private currentProximity: InteractableId | null = null
  /** While set, in-range items whose id starts with this prefix win the
   *  contextual button over anything else in range (physical mucking: a pile
   *  underfoot must not lose the button to a curious goat). */
  private priorityPrefix: string | null = null
  constructor(private readonly events: () => Partial<WorldEvents>) {}

  register(item: RegisteredInteractable): void {
    this.items.set(item.id, item)
  }

  unregister(id: InteractableId): void {
    this.items.delete(id)
    if (this.currentProximity === id) {
      this.currentProximity = null
      this.events().onProximity?.(null)
    }
  }

  unregisterByPrefix(prefix: string): void {
    for (const id of [...this.items.keys()]) {
      if (id.startsWith(prefix)) this.unregister(id)
    }
  }

  has(id: InteractableId): boolean {
    return this.items.has(id)
  }

  setPriorityPrefix(prefix: string | null): void {
    this.priorityPrefix = prefix
  }

  positionOf(id: InteractableId): Pt | null {
    const item = this.items.get(id)
    if (!item) return null
    const v = new THREE.Vector3()
    item.object.getWorldPosition(v)
    return { x: v.x, z: v.z }
  }

  rangeOf(id: InteractableId): number {
    return this.items.get(id)?.rangeM ?? 1.5
  }

  /** Screen-space anchor (CSS px) for the DOM contextual button. */
  getAnchorFor(
    id: InteractableId,
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
  ): Vec2 | null {
    const item = this.items.get(id)
    if (!item) return null
    const v = new THREE.Vector3()
    item.object.getWorldPosition(v)
    v.y += item.anchorHeightM
    v.project(camera)
    if (v.z > 1) return null // behind the camera
    return { x: ((v.x + 1) / 2) * viewportW, y: ((1 - v.y) / 2) * viewportH }
  }

  /**
   * Forgiving tap pick: the interactable whose screen anchor is nearest the
   * tap, within `worldPickRadiusPx` padding (D11) — no mesh-perfect ray
   * needed, so near-taps on a small animal still land.
   */
  pickAt(
    pxX: number,
    pxY: number,
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
    raycaster: THREE.Raycaster,
  ): InteractableId | null {
    // First: precise ray hit against interactable objects.
    const meshes: THREE.Object3D[] = []
    const byObject = new Map<THREE.Object3D, InteractableId>()
    for (const item of this.items.values()) {
      meshes.push(item.object)
      byObject.set(item.object, item.id)
    }
    const ndc = new THREE.Vector2((pxX / viewportW) * 2 - 1, -(pxY / viewportH) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    const hits = raycaster.intersectObjects(meshes, true)
    const firstHit = hits[0]
    if (firstHit) {
      let o: THREE.Object3D | null = firstHit.object
      while (o) {
        const id = byObject.get(o)
        if (id) return id
        o = o.parent
      }
    }
    // Second: padded screen-space pick.
    let best: InteractableId | null = null
    let bestD: number = learning.accessibility.worldPickRadiusPx
    for (const item of this.items.values()) {
      const anchor = this.getAnchorFor(item.id, camera, viewportW, viewportH)
      if (!anchor) continue
      const d = Math.hypot(anchor.x - pxX, anchor.y - pxY)
      if (d < bestD) {
        bestD = d
        best = item.id
      }
    }
    return best
  }

  update(keeperPos: Pt, tourStop?: InteractableId): void {
    // --- Nearest interactable in range (priority prefix wins outright) ---
    let nearest: InteractableId | null = null
    let nearestD = Infinity
    let nearestPriority = false
    for (const item of this.items.values()) {
      const p = this.positionOf(item.id)
      if (!p) continue
      const d = dist(keeperPos, p)
      if (d > item.rangeM) continue
      // Pip can be closer to the keeper than the gate she is pointing
      // out. A job in progress still has first claim on the button.
      const priority = this.priorityPrefix !== null ? item.id.startsWith(this.priorityPrefix) : item.id === tourStop
      if (priority !== nearestPriority ? priority : d < nearestD) {
        nearestD = d
        nearest = item.id
        nearestPriority = priority
      }
    }
    if (nearest !== this.currentProximity) {
      this.currentProximity = nearest
      this.events().onProximity?.(nearest)
    }

  }

  get proximityTarget(): InteractableId | null {
    return this.currentProximity
  }

  clearDynamic(): void {
    this.unregisterByPrefix('animal:')
    this.unregisterByPrefix('decoration:')
  }
}
