/**
 * The photographer: turns sculpted models into the small pictures the flat
 * games use. Development only; `art/photo.mjs` opens this page and saves what
 * it returns. ART.md says how to run it.
 *
 * Every picture is taken by a camera with no perspective, so a straight piece
 * of a vessel looks the same all the way along and can be repeated or drawn
 * out to fit any load.
 */
import * as THREE from 'three'
import { feel } from '../src/tuning'
import { buildAnimal, buildChick } from '../src/world/models/animals'
import { buildMuckPile } from '../src/world/models/muck'
import { buildFarmScene } from '../src/world/scene'
import { sculptMesh, type SculptData } from '../src/world/sculpt'
import { createChoreRoom, type RoomStyle } from '../src/world/stage/roomScene'
import { buildPieceMesh } from '../src/world/stage/pieceArt'

/** Pictures are kept at this many pixels to one on the page, and drawn at twice that before being shrunk. */
const DENSITY = 2
const OVERSAMPLE = 2
/** A vessel's photograph: this many page pixels to a metre. */
const VESSEL_PX = 200

export interface Picture {
  file: string
  data: string
  /** Page pixels. */
  w: number
  h: number
  /** Where the inside edge of a vessel's near rim comes, down from the top of the picture. */
  lip?: number
}

interface Pose {
  /** Turn of the model, tilt of the camera and lean of the picture, in radians. */
  yaw?: number
  pitch?: number
  roll?: number
  quality?: number
  /** Where the sun stands, when the farm's own place for it leaves the near side in the dark. */
  sun?: [number, number, number]
  /** Extra light, for things that come out gloomy on their own. */
  light?: number
}

const flat = import.meta.glob<SculptData>('./flat/*.json', { import: 'default' })
const L = feel.lighting

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.setClearColor(0, 0)

/** A studio with the farm's own light in it. */
function studio(object: THREE.Object3D, pose: Pose): { scene: THREE.Scene; camera: THREE.OrthographicCamera; box: THREE.Box3 } {
  const scene = new THREE.Scene()
  const turned = new THREE.Group()
  turned.add(object)
  turned.rotation.y = pose.yaw ?? 0
  scene.add(turned)
  turned.updateMatrixWorld(true)
  object.traverse((o) => { o.castShadow = o.receiveShadow = true })
  const bounds = new THREE.Box3().setFromObject(turned)
  const centre = bounds.getCenter(new THREE.Vector3())
  const reach = bounds.getSize(new THREE.Vector3()).length() / 2
  const gain = pose.light ?? 1
  scene.add(new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiIntensity * gain))
  const sun = new THREE.DirectionalLight(L.sunColor, L.sunIntensity * gain)
  sun.position.copy(centre).add(new THREE.Vector3(...(pose.sun ?? [-3, 6, 5])).normalize().multiplyScalar(reach * 4))
  sun.target.position.copy(centre)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  sun.shadow.normalBias = 0.012 * reach
  sun.shadow.radius = 4
  Object.assign(sun.shadow.camera, { left: -reach * 1.1, right: reach * 1.1, top: reach * 1.1, bottom: -reach * 1.1, near: 0.01, far: reach * 9 })
  scene.add(sun, sun.target)
  const pitch = pose.pitch ?? 0.6
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, reach * 20)
  camera.position.copy(centre).add(new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(reach * 6))
  camera.lookAt(centre)
  camera.rotateZ(-(pose.roll ?? 0))
  camera.updateMatrixWorld()
  return { scene, camera, box: seenBox(turned, camera) }
}

/** What the camera sees of the model: the exact extent of its corners, in metres across the picture. */
function seenBox(object: THREE.Object3D, camera: THREE.Camera): THREE.Box3 {
  const box = new THREE.Box3()
  const v = new THREE.Vector3()
  object.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const at = mesh.geometry.getAttribute('position')
    const used = mesh.geometry.index
    const n = used ? used.count : at.count
    for (let i = 0; i < n; i++) {
      if (mesh instanceof THREE.SkinnedMesh) mesh.getVertexPosition(used ? used.getX(i) : i, v)
      else v.fromBufferAttribute(at, used ? used.getX(i) : i)
      box.expandByPoint(v.applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse))
    }
  })
  return box
}

/** Photograph one rectangle of the view, `w` by `h` page pixels. */
async function develop(scene: THREE.Scene, camera: THREE.Camera, w: number, h: number, quality: number, finish?: (g: CanvasRenderingContext2D, w: number, h: number) => void, density = DENSITY): Promise<string> {
  const W = Math.round(w * density)
  const H = Math.round(h * density)
  renderer.setPixelRatio(1)
  renderer.setSize(W * OVERSAMPLE, H * OVERSAMPLE)
  renderer.render(scene, camera)
  const paper = document.createElement('canvas')
  paper.width = W
  paper.height = H
  const g = paper.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(renderer.domElement, 0, 0, W, H)
  finish?.(g, W, H)
  const blob = await new Promise<Blob>((done) => paper.toBlob((b) => done(b!), 'image/webp', quality))
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}

type Frame = { x: number; y: number; w: number; h: number }
function aim(camera: THREE.OrthographicCamera, f: Frame): void {
  Object.assign(camera, { left: f.x, right: f.x + f.w, top: f.y + f.h, bottom: f.y })
  camera.updateProjectionMatrix()
}

/**
 * An item, set in the 24-unit square every item picture is drawn in. `place` is
 * the part of the square it may fill; it stands on the bottom of it, centred.
 */
async function item(file: string, object: THREE.Object3D, place: Frame, pose: Pose, px = 192): Promise<Picture> {
  const { scene, camera, box } = studio(object, pose)
  const size = box.getSize(new THREE.Vector3())
  const unit = Math.max(size.x / place.w, size.y / place.h)
  const w = 24 * unit
  aim(camera, {
    x: (box.min.x + box.max.x) / 2 - (place.x + place.w / 2) * unit,
    y: box.min.y - (24 - place.y - place.h) * unit,
    w, h: w,
  })
  return { file, data: await develop(scene, camera, px / DENSITY, px / DENSITY, pose.quality ?? 0.92), w: size.x / unit, h: size.y / unit }
}

/** A thing cut out close round its edge, at `px` page pixels to a metre. */
async function cutout(file: string, object: THREE.Object3D, px: number, pose: Pose, density = DENSITY): Promise<Picture> {
  const { scene, camera, box } = studio(object, pose)
  const w = Math.ceil((box.max.x - box.min.x) * px)
  const h = Math.ceil((box.max.y - box.min.y) * px)
  aim(camera, { x: box.min.x, y: box.max.y - h / px, w: w / px, h: h / px })
  return { file, data: await develop(scene, camera, w, h, pose.quality ?? 0.82, undefined, density), w, h }
}

/** An exact rectangle of the world round the point `at`, `w` by `h` metres: a square that must fill its place to the edges, or meet itself. */
async function framed(file: string, object: THREE.Object3D, at: [number, number, number], w: number, h: number, pose: Pose): Promise<Picture> {
  const { scene, camera } = studio(object, pose)
  const centre = new THREE.Vector3(...at).applyMatrix4(camera.matrixWorldInverse)
  aim(camera, { x: centre.x - w / 2, y: centre.y - h / 2, w, h })
  const size = { w: Math.round(w * VESSEL_PX), h: Math.round(h * VESSEL_PX) }
  return { file, data: await develop(scene, camera, size.w, size.h, pose.quality ?? 0.82), ...size }
}

/** The near wall is half of what shows, so the sun comes lower and from the front. */
const VESSEL_POSE: Pose = { pitch: 0.611, quality: 0.8, sun: [-2.5, 4.2, 6], light: 1.08 }

/** A vessel, photographed whole and then its near wall alone, in the same frame. */
async function vessel(name: string): Promise<Picture[]> {
  const data = await flat[`./flat/${name}.json`]!()
  const whole = sculptMesh(data, { detail: 'full' })
  const { scene, camera, box } = studio(whole, VESSEL_POSE)
  const w = Math.ceil((box.max.x - box.min.x) * VESSEL_PX)
  const h = Math.ceil((box.max.y - box.min.y) * VESSEL_PX)
  const top = box.max.y
  aim(camera, { x: box.min.x, y: top - h / VESSEL_PX, w: w / VESSEL_PX, h: h / VESSEL_PX })
  const lip = new THREE.Vector3(...(data.extra.lip as [number, number, number])).applyMatrix4(camera.matrixWorldInverse)
  const size = { w, h, lip: Math.round((top - lip.y) * VESSEL_PX) }
  const back = await develop(scene, camera, w, h, VESSEL_POSE.quality!)
  // The whole vessel stays to cast its shadows; only the near wall is seen.
  const near = sculptMesh(data, { detail: 'lite' })
  near.receiveShadow = true
  whole.parent!.add(near)
  whole.material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  const front = await develop(scene, camera, w, h, VESSEL_POSE.quality!)
  return [{ file: `${name}-back`, data: back, ...size }, { file: `${name}-front`, data: front, ...size }]
}

/** A model made in art/flat.py. */
async function posed(name: string): Promise<THREE.Object3D> {
  return sculptMesh(await flat[`./flat/${name}.json`]!(), { detail: 'full' })
}

/** Everything lying flat is lit from the top of the picture, as the rest of the page is. */
const ABOVE: Pose = { pitch: 1.5, sun: [-2.2, 6, -3.4] }
const FRONT: Pose = { pitch: 0.12, sun: [-2.5, 4.6, 6] }
const SQ = 0.32
const TILE = 0.64
/** The same thing in the colour that says "you are here". */
function here(object: THREE.Object3D): THREE.Object3D {
  const mesh = object as THREE.Mesh
  mesh.geometry = mesh.geometry.clone()
  const colour = mesh.geometry.getAttribute('color')
  const accent = new THREE.Color(feel.palette.uiDoorAction)
  const c = new THREE.Color()
  for (let i = 0; i < colour.count; i++) {
    c.fromBufferAttribute(colour, i)
    const shade = 0.75 + 0.5 * (c.r + c.g + c.b) / 3
    colour.setXYZ(i, Math.min(1, accent.r * shade), Math.min(1, accent.g * shade), Math.min(1, accent.b * shade))
  }
  return mesh
}

const piece = (kind: string): THREE.Object3D => buildPieceMesh(kind)

/** Backdrops are seen behind everything, so they are small, soft and pale. */
interface View {
  eye: [number, number, number]
  /** Radians to the left of straight ahead (into the picture, -z). */
  turn?: number
  fov: number
  /** Slides the picture up or down the view, in picture heights, so upright things stay upright. */
  drop: number
  soft: number
  pale: number
  tint: string
}
const VIEW = { w: 1000, h: 560 }
/** The finish every backdrop gets: a soft focus and a wash of light, so that what stands in front stands out. */
const softened = (v: Pick<View, 'soft' | 'pale' | 'tint'>) => (g: CanvasRenderingContext2D, w: number, h: number): void => {
  const copy = document.createElement('canvas')
  copy.width = w
  copy.height = h
  copy.getContext('2d')!.drawImage(g.canvas, 0, 0)
  g.filter = `blur(${v.soft}px)`
  // Drawn a little oversize so the blur never fades at the edges.
  g.drawImage(copy, -8, -8, w + 16, h + 16)
  g.filter = 'none'
  g.globalAlpha = v.pale
  g.fillStyle = v.tint
  g.fillRect(0, 0, w, h)
}
async function view(file: string, scene: THREE.Scene, v: View): Promise<Picture> {
  const camera = new THREE.PerspectiveCamera(v.fov, VIEW.w / VIEW.h, 0.05, 400)
  camera.position.set(...v.eye)
  camera.rotation.y = v.turn ?? 0
  camera.setViewOffset(VIEW.w, VIEW.h, 0, v.drop * VIEW.h, VIEW.w, VIEW.h)
  camera.updateMatrixWorld()
  const data = await develop(scene, camera, VIEW.w, VIEW.h, 0.74, softened(v), 1.6)
  return { file, data, ...VIEW }
}

/** A made wall, square on, as soft and pale as the other backdrops. `drop` shows that much of the floor below it. */
async function flatView(file: string, object: THREE.Object3D, w: number, h: number, drop: number): Promise<Picture> {
  const { scene, camera } = studio(object, { pitch: drop, sun: [-2.2, 5, 6] })
  const centre = new THREE.Vector3(0, h / 2 - drop * 1.2, 0).applyMatrix4(camera.matrixWorldInverse)
  aim(camera, { x: centre.x - w / 2, y: centre.y - h / 2, w, h })
  return { file, data: await develop(scene, camera, VIEW.w, VIEW.h, 0.74, softened({ soft: drop ? 2 : 1, pale: drop ? 0.3 : 0.04, tint: feel.rooms.barn.sky }), 1.6), ...VIEW }
}

/** A job room with nobody's work in it: no bench, and none of the sacks and boots that stand beside it. */
function emptyRoom(style: RoomStyle): THREE.Scene {
  const { scene } = createChoreRoom(style)
  const tops = scene.children.filter((o) => (o as THREE.Mesh).isMesh)
  // In the order the room adds them: floor, bench, left, right, wall.
  for (const i of [1, 2, 3]) tops[i]!.visible = false
  scene.fog = null
  return scene
}

/** The whole farm on a clear day, with nobody in it. */
let outdoors: THREE.Scene | null = null
function farm(): THREE.Scene {
  if (outdoors) return outdoors
  const built = buildFarmScene()
  built.setExpansionBuilt(true)
  built.setDayPhase('gatesOpen')
  built.scene.updateMatrixWorld(true)
  return (outdoors = built.scene)
}

const FULL: Frame = { x: 1, y: 1, w: 22, h: 22 }
/** Every picture there is, by the name asked for on the command line. */
export const shots: Record<string, () => Promise<Picture[]>> = {
  egg: async () => [await item('egg', piece('egg'), { x: 4, y: 1.4, w: 16, h: 21 }, { pitch: 0.35 })],
  carrot: async () => [await item('carrot', piece('carrot-piece'), FULL, { yaw: 0.75, pitch: 0.9, roll: 0.62 })],
  'feed-scoop': async () => [await item('feed-scoop', piece('scoop'), FULL, { yaw: 0.75, pitch: 0.75 })],
  grain: async () => [await item('grain', piece('grain-handful'), { x: 1, y: 2, w: 22, h: 20 }, { pitch: 0.55 })],
  'water-scoop': async () => [await item('water-scoop', piece('water-scoop'), FULL, { yaw: 1.0, pitch: 0.75 })],
  jug: async () => [await item('jug', piece('jug'), FULL, { yaw: -0.15, pitch: 0.5 })],
  straw: async () => [await item('straw', piece('straw-bundle'), { x: 1, y: 1.5, w: 22, h: 21 }, { yaw: 0.45, pitch: 0.65 })],
  barnDoor: async () => [await flatView('barnDoor', await posed('barnDoor'), 5, 2.8, 0)],
  feedShop: async () => [await flatView('feedShop', await posed('feedShop'), 5, 2.8, 0.2)],
  barn: async () => [await view('barn', emptyRoom('barn'), { eye: [2.4, 2.1, 4.4], fov: 40, drop: 0.425, soft: 2.5, pale: 0.34, tint: feel.rooms.barn.sky })],
  ...Object.fromEntries(['bowl', 'trough', 'bucket', 'pail', 'basket', 'nest', 'barrow', 'bin'].map((name) => [name, () => vessel(name)])),
  ...Object.fromEntries(['panelWood', 'panelMetal', 'panelBlue', 'panelPulp', 'slate', 'benchTop', 'signBoard'].map((name) => [name, async () => [await cutout(name, await posed(name), VESSEL_PX, ABOVE)]])),
  ...Object.fromEntries(['benchEdge', 'plankEdge', 'fieldRail', 'scaleStand', 'scaleBeam', 'scaleBoss', 'sackSmall', 'sackMiddle', 'sackTall', 'marketVan', 'barrowWheel', 'barrowHandles', 'barrowLeg', 'nail'].map((name) => [name, async () => [await cutout(name, await posed(name), VESSEL_PX, FRONT)]])),
  ...Object.fromEntries(['beadRed', 'beadGold'].map((name) => [name, async () => [await cutout(name, await posed(name), VESSEL_PX, { ...FRONT, sun: [-2.5, 6, 5] })]])),
  ...Object.fromEntries(['cellMetal', 'cellPulp', 'cellBlue', 'cellRack'].map((name) => [name, async () => [await framed(name, await posed(name), [0, 0, 0], SQ, SQ, ABOVE)]])),
  cellNest: async () => [await framed('cellNest', await posed('cellNest'), [0, SQ / 2, 0.04], SQ, SQ, { pitch: 0.1, sun: [-1.2, 3, 6] })],
  ...Object.fromEntries(['fillFeed', 'fillGrain', 'fillStraw'].map((name) => [name, async () => [await framed(name, await posed(name), [0, 0, 0], TILE, TILE, { pitch: 1.5, sun: [-2.2, 6, -3.4], quality: 0.7 })]])),
  scalePan: async () => [await cutout('scalePan', await posed('scalePan'), VESSEL_PX, { ...FRONT, pitch: 0.2 })],
  stone: async () => [
    await cutout('stone', await posed('steppingStone'), VESSEL_PX, { ...FRONT, pitch: 0.3 }),
    await cutout('stone-here', here(await posed('steppingStone')), VESSEL_PX, { ...FRONT, pitch: 0.3 }),
  ],
  post: async () => [
    await cutout('post', await posed('gatePost'), VESSEL_PX, { ...FRONT, pitch: 0.2 }),
    await cutout('post-here', here(await posed('gatePost')), VESSEL_PX, { ...FRONT, pitch: 0.2 }),
  ],
  boots: async () => [await cutout('boots', await posed('boots'), 170, { ...FRONT, pitch: 0.2 })],
  duck: async () => [await cutout('duck', buildAnimal('duck', 0).root, 130, { yaw: 1.25, pitch: 0.15 })],
  chick: async () => [await cutout('chick', buildChick(), 1000, { yaw: 0.55, pitch: 0.15 })],
  poo: async () => [await item('poo', buildMuckPile(), FULL, { pitch: 0.4 }, 128)],
  hollow: () => vessel('hollow'),
  coop: async () => [await view('coop', emptyRoom('coop'), { eye: [2.4, 2.1, 4.4], fov: 40, drop: 0.425, soft: 3, pale: 0.42, tint: feel.rooms.coop.sky })],
  paddock: async () => [await view('paddock', farm(), { eye: [5.2, 2.4, 8.6], turn: 0.05, fov: 45, drop: 0.2, soft: 2.5, pale: 0.28, tint: feel.palette.skyHorizon })],
  pond: async () => [await view('pond', farm(), { eye: [-17.6, 1, -12.6], turn: 0, fov: 55, drop: 0.3, soft: 2.5, pale: 0.28, tint: feel.palette.skyHorizon })],
}
Object.assign(window, { shots })
document.title = 'ready'
