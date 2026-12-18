/**
 * Visitor NPCs. Deterministic from the day's seed (no random reward feel —
 * motivation brief D7): variants, walk offsets, dwell times and emote beats
 * all come from a seeded RNG. Visitors enter at the gate when the park
 * opens, potter the viewpoint loop, react to what they see (farm state,
 * never the child's answers), and at settlement trickle out, dropping a
 * little coin arc into the value box on the way.
 */

import { scraps, type ScrapId } from '@core/session/paths'
import * as THREE from 'three'
import { releaseSculpts } from './sculpt'
import { createRng } from '@core/rng'
import type { DayPhase, Rng } from '@core/types'
import { feel } from '@tuning/index'
import { EmoteSystem, type EmoteKind } from './emotes'
import {
  planFarm, type FarmPlan,
  gateApproach,
  FEET_Y,
  landmarks,
  paymentPath,
  PATH_WIDTH,
  visitorDwellIndices,
  visitorLoop,
  officePath,
  rabbitPath,
  type ObstacleCircle,
  type Pt,
} from './layout'
import { buildCoin, eggCarton } from './models/buildings'
import { buildVisitor, type VisitorRig } from './models/characters'
import type { PersonMode } from './personMotion'
import { angleLerp, dist, newGiveWayState, smoothingK, stepGivingWay, type Body } from './steering'
import { worldFeel } from './worldFeel'

// Use exactly the branches painted into this keeper's meadow. Walk each
// spur both ways, so an early departure can follow the same path home.
function visitorRoutes(plan: FarmPlan) {
  const loop: Pt[] = []
  const dwell = new Set<number>()
  const visited = new Set<readonly Pt[]>()
  const stops = [...plan.byId.values()]
  for (const [i, point] of visitorLoop.entries()) {
    if (point === rabbitPath[1] || point === rabbitPath[2]) continue
    if (visitorDwellIndices.includes(i)) dwell.add(loop.length)
    loop.push(point)
    for (const path of plan.branches) {
      const start = path[0]!
      // The two southern paths join the entrance spine.
      const spur = start === officePath[0]
      if ((start !== point && !(spur && i === 0)) || visited.has(path)) continue
      visited.add(path)
      const out = path.slice(spur ? 0 : 1)
      loop.push(...out)
      dwell.add(loop.length - 1)
      loop.push(...out.slice(0, -1).reverse(), point)
    }
  }
  const collection = [loop[0]!, ...officePath, ...officePath.slice(0, -1).reverse(), ...loop]
  return { loop, dwell, collection, stops, offset: collection.length - loop.length }
}
const starterRoutes = visitorRoutes(planFarm(['goat','chicken']))
const collectionIndex = officePath.length
/** How long a wave, a cheer or a pointing arm lasts. */
const GESTURE_S = 2.2

type VisitorMode = 'entering' | 'pottering' | 'dwelling' | 'leaving' | 'gone'

class VisitorActor {
  readonly rig: VisitorRig
  pos: Pt
  yaw = 0
  mode: VisitorMode = 'entering'
  private loopIndex = 0
  private dwellTimer = 0
  private emoteTimer: number
  private readonly lane: number
  private exitRoute: readonly Pt[] = []
  private exitIndex = 0
  private stopsVisited = 0
  /** What this visitor's arms are saying, and for how much longer. */
  private gesture: PersonMode = 'point'
  private gestureTimer = 0
  readonly rng: Rng
  /** Set at settlement: seconds until this visitor starts leaving. */
  leaveDelay = 0
  private coinDropped = false
  private carryingCarton = false
  private readonly paths: ReturnType<typeof visitorRoutes>
  private readonly route: readonly Pt[]
  /** This visitor as a solid body: the keeper and other visitors walk round it. */
  readonly circle: ObstacleCircle
  /** Everyone else, set by the system just before each update. */
  neighbours: readonly Body[] = []
  /** Where a leaving visitor's first leg begins, for keeping to the path. */
  private exitStart: Pt = { x: 0, z: 0 }
  private readonly giveWay = newGiveWayState()

  /** Which arrival party this visitor came in with — they leave with it too. */
  scrap?: ScrapId
  readonly partyId: number

  constructor(readonly visitorId: string, seed: number, partyId = 0, child?: boolean, private readonly collect?: () => boolean, private readonly orderReady?: () => boolean, partyMember = 0, partySize = 1, getRoutes = () => starterRoutes) {
    this.rng = createRng(seed, visitorId)
    this.paths = getRoutes()
    this.route = orderReady?.() ? this.paths.collection : this.paths.loop
    this.partyId = partyId
    this.rig = buildVisitor(seed, child)
    // Families queue two abreast; everyone has room for both boots.
    const laneWidth = Math.min(feel.visitors.pathOffsetM, PATH_WIDTH / 2 - .32)
    const roll = this.rng.next()
    this.lane = partySize === 1 ? (roll * 2 - 1) * laneWidth
      : (partyMember % 2 === 0 ? -1 : 1) * (.75 + roll * .25) * laneWidth
    const row = Math.floor(partyMember / 2)
    this.pos = { x: gateApproach.x + this.lane, z: gateApproach.z - 1.2 + row * .8 }
    this.loopIndex = 0
    this.emoteTimer = lerpRange(feel.visitors.emoteIntervalSecondsRange, this.rng.next())
    this.circle = { x: this.pos.x, z: this.pos.z, r: feel.movement.visitorRadiusM }
    this.rig.root.position.set(this.pos.x, FEET_Y, this.pos.z)
  }

  private targetPoint(): Pt {
    const p = this.route[this.loopIndex]!
    const from = this.route[this.loopIndex - 1] ?? gateApproach
    const dx = p.x - from.x
    const dz = p.z - from.z
    const length = Math.hypot(dx, dz)
    if (!length) return p
    // Offset across the segment, never beyond its endpoint.
    return { x: p.x - dz / length * this.lane, z: p.z + dx / length * this.lane }
  }

  private walk(target: Pt, speed: number, dt: number, from: Pt, centre: Pt = target, queueOk = false): boolean {
    const mv = feel.movement
    const r = stepGivingWay(this.pos, target, speed, dt, this.neighbours, .001, mv.visitorRadiusM, this.giveWay, {
      stuckS: mv.giveWayStuckSeconds,
      sidestepS: mv.giveWaySidestepSeconds,
      ghostAfterS: mv.giveWayGhostSeconds,
      ghostHoldS: mv.giveWayGhostHoldSeconds,
    }, { a: from, b: centre, half: PATH_WIDTH / 2 - mv.visitorPathMarginM }, queueOk)
    this.pos = r.pos
    this.circle.x = r.pos.x
    this.circle.z = r.pos.z
    if (r.heading !== null) this.yaw = angleLerp(this.yaw, r.heading, smoothingK(.15, dt))
    return r.arrived
  }

  update(
    dt: number,
    emotes: EmoteSystem,
    moodLevel: number,
    cleanliness: Record<string, number>,
    onCoinDrop: (from: THREE.Vector3) => void,
    reducedMotion: boolean,
  ): void {
    const speed = feel.visitors.walkSpeed * (this.rig.child ? 1.15 : 1)
    let moving = false

    switch (this.mode) {
      case 'entering':
      case 'pottering': {
        moving = !this.walk(this.targetPoint(), speed, dt, this.route[this.loopIndex - 1] ?? gateApproach, this.route[this.loopIndex], this.isStop())
        if (!moving) {
          this.mode = 'pottering'
          if (this.route === this.paths.collection && this.collect && this.loopIndex === collectionIndex) {
            if (this.collect()) {
              if (!this.carryingCarton) {
                const carton = eggCarton()
                carton.position.set(0.22, 0.85, 0.3)
                this.rig.root.add(carton)
                this.carryingCarton = true
              }
              this.mode = 'dwelling'
              this.dwellTimer = 2.5
            } else this.advanceLoop()
          } else if (this.paths.dwell.has(this.loopIndex - (this.route === this.paths.collection ? this.paths.offset : 0))) {
            this.mode = 'dwelling'
            this.stopsVisited++
            this.dwellTimer = lerpRange(feel.visitors.pauseAtPenSecondsRange, this.rng.next())
            // Face the pen being watched
            const pen = this.nearestHabitat()
            if (pen) {
              this.yaw = Math.atan2(pen.center.x - this.pos.x, pen.center.z - this.pos.z)
            }
          } else {
            this.advanceLoop()
          }
        }
        break
      }
      case 'dwelling': {
        this.dwellTimer -= dt
        if (this.dwellTimer <= 0) {
          if (this.stopsVisited >= 2 + this.partyId % 4) this.beginLeaving(0)
          else {
            this.mode = 'pottering'
            this.advanceLoop()
          }
        }
        break
      }
      case 'leaving': {
        this.leaveDelay -= dt
        if (this.leaveDelay > 0) break
        const target = this.exitRoute[this.exitIndex]!
        moving = !this.walk(target, speed, dt, this.exitRoute[this.exitIndex - 1] ?? this.exitStart, this.exitIndex === this.exitRoute.length - 1 ? gateApproach : target, target === paymentPath[1])
        if (!moving) {
          if (target === paymentPath[1] && !this.coinDropped) {
            this.coinDropped = true
            onCoinDrop(new THREE.Vector3(this.pos.x, 1.1, this.pos.z))
            emotes.spawn(new THREE.Vector3(this.pos.x, 1.9, this.pos.z), 'coin')
          }
          if (++this.exitIndex === this.exitRoute.length) this.mode = 'gone'
        }
        break
      }
      case 'gone':
        return
    }

    // Reaction emotes: the visitor reacts to the FARM (happiness proxy =
    // moodLevel, cleanliness of the pen they're looking at) — never to the
    // child's answers (motivation brief D6 relatedness).
    this.emoteTimer -= dt
    if (this.emoteTimer <= 0 && this.mode !== 'gone') {
      this.emoteTimer = lerpRange(feel.visitors.emoteIntervalSecondsRange, this.rng.next())
      let kind: EmoteKind = 'note'
      const pen = this.mode === 'dwelling' ? this.nearestHabitat() : null
      const penClean = pen ? (cleanliness[pen.habitatId] ?? 1) : 1
      if (pen && penClean < 0.4) kind = 'question'
      else if (moodLevel > 0.65) kind = 'heart'
      else if (moodLevel > 0.35) kind = 'sparkle'
      emotes.spawn(new THREE.Vector3(this.pos.x, this.rig.child ? 1.4 : 1.9, this.pos.z), kind)
      // Standing at a pen, the feeling shows in the arms as well.
      if (this.mode === 'dwelling') {
        this.gesture = kind !== 'heart' ? 'point' : this.rig.child ? 'cheer' : 'wave'
        this.gestureTimer = GESTURE_S
      }
    }

    // Pose
    this.rig.root.position.set(this.pos.x, FEET_Y, this.pos.z)
    this.rig.root.rotation.y = this.yaw
    this.gestureTimer -= dt
    const mode = moving ? 'walk' : this.gestureTimer > 0 ? this.gesture : 'idle'
    this.rig.motion.update(dt, mode, reducedMotion, speed)
  }

  /** Is the point being walked to one where visitors stand for a while? */
  private isStop(): boolean {
    const offset = this.route === this.paths.collection ? this.paths.offset : 0
    return this.paths.dwell.has(this.loopIndex - offset) || (this.route === this.paths.collection && this.loopIndex === collectionIndex)
  }

  private nearestHabitat() {
    let best = null
    let bestD = Infinity
    for (const h of this.paths.stops) {
      const d = dist(this.pos, h.viewPoint)
      if (d < bestD) {
        bestD = d
        best = h
      }
    }
    return bestD < 4 ? best : null
  }

  private advanceLoop(): void {
    this.loopIndex++
    if (this.loopIndex >= this.route.length) this.beginLeaving(0)
  }

  /**
   * Start heading for the exit. With `pay` (settlement trickle) the visitor
   * detours via the value box and drops a payment coin; without it (park
   * already closed — the settlement total is counted) they exit directly, so
   * no coin ever lands on screen that is in no total the child added up.
   */
  beginLeaving(delay: number, pay = true): void {
    if (this.mode === 'gone') return
    if (!pay) this.coinDropped = true
    if (this.mode === 'leaving') {
      if (!pay) this.leaveDelay = 0
      return
    }
    // Erase the detours already walked. The remaining breadcrumbs lead
    // straight back down the current branch to the entrance, all on gravel.
    const home: Pt[] = []
    for (const point of this.route.slice(0,this.loopIndex)) {
      const seen = home.indexOf(point)
      if (seen < 0) home.push(point)
      else home.length = seen + 1
    }
    const toward = this.route[this.loopIndex]
    if (toward) {
      const back = home.indexOf(toward)
      if (back >= 0) home.length = back + 1
    }
    const outside = this.mode === 'entering' && this.pos.z >= landmarks.gate.z
    if (!home.length && !outside) home.push(paymentPath[0])
    this.mode = 'leaving'
    this.leaveDelay = delay
    const out = { x: gateApproach.x + this.lane, z: gateApproach.z }
    this.exitRoute = outside ? [out] : [...home.reverse(), ...(pay ? [paymentPath[1], paymentPath[0]] : []), out]
    // The first leg runs along the path segment being walked: its other end is
    // whichever of that segment's two points is not where the leg is going.
    const first = this.exitRoute[0]!
    const ahead = this.route[this.loopIndex]
    const behind = this.route[this.loopIndex - 1]
    this.exitStart = ahead && dist(ahead, first) > 0.05 ? ahead : behind && dist(behind, first) > 0.05 ? behind : { ...this.pos }
  }

  /** True while this visitor is in the gateway itself, coming in or going out. */
  usingGate(): boolean {
    return this.mode === 'entering' || this.mode === 'leaving'
  }
}

interface CoinArc {
  mesh: THREE.Mesh
  from: THREE.Vector3
  to: THREE.Vector3
  t: number
}

export class VisitorsSystem {
  onDrop?: (id: ScrapId) => void
  collectOrder: (() => void) | null = null
  private actors: VisitorActor[] = []
  private routes = starterRoutes

  setPastures(species: readonly string[], plan?: FarmPlan): void {
    this.routes = visitorRoutes(plan ?? planFarm(species))
  }
  private moodLevel = 0.5
  private seed = 1
  private targetCount = 0
  private phase: DayPhase = 'morning'
  private cleanliness: Record<string, number> = {}
  private coinArcs: CoinArc[] = []
  private coinTarget = new THREE.Vector3()
  soundHook: ((patchId: string) => void) | null = null

  // --- Arrivals: a trickle of parties through an open gate -----------------
  /** The keeper's gate latch. Shut, nobody new comes in. */
  private arrivalsOpen = false
  /** Seeded arrival schedule, rebuilt only when the day's seed changes. */
  private arrivalRng: Rng | null = null
  private arrivalSeed: number | null = null
  private arrivalTimer = 0
  private spawned = 0
  private parties = 0

  /** Everyone standing in the farm, for the drawing detail. */
  bodies(): THREE.Object3D[] {
    return this.actors.map((a) => a.rig.root)
  }

  constructor(
    private readonly scene: THREE.Scene,
    private readonly emotes: EmoteSystem,
  ) {}

  setCoinTarget(v: THREE.Vector3): void {
    this.coinTarget.copy(v)
  }

  setVisitors(count: number, moodLevel: number, seed: number): void {
    this.targetCount = Math.max(0, Math.floor(count))
    this.moodLevel = moodLevel
    this.seed = seed
    // The shell calls this on every world sync. Re-seeding here would restart
    // the arrival schedule several times a second and no party would ever
    // finish walking in, so the schedule is rebuilt only for a new day.
    if (this.arrivalSeed !== seed) {
      this.arrivalSeed = seed
      this.arrivalRng = createRng(seed, 'arrivals')
      this.arrivalTimer = 0
      this.spawned = 0
      this.parties = 0
    }
    this.reconcile()
  }

  /**
   * Latch the gate for arrivals. Shut, no new visitors come in; anyone already
   * inside carries on and lets themselves out when they go. Reopening lets the
   * rest of the day's visitors arrive as normal.
   */
  setArrivalsOpen(open: boolean): void {
    if (open === this.arrivalsOpen) return
    this.arrivalsOpen = open
    if (!open && this.phase === 'gatesOpen') {
      for (const actor of this.actors) actor.beginLeaving(0)
    }
  }

  /** Positions of everyone in the gateway, so the doors can swing for them. */
  gateUsers(): Pt[] {
    return this.actors.filter((a) => a.usingGate()).map((a) => ({ x: a.pos.x, z: a.pos.z }))
  }

  setCleanliness(byHabitat: Record<string, number>): void {
    this.cleanliness = byHabitat
  }

  setDayPhase(phase: DayPhase): void {
    this.phase = phase
    if (phase === 'settlement') {
      // Trickle out: departures spread across leaveTrickleSeconds (tuning).
      // A party leaves as a party — one delay for everyone who came in
      // together, so a family goes home together instead of the parents
      // wandering off twenty seconds before the children.
      const rng = createRng(this.seed, 'leave')
      const delayByParty = new Map<number, number>()
      this.actors.forEach((a) => {
        let delay = delayByParty.get(a.partyId)
        if (delay === undefined) {
          delay = rng.next() * feel.visitors.leaveTrickleSeconds
          delayByParty.set(a.partyId, delay)
        }
        a.beginLeaving(delay)
      })
    } else if (phase === 'morning' || phase === 'dayComplete' || phase === 'spendSave') {
      // Park is closed — anyone still around exits promptly without payment
      for (const a of this.actors) {
        if (a.mode !== 'gone') a.beginLeaving(0, false)
      }
    }
    this.reconcile()
  }

  private reconcile(): void {
    const wanted = this.phase === 'gatesOpen' ? this.targetCount : 0
    // Arrivals are a trickle now (see `admitArrivals`), so this only handles
    // the case where fewer are wanted mid-phase: surplus visitors leave rather
    // than popping out of existence.
    if (this.phase === 'gatesOpen' && this.spawned > wanted) {
      const live = this.actors.filter((a) => a.mode !== 'gone')
      for (let i = wanted; i < live.length; i++) live[i]!.beginLeaving(0)
    }
  }

  /**
   * Let the next party in, if one is due.
   *
   * Visitors used to appear as a full crowd the instant the park opened,
   * spaced out only by standing a little further back. They arrive properly
   * now: singles, couples and families of three or four, one party at a time,
   * with a gap between them — and only while the keeper has the gate open.
   *
   * Everything is drawn from `createRng(seed, 'arrivals')`, so it is random to
   * the child and identical for the same day (motivation brief D7: no random
   * reward feel).
   */
  private admitArrivals(dt: number): void {
    if (this.phase !== 'gatesOpen' || !this.arrivalsOpen) return
    // A late egg order can bring its customer to the office even after
    // the day's sightseeing parties have finished their visits.
    const pickupOnly = this.spawned >= this.targetCount
    if (pickupOnly && (!this.collectOrder || this.actors.length)) return
    const rng = this.arrivalRng
    if (!rng) return

    this.arrivalTimer -= dt
    if (this.arrivalTimer > 0) return
    this.arrivalTimer = lerpRange(feel.visitors.arrivalGapSecondsRange, rng.next())

    const partyId = this.parties++
    const size = pickupOnly ? 1 : Math.min(pickPartySize(rng.next()), this.targetCount - this.spawned)
    for (let m = 0; m < size; m++) {
      const i = pickupOnly ? this.targetCount + partyId : this.spawned++
      // A party of three or more is a family: at least one grown-up leading
      // and at least one child. Pairs and singles are left to chance.
      const child = size >= 3 ? m > 0 : undefined
      const actor = new VisitorActor(`v${i}`, (this.seed ^ (i * 0x9e3779b9)) >>> 0, partyId, child,
        m === 0 ? () => {
          if (!this.collectOrder) return false
          this.collectOrder()
          return true
        } : undefined, m === 0 ? () => !!this.collectOrder : undefined, m, size, () => this.routes)
      actor.scrap = scraps[i]
      this.actors.push(actor)
      this.scene.add(actor.rig.root)
    }
  }

  /** Visitors still physically on the farm. */
  get presentCount(): number {
    return this.actors.filter((a) => a.mode !== 'gone').length
  }

  /** The keeper, as a body for visitors to walk round (null while out of the world). */
  private readonly keeperBody: Body = { x: 0, z: 0, r: feel.movement.keeperRadiusM, offPathOk: true }
  private keeperHere = false
  private readonly neighbourScratch: Body[] = []
  private readonly circleScratch: ObstacleCircle[] = []

  /** Every visitor on the farm as a solid circle, for the keeper to walk round. */
  bodyCircles(): readonly ObstacleCircle[] {
    this.circleScratch.length = 0
    for (const a of this.actors) if (a.mode !== 'gone') this.circleScratch.push(a.circle)
    return this.circleScratch
  }

  update(dt: number, reducedMotion: boolean, keeperAt: Pt | null = null): void {
    this.admitArrivals(dt)
    this.keeperHere = keeperAt !== null
    if (keeperAt) {
      this.keeperBody.x = keeperAt.x
      this.keeperBody.z = keeperAt.z
    }
    for (const a of this.actors) {
      const near = this.neighbourScratch
      near.length = 0
      if (this.keeperHere) near.push(this.keeperBody)
      for (const o of this.actors) if (o !== a && o.mode !== 'gone') near.push(o.circle)
      // A visitor loses a piece only as they actually walk past the keeper's path.
      if (a.scrap && a.mode === 'pottering' && a.pos.z <= 18 && a.pos.z >= 16 && Math.abs(a.pos.x) < 1) {
        this.onDrop?.(a.scrap)
        a.scrap = undefined
      }
      a.neighbours = near
      a.update(
        dt,
        this.emotes,
        this.moodLevel,
        this.cleanliness,
        (from) => this.spawnCoinArc(from),
        reducedMotion,
      )
    }
    // Remove finished actors
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const a = this.actors[i]!
      if (a.mode === 'gone') {
        this.actors.splice(i, 1)
        releaseSculpts(a.rig.root, this.scene)
      }
    }
    // Coin arcs
    for (let i = this.coinArcs.length - 1; i >= 0; i--) {
      const c = this.coinArcs[i]!
      c.t += dt / worldFeel.coinArc.seconds
      if (c.t >= 1) {
        this.scene.remove(c.mesh)
        this.coinArcs.splice(i, 1)
        this.soundHook?.(worldFeel.soundCoinDrop)
        continue
      }
      const t = c.t
      c.mesh.position.lerpVectors(c.from, c.to, t)
      c.mesh.position.y += Math.sin(t * Math.PI) * worldFeel.coinArc.heightM
      c.mesh.rotation.x += dt * 6
    }
  }

  private spawnCoinArc(from: THREE.Vector3): void {
    const coin = buildCoin()
    coin.position.copy(from)
    this.scene.add(coin)
    this.coinArcs.push({ mesh: coin, from: from.clone(), to: this.coinTarget.clone(), t: 0 })
  }

  dispose(): void {
    for (const a of this.actors) releaseSculpts(a.rig.root, this.scene)
    this.actors = []
    for (const c of this.coinArcs) this.scene.remove(c.mesh)
    this.coinArcs = []
  }
}

function lerpRange(range: readonly [number, number], t: number): number {
  return range[0] + (range[1] - range[0]) * t
}

/**
 * Party size from a 0..1 draw, weighted by `feel.visitors.partySizeWeights`
 * (index + 1 = size). Singles and couples dominate; families are the tail.
 */
function pickPartySize(t: number): number {
  const weights = feel.visitors.partySizeWeights
  const total = weights.reduce((a, b) => a + b, 0)
  let acc = 0
  const pick = t * total
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i]!
    if (pick < acc) return i + 1
  }
  return weights.length
}
