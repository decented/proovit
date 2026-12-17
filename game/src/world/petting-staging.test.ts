/**
 * Petting stands the pair right (N-83): the animal that comes to be stroked
 * stops at a stand-off in front of the keeper, not inside them and not out of
 * reach. Measured on the real models: no vertex of the animal inside the
 * keeper's chest or head, at every point of the stroke (including the small
 * step in the keeper may take), and the palm reaches the rail along all of it.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { feel } from '@tuning/index'
import { AnimalActor } from './animals'
import { habitatById } from './layout'
import { buildKeeper, type KeeperRig } from './models/characters'
import { Rail, stagePetting, handSideFor } from './pettingScene'
import { bodyShapeOf, insideBody, reach } from './reach'
import { skinProbe } from './sculpt'

const SPECIES = [
  ['goat', 'goat-pen'], ['sheep', 'sheep-meadow'], ['donkey', 'donkey-paddock'],
  ['chicken', 'chicken-coop'], ['cockerel', 'chicken-coop'], ['duck', 'duck-pond'],
  ['rabbit', 'rabbit-run'], ['guinea-pig', 'guinea-garden'],
] as const

function pose(rig: KeeperRig, mode: 'idle' | 'crouch'): void {
  for (let i = 0; i < 12; i++) rig.motion.update(1, mode, true)
}

function setup(species: string, habitatId: string) {
  const habitat = habitatById.get(habitatId)!
  const staging = stagePetting(habitat, species, false)
  const actor = new AnimalActor({ animalId: species + '-p', speciesId: species, name: 'P', mood: 'content', fedToday: true }, habitat, 0)
  actor.pos = { ...staging.animal.at }
  actor.yaw = staging.animal.yaw
  actor.place()
  actor.rig.root.rotation.y = actor.yaw
  // Settled and being petted, as it is when the hand is on it.
  for (let i = 0; i < 12; i++) actor.rig.motion.update(1, 'petted', true, 0.85)
  actor.rig.root.updateMatrixWorld(true)
  const rail = new Rail(actor, staging.side)
  rail.refresh()
  const keeper = buildKeeper()
  pose(keeper, staging.pose === 'crouch' ? 'crouch' : 'idle')
  return { staging, actor, rail, keeper }
}

/** Animal vertices inside the keeper's chest or head, with the keeper at `at` facing `yaw`. */
function inside(keeper: KeeperRig, at: { x: number; z: number }, yaw: number, actor: AnimalActor): number {
  keeper.root.position.set(at.x, 0.02, at.z)
  keeper.root.rotation.y = yaw
  keeper.root.updateMatrixWorld(true)
  const shape = bodyShapeOf(keeper)
  const probe = skinProbe(actor.rig.sculpt)
  const n = probe.geometry.getAttribute('position').count
  const v = new THREE.Vector3()
  let hits = 0
  for (let i = 0; i < n; i++) {
    probe.at(i, v)
    if (insideBody(shape, keeper.body.worldToLocal(v), 0)) hits++
  }
  return hits
}

describe('petting stands the pair right', () => {
  it.each(SPECIES)('%s: the keeper is clear of the animal and reaches the whole rail', (species, habitatId) => {
    const { staging, actor, rail, keeper } = setup(species, habitatId)
    const p = feel.petting
    const side = handSideFor(staging)
    const palm = new THREE.Vector3()
    const report: string[] = []
    for (const s of [0, 0.25, 0.5, 0.75, 1]) {
      rail.at(s, palm)
      palm.y += p.handContactM
      const stand = { x: staging.keeper.at.x + staging.shuffle.x * s, z: staging.keeper.at.z + staging.shuffle.z * s }
      const yaw = Math.atan2(palm.x - stand.x, palm.z - stand.z) + staging.keeper.face
      expect(inside(keeper, stand, yaw, actor), `${species} at ${s}: animal inside the keeper`).toBe(0)
      const short = reach(keeper, side, palm, p.armStretchMax)
      report.push(`${s}:${short.toFixed(3)}`)
      // The keeper may step in this far to close the gap, and must still be clear when it does.
      expect(short, `${species} at ${s}: out of reach (${report.join(' ')})`).toBeLessThan(p.stepInMaxM)
      const dx = palm.x - stand.x, dz = palm.z - stand.z, d = Math.hypot(dx, dz) || 1
      const stepped = { x: stand.x + (dx / d) * short, z: stand.z + (dz / d) * short }
      expect(inside(keeper, stepped, yaw, actor), `${species} at ${s}: stepped into the animal`).toBe(0)
    }
  })
})
