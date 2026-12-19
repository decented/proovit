/**
 * Primitive-composition helpers for the procedural low-poly models.
 * Flat-shaded primitives, shared geometries where the same shape repeats.
 */

import * as THREE from 'three'
import { mat, vertexMat, P } from '../palette'

const geoCache = new Map<string, THREE.BufferGeometry>()

function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key)
  if (!g) {
    g = make()
    geoCache.set(key, g)
  }
  return g
}

export function box(
  w: number,
  h: number,
  d: number,
  hex: string,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), mat(hex))
  m.position.set(x, y, z)
  return m
}

export function cyl(
  rTop: number,
  rBottom: number,
  h: number,
  seg: number,
  hex: string,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(
    cached(`c${rTop},${rBottom},${h},${seg}`, () => new THREE.CylinderGeometry(rTop, rBottom, h, seg)),
    mat(hex),
  )
  m.position.set(x, y, z)
  return m
}

export function cone(r: number, h: number, seg: number, hex: string, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(cached(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg)), mat(hex))
  m.position.set(x, y, z)
  return m
}

export function sphere(r: number, hex: string, x = 0, y = 0, z = 0, detail = 1): THREE.Mesh {
  const m = new THREE.Mesh(cached(`s${r},${detail}`, () => new THREE.IcosahedronGeometry(r, detail)), mat(hex))
  m.position.set(x, y, z)
  return m
}

export function grp(x = 0, y = 0, z = 0, ...children: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  if (children.length) g.add(...children)
  return g
}

/**
 * Merge many transformed copies of simple geometry into one mesh (fence
 * pickets, rails, posts — keeps draw calls low without an addon import).
 */
export function mergedMesh(
  hex: string,
  parts: readonly { geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }[],
): THREE.Mesh {
  const geometries: THREE.BufferGeometry[] = []
  for (const p of parts) {
    const g = p.geo.clone()
    g.applyMatrix4(p.matrix)
    geometries.push(g)
  }
  const merged = mergeGeometries(geometries)
  for (const g of geometries) g.dispose()
  return new THREE.Mesh(merged, mat(hex))
}

/** Minimal position+normal+index merge (all inputs are primitive geometries). */
function mergeGeometries(geos: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertCount = 0
  let indexCount = 0
  for (const g of geos) {
    const pos = g.getAttribute('position')
    vertCount += pos.count
    indexCount += g.index ? g.index.count : pos.count
  }
  const positions = new Float32Array(vertCount * 3)
  const normals = new Float32Array(vertCount * 3)
  const indices = new Uint32Array(indexCount)
  let vOff = 0
  let iOff = 0
  for (const g of geos) {
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    const nor = g.getAttribute('normal') as THREE.BufferAttribute
    positions.set(pos.array as Float32Array, vOff * 3)
    normals.set(nor.array as Float32Array, vOff * 3)
    if (g.index) {
      const idx = g.index
      for (let i = 0; i < idx.count; i++) indices[iOff + i] = idx.getX(i) + vOff
      iOff += idx.count
    } else {
      for (let i = 0; i < pos.count; i++) indices[iOff + i] = vOff + i
      iOff += pos.count
    }
    vOff += pos.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  out.setIndex(new THREE.BufferAttribute(indices, 1))
  return out
}

export function matrixAt(x: number, y: number, z: number, rotY = 0, scale = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
    new THREE.Vector3(scale, scale, scale),
  )
}

/** Dispose all cached geometries (world destroy). */
export function disposePartGeometries(): void {
  for (const g of geoCache.values()) g.dispose()
  geoCache.clear()
}

/** One disposable geometry and a shared material for a small farm project. */
export function colouredModel(name: string, pieces: THREE.Mesh[]): THREE.Mesh {
  const { geometry } = mergedMesh(P.enamel, pieces.map(m => {
    m.updateMatrix()
    return { geo: m.geometry, matrix: m.matrix }
  }))
  const colours = new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3), 3)
  let index = 0
  for (const piece of pieces) {
    const { r, g, b } = (piece.material as THREE.MeshLambertMaterial).color
    for (let i = 0; i < piece.geometry.getAttribute('position').count; i++) colours.setXYZ(index++, r, g, b)
  }
  geometry.setAttribute('color', colours)
  const mesh = new THREE.Mesh(geometry, vertexMat())
  mesh.name = name
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}
