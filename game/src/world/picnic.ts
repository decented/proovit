import * as THREE from 'three'
import { picnicDish, picnicDishes, type PicnicProject } from '@core/session/picnic'
import { feel } from '@tuning/index'
import { insideHabitat, landmarks, pathObstacles, type FarmPlan, type ObstacleCircle, type Pt } from './layout'
import { box, cone, cyl, mergedMesh, sphere } from './models/parts'
import { P, vertexMat } from './palette'

export const picnicRadius = 1.52

/** Prefer the grass on the keeper's left on arrival. Older keepers may have
 * furnished it already, and new homes can change the branches of the path. */
export function picnicSpot(plan: FarmPlan, obstacles: readonly ObstacleCircle[]): Pt | undefined {
  const avoid = [
    ...obstacles, ...pathObstacles(0.65, undefined, plan.paths),
    { ...landmarks.eggStall, r: 1 }, { ...feel.radio.at, r: feel.radio.obstacleRadiusM },
  ]
  function fits(p: Pt): boolean {
    return !plan.fenced.some(h => insideHabitat(h, p, -picnicRadius)) &&
      !avoid.some(o => Math.hypot(p.x - o.x, p.z - o.z) < picnicRadius + o.r)
  }
  for (const z of [11.5, 9, 18, 6, 2]) {
    for (const x of [-3, 3, -6, 6]) if (fits({ x, z })) return { x, z }
  }
  for (let z = 20; z >= -23; z -= 2) {
    for (let x = -23; x <= 23; x += 2) if (fits({ x, z })) return { x, z }
  }
  return undefined
}

export function picnicObstacles(at: Pt): ObstacleCircle[] {
  return [-0.65, 0.65].map(dx => ({ x: at.x + dx, z: at.z, r: 0.82 }))
}

/** Two low tables. Each fruit appears exactly once, on Oak's or Willow's
 * platter. Bake all the colours into one mesh and one draw call. */
export function picnicModel(project: PicnicProject): THREE.Mesh {
  const pieces: THREE.Mesh[] = []
  const cloth = project.cloth === 'blue' ? P.waterDeep : P.chickYellow
  for (const side of [-1, 1]) {
    const x = side * 0.65
    for (const dx of [-0.42, 0.42]) for (const dz of [-0.56, 0.56]) {
      pieces.push(box(0.14, 0.43, 0.14, P.woodDark, x + dx, 0.215, dz))
    }
    pieces.push(box(1.18, 0.14, 1.52, P.woodLight, x, 0.45))
    pieces.push(box(1.2, 0.06, 1.54, cloth, x, 0.535))
    for (let i = -2; i <= 2; i++) pieces.push(box(0.08, 0.01, 1.54, P.enamel, x + i * 0.24, 0.566))
    for (let i = -3; i <= 3; i++) pieces.push(box(1.2, 0.014, 0.08, P.enamel, x, 0.566, i * 0.22))
    for (let i = 0; i < project.served; i++) {
      const dish = picnicDish(project.round, i)
      const count = side < 0 ? dish.portion : dish.left
      const z = (i - 1) * 0.48
      const plate = cyl(0.22, 0.19, 0.055, 14, P.enamel, x, 0.6, z)
      plate.scale.x = 2
      pieces.push(plate)
      const cols = Math.min(5, count)
      const rows = Math.ceil(count / cols)
      for (let k = 0; k < count; k++) {
        const col = k % cols
        const row = Math.floor(k / cols)
        const fx = x + (col - (Math.min(cols, count - row * cols) - 1) / 2) * 0.134
        const fz = z + (row - (rows - 1) / 2) * 0.115
        const fruit = sphere(0.067, [P.carrotLeaf, P.chickenComb, '#7a4c72'][i]!, fx, 0.689, fz, 0)
        if (i === 2) fruit.scale.y = 1.2
        const leaf = sphere(0.032, P.carrotLeafDark, fx + 0.02, 0.755, fz, 0)
        leaf.scale.set(1.25, 0.5, 0.7)
        pieces.push(fruit, leaf)
      }
    }
  }
  if (project.served === picnicDishes.length) {
    for (const x of [-1.18, 1.18]) pieces.push(cyl(0.024, 0.04, 1.06, 7, P.woodDark, x, 1.09, -0.69))
    pieces.push(box(2.36, 0.02, 0.02, P.twine, 0, 1.58, -0.69))
    for (let i = -3; i <= 3; i++) {
      const flag = cone(0.157, 0.26, 4, [P.chickenComb, P.waterDeep, P.chickYellow][(i + 3) % 3]!, i * 0.32, 1.45, -0.69)
      flag.rotation.z = Math.PI
      flag.scale.z = 0.15
      pieces.push(flag)
    }
  }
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
  mesh.name = 'farm-picnic'
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}
