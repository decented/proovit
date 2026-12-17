/**
 * The farm radio (N-84): a little round radio on an upturned crate in front
 * of the farm office, there only once the day's jobs are done. Built from
 * soft primitives in the farm's colours, it is an interactable like any
 * other (walk up or tap it, and the contextual button offers it), and while
 * it stands it has an avoidance circle so the keeper walks round it.
 *
 * The world owns one and shows or hides it; the shell decides when.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import type { InteractablesSystem } from './interactables'
import type { ObstacleCircle } from './layout'
import { mat, P, shade } from './palette'

export class FarmRadio {
  readonly group = new THREE.Group()
  private readonly geometries: THREE.BufferGeometry[] = []
  private shown = false
  /** Where it stands: its home spot, unless something was placed there first. */
  private at: { x: number; z: number } = { ...feel.radio.at }

  constructor(scene: THREE.Object3D) {
    const r = feel.radio
    this.group.name = 'farm-radio'
    this.group.position.set(r.at.x, 0, r.at.z)
    this.group.rotation.y = r.yaw
    this.group.visible = false
    this.build()
    scene.add(this.group)
  }

  get visible(): boolean {
    return this.shown
  }

  /** Show or hide it, registering it as an interactable while it stands. */
  setVisible(on: boolean, interactables: InteractablesSystem | null): void {
    if (on === this.shown) return
    this.shown = on
    this.group.visible = on
    if (!interactables) return
    if (on) {
      interactables.register({
        id: 'radio',
        object: this.group,
        rangeM: feel.radio.interactRangeM,
        anchorHeightM: feel.radio.anchorHeightM,
      })
    } else {
      interactables.unregister('radio')
    }
  }

  /** Stand somewhere else (its home spot is taken by a placed item). */
  moveTo(p: { x: number; z: number }): void {
    this.at = { x: p.x, z: p.z }
    this.group.position.set(p.x, 0, p.z)
  }

  /** Its avoidance circle while it stands; none while it is hidden. */
  obstacles(): ObstacleCircle[] {
    if (!this.shown) return []
    return [{ x: this.at.x, z: this.at.z, r: feel.radio.obstacleRadiusM }]
  }

  dispose(): void {
    this.group.removeFromParent()
    for (const g of this.geometries) g.dispose()
    this.geometries.length = 0
  }

  private mesh(geo: THREE.BufferGeometry, hex: string): THREE.Mesh {
    this.geometries.push(geo)
    const m = new THREE.Mesh(geo, mat(hex))
    m.castShadow = true
    return m
  }

  private build(): void {
    const crateH = 0.46
    // The crate: a wooden box with two darker slats round it.
    const crate = this.mesh(new THREE.BoxGeometry(0.92, crateH, 0.56), P.woodLight)
    crate.position.y = crateH / 2
    this.group.add(crate)
    for (const y of [0.12, 0.32]) {
      const slat = this.mesh(new THREE.BoxGeometry(0.94, 0.05, 0.58), P.woodDark)
      slat.position.y = y
      this.group.add(slat)
    }

    // The radio: a rounded body lying on its side, a cream speaker, two knobs,
    // a carrying handle and an aerial with a ball on the end.
    const radio = new THREE.Group()
    radio.position.y = crateH
    // A touch larger than life, so it reads from the play camera.
    radio.scale.setScalar(1.3)
    this.group.add(radio)
    const bodyR = 0.16
    const body = this.mesh(new THREE.CapsuleGeometry(bodyR, 0.3, 6, 16), P.barnRed)
    body.rotation.z = Math.PI / 2
    body.scale.set(1, 1, 0.72)
    body.position.y = bodyR
    radio.add(body)

    const front = bodyR * 0.72
    const speaker = this.mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 20), P.uiPanel)
    speaker.rotation.x = Math.PI / 2
    speaker.position.set(-0.09, bodyR, front)
    radio.add(speaker)
    const centre = this.mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.035, 12), shade(P.uiPanel, 0.8))
    centre.rotation.x = Math.PI / 2
    centre.position.set(-0.09, bodyR, front + 0.01)
    radio.add(centre)
    for (const [x, y] of [[0.14, bodyR + 0.04], [0.14, bodyR - 0.06]] as const) {
      const knob = this.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 12), P.woodDark)
      knob.rotation.x = Math.PI / 2
      knob.position.set(x, y, front + 0.01)
      radio.add(knob)
    }

    const handle = this.mesh(new THREE.TorusGeometry(0.13, 0.02, 8, 18, Math.PI), P.woodDark)
    handle.position.y = bodyR * 2 - 0.02
    radio.add(handle)

    const aerial = this.mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), shade(P.uiPanel, 0.6))
    aerial.position.set(0.2, bodyR * 2 + 0.12, -0.04)
    aerial.rotation.z = -0.45
    radio.add(aerial)
    const tip = this.mesh(new THREE.SphereGeometry(0.022, 10, 8), P.barnRed)
    tip.position.set(0.27, bodyR * 2 + 0.27, -0.04)
    radio.add(tip)
  }
}
