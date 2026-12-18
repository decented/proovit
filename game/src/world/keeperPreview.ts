/**
 * Keeper preview pane — the child's own character on a little turntable, worn
 * outfit and all. Used by the wardrobe (trying things on) and the shop
 * (seeing a costume before paying for it).
 *
 * A second, tiny Three.js renderer: one keeper rig, two lights, transparent
 * background so the paper panel shows through. Reduced motion keeps the
 * keeper still at a friendly three-quarter angle with turn buttons instead
 * of a spin (the shell renders those; `turnBy` is the hook).
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import { createRenderer } from './renderer'
import {
  applyKeeperLook,
  applyKeeperOutfit,
  buildKeeper,
  type KeeperOutfit,
  type KeeperRig,
} from './models/characters'

/** How long the keeper hops about in something new. */
const SHOW_OFF_S = 1.1

export interface KeeperPreviewApi {
  el: HTMLElement
  /** Dress the preview (slots compose; call as often as the child taps). */
  setOutfit(outfit: KeeperOutfit): void
  /** Change how the keeper looks (skin, hair, clothes, glasses); what is worn stays on. */
  setLook(look: unknown): void
  /** Manual turn (reduced-motion controls). Radians. */
  turnBy(rad: number): void
  destroy(): void
}

export function createKeeperPreview(opts: { reducedMotion: boolean; sizePx?: number; look?: unknown }): KeeperPreviewApi {
  const size = opts.sizePx ?? feel.preview.sizePx
  const el = document.createElement('div')
  el.className = 'la-keeper-preview'
  el.style.width = `${size}px`
  el.style.height = `${size}px`

  const renderer = createRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(size, size)
  renderer.domElement.setAttribute('aria-hidden', 'true')
  el.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 20) // room above for a bobble or a bee's feelers
  camera.position.set(0, feel.preview.cameraHeight, feel.preview.cameraDistance)
  camera.lookAt(0, 0.8, 0)

  const hemi = new THREE.HemisphereLight(feel.lighting.hemiSky, feel.lighting.hemiGround, feel.lighting.hemiIntensity)
  const sun = new THREE.DirectionalLight(feel.lighting.sunColor, feel.lighting.sunIntensity)
  sun.position.set(2, 4, 3)
  scene.add(hemi, sun)

  const rig: KeeperRig = buildKeeper(opts.look)
  // A friendly three-quarter starting angle.
  rig.root.rotation.y = Math.PI / 7
  scene.add(rig.root)

  let disposed = false
  let raf = 0
  /** Seconds left of a little hop at putting something on. */
  let showingOff = 0
  let dressed = false
  let last = performance.now()
  const spinRadPerS = opts.reducedMotion ? 0 : (Math.PI * 2) / feel.preview.turntableSeconds

  const frame = (now: number): void => {
    if (disposed) return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    rig.root.rotation.y += spinRadPerS * dt
    showingOff -= dt
    if (!opts.reducedMotion) rig.motion.update(dt, showingOff > 0 ? 'cheer' : 'idle')
    renderer.render(scene, camera)
    // Reduced motion: render once per state change instead of a loop.
    if (!opts.reducedMotion) raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)

  const renderOnce = (): void => {
    if (opts.reducedMotion && !disposed) renderer.render(scene, camera)
  }

  return {
    el,
    setOutfit(outfit) {
      applyKeeperOutfit(rig, outfit)
      if (dressed) showingOff = SHOW_OFF_S
      dressed = true
      renderOnce()
    },
    setLook(look) {
      applyKeeperLook(rig, look)
      renderOnce()
    },
    turnBy(rad) {
      rig.root.rotation.y += rad
      renderOnce()
    },
    destroy() {
      disposed = true
      cancelAnimationFrame(raf)
      renderer.dispose()
      // Shared models still point at this renderer, so the browser would keep
      // its context. Enough of those and it drops the farm's, for good.
      renderer.forceContextLoss()
      el.remove()
    },
  }
}
