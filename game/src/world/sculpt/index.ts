/**
 * Sculpted models: meshes made in Blender by `art/*.py`, packed as data and
 * read here synchronously, so builders stay plain functions that work offline
 * and in headless tests.
 *
 * Every model carries two versions. `full` is the one the keeper normally
 * sees; `lite` has about a third of the triangles and serves Simple graphics
 * and the petting close-up. All models share one vertex-coloured material, so
 * a whole model is one draw call.
 */
import * as THREE from 'three'
import { onMaterialsDisposed } from '../palette'

interface Lod { nv: number; nt: number; min: number[]; max: number[]; data: string }
export interface SculptData {
  /** Packing: 2 is what `art/kit.py` writes now; 1 is its older, larger form. */
  v: number
  name: string
  /** Baked colourings, e.g. the goat's four coats. */
  coats: string[]
  /** Regions a caller may recolour; index 0 is everything else. */
  zones: string[]
  bones: string[]
  parents: number[]
  pivots: number[][]
  extra: Record<string, unknown>
  lods: Lod[]
}
export type SculptDetail = 'full' | 'lite'
export interface SculptOptions {
  coat?: number
  /** Colour per zone name, as hex. A zone left out keeps its baked colour. */
  tint?: Readonly<Record<string, string>>
  detail?: SculptDetail
}

/** Detail used when a caller does not ask; follows the graphics setting. */
let detail: SculptDetail = 'full'

let material: THREE.MeshLambertMaterial | null = null
/** The one material every sculpted model uses. */
export function sculptMaterial(): THREE.MeshLambertMaterial {
  if (!material) {
    material = new THREE.MeshLambertMaterial({ vertexColors: true })
    onMaterialsDisposed(() => { material?.dispose(); material = null })
  }
  return material
}

interface Decoded { geometry: THREE.BufferGeometry; colours: Uint8Array[]; zone: Uint8Array | null }
const decoded = new WeakMap<Lod, Decoded>()

function bytes(b64: string): Uint8Array {
  const s = atob(b64)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

function decode(d: SculptData, lod: Lod): Decoded {
  const had = decoded.get(lod)
  if (had) return had
  const out = d.v >= 2 ? unpack(d, lod) : unpackOld(d, lod)
  decoded.set(lod, out)
  return out
}

/**
 * Undo `pack` in art/kit.py. Each channel is stored on its own as steps from
 * one vertex to the next, and each triangle corner as a count back from the
 * newest vertex, because long runs of small numbers compress well.
 */
function unpack(d: SculptData, lod: Lod): Decoded {
  const raw = bytes(lod.data)
  const n = lod.nv
  let at = 0
  /** Running totals of one byte-wide channel. */
  const channel = (each: (i: number, value: number) => void): void => {
    for (let i = 0, sum = 0; i < n; i++) each(i, (sum = (sum + raw[at++]!) & 255))
  }
  const pos = new Float32Array(n * 3)
  for (let a = 0; a < 3; a++) {
    const scale = (lod.max[a]! - lod.min[a]!) / 4095
    for (let i = 0, sum = 0; i < n; i++) {
      const z = raw[at + a * n + i]! | (raw[at + (a + 3) * n + i]! << 8)
      sum += (z >> 1) ^ -(z & 1)
      pos[i * 3 + a] = lod.min[a]! + sum * scale
    }
  }
  at += n * 6
  const nrm = new Float32Array(n * 3)
  for (let a = 0; a < 3; a++) channel((i, v) => { nrm[i * 3 + a] = (v - 64) / 63 })
  const colours = d.coats.map(() => {
    const out = new Uint8Array(n * 3)
    for (let a = 0; a < 3; a++) channel((i, v) => { out[i * 3 + a] = Math.round((v * 255) / 127) })
    return out
  })
  const zone = d.zones.length > 1 ? raw.slice(at, (at += n)) : null
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  if (d.bones.length) {
    const bone = new Uint8Array(n * 4)
    const weight = new Uint8Array(n * 4)
    for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) bone[i * 4 + k] = raw[at++]!
    for (let i = 0; i < n; i++) weight[i * 4] = 255
    for (let k = 1; k < 4; k++) {
      for (let i = 0; i < n; i++) {
        const w = raw[at++]! * 17
        weight[i * 4 + k] = w
        weight[i * 4]! -= w // the strongest bone takes whatever is left
      }
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4))
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true))
  }
  const corners = lod.nt * 3
  const index = new Uint16Array(corners)
  for (let i = 0, next = 0; i < corners; i++) {
    const v = next - (raw[at + i]! | (raw[at + corners + i]! << 8))
    index[i] = v
    if (v === next) next++
  }
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  return { geometry, colours, zone }
}

function unpackOld(d: SculptData, lod: Lod): Decoded {
  const raw = bytes(lod.data)
  const n = lod.nv
  let at = 0
  const take = (length: number): Uint8Array => raw.slice(at, (at += length))
  const q = new Uint16Array(take(n * 6).buffer)
  const pos = new Float32Array(n * 3)
  for (let i = 0; i < pos.length; i++) {
    const a = i % 3
    pos[i] = lod.min[a]! + (q[i]! / 65535) * (lod.max[a]! - lod.min[a]!)
  }
  const normals = new Int8Array(take(n * 3).buffer)
  const nrm = new Float32Array(n * 3)
  for (let i = 0; i < nrm.length; i++) nrm[i] = normals[i]! / 127
  const colours = d.coats.map(() => take(n * 3))
  const zone = d.zones.length > 1 ? take(n) : null
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  if (d.bones.length) {
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(take(n * 4), 4))
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(take(n * 4), 4, true))
  }
  const index = n < 65536 ? new Uint16Array(take(lod.nt * 6).buffer) : new Uint32Array(take(lod.nt * 12).buffer)
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  return { geometry, colours, zone }
}

const toLinear = new Float32Array(256).map((_, i) => {
  const c = i / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
})

const geometries = new Map<string, THREE.BufferGeometry>()

interface Colouring { key: string; level: SculptDetail; coat: number; tint: [string, string][] }
function colouring(d: SculptData, options: SculptOptions): Colouring {
  const level = options.detail ?? detail
  const coat = (options.coat ?? 0) % d.coats.length
  // Only the zones this model has: two people with the same hair share it,
  // whatever they are wearing.
  const tint = Object.entries(options.tint ?? {})
    .filter(([zone]) => d.zones.includes(zone))
    .sort(([a], [b]) => (a < b ? -1 : 1))
  return { key: `${d.name}|${level}|${coat}|${tint.join(';')}`, level, coat, tint }
}

const cached = (d: SculptData, options: SculptOptions): THREE.BufferGeometry | undefined =>
  geometries.get(colouring(d, options).key)

/** The (cached, shared) geometry of a model in one colouring. */
export function sculptGeometry(d: SculptData, options: SculptOptions = {}): THREE.BufferGeometry {
  const { key, level, coat, tint } = colouring(d, options)
  const had = geometries.get(key)
  if (had) return had
  const { geometry: shared, colours, zone } = decode(d, d.lods[level === 'full' ? 0 : 1]!)
  const from = colours[coat]!
  const out = new Float32Array(from.length)
  const zoneColour = d.zones.map((z) => {
    const hex = tint.find(([k]) => k === z)?.[1]
    return hex ? new THREE.Color(hex) : null
  })
  for (let i = 0; i < from.length; i += 3) {
    const c = zone ? zoneColour[zone[i / 3]!] : null
    // A recoloured region keeps its baked shading: it was painted over white.
    out[i] = toLinear[from[i]!]! * (c ? c.r : 1)
    out[i + 1] = toLinear[from[i + 1]!]! * (c ? c.g : 1)
    out[i + 2] = toLinear[from[i + 2]!]! * (c ? c.b : 1)
  }
  const g = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(shared.attributes)) g.setAttribute(name, attribute)
  g.setIndex(shared.index)
  g.setAttribute('color', new THREE.BufferAttribute(out, 3))
  g.computeBoundingSphere()
  g.computeBoundingBox()
  geometries.set(key, g)
  return g
}

/** How a mesh was made, so its geometry can be remade at another detail. */
interface Made {
  data: SculptData
  options: SculptOptions
  remake?: () => THREE.BufferGeometry
  /** Too far from the camera to need its full version. */
  far?: boolean
}
const MADE = 'sculpt'

const geometryFor = (made: Made): THREE.BufferGeometry =>
  sculptGeometry(made.data, made.far ? { ...made.options, detail: 'lite' } : made.options)

/** A model as one still mesh. */
export function sculptMesh(d: SculptData, options: SculptOptions = {}): THREE.Mesh {
  const mesh = new THREE.Mesh(sculptGeometry(d, options), sculptMaterial())
  mesh.name = d.name
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.userData[MADE] = { data: d, options } satisfies Made
  return mesh
}

export interface Placed { data: SculptData; at: THREE.Matrix4; options?: SculptOptions }

/**
 * Many still models merged into one mesh and one draw call: the posts and
 * rails of a fence, a row of trees that never moves.
 */
export function mergeSculpts(parts: readonly Placed[]): THREE.Mesh {
  const remake = (): THREE.BufferGeometry => {
    const from = parts.map((p) => sculptGeometry(p.data, p.options))
    const count = from.reduce((n, g) => n + g.getAttribute('position').count, 0)
    const corners = from.reduce((n, g) => n + g.index!.count, 0)
    const pos = new Float32Array(count * 3)
    const nrm = new Float32Array(count * 3)
    const col = new Float32Array(count * 3)
    const idx = count < 65536 ? new Uint16Array(corners) : new Uint32Array(corners)
    const v = new THREE.Vector3()
    const turn = new THREE.Matrix3()
    let vertex = 0
    let corner = 0
    parts.forEach((p, i) => {
      const g = from[i]!
      const a = g.getAttribute('position') as THREE.BufferAttribute
      const n = g.getAttribute('normal') as THREE.BufferAttribute
      turn.getNormalMatrix(p.at)
      for (let k = 0; k < a.count; k++) {
        v.fromBufferAttribute(a, k).applyMatrix4(p.at).toArray(pos, (vertex + k) * 3)
        v.fromBufferAttribute(n, k).applyMatrix3(turn).normalize().toArray(nrm, (vertex + k) * 3)
      }
      col.set(g.getAttribute('color').array as Float32Array, vertex * 3)
      for (let k = 0; k < g.index!.count; k++) idx[corner + k] = g.index!.getX(k) + vertex
      vertex += a.count
      corner += g.index!.count
    })
    const out = new THREE.BufferGeometry()
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
    out.setAttribute('color', new THREE.BufferAttribute(col, 3))
    out.setIndex(new THREE.BufferAttribute(idx, 1))
    return out
  }
  const mesh = new THREE.Mesh(remake(), sculptMaterial())
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.userData[MADE] = { data: parts[0]!.data, options: {}, remake } satisfies Made
  return mesh
}

/** One model drawn many times in one call: grass, flowers, pebbles. Set the matrices yourself. */
export function sculptInstances(d: SculptData, count: number, options: SculptOptions = {}): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(sculptGeometry(d, options), sculptMaterial(), count)
  mesh.name = d.name
  mesh.receiveShadow = true
  mesh.userData[MADE] = { data: d, options } satisfies Made
  return mesh
}

export interface SculptRig {
  root: THREE.Group
  mesh: THREE.SkinnedMesh
  bone: Record<string, THREE.Bone>
}

/** A model with bones. Every bone rests unrotated, so `rotation` is the pose. */
export function sculptRig(d: SculptData, options: SculptOptions = {}): SculptRig {
  const at = (i: number): THREE.Vector3 => new THREE.Vector3().fromArray(d.pivots[i]!)
  const bones = d.bones.map((name) => {
    const b = new THREE.Bone()
    b.name = name
    return b
  })
  const root = new THREE.Group()
  const mesh = new THREE.SkinnedMesh(sculptGeometry(d, options), sculptMaterial())
  mesh.name = d.name
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.userData[MADE] = { data: d, options } satisfies Made
  d.parents.forEach((p, i) => {
    bones[i]!.position.copy(p < 0 ? at(i) : at(i).sub(at(p)))
    ;(p < 0 ? mesh : bones[p]!).add(bones[i]!)
  })
  root.add(mesh)
  root.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(bones))
  // Room for a jump or a stretched neck, so culling never clips a pose.
  mesh.boundingSphere = mesh.geometry.boundingSphere!.clone()
  mesh.boundingSphere.radius *= 1.6
  return { root, mesh, bone: Object.fromEntries(bones.map((b) => [b.name, b])) }
}

/** Dress or recolour a model that is already standing in the scene. */
export function retint(mesh: THREE.Mesh, options: SculptOptions): void {
  const made = mesh.userData[MADE] as Made | undefined
  if (!made) return
  made.options = { ...made.options, ...options }
  mesh.geometry = geometryFor(made)
}

/** Forget cached geometry, freeing its graphics memory. Safe if something still draws it: it is simply sent again. */
function forget(which: (key: string, geometry: THREE.BufferGeometry) => boolean): void {
  for (const [key, geometry] of geometries) {
    if (!which(key, geometry)) continue
    geometry.dispose()
    geometries.delete(key)
  }
}

/**
 * Someone has left `scene` for good. Their skeletons go, and so does any
 * recoloured geometry nobody left in the scene is wearing.
 */
export function releaseSculpts(gone: THREE.Object3D, scene: THREE.Object3D): void {
  const theirs = new Set<THREE.BufferGeometry>()
  gone.removeFromParent()
  gone.traverse((o) => {
    const made = o.userData[MADE] as Made | undefined
    if (!made || made.remake) return
    if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose()
    if (!made.options.tint) return
    // Both versions: they may have been seen from near and from far.
    for (const level of ['full', 'lite'] as const) {
      const worn = cached(made.data, { ...made.options, detail: level })
      if (worn) theirs.add(worn)
    }
  })
  scene.traverse((o) => {
    const made = o.userData[MADE] as Made | undefined
    if (!made?.options.tint || made.remake) return
    for (const level of ['full', 'lite'] as const) {
      const worn = cached(made.data, { ...made.options, detail: level })
      if (worn) theirs.delete(worn)
    }
  })
  forget((_, geometry) => theirs.has(geometry))
}

/** Change the detail of every sculpted model under `root`, and of any made later. */
export function setSculptDetail(root: THREE.Object3D | null, to: SculptDetail): void {
  detail = to
  root?.traverse((o) => {
    const made = o.userData[MADE] as Made | undefined
    if (!made) return
    if (made.remake) {
      ;(o as THREE.Mesh).geometry.dispose()
      ;(o as THREE.Mesh).geometry = made.remake()
    } else (o as THREE.Mesh).geometry = geometryFor(made)
  })
  // Simple never goes back to the full models unless it is asked to.
  if (to === 'lite') forget((key) => key.includes('|full|'))
}

/**
 * On Full graphics, a person or animal a long way off is drawn from its light
 * version. The margin stops one standing on the line from flickering.
 */
export function fitDetailToDistance(roots: Iterable<THREE.Object3D>, eye: THREE.Vector3, withinM: number, marginM = 1.5): void {
  for (const root of roots) {
    const away = root.position.distanceTo(eye)
    const was = root.userData.far === true
    const far = away > (was ? withinM - marginM : withinM)
    if (far === was) continue
    root.userData.far = far
    root.traverse((o) => {
      const made = o.userData[MADE] as Made | undefined
      if (!made || made.remake) return
      made.far = far
      ;(o as THREE.Mesh).geometry = geometryFor(made)
    })
  }
}

/**
 * A posed model as ordinary still meshes. The petting close-up is drawn as
 * SVG, which knows nothing of bones: call `refresh` after moving any.
 */
export function stillFrom(rig: SculptRig): { mesh: THREE.Mesh; refresh: () => void } {
  const made = rig.mesh.userData[MADE] as Made
  const source = sculptGeometry(made.data, { ...made.options, detail: 'lite' })
  const skinned = new THREE.SkinnedMesh(source, sculptMaterial())
  skinned.skeleton = rig.mesh.skeleton
  skinned.bindMatrix.copy(rig.mesh.bindMatrix)
  skinned.bindMatrixInverse.copy(rig.mesh.bindMatrixInverse)
  const geometry = source.clone()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }))
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const refresh = (): void => {
    rig.root.updateMatrixWorld(true)
    skinned.matrixWorld.copy(rig.mesh.matrixWorld)
    skinned.bindMatrixInverse.copy(rig.mesh.matrixWorld).invert()
    rig.mesh.skeleton.update()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(source.getAttribute('position') as THREE.BufferAttribute, i)
      skinned.applyBoneTransform(i, v)
      pos.setXYZ(i, v.x, v.y, v.z)
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
  }
  refresh()
  return { mesh, refresh }
}

/**
 * The light model of a rig, for finding places on its coat: `geometry` stands
 * at rest in the model's own space (for raycasting), and `at` says where one of
 * its vertices is now, in the world, as the bones have it posed. The petting
 * rail rides on these (N-52).
 */
export function skinProbe(rig: SculptRig): { geometry: THREE.BufferGeometry; at(index: number, out: THREE.Vector3): THREE.Vector3 } {
  const made = rig.mesh.userData[MADE] as Made
  const geometry = sculptGeometry(made.data, { ...made.options, detail: 'lite' })
  const skinned = new THREE.SkinnedMesh(geometry, sculptMaterial())
  skinned.skeleton = rig.mesh.skeleton
  skinned.bindMatrix.copy(rig.mesh.bindMatrix)
  // Bones carry world matrices, so with no inverse the answer is in the world.
  skinned.bindMatrixInverse.identity()
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute
  return {
    geometry,
    at(index, out) {
      out.fromBufferAttribute(pos, index)
      return skinned.applyBoneTransform(index, out)
    },
  }
}

/** Free every sculpted geometry (world destroy). They are rebuilt on demand. */
export function disposeSculpts(): void {
  for (const g of geometries.values()) g.dispose()
  geometries.clear()
}
