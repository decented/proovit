/**
 * Piece art — what the child actually handles, drawn as the real thing.
 *
 * One module for BOTH stages: the packing stage (`stageRenderer`) and the egg
 * tray (`gridStage`) build their pieces here, so a carrot is the same carrot
 * wherever it turns up. The grid passes its own uniform scale.
 *
 * Rules every piece obeys:
 *   - ONE `THREE.Mesh` (a vessel of water has its surface as one child). The
 *     models are made in `art/rooms.py` and share the sculpts' one material, so
 *     a piece is a single draw call.
 *   - One geometry per kind (and scale), shared by every piece of that kind.
 *     Identical pieces are identical: same shape, size, colour and resting
 *     orientation. No per-piece variation (a binding learning rule).
 *   - Every colour comes from `feel.palette`. No textures, no outlines.
 *   - The geometry is centred on its own bounding box, so the mesh origin sits
 *     inside the piece (the visibility tests aim a ray at it) and the stage can
 *     rest it on a surface by its half height.
 *   - A piece at scale 1 fits the layout pitch (about 0.36 x 0.40) and stays low
 *     enough that it never hides a neighbour from the playing camera.
 *   - `token` is the deliberately plain counter and is NOT dressed up.
 */

import * as THREE from 'three'
import { mat, onMaterialsDisposed, P, shade } from '../palette'
import { sculptGeometry, sculptMaterial, type SculptData } from '../sculpt'
import carrot from '../sculpt/data/carrot.json'
import dipper from '../sculpt/data/dipper.json'
import dipperWater from '../sculpt/data/dipperWater.json'
import feedScoop from '../sculpt/data/feedScoop.json'
import grainHeap from '../sculpt/data/grainHeap.json'
import jug from '../sculpt/data/jug.json'
import jugWater from '../sculpt/data/jugWater.json'
import strawBale from '../sculpt/data/strawBale.json'

/** Half-size the stage draws a piece at. The packing stage lays pieces out for this. */
export const UNIT_R = 0.11

/** The turn baked into the carrot's geometry; the handling layer needs it to find the greens. */
export const CARROT_YAW = -0.5

/** Every kind this module dresses. Anything else gets today's default blob. */
export const PIECE_KINDS = [
  'carrot-piece',
  'scoop',
  'grain-handful',
  'water-scoop',
  'jug',
  'straw-bundle',
  'bedding-bale',
  'egg',
  'token',
] as const

const ALIASES: Record<string, string> = { bale: 'bedding-bale', 'straw-bundle': 'bedding-bale' }

export interface PieceOptions {
  /** Uniform scale baked into the geometry (the grid draws pieces larger). */
  scale?: number
  /** Egg only: leave the egg unstretched and let the caller stretch the mesh. */
  eggAspectOnMesh?: boolean
}

/** The sculpted kinds: the model, and the fixed turn every piece of the kind rests at. */
const ART: Record<string, { data: unknown; yaw: number; water?: unknown }> = {
  'carrot-piece': { data: carrot, yaw: CARROT_YAW },
  scoop: { data: feedScoop, yaw: 0.2 },
  'grain-handful': { data: grainHeap, yaw: 0 },
  'water-scoop': { data: dipper, yaw: -0.3, water: dipperWater },
  jug: { data: jug, yaw: 0.25, water: jugWater },
  'bedding-bale': { data: strawBale, yaw: 0.12 },
}

const cache = new Map<string, THREE.BufferGeometry>()
onMaterialsDisposed(() => {
  for (const g of cache.values()) g.dispose()
  cache.clear()
})

/** One geometry per key, measured once, shared by every piece that asks. */
function shared(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = cache.get(key)
  if (!g) {
    g = make()
    g.computeBoundingBox()
    g.computeBoundingSphere()
    cache.set(key, g)
  }
  return g
}

/** True when this module has dedicated art for the kind (the grid keeps its own fallback). */
export function isPieceKind(kind: string | undefined): boolean {
  return kind !== undefined && ((PIECE_KINDS as readonly string[]).includes(kind) || kind in ALIASES)
}

/**
 * Build a piece. Sculpted kinds come back as one vertex-coloured mesh; `egg`,
 * `token` and the default blob are made here (tests pin their shapes) and
 * share their geometry in the same way.
 */
export function buildPieceMesh(kind: string, options: PieceOptions = {}): THREE.Mesh {
  const k = ALIASES[kind] ?? kind
  const scale = options.scale ?? 1
  const art = ART[k]
  if (!art) return new THREE.Mesh(plainGeometry(k, scale, options.eggAspectOnMesh === true), plainMaterial(k))
  const geometry = sculptedGeometry(k, scale)
  const mesh = new THREE.Mesh(geometry, sculptMaterial())
  if (art.water) {
    // The water's surface is the piece's one child, so it can slosh on its own.
    // Level at rest, with the rim all round it.
    const surface = new THREE.Mesh(waterGeometry(k, scale), sculptMaterial())
    surface.name = WATER_CHILD
    surface.position.fromArray(geometry.userData.waterAt as number[])
    mesh.add(surface)
  }
  return mesh
}

/** The name of the water-surface child on a vessel piece (dipper, jug). */
export const WATER_CHILD = 'water'

/** The palette colours the pieces are painted with. */
const PAINTS = [
  P.carrot, P.carrotLeaf, P.grain, P.straw, P.twine, P.scoopMetal, P.feedPellet, P.enamel, P.water, P.waterLight,
].map((hex) => new THREE.Color(hex))
/** A step of a model file's colours at their coarsest (7 bits), as a share of full brightness. */
const COLOUR_STEP = 1 / 127

/** Within one step of each other, compared as the files store them: in sRGB. */
function isNear(a: THREE.Color, b: THREE.Color): boolean {
  const [p, q] = [a, b].map((c) => c.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace)) as [THREE.RGB, THREE.RGB]
  return Math.max(Math.abs(p.r - q.r), Math.abs(p.g - q.g), Math.abs(p.b - q.b)) < COLOUR_STEP
}

/**
 * Model files store colour coarsely, which leaves a palette colour a hair off.
 * Put those back exactly, so a piece wears the same orange as the rest of the farm.
 */
function truePaint(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const colour = g.getAttribute('color')
  const c = new THREE.Color()
  for (let i = 0; i < colour.count; i++) {
    c.setRGB(colour.getX(i), colour.getY(i), colour.getZ(i))
    const paint = PAINTS.find((p) => isNear(p, c))
    if (paint) colour.setXYZ(i, paint.r, paint.g, paint.b)
  }
  return g
}

/** The model at its resting turn, centred on its own box and baked to size. */
function sculptedGeometry(kind: string, scale: number): THREE.BufferGeometry {
  const { data, yaw } = ART[kind]!
  // Keyed on the model's own geometry too: light and full detail are two of them.
  const from = sculptGeometry(data as SculptData)
  return shared(`${kind}@${scale}#${from.uuid}`, () => {
    const g = truePaint(from.clone()).rotateY(yaw)
    g.computeBoundingBox()
    const middle = g.boundingBox!.getCenter(new THREE.Vector3())
    g.translate(-middle.x, -middle.y, -middle.z).scale(scale, scale, scale)
    const water = (data as SculptData).extra.waterAt as number[] | undefined
    if (water) {
      g.userData.waterAt = new THREE.Vector3(...water).applyAxisAngle(UP, yaw).sub(middle).multiplyScalar(scale).toArray()
    }
    return g
  })
}

/** The water's surface, turned with its vessel and centred on itself so it tilts about its own middle. */
function waterGeometry(kind: string, scale: number): THREE.BufferGeometry {
  const { water, yaw } = ART[kind]!
  const from = sculptGeometry(water as SculptData)
  return shared(`${kind}-water@${scale}#${from.uuid}`, () => truePaint(from.clone()).rotateY(yaw).scale(scale, scale, scale))
}

const UP = new THREE.Vector3(0, 1, 0)

/** The egg's own colour comes from its material; its vertex colours only shade it. */
let eggMaterial: THREE.MeshLambertMaterial | null = null
onMaterialsDisposed(() => {
  eggMaterial?.dispose()
  eggMaterial = null
})

function plainMaterial(kind: string): THREE.Material {
  switch (kind) {
    case 'egg':
      eggMaterial ??= new THREE.MeshLambertMaterial({ color: new THREE.Color(P.chickenWhite), vertexColors: true })
      return eggMaterial
    case 'token':
      return mat(P.uiInk)
    default:
      return mat(shade(P.straw, 0.77))
  }
}

function plainGeometry(kind: string, s: number, eggAspectOnMesh: boolean): THREE.BufferGeometry {
  return shared(`${kind}@${s}${eggAspectOnMesh ? 'm' : ''}`, () => {
    if (kind === 'egg') return eggGeometry(UNIT_R * 0.92 * s, eggAspectOnMesh ? 1 : 1.16)
    if (kind === 'token') return new THREE.CylinderGeometry(UNIT_R * s, UNIT_R * s, UNIT_R * 0.56 * s, 16)
    // The default blob: a rounded scoopful, flatter than a ball.
    const g = new THREE.SphereGeometry(UNIT_R * s, 10, 8)
    g.scale(1.05, 0.7, 1.05)
    return g
  })
}

/**
 * The egg of the nest box (`egg` in `art/buildings.py`): a ball drawn in toward
 * its top, warm underneath and pale where the light lands. It is made here, not
 * in Blender, because a ball pulled into shape is all that it is.
 */
function eggGeometry(r: number, tall: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 18, 13)
  const pos = g.getAttribute('position') as THREE.BufferAttribute
  const tint = new Float32Array(pos.count * 3)
  const base = new THREE.Color(P.chickenWhite)
  const warm = new THREE.Color(P.chickenWhite).lerp(new THREE.Color(P.path), 0.55)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const up = pos.getY(i) / r
    const draw = 1 - EGG_DRAW * up
    pos.setXYZ(i, pos.getX(i) * draw, pos.getY(i) * tall, pos.getZ(i) * draw)
    const low = THREE.MathUtils.smoothstep(-up, -0.15, 0.95)
    c.copy(base).lerp(warm, low)
    tint.set([c.r / base.r, c.g / base.g, c.b / base.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(tint, 3))
  g.computeVertexNormals()
  smoothSeam(g, 18, 13)
  return g
}
/** How much narrower an egg is at its top, and wider at its foot, than a ball. */
const EGG_DRAW = 0.13

/** A sphere's first and last columns are the same line: give both one normal, or it shows as a crease. */
function smoothSeam(g: THREE.BufferGeometry, across: number, down: number): void {
  const n = g.getAttribute('normal') as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const w = new THREE.Vector3()
  for (let row = 0; row <= down; row++) {
    const a = row * (across + 1)
    const b = a + across
    v.fromBufferAttribute(n, a).add(w.fromBufferAttribute(n, b)).normalize()
    if (row === 0 || row === down) for (let i = a; i <= b; i++) n.setXYZ(i, 0, row === 0 ? 1 : -1, 0)
    else for (const i of [a, b]) n.setXYZ(i, v.x, v.y, v.z)
  }
}
