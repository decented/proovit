/**
 * Petting in the world, headless (N-52). The Three.js side (pettingScene.ts)
 * draws the hand on its rail; this owns the numbers: where along the rail the
 * hand is, how it trails the pointer, and when a stroke has been given.
 *
 * The rail runs from 0 (the head) to 1 (along the back). The hand trails the
 * pointer, eased and with a speed cap, so a frantic scribble still shows a
 * slow, gentle stroke. A stroke is counted by the distance the hand travels
 * while in contact — never by speed, never by direction.
 */
import { createRng } from '@core/rng'
import { feel } from '@tuning/index'

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/**
 * One frame of the hand following its target along the rail. Eased towards
 * the target, never faster than `speedMps` over a rail `lengthM` long.
 */
export function stepHand(
  at: number,
  target: number,
  dt: number,
  lengthM: number,
  speedMps: number = feel.petting.handSpeedMps,
  followPerS: number = feel.petting.handFollowPerS,
): number {
  const gap = clamp01(target) - at
  const eased = gap * (1 - Math.exp(-followPerS * dt))
  const cap = (speedMps * dt) / Math.max(1e-6, lengthM)
  return clamp01(at + Math.max(-cap, Math.min(cap, eased)))
}

/** Counts strokes by the distance the hand travels while it touches the coat. */
export class StrokeCounter {
  private travelled = 0
  strokes = 0

  constructor(private readonly strokeM: number) {}

  get strokeLength(): number {
    return this.strokeM
  }

  /**
   * The hand moved `distanceM` (either way along the rail). Returns true
   * when that completes a stroke. Out of contact, nothing counts.
   */
  move(distanceM: number, inContact: boolean): boolean {
    if (!inContact) return false
    this.travelled += Math.abs(distanceM)
    if (this.travelled + 1e-9 < this.strokeM) return false
    this.travelled = 0
    this.strokes++
    return true
  }

  /** The hand left the coat: a part-stroke does not carry over. */
  lift(): void {
    this.travelled = 0
  }
}

/** Where along the rail each species may keep its favourite spot. */
export const FAVOURITE_RANGES: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  // Under the chin and down the neck.
  goat: [[0.05, 0.45]],
  donkey: [[0.15, 0.55]],
  sheep: [[0.05, 0.4]],
  // The head and the back, never the belly (the rail never goes there).
  rabbit: [[0.02, 0.25], [0.6, 0.9]],
  'guinea-pig': [[0.02, 0.25], [0.6, 0.9]],
  // The back of the neck and between the wings.
  chicken: [[0.2, 0.75]],
  cockerel: [[0.2, 0.75]],
  duck: [[0.25, 0.8]],
}

/** Each animal likes one part of the rail a little more, seeded by its id. */
export function favouriteSpot(animalId: string, speciesId: string): number {
  const ranges = FAVOURITE_RANGES[speciesId] ?? [[0.3, 0.7] as const]
  const rng = createRng(animalId, 'favourite-spot')
  const [lo, hi] = ranges[Math.floor(rng.next() * ranges.length) % ranges.length]!
  return lo + (hi - lo) * rng.next()
}

/** How close the hand is to the favourite spot: 1 on it, 0 outside its radius. */
export function nearFavourite(hand: number, favourite: number, radius: number = feel.petting.favouriteRadius): number {
  const d = Math.abs(hand - favourite)
  return d >= radius ? 0 : 1 - d / radius
}

/**
 * A pointer drag, turned into a move along the rail: only the part of the
 * drag that runs the way the rail runs on screen counts, scaled by how long
 * the rail looks there. Dragging anywhere on the canvas works.
 */
export function dragAlongRail(
  dx: number,
  dy: number,
  rail: { x: number; y: number },
): number {
  const len2 = rail.x * rail.x + rail.y * rail.y
  if (len2 < 1) return 0
  return (dx * rail.x + dy * rail.y) / len2
}
