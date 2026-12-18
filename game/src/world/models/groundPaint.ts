/**
 * The painted ground. One broad painting of the whole park says where the
 * grass is light or dark, where it is worn to earth and where things stand on
 * it; a small tile of brush strokes and pebbles is laid over it for close up.
 * Together they give soft uneven edges everywhere for a single flat mesh.
 *
 * Everything is computed from the layout, so a moved gate takes its worn patch
 * with it.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import {
  fullFarm,
  GROUND_HALF,
  gateApproach,
  landmarks,
  outwardGatePoint,
  inwardGatePoint,
  PATH_WIDTH,
  treePositions,
  troughScale,
  type Pt,
} from '../layout'
import { onMaterialsDisposed, P } from '../palette'

const G = feel.lighting.ground

// ---------------------------------------------------------------------------
// Noise
// ---------------------------------------------------------------------------

/** A repeatable random number for a lattice point. */
function lattice(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

const soft = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

// ---------------------------------------------------------------------------
// The broad painting: rgb is the grass, alpha is how worn it is
// ---------------------------------------------------------------------------

const SIZE = 1024
const TILE = 256
const CELL = (GROUND_HALF * 2) / SIZE

/** Adjacent texels use the same lattice points. Compute them once per
 * layer, wrapping only the close-up tile. Keep the park's existing 32-bit
 * samples and the tile's full-precision samples. */
function noiseRows(size: number, seed: number, cells: number, coordinate: (i: number) => number, wrap = 0) {
  const Precision = wrap ? Float64Array : Float32Array
  const cell = new Uint16Array(size)
  const part = new Precision(size)
  for (let i = 0; i < size; i++) {
    const at = coordinate(i)
    cell[i] = Math.floor(at)
    part[i] = soft(0, 1, at - cell[i]!)
  }
  // All texels between two lattice rows share the same horizontal
  // interpolations. Keep their full precision only while painting.
  const rows = new Float64Array(size * cells)
  const points = new Precision(cells)
  for (let row = 0; row < cells; row++) {
    for (let x = 0; x < cells; x++) {
      points[x] = lattice(wrap ? x % wrap : x, wrap ? row % wrap : row, seed)
    }
    for (let i = 0; i < size; i++) {
      const at = cell[i]!
      rows[row * size + i] = points[at]! + (points[at + 1]! - points[at]!) * part[i]!
    }
  }
  return (i: number, j: number) => {
    const at = cell[j]! * size + i
    const top = rows[at]!
    return top + (rows[at + size]! - top) * part[j]!
  }
}

function blotches(metres: number, seed: number) {
  return noiseRows(SIZE, seed, Math.ceil((GROUND_HALF * 2) / metres) + 2, i => (i * CELL) / metres)
}

function tiled(wrap: number, seed: number) {
  return noiseRows(TILE, seed, wrap + 1, i => (i / TILE) * wrap, wrap)
}

class Painting {
  readonly wear = new Float32Array(SIZE * SIZE)
  readonly shade = new Float32Array(SIZE * SIZE)

  /** Visit the texels near a straight line, with each one's distance from it. */
  private near(a: Pt, b: Pt, reach: number, visit: (i: number, distance: number) => void): void {
    const cell = (m: number): number => Math.floor((m + GROUND_HALF) / CELL)
    const clamp = (n: number): number => Math.min(SIZE - 1, Math.max(0, n))
    const dx = b.x - a.x
    const dz = b.z - a.z
    const square = dx * dx + dz * dz || 1
    const reachSquared = reach * reach
    const x0 = clamp(cell(Math.min(a.x, b.x) - reach))
    const x1 = clamp(cell(Math.max(a.x, b.x) + reach))
    const z1 = clamp(cell(Math.max(a.z, b.z) + reach))
    for (let j = clamp(cell(Math.min(a.z, b.z) - reach)); j <= z1; j++) {
      const z = (j + 0.5) * CELL - GROUND_HALF
      for (let i = x0; i <= x1; i++) {
        const x = (i + 0.5) * CELL - GROUND_HALF
        const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / square))
        // Most of a diagonal line's bounding box lies outside its reach.
        const d2 = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2
        if (d2 < reachSquared) visit(j * SIZE + i, Math.sqrt(d2))
      }
    }
  }

  /** Bare earth out to `radius`, thinning to grass over `fade`. */
  worn(a: Pt, b: Pt, radius: number, fade: number, most = 1): void {
    this.near(a, b, radius + fade, (i, d) => {
      // Two fading edges add up where they cross, which rounds off every junction.
      this.wear[i] = 1 - (1 - this.wear[i]!) * (1 - most * soft(radius + fade, radius, d))
    })
  }

  /** The soft dark patch under something that stands on the ground. */
  grounded(a: Pt, b: Pt, radius: number, fade: number, depth: number): void {
    this.near(a, b, radius + fade, (i, d) => {
      this.shade[i] = Math.max(this.shade[i]!, depth * soft(radius + fade, radius * 0.6, d))
    })
  }
}

function paintPark(plan = fullFarm): Uint8Array {
  const { fenced: habitats, paths: pathPolylines } = plan
  const art = new Painting()
  const spot = (p: Pt, radius: number, fade: number, most = 1): void => art.worn(p, p, radius, fade, most)

  // Feet: the paths, then every gate, trough and door they lead to.
  for (const line of pathPolylines) {
    for (let i = 0; i < line.length - 1; i++) art.worn(line[i]!, line[i + 1]!, PATH_WIDTH / 2, 0.75)
  }
  art.worn(gateApproach, { x: gateApproach.x, z: GROUND_HALF + 2 }, PATH_WIDTH / 2, 0.75)
  for (const h of habitats) {
    art.worn(outwardGatePoint(h, 0.9), inwardGatePoint(h, 0.7), h.gateWidth * 0.42, 0.8)
    spot(inwardGatePoint(h, 1.1), h.gateWidth * 0.3, 1.1, 0.8)
    spot(h.troughPos, 0.75 * troughScale(h), 1.0, 0.9)
  }
  art.worn({ x: landmarks.barn.x - 1.4, z: landmarks.barn.z + 2.7 }, { x: landmarks.barn.x + 1.4, z: landmarks.barn.z + 2.7 }, 0.9, 1)
  spot(landmarks.valueBox, 0.4, 0.7, 0.8)

  // Weight: whatever stands on the ground darkens it, with or without sun shadows.
  const stands = (p: Pt, radius: number, fade: number, depth: number): void => art.grounded(p, p, radius, fade, depth)
  for (const t of treePositions) {
    stands(t, 1.1, 1.0, 0.2)
    stands(t, 0.35, 0.35, 0.3)
  }
  for (const h of habitats) {
    stands(h.troughPos, 0.6 * troughScale(h), 0.4, 0.22)
    const [x0, x1, z0, z1] = [h.center.x - h.halfW, h.center.x + h.halfW, h.center.z - h.halfD, h.center.z + h.halfD]
    for (const [a, b] of [
      [{ x: x0, z: z0 }, { x: x1, z: z0 }],
      [{ x: x1, z: z0 }, { x: x1, z: z1 }],
      [{ x: x1, z: z1 }, { x: x0, z: z1 }],
      [{ x: x0, z: z1 }, { x: x0, z: z0 }],
    ] as const) art.grounded(a, b, 0.1, 0.3, 0.16)
  }
  stands(landmarks.barn, 2.6, 1.0, 0.3)
  stands(landmarks.office, 1.5, 0.8, 0.3)
  if (plan.pond) stands(plan.pond.center, 2.9, 0.8, 0.12)

  const out = new Uint8Array(SIZE * SIZE * 4)
  const [light, mid, dark] = [G.light, P.meadow, G.dark].map((hex) => {
    const n = parseInt(hex.slice(1), 16)
    return [n >> 16, (n >> 8) & 255, n & 255]
  }) as [number[], number[], number[]]
  const [pools, patches, flecks, wandering] = [blotches(7.5, 1), blotches(2.6, 2), blotches(0.9, 3), blotches(1.3, 12)]
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      // Broad pools of sun-bleached and lush grass, broken up by smaller ones.
      const broad = pools(i, j) * 0.55 + patches(i, j) * 0.3 + flecks(i, j) * 0.15
      const t = (broad - 0.5) * 2 * G.contrast
      const to = t > 0 ? light : dark
      const k = Math.min(1, Math.abs(t))
      const at = j * SIZE + i
      const lit = 1 - art.shade[at]!
      for (let c = 0; c < 3; c++) out[at * 4 + c] = (mid[c]! + (to[c]! - mid[c]!) * k) * lit
      // Edges wander: the fading rim of a path bulges here and draws in there.
      const wear = art.wear[at]!
      const wander = wear > 0 && wear < 1 ? (wandering(i, j) - 0.5) * 0.7 * (1 - wear) : 0
      out[at * 4 + 3] = Math.min(1, Math.max(0, wear + wander)) * 255
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// The close-up tile: red is brush strokes, green is earth and pebbles, blue
// is the raggedness of the edge between them, alpha is overlapping leaves
// ---------------------------------------------------------------------------

/** Small pointed leaves laid over one another like feathers, each a little lighter at its lip. */
function paintLeaves(wrap: (n: number) => number): Float32Array {
  const leaves = new Float32Array(TILE * TILE).fill(0.4)
  const count = 520
  for (let k = 0; k < count; k++) {
    const x = lattice(k, 1, 11) * TILE
    const y = lattice(k, 2, 11) * TILE
    const turn = (lattice(k, 3, 11) - 0.5) * 2.2
    const long = 10 + lattice(k, 4, 11) * 6
    const tone = 0.36 + lattice(k, 5, 11) * 0.22
    const reach = Math.ceil(long)
    const c = Math.cos(turn), s = Math.sin(turn)
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const along = (dy * c - dx * s) / long
        const across = (dx * c + dy * s) / (long * 0.5)
        const out = Math.abs(across) + along * along
        if (out > 1) continue
        leaves[wrap(Math.round(y + dy)) * TILE + wrap(Math.round(x + dx))] =
          tone + 0.2 * soft(-0.4, 1, along) + (out > 0.72 ? 0.07 : 0) - (Math.abs(across) < 0.1 ? 0.06 : 0)
      }
    }
  }
  return leaves
}

function paintTile(): Uint8Array {
  const earthLight = tiled(8, 4), earthDark = tiled(40, 5)
  const broad = tiled(6, 8), middle = tiled(16, 9), detail = tiled(50, 10)
  const strokes = new Float32Array(TILE * TILE).fill(0.5)
  const earth = new Float32Array(TILE * TILE)
  const out = new Uint8Array(TILE * TILE * 4)
  const wrap = (n: number): number => ((n % TILE) + TILE) % TILE
  for (let i = 0; i < TILE * TILE; i++) {
    const x = i % TILE
    const y = Math.floor(i / TILE)
    earth[i] = 0.5 + (earthLight(x, y) - 0.5) * 0.12 + (earthDark(x, y) - 0.5) * 0.12
  }
  // Short leaning strokes, the older ones darker, as a brush would lay them.
  const count = 620
  for (let k = 0; k < count; k++) {
    const x = lattice(k, 1, 6) * TILE
    const y = lattice(k, 2, 6) * TILE
    const length = 9 + lattice(k, 3, 6) * 13
    const lean = (lattice(k, 4, 6) - 0.5) * 1.3
    const tone = 0.5 + (k / count - 0.45) * 0.42
    for (let s = 0; s < length; s++) {
      const t = s / length
      const wide = 1.9 * (1 - t * 0.8)
      const cx = x + lean * s * t
      for (let w = -2; w <= 2; w++) {
        const cover = Math.max(0, Math.min(1, wide - Math.abs(w)))
        const at = wrap(Math.round(y - s)) * TILE + wrap(Math.round(cx + w))
        strokes[at] = strokes[at]! + (tone - strokes[at]!) * cover * 0.8
      }
    }
  }
  // Pebbles pressed in flat: a pale top, a dark lower lip.
  for (let k = 0; k < 46; k++) {
    const x = lattice(k, 1, 7) * TILE
    const y = lattice(k, 2, 7) * TILE
    const rx = 1.8 + lattice(k, 3, 7) ** 2 * 4.2
    const ry = rx * (0.62 + lattice(k, 4, 7) * 0.2)
    const tone = 0.52 + lattice(k, 5, 7) * 0.16
    for (let dy = -8; dy <= 8; dy++) {
      for (let dx = -8; dx <= 8; dx++) {
        const r = Math.hypot(dx / rx, dy / ry)
        const lip = Math.hypot(dx / (rx + 1.2), (dy - 1.3) / (ry + 1.2))
        const at = wrap(Math.round(y + dy)) * TILE + wrap(Math.round(x + dx))
        if (r < 1) earth[at] = tone + 0.08 * -(dy / ry)
        else if (lip < 1) earth[at] = earth[at]! - 0.09
      }
    }
  }
  const leaves = paintLeaves(wrap)
  for (let i = 0; i < TILE * TILE; i++) {
    const x = i % TILE
    const y = Math.floor(i / TILE)
    const edge = broad(x, y) * 0.45 + middle(x, y) * 0.35 + detail(x, y) * 0.2
    out[i * 4] = strokes[i]! * 255
    out[i * 4 + 1] = earth[i]! * 255
    out[i * 4 + 2] = edge * 255
    out[i * 4 + 3] = leaves[i]! * 255
  }
  return out
}

// ---------------------------------------------------------------------------
// The material
// ---------------------------------------------------------------------------

/** Only the small, layout-independent tile keeps its pixels between visits. */
let tile: Uint8Array | null = null

function texture(data: Uint8Array, size: number, repeat: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(data, size, size)
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

let close: THREE.DataTexture | null = null
/** The close-up tile, shared by the ground and everything leafy. */
function closeTile(): THREE.DataTexture {
  return close ??= texture((tile ??= paintTile()), TILE, true)
}

let foliage: THREE.MeshLambertMaterial | null = null
/**
 * For trees, bushes and hedges: their baked colours with leaves painted over
 * them by position, so a smooth crown still looks leafy close to.
 */
export function foliageMaterial(): THREE.MeshLambertMaterial {
  if (foliage) return foliage
  const own = new THREE.MeshLambertMaterial({ vertexColors: true })
  own.onBeforeCompile = (shader) => {
    shader.uniforms.tile = { value: closeTile() }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeafAt, vLeafFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeafAt = position; vLeafFace = normal;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeafAt, vLeafFace;\nuniform sampler2D tile;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 face = pow(abs(normalize(vLeafFace)), vec3(3.));
        vec3 at = vLeafAt / ${G.leafTileM.toFixed(2)};
        float leaf = dot(vec3(texture2D(tile, at.zy).a, texture2D(tile, at.xz).a, texture2D(tile, at.xy).a), face / (face.x + face.y + face.z));
        diffuseColor.rgb *= 1. + (leaf - .49) * ${G.leafStrength.toFixed(2)};`)
  }
  foliage = own
  return own
}

let grass: THREE.MeshLambertMaterial | null = null
const breeze = { value: 0 }
/** Let the grass lean for this moment of the breeze, in radians of its sway. */
export function blowGrass(phase: number): void {
  breeze.value = phase
}

/** Baked colours that bend in the breeze, more towards the tip, in slow waves across the meadow. */
export function grassMaterial(): THREE.MeshLambertMaterial {
  if (grass) return grass
  const own = new THREE.MeshLambertMaterial({ vertexColors: true })
  own.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = breeze
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float breeze;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 rooted = instanceMatrix[3].xz;
          transformed.x += position.y * position.y * ${G.grassBendPerM.toFixed(2)} * sin(breeze - rooted.x * .55 - rooted.y * .35);
        #endif`)
  }
  grass = own
  return own
}

const paints = new Map<typeof fullFarm, THREE.MeshLambertMaterial>()

// The palette's hooks live for the entire page. A fresh hook per visit
// would hold every old ground texture and all its pixels after disposal.
onMaterialsDisposed(() => {
  for (const material of paints.values()) material.dispose()
  paints.clear()
  grass?.dispose()
  grass = null
  foliage?.dispose()
  foliage = null
  close?.dispose()
  close = null
})

/**
 * One material for the ground and the paths on it. It reads both paintings by
 * world position, so a path and the worn grass beside it meet without a seam.
 */
export function groundMaterial(plan = fullFarm): THREE.MeshLambertMaterial {
  const material = paints.get(plan)
  if (material) return material
  const painting = texture(paintPark(plan), SIZE, false)
  painting.colorSpace = THREE.SRGBColorSpace
  const own = new THREE.MeshLambertMaterial()
  const uniforms = {
    park: { value: painting },
    tile: { value: closeTile() },
    earth: { value: new THREE.Color(G.earth) },
    meadow: { value: new THREE.Color(P.meadow) },
  }
  own.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFloor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = (modelMatrix * vec4(position, 1.)).xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vFloor;
        uniform sampler2D park, tile;
        uniform vec3 earth, meadow;`)
      .replace('#include <map_fragment>', `
        vec4 broad = texture2D(park, vFloor / ${(GROUND_HALF * 2).toFixed(1)} + .5);
        vec3 near = texture2D(tile, vFloor / ${G.tileM.toFixed(2)}).rgb;
        float ragged = near.b * .5 + texture2D(tile, vFloor.yx / ${(G.tileM * 3.7).toFixed(2)}).b * .5;
        float worn = smoothstep(.40, .56, broad.a + (ragged - .5) * .9);
        // Earth has no colour of its own in the painting, only its light and shade.
        float lit = clamp(dot(broad.rgb, vec3(.3, .6, .1)) / dot(meadow, vec3(.3, .6, .1)), .55, 1.25);
        vec3 grass = broad.rgb * (.55 + near.r * .9);
        vec3 soil = earth * mix(1., lit, .6) * (.4 + near.g * 1.2);
        // A rim of shorter, darker turf where the two meet.
        grass *= 1. - .18 * smoothstep(.12, .42, broad.a + (ragged - .5) * .9);
        diffuseColor.rgb = mix(grass, soil, worn);`)
  }
  // The scene frees materials, not a texture handed to a shader.
  const release = () => {
    own.removeEventListener('dispose', release)
    paints.delete(plan)
    painting.dispose()
  }
  own.addEventListener('dispose', release)
  paints.set(plan, own)
  return own
}
