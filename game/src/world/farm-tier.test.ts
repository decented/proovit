/** Simple graphics means light models and no sun shadows, whenever it is chosen. */
import * as THREE from 'three'
import { expect, it } from 'vitest'
import { buildFarmScene } from './scene'
import { buildAnimal } from './models/animals'
import { fitDetailToDistance, retint, setSculptDetail } from './sculpt'

it('turns the sun shadow off with the light itself', () => {
  const farm = buildFarmScene()
  const sun = farm.scene.children.find((o) => o instanceof THREE.DirectionalLight)!
  farm.setSunShadows(false)
  expect(sun.castShadow).toBe(false)
  farm.setSunShadows(true)
  expect(sun.castShadow).toBe(true)
  farm.dispose()
})

it('swaps every sculpt for its light version and back', () => {
  const scene = new THREE.Group()
  const { sculpt, root } = buildAnimal('rabbit', 0)
  scene.add(root)
  const corners = (): number => sculpt.mesh.geometry.index!.count
  const full = corners()
  setSculptDetail(scene, 'lite')
  expect(corners()).toBeLessThan(full / 2)
  setSculptDetail(scene, 'full')
  expect(corners()).toBe(full)
})

it('draws a distant animal from its light version, even after a change of clothes', () => {
  const { sculpt, root } = buildAnimal('rabbit', 0)
  const corners = (): number => sculpt.mesh.geometry.index!.count
  const full = corners()
  const eye = new THREE.Vector3(0, 0, 0)
  const at = (z: number): number => {
    root.position.z = z
    fitDetailToDistance([root], eye, 10, 2)
    return corners()
  }
  expect(at(11)).toBeLessThan(full / 2)
  retint(sculpt.mesh, { coat: 1 })
  expect(corners()).toBeLessThan(full / 2)
  expect(at(9)).toBeLessThan(full / 2) // still inside the margin
  expect(at(7)).toBe(full)
  setSculptDetail(root, 'lite')
  expect(corners()).toBeLessThan(full / 2)
  setSculptDetail(root, 'full')
})
