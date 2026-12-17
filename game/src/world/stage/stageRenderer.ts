/**
 * Chore-stage renderer — the 3D half of the stage.
 *
 * Owns meshes, tweens and screen-space hit testing. It never decides whether an
 * intent is legal: that is `StageModel`'s job, and this module only reflects
 * accepted outcomes.
 *
 * Two rules from the design are load-bearing here:
 *   - No global correctness signal. A container never changes colour on
 *     becoming full; the only feedback is that its lid becomes grabbable.
 *   - Touch geometry and touch art are separate. Containers accept drops
 *     inside an invisible margin (`softTargetExpansionPx`) without growing.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import { mat, P, shade } from '../palette'
import { sculptMesh, type SculptData } from '../sculpt'
import bellBody from '../sculpt/data/bellBody.json'
import bellClapper from '../sculpt/data/bellClapper.json'
import bellStand from '../sculpt/data/bellStand.json'
import leverHandle from '../sculpt/data/leverHandle.json'
import leverStand from '../sculpt/data/leverStand.json'
import { buildPieceMesh, UNIT_R } from './pieceArt'
import { Handling, handlingClassFor, landingCueFor } from './handling'
import type { HandlingClass } from './handling'
import {
  barrelBody,
  barrowBody,
  basketBody,
  binBody,
  bowlBody,
  CRATE_H,
  CRATE_W,
  crateBody,
  pailBody,
  trayBody,
} from './vesselArt'
import type { ChoreRoom, FrameOptions } from './roomScene'
import type { CloseUpTarget, StageAffordanceProfile, StageLayout, StagePayoff, StageSnapshot } from './types'
import { Director, DampedSwing, LeverThrow, PF, lerp, visibleSpan } from './payoff'
import { BeddingScene, CartScene, VisitScene, pieceRef } from './payoffScenes'
import type { CartLoad, Station } from './payoffScenes'
import { ContainerLid } from './lidArt'
import type { LidShape } from './lidArt'

const sculpt = (data: unknown): THREE.Mesh => sculptMesh(data as SculptData)

const LIFT_Y = 0.55
const L = feel.stageLayout
const va = new THREE.Vector3()

/** A piece's footprint at scale 1, with clear air round it, in metres. */
interface Cell {
  x: number
  z: number
}
/** What the layout assumed before pieces were measured: the old fixed pitch. */
const DEFAULT_CELL: Cell = { x: 0.36, z: 0.4 }
const LEGACY_MAX_SCALE = 0.33 / 0.36

/** Container footprints at scale 1 and the patch of floor the pieces may use. */
const CONTAINER_BASE: Record<string, { w: number; d: number; regionW: number; regionD: number; floor: number; squash: number }> = {
  crates: { w: CRATE_W, d: CRATE_W * 0.7, regionW: 1.13, regionD: 0.78, floor: 0.065, squash: 1 },
  trays: { w: CRATE_W, d: CRATE_W * 0.7, regionW: 1.13, regionD: 0.78, floor: 0.065, squash: 1 },
  bowls: { w: 1.26, d: 1.26 * 0.83, regionW: 0.96, regionD: 0.78, floor: 0.095, squash: 0.83 },
  buckets: { w: 1.25, d: 1.25 * 0.83, regionW: 0.96, regionD: 0.78, floor: 0.065, squash: 0.83 },
}

/** What a piece of this shape needs on the bench: its footprint sideways, and in
 *  depth enough that its picture on screen does not reach into the row behind it.
 *  Rows are seen from above at a slant, so a piece reaches up the screen by its
 *  depth and its height together; how much depends on its shape (a ball reaches
 *  less than a box of the same size), so it is measured from the piece's own
 *  vertices, looking along the slant at its steepest. */
function cellFor(geometry: THREE.BufferGeometry, size: THREE.Vector3): Cell {
  const slant = (L.pieceViewAngle * Math.PI) / 180
  const sin = Math.sin(slant)
  const cos = Math.cos(slant)
  const points = geometry.getAttribute('position')
  let lowest = Infinity
  let highest = -Infinity
  for (let i = 0; i < points.count; i++) {
    // Up the screen: further away is higher, and so is higher.
    const up = -points.getZ(i) * sin + points.getY(i) * cos
    lowest = Math.min(lowest, up)
    highest = Math.max(highest, up)
  }
  return { x: size.x + L.pieceClearX, z: (highest - lowest) / sin + L.pieceClearZ }
}

/** The scale pieces are drawn at in a job with `count` of them. */
function pieceScaleFor(count: number): number {
  return L.pieceScale * Math.min(1, Math.pow(L.ordinarySupply / Math.max(1, count), L.pieceScaleBulkExp))
}

interface Tween {
  obj: THREE.Object3D
  from: THREE.Vector3
  to: THREE.Vector3
  fromScale: number
  toScale: number
  ms: number
  age: number
  overshoot: boolean
  /** The piece is being set down: when this snap arrives, it settles (`handling`). */
  landing?: boolean
  /** What it is landing in or on: it gives one small dip (`containerNudge`). */
  host?: THREE.Object3D
}

/** A container's one small dip when a piece lands in it. */
interface Nudge {
  obj: THREE.Object3D
  rest: THREE.Vector3
  age: number
}

/** The commit control's own motion, driven by the press and nothing else. */
interface PressMotion {
  bell?: { pivot: THREE.Object3D; clapper: THREE.Object3D; swing: DampedSwing; clap: DampedSwing; clapDelay: number }
  lever?: { handle: THREE.Object3D; rest: number; throw: LeverThrow }
}

/** A lid on its way shut or open. */
interface LidAnim {
  lid: ContainerLid
  from: number
  to: number
  age: number
  ms: number
}

export interface StageRendererDeps {
  room: ChoreRoom
  canvas: HTMLCanvasElement
  soundHook?: (patchId: string) => void
  reducedMotion: boolean
}

/** How many rows the containers wrap into, for the shape of the screen. */
export function rowsForAspect(aspect: number): number {
  return aspect >= L.oneRowAspect ? 1 : aspect >= 0.7 ? 2 : 3
}

/** Fast ease-out matching feel.interaction.snapEase closely enough for a tween. */
function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

export class StageRenderer {
  readonly group = new THREE.Group()

  private layout: StageLayout | null = null
  private affordances: StageAffordanceProfile = { capacityCue: 'walls', snap: 'hard', showFillCount: false }
  private reducedMotion: boolean

  private readonly units = new Map<string, THREE.Mesh>()
  private readonly containers = new Map<string, THREE.Group>()
  private source: THREE.Group | null = null
  private lever: THREE.Group | null = null
  private tweens: Tween[] = []
  /** Secondary motion on top of each moving piece's resting pose (`handling.ts`). Empty in reduced motion. */
  private readonly handling = new Map<THREE.Mesh, Handling>()
  private nudges: Nudge[] = []
  /** Pieces just set down and not yet moved to their places (consumed by the `sync` that follows). */
  private readonly landing = new Set<THREE.Mesh>()
  /** Landing cues already played since the last frame: a batch of drops in one frame sounds once. */
  private readonly cuesThisFrame = new Set<string>()
  private grabbed: string | null = null
  private snapshot: StageSnapshot | null = null
  private cell: Cell = DEFAULT_CELL
  private pieceScale = LEGACY_MAX_SCALE
  private containerFit = { k: 1, regionW: 0.88, regionD: 0.64, floor: 0.065, squash: 1 }
  private supplyRegion = { w: 1.1, d: 0.81 }
  private supplyShiftX = 0
  private plan: Plan | null = null
  private arrangement = ''
  private overview: [number, number, number, number, FrameOptions?] = [2.6, 1.4, 0, 0]
  private closeUpId: string | null = null
  /** What plays once a job is finished: animals, a cart, straw. One at a time. */
  private readonly director: Director
  /** The press motion of the commit control: the same whatever the arrangement. */
  private press: PressMotion | null = null
  private readonly lids = new Map<THREE.Object3D, ContainerLid>()
  private lidAnims: LidAnim[] = []
  private pendingPress: PressMotion | null = null

  private readonly raycaster = new THREE.Raycaster()
  private readonly dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LIFT_Y)

  constructor(private readonly deps: StageRendererDeps) {
    this.reducedMotion = deps.reducedMotion
    deps.room.props.add(this.group)
    this.director = new Director(
      {
        group: this.group,
        sound: (id) => this.deps.soundHook?.(id),
        closeUp: () => this.closeUpId !== null,
        span: (z) => visibleSpan(this.deps.room.camera, this.deps.room.props.position.y, z),
      },
      deps.reducedMotion,
    )
  }

  // ---------------------------------------------------------------------------
  // Build
  // ---------------------------------------------------------------------------

  setLayout(layout: StageLayout): void {
    this.clear()
    this.layout = layout

    // Fixed positions, assigned once. Re-packing them as crates appeared made
    // the row slide sideways mid-interaction — units landed in the wrong crate
    // and a child would lose track of what they had already filled. Crates are
    // used in order, so the visible ones are always a contiguous prefix and
    // never leave a gap.
    const style = layout.propStyle ?? 'crates'
    const base = CONTAINER_BASE[style] ?? CONTAINER_BASE.crates!

    // Reflow for the shape of the screen. One long row is right on a landscape
    // desktop and unusable on a portrait tablet, where the horizontal field of
    // view is the narrow one — the row simply fell off both edges.
    const aspect = this.deps.room.camera.aspect

    // The pieces come first: everything else on the bench is sized round them.
    // A piece is measured, not assumed, so a slim carrot is not given a cell
    // built for a bale, and the whole bench can be drawn that much tighter.
    const cell: Cell = { x: 0, z: 0 }
    let pieceHeight = 0
    // Pieces differ in how far they reach on screen (a token is a small flat
    // disc, a carrot a long one). They are drawn at whatever scale brings the
    // reach to the same size, so a job of tokens is as easy to see as a job of
    // carrots.
    let reachFactor = Infinity
    for (const spec of layout.units) {
      const m = this.buildUnit(spec.kind)
      const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3())
      const c = cellFor(m.geometry, size)
      cell.x = Math.max(cell.x, c.x)
      cell.z = Math.max(cell.z, c.z)
      pieceHeight = Math.max(pieceHeight, size.y)
      const reach = Math.max(size.x, size.z * 0.866 + size.y * 0.5)
      reachFactor = Math.min(reachFactor, Math.min(L.pieceReachMax, Math.max(L.pieceReachMin, L.pieceReach / reach)))
      m.userData.baseHeight = -new THREE.Box3().setFromObject(m).min.y
      m.userData.handling = handlingClassFor(spec.kind)
      // On Full graphics each piece sits on its own small shadow, which keeps
      // neighbours apart to the eye. The room decides whether there are any.
      m.castShadow = m.receiveShadow = true
      this.group.add(m)
      this.units.set(spec.id, m)
    }
    if (cell.x === 0) Object.assign(cell, DEFAULT_CELL)
    const count = layout.units.length
    const scale = pieceScaleFor(count) * (Number.isFinite(reachFactor) ? reachFactor : 1)
    this.cell = cell
    this.pieceScale = scale

    // Containers are sized to what they will hold at that piece scale, no
    // bigger: a crate for three carrots does not need the floor of a barn.
    const total = Math.max(1, layout.containers.length)
    let k: number = L.containerScaleMin
    for (const spec of layout.containers) {
      const expected = Math.max(1, style === 'bowls' ? Math.ceil(count / total) : spec.capacity)
      const need = layoutExtent(expected, base.regionW, base.regionD, cell, scale)
      k = Math.max(k, need.w / base.regionW, need.d / base.regionD)
    }
    k = Math.min(k, L.containerScaleMax)
    this.containerFit = {
      k,
      regionW: base.regionW * k,
      regionD: base.regionD * k,
      floor: base.floor * k,
      squash: base.squash,
    }

    // The vessel the heap is drawn from, and the lever: their size is needed to
    // decide how the bench is arranged, so they are built before anything is placed.
    this.source = buildSourceVessel(layout.sourceStyle ?? 'basket')
    this.lever = layout.commitStyle === 'bell' ? this.buildBell() : this.buildLever()
    this.press = this.pendingPress
    this.pendingPress = null
    // The lever keeps its proportions to the containers when they are small.
    this.lever.scale.setScalar(Math.min(1, k))
    const extent = (obj: THREE.Object3D) => {
      const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3())
      return { w: size.x, d: size.z }
    }
    this.plan = {
      total,
      count,
      cell,
      scale,
      pieceHeight,
      cw: base.w * k,
      cd: base.d * k,
      floor: base.floor * k,
      surface: this.source.userData.surface as number,
      well: this.source.userData.well as Well,
      vessel: extent(this.source),
      lever: extent(this.lever),
    }

    // The grid is sized on EVERY container, spare included. It used to be
    // sized on the expected count alone — to keep the visible row balanced —
    // while all of them were still placed into it, so the spare crate had no
    // cell and spilled out of the grid: an extra column past the lever in
    // landscape, and in portrait an extra row that landed on top of the basket
    // the child was drawing from. The row now sits a little off-centre when
    // the spare is hidden, which it already did anyway: crates are revealed
    // one at a time, left to right.
    const arrangement = arrange(this.plan, aspect, this.deps.room)
    this.arrangement = arrangement.key
    const { cols } = arrangement
    const bench = benchLayout(this.plan, cols, arrangement.heapAspect)
    const { rowW, gridD, stripW, frontEdge } = bench
    const cw = this.plan.cw
    const cd = this.plan.cd

    layout.containers.forEach((spec, i) => {
      const crate =
        style === 'bowls'
          ? this.buildBowl()
          : style === 'buckets'
            ? buildBucket(spec.capacity, this.cueFit())
            : style === 'trays'
              ? buildTray(spec.capacity, this.cueFit())
              : this.buildCrate(spec.capacity)
      crate.scale.set(k, k, k * (style === 'buckets' ? base.squash : 1) * (crate.scale.z || 1))
      const r = Math.floor(i / cols)
      const c = i % cols
      crate.position.set(
        -rowW / 2 + cw / 2 + c * (cw + L.containerGap),
        0,
        -gridD / 2 + cd / 2 + r * (cd + L.rowGap),
      )
      this.group.add(crate)
      this.containers.set(spec.id, crate)
    })

    // The source: a heap of pieces in the layout the screen suits, and a vessel
    // just big enough to hold that heap. Keep the basket and the lever apart
    // enough that a near-miss between them is never ambiguous, but no further.
    const fitted = bench.src
    this.supplyRegion = fitted.region
    this.source.scale.set(fitted.sx, 1, fitted.sz)
    this.supplyShiftX = this.plan.well.cx * fitted.sx
    this.group.add(this.source)
    this.group.add(this.lever)

    // Lay the strip out from where the pieces of each thing really end.
    const sourceBox = new THREE.Box3().setFromObject(this.source)
    const leverBox = new THREE.Box3().setFromObject(this.lever)
    const sourceW = sourceBox.max.x - sourceBox.min.x
    const leverW = leverBox.max.x - leverBox.min.x
    this.source.position.set(
      -stripW / 2 - sourceBox.min.x,
      0,
      frontEdge - sourceBox.min.z,
    )
    this.lever.position.set(
      stripW / 2 - leverBox.max.x,
      0,
      frontEdge + (sourceBox.max.z - sourceBox.min.z) / 2 - (leverBox.min.z + leverBox.max.z) / 2,
    )

    // The boxes below are in world space: bring the stage's matrices up to date
    // (a first layout runs before anything has been drawn).
    this.group.updateWorldMatrix(true, true)

    // Tell the room how much surface it has to show, measured from where the
    // props actually are rather than from a generous guess. The basket's rim is
    // the widest thing at the front; the crate row is the widest at the back.
    const bounds = new THREE.Box3().setFromObject(this.group)
    this.overview = [
      Math.max(-bounds.min.x, bounds.max.x) + L.frameMargin,
      (bounds.max.z - bounds.min.z) / 2 + L.frameMargin * 0.6,
      (bounds.min.z + bounds.max.z) / 2,
      0,
      {
        height: bounds.max.y - this.deps.room.props.position.y,
        fill: L.fill,
        // Frame the props themselves, each with the headroom its pieces need.
        boxes: [
          ...[...this.containers.values(), this.source, this.lever].map((prop) => {
            const box = new THREE.Box3().setFromObject(prop)
            // A piece standing in a container or on the heap reaches this high.
            const floor = prop === this.source ? (this.source.userData.surface as number) : prop === this.lever ? 0 : this.containerFit.floor
            if (prop !== this.lever) box.max.y = Math.max(box.max.y, this.deps.room.props.position.y + floor + pieceHeight * scale)
            return box
          }),
          // However small the job, the bench is never framed tighter than this, so
          // a two-scoop job is not blown up until the bell fills the screen.
          minimumFrame(bounds, this.deps.room.props.position.y),
        ],
      },
    ]
    this.lookCloser(this.closeUpId)

    this.applyAffordances()
  }

  /** What the cue rings of a container need to sit where the pieces will. */
  private cueFit(): CueFit {
    const { k, regionW, regionD, floor, squash } = this.containerFit
    return { cell: this.cell, scale: this.pieceScale, k, regionW, regionD, floor, squash }
  }

  /**
   * What the child is carrying, drawn as itself.
   *
   * The kind comes straight from the task's item kind, so the props follow the
   * words with no separate list to keep in step. The art lives in `pieceArt`
   * (shared with the egg tray): one mesh per piece, one geometry per kind.
   *
   * A Mesh, not a Group, because grabbing, tweening and hit-testing all address
   * units as single meshes.
   */
  private buildUnit(kind: string): THREE.Mesh {
    return buildPieceMesh(kind)
  }

  private buildCrate(capacity: number): THREE.Group {
    const g = new THREE.Group()
    g.add(crateBody())

    // Capacity cue — shown only when the scaffold profile allows it. This is
    // the 3D descendant of the ghost slots and it announces the group size.
    const cues = cueRings(capacity, false, this.cueFit())
    g.add(cues)
    g.userData.cues = cues
    return g
  }

  /** An open bowl: no capacity, no lid — sharing has no "full". */
  private buildBowl(): THREE.Group {
    const g = new THREE.Group()
    g.add(bowlBody())
    g.userData.cues = new THREE.Group() // bowls carry no capacity cue at all
    g.add(g.userData.cues)
    g.scale.z = CONTAINER_BASE.bowls!.squash
    return g
  }

  /**
   * A feed bell on a post: the bell hangs from an arm and swings, with a clapper
   * that swings a beat behind it. Same footprint as it has always had.
   */
  private buildBell(): THREE.Group {
    const g = new THREE.Group()
    const pivot = new THREE.Group()
    pivot.name = 'bell-pivot'
    pivot.position.set(0, 0.9, 0.14)
    const clapper = new THREE.Group()
    clapper.position.set(0, -0.12, 0)
    clapper.add(sculpt(bellClapper))
    pivot.add(sculpt(bellBody), clapper)
    g.add(sculpt(bellStand), pivot)

    this.pendingPress = {
      bell: {
        pivot,
        clapper,
        swing: new DampedSwing(PF.bell.hz, PF.bell.settleMs),
        clap: new DampedSwing(PF.bell.hz * 1.08, PF.bell.settleMs),
        clapDelay: 0,
      },
    }
    return g
  }

  private buildLever(): THREE.Group {
    const g = new THREE.Group()
    // The handle turns about the top of the post, so a pull throws it over.
    const hinge = new THREE.Group()
    hinge.name = 'lever-handle'
    hinge.position.set(0, 0.56, 0.06)
    const rest = -0.32
    hinge.rotation.x = rest
    hinge.add(sculpt(leverHandle))
    g.add(sculpt(leverStand), hinge)
    this.pendingPress = { lever: { handle: hinge, rest, throw: new LeverThrow() } }
    return g
  }

  // ---------------------------------------------------------------------------
  // State reflection
  // ---------------------------------------------------------------------------

  setAffordances(profile: StageAffordanceProfile): void {
    this.affordances = profile
    this.applyAffordances()
  }

  private applyAffordances(): void {
    const show = this.affordances.capacityCue === 'slots'
    for (const crate of this.containers.values()) {
      const cues = crate.userData.cues as THREE.Group | undefined
      if (cues) cues.visible = show
      // Visibility belongs to the crate-stack logic in applyCrateVisibility;
      // affordances only decide how much a shown crate reveals.
    }
  }

  /**
   * Only show crates that are in use, plus the next empty one.
   *
   * Standing every possible crate up meant five empty baskets for eight eggs —
   * mathematically fine, visually nonsense, and it invited counting the crates
   * instead of reasoning about them. The rest wait as a flat-packed stack.
   */
  private applyCrateVisibility(snapshot: StageSnapshot): void {
    if (!this.layout) return
    if (this.layout.propStyle === 'bowls') {
      for (const crate of this.containers.values()) crate.visible = true
      return
    }
    let nextEmptyShown = false
    for (const spec of this.layout.containers) {
      const crate = this.containers.get(spec.id)
      if (!crate) continue
      const inUse = (snapshot.contents[spec.id]?.length ?? 0) > 0
      if (inUse) {
        crate.visible = true
      } else if (!nextEmptyShown) {
        crate.visible = true // the one you can start filling next
        nextEmptyShown = true
      } else {
        crate.visible = false // still on the stack
      }
    }
  }

  /** Reflect an accepted model state. Never expresses correctness. */
  sync(snapshot: StageSnapshot, animate = true): void {
    if (!this.layout) return
    this.snapshot = snapshot
    this.applyCrateVisibility(snapshot)

    const fit = this.containerFit
    for (const [cid, contents] of Object.entries(snapshot.contents)) {
      const crate = this.containers.get(cid)
      if (!crate) continue
      const cap = this.layout.containers.find((c) => c.id === cid)?.capacity ?? contents.length
      const open = this.layout.propStyle === 'bowls'
      const places = pieceLayout(open ? contents.length : cap, fit.regionW, fit.regionD, this.cell, this.pieceScale)
      contents.forEach((uid, i) => {
        const m = this.units.get(uid)
        if (!m) return
        const target = crate.position.clone().add(places.position(i, fit.floor, m.userData.baseHeight))
        this.moveUnit(m, target, animate, places.scale, crate)
      })
      // A shut lid is a clear pane: the contents stay visible for recounting.
      this.setLatched(crate, snapshot.latched.includes(cid), animate)
    }

    // The heap keeps one size as it is taken from: it only ever rearranges.
    const supply = pieceLayout(snapshot.source.length, this.supplyRegion.w, this.supplyRegion.d, this.cell, this.pieceScale)
    snapshot.source.forEach((uid, i) => {
      const m = this.units.get(uid)
      if (!m || !this.source) return
      const target = this.source.position.clone().add(supply.position(i, this.source.userData.surface ?? 0.24, m.userData.baseHeight))
      target.x += this.supplyShiftX
      this.moveUnit(m, target, animate, supply.scale, this.source)
    })

    this.landing.clear()
    this.grabbed = snapshot.grabbed
    if (this.closeUpId) this.lookCloser(this.closeUpId)
  }

  /** The container's lid, made the first time it is wanted. */
  private lidOf(crate: THREE.Object3D): ContainerLid {
    let lid = this.lids.get(crate)
    if (lid) return lid
    const style = this.layout?.propStyle ?? 'crates'
    const round = style === 'buckets' || style === 'bowls'
    const shape: LidShape = round ? 'round' : 'rect'
    // Local to the container, so it scales with it. A pail's rim is round and
    // shallower than a crate is wide; a tray's border stands a little lower.
    const w = round ? 1.26 : CRATE_W * 0.99
    const d = round ? 1.26 : CRATE_W * 0.7 * 0.99
    const hingeZ = round ? -0.63 : -CRATE_W * 0.35 * 0.99
    const y = style === 'trays' ? 0.1 : style === 'buckets' ? CRATE_H : CRATE_H + 0.03
    lid = new ContainerLid(shape, w, d, hingeZ, y)
    crate.add(lid.pivot)
    this.lids.set(crate, lid)
    return lid
  }

  /** Latching drops the lid shut; unlatching lifts it away. Instant when there is no animating. */
  private setLatched(crate: THREE.Object3D, latched: boolean, animate: boolean): void {
    const existing = this.lids.get(crate)
    if (!latched && !existing) return
    const lid = existing ?? this.lidOf(crate)
    const to = latched ? 1 : 0
    const moving = this.lidAnims.find((a) => a.lid === lid)
    if (moving?.to === to) return
    if (!moving && Math.abs(lid.amount - to) < 1e-3) return
    this.lidAnims = this.lidAnims.filter((a) => a.lid !== lid)
    if (!animate || this.reducedMotion) {
      lid.set(to)
      return
    }
    if (latched) this.deps.soundHook?.('stage.latch')
    this.lidAnims.push({
      lid,
      from: lid.amount,
      to,
      age: 0,
      ms: latched ? PF.lid.crateDropMs : PF.lid.crateLiftMs,
    })
  }

  private moveUnit(m: THREE.Mesh, to: THREE.Vector3, animate: boolean, scale: number, host?: THREE.Object3D): void {
    const landing = this.landing.has(m) && animate && !this.reducedMotion
    const moving = this.tweens.find(t => t.obj === m)
    const h = this.handling.get(m)
    if (h?.phase === 'settle' && !landing) {
      // A piece still settling where it already belongs is left to finish. If
      // its place has moved on (a neighbour joined and the bowl re-laid its
      // pieces), it goes on settling while the place glides to the new spot.
      if (h.rest.distanceToSquared(to) < 1e-6 && Math.abs(h.restScale.x - scale) < 0.001) return
      if (animate && !this.reducedMotion) {
        m.userData.restScale = scale
        h.retarget(to, va.setScalar(scale), feel.interaction.snapMs)
        return
      }
    }
    if (animate && moving?.to.distanceToSquared(to) === 0 && moving.toScale === scale) {
      if (landing) {
        moving.landing = true
        moving.host = host
      }
      return
    }
    if (!moving && !landing && m.position.distanceToSquared(to) < 1e-6 && Math.abs(m.scale.x - scale) < 0.001) return
    m.userData.restScale = scale
    this.tweens = this.tweens.filter(t => t.obj !== m)
    // A piece on its way to land, moved on again before it arrives (the next
    // drop of a batch re-lays the bowl), is still on its way to land.
    const keepLanding = !landing && moving?.landing === true && animate && !this.reducedMotion
    if (!landing && !keepLanding) this.dropHandling(m)
    if (!animate || this.reducedMotion) {
      m.position.copy(to)
      m.scale.setScalar(scale)
      return
    }
    if (landing) {
      // Let go: the carry pose and swing fade out over the snap, then it settles.
      const cls = m.userData.handling as HandlingClass | null
      if (cls && !this.handling.has(m)) this.handling.set(m, new Handling(cls, m))
    }
    this.tweens.push({
      obj: m,
      from: m.position.clone(),
      to: to.clone(),
      fromScale: m.scale.x,
      toScale: scale,
      ms: feel.interaction.snapMs,
      age: 0,
      overshoot: true,
      landing: (landing || keepLanding) && this.handling.has(m),
      host: host ?? (keepLanding ? moving?.host : undefined),
    })
  }

  /** Forget a piece's handling, leaving it in its canonical resting rotation. */
  private dropHandling(m: THREE.Mesh): void {
    const h = this.handling.get(m)
    if (!h) return
    h.finish()
    this.handling.delete(m)
  }

  /** One small dip of the container a piece lands in. The same for every landing. */
  private nudgeContainer(host: THREE.Object3D): void {
    const live = this.nudges.find(n => n.obj === host)
    if (live) live.age = 0
    else this.nudges.push({ obj: host, rest: host.scale.clone(), age: 0 })
  }

  /** Lift feedback on a successful grab. */
  onGrabbed(unitId: string): void {
    const m = this.units.get(unitId)
    if (!m) return
    this.grabbed = unitId
    this.dropHandling(m)
    const cls = m.userData.handling as HandlingClass | null
    if (cls && !this.reducedMotion) this.handling.set(m, new Handling(cls, m))
    if (this.reducedMotion) {
      m.scale.setScalar((m.userData.restScale ?? 1) * feel.interaction.pickupScale)
      return
    }
    this.tweens = this.tweens.filter((t) => t.obj !== m)
    this.tweens.push({
      obj: m,
      from: m.position.clone(),
      to: m.position.clone().setY(LIFT_Y),
      fromScale: m.scale.x,
      toScale: (m.userData.restScale ?? 1) * feel.interaction.pickupScale,
      ms: feel.interaction.pickupMs,
      age: 0,
      overshoot: false,
    })
    this.deps.soundHook?.('stage.pickup')
  }

  /** A rejected drop: a short physical bump, never a punitive shake. */
  onRejected(unitId: string): void {
    const m = this.units.get(unitId)
    if (!m || this.reducedMotion) return
    const bump = feel.interaction.rejectBumpPx / 240
    this.tweens = this.tweens.filter((t) => t.obj !== m)
    this.tweens.push({
      obj: m,
      from: m.position.clone().add(new THREE.Vector3(0, bump, 0)),
      to: m.position.clone(),
      fromScale: m.scale.x,
      toScale: m.userData.restScale ?? 1,
      ms: feel.interaction.rejectMs,
      age: 0,
      overshoot: false,
    })
    this.deps.soundHook?.('stage.reject')
  }

  /**
   * A piece has been set down (the `sync` that follows moves it to its place).
   * It lands with the sound of what it is made of: one sound per landing, and
   * a batch of drops in a single frame (a demonstration) is heard once.
   */
  onPlaced(unitId?: string): void {
    this.grabbed = null
    const m = unitId !== undefined ? this.units.get(unitId) : undefined
    const cls = (m?.userData.handling as HandlingClass | null | undefined) ?? null
    if (m && cls && !this.reducedMotion) this.landing.add(m)
    const cue = landingCueFor(cls)
    if (cls) {
      if (this.cuesThisFrame.has(cue)) return
      this.cuesThisFrame.add(cue)
    }
    this.deps.soundHook?.(cue)
  }

  onLatched(): void {
    this.deps.soundHook?.('stage.latch')
  }

  /**
   * The commit control has been pressed. It answers the press itself: the bell
   * rings and swings, the handle is thrown over and back. Nothing here knows
   * whether what was arranged is right, so both look the same by construction.
   */
  onLever(): void {
    this.deps.soundHook?.(this.layout?.commitStyle === 'bell' ? 'stage.bell' : 'stage.clunk')
    const press = this.press
    if (!press || this.reducedMotion) return
    if (press.bell) {
      press.bell.swing.kick(PF.bell.swingRad)
      press.bell.clapDelay = 45
    }
    press.lever?.throw.kick()
  }

  // ---------------------------------------------------------------------------
  // Per-frame
  // ---------------------------------------------------------------------------

  tick(dtSeconds: number): void {
    this.cuesThisFrame.clear()
    this.director.tick(dtSeconds)
    this.stepPress(dtSeconds * 1000)
    this.stepLids(dtSeconds * 1000)
    if (this.tweens.length === 0 && this.handling.size === 0 && this.nudges.length === 0) return
    const dt = dtSeconds * 1000
    const still: Tween[] = []
    const arrived: Tween[] = []
    for (const t of this.tweens) {
      t.age += dt
      const raw = Math.min(1, t.age / t.ms)
      const e = easeOut(raw)
      t.obj.position.lerpVectors(t.from, t.to, e)
      if (t.overshoot && raw > 0.82 && raw < 1) {
        // A 2% settle: enough to read as arrival, small enough that the
        // perceived quantity never changes.
        const k = (raw - 0.82) / 0.18
        t.obj.scale.setScalar(t.toScale * (1 - feel.interaction.snapOvershoot * (1 - k)))
      } else {
        t.obj.scale.setScalar(t.fromScale + (t.toScale - t.fromScale) * e)
      }
      if (t.landing) this.handling.get(t.obj as THREE.Mesh)?.release(raw)
      if (raw < 1) still.push(t)
      else {
        t.obj.position.copy(t.to)
        t.obj.scale.setScalar(t.toScale)
        if (t.landing) arrived.push(t)
      }
    }
    this.tweens = still
    this.stepHandling(dtSeconds, arrived)
    this.stepNudges(dt)
  }

  /** The bell and the handle, a frame at a time. */
  private stepPress(ms: number): void {
    const press = this.press
    if (!press) return
    const b = press.bell
    if (b && (b.swing.live || b.clap.live || b.clapDelay > 0)) {
      if (b.clapDelay > 0) {
        b.clapDelay -= ms
        if (b.clapDelay <= 0) b.clap.kick(-PF.bell.clapperRad * 0.7 - PF.bell.clapperLagRad * 0.3)
      }
      b.swing.step(ms)
      b.clap.step(ms)
      // Seen from above the bell swings across and toward the child, so the
      // mouth opens to the eye and the clapper shows.
      b.pivot.rotation.z = b.swing.value
      b.pivot.rotation.x = b.swing.value * 0.55
      b.clapper.rotation.z = b.clap.value
      b.clapper.rotation.x = -b.clap.value * 0.5
    }
    const l = press.lever
    if (l && l.throw.live) {
      l.throw.step(ms)
      l.handle.rotation.x = l.rest + l.throw.value
    }
  }

  private stepLids(ms: number): void {
    if (this.lidAnims.length === 0) return
    this.lidAnims = this.lidAnims.filter((a) => {
      a.age += ms
      const k = Math.min(1, a.age / a.ms)
      // Closing drops (it speeds up, then rests with a small rebound); opening lifts away.
      const e = a.to === 1 ? (k < 0.75 ? Math.pow(k / 0.75, 2) : 1 + Math.sin(((k - 0.75) / 0.25) * Math.PI) * 0.035) : easeOut(k)
      a.lid.set(lerp(a.from, a.to, Math.min(1, e)))
      if (k >= 1) {
        a.lid.set(a.to)
        return false
      }
      return true
    })
  }

  /** The secondary motion: carry swing, then the settle once a piece has arrived. */
  private stepHandling(dtSeconds: number, arrived: Tween[]): void {
    for (const t of arrived) {
      const m = t.obj as THREE.Mesh
      const h = this.handling.get(m)
      if (!h) continue
      h.beginSettle(t.to, va.setScalar(t.toScale))
      if (t.host) this.nudgeContainer(t.host)
    }
    for (const [m, h] of this.handling) {
      if (h.phase === 'carry') {
        h.stepCarry(dtSeconds, this.tweens.some(t => t.obj === m))
      } else if (h.phase === 'settle' && !arrived.some(t => t.obj === m)) {
        if (h.stepSettle(dtSeconds * 1000)) this.handling.delete(m)
      }
    }
  }

  private stepNudges(ms: number): void {
    const total = feel.handling.containerNudgeMs
    this.nudges = this.nudges.filter(n => {
      n.age += ms
      if (n.age >= total) {
        n.obj.scale.copy(n.rest)
        return false
      }
      const dip = 1 - (1 - feel.handling.containerNudgeScale) * Math.sin((Math.PI * n.age) / total)
      n.obj.scale.copy(n.rest).multiplyScalar(dip)
      return true
    })
  }

  /** Carried unit follows the pointer exactly — no smoothing (followSmoothing: 0). */
  dragTo(px: number, py: number): void {
    if (!this.grabbed) return
    const m = this.units.get(this.grabbed)
    if (!m) return
    const hit = this.planePoint(px, py)
    if (hit) {
      m.position.copy(hit)
      m.scale.setScalar((m.userData.restScale ?? 1) * feel.interaction.pickupScale)
    }
  }

  private ndc(px: number, py: number): THREE.Vector2 {
    const r = this.deps.canvas.getBoundingClientRect()
    return new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1)
  }

  private planePoint(px: number, py: number): THREE.Vector3 | null {
    this.raycaster.setFromCamera(this.ndc(px, py), this.deps.room.camera)
    const out = new THREE.Vector3()
    return this.raycaster.ray.intersectPlane(this.dragPlane, out) ? out : null
  }

  // ---------------------------------------------------------------------------
  // Hit testing — art and touch geometry are separate
  // ---------------------------------------------------------------------------

  /**
   * @param targetsOnly While a unit is being carried, only places you can put
   * it down are pickable. Otherwise tapping a part-filled crate would pull a
   * unit back out of it instead of adding to it — which stopped every crate at
   * two.
   */
  hitTest(px: number, py: number, targetsOnly = false): string | null {
    // Units and the lever pick precisely.
    this.raycaster.setFromCamera(this.ndc(px, py), this.deps.room.camera)
    const pickable: THREE.Object3D[] = []
    if (!targetsOnly) for (const [, m] of this.units) pickable.push(m)
    const hits = this.raycaster.intersectObjects(pickable, true)
    for (const h of hits) {
      for (const [id, m] of this.units) if (m === h.object) return id
    }

    // Containers and the source accept inside an invisible margin, so a
    // near-miss still lands. The meshes themselves do not grow.
    const pad = feel.interaction.softTargetExpansionPx
    let best: { id: string; d: number } | null = null
    const consider = (id: string, obj: THREE.Object3D): void => {
      const r = this.screenRect(obj)
      if (!r) return
      const inside =
        px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad
      if (!inside) return
      const cx = r.x + r.w / 2
      const cy = r.y + r.h / 2
      const d = Math.hypot(px - cx, py - cy)
      if (!best || d < best.d) best = { id, d }
    }
    for (const [id, crate] of this.containers) if (crate.visible) consider(id, crate)
    if (this.source && this.layout) consider(this.layout.sourceId, this.source)
    // The lever is a big obvious control, and precise raycasting made its
    // bounding-box centre a hole: a thin post with the bell at the top, so
    // aiming at the middle of it hit nothing at all.
    if (this.lever && this.layout) consider(this.layout.leverId, this.lever)
    return best ? (best as { id: string; d: number }).id : null
  }

  /** Screen-space bounding rect of an object, for hit tests and focus proxies. */
  screenRect(obj: THREE.Object3D): { x: number; y: number; w: number; h: number } | null {
    const box = new THREE.Box3().setFromObject(obj)
    if (box.isEmpty()) return null
    const r = this.deps.canvas.getBoundingClientRect()
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    const v = new THREE.Vector3()
    for (let i = 0; i < 8; i++) {
      v.set(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      )
      v.project(this.deps.room.camera)
      const sx = r.left + ((v.x + 1) / 2) * r.width
      const sy = r.top + ((1 - v.y) / 2) * r.height
      minX = Math.min(minX, sx)
      maxX = Math.max(maxX, sx)
      minY = Math.min(minY, sy)
      maxY = Math.max(maxY, sy)
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
  }

  rectOf(id: string): { x: number; y: number; w: number; h: number } | null {
    const target =
      this.units.get(id) ??
      this.containers.get(id) ??
      (id === this.layout?.sourceId ? this.source : null) ??
      (id === this.layout?.leverId ? this.lever : null)
    if (!target || !target.visible) return null
    return this.screenRect(target)
  }

  setWorkInsets(top: number, bottom: number): void {
    this.deps.room.setWorkInsets?.(top, bottom)
  }

  closeUpTargets(): CloseUpTarget[] {
    if (!this.layout) return []
    const targets: CloseUpTarget[] = [{id:this.layout.sourceId, kind:this.layout.sourceStyle ?? 'basket'}]
    const kind = this.layout.propStyle ?? 'crates'
    this.layout.containers.forEach((spec, index) => {
      if (this.containers.get(spec.id)?.visible) {
        targets.push({id:spec.id, kind, number:index + 1, name:this.layout?.containerLabels?.[index]})
      }
    })
    return targets
  }

  lookCloser(id: string | null): void {
    const target = id === this.layout?.sourceId ? this.source : id && this.containers.get(id)
    this.group.traverse(object => object.layers.disable(1))
    this.closeUpId = target ? id : null
    this.deps.room.camera.layers.set(target ? 1 : 0)
    if (!target) {
      this.deps.room.frameContent(...this.overview)
      return
    }
    target.traverse(object => object.layers.enable(1))
    const contents = id === this.layout?.sourceId ? this.snapshot?.source : this.snapshot?.contents[id!]
    for (const unitId of contents ?? []) this.units.get(unitId)?.traverse(object => object.layers.enable(1))
    const bounds = new THREE.Box3().setFromObject(target)
    const size = bounds.getSize(new THREE.Vector3())
    const centre = bounds.getCenter(new THREE.Vector3())
    this.deps.room.frameContent(size.x / 2 + 0.08, size.z / 2 + 0.12, centre.z, centre.x)
  }

  /** True when a resize changed the shape enough to need a fresh layout. */
  needsRelayout(): boolean {
    return this.layout !== null && this.plan !== null && arrange(this.plan, this.deps.room.camera.aspect, this.deps.room).key !== this.arrangement
  }

  /** True while any tween is in flight — proxies must track moving objects. */
  isAnimating(): boolean {
    if (this.tweens.length > 0 || this.nudges.length > 0 || this.lidAnims.length > 0) return true
    if (this.director.active) return true
    const press = this.press
    if (press?.bell && (press.bell.swing.live || press.bell.clap.live || press.bell.clapDelay > 0)) return true
    if (press?.lever?.throw.live) return true
    for (const h of this.handling.values()) if (h.live) return true
    return false
  }

  /** The live handling state of a piece, for tests and the dev gallery. */
  handlingOf(unitId: string): Handling | undefined {
    const m = this.units.get(unitId)
    return m ? this.handling.get(m) : undefined
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on
    this.director.setReduced(on)
    if (on) {
      this.flushMotion()
      this.press?.bell?.swing.reset()
      this.press?.bell?.clap.reset()
      if (this.press?.bell) {
        this.press.bell.clapDelay = 0
        this.press.bell.pivot.rotation.set(0, 0, 0)
        this.press.bell.clapper.rotation.set(0, 0, 0)
      }
      if (this.press?.lever) {
        this.press.lever.throw.reset()
        this.press.lever.handle.rotation.x = this.press.lever.rest
      }
    }
  }

  /** Everything that is moving gets where it is going, at once. */
  private flushMotion(): void {
    for (const t of this.tweens) {
      t.obj.position.copy(t.to)
      t.obj.scale.setScalar(t.toScale)
    }
    this.tweens = []
    // Same end state, at once: no handling, no dip.
    for (const h of this.handling.values()) h.finish()
    this.handling.clear()
    for (const n of this.nudges) n.obj.scale.copy(n.rest)
    this.nudges = []
    for (const a of this.lidAnims) a.lid.set(a.to)
    this.lidAnims = []
  }

  // ---------------------------------------------------------------------------
  // Payoff — what a finished job does in the room. The view decides when to ask.
  // ---------------------------------------------------------------------------

  /** True while a payoff is playing. */
  get payoffActive(): boolean {
    return this.director.active
  }

  /**
   * Play a finish in the room. Resolves when it is done, skipped, cancelled or
   * could not be built: a payoff never holds anything up.
   */
  playOutcome(spec: StagePayoff): Promise<void> {
    if (!this.layout || !this.snapshot || this.containers.size === 0) return Promise.resolve()
    this.flushMotion()
    this.group.updateWorldMatrix(true, true)
    const stations = (): Station[] => this.stations()
    switch (spec.kind) {
      case 'visit':
        return this.director.play(
          () => new VisitScene(this.sceneCtx(), stations(), { modelId: spec.modelId, mode: spec.mode ?? 'eat', voice: spec.voice, chew: spec.chew }),
        )
      case 'bedding':
        return this.director.play(() => new BeddingScene(this.sceneCtx(), stations(), { sound: spec.sound }))
      case 'cart': {
        const ids = new Set(spec.loadIds)
        const loads = (): CartLoad[] =>
          stations()
            .filter((st) => ids.has(st.id))
            .map((st) => {
              const obj = this.containers.get(st.id)!
              return { ...st, obj, base: obj.position.clone(), lid: this.lidOf(obj) }
            })
        return this.director.play(() => {
          const l = loads()
          if (l.length === 0) throw new Error('nothing to carry')
          return new CartScene(this.sceneCtx(), l, { lidSound: spec.lidSound, rollSound: spec.rollSound })
        })
      }
    }
  }

  /** Jump the payoff to its end now. */
  skipOutcome(): void {
    this.director.finishNow()
  }

  private sceneCtx() {
    return {
      group: this.group,
      sound: (id: string) => this.deps.soundHook?.(id),
      closeUp: () => this.closeUpId !== null,
      span: (z: number) => visibleSpan(this.deps.room.camera, this.deps.room.props.position.y, z),
    }
  }

  /** The containers on the bench, as a scene sees them: where, how big, holding which pieces. */
  private stations(): Station[] {
    const plan = this.plan
    if (!this.layout || !plan || !this.snapshot) return []
    const rimY = (this.layout.propStyle === 'bowls' ? 0.17 : CRATE_H) * this.containerFit.k
    const out: Station[] = []
    for (const spec of this.layout.containers) {
      const obj = this.containers.get(spec.id)
      if (!obj || !obj.visible) continue
      const pieces = (this.snapshot.contents[spec.id] ?? [])
        .map((uid) => this.units.get(uid))
        .filter((m): m is THREE.Mesh => m !== undefined)
        .map(pieceRef)
      out.push({ id: spec.id, x: obj.position.x, z: obj.position.z, rx: plan.cw / 2, rz: plan.cd / 2, rimY, pieces })
    }
    return out
  }

  private clear(): void {
    // Unit geometry is shared by every piece of a kind (and cached in pieceArt),
    // so it is never disposed per unit.
    for (const m of this.units.values()) this.group.remove(m)
    this.units.clear()
    for (const c of this.containers.values()) this.group.remove(c)
    this.containers.clear()
    if (this.source) this.group.remove(this.source)
    if (this.lever) this.group.remove(this.lever)
    this.source = null
    this.lever = null
    this.press = null
    this.lids.clear()
    this.lidAnims = []
    // Whatever was playing ends with the room it was playing in.
    this.director.cancel()
    this.tweens = []
    // A rebuild (undo, restore) starts every piece afresh: nothing to carry over.
    this.handling.clear()
    this.nudges = []
    this.landing.clear()
  }

  destroy(): void {
    this.clear()
    this.deps.room.props.remove(this.group)
  }
}

// ---------------------------------------------------------------------------
// Vessels (G-15 container art) — standalone builders, headless-testable.
// The props follow the words (N-10): the source the child draws from and the
// container they pack into belong to the chore's own fiction.
// ---------------------------------------------------------------------------

/** How a patch of floor is divided up for `count` pieces of footprint `cell`. */
function gridShape(count: number, width: number, depth: number, cell: Cell) {
  // Cells are not square: aim for a grid whose proportions match the patch.
  const idealCols = Math.sqrt(count * (width / depth) * (cell.z / cell.x))
  const bulk = count >= 25
  const cols = bulk ? 5 * Math.max(1, Math.round(idealCols / 5)) : Math.max(1, Math.round(idealCols))
  // Leave a gutter every five pieces in a large supply, so a child can find
  // their place again without displaying the answer or drawing empty slots.
  const offset = (index: number) => bulk ? index + Math.floor(index / 5) * 0.55 : index
  const rows = Math.max(1, Math.ceil(count / cols))
  return { cols, rows, bulk, offset }
}

/** The floor `count` pieces need, at `scale`, laid out in a patch of this shape. */
function layoutExtent(count: number, width: number, depth: number, cell: Cell, scale: number): { w: number; d: number } {
  const { cols, rows, offset } = gridShape(count, width, depth, cell)
  return { w: (offset(cols - 1) + 1) * cell.x * scale, d: (offset(rows - 1) + 1) * cell.z * scale }
}

/** An empty patch of bench at least the least size the camera frames, centred on the props. */
function minimumFrame(around: THREE.Box3, benchY: number): THREE.Box3 {
  const centre = around.getCenter(new THREE.Vector3())
  return new THREE.Box3(
    new THREE.Vector3(centre.x - L.minFrameW / 2, benchY, centre.z - L.minFrameD / 2),
    new THREE.Vector3(centre.x + L.minFrameW / 2, benchY + 0.3, centre.z + L.minFrameD / 2),
  )
}

/** What the arrangement of the bench is decided from, once the pieces are measured. */
interface Plan {
  total: number
  count: number
  cell: Cell
  scale: number
  pieceHeight: number
  /** One container's footprint, and how high a piece in it stands off the bench. */
  cw: number
  cd: number
  floor: number
  surface: number
  well: Well
  /** The source vessel and the lever at scale 1, as they stand. */
  vessel: { w: number; d: number }
  lever: { w: number; d: number }
}

/** How the source vessel is sized to hold a heap of the plan's pieces in the given shape. */
function fitSource(plan: Plan, heapAspect: number) {
  const heap = layoutExtent(plan.count, heapAspect, 1, plan.cell, plan.scale)
  const needW = heap.w + 2 * L.wellMarginX
  const needD = heap.d + 2 * L.wellMarginZ + 0.5 * plan.pieceHeight * plan.scale
  const { well } = plan
  const sx = well.round ? (needW / 2 * L.wellRoundFit) / well.w : needW / well.w
  const sz = well.round ? (needD / 2 * L.wellRoundFit) / well.w : needD / well.d
  return { sx, sz, region: { w: heap.w, d: heap.d }, w: plan.vessel.w * sx, d: plan.vessel.d * sz }
}

/** Where everything stands for one arrangement, centred on the middle of the containers. */
function benchLayout(plan: Plan, cols: number, heapAspect: number) {
  const usedRows = Math.max(1, Math.ceil(plan.total / cols))
  const rowW = cols * plan.cw + (cols - 1) * L.containerGap
  const gridD = usedRows * plan.cd + (usedRows - 1) * L.rowGap
  const src = fitSource(plan, heapAspect)
  const stripW = Math.max(rowW, src.w + L.containerGap + plan.lever.w)
  const frontEdge = gridD / 2 + L.frontGap
  return { usedRows, rowW, gridD, src, stripW, frontEdge }
}

/**
 * How the bench is arranged for a screen of this shape: how many rows the
 * containers stand in, and how wide a heap the source holds. Whichever makes the
 * whole bench fill the screen best wins, which is what makes the pieces big; a
 * landscape screen takes a wide, shallow bench and a portrait one a tall, narrow
 * one. A small bias keeps the rows wrapping the way `rowsForAspect` says unless
 * another shape is clearly better. With a room to measure in, each candidate is
 * judged by where the real camera would stand; without one, by a rough estimate.
 */
function arrange(plan: Plan, aspect: number, room?: ChoreRoom): { rows: number; cols: number; heapAspect: number; key: string } {
  const maxCols = aspect >= 1.1 ? 5 : 3
  const preferred = rowsForAspect(aspect)
  const stand = room?.props.position.y ?? 0.22
  const headroom = plan.pieceHeight * plan.scale
  let best: { rows: number; cols: number; heapAspect: number; key: string; cost: number } | null = null
  const seen = new Set<string>()
  for (let rows = 1; rows <= Math.min(6, plan.total); rows++) {
    const cols = Math.min(maxCols, Math.ceil(plan.total / rows))
    for (const heapAspect of L.heapAspects) {
      // A round vessel stretched past this looks like a tray, not a basket or a barrel.
      if (plan.well.round && heapAspect > L.roundHeapAspectMax) continue
      const key = `${cols}x${heapAspect}`
      if (seen.has(key)) continue
      seen.add(key)
      const bench = benchLayout(plan, cols, heapAspect)
      let cost: number
      if (room?.measureFit) {
        const boxes: THREE.Box3[] = []
        const top = stand + Math.max(L.containerHeight, plan.floor + headroom)
        for (let i = 0; i < plan.total; i++) {
          const x = -bench.rowW / 2 + plan.cw / 2 + (i % cols) * (plan.cw + L.containerGap)
          const z = -bench.gridD / 2 + plan.cd / 2 + Math.floor(i / cols) * (plan.cd + L.rowGap)
          boxes.push(new THREE.Box3(new THREE.Vector3(x - plan.cw / 2, stand, z - plan.cd / 2), new THREE.Vector3(x + plan.cw / 2, top, z + plan.cd / 2)))
        }
        const front = bench.frontEdge
        boxes.push(new THREE.Box3(
          new THREE.Vector3(-bench.stripW / 2, stand, front),
          new THREE.Vector3(-bench.stripW / 2 + bench.src.w, stand + Math.max(L.sourceHeight, plan.surface + headroom), front + bench.src.d),
        ))
        boxes.push(new THREE.Box3(
          new THREE.Vector3(bench.stripW / 2 - plan.lever.w, stand, front),
          new THREE.Vector3(bench.stripW / 2, stand + L.leverHeight, front + plan.lever.d),
        ))
        cost = room.measureFit(boxes, L.fill)
      } else {
        const depth = bench.gridD + L.frontGap + bench.src.d
        // Sideways the screen holds `aspect` units for every one it holds up; depth
        // is seen at a slant, and the props stand a little above the bench.
        cost = Math.max(bench.stripW / aspect, depth * 0.866 + 0.55)
      }
      cost *= 1 + L.rowBias * Math.abs(rows - preferred)
      if (!best || cost < best.cost - 1e-6) best = { rows, cols, heapAspect, key, cost }
    }
  }
  return best!
}

/** Everything the cue rings of a container need to sit where its pieces will. */
interface CueFit {
  cell: Cell
  scale: number
  k: number
  regionW: number
  regionD: number
  floor: number
  squash: number
}

/** Unit landing positions inside a container — shared by every container
 *  build so cues, drops and reflows always agree. Pieces are `cell` big at
 *  scale 1 and never drawn bigger than `maxScale`. */
function pieceLayout(count: number, width = 0.88, depth = 0.64, cell: Cell = DEFAULT_CELL, maxScale = LEGACY_MAX_SCALE) {
  // Reserve the entire silhouette, including the twine and ends on a bale.
  // A little more pitch in depth compensates for camera foreshortening.
  const { cols, rows, bulk, offset } = gridShape(count, width, depth, cell)
  const pitchX = Math.min(maxScale * cell.x, width / (offset(cols - 1) + 1))
  const pitchZ = Math.min(maxScale * cell.z, depth / (offset(rows - 1) + 1))
  const scale = Math.min(pitchX / cell.x, pitchZ / cell.z)
  function position(index: number, floor: number, baseHeight = UNIT_R) {
    const row = Math.floor(index / cols)
    const rowSize = Math.min(cols, count - row * cols)
    return new THREE.Vector3(
      (offset(index % cols) - offset((bulk ? cols : rowSize) - 1) / 2) * pitchX,
      floor + baseHeight * scale,
      (offset(row) - offset(rows - 1) / 2) * pitchZ,
    )
  }
  return { scale, position }
}

export function slotPositions(capacity: number): THREE.Vector3[] {
  const places = pieceLayout(capacity)
  return Array.from({length:capacity}, (_, i) => places.position(i, 0.065))
}

function cueRings(capacity: number, round: boolean, fit?: CueFit): THREE.Group {
  const cues = new THREE.Group()
  // Rings are children of the (scaled) container: work out where its pieces
  // stand in the room, then express that in the container's own units.
  const places = fit
    ? pieceLayout(capacity, fit.regionW, fit.regionD, fit.cell, fit.scale)
    : round ? pieceLayout(capacity) : pieceLayout(capacity, 1.13, 0.78)
  const kx = fit ? fit.k : 1
  const kz = fit ? fit.k * fit.squash : 1
  const floor = fit ? fit.floor : 0.065
  for (let i = 0; i < capacity; i++) {
    const p = places.position(i, floor)
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(UNIT_R, UNIT_R, 0.012, 16),
      mat(shade(P.woodLight, 0.86)),
    )
    ring.scale.set(places.scale / kx, 1, places.scale / kz)
    ring.position.set(p.x / kx, 0.062, p.z / kz)
    cues.add(ring)
  }
  return cues
}

/** The vessel the child draws units from: the chore's own, never one basket
 *  for everything. Unknown kinds keep the basket, so nothing ever vanishes. */
/** The part of a source vessel the pieces rest in, at scale 1: a round mouth (`w` is
 *  its radius) or a rectangle, and how far off the vessel's own centre it sits. */
interface Well {
  round: boolean
  w: number
  d: number
  cx: number
}

export function buildSourceVessel(kind: string): THREE.Group {
  const g = new THREE.Group()
  switch (kind) {
    // All source vessels stay LOW on purpose: the units stack at basket
    // height, so a tall vessel swallows them — the browser pass caught
    // scoops poking through a tall barrel's walls.
    case 'barrow':
      g.add(barrowBody())
      g.userData.surface = 0.26
      g.userData.vesselKind = 'barrow'
      g.userData.well = { round: false, w: 0.8, d: 0.5, cx: -0.06 } satisfies Well
      return g
    case 'bin':
      g.add(binBody())
      g.userData.surface = 0.27
      g.userData.vesselKind = 'bin'
      g.userData.well = { round: false, w: 0.72, d: 0.58, cx: 0 } satisfies Well
      return g
    case 'barrel':
      g.add(barrelBody())
      g.userData.surface = 0.255
      g.userData.vesselKind = 'barrel'
      g.userData.well = { round: true, w: 0.39, d: 0.39, cx: 0 } satisfies Well
      return g
    default:
      g.add(basketBody())
      g.userData.surface = 0.23
      g.userData.vesselKind = 'basket'
      g.userData.well = { round: true, w: 0.5, d: 0.5, cx: 0 } satisfies Well
      return g
  }
}

/** An open pail for the water chore's grouping — open-topped so the scoops
 *  dropped in stay visible; capacity cues gated exactly like crate slots. */
export function buildBucket(capacity: number, fit?: CueFit): THREE.Group {
  const g = new THREE.Group()
  g.add(pailBody())
  const cues = cueRings(capacity, true, fit)
  g.add(cues)
  g.userData.cues = cues
  return g
}

/** The egg tray the type always promised: shallow, moulded, never a crate. */
export function buildTray(capacity: number, fit?: CueFit): THREE.Group {
  const g = new THREE.Group()
  g.add(trayBody())
  const cues = cueRings(capacity, false, fit)
  g.add(cues)
  g.userData.cues = cues
  return g
}
