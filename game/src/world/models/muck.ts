/**
 * Physical-mucking props: a poo pile the keeper
 * scoops and the shovel they scoop with. Poo is poo (N-2): plain, quietly
 * funny, never gross — a small dark mound, cousin to the mess patches it sits
 * among. The models are made in `art/buildings.py`.
 */

import * as THREE from 'three'
import { sculptMesh, type SculptData } from '../sculpt'
import muckPile from '../sculpt/data/muckPile.json'
import muckShovel from '../sculpt/data/muckShovel.json'
import { grp } from './parts'

/** A small coiled mound, about half a metre across. Every pile is the same pile. */
export function buildMuckPile(): THREE.Group {
  return grp(0, 0, 0, sculptMesh(muckPile as unknown as SculptData))
}

/**
 * The shovel — long ash handle, T-grip, dark iron blade. Built standing along
 * +Y (blade down) so it can lean by a gate post or sit in the keeper's hand
 * with a single rotation.
 */
export function buildShovel(): THREE.Group {
  return grp(0, 0, 0, sculptMesh(muckShovel as unknown as SculptData))
}
