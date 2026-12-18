/**
 * Buildings and habitat furniture: barn, farm office, entrance gate with
 * value box, troughs, hutch/coop/climbing rock, nest boxes, and the locked
 * duck-pond expansion plot (staked rope, sign, dry basin).
 *
 * The models are made in `art/buildings.py`. Each is one mesh, except for the
 * parts that appear, hide or swing by themselves.
 */

import * as THREE from 'three'
import { feedBayX, feedPanOffset, troughScale, type HabitatLayout } from '../layout'
import { sculptInstances, sculptMesh, type SculptData, type SculptDetail } from '../sculpt'
import barn from '../sculpt/data/barn.json'
import coopHouse from '../sculpt/data/coopHouse.json'
import duckPond from '../sculpt/data/duckPond.json'
import type { EggBox } from '@core/economy/produce'
import carton6 from '../sculpt/data/eggCarton.json'
import eggStall from '../sculpt/data/eggStall.json'
import emptyPenSign from '../sculpt/data/emptyPenSign.json'
import expansionPlot from '../sculpt/data/expansionPlot.json'
import farmCoin from '../sculpt/data/farmCoin.json'
import feedPan from '../sculpt/data/feedPan.json'
import gateArch from '../sculpt/data/gateArch.json'
import gateDoor from '../sculpt/data/gateDoor.json'
import goatRocks from '../sculpt/data/goatRocks.json'
import hutch from '../sculpt/data/hutch.json'
import nestBox from '../sculpt/data/nestBox.json'
import nestEggs from '../sculpt/data/nestEggs.json'
import office from '../sculpt/data/office.json'
import penTrough from '../sculpt/data/penTrough.json'
import stallClover from '../sculpt/data/stallClover.json'
import stallSun from '../sculpt/data/stallSun.json'
import troughFeed from '../sculpt/data/troughFeed.json'
import troughWater from '../sculpt/data/troughWater.json'
import valueBoxData from '../sculpt/data/valueBox.json'
import { grp } from './parts'

/** One still model, in the group its callers move about. */
function model(data: unknown, detail?: SculptDetail): THREE.Group {
  return grp(0, 0, 0, still(data, detail))
}

function still(data: unknown, detail?: SculptDetail): THREE.Mesh {
  return sculptMesh(data as SculptData, detail && { detail })
}

/** A small two-sided notice beside an unoccupied enclosure gate. */
export function buildEmptyPenSign(): THREE.Group {
  return model(emptyPenSign)
}

export function buildBarn(): THREE.Group {
  return model(barn)
}

/** A dozen uses two joined six-egg sections, each with two rows of three. */
export function eggCarton(size: EggBox = 6): THREE.Group {
  const left = model(carton6)
  if (size === 6) return left
  const right = model(carton6)
  left.position.x = -.32
  right.position.x = .32
  return grp(0, 0, 0, left, right)
}

/** Where the stall's round plaque is, and how far it leans back. */
const PLAQUE = { y: 1.83, z: 0.5, lean: 0.3, proud: 0.022 }

/** The egg stall. Its sign and its stock depend on the child's choices. */
export function buildEggCounter() {
  const counter = model(eggStall)
  const onPlaque = (data: unknown): THREE.Mesh => {
    const mark = still(data)
    mark.position.set(
      0,
      PLAQUE.y + PLAQUE.proud * Math.sin(PLAQUE.lean),
      PLAQUE.z + PLAQUE.proud * Math.cos(PLAQUE.lean),
    )
    mark.rotation.x = -PLAQUE.lean
    return mark
  }
  const sun = onPlaque(stallSun)
  const clover = grp(0, 0, 0, onPlaque(stallClover))
  const half = eggCarton()
  const dozen = eggCarton(12)
  const carton = grp(0, 0, 0, half, dozen)
  carton.position.y = 0.928
  // Goods on show: in the awning's shade the eggs would turn grey.
  carton.traverse((o) => {
    o.receiveShadow = false
  })
  counter.add(sun, clover, carton)
  counter.visible = false
  return { counter, sun, clover, carton, half, dozen }
}

export function buildOffice(): THREE.Group {
  return model(office)
}

export interface GateBuild {
  root: THREE.Group
  doorL: THREE.Group
  doorR: THREE.Group
  valueBox: THREE.Group
  /** Where visitor payment coins arc to. */
  coinTarget: THREE.Object3D
}

export function buildGateAndValueBox(): GateBuild {
  const root = model(gateArch)
  // Swinging double doors: pivot groups at the posts. Both leaves are the
  // same model, turned about to face the other way.
  const doorL = model(gateDoor)
  doorL.position.x = -1.6
  const right = still(gateDoor)
  right.rotation.y = Math.PI
  const doorR = grp(1.6, 0, 0, right)

  // Value box on its own post beside the gate
  const valueBox = model(valueBoxData)
  valueBox.position.set(2.4, 0, -1)
  const coinTarget = grp(0, 1.36, 0.1)
  valueBox.add(coinTarget)
  root.add(doorL, doorR, valueBox)
  return { root, doorL, doorR, valueBox, coinTarget }
}

export interface TroughBuild {
  root: THREE.Group
  /** Feed heap — visible after a 'fed' outcome. */
  feed: THREE.Group
  setResidentCount(count: number): void
  /** Filled compartment, visible once this pen's watering job is done. */
  water: THREE.Mesh
}

export function buildTrough(habitat: HabitatLayout): TroughBuild {
  // The small end bay keeps feed dry and leaves the waterline visible when
  // both care jobs are finished.
  const root = model(penTrough)
  const dryBay = still(troughFeed)
  dryBay.position.set(feedBayX, 0.46, 0)
  const feed = grp(0, 0, 0, dryBay)

  // A pan for each resident, all drawn in one call.
  let pans: THREE.InstancedMesh | null = null
  function setResidentCount(count: number): void {
    if ((pans?.count ?? 0) === count) return
    if (pans) {
      feed.remove(pans)
      pans.dispose()
      pans = null
    }
    if (count === 0) return
    pans = sculptInstances(feedPan as unknown as SculptData, count)
    pans.castShadow = true
    const scale = troughScale(habitat)
    for (let i = 0; i < count; i++) {
      const offset = feedPanOffset(habitat, i, count)
      pans.setMatrixAt(i, new THREE.Matrix4().makeTranslation(offset.x / scale, 0, offset.z / scale))
    }
    pans.computeBoundingSphere()
    feed.add(pans)
  }
  feed.visible = false

  const water = still(troughWater)
  water.position.set(-0.174, 0.464, 0)
  water.castShadow = false
  water.visible = false
  root.add(feed, water)
  return { root, feed, water, setResidentCount }
}

export interface NestBoxBuild {
  root: THREE.Group
  eggs: THREE.Group
}

export function buildNestBox(): NestBoxBuild {
  const root = model(nestBox)
  const eggs = model(nestEggs)
  eggs.position.y = 0.385
  root.add(eggs)
  return { root, eggs }
}

/** Rabbit hutch — the rabbit-run's distinctive furniture. */
export function buildHutch(detail?: SculptDetail): THREE.Group {
  return model(hutch, detail)
}

/** Chicken coop house with ramp — the coop's distinctive furniture. */
export function buildCoopHouse(): THREE.Group {
  return model(coopHouse)
}

/** Goat climbing rock + platform — the goat pen's distinctive furniture. */
export function buildGoatPlatform(): THREE.Group {
  return model(goatRocks)
}

/** The radius both pond models were made at. */
const PLOT_RADIUS = 3.9

function plot(data: unknown, radius: number): THREE.Group {
  const mesh = still(data)
  mesh.scale.setScalar(radius / PLOT_RADIUS)
  return grp(0, 0, 0, mesh)
}

/**
 * The locked duck-pond expansion plot: dry pond basin, staked rope boundary,
 * and a small sign with a painted duck silhouette (no text — style guide).
 */
export function buildExpansionPlot(radius: number): THREE.Group {
  return plot(expansionPlot, radius)
}

/**
 * The built duck pond that replaces the expansion plot once the unlock is
 * bought (duck capstone): the same basin, now filled with water, a grassy
 * rim, reeds, a landing plank and a little duck house — no rope, no sign.
 */
export function buildDuckPond(radius: number): THREE.Group {
  return plot(duckPond, radius)
}

/** Small flat coin used for the visitor payment-drop arc. */
export function buildCoin(): THREE.Mesh {
  return still(farmCoin)
}
