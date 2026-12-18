/**
 * Renderer core: WebGLRenderer setup, resize, pixel-ratio + quality tiers
 * (auto-drop below the fps floor — effects degrade before gameplay, build
 * goal §1), the render loop with pause states (setRunning, tab hidden,
 * overlay active).
 */

import * as THREE from 'three'
import { GraphicsUnavailable } from './graphicsUnavailable'
import { feel } from '@tuning/index'
import type { QualityPolicy } from './qualityPolicy'

export { GraphicsUnavailable }

export type QualityTier = 'high' | 'low'

export function createRenderer(options: THREE.WebGLRendererParameters): THREE.WebGLRenderer {
  if (typeof WebGL2RenderingContext === 'undefined') throw new GraphicsUnavailable()
  try {
    return new THREE.WebGLRenderer(options)
  } catch (cause) {
    // WebGL can exist but the graphics process may refuse a new context.
    throw new GraphicsUnavailable(cause)
  }
}

export class RendererCore {
  readonly renderer: THREE.WebGLRenderer
  readonly canvas: HTMLCanvasElement
  private running = true
  private overlayActive = false
  private tabVisible = document.visibilityState === 'visible'
  private rafId: number | null = null
  private lastFrameAt: number | null = null
  private tier: QualityTier = 'high'
  /** Auto-drop probe live? Off when an explicit or learned policy pins the
   *  tier (qualityPolicy.ts) — the probe only ever drops, never raises. */
  private probing = true
  private probeMs = 0
  private fpsFrames = 0
  private needsStillFrame = false
  private readonly resizeObserver: ResizeObserver
  private buffer: { w: number; h: number; ratio: number } | null = null
  private dprQuery: MediaQueryList | null = null
  private readonly onVisibility = (): void => {
    this.tabVisible = document.visibilityState === 'visible'
    this.lastFrameAt = null // avoid a giant dt on resume
  }
  private readonly onDprChange = (): void => {
    // Re-arm even if both displays hit the same graphics cap.
    this.watchPixelRatio()
    this.resize()
  }

  onTierChanged: ((tier: QualityTier) => void) | null = null
  /** Actual interval between active frames. Only attached for a device check. */
  onFrameInterval: ((ms: number, tier: QualityTier) => void) | null = null
  /** Per-frame update callback (dt seconds); render happens after it. */
  update: ((dt: number) => void) | null = null
  render: (() => void) | null = null
  onResize: ((w: number, h: number) => void) | null = null

  constructor(private readonly host: HTMLElement, policy?: QualityPolicy | null) {
    this.canvas = document.createElement('canvas')
    this.canvas.style.width = '100%'
    this.canvas.style.height = '100%'
    this.canvas.style.display = 'block'
    // TODO(feel): blur transition timing (uiTransitionMs) when overlays open
    this.canvas.style.transition = `filter ${feel.animation.uiTransitionMs}ms ease`
    this.renderer = createRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    })
    host.appendChild(this.canvas)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    // On a high-density display a Full buffer can be four times the size.
    // Honour Simple before requesting the first viewport-sized buffer.
    this.probing = policy?.probing ?? true
    this.applyTier(policy?.tier ?? 'high')
    this.watchPixelRatio()

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(host)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.loop()
  }

  get qualityTier(): QualityTier {
    return this.tier
  }

  /**
   * Apply a resolved quality policy (G-4): pin the tier and switch the fps
   * probe. Does not fire onTierChanged — that callback means "the probe
   * dropped us", which is what the app remembers in device meta.
   */
  setQualityPolicy(tier: QualityTier, probing: boolean): void {
    this.probing = probing
    this.probeMs = 0
    this.fpsFrames = 0
    this.lastFrameAt = null
    if (tier !== this.tier) this.applyTier(tier)
  }

  private applyTier(tier: QualityTier): void {
    this.tier = tier
    // No shadow maps on low tier (decisions.md A-12); high tier keeps one
    // soft directional shadow at most — enabled by the scene if desired.
    this.renderer.shadowMap.enabled = tier === 'high'
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.resize() // resize re-derives the pixel ratio for the new tier
  }

  private resize(): void {
    const w = this.host.clientWidth || 1
    const h = this.host.clientHeight || 1
    // Re-read devicePixelRatio every resize: dragging the window to another
    // monitor or changing browser zoom changes it with no tier change, and a
    // stale ratio renders blurry (too low) or oversampled (too high — which
    // can even falsely trigger the permanent low-tier drop).
    const maxRatio =
      this.tier === 'high' ? feel.quality.maxPixelRatioHigh : feel.quality.maxPixelRatioLow
    const ratio = Math.min(window.devicePixelRatio || 1, maxRatio)
    if (w !== this.buffer?.w || h !== this.buffer.h || ratio !== this.buffer.ratio) {
      // Set size and scale together. Each separate call resets the canvas.
      this.renderer.setDrawingBufferSize(w, h, ratio)
      this.buffer = { w, h, ratio }
      this.onResize?.(w, h)
    }
    this.requestStillFrame()
  }

  /**
   * A monitor move changes devicePixelRatio without any host resize, so a
   * ResizeObserver alone misses it. Watch the current ratio via matchMedia;
   * on change, re-run resize (which re-registers for the new ratio).
   */
  private watchPixelRatio(): void {
    if (typeof window.matchMedia !== 'function') return
    this.dprQuery?.removeEventListener('change', this.onDprChange)
    this.dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
    this.dprQuery.addEventListener('change', this.onDprChange)
  }

  get viewport(): { w: number; h: number } {
    return { w: this.host.clientWidth || 1, h: this.host.clientHeight || 1 }
  }

  setRunning(running: boolean): void {
    this.running = running
    this.lastFrameAt = null
  }

  /** Render only requested frames while paused. The layout editor keeps
   * the ground sharp and requests a new frame as the keeper edits it. */
  setOverlayActive(active: boolean, blur = active): void {
    this.overlayActive = active
    this.canvas.style.filter = blur ? 'blur(7px) brightness(0.72)' : ''
    this.lastFrameAt = null
    if (active) this.requestStillFrame()
  }

  /** Render one frame even while paused (e.g. fresh overlay backdrop). */
  requestStillFrame(): void {
    this.needsStillFrame = true
  }

  private loop = (): void => {
    this.rafId = requestAnimationFrame(this.loop)
    const active = this.running && this.tabVisible && !this.overlayActive
    if (!active) {
      if (this.needsStillFrame) {
        this.needsStillFrame = false
        this.render?.()
      }
      return
    }
    const now = performance.now()
    const elapsed = this.lastFrameAt === null ? null : now - this.lastFrameAt
    this.lastFrameAt = now

    // A pause or a hidden tab breaks the interval. Report the actual gap.
    // Movement is capped more tightly than the probe. Otherwise a device
    // drawing one frame a second could wait a minute for Simple graphics.
    if (elapsed !== null && elapsed > 0) this.onFrameInterval?.(elapsed, this.tier)
    const step = elapsed === null ? 1000 / 60 : Math.min(feel.quality.maxStepMs, elapsed)
    this.update?.(step / 1000)
    this.render?.()
    if (elapsed !== null && elapsed > 0) this.trackFps(elapsed)
  }

  private trackFps(elapsedMs: number): void {
    if (!this.probing) return // tier pinned by explicit or learned policy
    if (this.tier === 'low') return // auto-drop only; never auto-raise mid-play
    this.probeMs += Math.min(feel.quality.maxProbeIntervalMs, elapsedMs)
    this.fpsFrames++
    if (this.probeMs >= feel.quality.tierProbeSeconds * 1000) {
      const avgFps = this.fpsFrames * 1000 / this.probeMs
      this.probeMs = 0
      this.fpsFrames = 0
      if (avgFps < feel.quality.autoTierFpsFloor) {
        this.applyTier('low')
        this.lastFrameAt = null
        this.onTierChanged?.('low')
      }
    }
  }

  dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId)
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.dprQuery?.removeEventListener('change', this.onDprChange)
    this.dprQuery = null
    this.resizeObserver.disconnect()
    this.renderer.dispose()
    // Each play session creates a fresh canvas + GL context; without an
    // explicit context loss the old context lingers until GC and the browser
    // can hit its live-context cap across lobby cycles.
    this.renderer.forceContextLoss()
    this.canvas.remove()
  }
}
