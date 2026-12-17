/**
 * World material cache — every world mesh takes its colour from
 * `tuning.feel.palette` (style guide §2: warm meadow palette only, no UI
 * indigo in the world). Materials are shared by hex so the renderer batches
 * state changes; flat shading gives the low-poly look.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'

export const P = feel.palette

const matCache = new Map<string, THREE.MeshLambertMaterial>()

export function mat(hex: string): THREE.MeshLambertMaterial {
  let m = matCache.get(hex)
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: new THREE.Color(hex), flatShading: true })
    matCache.set(hex, m)
  }
  return m
}

const vertexMatKey = { current: null as THREE.MeshLambertMaterial | null }

/**
 * The one shared material for merged "piece art": flat-shaded Lambert that
 * takes its colour from per-vertex colours, so a whole carrot (body, rings,
 * leaves) is ONE mesh and ONE draw call. Disposed with the rest of the cache.
 */
export function vertexMat(): THREE.MeshLambertMaterial {
  if (!vertexMatKey.current) {
    vertexMatKey.current = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
  }
  return vertexMatKey.current
}

const disposers = new Set<() => void>()

/** Register something (a geometry cache) to be freed whenever the material cache is. */
export function onMaterialsDisposed(fn: () => void): void {
  disposers.add(fn)
}

/** A palette colour multiplied toward black (f<1) or white (f>1). */
export function shade(hex: string, f: number): string {
  const c = new THREE.Color(hex)
  if (f <= 1) c.multiplyScalar(f)
  else c.lerp(new THREE.Color('#ffffff'), Math.min(1, f - 1))
  return `#${c.getHexString()}`
}

/** Dispose every cached material (world destroy). */
export function disposeMaterials(): void {
  for (const m of matCache.values()) m.dispose()
  matCache.clear()
  vertexMatKey.current?.dispose()
  vertexMatKey.current = null
  for (const fn of disposers) fn()
}
