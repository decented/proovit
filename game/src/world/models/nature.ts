/**
 * The land itself: painted ground, paths, trees and grass. The models are made
 * in `art/landscape.py`; the ground is painted here, because where it is worn
 * depends on the layout.
 */

import * as THREE from 'three'
import type { Rng } from '@core/types'
import { createRng } from '@core/rng'
import { feel } from '@tuning/index'
import {
  decorationSlots,
  fullFarm,
  FEET_Y,
  GROUND_HALF,
  insideHabitat,
  landmarks,
  outwardGatePoint,
  PATH_WIDTH,
  pathObstacles,
  treePositions,
  type Pt,
} from '../layout'
import { mergeSculpts, sculptInstances, sculptMesh, type SculptData } from '../sculpt'
import bluebells from '../sculpt/data/bluebells.json'
import bush from '../sculpt/data/bush.json'
import buttercups from '../sculpt/data/buttercups.json'
import clouds from '../sculpt/data/clouds.json'
import clover from '../sculpt/data/clover.json'
import countryside from '../sculpt/data/countryside.json'
import daisies from '../sculpt/data/daisies.json'
import grassTuft from '../sculpt/data/grassTuft.json'
import mudPatch from '../sculpt/data/mudPatch.json'
import mushrooms from '../sculpt/data/mushrooms.json'
import stones from '../sculpt/data/stones.json'
import treeBirch from '../sculpt/data/treeBirch.json'
import treeBlossom from '../sculpt/data/treeBlossom.json'
import treeOak from '../sculpt/data/treeOak.json'
import treePine from '../sculpt/data/treePine.json'
import { foliageMaterial, grassMaterial, groundMaterial } from './groundPaint'
import { grp, matrixAt } from './parts'

const model = (data: unknown): SculptData => data as SculptData

// ---------------------------------------------------------------------------
// Ground and paths
// ---------------------------------------------------------------------------

/** The park's floor: flat, because everyone walks at y = 0. The paint gives it life. */
export function buildGround(half: number, plan = fullFarm): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(half * 2, half * 2)
  geo.rotateX(-Math.PI / 2)
  const mesh = new THREE.Mesh(geo, groundMaterial(plan))
  mesh.receiveShadow = true
  mesh.name = 'ground'
  return mesh
}

/**
 * Trodden earth along a polyline, one flat strip for each leg. The soft uneven
 * edge is painted on the ground beneath; this is the part feet can rely on.
 */
export function buildPath(polyline: readonly Pt[], width = PATH_WIDTH): THREE.Mesh {
  return pathMesh([polyline], width)
}

/** Every path in the park as one mesh. */
export function buildPaths(polylines: readonly (readonly Pt[])[], plan = fullFarm): THREE.Mesh {
  return pathMesh(polylines, PATH_WIDTH, plan)
}

function pathMesh(polylines: readonly (readonly Pt[])[], width: number, plan = fullFarm): THREE.Mesh {
  const corners: number[] = []
  const index: number[] = []
  for (const line of polylines) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const b = line[i + 1]!
      const length = Math.hypot(b.x - a.x, b.z - a.z)
      // A snapped bend may coincide with a junction or the gate itself.
      if (length < 1e-6) continue
      const along = { x: (b.x - a.x) / length, z: (b.z - a.z) / length }
      const half = width / 2
      // Legs overrun their joints a little, so a bend has no notch in it.
      const over = width * 0.2
      const at = corners.length / 3
      for (const [end, s, t] of [[a, -1, -1], [a, -1, 1], [b, 1, -1], [b, 1, 1]] as const) {
        corners.push(
          end.x + along.x * over * s - along.z * half * t,
          FEET_Y,
          end.z + along.z * over * s + along.x * half * t,
        )
      }
      index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2)
    }
  }
  const geo = new THREE.BufferGeometry()
  const up = corners.map((_, i) => (i % 3 === 1 ? 1 : 0))
  geo.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3))
  geo.setIndex(index)
  const mesh = new THREE.Mesh(geo, groundMaterial(plan))
  mesh.receiveShadow = true
  mesh.name = 'path'
  return mesh
}

// ---------------------------------------------------------------------------
// Trees
// ---------------------------------------------------------------------------

const trees = [treeOak, treeBlossom, treePine, treeBirch]

export function buildTree(variant: number): THREE.Group {
  return grp(0, 0, 0, leafy(trees[variant % trees.length]))
}

/** A still model with leaves painted over it. */
function leafy(data: unknown): THREE.Mesh {
  const mesh = sculptMesh(model(data))
  mesh.material = foliageMaterial()
  return mesh
}

const plants = { bluebells, bush, buttercups, clover, daisies, mushrooms, stones }
export type Plant = keyof typeof plants

export function buildPlant(kind: Plant): THREE.Mesh {
  return sculptMesh(model(plants[kind]))
}

/** A patch of churned mud about a metre across, lying on the ground. */
export function buildMudPatch(): THREE.Mesh {
  const mesh = sculptMesh(model(mudPatch))
  mesh.castShadow = false
  mesh.name = 'mud'
  return mesh
}

/** The park's hedge and the fields and hills beyond it. */
export function buildCountryside(): THREE.Mesh {
  const mesh = leafy(countryside)
  mesh.castShadow = mesh.receiveShadow = false
  return mesh
}

// ---------------------------------------------------------------------------
// Sky
// ---------------------------------------------------------------------------

/** How high each band of the sky stands, in degrees, and how far it has turned from haze to blue. */
const skyBands = [[-12, 0], [0, 0], [2, 0.16], [5, 0.42], [9, 0.68], [16, 0.88], [35, 1], [90, 1]] as const
const SKY_RADIUS = 160
const SKY_SIDES = 24

export interface Sky {
  root: THREE.Group
  /** Haze at the horizon, blue overhead, and the light on the clouds. */
  setColours(haze: THREE.Color, top: THREE.Color, cloud: THREE.Color): void
  /** Turn the clouds round the horizon, in radians. */
  drift(angle: number): void
}

/** A soft dome of sky with a ring of clouds low over the hills. */
export function buildSky(): Sky {
  const at: number[] = []
  const index: number[] = []
  skyBands.forEach(([degrees], band) => {
    const up = (degrees * Math.PI) / 180
    for (let i = 0; i < SKY_SIDES; i++) {
      const turn = (i / SKY_SIDES) * Math.PI * 2
      at.push(Math.cos(turn) * Math.cos(up) * SKY_RADIUS, Math.sin(up) * SKY_RADIUS, Math.sin(turn) * Math.cos(up) * SKY_RADIUS)
      if (!band) continue
      const here = band * SKY_SIDES + i
      const next = band * SKY_SIDES + ((i + 1) % SKY_SIDES)
      index.push(here - SKY_SIDES, next - SKY_SIDES, here, next - SKY_SIDES, next, here)
    }
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  const colours = new THREE.Float32BufferAttribute(new Float32Array(at.length), 3)
  geo.setAttribute('color', colours)
  geo.setIndex(index)
  const dome = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, side: THREE.DoubleSide }),
  )
  dome.name = 'sky'
  dome.renderOrder = -2
  const puffs = buildClouds()
  const puffMaterial = puffs.material as THREE.MeshBasicMaterial
  const root = grp(0, 0, 0, dome, puffs)
  const c = new THREE.Color()
  return {
    root,
    setColours(haze, top, cloud) {
      skyBands.forEach(([, blue], band) => {
        c.copy(haze).lerp(top, blue)
        for (let i = 0; i < SKY_SIDES; i++) colours.setXYZ(band * SKY_SIDES + i, c.r, c.g, c.b)
      })
      colours.needsUpdate = true
      puffMaterial.color.copy(cloud)
    },
    drift(angle) {
      puffs.rotation.y = angle
    },
  }
}


function buildClouds(): THREE.Mesh {
  const mesh = sculptMesh(model(clouds))
  // Too far off for the haze or the farm's sun: their light is painted on.
  mesh.material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })
  mesh.castShadow = mesh.receiveShadow = false
  return mesh
}

// ---------------------------------------------------------------------------
// Grass tufts — one InstancedMesh, count per quality tier
// ---------------------------------------------------------------------------

interface Tuft { x: number; z: number; turn: number; size: number; tone: number }

/**
 * Sow `count` tufts across the park. Only those the camera can see and that
 * are near enough to make out are drawn, so the meadow round the keeper can be
 * thick without the far side of the farm costing anything.
 */
export function buildGrassTufts(
  count: number,
  half: number,
  rng: Rng,
  avoid: readonly { x: number; z: number; r: number }[],
): THREE.InstancedMesh {
  const tufts: Tuft[] = []
  let guard = 0
  scatter: while (tufts.length < count && guard < count * 10) {
    guard++
    const x = (rng.next() * 2 - 1) * (half - 2)
    const z = (rng.next() * 2 - 1) * (half - 2)
    // Thousands of tufts test the same paths and solid objects. Only
    // the comparison matters, so keep the radii and distances squared.
    for (const area of avoid) {
      const dx = x - area.x, dz = z - area.z, radius = area.r + 0.4
      if (dx * dx + dz * dz < radius * radius) continue scatter
    }
    // Blades are drawn from the front only, so a tuft turns a little, not right round.
    const turn = (rng.next() - 0.5) * 0.9
    tufts.push({ x, z, turn, size: 0.7 + rng.next() * 0.7, tone: 0.9 + ((tufts.length * 0.618) % 1) * 0.2 })
  }
  const inst = sculptInstances(model(grassTuft), Math.max(1, tufts.length))
  inst.name = 'grass'
  inst.material = grassMaterial()
  inst.frustumCulled = false // it culls itself, tuft by tuft
  sowInView(inst, tufts)
  return inst
}

/** Refill the instances with the tufts in view whenever the camera has moved. */
function sowInView(inst: THREE.InstancedMesh, tufts: readonly Tuft[]): void {
  const seenFrom = new THREE.Matrix4()
  const now = new THREE.Matrix4()
  const view = new THREE.Frustum()
  const about = new THREE.Sphere(new THREE.Vector3(), 0.6)
  const at = new THREE.Matrix4()
  const size = new THREE.Vector3()
  const tone = new THREE.Color()
  const sow = (from: THREE.Vector3 | null): void => {
    // From higher up the eye takes in more ground.
    const far = from ? feel.lighting.ground.grassReachM + from.y : Infinity
    let n = 0
    for (const t of tufts) {
      let near = 1
      if (from) {
        about.center.set(t.x, 0.15, t.z)
        near = Math.min(1, (far - about.center.distanceTo(from)) / 5)
        if (near <= 0 || !view.intersectsSphere(about)) continue
      }
      // The furthest tufts shrink into the turf instead of popping out of it.
      at.makeRotationY(t.turn).scale(size.setScalar(t.size * near)).setPosition(t.x, 0, t.z)
      inst.setMatrixAt(n, at)
      inst.setColorAt(n, tone.setScalar(t.tone))
      n++
    }
    inst.count = n
    inst.instanceMatrix.needsUpdate = true
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }
  sow(null)
  inst.userData.look = (camera: THREE.Camera): void => {
    now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (now.equals(seenFrom)) return
    seenFrom.copy(now)
    view.setFromProjectionMatrix(now)
    sow(camera.position)
  }
}

/** Draw only the grass this camera can see. Call before each frame. */
export function lookAtGrass(grass: THREE.InstancedMesh, camera: THREE.Camera): void {
  ;(grass.userData.look as (camera: THREE.Camera) => void)(camera)
}

// ---------------------------------------------------------------------------
// Wild flowers, bushes and stones
// ---------------------------------------------------------------------------

/** Solid things stand only where the keeper cannot walk: half in the hedge or tucked against what is already there. */
const HEDGE = GROUND_HALF + 0.05
/** Flowers stop a little short of it. */
const VERGE = GROUND_HALF - 0.7

interface Spot { kind: Plant; x: number; z: number; turn: number; size: number }

function growMeadow(plan = fullFarm): Spot[] {
  const { paths: pathPolylines, fenced: habitats } = plan
  /** Clear of every path, pen, building, sign, seat and place to set something down. */
  function open(x: number, z: number, margin: number): boolean {
    if (Math.max(Math.abs(x), Math.abs(z)) > VERGE) return false
    if ([...plan.byId.values()].some((h) => insideHabitat(h, { x, z }, -margin - 0.35))) return false
    return clearings.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + margin)
  }

  const clearings = [
    ...pathObstacles(.8, PATH_WIDTH / 2, plan.paths),
    ...habitats.map((h) => ({ ...outwardGatePoint(h, 0.6), r: 1.5 })),
    { ...landmarks.barn, r: 4 },
    { ...landmarks.office, r: 3.4 },
    { x: landmarks.office.x - 3, z: landmarks.office.z, r: 1.8 },
    { ...landmarks.valueBox, r: 1.1 },
    { ...landmarks.gate, r: 2.6 },
    { ...landmarks.guideHome, r: 0.9 },
    { ...landmarks.guideSpawn, r: 0.9 },
    ...(plan.pond ? [{ ...plan.pond.center, r: landmarks.expansionPlotRadius }] : []),
    ...Object.values(decorationSlots).map((p) => ({ ...p, r: 1.1 })),
  ]


  const rng = createRng('meadow', 'flowers')
  const spots: Spot[] = []
  const between = (a: number, b: number): number => a + (b - a) * rng.next()
  const put = (kind: Plant, x: number, z: number, size = between(0.85, 1.25)): void => {
    spots.push({ kind, x, z, size, turn: between(-0.5, 0.5) })
  }

  // Flowers grow in drifts of one kind, thick in the middle and straying at the edge.
  const drifts = ['daisies', 'buttercups', 'clover', 'daisies', 'buttercups', 'daisies'] as const
  for (let i = 0; i < feel.quality.flowerDrifts; i++) {
    const kind = drifts[i % drifts.length]!
    const [x, z] = [between(-VERGE, VERGE), between(-VERGE, 27)]
    const many = 2 + Math.floor(rng.next() * 4)
    for (let k = 0; k < many; k++) {
      const [dx, dz] = [(rng.next() + rng.next() - 1) * 2.4, (rng.next() + rng.next() - 1) * 1.8]
      if (open(x + dx, z + dz, 0.45)) put(kind, x + dx, z + dz)
    }
  }
  // A few beside the paths, where the keeper will pass them every day.
  for (const line of pathPolylines) {
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i]!, line[i + 1]!]
      const length = Math.hypot(b.x - a.x, b.z - a.z)
      for (let along = 1.2; along < length - 0.8; along += between(1.6, 3.4)) {
        const side = (rng.next() < 0.5 ? -1 : 1) * between(1.4, 2.0)
        const x = a.x + ((b.x - a.x) * along - (b.z - a.z) * side) / length
        const z = a.z + ((b.z - a.z) * along + (b.x - a.x) * side) / length
        const kind = drifts[Math.floor(rng.next() * drifts.length)]!
        if (open(x, z, 0.3)) put(kind, x, z, between(0.8, 1.1))
      }
    }
  }
  // Each tree has its own company in the shade at its foot.
  treePositions.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const turn = k * 1.9 + i
      const away = between(0.8, 1.5)
      const [x, z] = [t.x + Math.cos(turn) * away, t.z + Math.sin(turn) * away * 0.8]
      if (open(x, z, 0.2)) put('bluebells', x, z)
    }
    const side = i % 2 ? 0.46 : -0.46
    if (i % 3 !== 1) put('mushrooms', t.x + side, t.z + 0.34, between(0.95, 1.25))
    if (i % 3 !== 0) put('stones', t.x - side, t.z - 0.22, between(0.7, 0.9))
  })
  // Bushes and boulders along the foot of the hedge, where nobody can walk into them.
  for (let i = 0; i < 21; i++) {
    const along = between(-29, 29)
    const side = i % 3
    const [x, z] = side === 0 ? [along, -HEDGE] : [side === 1 ? -HEDGE : HEDGE, along]
    put(i % 4 === 3 ? 'stones' : 'bush', x, z, between(0.9, 1.5))
  }
  // And two either side of the barn, against its walls.
  for (const s of [-1, 1]) put('bush', landmarks.barn.x + s * 3.0, landmarks.barn.z + 1.2, 0.95)
  return spots
}

/**
 * Everything small that grows or lies about, as one mesh. `share` keeps that
 * much of it, thinned evenly.
 */
export function buildMeadowLife(share: number, plan = fullFarm): THREE.Mesh {
  let keep = 0
  const spots = growMeadow(plan).filter(() => {
    keep += share
    if (keep < 1) return false
    keep -= 1
    return true
  })
  const mesh = mergeSculpts(spots.map((s) => ({ data: model(plants[s.kind]), at: matrixAt(s.x, 0, s.z, s.turn, s.size) })))
  mesh.castShadow = false
  mesh.name = 'meadow'
  return mesh
}
