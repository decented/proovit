/**
 * Animal behaviour views. Animals are the emotional centre of the game:
 * they wander their habitat, bob/twitch/peck, come to the trough and eat
 * when a chore outcome shows, and — unconditionally — greet the keeper when
 * near (motivation brief D3/D6: affection is never contingent on anything).
 * Mood drives emotes; sound is emitted via a hook, never played here.
 */

import * as THREE from 'three'
import { createRng } from '@core/rng'
import type { Rng } from '@core/types'
import type { AnimalView } from './contract'
import { feel } from '@tuning/index'
import { relaxCrowd, type CrowdMember } from './crowd'
import { EmoteSystem, type EmoteKind } from './emotes'
import {
  clampToHabitat,
  propsInside,
  fullFarm,
  henHatch,
  fenceObstacles,
  feedingPlace,
  insideHabitat,
  type HabitatLayout,
  type ObstacleCircle,
  type Pt,
} from './layout'
import { buildAnimal, type AnimalRig } from './models/animals'
import { angleLerp, dist, resolveCollisions, smoothingK, stepBy, stepToward, withoutEnclosing } from './steering'
import { worldFeel } from './worldFeel'

const MOOD_EMOTE: Record<string, EmoteKind> = {
  content: 'note',
  curious: 'question',
  peckish: 'food',
  happy: 'heart',
  // A pen's own mood (N-53): nothing over a mopey head, a note once it is all done.
  cheerful: 'note',
}

/**
 * The pen's mood as a number, -1 mopey to 1 cheerful, one even step for each
 * job done (`lift`). Moods from before pens had moods read as neither.
 */
export function spiritsFor(view: Pick<AnimalView, 'mood' | 'lift'>): number {
  if (view.mood !== 'mopey' && view.mood !== 'perking' && view.mood !== 'cheerful') return 0
  const lift = view.lift ?? (view.mood === 'mopey' ? 0 : view.mood === 'cheerful' ? 1 : 0.5)
  return Math.min(1, Math.max(-1, lift * 2 - 1))
}

type AnimalMode = 'idle' | 'wander' | 'toTrough' | 'eating' | 'greeting' | 'petting'

/** How an animal comes to be petted (N-52), set by the petting scene. */
export interface PetStaging {
  /** Where it walks up to, to sniff the offered hand. */
  meet: Pt
  /** Where it settles to be petted: beside the keeper, or on their lap. */
  at: Pt
  /** Its facing once settled. */
  yaw: number
  /** The height it settles at: 0 on the ground, the lap when held. */
  y: number
  /** The keeper's offered hand, which it sniffs first. */
  hand: Pt
}
export type PetStage = 'approach' | 'sniff' | 'petted'

/** How high the hatch's sill stands, and how far its ramps reach either side. */
const HATCH_SILL = 0.26
const HATCH_RAMP = Math.abs(henHatch.at.x - henHatch.coopSide.x)

/** No one else about. */
const NOBODY: readonly ObstacleCircle[] = []

/** How big an animal's body is, against other bodies (N-83). */
export function animalRadius(speciesId: string): number {
  return feel.movement.animalRadiusM[speciesId] ?? feel.movement.animalRadiusDefaultM
}

/**
 * The mother hen's visits to her chicks (progression slice 2): a while in the
 * hen house, then through her hatch into the brooder for a while, sometimes
 * settling over the chicks under the lamp, then home again.
 */
interface MotherVisits {
  /** Counting down to the next crossing. */
  timer: number
  /** Settled under the lamp for this much longer. */
  settled: number
}

/** Exported for headless behaviour tests (world-behaviour.test.ts). */
export class AnimalActor {
  readonly rig: AnimalRig
  view: AnimalView
  readonly habitat: HabitatLayout
  /** Where it is just now: its own pen, or (the mother hen) the brooder. */
  area: HabitatLayout
  /** Waypoints through the hatch or back from the pond bank. */
  private route: Pt[] = []
  private visits: MotherVisits | null = null
  pos: Pt
  yaw: number
  mode: AnimalMode = 'idle'
  private feeding: ReturnType<typeof feedingPlace>
  private wanderTarget: Pt | null = null
  /** How long this walk has gone on, and since it last got nearer (N-83). */
  private walkFor = 0
  private walkBest = Infinity
  private walkSince = 0
  /** Its body against other bodies, and against fences and props. */
  readonly bodyRadius: number
  readonly sceneryRadius: number
  private modeTimer: number
  private emoteTimer: number
  private greetCooldown = 0
  private eatTimer = 0
  private happyFor = 0
  /** The pen's mood as shown, easing towards the pen's jobs (N-53). */
  spirits = 0
  /** The farm is on screen: a burst of joy waits until someone can see it. */
  onStage = true
  private joyPending = false
  private joyDelay = 0
  private joyRun = false
  private huffTimer: number
  rootY = 0
  private petting: (PetStaging & { stage: PetStage; timer: number; offered: boolean }) | null = null
  private readonly rng: Rng
  /**
   * Stable per-instance animation phase, drawn ONCE at spawn. Never call
   * rng.next() in the per-frame path: a fresh draw per frame turns the
   * bob/walk sine into noise AND makes behaviour timers frame-rate-dependent.
   */
  private readonly phaseOffset: number

  constructor(view: AnimalView, habitat: HabitatLayout, index: number, private readonly plan = fullFarm) {
    this.view = view
    this.habitat = habitat
    this.area = habitat
    this.rng = createRng(view.animalId, 'actor')
    this.phaseOffset = this.rng.next() * Math.PI * 2
    // AnimalView carries speciesId only; modelId === speciesId by convention
    // (AnimalDef), so this keys straight into `animalModelBuilders` — the
    // registration point in models/animals.ts.
    this.rig = buildAnimal(view.speciesId, index)
    this.bodyRadius = animalRadius(view.speciesId)
    this.sceneryRadius = Math.min(this.bodyRadius, feel.movement.animalSceneryRadiusMaxM)
    // Start each animal somewhere else in its cycle.
    this.rig.motion.update(this.phaseOffset * 3, 'idle')
    this.feeding = feedingPlace(habitat, 0, 1)
    this.pos = clampToHabitat(habitat, {
      x: habitat.center.x + (this.rng.next() * 2 - 1) * habitat.halfW,
      z: habitat.center.z + (this.rng.next() * 2 - 1) * habitat.halfD,
    })
    this.yaw = this.rng.next() * Math.PI * 2
    this.rig.root.position.set(this.pos.x, 0, this.pos.z)
    this.rig.root.rotation.y = this.yaw
    const idle = worldFeel.animalIdle
    this.modeTimer = lerpRange(idle.pauseSecondsRange, this.rng.next())
    this.rng.next() // a spare draw, kept so every animal still settles where it always has
    this.emoteTimer = lerpRange(idle.emoteIntervalSRange, this.rng.next())
    this.spirits = spiritsFor(view)
    this.rig.motion.spirits = this.spirits
    this.huffTimer = lerpRange(feel.pens.huffIntervalSRange, hashUnit(view.animalId))
  }

  /**
   * This hen is the mother of the brood (or no longer has one to visit). A
   * mother out in the brooder when her visits end comes home through the hatch.
   */
  setMother(on: boolean): void {
    if (on && !this.visits) {
      this.visits = { timer: lerpRange(feel.brooder.motherAwaySecondsRange, this.rng.next()) * 0.5, settled: 0 }
    } else if (!on && this.visits) {
      this.visits = null
      this.comeHome()
    }
  }

  get isMother(): boolean {
    return this.visits !== null
  }

  /** In the brooder just now, settled over the chicks: where she sits. */
  settledAt(): Pt | null {
    return this.area === this.plan.brooder && this.visits && this.visits.settled > 0 && this.route.length === 0 ? { ...this.pos } : null
  }

  /** Back through the hatch to her own pen, if she is out in the brooder. */
  private comeHome(): void {
    if (this.area === this.habitat) return
    if (this.visits) this.visits.settled = 0
    this.route = [this.plan.hatch.brooderSide, this.plan.hatch.at, this.plan.hatch.coopSide]
    this.area = this.habitat
    this.wanderTarget = null
  }

  private goToBrooder(): void {
    this.route = [this.plan.hatch.coopSide, this.plan.hatch.at, this.plan.hatch.brooderSide]
    this.area = this.plan.brooder
    this.wanderTarget = null
    this.mode = 'wander'
  }

  /** The last job for the pen is done: one burst of joy, once the farm is in view. */
  queueJoy(): void {
    this.joyPending = true
    this.joyDelay = feel.pens.joySeconds > 0 ? feel.pens.joyDelaySeconds : 0
  }

  get joyWaiting(): boolean {
    return this.joyPending
  }

  /** The petting scene takes over: walk up, sniff the hand, settle. */
  beginPetting(staging: PetStaging): void {
    this.comeHome()
    if (this.area === this.plan.pond) this.route = []
    this.petting = { ...staging, stage: 'approach', timer: 0, offered: false }
    this.mode = 'petting'
    this.happyFor = 0
    this.joyRun = false
  }

  /** The keeper is in place with a hand held out: now it can be sniffed. */
  offerHand(hand?: Pt): void {
    if (!this.petting) return
    this.petting.offered = true
    if (hand) this.petting.hand = { ...hand }
  }

  petStage(): PetStage | null {
    return this.petting?.stage ?? null
  }

  /** Petting is over: down from the lap if held, and off it ambles, content. */
  endPetting(groundAt?: Pt): void {
    if (!this.petting) return
    if (groundAt) this.pos = { ...groundAt }
    // Walk back into the water before reinstating the swimming bounds.
    if (this.area === this.plan.pond && !insideHabitat(this.area, this.pos)) {
      this.route = [clampToHabitat(this.area, this.pos, .7)]
    }
    this.petting = null
    this.rootY = 0
    this.mode = 'wander'
    this.wanderTarget = null
    this.greetCooldown = worldFeel.greet.cooldownS
    const pet = this.rig.motion.pet
    pet.lean = 0
    pet.bliss = 0
  }

  startEating(index = 0, count = 1): void {
    this.comeHome()
    this.feeding = feedingPlace(this.habitat, index, count)
    this.mode = 'toTrough'
    this.walkFor = 0
  }

  /** Where it is walking to just now, if anywhere: that spot's props are not solid to it. */
  goal(): Pt | null {
    if (this.petting) return this.petting.stage === 'approach' ? this.petting.meet : this.petting.at
    if (this.mode === 'toTrough' || this.mode === 'eating') return this.feeding.stand
    return this.mode === 'wander' ? this.wanderTarget : null
  }

  /**
   * Whether it takes part in keeping apart (N-83): not while walking the
   * hatch (the walk crosses the fence line, and it is only a moment), nor
   * while held on a lap.
   */
  get inCrowd(): boolean {
    return this.route.length === 0 && this.rootY === 0
  }

  /** How readily it gives way to another animal, by what it is doing. */
  get give(): number {
    if (this.petting) return 0
    return feel.movement.animalGive[this.mode] ?? 1
  }

  /** Being petted: it stands where the petting put it and the keeper does not shoo it. */
  get beingPetted(): boolean {
    return this.petting !== null
  }

  /** Put the model where it now is, after the crowd has eased it about. */
  place(): void {
    this.rig.root.position.set(this.pos.x, this.rootY, this.pos.z)
  }

  update(
    dt: number,
    keeperPos: Pt,
    obstacles: readonly ObstacleCircle[],
    emotes: EmoteSystem,
    reducedMotion: boolean,
    sound: ((patchId: string) => void) | null,
    _elapsed: number,
    soft: readonly ObstacleCircle[] = NOBODY,
  ): void {
    const idle = worldFeel.animalIdle
    const sr = this.sceneryRadius
    this.greetCooldown = Math.max(0, this.greetCooldown - dt)
    // The shown mood eases towards the pen's: each job done lifts it a step.
    const wanted = spiritsFor(this.view)
    const follow = feel.pens.moodFollowPerS * dt
    this.spirits += Math.max(-follow, Math.min(follow, wanted - this.spirits))
    this.rig.motion.spirits = this.spirits
    const mopey = Math.max(0, -this.spirits)
    const pace = 1 + mopey * (feel.pens.mopeyPace - 1) + Math.max(0, this.spirits) * (feel.pens.cheerfulPace - 1)

    // Finish crossing the hatch or the bank before roaming again.
    if (this.route.length > 0) {
      this.walkRoute(dt, idle.wanderSpeed * 1.3, reducedMotion)
      return
    }

    if (this.petting) {
      this.updatePetting(dt, idle.wanderSpeed, obstacles, reducedMotion, soft)
      return
    }

    // The mother hen's comings and goings, only while she is at leisure.
    if (this.visits && (this.mode === 'idle' || this.mode === 'wander') && !this.joyPending && this.happyFor === 0) {
      const v = this.visits
      v.timer -= dt
      if (v.settled > 0) v.settled = Math.max(0, v.settled - dt)
      if (v.timer <= 0) {
        if (this.area === this.habitat) {
          v.timer = lerpRange(feel.brooder.motherStaySecondsRange, this.rng.next())
          this.goToBrooder()
        } else {
          v.timer = lerpRange(feel.brooder.motherAwaySecondsRange, this.rng.next())
          this.comeHome()
        }
        // With reduced motion she is simply on the other side; otherwise the walk starts next frame.
        if (reducedMotion) this.finishRoute()
        else return
      }
    }

    // --- A sigh now and then, heard only with the keeper nearby ---
    if (mopey > 0.25 && dist(this.pos, keeperPos) < feel.pens.huffRadiusM) {
      this.huffTimer -= dt
      if (this.huffTimer <= 0) {
        this.huffTimer = lerpRange(feel.pens.huffIntervalSRange, this.rng.next())
        sound?.('mope.huff')
      }
    }

    // --- Greeting: warm, unconditional, whenever the keeper comes close ---
    const keeperNear = dist(this.pos, keeperPos) < worldFeel.greet.radiusM
    if (
      keeperNear &&
      this.greetCooldown === 0 &&
      this.mode !== 'eating' &&
      this.mode !== 'toTrough'
    ) {
      this.mode = 'greeting'
      this.modeTimer = feel.animation.animalReactSeconds
      this.greetCooldown = worldFeel.greet.cooldownS
      emotes.spawn(this.emotePosition(), 'heart')
      sound?.(worldFeel.soundPatchBySpecies[this.view.speciesId] ?? 'chicken-cluck')
    }

    switch (this.mode) {
      case 'greeting': {
        // Turn to face the keeper, lean in a touch
        const toKeeper = Math.atan2(keeperPos.x - this.pos.x, keeperPos.z - this.pos.z)
        this.yaw = angleLerp(this.yaw, toKeeper, smoothingK(0.2, dt))
        this.modeTimer -= dt
        if (this.modeTimer <= 0) {
          this.mode = 'idle'
          this.modeTimer = lerpRange(idle.pauseSecondsRange, this.rng.next()) * (1 + mopey * (feel.pens.mopeyPauseScale - 1))
        }
        break
      }
      case 'toTrough': {
        const { stand, food } = this.feeding
        const r = stepToward(this.pos, stand, idle.wanderSpeed * 1.7, dt, withoutEnclosing(stand, obstacles, sr), 0.05, sr, NOBODY, soft)
        this.pos = r.pos
        if (r.heading !== null) this.yaw = angleLerp(this.yaw, r.heading, smoothingK(0.18, dt))
        this.walkFor += dt
        // Blocked all this while (it should not be): it eats where it is.
        if (r.arrived || this.walkFor > feel.movement.animalTroughMaxSeconds) {
          this.mode = 'eating'
          this.eatTimer = feel.animation.animalEatSeconds
          this.yaw = Math.atan2(food.x - this.pos.x, food.z - this.pos.z)
        }
        break
      }
      case 'eating': {
        this.eatTimer -= dt
        if (this.eatTimer <= 0) {
          this.mode = 'idle'
          this.modeTimer = lerpRange(idle.pauseSecondsRange, this.rng.next())
        }
        break
      }
      case 'wander': {
        if (!this.wanderTarget) {
          // A mopey animal lingers by the trough or the feeder.
          const home = this.area === this.habitat
          const toTrough = home && mopey > 0.25 && this.rng.next() < feel.pens.mopeyTroughShare
          const spot = toTrough ? feedingPlace(this.habitat, 0, 1).stand : null
          // In the brooder, the mother often goes to settle over the chicks under the lamp.
          const settle = !home && this.visits !== null && this.visits.settled === 0 && this.rng.next() < feel.brooder.motherSettleShare
          const area = this.area
          this.wanderTarget = settle
            ? { x: this.plan.lamp.x - 0.15, z: this.plan.lamp.z + 0.25 }
            : clampToHabitat(area, spot
            ? { x: spot.x + (this.rng.next() * 2 - 1) * 0.9, z: spot.z + (this.rng.next() * 2 - 1) * 0.9 }
            : {
              x: area.center.x + (this.rng.next() * 2 - 1) * area.halfW,
              z: area.center.z + (this.rng.next() * 2 - 1) * area.halfD,
            }, home ? 1 : 0.6)
          if (this.visits) this.visits.settled = settle ? -1 : 0 // -1: on her way to settle
          // Never somewhere a prop stands (by the trough, say, or the lamp),
          // and a little clear of it: a spot just touching a prop would count
          // as "in" it, and that prop would stop being solid on the way.
          this.wanderTarget = resolveCollisions(this.wanderTarget, obstacles, sr + 0.05)
          this.walkFor = 0
          this.walkBest = Infinity
          this.walkSince = 0
        }
        const goal = this.wanderTarget
        const r = stepToward(this.pos, goal, idle.wanderSpeed * pace, dt, withoutEnclosing(goal, obstacles, sr), 0.4, sr, NOBODY, soft)
        this.pos = r.pos
        if (r.heading !== null) this.yaw = angleLerp(this.yaw, r.heading, smoothingK(0.12, dt))
        // Someone standing on the spot, or a crowd in the way: the stroll ends
        // here rather than pushing for ever (N-83).
        const left = dist(this.pos, goal)
        this.walkFor += dt
        if (left < this.walkBest - 0.05) {
          this.walkBest = left
          this.walkSince = 0
        } else this.walkSince += dt
        const mv = feel.movement
        if (r.arrived || this.walkSince > mv.animalStuckSeconds || this.walkFor > mv.animalWanderMaxSeconds) {
          this.wanderTarget = null
          this.mode = 'idle'
          this.modeTimer = lerpRange(idle.pauseSecondsRange, this.rng.next()) * (1 + mopey * (feel.pens.mopeyPauseScale - 1))
          // Arrived under the lamp: she settles over the chicks a while.
          if (this.visits && this.visits.settled < 0) {
            this.visits.settled = lerpRange(feel.brooder.motherSettleSecondsRange, this.rng.next())
            this.modeTimer = this.visits.settled
            this.yaw = Math.PI * 0.15
          }
        }
        break
      }
      case 'idle':
      default: {
        this.modeTimer -= dt
        if (this.modeTimer <= 0) {
          this.mode = 'wander'
          this.wanderTarget = null
        }
        break
      }
    }

    // --- Mood emotes on a gentle cadence ---
    this.emoteTimer -= dt
    if (this.emoteTimer <= 0) {
      this.emoteTimer = lerpRange(idle.emoteIntervalSRange, this.rng.next())
      const kind = MOOD_EMOTE[this.view.mood]
      if (kind) emotes.spawn(this.emotePosition(), kind)
    }

    // --- Pose/animation ---
    this.rig.root.position.set(this.pos.x, this.rootY, this.pos.z)
    this.rig.root.rotation.y = this.yaw

    // A meal lifts the pen a step; the burst of joy is only for the last job
    // done, and it waits until eating is over and the farm is on screen.
    const busy = this.mode === 'eating' || this.mode === 'toTrough'
    if (this.joyPending && !busy && this.onStage) {
      this.joyDelay -= dt
      if (this.joyDelay <= 0) {
        this.joyPending = false
        this.happyFor = feel.pens.joySeconds
        this.joyRun = !reducedMotion && this.view.speciesId === 'chicken'
        sound?.(worldFeel.soundPatchBySpecies[this.view.speciesId] ?? 'chicken-cluck')
        // The duck's joy is a splash: water flying, as well as wings.
        if (this.view.speciesId === 'duck') {
          emotes.spawn(this.emotePosition(), 'droplet')
          emotes.spawn(this.emotePosition().add(new THREE.Vector3(0.25, -0.2, 0)), 'droplet')
        }
      }
    }
    if (busy) this.happyFor = 0
    this.happyFor = Math.max(0, this.happyFor - dt)
    // A hen's joy has a little run in it.
    if (this.happyFor > 0 && this.joyRun) {
      const r = stepBy(this.pos, Math.sin(this.yaw), Math.cos(this.yaw), feel.pens.henJoyRunSpeed, dt, obstacles)
      this.pos = clampToHabitat(this.area, r.pos, 0.6)
      this.rig.root.position.set(this.pos.x, 0, this.pos.z)
    } else if (this.happyFor === 0) this.joyRun = false
    const moving = this.mode === 'wander' || this.mode === 'toTrough'
    // Settled over her chicks: fluffed down and content, as when petted.
    const brooding = this.visits !== null && this.visits.settled > 0 && this.mode === 'idle'
    const mode =
      this.happyFor > 0 ? 'happy'
      : this.mode === 'eating' ? 'eat'
      : moving ? 'walk'
      : this.mode === 'greeting' ? 'greet'
      : brooding ? 'petted'
      : 'idle'
    this.rig.motion.update(dt, mode, reducedMotion, (this.mode === 'toTrough' ? 1.25 : 0.85) * (moving ? pace : 1))
  }

  /**
   * Through the hatch or back down the bank, clear of the normal pen bounds.
   */
  private walkRoute(dt: number, speed: number, reducedMotion: boolean): void {
    if (reducedMotion) {
      this.finishRoute()
    } else {
      const next = this.route[0]!
      const dx = next.x - this.pos.x, dz = next.z - this.pos.z
      const d = Math.hypot(dx, dz)
      const move = speed * dt
      if (d <= move) {
        this.pos = { ...next }
        this.route.shift()
        if (this.route.length === 0) this.finishRoute()
      } else {
        this.pos = { x: this.pos.x + (dx / d) * move, z: this.pos.z + (dz / d) * move }
        this.yaw = angleLerp(this.yaw, Math.atan2(dx, dz), smoothingK(0.08, dt))
      }
    }
    // Up and over the sill on the ramps.
    const off = Math.abs(this.pos.x - this.plan.hatch.at.x)
    const onRamp = this.area !== this.plan.pond && Math.abs(this.pos.z - this.plan.hatch.at.z) < 0.4 && off < HATCH_RAMP
    this.rootY = onRamp && this.route.length > 0 ? HATCH_SILL * (1 - off / HATCH_RAMP) : 0
    this.rig.root.position.set(this.pos.x, this.rootY, this.pos.z)
    this.rig.root.rotation.y = this.yaw
    this.rig.motion.update(dt, this.route.length > 0 ? 'walk' : 'idle', reducedMotion, 0.9)
  }

  /** On the far side at once (reduced motion, or a walk cut short). */
  private finishRoute(): void {
    const last = this.route[this.route.length - 1]
    if (last) this.pos = { ...last }
    this.route = []
    this.rootY = 0
    this.wanderTarget = null
    // Only a stroll ends here; a walk to the trough carries on from the far side.
    if (this.mode === 'wander' || this.mode === 'idle') {
      this.mode = 'idle'
      this.modeTimer = 1
    }
  }

  /** Walk up, sniff the hand, settle beside the keeper or on their lap. */
  private updatePetting(dt: number, speed: number, obstacles: readonly ObstacleCircle[], reducedMotion: boolean, soft: readonly ObstacleCircle[]): void {
    const p = this.petting!
    const sr = this.sceneryRadius
    let mode: 'walk' | 'greet' | 'petted' | 'idle' = 'idle'
    if (p.stage === 'approach') {
      const r = stepToward(this.pos, p.meet, speed * 2, dt, withoutEnclosing(p.meet, obstacles, sr), 0.06, sr, NOBODY, soft)
      this.pos = r.pos
      if (r.heading !== null) this.yaw = angleLerp(this.yaw, r.heading, smoothingK(0.18, dt))
      mode = 'walk'
      p.timer += dt
      // A blocked walk never hangs the petting: it comes as close as it can.
      if (r.arrived || p.timer > 9) {
        p.stage = 'sniff'
        p.timer = 0
      }
    } else if (p.stage === 'sniff') {
      // The animal chooses you: a good sniff of the offered hand first.
      this.yaw = angleLerp(this.yaw, Math.atan2(p.hand.x - this.pos.x, p.hand.z - this.pos.z), smoothingK(0.12, dt))
      mode = p.offered ? 'greet' : 'idle'
      if (p.offered) p.timer += dt
      if (p.timer >= feel.petting.sniffSeconds) {
        p.stage = 'petted'
        p.timer = 0
        // Held: lifted up onto the lap in one go.
        if (p.y > 0) {
          this.pos = { ...p.at }
          this.yaw = p.yaw
          this.rootY = p.y
        }
      }
    } else {
      const r = stepToward(this.pos, p.at, speed, dt, withoutEnclosing(p.at, obstacles, sr), 0.02, sr)
      if (!r.arrived) this.pos = r.pos
      this.yaw = reducedMotion ? p.yaw : angleLerp(this.yaw, p.yaw, smoothingK(0.12, dt))
      mode = 'petted'
    }
    this.rig.root.position.set(this.pos.x, this.rootY, this.pos.z)
    this.rig.root.rotation.y = this.yaw
    this.rig.motion.update(dt, mode, reducedMotion, 0.85)
  }

  /** Geometry and material are shared; only the skeleton is this animal's own. */
  dispose(): void {
    this.rig.root.removeFromParent()
    this.rig.sculpt.mesh.skeleton.dispose()
  }

  emotePosition(): THREE.Vector3 {
    return new THREE.Vector3(this.pos.x, this.rig.emoteHeight + this.rootY, this.pos.z)
  }
}

/** A steady 0..1 from an id, so every animal sighs on its own beat. */
function hashUnit(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return ((h >>> 0) % 10007) / 10007
}

export class AnimalsSystem {
  private readonly actors = new Map<string, AnimalActor>()
  private readonly fenceByHabitat = new Map<string, ObstacleCircle[]>()
  /** Each pen's fence and props together, rebuilt when the scenery changes. */
  private readonly solidByHabitat = new Map<string, ObstacleCircle[]>()
  /** The farm's solid things (the world's live list), for the props inside each pen. */
  private scenery: readonly ObstacleCircle[] = []
  /** Where the keeper was last frame, for which way they are walking. */
  private lastKeeper: Pt | null = null
  private elapsed = 0
  soundHook: ((patchId: string) => void) | null = null

  /** Everyone standing in the farm, for the drawing detail. */
  bodies(): THREE.Object3D[] {
    return [...this.actors.values()].map((a) => a.rig.root)
  }

  constructor(
    private readonly scene: THREE.Scene,
    private readonly emotes: EmoteSystem,
    private readonly plan = fullFarm,
  ) {}

  setAnimals(views: readonly AnimalView[]): void {
    const seen = new Set<string>()
    let index = 0
    for (const view of views) {
      seen.add(view.animalId)
      const existing = this.actors.get(view.animalId)
      if (existing) {
        // The pen's last job just got done, here and now (never on a reload,
        // which builds the actor afresh): one burst of joy each.
        const before = existing.view.mood
        if (view.mood === 'cheerful' && (before === 'mopey' || before === 'perking')) existing.queueJoy()
        existing.view = view
      } else {
        const habitat = this.plan.bySpecies.get(view.speciesId)
        if (!habitat) continue // unknown species with no habitat: skip gracefully
        const actor = new AnimalActor(view, habitat, index, this.plan)
        this.actors.set(view.animalId, actor)
        this.scene.add(actor.rig.root)
      }
      index++
    }
    for (const [id, actor] of this.actors) {
      if (!seen.has(id)) {
        actor.dispose()
        this.actors.delete(id)
      }
    }
  }

  /**
   * The farm's solid things, from the world (N-83). Whatever of them stands
   * inside a pen is solid to the animals in it; call again when it changes.
   */
  setScenery(scenery: readonly ObstacleCircle[]): void {
    this.scenery = scenery
    this.solidByHabitat.clear()
  }

  /** A pen's fence and the props inside it. */
  private solidIn(area: HabitatLayout): readonly ObstacleCircle[] {
    let solid = this.solidByHabitat.get(area.habitatId)
    if (!solid) {
      let fence = this.fenceByHabitat.get(area.habitatId)
      if (!fence) {
        // Ducks stay in their swimming area via the crowd bounds. A rail
        // around that rectangle would strand them inside it when they
        // come to the keeper on the bank, beyond the water's edge.
        fence = area === this.plan.pond ? [] : fenceObstacles(area, 1.1, 0.4)
        this.fenceByHabitat.set(area.habitatId, fence)
      }
      solid = [...fence, ...propsInside(area, this.scenery)]
      this.solidByHabitat.set(area.habitatId, solid)
    }
    return solid
  }

  /** Every animal on its feet, as a circle: the keeper steers round them. */
  bodyCircles(): ObstacleCircle[] {
    const out: ObstacleCircle[] = []
    for (const a of this.actors.values()) if (a.inCrowd) out.push({ x: a.pos.x, z: a.pos.z, r: a.bodyRadius })
    return out
  }

  /** The mother hen while she is in the brooder (settled or not), for the chicks to make room. */
  motherInBrooder(): { at: Pt; r: number; settled: boolean } | null {
    for (const a of this.actors.values()) {
      if (a.isMother && a.area === this.plan.brooder && a.inCrowd) return { at: a.pos, r: a.bodyRadius, settled: a.settledAt() !== null }
    }
    return null
  }

  /** The mother hen of the brood, by id; null when there is no brood to visit. */
  setMother(animalId: string | null): void {
    for (const [id, actor] of this.actors) actor.setMother(id === animalId)
  }

  /** Where the mother hen sits settled over her chicks, if she is. */
  motherSettledAt(): Pt | null {
    for (const actor of this.actors.values()) {
      if (actor.isMother) return actor.settledAt()
    }
    return null
  }

  /** All animals of a habitat head to the trough and eat (chore outcome). */
  showFed(habitatId: string): void {
    const residents = [...this.actors.values()].filter((actor) => actor.habitat.habitatId === habitatId)
    residents.forEach((actor, index) => actor.startEating(index, residents.length))
  }

  /** A burst of emotes for watered/cleaned/eggs outcomes. */
  emoteHabitat(habitatId: string, kind: EmoteKind): void {
    for (const actor of this.actors.values()) {
      if (actor.habitat.habitatId === habitatId) {
        this.emotes.spawn(actor.emotePosition(), kind)
      }
    }
  }

  positionOf(animalId: string): Pt | null {
    return this.actors.get(animalId)?.pos ?? null
  }

  /** Writes the point just above an animal's head into `out`; false when it is not in the farm. */
  headPointOf(animalId: string, out: THREE.Vector3): boolean {
    const actor = this.actors.get(animalId)
    if (!actor) return false
    out.set(actor.pos.x, actor.rig.emoteHeight + actor.rootY + feel.nameTag.liftM, actor.pos.z)
    return true
  }

  emoteHeightOf(animalId: string): number {
    return this.actors.get(animalId)?.rig.emoteHeight ?? 1
  }

  objectOf(animalId: string): THREE.Object3D | null {
    return this.actors.get(animalId)?.rig.root ?? null
  }

  animalIds(): readonly string[] {
    return [...this.actors.keys()]
  }

  /** One animal, for the petting scene. */
  actor(animalId: string): AnimalActor | null {
    return this.actors.get(animalId) ?? null
  }

  /** A sparse heart and a happy little sound for a petted animal (N-52). */
  pettingSparkle(animalId: string, heart: boolean, sound: string | null): void {
    const actor = this.actors.get(animalId)
    if (!actor) return
    if (heart) this.emotes.spawn(actor.emotePosition(), 'heart')
    if (sound) this.soundHook?.(sound)
  }

  update(dt: number, keeperPos: Pt, reducedMotion: boolean, onStage = true): void {
    this.elapsed += dt
    const mv = feel.movement
    // Everyone's place before anyone moves: each steers round the others.
    const circles = new Map<AnimalActor, ObstacleCircle>()
    for (const a of this.actors.values()) if (a.inCrowd) circles.set(a, { x: a.pos.x, z: a.pos.z, r: a.bodyRadius })
    const keeperBody: ObstacleCircle = { x: keeperPos.x, z: keeperPos.z, r: mv.keeperRadiusM }
    // The one being petted walks right up to the keeper: it goes round the
    // keeper's middle, not their whole stride, or it could never arrive.
    const keeperCore: ObstacleCircle = { ...keeperBody, r: mv.keeperRadiusM * 0.5 }
    for (const actor of this.actors.values()) {
      actor.onStage = onStage
      // Inside whichever pen it is in just now: the mother hen visits the brooder.
      const obstacles = this.solidIn(actor.area)
      const soft: ObstacleCircle[] = [actor.beingPetted ? keeperCore : keeperBody]
      for (const [other, c] of circles) if (other !== actor && other.area === actor.area) soft.push(c)
      actor.update(dt, keeperPos, obstacles, this.emotes, reducedMotion, this.soundHook, this.elapsed, soft)
    }
    this.keepApart(dt, keeperPos)
  }

  /** Ease each pen's animals apart and out of the keeper's way (N-83). */
  private keepApart(dt: number, keeperPos: Pt): void {
    const mv = feel.movement
    const last = this.lastKeeper
    const vel = last && dt > 0 ? { x: (keeperPos.x - last.x) / dt, z: (keeperPos.z - last.z) / dt } : { x: 0, z: 0 }
    // A jump (a reload, a cut) is not a walk.
    if (Math.hypot(vel.x, vel.z) > 12) vel.x = vel.z = 0
    this.lastKeeper = { ...keeperPos }
    const byArea = new Map<HabitatLayout, { actor: AnimalActor; member: CrowdMember }[]>()
    for (const actor of this.actors.values()) {
      if (!actor.inCrowd) continue
      const area = actor.area
      const goal = actor.goal()
      const solid = this.solidIn(area)
      const member: CrowdMember = {
        pos: actor.pos,
        r: actor.bodyRadius,
        sceneryR: actor.sceneryRadius,
        give: actor.give,
        scenery: goal ? withoutEnclosing(goal, solid, actor.sceneryRadius) : solid,
        yieldsToKeeper: !actor.beingPetted,
        // The duck's petting spot is on the bank, outside its pen.
        bounds: actor.beingPetted ? (p) => p : (p) => clampToHabitat(area, p, area === this.plan.brooder ? 0.3 : 0.35),
      }
      const list = byArea.get(area) ?? []
      list.push({ actor, member })
      byArea.set(area, list)
    }
    const keeper = { pos: keeperPos, r: mv.keeperRadiusM, vel }
    const cfg = { yieldMarginM: mv.animalYieldMarginM, yieldSpeedMps: mv.animalYieldSpeedMps, yieldSideways: mv.animalYieldSideways }
    for (const list of byArea.values()) {
      relaxCrowd(list.map((e) => e.member), keeper, dt, cfg)
      for (const { actor, member } of list) {
        if (member.pos.x === actor.pos.x && member.pos.z === actor.pos.z) continue
        actor.pos = member.pos
        actor.place()
      }
    }
  }

  dispose(): void {
    for (const actor of this.actors.values()) actor.dispose()
    this.actors.clear()
  }
}

function lerpRange(range: readonly [number, number], t: number): number {
  return range[0] + (range[1] - range[0]) * t
}
