/**
 * Placeable shop decorations (fixed vocabulary ids). Each builder returns a
 * group sized for its world slot; the windmill exposes its spinner so the
 * scene can rotate it (slow, honours reduced motion). The models are made in
 * `art/buildings.py`.
 */

import * as THREE from 'three'
import { sculptMesh, type SculptData, type SculptDetail } from '../sculpt'
import bunting from '../sculpt/data/bunting.json'
import farmBench from '../sculpt/data/farmBench.json'
import flowerbed from '../sculpt/data/flowerbed.json'
import picnicTable from '../sculpt/data/picnicTable.json'
import scarecrow from '../sculpt/data/scarecrow.json'
import windmill from '../sculpt/data/windmill.json'
import windmillSails from '../sculpt/data/windmillSails.json'
import { grp } from './parts'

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
  ['dec-bunting', still(bunting)],
  ['dec-flowerbed', still(flowerbed)],
  ['dec-bench', still(farmBench)],
  ['dec-scarecrow', still(scarecrow)],
  ['dec-windmill', buildWindmill],
  ['act-picnic-table', still(picnicTable)],
])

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
