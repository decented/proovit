/**
 * Vessel art — the containers and sources that hold the pieces.
 *
 * Each vessel is one sculpted mesh, made in `art/rooms.py` and shared by every
 * vessel of its kind. These builders only make bodies; the stage adds capacity
 * cues, lids and the `userData` it relies on.
 *
 * Containers stay LOW on purpose. The visibility tests are the limit, not
 * taste: a deep wall would hide a neighbour or swallow a piece from the playing
 * camera, so walls here are visible and well coloured but never tall.
 */

import type * as THREE from 'three'
import { sculptMesh, type SculptData } from '../sculpt'
import barrel from '../sculpt/data/barrel.json'
import barrow from '../sculpt/data/barrow.json'
import basket from '../sculpt/data/basket.json'
import bowl from '../sculpt/data/bowl.json'
import crate from '../sculpt/data/crate.json'
import feedBin from '../sculpt/data/feedBin.json'
import pail from '../sculpt/data/pail.json'
import tray from '../sculpt/data/tray.json'

/** A crate's outside width and the height of its walls. `art/rooms.py` builds to the same two numbers. */
export const CRATE_W = 1.32
export const CRATE_H = 0.17

const vessel = (data: unknown): (() => THREE.Mesh) => () => sculptMesh(data as SculptData)

// What the child packs into.
/** An enamel feeding bowl: coloured outside, cream inside, a fat rolled rim. */
export const bowlBody = vessel(bowl)
/** A tin pail, its wire handle fallen back over the far rim. */
export const pailBody = vessel(pail)
/** A slatted crate with light corner posts. */
export const crateBody = vessel(crate)
/** A pressed pulp egg tray. Nothing in it says how many belong. */
export const trayBody = vessel(tray)

// What the child draws from.
/** A woven willow basket with a pair of ears. */
export const basketBody = vessel(basket)
/** A planked feed bin round a dark well. */
export const binBody = vessel(feedBin)
/** A rain barrel with its lid on, hoops and a tap. */
export const barrelBody = vessel(barrel)
/** A red wheelbarrow, wheel to the front. */
export const barrowBody = vessel(barrow)
