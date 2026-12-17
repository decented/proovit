/**
 * The brooder's furniture (progression slice 2): a bed of straw, the heat lamp
 * and its warm glow, the ten-hole chick feeder, the drinker, and the mother
 * hen's hatch in the hen-house fence. Made in `art/brooder.py`.
 *
 * Everything that stands still is merged into one mesh and one draw call. The
 * crumbs in the feeder appear once the chicks are fed, and the glow on the
 * straw is drawn on its own, added to the light beneath the lamp.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import { brooderLayout, brooderProps, henHatch, underLamp } from '../layout'
import { mergeSculpts, sculptMesh, type Placed, type SculptData, type SculptDetail } from '../sculpt'
import chickDrinker from '../sculpt/data/chickDrinker.json'
import chickFeed from '../sculpt/data/chickFeed.json'
import chickFeeder from '../sculpt/data/chickFeeder.json'
import heatLamp from '../sculpt/data/heatLamp.json'
import henHatchData from '../sculpt/data/henHatch.json'
import brooderStraw from '../sculpt/data/brooderStraw.json'
import type { TroughBuild } from './buildings'
import { grp } from './parts'

export interface BrooderBuild {
  root: THREE.Group
  /** The feeder, as the scene's chore outcomes expect a pen's trough to be. */
  feeder: TroughBuild
  /** The warm pool of light on the straw under the lamp. */
  glow: THREE.Mesh
  /** The lamp is lit only while there are chicks to keep warm. */
  setLit(lit: boolean): void
}

const at = (x: number, z: number, yaw = 0, y = 0): THREE.Matrix4 =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1))

/** The still parts of the brooder and the hatch, in farm coordinates. */
function stillParts(detail?: SculptDetail): Placed[] {
  const o = detail ? { detail } : undefined
  const part = (data: unknown, m: THREE.Matrix4): Placed => ({ data: data as SculptData, at: m, ...(o ? { options: o } : {}) })
  return [
    part(brooderStraw, at(brooderLayout.center.x, brooderLayout.center.z)),
    part(heatLamp, at(brooderProps.lamp.x, brooderProps.lamp.z)),
    part(chickFeeder, at(brooderLayout.troughPos.x, brooderLayout.troughPos.z)),
    part(chickDrinker, at(brooderProps.drinker.x, brooderProps.drinker.z)),
    // The hatch is modelled across x with its ramps along z; the shared fence runs along z.
    part(henHatchData, at(henHatch.at.x, henHatch.at.z, Math.PI / 2)),
  ]
}

/**
 * A soft disc of warm light, brightest in the middle: vertex colours added to
 * what is under them, so it needs no texture and no real light.
 */
function buildGlow(): THREE.Mesh {
  const geometry = new THREE.CircleGeometry(feel.brooder.glowRadiusM, 28)
  const warm = new THREE.Color(feel.palette.lampGlow).multiplyScalar(feel.brooder.glowStrength)
  const colours = new Float32Array(geometry.getAttribute('position').count * 3)
  // Vertex 0 is the middle; the rest are the rim.
  colours.set([warm.r, warm.g, warm.b], 0)
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })
  const glow = new THREE.Mesh(geometry, material)
  glow.rotation.x = -Math.PI / 2
  glow.position.set(underLamp.x, feel.brooder.glowHeightM, underLamp.z)
  glow.name = 'brooder-glow'
  glow.renderOrder = 1
  return glow
}

export function buildBrooder(detail?: SculptDetail): BrooderBuild {
  const furniture = mergeSculpts(stillParts(detail))
  furniture.name = 'brooder'
  const root = grp(0, 0, 0, furniture)

  const crumbs = sculptMesh(chickFeed as unknown as SculptData)
  crumbs.position.set(brooderLayout.troughPos.x, 0, brooderLayout.troughPos.z)
  const feed = grp(0, 0, 0, crumbs)
  feed.visible = false
  root.add(feed)
  // The chicks drink from the drinker, which is always full: the brooder has
  // no water job. An empty stand-in keeps the shape of a pen's trough.
  const water = new THREE.Mesh(new THREE.BufferGeometry())
  water.visible = false

  const glow = buildGlow()
  root.add(glow)
  return {
    root,
    feeder: { root, feed, water, setResidentCount: () => {} },
    glow,
    setLit: (lit) => {
      glow.visible = lit
    },
  }
}
