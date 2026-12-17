/**
 * Name tags: a small rounded pill floating above the head of every animal the
 * player has named, always on in the farm view. A DOM layer (crisp text, no
 * texture upkeep) positioned each frame from a point above the animal's head.
 * It never takes a tap (pointer-events: none) and is hidden from assistive
 * tech — names are announced elsewhere.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import type { AnimalView } from './contract'
import { layoutTags, tagScale, type TagBox } from './nameTagLayout'

interface Tag {
  readonly el: HTMLDivElement
  text: string
  w: number
  h: number
  measured: boolean
  shown: boolean
  /** Last written position, so an unmoved tag costs no style write. */
  x: number
  y: number
  phase: number
  scale: number
  drawnScale: number
  opacity: string
}

const point = new THREE.Vector3()

export class NameTags {
  private readonly layer: HTMLDivElement
  private readonly tags = new Map<string, Tag>()
  private elapsed = 0

  constructor(host: HTMLElement) {
    const p = feel.palette
    const layer = document.createElement('div')
    layer.className = 'name-tags'
    layer.setAttribute('aria-hidden', 'true')
    Object.assign(layer.style, {
      position: 'absolute', inset: '0', overflow: 'hidden', pointerEvents: 'none',
      fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
      fontSize: `${feel.nameTag.fontPx}px`, fontWeight: '700', lineHeight: '1.2',
      color: p.uiInk,
    } satisfies Partial<CSSStyleDeclaration>)
    host.appendChild(layer)
    this.layer = layer
  }

  /** Match the tags to the animals the player has named. */
  sync(views: readonly AnimalView[]): void {
    const wanted = new Set<string>()
    for (const v of views) {
      if (!v.named) continue
      wanted.add(v.animalId)
      let tag = this.tags.get(v.animalId)
      if (!tag) {
        tag = this.make(v.animalId)
        this.tags.set(v.animalId, tag)
      }
      if (tag.text !== v.name) {
        tag.text = v.name
        tag.el.textContent = v.name
        tag.measured = false
      }
    }
    for (const [id, tag] of this.tags) {
      if (wanted.has(id)) continue
      tag.el.remove()
      this.tags.delete(id)
    }
  }

  hideAll(): void {
    for (const tag of this.tags.values()) this.setShown(tag, false)
  }

  /**
   * Place every tag. `headOf` writes the point just above an animal's head
   * into `out` (false when the animal is not standing in the farm).
   */
  update(
    dt: number, camera: THREE.Camera, w: number, h: number, visible: boolean, reducedMotion: boolean,
    headOf: (animalId: string, out: THREE.Vector3) => boolean,
  ): void {
    if (!visible || this.tags.size === 0) {
      this.hideAll()
      return
    }
    this.elapsed += dt
    const nt = feel.nameTag
    const m = nt.edgeMarginPx
    const ready: Tag[] = []
    const boxes: TagBox[] = []
    for (const [id, tag] of this.tags) {
      if (!headOf(id, point)) { this.setShown(tag, false); continue }
      const dist = point.distanceTo(camera.position)
      point.project(camera)
      if (point.z > 1 || point.z < -1) { this.setShown(tag, false); continue }
      const sx = (point.x + 1) / 2 * w
      let sy = (1 - point.y) / 2 * h
      if (sx < -m || sx > w + m || sy < -m || sy > h + m) { this.setShown(tag, false); continue }
      if (!reducedMotion) sy += Math.sin(this.elapsed * nt.bobPerS * Math.PI * 2 + tag.phase) * nt.bobPx
      this.setShown(tag, true)
      if (!tag.measured) {
        // Measured once per text change; unscaled, so scaling never re-measures.
        tag.w = tag.el.offsetWidth
        tag.h = tag.el.offsetHeight
        tag.measured = true
      }
      const scale = tagScale(dist, nt.scaleNearM, nt.scaleFarM, nt.minScale)
      tag.scale = scale
      ready.push(tag)
      boxes.push({ x: sx, y: sy, w: tag.w * scale, h: tag.h * scale, dist })
    }
    const placed = layoutTags(boxes, nt.gapPx)
    ready.forEach((tag, i) => {
      const p = placed[i]!
      const opacity = p.hidden ? '0' : '1'
      if (tag.opacity !== opacity) { tag.opacity = opacity; tag.el.style.opacity = opacity }
      if (p.left !== tag.x || p.top !== tag.y || tag.scale !== tag.drawnScale) {
        tag.x = p.left
        tag.y = p.top
        tag.drawnScale = tag.scale
        tag.el.style.transform = `translate(${p.left}px, ${p.top}px) scale(${tag.scale})`
      }
    })
  }

  dispose(): void {
    this.tags.clear()
    this.layer.remove()
  }

  private setShown(tag: Tag, shown: boolean): void {
    if (tag.shown === shown) return
    tag.shown = shown
    tag.el.style.visibility = shown ? 'visible' : 'hidden'
  }

  private make(id: string): Tag {
    const p = feel.palette
    const el = document.createElement('div')
    el.className = 'name-tag'
    Object.assign(el.style, {
      position: 'absolute', left: '0', top: '0', visibility: 'hidden', transformOrigin: '0 0', whiteSpace: 'nowrap',
      padding: '3px 11px', borderRadius: '999px',
      background: p.uiPanel, color: p.uiInk, border: `1.5px solid ${p.uiPanelEdge}`,
      willChange: 'transform', userSelect: 'none',
    } satisfies Partial<CSSStyleDeclaration>)
    this.layer.appendChild(el)
    let h = 0
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
    return { el, text: '', w: 0, h: 0, measured: false, shown: false, x: NaN, y: NaN, phase: (h % 628) / 100, scale: 1, drawnScale: NaN, opacity: '' }
  }
}
