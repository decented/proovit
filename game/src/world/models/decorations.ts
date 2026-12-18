/**
 * Placeable shop decorations (fixed vocabulary ids). Each builder returns a
 * group sized for its world slot; the windmill exposes its spinner so the
 * scene can rotate it (slow, honours reduced motion). The models are made in
 * `art/buildings.py`.
 */

import * as THREE from 'three'
import { sculptMesh, type SculptData, type SculptDetail } from '../sculpt'
import bunting from '../sculpt/data/bunting.json'
import sweepBot from '../sculpt/data/sweepBot.json'
import litterBin from '../sculpt/data/litterBin.json'
import farmBench from '../sculpt/data/farmBench.json'
import flowerbed from '../sculpt/data/flowerbed.json'
import picnicTable from '../sculpt/data/picnicTable.json'
import scarecrow from '../sculpt/data/scarecrow.json'
import windmill from '../sculpt/data/windmill.json'
import windmillSails from '../sculpt/data/windmillSails.json'
import { P } from '../palette'
import { box, cyl, grp, sphere } from './parts'

export interface DecorationBuild {
  root: THREE.Group
  /** Optional slow-spinning part (windmill sails). */
  spinner: THREE.Object3D | null
}

const still = (data: unknown): (() => DecorationBuild) => () => ({
  root: grp(0, 0, 0, sculptMesh(data as SculptData)),
  spinner: null,
})

/**
 * THE registration point for decoration models: shop item ids (the world's
 * fixed placement vocabulary) key into this map. Add a decoration by
 * registering its builder here.
 */
export const decorationModelBuilders: Map<string, () => DecorationBuild> = new Map([
  ['farm-planter', buildPlanter],
  ['farm-sign', buildSign],
  ['dec-bunting', still(bunting)],
  ['dec-flowerbed', still(flowerbed)],
  ['dec-sweeper', still(sweepBot)],
  ['dec-bin', still(litterBin)],
  ['dec-bench', still(farmBench)],
  ['dec-scarecrow', still(scarecrow)],
  ['dec-windmill', buildWindmill],
  ['act-picnic-table', still(picnicTable)],
])

// Every shed has these. They don't earn money or share ids with shop goods.
function buildPlanter(): DecorationBuild {
  const root = grp(0, 0, 0,
    cyl(.47, .32, .54, 10, P.barnRed, 0, .27),
    cyl(.52, .51, .14, 10, P.carrotDark, 0, .51),
    cyl(.43, .43, .03, 10, P.soil, 0, .58),
    cyl(.41, .40, .055, 10, P.straw, 0, .29),
  )
  for (const [x, z, height, colour] of [[-.21, .03, .48, P.chickYellow], [.20, .1, .36, P.enamel], [.03, -.18, .66, P.chickenComb]] as const) {
    const blossom = grp(x, .58 + height, z, sphere(.09, P.grainDark, 0, 0, .045))
    blossom.rotation.x = -.65
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3
      const petal = sphere(.095, colour, .115 * Math.sin(a), .115 * Math.cos(a), 0)
      petal.scale.z = .6
      blossom.add(petal)
    }
    const leaf = sphere(.15, P.carrotLeaf, x, .69, z)
    leaf.scale.set(1.6, .64, 1)
    leaf.rotation.z = Math.sign(x) * .55
    root.add(cyl(.024, .035, height, 6, P.carrotLeafDark, x, .58 + height / 2, z), leaf, blossom)
  }
  return { root, spinner: null }
}

function buildSign(): DecorationBuild {
  const arrow = grp(0, 1.19, .13,
    box(1.18, .48, .14, P.barnRed),
    box(.74, .08, .02, P.chickenWhite, -.03, 0, .08),
  )
  for (const side of [-1, 1]) {
    const end = box(.33, .08, .02, P.chickenWhite, .27, side * .088, .081)
    end.rotation.z = -side * .68
    arrow.add(end, cyl(.043, .043, .02, 6, P.woodDark, -.48, side * .14, .076))
  }
  arrow.rotation.z = .07
  const root = grp(0, 0, 0,
    box(.17, 1.58, .17, P.woodDark, 0, .79), box(.24, .09, .24, P.woodLight, 0, 1.56),
    box(.25, .21, .25, P.woodLight, 0, .105), arrow)
  return { root, spinner: null }
}

export function buildDecoration(itemId: string): DecorationBuild | null {
  const builder = decorationModelBuilders.get(itemId)
  return builder ? builder() : null // unknown decoration id → nothing placed, never a crash
}

export function buildBench(detail?: SculptDetail): THREE.Group {
  return grp(0, 0, 0, sculptMesh(farmBench as unknown as SculptData, detail && { detail }))
}

function buildWindmill(): DecorationBuild {
  const spinner = grp(0, 2.05, 0.4, sculptMesh(windmillSails as unknown as SculptData))
  const root = grp(0, 0, 0, sculptMesh(windmill as unknown as SculptData), spinner)
  return { root, spinner }
}
