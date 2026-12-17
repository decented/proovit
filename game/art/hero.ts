/**
 * The front door's picture: the Little Acres gate on a golden morning, with
 * Bramble the goat and Marigold the hen waiting outside it. Taken from the
 * farm's own scene and models, like the flat games' pictures (see ART.md), so
 * the welcome screen shows the very place the keeper is about to walk into.
 * Development only; `art/hero.mjs` opens this page and saves what it returns.
 *
 * Two compositions: `wide` leaves the right of the picture to open meadow and
 * sky, where the welcome sign hangs; `phone` is a closer, centred shot that
 * sits above the sign.
 */
import * as THREE from 'three'
import { buildAnimal } from '../src/world/models/animals'
import { buildFarmScene } from '../src/world/scene'

/** Drawn at this many times the saved size, then shrunk, for clean edges. */
const OVERSAMPLE = 2

interface Shot {
  file: string
  /** Saved size, in image pixels. */
  w: number
  h: number
  eye: [number, number, number]
  look: [number, number, number]
  fov: number
  /** Slides the picture across and up the view, in picture widths and heights, so upright things stay upright. */
  shift: [number, number]
  quality: number
}

const SHOTS: Record<string, Shot> = {
  wide: { file: 'hero-wide', w: 1600, h: 900, eye: [0.3, 1.05, 31.2], look: [0.3, 1.05, 23], fov: 40, shift: [0.22, 0.01], quality: 0.7 },
  phone: { file: 'hero-phone', w: 780, h: 640, eye: [0.3, 1.05, 31], look: [0.3, 1.05, 23], fov: 46, shift: [0, -0.07], quality: 0.72 },
}

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap

/** The farm at the start of a fine morning, its gate standing open, two friends outside it. */
function morning(): THREE.Scene {
  const farm = buildFarmScene()
  farm.setDayPhase('morning')
  // Early sun: warmer and a touch stronger than the farm's own morning,
  // with a honey haze on the horizon.
  const haze = new THREE.Color('#fde3b8')
  farm.scene.traverse((o) => {
    if (o instanceof THREE.DirectionalLight) { o.color.set('#ffd08a'); o.intensity *= 1.12 }
    if (o instanceof THREE.HemisphereLight) o.groundColor.lerp(new THREE.Color('#c9a46a'), 0.35)
  })
  ;(farm.scene.background as THREE.Color).lerp(haze, 0.7)
  farm.scene.fog?.color.lerp(haze, 0.7)
  farm.setGateLatched(true)
  for (let i = 0; i < 20; i++) farm.updateGate(1)
  farm.followShadow({ x: 0, z: 25 })
  const goat = buildAnimal('goat', 0).root
  goat.position.set(-0.45, 0, 27.1)
  goat.rotation.y = 0.55
  const hen = buildAnimal('chicken', 0).root
  hen.position.set(0.8, 0, 27.55)
  hen.rotation.y = -0.25
  farm.scene.add(goat, hen)
  farm.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true })
  farm.scene.updateMatrixWorld(true)
  return farm.scene
}

/** A soft golden wash from where the sun stands, and a little warmth in the shadows. */
function golden(g: CanvasRenderingContext2D, w: number, h: number): void {
  const glow = g.createRadialGradient(w * 0.92, -h * 0.1, 0, w * 0.92, -h * 0.1, Math.hypot(w, h))
  glow.addColorStop(0, 'rgba(255, 200, 110, 0.9)')
  glow.addColorStop(0.5, 'rgba(255, 214, 150, 0.35)')
  glow.addColorStop(1, 'rgba(255, 230, 190, 0)')
  g.globalCompositeOperation = 'soft-light'
  g.fillStyle = glow
  g.fillRect(0, 0, w, h)
  const warm = g.createLinearGradient(0, 0, 0, h * 0.6)
  warm.addColorStop(0, 'rgba(255, 190, 120, 0.45)')
  warm.addColorStop(1, 'rgba(255, 200, 140, 0.15)')
  g.fillStyle = warm
  g.fillRect(0, 0, w, h * 0.6)
  const sun = g.createRadialGradient(w * 0.95, 0, 0, w * 0.95, 0, h * 1.1)
  sun.addColorStop(0, 'rgba(255, 210, 140, 0.7)')
  sun.addColorStop(1, 'rgba(255, 214, 150, 0)')
  g.globalCompositeOperation = 'screen'
  g.fillStyle = sun
  g.fillRect(0, 0, w, h)
  g.globalCompositeOperation = 'source-over'
}

let scene: THREE.Scene | null = null

async function take(name: string): Promise<{ file: string; data: string; w: number; h: number }> {
  const s = SHOTS[name]!
  scene ??= morning()
  const camera = new THREE.PerspectiveCamera(s.fov, s.w / s.h, 0.05, 400)
  camera.position.set(...s.eye)
  camera.lookAt(new THREE.Vector3(...s.look))
  const [sx, sy] = s.shift
  camera.setViewOffset(s.w * (1 + 2 * Math.abs(sx)), s.h * (1 + 2 * Math.abs(sy)), s.w * (Math.abs(sx) + sx), s.h * (Math.abs(sy) - sy), s.w, s.h)
  camera.updateMatrixWorld()
  renderer.setPixelRatio(1)
  renderer.setSize(s.w * OVERSAMPLE, s.h * OVERSAMPLE)
  renderer.render(scene, camera)
  const paper = document.createElement('canvas')
  paper.width = s.w
  paper.height = s.h
  const g = paper.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(renderer.domElement, 0, 0, s.w, s.h)
  golden(g, s.w, s.h)
  const blob = await new Promise<Blob>((done) => paper.toBlob((b) => done(b!), 'image/webp', s.quality))
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  return { file: s.file, data: btoa(text), w: s.w, h: s.h }
}

/** Override a shot's framing from the command line while composing it. */
function adjust(name: string, patch: Partial<Shot>): void {
  Object.assign(SHOTS[name]!, patch)
}

Object.assign(window, { hero: { names: Object.keys(SHOTS), take, adjust } })
document.title = 'ready'
