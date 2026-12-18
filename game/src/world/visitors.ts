/**
 * Visitor NPCs. Deterministic from the day's seed (no random reward feel —
 * motivation brief D7): variants, walk offsets, dwell times and emote beats
 * all come from a seeded RNG. Visitors enter at the gate when the park
 * opens, potter the viewpoint loop, react to what they see (farm state,
 * never the child's answers), and at settlement trickle out, dropping a
 * little coin arc into the value box on the way.
 */

import type { EggBox } from '@core/economy/produce'
import { scrapModel } from './pathSweep'
import { scraps, type ScrapId, type DropSite } from '@core/session/paths'
import * as THREE from 'three'
import { releaseSculpts } from './sculpt'
import { createRng } from '@core/rng'
import type { DayPhase, Rng } from '@core/types'
import { feel } from '@tuning/index'
import { EmoteSystem, type EmoteKind } from './emotes'
import {
  planFarm, type FarmPlan,
  barnPath,
  gateApproach,
  FEET_Y,
  landmarks,
  paymentPath,
  PATH_WIDTH,
  officePath,
  type ObstacleCircle,
  type Pt,
} from './layout'
import { crosses, projectToSegment } from './layoutGeometry'
import { buildCoin, eggCarton } from './models/buildings'
import { buildVisitor, type VisitorRig } from './models/characters'
import type { PersonMode } from './personMotion'
import { angleLerp, dist, newGiveWayState, smoothingK, stepGivingWay, type Body } from './steering'
import { visitorShortcuts } from './visitorPaths'
import { worldFeel } from './worldFeel'

// Walk the same branches the ground painter uses, in both directions.
// Start each party at a different home so the furthest pens get a visit
// even when a party leaves after only two stops.
function visitorRoutes(plan: FarmPlan, turn = 0) {
  const spine = [...plan.paths[0]!.slice(1), ...barnPath.slice(1)]
  const loop: Pt[] = [spine[0]!]
  const dwell = new Set<number>()
  const stops = [...plan.byId.values()].filter(h => plan.homePaths.has(h.speciesId))
  // Preserve the original rotation through purchased meadows. The two
  // starter pens are stops as well, wherever the keeper has moved them.
  const branches = [...plan.branches, ...[...plan.homePaths.values()].filter(line => !plan.branches.includes(line))]
  let junction = 0
  let previousStop = -1
  const shortcut = visitorShortcuts(plan)
  const alongSpine = (to: number): void => {
    while (junction !== to) {
      junction += Math.sign(to - junction)
      loop.push(spine[junction]!)
    }
  }
  for (let i = 0; i < branches.length; i++) {
    const branch = branches[(turn + i) % branches.length]!
    const at = spine.findIndex(p => dist(p, branch[0]!) < .01)
    if (at < 0) continue
    const link = previousStop < 0 ? undefined : shortcut?.(loop[previousStop]!, branch.at(-1)!)
    if (link) {
      loop.length = previousStop + 1
      loop.push(...link.slice(1))
      junction = at
    } else {
      alongSpine(at)
      loop.push(...branch.slice(1))
    }
    previousStop = loop.length - 1
    dwell.add(previousStop)
    loop.push(...branch.slice(0, -1).reverse())
  }
  alongSpine(spine.length - 1)
  dwell.add(loop.length - 1)
  alongSpine(0)
  const collection = [loop[0]!, ...officePath, ...officePath.slice(0, -1).reverse(), ...loop]
  return { loop, dwell, collection, stops, offset: collection.length - loop.length }
}
const starterPlan = planFarm(['goat', 'chicken'])
const collectionIndex = officePath.length
/** How long a wave, a cheer or a pointing arm lasts. */
const GESTURE_S = 2.2

type VisitorMode = 'entering' | 'pottering' | 'dwelling' | 'leaving' | 'gone'

class VisitorActor {
  rig: VisitorRig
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
  private carryingCarton?: EggBox
  private paths: ReturnType<typeof visitorRoutes>
  private route: readonly Pt[]
  /** This visitor as a solid body: the keeper and other visitors walk round it. */
  readonly circle: ObstacleCircle
  /** Everyone else, set by the system just before each update. */
  neighbours: readonly Body[] = []
  /** Where a leaving visitor's first leg begins, for keeping to the path. */
  private exitStart: Pt = { x: 0, z: 0 }
  private readonly giveWay = newGiveWayState()

  scrap?: ScrapId
  returned?: { id: ScrapId; piece: THREE.Group }
  private walkedAfterStop = 0
  private waitForKeeper = 0

  waitBriefly(): void { this.waitForKeeper = 6 }

  reply(accepted?: ScrapId): void {
    this.waitForKeeper = 1.2
    if (!accepted) return
    const piece = scrapModel(accepted)
    piece.position.fromArray(this.rig.hand)
    this.rig.foreR.add(piece)
    this.returned = { id: accepted, piece }
    this.rig.motion.carrying = true
  }

  // Distance on the tour, never time queued or crossing the entrance.
  takeDrop(step: number): ScrapId | undefined {
    if (!this.scrap || !this.stopsVisited || this.mode !== 'pottering' || step <= 0) return
    this.walkedAfterStop += step
    if (this.walkedAfterStop < .65 + scraps.indexOf(this.scrap) * 1.1) return
    const id = this.scrap
    this.scrap = undefined
    return id
  }
  /** Which arrival party this visitor came in with — they leave with it too. */
  readonly partyId: number

  constructor(readonly visitorId: string, private readonly seed: number, partyId = 0, child?: boolean, private collect?: () => EggBox | false, private readonly pickupOnly = false, partyMember = 0, partySize = 1, paths = visitorRoutes(starterPlan)) {
    this.rng = createRng(seed, visitorId)
    this.paths = paths
    this.route = collect ? this.paths.collection : this.paths.loop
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

  get headingToCounter(): boolean {
    return !!this.collect && !this.carryingCarton && this.loopIndex <= collectionIndex &&
      (this.mode === 'entering' || this.mode === 'pottering')
  }

  /** Change the scenery under a live party without admitting or paying it twice. */
  resume(paths: ReturnType<typeof visitorRoutes>, collect: () => EggBox | false): void {
    const old = this.route
    this.paths = paths
    if (this.collect) this.collect = collect
    this.route = this.collect ? paths.collection : paths.loop
    this.rig = buildVisitor(this.seed, this.rig.child)
    if (this.carryingCarton) this.addCarton(this.carryingCarton)
    if (this.returned) this.reply(this.returned.id)

    // The office and entrance never move. A party on an unchanged route
    // keeps its exact place, including a queue at the box or door.
    const offset = this.collect ? paths.offset : 0
    const changed = old.length !== this.route.length || old.some((p, i) => dist(p, this.route[i]!) > 1e-5)
    const leaving = this.mode === 'leaving'
    const paying = leaving && (this.exitIndex === this.exitRoute.length - 1 ||
      paymentPath.some(p => p === this.exitRoute[this.exitIndex]))
    if (changed && this.loopIndex > offset && !paying) {
      // Match the leg of the visit (between the same two stops), then
      // rejoin it at the closest point on the new gravel.
      const stops = [offset, ...[...paths.dwell].map(i => i + offset), this.route.length - 1]
      const start = leaving ? offset : stops[Math.min(this.stopsVisited, stops.length - 2)]!
      const end = leaving ? this.route.length - 1 : stops[Math.min(this.stopsVisited + 1, stops.length - 1)]!
      this.loopIndex = start
      if (this.mode === 'dwelling') {
        this.pos = this.targetPoint()
        this.facePen()
      } else {
        let best = Infinity
        let nearest = this.route[start]!
        for (let i = start + 1; i <= end; i++) {
          const point = projectToSegment(this.pos, this.route[i - 1]!, this.route[i]!)
          const distance = dist(point, this.pos)
          if (distance >= best) continue
          best = distance
          nearest = point
          this.loopIndex = i
        }
        if (best > PATH_WIDTH / 2 - feel.movement.visitorPathMarginM) this.pos = nearest
      }
      if (leaving) {
        this.mode = 'pottering'
        this.exitIndex = 0
        this.beginLeaving(this.leaveDelay, !this.coinDropped)
      }
    }
    this.circle.x = this.pos.x
    this.circle.z = this.pos.z
    this.rig.root.position.set(this.pos.x, FEET_Y, this.pos.z)
    this.rig.root.rotation.y = this.yaw
  }

  private addCarton(size: EggBox): void {
    const carton = eggCarton(size)
    carton.position.set(size === 12 ? 0 : .22, .85, .3)
    this.rig.root.add(carton)
    this.carryingCarton = size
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
    if (this.waitForKeeper > 0 && this.mode !== 'leaving') {
      this.waitForKeeper -= dt
      return
    }
    let moving = false

    switch (this.mode) {
      case 'entering':
      case 'pottering': {
        moving = !this.walk(this.targetPoint(), speed, dt, this.route[this.loopIndex - 1] ?? gateApproach, this.route[this.loopIndex], this.isStop())
        if (!moving) {
          this.mode = 'pottering'
          if (this.route === this.paths.collection && this.collect && this.loopIndex === collectionIndex) {
            const size = this.collect()
            if (size) {
              if (!this.carryingCarton) this.addCarton(size)
              this.mode = 'dwelling'
              this.dwellTimer = 2.5
            } else if (this.pickupOnly) this.beginLeaving(0)
            else this.advanceLoop()
          } else if (this.paths.dwell.has(this.loopIndex - (this.route === this.paths.collection ? this.paths.offset : 0))) {
            this.mode = 'dwelling'
            this.stopsVisited++
            this.dwellTimer = lerpRange(feel.visitors.pauseAtPenSecondsRange, this.rng.next())
            this.facePen()
          } else {
            this.advanceLoop()
          }
        }
        break
      }
      case 'dwelling': {
        this.dwellTimer -= dt
        if (this.dwellTimer <= 0) {
          if (this.pickupOnly || this.stopsVisited >= 2 + this.partyId % 4) this.beginLeaving(0)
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

  private facePen(): void {
    const pen = this.nearestHabitat()
    if (pen) this.yaw = Math.atan2(pen.center.x - this.pos.x, pen.center.z - this.pos.z)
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
    if (this.pickupOnly) pay = false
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
  private dropSites: DropSite[] = []
  private handled: readonly ScrapId[] = []
  private bins: readonly ObstacleCircle[] = []
  private obstacles: readonly ObstacleCircle[] = []
  private binThrows: { mesh: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; t: number }[] = []
  onBin?: (id: ScrapId) => void

  setBins(bins: readonly ObstacleCircle[], obstacles: readonly ObstacleCircle[]): void {
    this.bins = bins
    this.obstacles = obstacles
  }

  private useBin(a: VisitorActor, reduced: boolean): void {
    const id = a.returned?.id ?? a.scrap
    if (!id || a.mode === 'entering' || a.mode === 'gone' || !this.bins.length) return
    let closest: Pt | undefined
    let reach: number = feel.visitors.binReachM
    for (const bin of this.bins) {
      const distance = dist(a.pos, bin)
      if (distance > reach || this.obstacles.some(o => o !== bin && crosses(a.pos, bin, o, 0))) continue
      closest = bin
      reach = distance
    }
    if (!closest) return
    const mesh = a.returned?.piece ?? scrapModel(id)
    const from = a.rig.foreR.localToWorld(new THREE.Vector3().fromArray(a.rig.hand))
    if (a.returned) {
      mesh.removeFromParent()
      a.returned = undefined
      a.rig.motion.carrying = false
    } else {
      a.scrap = undefined
      this.onBin?.(id)
    }
    const to = new THREE.Vector3(closest.x, FEET_Y + .95, closest.z)
    if (reduced) this.emotes.spawn(to, 'sparkle')
    else {
      mesh.position.copy(from)
      this.scene.add(mesh)
      this.binThrows.push({ mesh, from, to, t: 0 })
    }
  }

  onDrop?: (id: ScrapId, site: DropSite) => void

  forEachGuest(visit: (id: string, root: THREE.Object3D) => void): void {
    for (const a of this.actors) visit(a.visitorId, a.rig.root)
  }

  hasGuest(id: string): boolean { return this.actors.some(a => a.visitorId === id && a.mode !== 'gone') }

  replyToKeeper(id: string, accepted?: ScrapId): void {
    const guest = this.actors.find(a => a.visitorId === id)
    if (!guest) return
    guest.reply(accepted)
    this.emotes.spawn(new THREE.Vector3(guest.pos.x, guest.rig.child ? 1.4 : 1.9, guest.pos.z), accepted ? 'heart' : 'question')
  }

  waitForHandoff(id: string): void {
    this.actors.find(a => a.visitorId === id)?.waitBriefly()
  }
  collectOrder: (() => EggBox | void) | null = null
  private actors: VisitorActor[] = []
  private plan = starterPlan

  setPastures(species: readonly string[], plan?: FarmPlan): void {
    this.plan = plan ?? planFarm(species)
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

  /** Adopt the last scene's schedule and people after a layout edit. */
  resumeFrom(previous: VisitorsSystem, plan: FarmPlan): void {
    this.plan = plan
    this.seed = previous.seed
    this.phase = previous.phase
    this.arrivalsOpen = previous.arrivalsOpen
    this.targetCount = previous.targetCount
    this.moodLevel = previous.moodLevel
    this.cleanliness = previous.cleanliness
    this.arrivalRng = previous.arrivalRng
    this.arrivalSeed = previous.arrivalSeed
    this.arrivalTimer = previous.arrivalTimer
    this.dropSites = previous.dropSites
    this.spawned = previous.spawned
    this.parties = previous.parties
    this.collectOrder = previous.collectOrder
    this.actors = previous.actors
    previous.actors = []
    const parties = new Map<number, ReturnType<typeof visitorRoutes>>()
    for (const actor of this.actors) {
      const routes = parties.get(actor.partyId) ?? visitorRoutes(plan, (this.seed >>> 0) + actor.partyId)
      parties.set(actor.partyId, routes)
      actor.resume(routes, this.collect)
      this.scene.add(actor.rig.root)
    }
    for (const arc of previous.coinArcs) {
      const mesh = buildCoin()
      mesh.position.copy(arc.mesh.position)
      mesh.rotation.copy(arc.mesh.rotation)
      this.scene.add(mesh)
      this.coinArcs.push({ ...arc, mesh })
    }
    previous.coinArcs = []
  }

  private readonly collect = (): EggBox | false => {
    if (!this.collectOrder) return false
    return this.collectOrder() ?? 6
  }

  setVisitors(count: number, moodLevel: number, seed: number, handled: readonly ScrapId[] = []): void {
    this.handled = handled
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
      this.dropSites = []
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
    // Give the order to one incoming party. If the day's visitors have all
    // arrived, a customer can come just for the eggs while they look round.
    // Only a customer still on the way to the counter reserves an order.
    const pickupOnly = this.spawned >= this.targetCount
    const needsCustomer = this.collectOrder && !this.actors.some(a => a.headingToCounter)
    if (pickupOnly && !needsCustomer) return
    const rng = this.arrivalRng
    if (!rng) return

    this.arrivalTimer -= dt
    if (this.arrivalTimer > 0) return
    this.arrivalTimer = lerpRange(feel.visitors.arrivalGapSecondsRange, rng.next())

    const partyId = this.parties++
    const routes = visitorRoutes(this.plan, (this.seed >>> 0) + partyId)
    const size = pickupOnly ? 1 : Math.min(pickPartySize(rng.next()), this.targetCount - this.spawned)
    for (let m = 0; m < size; m++) {
      const i = pickupOnly ? this.targetCount + partyId : this.spawned++
      // A party of three or more is a family: at least one grown-up leading
      // and at least one child. Pairs and singles are left to chance.
      const child = size >= 3 ? m > 0 : undefined
      const actor = new VisitorActor(`v${i}`, (this.seed ^ (i * 0x9e3779b9)) >>> 0, partyId, pickupOnly ? false : child,
        m === 0 && needsCustomer ? this.collect : undefined, pickupOnly, m, size, routes)
      // The starter crowds (3 or 4) keep the paths clear. Each larger
      // turnout tier adds one possible scrap, carried by a later arrival.
      const tier = feel.visitors.countByReputation.findIndex(count => count === i + 1)
      const id = scraps[tier - 2]
      if (!pickupOnly && id && !this.handled.includes(id)) actor.scrap = id
      this.actors.push(actor)
      this.scene.add(actor.rig.root)
    }
  }

  /** Visitors still physically on the farm. */
  get presentCount(): number {
    let present = 0
    for (const actor of this.actors) if (actor.mode !== 'gone') present++
    return present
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
      const x = a.pos.x, z = a.pos.z
      a.neighbours = near
      a.update(
        dt,
        this.emotes,
        this.moodLevel,
        this.cleanliness,
        (from) => this.spawnCoinArc(from),
        reducedMotion,
      )
      if (this.arrivalsOpen && this.phase === 'gatesOpen') this.useBin(a, reducedMotion)
      // Leave room to tap each piece even when families follow the same route.
      if (a.scrap && this.dropSites.every(site => Math.hypot(site.x - x, site.z - z) >= 1.2)) {
        const scrap = a.takeDrop(Math.hypot(a.pos.x - x, a.pos.z - z))
        if (scrap) {
          const site = { visitorId: a.visitorId, x, z }
          this.dropSites.push(site)
          this.onDrop?.(scrap, site)
        }
      }
    }
    // Remove finished actors
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const a = this.actors[i]!
      if (a.mode === 'gone') {
        this.actors.splice(i, 1)
        releaseSculpts(a.rig.root, this.scene)
      }
    }
    for (let i = this.binThrows.length - 1; i >= 0; i--) {
      const flight = this.binThrows[i]!
      flight.t = reducedMotion ? 1 : Math.min(1, flight.t + dt / .8)
      const { mesh, from, to, t } = flight
      mesh.position.lerpVectors(from, to, t)
      mesh.position.y += 3.14 * t * (1 - t)
      mesh.rotation.x = t * Math.PI * 2
      if (t === 1) {
        mesh.removeFromParent()
        this.emotes.spawn(to, 'sparkle')
        this.binThrows.splice(i, 1)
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

  dispose(preserveVisitors = false): void {
    for (const a of this.actors) releaseSculpts(a.rig.root, this.scene)
    if (!preserveVisitors) this.actors = []
    for (const flight of this.binThrows) flight.mesh.removeFromParent()
    this.binThrows = []
    for (const c of this.coinArcs) this.scene.remove(c.mesh)
    if (!preserveVisitors) this.coinArcs = []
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
