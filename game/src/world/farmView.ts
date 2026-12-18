/** The same farm as the walk view, framed within the clear part of the HUD.
 * Nothing depends on the keeper's camera, its smoothing or the backing pixel
 * ratio. All pointer and screen positions are in client CSS pixels. */
import * as THREE from 'three'
import { FarmPreview, type FarmEditPreview } from './farmPreview'
import type { FarmPlan, Pt } from './layout'
import type { FarmScene } from './scene'
import type { Vec2 } from './contract'

export type { FarmEditPreview }

interface Bounds {
  left: number
  top: number
  width: number
  height: number
}

export interface FarmEditView {
  resize(bounds: Bounds): void
  ground(clientX: number, clientY: number): Pt | null
  screen(at: Pt): Vec2 | null
  pan(dxPx: number, dyPx: number): void
  zoom(factor: number, at?: Vec2): void
  fit(): void
  preview(state: FarmEditPreview | null): void
  close(): void
}

// A little tilt keeps fence rails, gates and the sides of buildings legible.
// With parallel rays a metre has the same size at every point on the farm.
const pitch = THREE.MathUtils.degToRad(70)
const down = Math.sin(pitch)
const half = 28 // room for the entrance and the outside edge of the meadow
const zoomLimit = 5

// The canvas already contains output-colour pixels. Draw them unchanged,
// without lighting or converting them to the output colour space twice.
function picturePlane() {
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { picture: { value: null } },
    vertexShader: 'varying vec2 st; void main() { st = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'varying vec2 st; uniform sampler2D picture; void main() { gl_FragColor = texture2D(picture, st); }',
    depthTest: false, depthWrite: false,
  }))
  plane.frustumCulled = false
  return plane
}

export class FarmView implements FarmEditView {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 160)
  private bounds: Bounds = { left: 0, top: 0, width: 1, height: 1 }
  private centre: Pt = { x: 0, z: 0 }
  private magnification = 1
  private farm: FarmScene | null = null
  private plan: FarmPlan | null = null
  private readonly marks = new FarmPreview()
  private readonly overlay = new THREE.Scene()
  private readonly plane = picturePlane()
  private picture: THREE.FramebufferTexture | null = null
  private dirty = true
  private state: FarmEditPreview | null = null
  private closed = false

  constructor(
    private readonly canvasBounds: () => Bounds,
    private readonly redraw: () => void,
    private readonly onClosed: () => void,
  ) {
    this.resize(canvasBounds())
  }

  /** The renderer and this view outlive any number of ground rebuilds. */
  attach(farm: FarmScene, plan: FarmPlan): void {
    this.farm = farm
    this.plan = plan
    farm.setLayoutMode(true)
    farm.scene.add(this.marks.root)
    const sun = farm.sun.clone()
    sun.castShadow = false
    this.overlay.add(this.plane, this.marks.overlay, farm.hemi.clone(), sun, sun.target)
    this.reframe()
  }

  detach(): void {
    this.marks.detach()
    this.overlay.clear()
    this.farm?.setLayoutMode(false)
    this.farm = null
    this.plan = null
  }

  private get scale(): number {
    return Math.min(this.bounds.width, this.bounds.height / down) * this.magnification / (2 * half)
  }

  private get midpoint(): Vec2 {
    const b = this.bounds
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 }
  }

  private contains(x: number, y: number): boolean {
    const b = this.bounds
    return x >= b.left && x <= b.left + b.width && y >= b.top && y <= b.top + b.height
  }

  resize(bounds: Bounds): void {
    if (bounds.width <= 0 || bounds.height <= 0 || this.closed) return
    this.bounds = bounds
    this.reframe()
  }

  /** The canvas extends under the HUD. An asymmetric frustum puts the
   * centre of the farm in the middle of just the uncovered rectangle. */
  reframe(): void {
    const c = this.camera
    const m = this.midpoint
    const rect = this.canvasBounds()
    const b = rect.width && rect.height ? rect : this.bounds
    const scale = this.scale
    c.left = (b.left - m.x) / scale
    c.right = c.left + b.width / scale
    c.top = (m.y - b.top) / scale
    c.bottom = c.top - b.height / scale
    c.position.set(this.centre.x, 64 * down, this.centre.z + 64 * Math.cos(pitch))
    c.lookAt(this.centre.x, 0, this.centre.z)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    this.refresh()
  }

  /** Intersect the flat ground directly, even over a roof or tree crown. */
  ground(x: number, y: number): Pt | null {
    if (this.closed || !this.contains(x, y)) return null
    const m = this.midpoint
    return { x: this.centre.x + (x - m.x) / this.scale, z: this.centre.z + (y - m.y) / (this.scale * down) }
  }

  screen(at: Pt): Vec2 | null {
    const m = this.midpoint
    const x = m.x + (at.x - this.centre.x) * this.scale
    const y = m.y + (at.z - this.centre.z) * this.scale * down
    return !this.closed && this.contains(x, y) ? { x, y } : null
  }

  pan(dx: number, dy: number): void {
    if (this.closed) return
    this.centre.x = THREE.MathUtils.clamp(this.centre.x - dx / this.scale, -half, half)
    this.centre.z = THREE.MathUtils.clamp(this.centre.z - dy / (this.scale * down), -half, half)
    this.reframe()
  }

  zoom(factor: number, at?: Vec2): void {
    if (this.closed || !(factor > 0)) return
    const next = THREE.MathUtils.clamp(this.magnification * factor, 1, zoomLimit)
    if (next === 1) return this.fit()
    if (next === this.magnification) return
    // Keep the same patch of grass under the pointer or pinch midpoint.
    const anchor = at && this.ground(at.x, at.y)
    if (anchor) {
      const t = 1 - this.magnification / next
      this.centre.x = THREE.MathUtils.clamp(this.centre.x + (anchor.x - this.centre.x) * t, -half, half)
      this.centre.z = THREE.MathUtils.clamp(this.centre.z + (anchor.z - this.centre.z) * t, -half, half)
    }
    this.magnification = next
    this.reframe()
  }

  fit(): void {
    if (this.closed) return
    this.magnification = 1
    this.centre = { x: 0, z: 0 }
    this.reframe()
  }

  preview(state: FarmEditPreview | null): void {
    this.state = state
    if (!this.farm || !this.plan) return
    const hadMarks = this.marks.visible
    this.marks.draw(this.farm, this.plan, state, this.scale)
    if (hadMarks || this.marks.visible) this.redraw()
  }

  refresh(): void {
    if (!this.farm || !this.plan) return
    this.dirty = true
    this.marks.draw(this.farm, this.plan, this.state, this.scale)
    this.redraw()
  }

  /** Play is paused. Between changes to the camera or the farm, a drag
   * only needs to draw the movable model and the ground marks. Keep a
   * single copy of the lit farm on the GPU for the duration of the edit. */
  render(renderer: THREE.WebGLRenderer): void {
    if (!this.farm) return
    const { width, height } = renderer.domElement
    if (this.picture?.image.width !== width || this.picture.image.height !== height) {
      this.picture?.dispose()
      this.picture = new THREE.FramebufferTexture(width, height)
      this.plane.material.uniforms.picture!.value = this.picture
      this.dirty = true
    }
    if (this.dirty) {
      renderer.render(this.farm.scene, this.camera)
      renderer.copyFramebufferToTexture(this.picture)
      this.dirty = false
      if (!this.marks.visible) return
    }
    renderer.render(this.overlay, this.camera)
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.detach()
    this.marks.dispose()
    this.picture?.dispose()
    this.plane.geometry.dispose()
    this.plane.material.dispose()
    this.onClosed()
  }
}
