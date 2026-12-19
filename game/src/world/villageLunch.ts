import type * as THREE from 'three'
import type { Garden } from '@core/session/garden'
import { lunchIngredients } from '@core/session/lunch'
import { box, colouredModel, cone, cyl, sphere } from './models/parts'
import { P, shade } from './palette'

/** Unserved plates belong in the planner. The jug on the grass only holds
 * flowers from this meal, after both homes have put their seed aside. */
export function servedTable(garden?: Garden) {
  if (!garden?.lunch?.served) return
  const meal = lunchIngredients(garden)
  if (meal) return { guests: garden.lunch.plates.length, flowers: meal.used.flowers }
}

const petals = [P.chickenComb, '#e27fb0', P.carrot]

/** Each new pair sits opposite each other. Leave one end of the table
 * free for the jug, so every roll can be counted from above. */
export function villageLunchModel({ guests, flowers }: NonNullable<ReturnType<typeof servedTable>>): THREE.Mesh {
  const pieces: THREE.Mesh[] = []
  for (const x of [-1, 1]) for (const z of [-0.45, 0.45]) {
    pieces.push(box(0.1, 0.43, 0.1, P.woodDark, x, 0.215, z))
  }
  pieces.push(box(2.24, 0.08, 1.16, P.woodLight, 0, 0.47))

  // Three tones of gingham. Extend the outside checks over the edge.
  const checks = [P.enamel, shade(P.barnRed, 1.35), P.barnRed]
  for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) {
    const edge = i === 0 || i === 8 || j === 0 || j === 4
    const height = edge ? 0.14 : 0.03
    const colour = checks[(i % 2) + (j % 2)]!
    pieces.push(box(0.26, height, 0.25, colour, (i - 4) * 0.26, 0.54 - height / 2, (j - 2) * 0.25))
  }

  const pairs = guests / 2
  for (let i = 0; i < pairs; i++) for (const z of [-0.3, 0.3]) {
    const x = 0.2 + (i - (pairs - 1) / 2) * 0.64
    pieces.push(cyl(0.234, 0.21, 0.026, 16, P.enamelTrim, x, 0.553, z))
    pieces.push(cyl(0.207, 0.18, 0.032, 16, P.enamel, x, 0.562, z))
    pieces.push(cyl(0.147, 0.128, 0.08, 12, P.feedPellet, x, 0.618, z))
    pieces.push(cyl(0.164, 0.155, 0.018, 9, P.carrotLeaf, x, 0.667, z))
    for (const side of [-1, 1]) {
      const bean = sphere(0.06, '#9b3550', x + side * 0.069, 0.712, z, 0)
      bean.scale.set(0.97, 0.75, 1.42)
      bean.rotation.y = side * 0.34
      pieces.push(bean)
    }
  }

  // The enamel jug holds water even when there are no flowers to spare.
  const jug = -0.87
  pieces.push(cyl(0.148, 0.148, 0.03, 10, P.enamelTrim, jug, 0.555))
  pieces.push(cyl(0.117, 0.144, 0.28, 10, P.enamel, jug, 0.69))
  pieces.push(cyl(0.129, 0.129, 0.03, 10, P.enamelTrim, jug, 0.83))
  pieces.push(cyl(0.106, 0.106, 0.01, 10, P.waterDeep, jug, 0.842))
  pieces.push(box(0.03, 0.18, 0.04, P.enamelTrim, jug + 0.2, 0.7))
  for (const y of [0.62, 0.78]) pieces.push(box(0.1, 0.03, 0.04, P.enamelTrim, jug + 0.16, y))
  const spout = cone(0.04, 0.08, 4, P.enamelTrim, jug - 0.15, 0.83)
  spout.rotation.z = Math.PI / 2
  pieces.push(spout)

  for (let i = 0; i < flowers; i++) {
    const side = Math.sign(i - (flowers - 1) / 2)
    const tilt = side * 0.48
    const length = side === 0 ? 0.54 : 0.42
    const dx = Math.sin(tilt) * length
    const dy = Math.cos(tilt) * length
    const stem = cyl(0.014, 0.014, length, 5, P.carrotLeafDark, jug + dx / 2, 0.82 + dy / 2)
    stem.rotation.z = -tilt
    pieces.push(stem)
    for (let p = 0; p < 5; p++) {
      const a = (p * 2 * Math.PI) / 5
      const petal = sphere(0.052, petals[i]!, jug + dx + Math.cos(a) * 0.064, 0.82 + dy, Math.sin(a) * 0.064, 0)
      petal.scale.y = 0.55
      pieces.push(petal)
    }
    pieces.push(sphere(0.04, P.chickYellow, jug + dx, 0.85 + dy, 0, 0))
  }
  return colouredModel('village-lunch', pieces)
}
