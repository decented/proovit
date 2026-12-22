import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildChicken, buildCockerel } from '../models/animals'
import type { AnimalMode } from './motion'

const dt = 1 / 60
const sides = ['L', 'R'] as const

function walkSamples(build: typeof buildChicken, speed: number, turn: 'steady' | 'corner' | 'reverse', ramp: boolean) {
  const rig = build(0)
  new THREE.Scene().add(rig.root)
  const frames: { mode: AnimalMode; feet: THREE.Vector3[]; soles: THREE.Vector3[] }[] = []
  for (let i = 0; i < 660; i++) {
    const t = i * dt
    const moving = (t >= 1 && t < 4) || (t >= 6 && t < 9)
    const pace = !moving ? 0 : ramp ? Math.min(1, (t - (t < 5 ? 1 : 6)) / .28, ((t < 5 ? 4 : 9) - t) / .28) : 1
    const heading = turn === 'corner' ? Math.min(1, Math.max(0, (t - 2) / 1.2)) * Math.PI * .46
      : turn === 'reverse' && t >= 2 ? Math.PI : 0
    const yaw = turn === 'reverse' ? rig.root.rotation.y + (heading - rig.root.rotation.y) * (1 - Math.exp(-dt / .12)) : heading
    const mode = moving ? 'walk' : t >= 9 ? 'eat' : 'idle'
    rig.root.rotation.y = yaw
    rig.root.position.x += Math.sin(heading) * speed * pace * dt
    rig.root.position.z += Math.cos(heading) * speed * pace * dt
    rig.motion.update(dt, mode, false, moving ? speed / .7 * .85 * pace : .85)
    rig.root.updateMatrixWorld(true)
    const feet = sides.map(side => rig.sculpt.bone['foot' + side]!.getWorldPosition(new THREE.Vector3()))
    const soles = sides.map(side => rig.sculpt.bone['foot' + side]!.localToWorld(new THREE.Vector3(0, -.024, .032)))
    frames.push({ mode, feet, soles })
  }
  return frames
}

describe('ChickenMotion contact at 60Hz', () => {
  it.each([
    ['hen wandering', buildChicken, .7, 'corner', false],
    ['hen easing to stop', buildChicken, .7, 'corner', true],
    ['hen going to feed', buildChicken, 1.19, 'corner', false],
    ['hen turning back', buildChicken, .7, 'reverse', false],
    ['cockerel wandering', buildCockerel, .7, 'steady', false],
  ] as const)('%s keeps planted feet while the body moves and settles', (label, build, speed, turn, ramp) => {
    const frames = walkSamples(build, speed, turn, ramp)
    const down = (y: number) => Math.abs(y - .03) < .004
    const drifts: number[] = [], excursions: number[] = [], soles: number[] = []
    const maxLift = [0, 0]
    for (let k = 0; k < 2; k++) {
      let contactStart: THREE.Vector3 | undefined
      for (let i = 1; i < frames.length; i++) {
        const walkingOrSettling = i >= 60 && i <= 260 || i >= 360 && i <= 560
        if (!walkingOrSettling) {
          contactStart = undefined
          continue
        }
        const foot = frames[i]!.feet[k]!, prev = frames[i - 1]!.feet[k]!
        maxLift[k] = Math.max(maxLift[k]!, foot.y - .03)
        if (!down(foot.y) || !down(prev.y)) {
          contactStart = undefined
          continue
        }
        contactStart ??= prev
        drifts.push(Math.hypot(foot.x - prev.x, foot.z - prev.z))
        excursions.push(Math.hypot(foot.x - contactStart.x, foot.z - contactStart.z))
        const sole = frames[i]!.soles[k]!, prevSole = frames[i - 1]!.soles[k]!
        soles.push(Math.hypot(sole.x - prevSole.x, sole.z - prevSole.z))
      }
    }
    drifts.sort((a, b) => a - b)
    const p95 = drifts[Math.floor(drifts.length * .95)]!
    expect(drifts.length).toBeGreaterThan(280)
    expect(p95).toBeLessThan(.001)
    expect(Math.max(...drifts)).toBeLessThan(.006)
    expect(Math.max(...excursions)).toBeLessThan(.008)
    expect(Math.max(...soles)).toBeLessThan(.007)
    expect(maxLift[0]).toBeGreaterThan(.025)
    expect(maxLift[1]).toBeGreaterThan(.025)
  })

  it('rests when blocked, then resumes and honours reduced motion', () => {
    const rig = buildChicken(0)
    new THREE.Scene().add(rig.root)
    const foot = (side: typeof sides[number]) =>
      rig.sculpt.bone['foot' + side]!.getWorldPosition(new THREE.Vector3())
    for (let i = 0; i < 40; i++) {
      rig.root.position.z += .7 * dt
      rig.motion.update(dt, 'walk')
    }
    // The actor can remain in its walking state for a few moments at a
    // fence. During the final frames neither foot should take a step.
    for (let i = 0; i < 50; i++) rig.motion.update(dt, 'walk')
    const settled = sides.map(foot)
    for (let i = 0; i < 12; i++) rig.motion.update(dt, 'walk')
    for (let i = 0; i < 2; i++) expect(settled[i]!.distanceTo(foot(sides[i]!))).toBeLessThan(.008)
    const departure = sideFootHeight(rig)
    for (let i = 0; i < 9; i++) {
      rig.root.position.z += .7 * dt
      rig.motion.update(dt, 'walk')
    }
    expect(Math.max(...sideFootHeight(rig)) - Math.max(...departure)).toBeGreaterThan(.015)
    for (let i = 0; i < 60; i++) rig.motion.update(dt, 'walk', true)
    const held = sideFootHeight(rig)
    for (let i = 0; i < 30; i++) {
      rig.root.position.z += .7 * dt
      rig.motion.update(dt, 'walk', true)
      expect(sideFootHeight(rig)).toEqual(held)
    }
  })

  it.each([buildChicken, buildCockerel])('plants the feet through eating and pecking while retaining a one-foot scratch', build => {
    const rig = build(0)
    new THREE.Scene().add(rig.root)
    const rest = sides.map(side => rig.sculpt.bone['foot' + side]!.getWorldPosition(new THREE.Vector3()))
    const head = rig.sculpt.bone.head!
    let lowHead = Infinity, highHead = -Infinity, scratching = false
    for (let i = 1; i <= 600; i++) {
      // Eating moves the body forward to reach its food. There must be no
      // returning slide when she swallows, pauses, or pecks at the ground.
      const mode = i < 180 ? 'eat' : 'idle'
      rig.motion.update(dt, mode)
      head.updateWorldMatrix(true, false)
      lowHead = Math.min(lowHead, head.getWorldPosition(new THREE.Vector3()).y)
      highHead = Math.max(highHead, head.getWorldPosition(new THREE.Vector3()).y)
      const displacement = sides.map((side, k) =>
        rig.sculpt.bone['foot' + side]!.getWorldPosition(new THREE.Vector3()).distanceTo(rest[k]!))
      expect(Math.min(...displacement)).toBeLessThan(.002)
      if (i < 440) expect(Math.max(...displacement)).toBeLessThan(.002)
      else scratching ||= Math.max(...displacement) > .025
    }
    expect(highHead - lowHead).toBeGreaterThan(.08)
    expect(scratching).toBe(true)
  })
})

function sideFootHeight(rig: ReturnType<typeof buildChicken>) {
  return sides.map(side => rig.sculpt.bone['foot' + side]!.getWorldPosition(new THREE.Vector3()).y)
}
