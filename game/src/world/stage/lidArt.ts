/**
 * Container lids — a clear pane in a wooden frame, hinged along the back.
 *
 * A crate that is shut still has to be counted, so the lid is a pane you can see
 * through (a faint veil, nothing opaque over the pieces), framed in wood (a
 * bent hoop for a pail) with a brass handle at the front. It drops from a raised hinge; the same lid shuts a
 * crate, a pail or an egg tray.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import { onMaterialsDisposed } from '../palette'
import { sculptMesh, type SculptData } from '../sculpt'
import lidRect from '../sculpt/data/lidRect.json'
import lidRound from '../sculpt/data/lidRound.json'
import { CRATE_W } from './vesselArt'
import type { LidHandle } from './payoffScenes'

export type LidShape = 'rect' | 'round'

/** The two frames, with the size each is modelled at in `art/rooms.py`. */
const FRAMES: Record<LidShape, { data: unknown; w: number; d: number }> = {
  rect: { data: lidRect, w: CRATE_W * 0.99, d: CRATE_W * 0.7 * 0.99 },
  round: { data: lidRound, w: 1.26, d: 1.26 },
}

let paneMaterial: THREE.MeshLambertMaterial | null = null
const panes = new Map<LidShape, THREE.BufferGeometry>()

onMaterialsDisposed(() => {
  paneMaterial?.dispose()
  paneMaterial = null
  for (const g of panes.values()) g.dispose()
  panes.clear()
})

function clear(): THREE.MeshLambertMaterial {
  paneMaterial ??= new THREE.MeshLambertMaterial({
    color: new THREE.Color('#f6f1e4'),
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  })
  return paneMaterial
}

/** The clear pane inside a frame, hinged at the origin like the frame. */
function paneGeometry(shape: LidShape): THREE.BufferGeometry {
  let g = panes.get(shape)
  if (!g) {
    const { w, d } = FRAMES[shape]
    g = shape === 'round' ? new THREE.CylinderGeometry(w / 2 - 0.03, w / 2 - 0.03, 0.012, 32) : new THREE.BoxGeometry(w - 0.11, 0.012, d - 0.11)
    g.translate(0, 0.017, d / 2)
    panes.set(shape, g)
  }
  return g
}

export class ContainerLid implements LidHandle {
  readonly pivot = new THREE.Group()
  /** 0 up, 1 shut. */
  amount = 0

  constructor(shape: LidShape, w: number, d: number, hingeZ: number, y: number) {
    this.pivot.name = 'lid'
    this.pivot.position.set(0, y, hingeZ)
    const made = FRAMES[shape]
    const frame = sculptMesh(made.data as SculptData)
    const veil = new THREE.Mesh(paneGeometry(shape), clear())
    for (const part of [frame, veil]) part.scale.set(w / made.w, 1, d / made.d)
    // A shadow from the frame would fall across the pieces being counted.
    frame.castShadow = false
    // The pane draws after the pieces it covers.
    veil.renderOrder = 2
    // A lid is to be looked through: nothing is picked, or lined up on, through it.
    frame.raycast = () => {}
    veil.raycast = () => {}
    this.pivot.add(frame, veil)
    this.set(0)
  }

  set(closed: number): void {
    const u = Math.min(1, Math.max(0, closed))
    this.amount = u
    this.pivot.visible = u > 0.001
    this.pivot.rotation.x = -feel.payoff.lid.crateRaiseRad * (1 - u)
    // It comes into being a little smaller, and settles to size as it drops.
    this.pivot.scale.setScalar(0.7 + 0.3 * Math.min(1, u * 4))
  }
}
