/**
 * The farm's animals: sculpted models (`art/animals.py`) with bones, wrapped
 * in a rig whose named parts the rest of the game can hold on to. How each one
 * moves lives in `sculpt/motion.ts`.
 */

import type * as THREE from 'three'
import { sculptMesh, sculptRig, type SculptData, type SculptRig } from '../sculpt'
import {
  ChickenMotion,
  DonkeyMotion,
  DuckMotion,
  GuineaPigMotion,
  QuadMotion,
  RabbitMotion,
  SheepMotion,
  type AnimalMotion,
} from '../sculpt/motion'
import chickenData from '../sculpt/data/chicken.json'
import chickData from '../sculpt/data/chick.json'
import cockerelData from '../sculpt/data/cockerel.json'
import donkeyData from '../sculpt/data/donkey.json'
import duckData from '../sculpt/data/duck.json'
import goatData from '../sculpt/data/goat.json'
import guineaPigData from '../sculpt/data/guinea-pig.json'
import rabbitData from '../sculpt/data/rabbit.json'
import sheepData from '../sculpt/data/sheep.json'

export interface AnimalRig {
  root: THREE.Group
  /** Pivot used for head bob / peck / eat dips. */
  head: THREE.Group
  ears: THREE.Object3D[]
  legs: THREE.Object3D[]
  tail: THREE.Object3D | null
  /** Resting y of the body group (idle bob oscillates around it). */
  body: THREE.Group
  /** World-space height for emote billboards. */
  emoteHeight: number
  /** A neck below the head, where the animal has one to stretch. */
  neck?: THREE.Object3D
  /** The model itself: the parts above are its bones. */
  sculpt: SculptRig
  /** Every animal moves itself. */
  motion: AnimalMotion
}

/** Which bones stand for the parts of a rig. */
interface Parts { neck?: string; ears?: readonly string[]; legs: readonly string[]; tail?: string }
const QUAD: Parts = { neck: 'neck', ears: ['earL', 'earR'], legs: ['legFL', 'legFR', 'legBL', 'legBR'], tail: 'tail' }
const BIRD: Parts = { neck: 'neck', legs: ['legL', 'legR'], tail: 'tail' }

function rig(
  json: unknown,
  variant: number,
  emoteHeight: number,
  parts: Parts,
  Motion: new (rig: SculptRig, data: SculptData) => AnimalMotion,
): AnimalRig {
  const data = json as SculptData
  const sculpt = sculptRig(data, { coat: variant })
  const b = (name: string): THREE.Group => sculpt.bone[name] as unknown as THREE.Group
  return {
    root: sculpt.root,
    body: b('body'),
    head: b('head'),
    ...(parts.neck ? { neck: b(parts.neck) } : {}),
    ears: (parts.ears ?? []).map(b),
    legs: parts.legs.map(b),
    tail: parts.tail ? b(parts.tail) : null,
    emoteHeight,
    sculpt,
    motion: new Motion(sculpt, data),
  }
}

export const buildGoat = (variant: number): AnimalRig => rig(goatData, variant, 1.6, QUAD, QuadMotion)
export const buildRabbit = (variant: number): AnimalRig => rig(rabbitData, variant, 0.95, { ...QUAD, neck: 'chest' }, RabbitMotion)
export const buildChicken = (variant: number): AnimalRig => rig(chickenData, variant, 0.85, BIRD, ChickenMotion)
/** The hen house's one cockerel: the hen's bones and ways, a taller bird. */
export const buildCockerel = (variant: number): AnimalRig => rig(cockerelData, variant, 1.1, BIRD, ChickenMotion)
export const buildDuck = (variant: number): AnimalRig => rig(duckData, variant, 0.8, BIRD, DuckMotion)
const buildSheep = (variant: number): AnimalRig => rig(sheepData, variant, 1.21, QUAD, SheepMotion)
const buildDonkey = (variant: number): AnimalRig => rig(donkeyData, variant, 1.55, QUAD, DonkeyMotion)
const buildGuineaPig = (variant: number): AnimalRig =>
  rig(guineaPigData, variant, 0.49, { ears: QUAD.ears!, legs: QUAD.legs }, GuineaPigMotion)

/**
 * THE registration point for animal models: `AnimalDef.modelId` keys into
 * this map (modelId === speciesId by convention, which is what the world
 * layer dispatches on). Add a species by registering its builder here — the
 * README extension guide ("copy `duck`") points at this map.
 */
export const animalModelBuilders: Map<string, (variant: number) => AnimalRig> = new Map([
  ['goat', buildGoat],
  ['rabbit', buildRabbit],
  ['chicken', buildChicken],
  ['cockerel', buildCockerel],
  ['duck', buildDuck],
  ['sheep', buildSheep],
  ['donkey', buildDonkey],
  ['guinea-pig', buildGuineaPig],
])

export function buildAnimal(modelId: string, variant: number): AnimalRig {
  const builder = animalModelBuilders.get(modelId)
  if (builder) return builder(variant)
  // Unknown model id (species registered before its model ships): render a
  // readable scaled stand-in silhouette rather than crashing.
  const standIn = buildChicken(variant)
  standIn.root.scale.setScalar(1.15)
  return standIn
}

/** The chick's still model, which the brooder draws ten times in one call. */
export const chickModel = chickData as unknown as SculptData

/** One chick on its own (the gallery, the job pictures). */
export function buildChick(): THREE.Mesh {
  return sculptMesh(chickModel)
}
