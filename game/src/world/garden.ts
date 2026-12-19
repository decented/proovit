import type * as THREE from 'three'
import type { Garden } from '@core/session/garden'
import { box, colouredModel, cyl, sphere } from './models/parts'
import { P } from './palette'

/** Same two rows and three columns as the overhead planting view. */
export function gardenModel({ bed, stage, border }: Garden): THREE.Mesh {
  const pieces = [box(2.28, .24, 1.44, '#814936', 0, .12)]
  for (const side of [-1, 1]) {
    pieces.push(box(2.4, .29, .08, P.woodLight, 0, .145, side * .72))
    pieces.push(box(.08, .29, 1.44, P.woodDark, side * 1.16, .145))
  }
  const leaf = (x: number, y: number, z: number, colour: string, tilt: number) => {
    const blade = sphere(.135, colour, x, y, z, 0)
    blade.scale.set(1.35, .55, .83)
    blade.rotation.z = tilt
    pieces.push(blade)
  }
  bed.forEach((crop, i) => {
    if (!crop) return
    const x = (i % 3 - 1) * .76
    const z = i < 3 ? -.35 : .35
    if (crop === 'lettuce') {
      for (const side of [-1, 1]) {
        leaf(x + side * .14, .36, z, '#65aa3c', side * .6)
        leaf(x + side * .08, .39, z + .08, '#abcf43', side * .8)
      }
      pieces.push(sphere(.14, '#cae758', x, .45, z - .05))
    } else if (crop === 'beans') {
      for (const side of [-1, 1]) {
        const at = x + side * .18
        pieces.push(cyl(.025, .035, .94, 6, P.woodLight, at, .7, z))
        for (let j = 0; j < 4; j++) leaf(at, .39 + j * .19, z + .04, j % 2 ? '#388954' : '#73b447', side * .6)
        const ripe = stage === 'harvest' || stage === 'pack'
        const bud = sphere(.074, ripe ? '#d6e74e' : '#f34432', at, .93, z + .13)
        if (ripe) bud.scale.set(.8, 2.4, .75)
        pieces.push(bud)
      }
      pieces.push(box(.52, .05, .05, P.woodLight, x, 1.1, z))
    } else {
      for (const side of [-1, 0, 1]) {
        const at = x + side * .197
        const y = .76 - Math.abs(side) * .16
        pieces.push(cyl(.022, .024, y - .23, 5, '#34734a', at, (y + .23) / 2, z))
        leaf(at, .38, z, '#519933', side * .75)
        for (let j = 0; j < 6; j++) {
          const angle = j * Math.PI / 3
          pieces.push(sphere(.068, side ? '#ff9234' : P.enamel, at + .094 * Math.cos(angle), y + .094 * Math.sin(angle), z, 0))
        }
        pieces.push(sphere(.077, P.chickYellow, at, y, z + .045))
      }
    }
  })
  if (border) {
    border.litres.forEach((amount, i) => {
      const x = (i - 1) * .69
      const z = .81
      const y = .37 + i * .08
      pieces.push(cyl(.13, .09, .20, 8, '#b75e36', x, .1, z))
      pieces.push(cyl(.12, .12, .02, 8, '#644029', x, .21, z))
      if (amount !== i + 1 || (border.cut && i !== 2)) return
      pieces.push(cyl(.015, .015, y - .21, 5, '#37693d', x, (y + .21) / 2, z))
      for (let k = 0; k < 7; k++) {
        const angle = k * 2 * Math.PI / 7
        pieces.push(sphere(.046, [P.enamel, '#eb5238', '#ffc327'][i]!, x + .069 * Math.cos(angle), y + .069 * Math.sin(angle), z, 0))
      }
      pieces.push(sphere(.055, i ? '#6b3426' : '#e8a333', x, y, z + .024))
    })
  }
  return colouredModel('market-garden', pieces)
}
