import * as THREE from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { GROUND_HALF, planFarm, type FarmPlan, type Pt } from './layout'
import { foliageMaterial, grassMaterial, groundMaterial } from './models/groundPaint'
import { disposeMaterials } from './palette'

/** Inspect the actual textures sent to the shader, without a WebGL context. */
function painting(plan: FarmPlan) {
  const ground = groundMaterial(plan)
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' } as Parameters<typeof ground.onBeforeCompile>[0]
  ground.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  const park = shader.uniforms.park!.value as THREE.DataTexture
  const tile = shader.uniforms.tile!.value as THREE.DataTexture
  return { ground, park, tile }
}

function wearAt(park: THREE.DataTexture, position: Pt) {
  const { width, data } = park.image
  if (!data) throw new Error('Missing ground pixels')
  const pixel = (n: number) => Math.floor((n / (2 * GROUND_HALF) + 0.5) * width)
  return data[4 * (pixel(position.z) * width + pixel(position.x)) + 3]!
}

afterEach(disposeMaterials)

it('uses the same close-up tile while the painted paths and worn ground follow the pens', () => {
  const empty = painting(planFarm([]))
  const plan = planFarm(['goat'])
  const built = painting(plan)
  expect(groundMaterial(plan)).toBe(built.ground)
  expect(built.tile).toBe(empty.tile)
  expect(built.tile.wrapS).toBe(THREE.RepeatWrapping)
  expect(built.tile.wrapT).toBe(THREE.RepeatWrapping)
  expect(built.park.image.width).toBe(1024)
  const trough = plan.pens[0]!.troughPos
  expect(wearAt(built.park, trough)).toBeGreaterThan(wearAt(empty.park, trough))
})

it('releases the old textures and materials once across consecutive visits', () => {
  const plan = planFarm(['goat', 'chicken'])
  const first = painting(plan)
  const disposed = vi.fn()
  for (const item of [first.ground, first.park, first.tile, grassMaterial(), foliageMaterial()])
    item.addEventListener('dispose', disposed)
  disposeMaterials()
  expect(disposed).toHaveBeenCalledTimes(5)
  const next = painting(plan)
  expect(next.park).not.toBe(first.park)
  expect(next.tile).not.toBe(first.tile)
  expect(next.tile.image.data).toBe(first.tile.image.data)
  next.ground.dispose()
  disposeMaterials()
  expect(disposed).toHaveBeenCalledTimes(5)
})
