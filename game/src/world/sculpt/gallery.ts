/**
 * Development only (gallery.html): any model builder, under the farm's light.
 *
 *   gallery.html?show=animals.buildAnimal("goat",0);buildings.buildBarn()
 *
 * Each item is <file in world/models>.<function>(<JSON arguments>), or
 * stage/<file>.<function>(…). Options: cols, yaw, pitch, zoom, view=turn (four
 * sides of the first item), mode=walk&t=1.5 (a motion, at a moment), strip=8
 * (frames of that motion, step=0.1), detail=lite, bg=<hex>, phase=<day phase>.
 */
import * as THREE from 'three'
import { feel } from '../../tuning'

const q = new URLSearchParams(location.search)
const num = (k: string, d: number): number => Number(q.get(k) ?? d)
const modules = import.meta.glob(['../models/*.ts', '../stage/*Art.ts'])
type Rigged = { root?: THREE.Object3D; motion?: { update(dt: number, mode: string, still?: boolean, speed?: number): void } }

async function make(expression: string): Promise<{ object: THREE.Object3D; rig: Rigged | null }> {
  const [, file, fn, args] = /^([\w/]+)\.(\w+)\((.*)\)$/s.exec(expression.trim()) ?? []
  const path = file!.startsWith('stage/') ? `../${file}.ts` : `../models/${file}.ts`
  const module = (await modules[path]!()) as Record<string, (...a: unknown[]) => unknown>
  const made = module[fn!]!(...(JSON.parse(`[${args}]`) as unknown[]))
  if (made instanceof THREE.Object3D) return { object: made, rig: null }
  const rig = made as Rigged & Record<string, unknown>
  const object = rig.root ?? (Object.values(rig).find((v) => v instanceof THREE.Object3D) as THREE.Object3D)
  return { object, rig }
}

const L = feel.lighting
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.setScissorTest(true)
document.body.append(renderer.domElement)

if (q.get('detail') === 'lite') {
  const sculpt = (await import(/* @vite-ignore */ './index')) as { setSculptDetail(r: null, d: string): void }
  sculpt.setSculptDetail(null, 'lite')
}
const turn = q.get('view') === 'turn'
const strip = num('strip', 0)
const list = (q.get('show') ?? 'animals.buildAnimal("goat",0)').split(';')
const cells = strip ? Array.from({ length: strip }, () => list[0]!) : turn ? [0, 1, 2, 3].map(() => list[0]!) : list
const cols = num('cols', strip ? Math.min(5, strip) : Math.ceil(Math.sqrt(cells.length)))
const rows = Math.ceil(cells.length / cols)
const w = Math.floor(innerWidth / cols)
const h = Math.floor(innerHeight / rows)
const info: string[] = []

for (const [i, expression] of cells.entries()) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(q.get('bg') ?? feel.palette.sky)
  scene.add(new THREE.HemisphereLight(num('hemiSky', 0) || L.hemiSky, L.hemiGround, num('hemi', L.hemiIntensity)))
  const { object, rig } = await make(expression)
  if (rig?.motion) {
    const until = num('t', 1) + (strip ? i * num('step', 0.1) : 0)
    for (let t = 0; t < until; t += 1 / 60) rig.motion.update(1 / 60, q.get('mode') ?? 'idle')
  }
  const holder = new THREE.Group()
  holder.add(object)
  holder.rotation.y = num('yaw', 0.6) + (turn ? (i * Math.PI) / 2 : 0)
  scene.add(holder)
  holder.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(holder)
  const size = box.getSize(new THREE.Vector3())
  const centre = box.getCenter(new THREE.Vector3())
  const reach = size.length() / 2
  let tris = 0
  let calls = 0
  object.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.castShadow = m.receiveShadow = true
    calls++
    tris += (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3
  })
  info.push(`${expression} tris=${Math.round(tris)} calls=${calls} size=${size.toArray().map((n) => n.toFixed(2)).join('x')} y0=${box.min.y.toFixed(3)}`)
  const sun = new THREE.DirectionalLight(L.sunColor, num('sun', L.sunIntensity))
  sun.position.copy(centre).add(new THREE.Vector3(-3, 6, 5).normalize().multiplyScalar(reach * 4))
  sun.target.position.copy(centre)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.02 * Math.max(0.2, reach)
  Object.assign(sun.shadow.camera, { left: -reach * 1.6, right: reach * 1.6, top: reach * 1.6, bottom: -reach * 1.6, near: 0.01, far: reach * 9 })
  scene.add(sun, sun.target)
  const ground = new THREE.Mesh(new THREE.CircleGeometry(reach * 40, 40), new THREE.MeshLambertMaterial({ color: feel.palette.meadow }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = Math.min(0, box.min.y) - 0.002
  ground.receiveShadow = true
  if (q.get('ground') !== 'no') scene.add(ground)
  const camera = new THREE.PerspectiveCamera(26, w / h, reach * 0.05, reach * 60)
  const pitch = num('pitch', 0.28)
  const away = (reach / Math.sin((13 * Math.PI) / 180) / Math.min(1, w / h)) / num('zoom', 1.15)
  camera.position.set(centre.x, centre.y + Math.sin(pitch) * away, centre.z + Math.cos(pitch) * away)
  camera.lookAt(centre.x, centre.y + num('lift', 0) * reach, centre.z)
  const x = (i % cols) * w
  const y = innerHeight - (Math.floor(i / cols) + 1) * h
  renderer.setViewport(x, y, w, h)
  renderer.setScissor(x, y, w, h)
  renderer.render(scene, camera)
}
Object.assign(window, { galleryInfo: info })
document.title = 'ready'
